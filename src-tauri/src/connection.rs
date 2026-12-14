use orca_board::{
    board::Board,
    history::History,
    orca::{self, Reader},
};
use serde::Serialize;
use std::{
    env, fs,
    path::{Path, PathBuf},
};

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub enum Failure {
    Missing,
    Cancelled,
    WrongFolder,
    Offline,
    Incompatible,
    Storage,
    Disconnected,
}

#[cfg(windows)]
const BIN: &str = "orca.exe";
#[cfg(not(windows))]
const BIN: &str = "orca";

fn cli_at(root: &Path) -> Option<PathBuf> {
    if !root.is_absolute() {
        return None;
    }
    // Never search the current directory, shell aliases or unrelated executables
    // named "orca" (including the Linux screen reader).
    let candidates = [
        root.join("resources/bin").join(BIN),
        root.join("Contents/Resources/bin").join(BIN),
        root.join("bin").join(BIN),
        root.join(BIN),
    ];
    candidates.into_iter().find(|p| packaged_cli(p))
}

fn packaged_cli(path: &Path) -> bool {
    path.is_absolute()
        && path
            .file_name()
            .is_some_and(|s| s.eq_ignore_ascii_case(BIN))
        && path
            .parent()
            .and_then(Path::file_name)
            .is_some_and(|s| s.eq_ignore_ascii_case("bin"))
        && path
            .parent()
            .and_then(Path::parent)
            .and_then(Path::file_name)
            .is_some_and(|s| s.eq_ignore_ascii_case("resources"))
        && path.is_file()
}

fn locations() -> Vec<PathBuf> {
    let mut roots = Vec::new();
    #[cfg(windows)]
    for (key, suffix) in [
        ("LOCALAPPDATA", "Programs/orca"),
        ("ProgramFiles", "orca"),
        ("ProgramFiles(x86)", "orca"),
    ] {
        if let Some(dir) = env::var_os(key) {
            roots.push(PathBuf::from(dir).join(suffix));
        }
    }
    #[cfg(target_os = "macos")]
    {
        roots.push(PathBuf::from("/Applications/Orca.app"));
        if let Some(home) = env::var_os("HOME") {
            roots.push(PathBuf::from(home).join("Applications/Orca.app"));
        }
    }
    #[cfg(target_os = "linux")]
    roots.extend(["/opt/Orca", "/opt/orca", "/usr/lib/orca"].map(PathBuf::from));
    roots
}

fn discover(preference: &Path) -> Option<PathBuf> {
    let saved = fs::read(preference)
        .ok()
        .and_then(|b| serde_json::from_slice::<PathBuf>(&b).ok());
    let provided = env::var_os("ORCA_CLI_COMMAND").map(PathBuf::from);
    [saved, provided]
        .into_iter()
        .flatten()
        .find(|p| packaged_cli(p))
        .or_else(|| locations().iter().find_map(|root| cli_at(root)))
}

async fn probe(read: &Reader) -> Result<(), Failure> {
    // Use the same bounded CLI timeout as collection. An extra, shorter
    // deadline misclassified a busy but reachable Orca as offline on launch.
    let reply = read(orca::args(&["status"]))
        .await
        .map_err(|_| Failure::Incompatible)?;
    match (
        reply["app"]["running"].as_bool(),
        reply["runtime"]["reachable"].as_bool(),
    ) {
        (Some(false), _) | (_, Some(false)) => Err(Failure::Offline),
        (Some(true), _) | (_, Some(true)) => Ok(()),
        _ => Err(Failure::Incompatible),
    }
}

