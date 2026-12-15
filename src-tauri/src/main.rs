#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod connection;

use connection::Failure;
use orca_board::board::Board;
use serde_json::{Value, json};
use std::sync::Arc;
use tauri::{Manager, State};
use tokio::sync::{Mutex, OnceCell};

type Session = OnceCell<Board>;

#[tauri::command]
async fn connect(
    app: tauri::AppHandle,
    session: State<'_, Session>,
    choose: bool,
    locale: Option<String>,
) -> Result<(), Failure> {
    session
        .get_or_try_init(|| async {
            let dir = app
                .path()
                .app_local_data_dir()
                .map_err(|_| Failure::Storage)?;
            let root = if choose {
                let folder = rfd::AsyncFileDialog::new()
                    .set_title(if locale.as_deref() == Some("en") {
                        "Choose the Orca installation folder"
                    } else {
                        "Orca 설치 폴더 선택"
                    })
                    .pick_folder()
                    .await
                    .ok_or(Failure::Cancelled)?;
                Some(folder.path().to_path_buf())
            } else {
                None
            };
            connection::open(&dir, root).await
        })
        .await?;
    Ok(())
}

// Fetch missing archived runs from Orca without blocking the first view.
type Restore = Arc<Mutex<()>>;
fn overview(board: &Board, restore: &Restore) -> Value {
    let snapshot = board.snapshot();
    let mut response = snapshot.overview();
    if !snapshot.issue.is_empty() {
        return response;
    }
    let missing: Vec<_> = snapshot
        .index
        .runs
        .iter()
        .take(40)
        .filter(|r| r.archived == Some(true) && !snapshot.records.contains_key(&r.id))
        .collect();
    let pending: Vec<_> = missing
        .iter()
        .filter(|r| !snapshot.failed.contains(&r.id))
        .map(|r| r.id.clone())
        .collect();
    response["restoreFailed"] = json!(missing.len() - pending.len());
    response["restoring"] = json!(pending.len());
    response["truncated"] = json!(snapshot.index.runs.len() > 40);
    if !pending.is_empty()
        && let Ok(guard) = restore.clone().try_lock_owned()
    {
        let board = board.clone();
        tokio::spawn(async move {
            let _guard = guard;
            for id in pending {
                if !board.snapshot().issue.is_empty() {
                    break;
                }
                board.select(&id).await;
            }
        });
    }
    response
}

#[tauri::command]
async fn account_usage(session: State<'_, Session>, fresh: bool) -> Result<Value, Failure> {
    let board = session.get().ok_or(Failure::Disconnected)?;
    Ok(board.usage(fresh).await)
}

#[tauri::command]
async fn board_data(
    session: State<'_, Session>,
    restore: State<'_, Restore>,
    fresh: bool,
) -> Result<Value, Failure> {
    let board = session.get().ok_or(Failure::Disconnected)?;
    board.load(fresh).await;
    Ok(overview(board, &restore))
}

fn main() {
    let mut context = tauri::generate_context!();
    let version = format!(" v{}", context.package_info().version);
    if let Some(window) = context.config_mut().app.windows.first_mut() {
        window.title.push_str(&version);
    }

    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.show();
                let _ = window.set_focus();
            }
        }))
        .manage(Session::new())
        .manage(Restore::default())
        .invoke_handler(tauri::generate_handler![connect, board_data, account_usage])
        .run(context)
        .expect("Orca Board");
}

#[cfg(test)]
mod tests {
    use tauri::{Assets, Context, Wry, utils::assets::AssetKey};

    #[test]
    fn desktop_bundle_embeds_overview_and_studio_pages() {
        let context: Context<Wry> = tauri::generate_context!();
        let assets = context.assets();
        assert!(assets.get(&AssetKey::from("index.html")).is_some());
        assert!(assets.get(&AssetKey::from("studio.html")).is_some());
    }
}
