//! Normalize only fields used by the board. No raw CLI payloads enter history or HTTP.
use crate::model::*;
use anyhow::{Result, ensure};
use serde_json::Value;
use std::collections::{HashMap, HashSet};

pub fn rows(v: &Value) -> Result<&[Value]> {
    let items = v
        .as_array()
        .ok_or_else(|| anyhow::anyhow!("invalid collection"))?;
    ensure!(items.iter().all(Value::is_object), "invalid item");
    Ok(items)
}
fn list(v: &Value) -> &[Value] {
    v.as_array().map(Vec::as_slice).unwrap_or_default()
}
fn string(v: &Value, limit: usize) -> String {
    v.as_str()
        .unwrap_or("")
        .trim()
        .chars()
        .take(limit)
        .collect()
}
fn s(v: &Value) -> String {
    string(v, 256)
}
fn text(v: &Value) -> String {
    string(v, 1024)
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ")
}
fn option(s: String) -> Option<String> {
    (!s.is_empty()).then_some(s)
}
fn or(s: String, default: &str) -> String {
    option(s).unwrap_or_else(|| default.to_owned())
}
fn yes(v: &Value) -> bool {
    match v {
        Value::Null => false,
        Value::Bool(b) => *b,
        Value::String(s) => !s.is_empty(),
        Value::Number(n) => n.as_f64() != Some(0.),
        _ => true,
    }
}
fn first<'a>(vs: &[&'a Value]) -> &'a Value {
    vs.iter().copied().find(|v| yes(v)).unwrap_or(&Value::Null)
}
fn id(v: &Value) -> Result<&str> {
    v.as_str()
        .filter(|id| valid_id(id))
        .ok_or_else(|| anyhow::anyhow!("missing identity"))
}

pub struct World {
    pub trees: Vec<Tree>,
    starts: HashMap<String, i64>,
    pub omitted: usize,
    pub truncated: bool,
}
pub fn spaces(result: &Value) -> Result<World> {
    let mut starts = HashMap::new();
    let mut trees = Vec::new();
    for r in rows(&result["worktrees"])? {
        let id = string(first(&[&r["worktreeId"], &r["folderId"], &r["id"]]), 4096);
        ensure!(!id.is_empty(), "missing space identity");
        for agent in list(&r["agents"]) {
            if let (Some(start), Ok(sid)) = (
                agent["stateStartedAt"].as_i64(),
                self::id(&agent["orcaSessionId"]),
            ) && start != 0
            {
                starts.insert(sid.to_owned(), start);
            }
        }
        let parent = option(string(&r["parentWorktreeId"], 4096)).or_else(|| {
            if r["cliCreated"] == false {
                None
            } else {
                option(string(&r["workspaceLineage"]["parentWorkspaceKey"], 4096))
            }
        });
        trees.push(Tree {
            id,
            host: or(s(&r["hostId"]), "local"),
            name: or(
                text(first(&[&r["displayName"], &r["repo"]])),
                "이름 없는 공간",
            ),
            parent,
            kind: or(s(&r["workspaceKind"]), "git"),
            archived: yes(&r["isArchived"]),
            bot: yes(&r["bot"]) || yes(&r["botHome"]),
            // "inactive" also includes an open chat between turns. The host
            // reports sidebar activity independently of the current turn.
            sleeping: match r["hasHostSidebarActivity"].as_bool() {
                Some(true) => Some(false),
                Some(false) if r["isActive"] == true || r["terminalVerdict"] == "live" => {
                    Some(false)
                }
                Some(false) if r["terminalVerdict"] == "none" && r["hostId"] == "local" => {
                    Some(true)
                }
                _ => None,
            },
        });
    }
    let total = result["totalCount"]
        .as_u64()
        .or_else(|| s(&result["totalCount"]).parse().ok())
        .unwrap_or(0);
    Ok(World {
        truncated: yes(&result["truncated"]) || total > trees.len() as u64,
        omitted: list(&result["hostScope"]["omittedHostIds"]).len(),
        trees,
        starts,
    })
}

