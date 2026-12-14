use super::{
    Config,
    board::Board,
    history::History,
    http::router,
    model::*,
    orca::{Reader, pages},
    records,
};
use axum::{
    body::{Body, to_bytes},
    http::{Request, StatusCode},
    response::Response,
};
use serde_json::{Value, json};
use std::{
    fs,
    path::Path,
    sync::{Arc, Mutex},
};
use tower::ServiceExt;

fn inputs() -> Value {
    json!({
        "run-list":{"runs":[{"id":"run_1","objective":"Build"}]},
        "worker-list":{"workers":[{"runId":"run_1","dispatchId":"d1","taskId":"t1","state":"running",
           "projection":{"host":{"id":"one"},"workspace":{"id":"child"}},
           "resource":{"endpointIncarnation":"structured:worker-session"}}]},
        "ps":{"worktrees":[
            {"worktreeId":"root","hostId":"one","displayName":"Project"},
            {"worktreeId":"root","hostId":"two","displayName":"Second"},
            {"worktreeId":"child","parentWorktreeId":"root","hostId":"one","displayName":"Branch"}
        ]},
        "list":{"agents":[
            {"kind":"chat","orcaSessionId":"worker-session","title":"private worker"},
            {"kind":"chat","orcaSessionId":"human","title":"Conversation","worktreeId":"child","hostId":"one","prompt":"private prompt"}
        ]},
        "dispatch-show":{"dispatch":{"creator_orca_session_id":"human"}},
        "task-list":{"runId":"run_1","tasks":[{"id":"t1","title":"One","status":"running","spec":"private spec"}]},
        "inbox":{"messages":[{"id":"m","type":"question","subject":"Choose","body":"private body",
          "payload":{"taskId":"t1","question":"private question"}}]}
    })
}

#[derive(Clone)]
struct Fixture {
    read: Reader,
    calls: Arc<Mutex<Vec<Vec<String>>>>,
}
impl Fixture {
    fn new(data: Value) -> Self {
        let calls = Arc::new(Mutex::new(Vec::new()));
        let log = calls.clone();
        let read: Reader = Arc::new(move |args| {
            let result = data[&args[1]].clone();
            log.lock().unwrap().push(args);
            Box::pin(async move {
                tokio::task::yield_now().await;
                anyhow::ensure!(result.is_object(), "private failure");
                Ok(result)
            })
        });
        Self { read, calls }
    }
    fn board(&self) -> Board {
        let (db, view) = History::open(Path::new(":memory:")).unwrap();
        Board::new(self.read.clone(), db, view)
    }
    fn count(&self, name: &str) -> usize {
        self.calls
            .lock()
            .unwrap()
            .iter()
            .filter(|args| args[1] == name)
            .count()
    }
}
#[tokio::test]
async fn simultaneous_refresh_one_private_safe_revision() {
    let fixture = Fixture::new(inputs());
    let board = fixture.board();
    tokio::join!(board.load(false), board.load(true), board.load(false));
    let snap = board.snapshot();
    assert_eq!(snap.revision, 1);
    assert_eq!(fixture.count("worker-list"), 1);
    let packet = snap.overview();
    assert_eq!(packet["missing"], json!([]));
    assert_eq!(packet["trees"].as_array().unwrap().len(), 3);
    assert_eq!(packet["chats"].as_array().unwrap().len(), 1);
    assert_eq!(packet["chats"][0]["id"], "human");
    assert_eq!(packet["entries"][0]["run"]["conversation"]["id"], "human");
    assert_eq!(
        packet["entries"][0]["run"]["workspaces"],
        json!(["Project"])
    );
    let d = &packet["entries"][0]["detail"];
    assert_eq!(d["topology"]["pods"][0]["dispatchIds"], json!(["d1"]));
    assert_eq!(d["messages"][0]["payload"]["taskId"], "t1");
    for v in [
        packet,
        snap.state(None, None),
        json!(snap.records.get("run_1")),
    ] {
        assert!(!v.to_string().contains("private"));
    }
}

