use crate::model::*;
use anyhow::{Result, ensure};
use rusqlite::{Connection, params};
use std::{
    fs,
    path::Path,
    sync::{Arc, Mutex},
};

pub struct History(Mutex<Connection>);

impl History {
    pub fn open(path: &Path) -> Result<(Arc<Self>, Snapshot)> {
        if let Some(parent) = path.parent().filter(|p| !p.as_os_str().is_empty()) {
            fs::create_dir_all(parent)?
        }
        let conn = Connection::open(path)?;
        conn.execute_batch(
            "PRAGMA busy_timeout=3000; PRAGMA journal_mode=WAL;
            CREATE TABLE IF NOT EXISTS snapshots (id TEXT PRIMARY KEY, body TEXT NOT NULL) STRICT;",
        )?;
        let mut snapshot = Snapshot {
            issue: "최근 수집 결과를 확인 중입니다.".into(),
            ..Default::default()
        };
        {
            let mut query = conn.prepare("SELECT id,body FROM snapshots ORDER BY rowid")?;
            let mut rows = query.query([])?;
            while let Some(row) = rows.next()? {
                let key: String = row.get(0)?;
                let body: String = row.get(1)?;
                if key == "@index" {
                    snapshot.index = serde_json::from_str(&body)?;
                } else if valid_id(&key) {
                    let saved: Saved = serde_json::from_str(&body)?;
                    ensure!(saved.run.id == key, "inconsistent record");
                    snapshot.records.insert(key, Arc::new(saved));
                }
            }
        }
        Ok((Arc::new(Self(Mutex::new(conn))), snapshot))
    }

    // Commit the index together with its changed records before publishing the revision.
    pub async fn save(
        self: &Arc<Self>,
        index: Option<Index>,
        changed: Vec<Arc<Saved>>,
    ) -> Result<()> {
        let history = self.clone();
        tokio::task::spawn_blocking(move || -> Result<()> {
            let mut conn = history
                .0
                .lock()
                .map_err(|_| anyhow::anyhow!("history unavailable"))?;
            let tx = conn.transaction()?;
            {
                let mut put = tx.prepare(
                    "INSERT INTO snapshots(id,body) VALUES(?1,?2)
                    ON CONFLICT(id) DO UPDATE SET body=excluded.body",
                )?;
                for row in changed {
                    put.execute(params![row.run.id, serde_json::to_string(&row)?])?;
                }
                if let Some(index) = index {
                    put.execute(params!["@index", serde_json::to_string(&index)?])?;
                }
            }
            tx.commit()?;
            Ok(())
        })
        .await?
    }
}
