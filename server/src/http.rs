use crate::{
    board::Board,
    model::{iso, valid_id},
};
use anyhow::Result;
use axum::{
    Json, Router,
    body::Bytes,
    extract::{Request, State},
    http::{HeaderMap, StatusCode, Uri, header::*},
    middleware::{self, Next},
    response::{IntoResponse, Redirect, Response},
    routing::get,
};
use base64::{Engine, engine::general_purpose::URL_SAFE_NO_PAD};
use flate2::{Compression, write::GzEncoder};
use serde_json::{Value, json};
use sha2::{Digest, Sha256};
use std::{fs, io::Write, path::Path, sync::Arc};

fn error(code: StatusCode, message: &str) -> Response {
    (code, Json(json!({"error":message}))).into_response()
}
fn allowed(value: &str, port: u16) -> bool {
    let value = value.to_ascii_lowercase();
    let host = if value == "[::1]" {
        value.as_str()
    } else if let Some((host, p)) = value.rsplit_once(':') {
        if p.parse::<u16>() != Ok(port) {
            return false;
        }
        host
    } else {
        &value
    };
    if matches!(host, "localhost" | "127.0.0.1" | "[::1]") {
        return true;
    }
    host.strip_suffix(".localhost").is_some_and(|name| {
        (1..=63).contains(&name.len())
            && !name.starts_with('-')
            && !name.ends_with('-')
            && name.bytes().all(|c| c.is_ascii_alphanumeric() || c == b'-')
    })
}
async fn local(State(port): State<u16>, req: Request, next: Next) -> Response {
    let headers = req.headers();
    let mut response = if !headers
        .get(HOST)
        .and_then(|h| h.to_str().ok())
        .is_some_and(|host| allowed(host, port))
    {
        error(StatusCode::FORBIDDEN, "Forbidden host header")
    } else if req.uri().path().starts_with("/api/")
        && headers
            .get("sec-fetch-site")
            .is_some_and(|v| v == "cross-site")
    {
        error(StatusCode::FORBIDDEN, "Forbidden origin")
    } else {
        next.run(req).await
    };
    let out = response.headers_mut();
    out.entry(CACHE_CONTROL)
        .or_insert(HeaderValue::from_static("no-store"));
    out.insert(X_CONTENT_TYPE_OPTIONS, HeaderValue::from_static("nosniff"));
    out.insert(REFERRER_POLICY, HeaderValue::from_static("no-referrer"));
    response
}
fn tag(data: &[u8]) -> String {
    format!("W/\"{}\"", URL_SAFE_NO_PAD.encode(Sha256::digest(data)))
}
fn matches(headers: &HeaderMap, etag: &str) -> bool {
    headers
        .get(IF_NONE_MATCH)
        .and_then(|v| v.to_str().ok())
        .is_some_and(|s| s.split(',').any(|v| v.trim() == etag))
}
fn respond(headers: &HeaderMap, value: Value, fresh: bool) -> Response {
    let Ok(body) = serde_json::to_vec(&value) else {
        return error(StatusCode::SERVICE_UNAVAILABLE, "응답 생성 실패");
    };
    let etag = tag(&body);
    let mut response = if !fresh && matches(headers, &etag) {
        StatusCode::NOT_MODIFIED.into_response()
    } else {
        body.into_response()
    };
    response.headers_mut().insert(
        CONTENT_TYPE,
        HeaderValue::from_static("application/json; charset=utf-8"),
    );
    response.headers_mut().insert(ETAG, etag.parse().unwrap());
    response
}
fn accepts_gzip(headers: &HeaderMap) -> bool {
    headers
        .get(ACCEPT_ENCODING)
        .and_then(|v| v.to_str().ok())
        .is_some_and(|v| {
            v.split(',').any(|enc| {
                let mut parts = enc.split(';').map(str::trim);
                parts.next().is_some_and(|s| s.eq_ignore_ascii_case("gzip"))
                    && !parts
                        .filter_map(|s| s.strip_prefix("q="))
                        .any(|q| q.parse::<f32>().unwrap_or(0.) <= 0.)
            })
        })
}
struct Asset {
    plain: Bytes,
    gzip: Option<Bytes>,
    etag: String,
    mime: &'static str,
    cache: &'static str,
}
impl Asset {
    fn read(path: &Path, mime: &'static str, immutable: bool) -> Result<Arc<Self>> {
        anyhow::ensure!(path.symlink_metadata()?.is_file(), "invalid asset");
        let plain = Bytes::from(fs::read(path)?);
        let gzip = if mime != "font/woff2" && plain.len() > 1024 {
            let mut encoder = GzEncoder::new(Vec::new(), Compression::default());
            encoder.write_all(&plain)?;
            Some(Bytes::from(encoder.finish()?))
        } else {
            None
        };
        let cache = if immutable {
            "private, max-age=31536000, immutable"
        } else {
            "no-cache"
        };
        Ok(Arc::new(Self {
            etag: tag(&plain),
            plain,
            gzip,
            mime,
            cache,
        }))
    }
    fn add(self: Arc<Self>, router: Router<Board>, path: &str) -> Router<Board> {
        router.route(
            path,
            get(move |headers: HeaderMap| async move {
                let mut out = if matches(&headers, &self.etag) {
                    StatusCode::NOT_MODIFIED.into_response()
                } else if let Some(body) = &self.gzip
                    && accepts_gzip(&headers)
                {
                    ([(CONTENT_ENCODING, "gzip")], body.clone()).into_response()
                } else {
                    self.plain.clone().into_response()
                };
                let h = out.headers_mut();
                h.insert(CONTENT_TYPE, HeaderValue::from_static(self.mime));
                h.insert(CACHE_CONTROL, HeaderValue::from_static(self.cache));
                h.insert(ETAG, self.etag.parse().unwrap());
                h.insert(VARY, HeaderValue::from_static("Accept-Encoding"));
                out
            }),
        )
    }
}
fn assets(dist: &Path) -> Result<Router<Board>> {
    let mut router = Router::new();
    router = Asset::read(&dist.join("index.html"), "text/html; charset=utf-8", false)?
        .add(router, "/overview");
    let studio = Asset::read(&dist.join("studio.html"), "text/html; charset=utf-8", false)?;
    router = studio.clone().add(router, "/studio");
    router = studio.add(router, "/studio/");
    router = Asset::read(&dist.join("orca.svg"), "image/svg+xml", false)?.add(router, "/orca.svg");
    let dir = dist.join("assets");
    anyhow::ensure!(dir.symlink_metadata()?.is_dir(), "invalid asset directory");
    for entry in fs::read_dir(dir)? {
        let file = entry?;
        let name = file.file_name().to_string_lossy().into_owned();
        if name.starts_with('.')
            || !name
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'.' | b'_' | b'-'))
        {
            continue;
        }
        let mime = match name.rsplit_once('.').map(|(_, ext)| ext) {
            Some("css") => "text/css; charset=utf-8",
            Some("js") => "text/javascript; charset=utf-8",
            Some("woff2") => "font/woff2",
            Some("svg") => "image/svg+xml",
            _ => continue,
        };
        router = Asset::read(&file.path(), mime, true)?.add(router, &format!("/assets/{name}"));
    }
    Ok(router)
}