#[tokio::test]
async fn overview_sleep_requires_host_and_terminal_evidence_and_excludes_browser_tabs() {
    let mut data = inputs();
    data["ps"]["worktrees"] = json!([
        {"worktreeId":"a","hostId":"local","status":"inactive","terminalVerdict":"none","hasHostSidebarActivity":false},
        {"worktreeId":"b","hostId":"local","status":"inactive","terminalVerdict":"none","hasHostSidebarActivity":true},
        {"worktreeId":"c","hostId":"local","status":"inactive","terminalVerdict":"none","hasHostSidebarActivity":false},
        {"worktreeId":"d","hostId":"local","terminalVerdict":"unverifiable","hasHostSidebarActivity":false},
        {"worktreeId":"e","hostId":"local","status":"inactive"},
        {"worktreeId":"f","hostId":"local","isActive":true,"terminalVerdict":"none","hasHostSidebarActivity":false},
        {"worktreeId":"g","hostId":"remote","terminalVerdict":"none","hasHostSidebarActivity":false}
    ]);
    data["list"]["tabs"] = json!([{"worktreeId":"worktree:c","url":"private","title":"private"}]);
    let fixture = Fixture::new(data.clone());
    let board = fixture.board();
    board.load(false).await;
    let packet = board.snapshot().overview();
    assert_eq!(packet["trees"][0]["sleeping"], true);
    assert_eq!(packet["trees"][1]["sleeping"], false);
    assert_eq!(packet["trees"][2]["sleeping"], false);
    assert!(packet["trees"][3]["sleeping"].is_null());
    assert!(packet["trees"][4]["sleeping"].is_null());
    assert_eq!(packet["trees"][5]["sleeping"], false);
    assert!(packet["trees"][6]["sleeping"].is_null());
    assert!(!packet.to_string().contains("private"));
    data["list"]["truncated"] = json!(true);
    let board = Fixture::new(data.clone()).board();
    board.load(false).await;
    assert!(board.snapshot().overview()["trees"][0]["sleeping"].is_null());
    data["list"]["truncated"] = json!(false);
    data["list"]["tabs"] = Value::Null;
    let board = Fixture::new(data).board();
    board.load(false).await;
    assert!(board.snapshot().overview()["trees"][0]["sleeping"].is_null());
}

#[test]
fn missed_tab_reads_do_not_resurface_sleepers_or_extend_old_confirmations() {
    let mut history = std::collections::HashMap::new();
    let mut check = |at, sidebar, tabs: Option<Value>| {
        let mut world = records::spaces(&json!({"worktrees":[{
            "worktreeId":"x","hostId":"local","terminalVerdict":"none",
            "hasHostSidebarActivity":sidebar
        }]}))
        .unwrap();
        records::check_browser_tabs(&mut world, tabs.as_ref(), &mut history, at);
        world.trees[0].sleeping
    };
    let idle = || Some(json!({"tabs":[]}));
    assert_eq!(check(0, false, None), None);
    assert_eq!(check(1_000, false, idle()), Some(true));
    assert_eq!(check(41_000, false, None), Some(true));
    assert_eq!(check(91_000, false, None), None);
    assert_eq!(check(92_000, false, idle()), Some(true));
    assert_eq!(check(93_000, true, None), Some(false));
    assert_eq!(check(94_000, false, None), None);
    assert_eq!(check(95_000, false, idle()), Some(true));
    let browser = Some(json!({"tabs":[{"worktreeId":"worktree:x"}]}));
    assert_eq!(check(96_000, false, browser), Some(false));
    assert_eq!(check(97_000, false, None), None);
    assert_eq!(check(98_000, false, idle()), Some(true));
    assert_eq!(
        check(99_000, false, Some(json!({"tabs":[],"truncated":true}))),
        None
    );
}