// Browser-only workspaces are awake too. Never persist titles, URLs or tab IDs.
pub fn check_browser_tabs(
    world: &mut World,
    result: Option<&Value>,
    confirmed_sleep: &mut HashMap<String, i64>,
    now: i64,
) {
    let open = result
        .filter(|r| r["truncated"] != true)
        .and_then(|r| r["tabs"].as_array())
        .and_then(|tabs| {
            tabs.iter()
                .map(|tab| {
                    tab["worktreeId"]
                        .as_str()
                        .map(bare)
                        .filter(|id| !id.is_empty())
                })
                .collect::<Option<HashSet<_>>>()
        });
    // Only local trees with fresh evidence of idle terminals and sidebar reach this check.
    // A missed read may reuse a recent confirmation, but never extend its lifetime.
    let previous = std::mem::take(confirmed_sleep);
    for tree in &mut world.trees {
        if tree.sleeping != Some(true) {
            continue;
        }
        let confirmed_at = match &open {
            Some(ids) if ids.contains(bare(&tree.id)) => {
                tree.sleeping = Some(false);
                continue;
            }
            Some(_) => Some(now),
            None if result.is_none() => previous
                .get(&tree.id)
                .copied()
                .filter(|at| (0..90_000).contains(&(now - at))),
            None => None,
        };
        if let Some(at) = confirmed_at {
            confirmed_sleep.insert(tree.id.clone(), at);
        } else {
            tree.sleeping = None;
        }
    }
}

pub fn conversations<'a>(
    result: &Value,
    world: &World,
    dispatches: impl Iterator<Item = &'a Dispatch>,
) -> Result<Vec<Chat>> {
    let sessions: HashSet<_> = dispatches.map(|d| d.session.as_str()).collect();
    let mut chats = Vec::new();
    for a in rows(&result["agents"])? {
        let Ok(id) = id(&a["orcaSessionId"]) else {
            continue;
        };
        if a["kind"] != "chat" || sessions.contains(id) {
            continue;
        }
        let tree = string(&a["worktreeId"], 4096);
        let host = s(&a["hostId"]);
        let node = locate(&world.trees, &host, &tree);
        if node.is_some_and(|n| n.bot) {
            continue;
        }
        let working = a["state"] == "working";
        let at = world
            .starts
            .get(id)
            .filter(|_| working)
            .copied()
            .or_else(|| a["updatedAt"].as_i64());
        chats.push(Chat {
            id: id.to_owned(),
            title: or(text(&a["title"]), "단독 채팅"),
            model: s(&a["agent"]),
            tree,
            host,
            working,
            at,
            workspace: node
                .map(|n| root(&world.trees, n).name.clone())
                .unwrap_or_else(|| text(&a["workspace"])),
        });
    }
    Ok(chats)
}

fn running(s: &str) -> bool {
    matches!(s, "running" | "in_progress" | "active" | "started")
}
fn done(s: &str) -> bool {
    matches!(s, "completed" | "done" | "succeeded")
}
fn failed(s: &str) -> bool {
    matches!(s, "failed" | "abandoned" | "error")
}
fn job(r: &Value) -> Result<Job> {
    let p = &r["projection"];
    let dispatch_id = id(&r["dispatchId"])?.to_owned();
    let state = s(first(&[&r["state"], &r["workerState"]])).to_lowercase();
    let outcome = s(first(&[&r["outcome"], &p["outcome"]])).to_lowercase();
    let liveness = s(first(&[&r["liveness"], &p["liveness"]["verdict"]])).to_lowercase();
    let workspace_id = string(
        first(&[&p["workspace"]["id"], &r["workspaceId"], &r["workspace"]]),
        4096,
    );
    let label = if yes(&r["workspaceId"]) {
        s(&r["workspace"])
    } else {
        String::new()
    };
    let workspace = option(label).unwrap_or_else(|| {
        workspace_id
            .rsplit("::")
            .next()
            .unwrap_or_default()
            .rsplit(['\\', '/'])
            .find(|x| !x.is_empty())
            .unwrap_or("이름 없음")
            .to_owned()
    });
    let model = option(s(first(&[
        &r["agy_trace"]["latest_model"],
        &r["model"],
        &p["provider"]["model"],
    ])))
    .unwrap_or_else(|| {
        s(&r["agent"])
            .rsplit('/')
            .next()
            .unwrap_or_default()
            .to_owned()
    });
    let active = outcome == "in_progress"
        || running(&state)
        || (state == "ready"
            && liveness == "live"
            && !done(&outcome)
            && !failed(&outcome)
            && outcome != "stopped");
    let display_state = if active {
        "running"
    } else if done(&state) || done(&outcome) {
        "done"
    } else if failed(&state) || failed(&outcome) {
        "failed"
    } else if outcome == "stopped" {
        "stopped"
    } else if state.is_empty() {
        "unknown"
    } else {
        &state
    };
    Ok(Job {
        dispatch_id,
        task_id: s(&r["taskId"]),
        display_state: display_state.to_owned(),
        state,
        outcome,
        liveness,
        workspace_id,
        workspace,
        model,
        host_id: s(first(&[&p["host"]["id"], &r["hostId"]])),
        terminal_state: s(&r["terminalState"]),
        active,
    })
}