pub async fn open(dir: &Path, chosen_root: Option<PathBuf>) -> Result<Board, Failure> {
    let preference = dir.join("orca-cli.json");
    let cli = match &chosen_root {
        Some(root) => cli_at(root).ok_or(Failure::WrongFolder)?,
        None => discover(&preference).ok_or(Failure::Missing)?,
    };
    let read = orca::desktop_reader(cli.clone()).map_err(|_| Failure::Missing)?;
    // Keep the existing SQLite file so upgrades retain saved runs.
    let (history, snapshot) =
        History::open(&dir.join("studio.sqlite")).map_err(|_| Failure::Storage)?;
    // The first useful read doubles as the connection check. Avoid a separate
    // status process before every launch. A saved view is usable immediately.
    let cached = snapshot.available();
    let board = Board::new(read.clone(), history, snapshot).progressive();
    let mut rx = board.subscribe();
    board.kick();
    if !cached || chosen_root.is_some() {
        let _ = rx
            .wait_for(|s| s.preview.is_some() || s.last_scan != 0)
            .await
            .map_err(|_| Failure::Offline)?;
        let first = board.snapshot();
        if first.preview.is_none() && !first.issue.is_empty() {
            probe(&read).await?;
        }
    }
    if chosen_root.is_some() {
        let bytes = serde_json::to_vec(&cli).map_err(|_| Failure::Storage)?;
        fs::write(preference, bytes).map_err(|_| Failure::Storage)?;
    }
    Ok(board)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::{Value, json};
    use std::{sync::Arc, time::Duration};

    #[test]
    fn finds_only_the_packaged_cli_even_with_unicode_and_spaces() {
        let tmp = tempfile::tempdir().unwrap();
        let root = tmp.path().join("작업 공간/Orca");
        let bin = root.join("resources/bin");
        fs::create_dir_all(&bin).unwrap();
        fs::write(root.join(BIN), b"").unwrap();
        assert_eq!(cli_at(&root), None);
        let cli = bin.join(BIN);
        fs::write(&cli, b"").unwrap();
        for folder in [&root, &root.join("resources"), &bin] {
            assert_eq!(cli_at(folder), Some(cli.clone()));
        }
        assert_eq!(cli_at(Path::new(".")), None);
        assert!(!packaged_cli(&bin.join("other.exe")));
    }

    fn status(result: Value) -> Reader {
        Arc::new(move |args| {
            assert_eq!(args, ["status"]);
            let result = result.clone();
            Box::pin(async move { Ok(result) })
        })
    }

    #[tokio::test]
    async fn distinguishes_offline_or_incompatible_from_ready() {
        assert_eq!(probe(&status(json!({}))).await, Err(Failure::Incompatible));
        assert_eq!(
            probe(&status(json!({"app":{"running":false}}))).await,
            Err(Failure::Offline)
        );
        assert_eq!(
            probe(&status(
                json!({"app":{"running":true},"runtime":{"reachable":false}})
            ))
            .await,
            Err(Failure::Offline)
        );
        assert_eq!(
            probe(&status(
                json!({"app":{"running":true},"runtime":{"reachable":true}})
            ))
            .await,
            Ok(())
        );
    }

    #[tokio::test]
    async fn no_harness_or_orchestration_is_required_for_individual_chats() {
        let tmp = tempfile::tempdir().unwrap();
        let db = tmp.path().join("studio.sqlite");
        let (history, snapshot) = History::open(&db).unwrap();
        let read: Reader = Arc::new(|args| {
            Box::pin(async move {
                let result = match args[1].as_str() {
                    "run-list" => json!({"runs":[]}),
                    "worker-list" => json!({"workers":[]}),
                    "ps" => json!({"worktrees":[{"worktreeId":"w","displayName":"Sample"}]}),
                    "list" => {
                        json!({"agents":[{"kind":"chat","orcaSessionId":"a","worktreeId":"w","title":"Test"}]})
                    }
                    _ => panic!("unexpected command"),
                };
                Ok(result)
            })
        });
        let board = Board::new(read, history, snapshot);
        board.load(false).await;
        let packet = crate::overview(&board, &crate::Restore::default());
        assert_eq!(packet["chats"][0]["id"], "a");
        assert_eq!(packet["entries"], json!([]));
        drop(board);
        let (_, reopened) = History::open(&db).unwrap();
        assert_eq!(reopened.index.catalog.chats.len(), 1);
    }

    #[tokio::test]
    #[ignore = "Uses the installed Orca CLI in read-only mode with a disposable empty database"]
    async fn standalone_orca_smoke() {
        let tmp = tempfile::tempdir().unwrap();
        let started = std::time::Instant::now();
        let board = open(tmp.path(), None).await.unwrap();
        let mut rx = board.subscribe();
        loop {
            let snap = rx.borrow_and_update().clone();
            if let Some(frame) = &snap.preview {
                let titles = frame["details"]
                    .as_array()
                    .unwrap()
                    .iter()
                    .filter(|d| d["tasks"].is_array())
                    .count();
                println!(
                    "{} ms stage={} verified_task_lists={titles}",
                    started.elapsed().as_millis(),
                    frame["startup"]
                );
                assert!(snap.records.is_empty());
            }
            if snap.available() {
                break;
            }
            tokio::time::timeout(Duration::from_secs(120), rx.changed())
                .await
                .unwrap()
                .unwrap();
        }
        println!("{} ms completed", started.elapsed().as_millis());
        let snap = board.snapshot();
        assert!(snap.issue.is_empty(), "incomplete live index");
        let cat = &snap.index.catalog;
        assert!(cat.chats_ok && cat.trees_ok);
        let runs = snap.index.runs.len();
        let recent = snap.records.len();
        println!(
            "trees={} chats={} runs={runs} recent={recent} failed={} truncated={}",
            cat.trees.len(),
            cat.chats.len(),
            snap.failed.len(),
            cat.truncated
        );
        let restore = crate::Restore::default();
        let first = crate::overview(&board, &restore);
        assert!(first["restoring"].is_number());
        let guard = tokio::time::timeout(Duration::from_secs(180), restore.lock())
            .await
            .expect("timed out restoring overview");
        drop(guard);
        assert_eq!(crate::overview(&board, &restore)["restoring"], 0);
        let view = board.snapshot();
        println!(
            "details={} tasks={} workers={} failed={} overview={}",
            view.records.len(),
            view.records.values().map(|r| r.tasks.len()).sum::<usize>(),
            view.records
                .values()
                .map(|r| r.workers.len())
                .sum::<usize>(),
            view.failed.len(),
            view.overview()["entries"].as_array().unwrap().len()
        );
        assert!(view.failed.is_empty());
        assert!(view.records.len() >= runs.min(40));
    }
}