#[tokio::test]
async fn failed_first_read_is_distinct_from_a_confirmed_empty_board() {
    let down = Fixture::new(json!({})).board();
    down.load(false).await;
    let view = down.snapshot();
    assert!(!view.index.catalog.trees_ok);
    assert_eq!(view.index.catalog.at, 0);
    assert!(view.state(None, None)["section_errors"]["runs"].is_string());
    assert!(view.overview()["chats"].is_null());
    assert!(!view.overview().to_string().contains("private"));
    let empty=Fixture::new(json!({"run-list":{"runs":[]},"worker-list":{"workers":[]},"ps":{"worktrees":[]},"list":{"agents":[]}})).board();
    empty.load(false).await;
    assert_eq!(empty.snapshot().overview()["chats"], json!([]));
    assert_eq!(empty.snapshot().state(None, None)["runs"], json!([]));
    assert!(empty.snapshot().issue.is_empty());
}
#[tokio::test]
async fn partial_catalog_cannot_close_implementations_or_merge_hosts() {
    let mut value = inputs();
    value["worker-list"] = Value::Null;
    let board = Fixture::new(value).board();
    board.load(false).await;
    let view = board.snapshot();
    assert!(view.issue.contains("워커"));
    assert!(!view.index.catalog.chats_ok);
    assert_eq!(view.index.runs[0].archived, None);
    let mut value = inputs();
    value["ps"]["truncated"] = true.into();
    let board = Fixture::new(value).board();
    board.load(false).await;
    let view = board.snapshot();
    assert!(view.index.catalog.truncated);
    let trees = &view.index.catalog.trees;
    assert!(locate(trees, "", "root").is_none());
    assert_eq!(
        locate(trees, "two", "worktree:root").unwrap().name,
        "Second"
    );
    assert_eq!(root(trees, &trees[2]).name, "Project");
}

#[tokio::test]
async fn sqlite_restart_preserves_saved_runs_without_importing_json() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path().join("studio.sqlite");
    let file = dir.path().join("run_old.json");
    let old=json!({"run_id":"run_old","saved_at":"2026-01-01","workers":[{"dispatchId":"d23","state":"running"}],
        "tasks":[],"notes":"private notes"}).to_string();
    fs::write(&file, &old).unwrap();

    let at = {
        let (db, initial) = History::open(&path).unwrap();
        assert!(initial.records.is_empty());
        let saved = Saved {
            run: Run {
                id: "saved".into(),
                ..Default::default()
            },
            workers: vec![
                records::dispatch(&inputs()["worker-list"]["workers"][0])
                    .unwrap()
                    .job,
            ],
            tasks: vec![],
            messages: vec![],
            saved_at: "2026-01-01".into(),
        };
        db.save(None, vec![Arc::new(saved)]).await.unwrap();
        let (db, initial) = History::open(&path).unwrap();
        let board = Board::new(Fixture::new(inputs()).read, db, initial);
        board.load(false).await;
        board.snapshot().index.catalog.at
    };
    assert!(at > 0);
    let (db, initial) = History::open(&path).unwrap();
    assert!(initial.available());
    let board = Board::new(Fixture::new(json!({})).read, db, initial);
    board.load(false).await;
    let s = board.snapshot();
    assert_eq!(s.index.catalog.at, at);
    assert!(s.state(None, None)["stale_since"].is_string());
    assert_eq!(s.state(Some("run_1"), None)["workers"][0]["active"], true);
    assert!(!s.records.contains_key("run_old"));
    let archive = s.state(Some("saved"), None);
    assert_eq!(archive["archived"], true);
    assert_eq!(archive["workers"][0]["active"], false);
    assert!(!archive.to_string().contains("private"));
    assert_eq!(fs::read_to_string(file).unwrap(), old);
}