#[derive(Clone, Debug)]
pub struct Dispatch {
    pub run: String,
    pub session: String,
    pub root: bool,
    pub job: Job,
}
pub fn dispatch(v: &Value) -> Result<Dispatch> {
    Ok(Dispatch {
        run: id(&v["runId"])?.to_owned(),
        session: s(&v["resource"]["endpointIncarnation"])
            .strip_prefix("structured:")
            .unwrap_or_default()
            .to_owned(),
        root: !yes(&v["projection"]["parent"]),
        job: job(v)?,
    })
}
fn role(title: &str) -> &'static str {
    let t = title.to_lowercase();
    if t.contains("prep") || t.contains("plan review") {
        "prep"
    } else if ["수정", "반영", "재구현"].iter().any(|w| t.contains(w))
        || t.split(|c: char| !(c.is_ascii_alphanumeric() || c == '_'))
            .any(|word| {
                matches!(
                    word,
                    "fix"
                        | "fixes"
                        | "fixed"
                        | "fixing"
                        | "apply"
                        | "applied"
                        | "applying"
                        | "address"
                        | "addressed"
                        | "addressing"
                )
            })
    {
        "fix"
    } else if t.contains("review") || t.contains("verify") {
        "review"
    } else {
        "build"
    }
}
pub fn task(r: &Value) -> Result<Task> {
    let title = text(first(&[&r["title"], &r["task_title"], &r["display_name"]]));
    let status = s(&r["status"]).to_lowercase();
    Ok(Task {
        id: id(&r["id"])?.to_owned(),
        role: role(&title).to_owned(),
        title,
        active: running(&status) || status == "dispatched",
        done: done(&status) || r["done"] == true,
        status,
        dispatch_id: option(s(first(&[&r["dispatchId"], &r["dispatch_id"]]))),
        created_at: option(s(first(&[&r["createdAt"], &r["created_at"]]))),
        completed_at: option(s(first(&[&r["completedAt"], &r["completed_at"]]))),
    })
}
pub fn questions(input: &Value) -> Result<Vec<Question>> {
    Ok(rows(input)?
        .iter()
        .filter(|m| !yes(&m["handled"]) && (m["type"] == "question" || m["type"] == "escalation"))
        .map(|m| Question {
            id: s(&m["id"]),
            kind: s(&m["type"]),
            subject: text(&m["subject"]),
            handled: false,
            payload: Reference {
                task_id: s(&m["payload"]["taskId"]),
                dispatch_id: s(&m["payload"]["dispatchId"]),
            },
        })
        .collect())
}
pub fn header(r: &Value) -> Result<Run> {
    let id = id(&r["id"])?;
    Ok(Run {
        id: id.to_owned(),
        objective: or(text(&r["objective"]), id),
        created_at: option(s(&r["created_at"])),
        ..Default::default()
    })
}
