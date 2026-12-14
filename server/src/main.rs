#![cfg_attr(
    all(windows, not(debug_assertions), not(test)),
    windows_subsystem = "windows"
)]

use orca_board::{board, history, http, orca};

#[cfg(test)]
use orca_board::{model, records};
#[cfg(test)]
mod tests;

use anyhow::{Context, Result, bail, ensure};
use std::{env, path::PathBuf};

struct Config {
    port: u16,
    orca: PathBuf,
    dist: PathBuf,
    database: PathBuf,
}
impl Config {
    fn parse(args: impl IntoIterator<Item = std::ffi::OsString>) -> Result<Self> {
        let home = env::var_os("USERPROFILE")
            .or_else(|| env::var_os("HOME"))
            .map(PathBuf::from)
            .context("Home folder required")?;
        let local = env::var_os("LOCALAPPDATA")
            .map(PathBuf::from)
            .unwrap_or_else(|| home.join(".local/share"));
        let mut cfg = Self {
            port: 8765,
            orca: env::var_os("ORCA_CLI_COMMAND")
                .map(PathBuf::from)
                .unwrap_or_else(|| local.join("Programs/orca/resources/bin/orca.exe")),
            dist: PathBuf::from("dist"),
            database: local.join("OrcaBoard/studio.sqlite"),
        };
        let mut iter = args.into_iter();
        while let Some(key) = iter.next() {
            let value = iter.next().context("missing argument")?;
            match key.to_str() {
                Some("--port") => {
                    cfg.port = value.to_str().context("invalid port")?.parse()?;
                    ensure!(cfg.port != 0, "invalid port");
                }
                Some("--orca") => cfg.orca = value.into(),
                Some("--dist") => cfg.dist = value.into(),
                Some("--database") => cfg.database = value.into(),
                _ => bail!("unknown argument"),
            }
        }
        Ok(cfg)
    }
}

#[tokio::main(worker_threads = 2)]
async fn main() -> std::process::ExitCode {
    match start().await {
        Ok(()) => std::process::ExitCode::SUCCESS,
        Err(err) => {
            // Never print CLI output or database fields.
            eprintln!(
                "Orca Board 시작 실패 ({})",
                err.to_string().lines().next().unwrap_or("설정 확인 필요")
            );
            std::process::ExitCode::FAILURE
        }
    }
}
async fn start() -> Result<()> {
    let cfg = Config::parse(env::args_os().skip(1)).context("실행 옵션 확인 필요")?;
    let reader = orca::reader(cfg.orca).context("Orca CLI 경로 확인 필요")?;
    let listener = tokio::net::TcpListener::bind((std::net::Ipv4Addr::LOCALHOST, cfg.port))
        .await
        .context("포트 확인 필요")?;
    let (history, snapshot) =
        history::History::open(&cfg.database).context("기록 저장소 확인 필요")?;
    let board = board::Board::new(reader, history, snapshot);
    let app = http::router(board.clone(), &cfg.dist, cfg.port).context("화면 빌드 확인 필요")?;
    board.kick();
    println!("Orca Board http://127.0.0.1:{}/overview", cfg.port);
    axum::serve(listener, app).await.context("로컬 서버 오류")
}