#[tokio::test]
async fn pagination_reuses_matching_totals_and_rejects_partial_or_duplicate_pages() {
    let n = Arc::new(std::sync::atomic::AtomicUsize::new(0));
    let calls = n.clone();
    let read: Reader = Arc::new(move |args| {
        calls.fetch_add(1, std::sync::atomic::Ordering::Relaxed);
        Box::pin(async move {
            Ok(if args.iter().any(|a| a == "--cursor") {
                json!({"runs":[{"id":"b"}],"page":{"total":2}})
            } else {
                json!({"runs":[{"id":"a"}],"page":{"total":2,"nextCursor":"next"}})
            })
        })
    });
    let first = pages(&read, "runs", records::header, None).await.unwrap();
    let second = pages(&read, "runs", records::header, Some(&first))
        .await
        .unwrap();
    assert_eq!(
        second.keys().map(String::as_str).collect::<Vec<_>>(),
        ["a", "b"]
    );
    assert_eq!(n.load(std::sync::atomic::Ordering::Relaxed), 3);
    for page in [
        json!({"runs":[],"page":{"total":1}}),
        json!({"runs":[],"nextCursor":"same"}),
        json!({"runs":[{"id":"a"},{"id":"a"}]}),
        json!({"runs":[],"truncated":true}),
    ] {
        let fixture = Fixture::new(json!({"run-list":page}));
        assert!(
            pages(&fixture.read, "runs", records::header, None)
                .await
                .is_err()
        );
    }
}

#[tokio::test]
async fn archive_load_uses_listed_ids_only_and_coalesces() {
    let mut data = inputs();
    let mut runs = vec![json!({"id":"run_1"})];
    runs.extend((2..=11).map(|n| json!({"id":format!("run_{n}")})));
    data["run-list"]["runs"] = Value::Array(runs);
    data["task-list"]["runId"] = Value::Null;
    let fixture = Fixture::new(data);
    let board = fixture.board();
    board.load(false).await;
    let count = fixture.count("task-list");
    assert_eq!(count, 10);
    assert_eq!(
        board.snapshot().overview()["entries"]
            .as_array()
            .unwrap()
            .len(),
        10
    );
    board.select("unlisted").await;
    assert_eq!(fixture.count("task-list"), count);
    tokio::join!(board.select("run_11"), board.select("run_11"));
    assert_eq!(fixture.count("task-list"), count + 1);
    assert_eq!(
        board.snapshot().state(Some("run_11"), None)["archived"],
        true
    );
}

#[test]
fn bookmarked_run_outside_the_recent_window_is_reachable_without_expanding_the_limit() {
    let mut snapshot = Snapshot::default();
    snapshot.index.runs = (0..45)
        .map(|n| Run {
            id: format!("run_{n}"),
            ..Default::default()
        })
        .collect();
    let normal = snapshot.overview();
    assert_eq!(normal["entries"][39]["run"]["id"], "run_39");
    let packet = snapshot.overview_for(Some("run_44"));
    assert_eq!(packet["entries"].as_array().unwrap().len(), 40);
    assert_eq!(packet["entries"][39]["run"]["id"], "run_44");
    assert_eq!(packet["truncated"], true);
    assert_eq!(snapshot.overview_for(Some("unknown")), normal);
}

#[tokio::test]
async fn wrong_task_scope_or_incomplete_results_are_visible() {
    for task_list in [
        json!({"runId":"other","tasks":[{"id":"t1"}]}),
        json!({"tasks":[]}),
    ] {
        let mut data = inputs();
        data["task-list"] = task_list;
        let board = Fixture::new(data).board();
        board.load(false).await;
        let view = board.snapshot();
        assert_eq!(view.overview()["missing"], json!(["workers"]));
        assert!(view.state(None, None)["section_errors"]["workers"].is_string());
        assert!(view.records.is_empty());
    }
}

