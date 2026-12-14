use crate::{model::valid_id, records::rows};
use anyhow::{Result, ensure};
use futures_util::future::BoxFuture;
use indexmap::IndexMap;
use serde_json::Value;
use std::{collections::HashSet, env, path::PathBuf, process::Stdio, sync::Arc, time::Duration};
use tokio::{io::AsyncReadExt, process::Command, sync::Semaphore, time::timeout};

pub type Reader = Arc<dyn Fn(Vec<String>) -> BoxFuture<'static, Result<Value>> + Send + Sync>;
const MAX_OUTPUT: u64 = 16 * 1024 * 1024;

pub fn reader(exe: PathBuf) -> Result<Reader> {
    with_parallelism(exe, 3)
}

pub fn desktop_reader(exe: PathBuf) -> Result<Reader> {
    // Leave room for the next worker page alongside three task lists.
    with_parallelism(exe, 4)
}

fn with_parallelism(exe: PathBuf, parallelism: usize) -> Result<Reader> {
    ensure!(exe.is_absolute() && exe.is_file(), "invalid CLI path");
    let slots = Arc::new(Semaphore::new(parallelism));
    let environment: Vec<_> = env::vars_os()
        .filter(|(k, _)| {
            let name = k.to_string_lossy().to_ascii_uppercase();
            !name.starts_with("ORCA_")
                || matches!(
                    name.as_str(),
                    "ORCA_CLI_COMMAND" | "ORCA_USER_DATA_PATH" | "ORCA_APP_VERSION"
                )
        })
        .collect();
    Ok(Arc::new(move |args| {
        let slots = slots.clone();
        let mut cmd = Command::new(&exe);
        cmd.env_clear()
            .envs(environment.iter().cloned())
            .args(args)
            .arg("--json")
            .stdin(Stdio::null())
            .stdout(Stdio::piped())
            .stderr(Stdio::null())
            .kill_on_drop(true);
        #[cfg(windows)]
        cmd.creation_flags(0x08000000); // CREATE_NO_WINDOW
        Box::pin(async move {
            let _permit = slots.acquire().await?;
            timeout(Duration::from_secs(45), async {
                let mut child = cmd.spawn()?;
                let mut output = Vec::new();
                child
                    .stdout
                    .take()
                    .expect("piped stdout")
                    .take(MAX_OUTPUT + 1)
                    .read_to_end(&mut output)
                    .await?;
                ensure!(
                    output.len() as u64 <= MAX_OUTPUT && child.wait().await?.success(),
                    "CLI failed"
                );
                let mut value: Value = serde_json::from_slice(
                    output.strip_prefix(b"\xef\xbb\xbf").unwrap_or(&output),
                )?;
                ensure!(
                    value["ok"] != false && value["result"].is_object(),
                    "invalid reply"
                );
                Ok(value["result"].take())
            })
            .await?
        })
    }))
}
pub fn args(parts: &[&str]) -> Vec<String> {
    parts.iter().map(|p| p.to_string()).collect()
}
pub fn orch(command: &str, extra: &[&str]) -> Vec<String> {
    let mut a = args(&["orchestration", command, "--environment", "local"]);
    a.extend(args(extra));
    a
}

// Cursor order is significant: it determines which runs are recent and which workers can be reused.
pub async fn pages<T: Clone>(
    read: &Reader,
    kind: &str,
    parse: fn(&Value) -> Result<T>,
    previous: Option<&IndexMap<String, T>>,
) -> Result<IndexMap<String, T>> {
    let (command, key) = if kind == "runs" {
        ("run-list", "id")
    } else {
        ("worker-list", "dispatchId")
    };
    let mut seen = HashSet::new();
    let mut cursor = String::new();
    let mut result = IndexMap::new();
    for page_no in 0..32 {
        let mut params = orch(command, &["--full", "--limit", "100"]);
        if !cursor.is_empty() {
            params.extend(args(&["--cursor", &cursor]));
        }
        let reply = read(params).await?;
        let meta = reply.get("page").filter(|v| !v.is_null()).unwrap_or(&reply);
        for row in rows(&reply[kind])? {
            let id = row[key].as_str().unwrap_or_default();
            ensure!(valid_id(id) && !result.contains_key(id), "invalid page");
            result.insert(id.to_owned(), parse(row)?);
        }
        cursor = meta["nextCursor"]
            .as_str()
            .unwrap_or_default()
            .trim()
            .to_owned();
        let total = meta["total"].as_u64();
        if cursor.is_empty() {
            ensure!(
                meta["hasMore"] != true
                    && meta["truncated"] != true
                    && total.is_none_or(|n| n <= result.len() as u64),
                "partial index"
            );
            return Ok(result);
        }
        ensure!(
            !cursor.starts_with('-') && cursor.len() <= 4096 && seen.insert(cursor.clone()),
            "invalid cursor"
        );
        if page_no == 0
            && let Some(old) = previous
            && total == Some(old.len() as u64)
            && result.keys().all(|k| old.contains_key(k))
        {
            for (id, row) in old {
                result.entry(id.clone()).or_insert_with(|| row.clone());
            }
            return Ok(result);
        }
    }
    anyhow::bail!("incomplete pagination")
}
