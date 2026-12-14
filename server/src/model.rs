//! Persisted snapshot types. The JSON names also form the board's wire format.
use chrono::{DateTime, SecondsFormat, Utc};
use indexmap::IndexMap;
use serde::{Deserialize, Serialize};
use std::{collections::HashSet, sync::Arc};

pub fn now() -> i64 {
    Utc::now().timestamp_millis()
}
pub fn iso(ms: i64) -> String {
    DateTime::<Utc>::from_timestamp_millis(ms)
        .unwrap_or_default()
        .to_rfc3339_opts(SecondsFormat::Millis, true)
}
pub fn valid_id(s: &str) -> bool {
    (1..=64).contains(&s.len())
        && !s.starts_with('-')
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Tree {
    pub id: String,
    pub host: String,
    pub name: String,
    pub parent: Option<String>,
    pub kind: String,
    pub archived: bool,
    pub bot: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sleeping: Option<bool>,
}
pub(crate) fn bare(s: &str) -> &str {
    s.strip_prefix("worktree:").unwrap_or(s)
}
pub fn locate<'a>(trees: &'a [Tree], host: &str, id: &str) -> Option<&'a Tree> {
    if id.is_empty() {
        return None;
    }
    if host.is_empty() {
        let mut same = trees.iter().filter(|t| bare(&t.id) == bare(id));
        let first = same.next()?;
        return same.next().is_none().then_some(first);
    }
    let mut candidates = trees.iter().filter(|t| t.host == host);
    candidates
        .clone()
        .find(|t| t.id == id)
        .or_else(|| candidates.clone().find(|t| t.id == bare(id)))
        .or_else(|| candidates.find(|t| bare(&t.id) == bare(id)))
}
pub fn root<'a>(trees: &'a [Tree], start: &'a Tree) -> &'a Tree {
    let mut seen = HashSet::from([&start.id]);
    let mut current = start;
    while let Some(parent) = current
        .parent
        .as_ref()
        .and_then(|id| locate(trees, &current.host, id))
    {
        if !seen.insert(&parent.id) {
            return start;
        }
        if parent.bot || (parent.archived && !current.archived) {
            break;
        }
        current = parent;
    }
    current
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Chat {
    pub id: String,
    pub title: String,
    pub model: String,
    pub tree: String,
    pub host: String,
    pub working: bool,
    pub at: Option<i64>,
    pub workspace: String,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Job {
    pub dispatch_id: String,
    pub task_id: String,
    pub state: String,
    pub outcome: String,
    pub liveness: String,
    pub workspace_id: String,
    pub workspace: String,
    pub model: String,
    pub host_id: String,
    pub terminal_state: String,
    pub active: bool,
    #[serde(rename = "display_state")]
    pub display_state: String,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Task {
    pub id: String,
    pub title: String,
    pub status: String,
    pub role: String,
    pub active: bool,
    pub done: bool,
    pub dispatch_id: Option<String>,
    pub created_at: Option<String>,
    pub completed_at: Option<String>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Reference {
    pub task_id: String,
    pub dispatch_id: String,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Question {
    pub id: String,
    #[serde(rename = "type")]
    pub kind: String,
    pub subject: String,
    pub handled: bool,
    pub payload: Reference,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Lead {
    pub id: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
}
#[derive(Clone, Debug, Serialize, Deserialize, Default)]
pub struct Run {
    pub id: String,
    pub objective: String,
    pub created_at: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub archived: Option<bool>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub workspaces: Option<Vec<String>>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub conversation: Option<Lead>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub saved_at: Option<String>,
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Saved {
    pub run: Run,
    pub workers: Vec<Job>,
    pub tasks: Vec<Task>,
    pub messages: Vec<Question>,
    pub saved_at: String,
}
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Catalog {
    pub trees: Vec<Tree>,
    pub chats: Vec<Chat>,
    pub omitted: usize,
    pub truncated: bool,
    pub at: i64,
    pub trees_ok: bool,
    pub chats_ok: bool,
}
#[derive(Clone, Debug, Default, Serialize, Deserialize)]
pub struct Index {
    pub catalog: Catalog,
    pub runs: Vec<Run>,
}

pub type Records = IndexMap<String, Arc<Saved>>;
#[derive(Clone, Default)]
pub struct Snapshot {
    // Transient desktop frame. Never part of the SQLite index or a saved run.
    pub preview: Option<serde_json::Value>,
    pub index: Index,
    pub records: Records,
    pub failed: HashSet<String>,
    pub issue: String,
    pub last_scan: i64,
    pub revision: u64,
}
impl Snapshot {
    pub fn available(&self) -> bool {
        self.last_scan != 0 || self.index.catalog.at != 0
    }
    pub fn due(&self, force: bool) -> bool {
        let delay = if force {
            5000
        } else if self.issue.is_empty() {
            20000
        } else {
            10000
        };
        self.last_scan == 0 || now() - self.last_scan >= delay
    }
    pub fn generated(&self) -> i64 {
        if self.index.catalog.at != 0 {
            self.index.catalog.at
        } else {
            self.last_scan
        }
    }
}