async fn get(app: &axum::Router, path: &str, headers: &[(&str, &str)]) -> Response {
    let mut req = Request::get(path);
    if !headers.iter().any(|(k, _)| *k == "host") {
        req = req.header("host", "orch.localhost:8765")
    }
    for (k, v) in headers {
        req = req.header(*k, *v)
    }
    app.clone()
        .oneshot(req.body(Body::empty()).unwrap())
        .await
        .unwrap()
}
async fn body(r: Response) -> String {
    String::from_utf8(
        to_bytes(r.into_body(), 2 * 1024 * 1024)
            .await
            .unwrap()
            .to_vec(),
    )
    .unwrap()
}
#[tokio::test]
async fn account_usage_is_private_coalesced_and_independent_of_board_history() {
    let fixture = Fixture::new(json!({"list":{"email":"private","rateLimits":{
        "codex":{"status":"ok","updatedAt":1800000000000_i64,
            "session":{"usedPercent":0,"windowMinutes":300,"resetsAt":1800003600000_i64},
            "weekly":{"usedPercent":63.5,"resetDescription":"private"},
            "monthly":{"usedPercent":120},"usageMetadata":{"value":"private"}},
        "claude":{"status":"error","error":"private","weekly":{"usedPercent":24}},
        "gemini":{"status":"unavailable","session":{"usedPercent":99}},
        "copilot":{"status":"ok","buckets":[
            {"name":"Chat","windowMinutes":43200,"usedPercent":7},
            {"name":"private","usedPercent":50}
        ]},
        "cursor":{"status":"ok","session":{"usedPercent":null}},
        "codexTarget":"private","inactiveCodexAccounts":[{"accountId":"private"}]
    }}}));
    let board = fixture.board();
    let (a, b) = tokio::join!(board.usage(false), board.usage(true));
    assert_eq!(a, b);
    assert_eq!(
        fixture.calls.lock().unwrap().as_slice(),
        &[["account", "list"]]
    );
    assert_eq!(board.snapshot().revision, 0);
    assert_eq!(a["unavailable"], false);
    assert!(!a.to_string().contains("private"));
    assert_eq!(a["providers"].as_array().unwrap().len(), 3);
    let codex = &a["providers"][0];
    assert_eq!(codex["name"], "Codex");
    assert_eq!(codex["updatedAt"], 1800000000000_i64);
    assert_eq!(
        codex["windows"],
        json!([
            {"name":"5시간","usedPercent":0.0,"resetsAt":1800003600000_i64},
            {"name":"주간","usedPercent":63.5,"resetsAt":null}
        ])
    );
    assert_eq!(a["providers"][1]["failed"], true);
    assert_eq!(a["providers"][1]["windows"], json!([]));
    assert_eq!(a["providers"][2]["windows"][0]["name"], "채팅 월간");
    assert_eq!(a["providers"][2]["windows"].as_array().unwrap().len(), 1);
}
#[tokio::test]
async fn missing_usage_and_empty_limits_are_distinct() {
    for data in [json!({}), json!({"list":{}})] {
        let board = Fixture::new(data).board();
        assert_eq!(
            board.usage(false).await,
            json!({"unavailable":true,"providers":[]})
        );
    }
    let board = Fixture::new(json!({"list":{"rateLimits":{}}})).board();
    assert_eq!(
        board.usage(false).await,
        json!({"unavailable":false,"providers":[]})
    );
}
#[tokio::test]
async fn overview_is_default_and_studio_has_independent_bookmarks() {
    let dir = tempfile::tempdir().unwrap();
    let path = dir.path();
    fs::create_dir(path.join("assets")).unwrap();
    fs::write(path.join("index.html"), "Overview").unwrap();
    fs::write(path.join("studio.html"), "Studio").unwrap();
    fs::write(path.join("orca.svg"), "<svg/>").unwrap();
    fs::write(path.join("assets/style.css"), "body{}".repeat(300)).unwrap();
    let fixture = Fixture::new(inputs());
    let board = fixture.board();
    let app = router(board, path, 8765).unwrap();
    let home = get(&app, "/", &[]).await;
    assert_eq!(home.status(), StatusCode::FOUND);
    assert_eq!(home.headers()["location"], "/overview");
    assert_eq!(
        get(&app, "/?run=run_1&skin=4b&unused=true", &[])
            .await
            .headers()["location"],
        "/overview?run=run_1&skin=4b"
    );
    for route in ["/studio", "/studio/", "/studio?run=run_1&view=history"] {
        let response = get(&app, route, &[]).await;
        assert_eq!(response.status(), StatusCode::OK);
        assert_eq!(body(response).await, "Studio");
    }
    assert_eq!(
        get(&app, "/?run=--bad", &[]).await.headers()["location"],
        "/overview"
    );
    assert_eq!(body(get(&app, "/orca.svg", &[]).await).await, "<svg/>");
    assert_eq!(body(get(&app, "/overview", &[]).await).await, "Overview");
    assert_eq!(
        get(&app, "/api/usage", &[("sec-fetch-site", "cross-site")])
            .await
            .status(),
        StatusCode::FORBIDDEN
    );
    for path in [
        "/map/board.mjs",
        "/map/three.module.min.js",
        "/map/signal.css",
        "/api/chats",
        "/studio/package.json",
        "/studio/assets/style.css",
        "/api/studio/index",
        "/api/studio/events",
    ] {
        assert_eq!(get(&app, path, &[]).await.status(), StatusCode::NOT_FOUND);
    }
    for n in 1..=7 {
        assert_eq!(get(&app, &format!("/overview{n}"), &[]).await.status(), 404)
    }
    let css = "/assets/style.css";
    let zipped = get(&app, css, &[("accept-encoding", "gzip")]).await;
    assert_eq!(zipped.headers()["content-encoding"], "gzip");
    assert!(
        !get(&app, css, &[("accept-encoding", "gzip;q=0")])
            .await
            .headers()
            .contains_key("content-encoding")
    );
    for header in [
        ("host", "external.test:8765"),
        ("host", "orch.localhost:8766"),
        ("sec-fetch-site", "cross-site"),
    ] {
        assert_eq!(get(&app, "/api/state", &[header]).await.status(), 403);
    }
    for url in [
        "/api/overview?run=--bad",
        "/api/overview?run=a&run=b",
        "/api/state?run=--bad",
        "/api/state?run=a&run=b",
        "/api/state?workspace=../a",
        "/api/state?workspace=a&workspace=b",
    ] {
        assert_eq!(get(&app, url, &[]).await.status(), 400);
    }
    assert!(fixture.calls.lock().unwrap().is_empty());
    let response = get(&app, "/api/state", &[]).await;
    let etag = response.headers()["etag"].to_str().unwrap().to_owned();
    let state: Value = serde_json::from_str(&body(response).await).unwrap();
    let packet: Value =
        serde_json::from_str(&body(get(&app, "/api/overview", &[]).await).await).unwrap();
    assert_eq!(state["selected_run"], "run_1");
    assert_eq!(state["workers"], packet["entries"][0]["detail"]["workers"]);
    assert_eq!(
        get(&app, "/api/state", &[("if-none-match", &etag)])
            .await
            .status(),
        304
    );
    let linked: Value =
        serde_json::from_str(&body(get(&app, "/api/overview?run=run_1", &[]).await).await).unwrap();
    assert_eq!(linked["entries"][0]["run"]["id"], "run_1");
    assert_eq!(fixture.count("run-list"), 1);
    let usage = get(&app, "/api/usage", &[]).await;
    assert_eq!(usage.status(), StatusCode::OK);
    assert_eq!(usage.headers()["cache-control"], "no-store");
}