fn query(uri: &Uri, name: &str) -> Result<Option<String>, ()> {
    let mut values = form_urlencoded::parse(uri.query().unwrap_or("").as_bytes())
        .filter(|(key, _)| key == name)
        .map(|(_, v)| v.into_owned());
    let first = values.next();
    if values.next().is_some() {
        return Err(());
    }
    Ok(first)
}
fn enabled(uri: &Uri, key: &str) -> bool {
    query(uri, key).ok().flatten().as_deref() == Some("1")
}
async fn home(uri: Uri) -> Response {
    let mut params = form_urlencoded::Serializer::new(String::new());
    for name in ["run", "skin", "tree"] {
        if let Ok(Some(value)) = query(&uri, name)
            && valid_id(&value)
        {
            params.append_pair(name, &value);
        }
    }
    let query = params.finish();
    let target = if query.is_empty() {
        "/overview".to_owned()
    } else {
        format!("/overview?{query}")
    };
    let mut response = Redirect::temporary(&target).into_response();
    *response.status_mut() = StatusCode::FOUND;
    response
}
async fn health(State(board): State<Board>) -> Json<Value> {
    let view = board.snapshot();
    Json(
        json!({"ok":true,"service":"orca-board","runtime":"rust","revision":view.revision,"ready":view.available()}),
    )
}
async fn usage(State(board): State<Board>, uri: Uri) -> Json<Value> {
    Json(board.usage(enabled(&uri, "fresh")).await)
}
async fn overview(State(board): State<Board>, headers: HeaderMap, uri: Uri) -> Response {
    let Ok(run) = query(&uri, "run") else {
        return error(StatusCode::BAD_REQUEST, "Invalid run parameter");
    };
    if run.as_deref().is_some_and(|id| !valid_id(id)) {
        return error(StatusCode::BAD_REQUEST, "Invalid run parameter");
    }
    let fresh = enabled(&uri, "fresh");
    board.load(fresh).await;
    if let Some(id) = &run {
        board.select(id).await;
    }
    respond(
        &headers,
        board.snapshot().overview_for(run.as_deref()),
        fresh,
    )
}
async fn state(State(board): State<Board>, headers: HeaderMap, uri: Uri) -> Response {
    let Ok(run) = query(&uri, "run") else {
        return error(StatusCode::BAD_REQUEST, "Invalid run parameter");
    };
    let Ok(space) = query(&uri, "workspace") else {
        return error(StatusCode::BAD_REQUEST, "Invalid workspace parameter");
    };
    let id = run.as_deref().unwrap_or_default().trim();
    let name = space.as_deref().unwrap_or_default().trim();
    if !id.is_empty() && !valid_id(id) {
        return error(StatusCode::BAD_REQUEST, "Invalid run parameter");
    }
    if name.encode_utf16().count() > 256
        || name.contains("..")
        || name.bytes().any(|b| b < 32 || b == 127)
    {
        return error(StatusCode::BAD_REQUEST, "Invalid workspace parameter");
    }
    let target = (!id.is_empty() && !id.eq_ignore_ascii_case("auto")).then_some(id);
    let filter =
        (!name.is_empty() && name != "*" && !name.eq_ignore_ascii_case("all")).then_some(name);
    let fresh = matches!(
        query(&uri, "fresh").ok().flatten().as_deref(),
        Some("1" | "true" | "yes")
    );
    board.load(fresh).await;
    if let Some(id) = target {
        board.select(id).await
    }
    let view = board.snapshot();
    let mut response = respond(&headers, view.state(target, filter), fresh);
    response
        .headers_mut()
        .insert("x-generated-at", iso(view.generated()).parse().unwrap());
    response
}
pub fn router(board: Board, dist: &Path, port: u16) -> Result<Router> {
    Ok(assets(dist)?
        .route("/", get(home))
        .route("/health", get(health))
        .route("/api/overview", get(overview))
        .route("/api/usage", get(usage))
        .route("/api/state", get(state))
        .fallback(|| async { error(StatusCode::NOT_FOUND, "Not found") })
        .layer(middleware::from_fn_with_state(port, local))
        .with_state(board))
}