#[test]
fn default_port_and_invalid_arguments() {
    assert_eq!(Config::parse([]).unwrap().port, 8765);
    assert!(Config::parse(["--history-dir".into(), "old".into()]).is_err());
    for port in ["0", "65536", "invalid"] {
        assert!(Config::parse(["--port".into(), port.into()]).is_err())
    }
    assert!(Config::parse(["--host".into(), "0.0.0.0".into()]).is_err());
}

#[tokio::test]
async fn startup_previews_are_transient_and_do_not_duplicate_detail_reads() {
    use tokio::sync::Notify;
    use tokio::time::{Duration, timeout};
    let fixture = Fixture::new(inputs());
    let original = fixture.read.clone();
    let workers = Arc::new(Notify::new());
    let inbox = Arc::new(Notify::new());
    let tasks = Arc::new(Notify::new());
    let (wait_workers, wait_inbox, task_started) = (workers.clone(), inbox.clone(), tasks.clone());
    let read: Reader = Arc::new(move |args| {
        let key = args[1].clone();
        let send = original(args);
        let wait_workers = wait_workers.clone();
        let wait_inbox = wait_inbox.clone();
        let task_started = task_started.clone();
        Box::pin(async move {
            match key.as_str() {
                "worker-list" => wait_workers.notified().await,
                "inbox" => wait_inbox.notified().await,
                "task-list" => task_started.notify_one(),
                _ => (),
            }
            send.await
        })
    });
    let directory = tempfile::tempdir().unwrap();
    let path = directory.path().join("studio.sqlite");
    let (history, initial) = History::open(&path).unwrap();
    let board = Board::new(read, history, initial).progressive();
    let mut rx = board.subscribe();
    board.kick();
    timeout(Duration::from_secs(4), async {
        rx.changed().await.unwrap();
        let spaces = board.snapshot();
        let first = spaces.preview.as_ref().unwrap();
        assert_eq!(first["startup"], "spaces");
        assert_eq!(first["catalog"]["trees"].as_array().unwrap().len(), 3);
        assert!(!spaces.available());
        assert!(spaces.records.is_empty());
        tasks.notified().await;
        workers.notify_one();
        let partial = rx
            .wait_for(|s| {
                s.preview
                    .as_ref()
                    .is_some_and(|p| p["details"][0]["tasks"].is_array())
            })
            .await
            .unwrap()
            .clone();
        assert!(partial.revision > spaces.revision);
        let frame = partial.preview.as_ref().unwrap();
        assert_eq!(frame["details"][0]["tasks"][0]["title"], "One");
        assert_eq!(frame["details"][0]["workers"][0]["dispatchId"], "d1");
        assert!(!frame.to_string().contains("private"));
        assert!(!History::open(&path).unwrap().1.available());
        inbox.notify_one();
        let final_state = rx.wait_for(|s| s.available()).await.unwrap().clone();
        assert!(final_state.revision > partial.revision);
        assert!(final_state.preview.is_none());
        assert_eq!(
            final_state.overview()["entries"][0]["detail"]["messages"][0]["id"],
            "m"
        );
        assert_eq!(
            final_state.overview()["entries"][0]["run"]["conversation"]["id"],
            "human"
        );
    })
    .await
    .unwrap();
    assert_eq!(fixture.count("task-list"), 1);
    assert_eq!(fixture.count("ps"), 1);
    let (_, saved) = History::open(&path).unwrap();
    assert!(saved.available());
    assert!(saved.preview.is_none());
}

#[tokio::test]
async fn failed_worker_list_after_preview_never_commits_an_empty_catalog() {
    let mut data = inputs();
    data["worker-list"] = Value::Null;
    let board = Fixture::new(data).board().progressive();
    board.load(false).await;
    let result = board.snapshot();
    assert!(result.preview.is_none());
    assert!(result.issue.contains("워커"));
    assert!(!result.index.catalog.chats_ok);
    assert_eq!(result.index.catalog.at, 0);
    assert!(result.records.is_empty());
}
