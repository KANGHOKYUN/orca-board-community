use crate::{
    history::History,
    model::*,
    orca::{Reader, args, orch, pages},
    records::{self, Dispatch, World},
    usage::Usage,
};
use anyhow::{Result, ensure};
use futures_util::future::join_all;
use indexmap::{IndexMap, IndexSet};
use serde_json::json;
use std::{
    collections::{HashMap, HashSet},
    sync::Arc,
};
use tokio::sync::{Mutex, watch};

const RECENT: usize = 10;

#[derive(Clone)]
pub struct Board {
    view: watch::Sender<Arc<Snapshot>>,
    collector: Arc<Mutex<Collector>>,
    usage: Arc<Usage>,
    progressive: bool,
}

impl Board {
    pub fn new(read: Reader, history: Arc<History>, initial: Snapshot) -> Self {
        Self {
            progressive: false,
            view: watch::channel(Arc::new(initial)).0,
            usage: Arc::new(Usage::new(read.clone())),
            collector: Arc::new(Mutex::new(Collector {
                read,
                history,
                workers: None,
                full_read: 0,
                inboxes: HashMap::new(),
                creators: HashMap::new(),
                confirmed_sleep: HashMap::new(),
            })),
        }
    }
    /// The desktop connection can become ready at the first startup preview.
    pub fn progressive(mut self) -> Self {
        self.progressive = true;
        self
    }
    pub fn snapshot(&self) -> Arc<Snapshot> {
        self.view.borrow().clone()
    }
    pub async fn usage(&self, fresh: bool) -> serde_json::Value {
        self.usage.get(fresh).await
    }
    pub fn subscribe(&self) -> watch::Receiver<Arc<Snapshot>> {
        self.view.subscribe()
    }

    // All HTTP requests read a complete immutable snapshot. One writer owns the CLI
    // cache and SQLite commits, including on-demand lookup of archived runs.
    pub fn kick(&self) {
        if self.snapshot().due(false)
            && let Ok(mut writer) = self.collector.clone().try_lock_owned()
        {
            let board = self.clone();
            tokio::spawn(async move { board.update(&mut writer, false).await });
        }
    }
    async fn update(&self, writer: &mut Collector, force: bool) {
        let old = self.snapshot();
        if !old.due(force) {
            return;
        }
        let mut next = (*old).clone();
        let progress = (self.progressive && !old.available()).then_some(&self.view);
        if writer.collect(&mut next, force, progress).await.is_err() {
            next = (*old).clone();
            next.issue = "Orca 수집이 지연되고 있습니다.".into();
        }
        next.last_scan = now();
        next.revision = self.snapshot().revision + 1;
        self.view.send_replace(Arc::new(next));
    }
    pub async fn load(&self, force: bool) {
        let snap = self.snapshot();
        if !snap.due(force) {
            return;
        }
        if snap.available() && !force {
            self.kick();
            return;
        }
        let board = self.clone();
        // Disconnecting the requesting tab must not cancel a shared refresh.
        let _ = tokio::spawn(async move {
            let mut writer = board.collector.lock().await;
            board.update(&mut writer, force).await;
        })
        .await;
    }
    pub async fn select(&self, id: &str) {
        let archived = |view: &Snapshot| {
            !view.records.contains_key(id)
                && view
                    .index
                    .runs
                    .iter()
                    .any(|r| r.id == id && r.archived == Some(true))
        };
        if !archived(&self.snapshot()) {
            return;
        }
        let mut writer = self.collector.lock().await;
        let snap = self.snapshot();
        if !archived(&snap) {
            return;
        }
        let Some(workers) = &writer.workers else {
            return;
        };
        let run = snap
            .index
            .runs
            .iter()
            .find(|r| r.id == id)
            .expect("listed run");
        let group: Vec<_> = workers.values().filter(|d| d.run == id).collect();
        let result = record(&writer.read, run, &group, None, true, None, None).await;
        let mut view = (*snap).clone();
        if let Ok((saved, _)) = result
            && writer.history.save(None, vec![saved.clone()]).await.is_ok()
        {
            view.records.insert(id.to_owned(), saved);
            view.failed.remove(id);
            writer.inboxes.insert(id.to_owned(), now());
        } else {
            view.failed.insert(id.to_owned());
        }
        self.view.send_if_modified(|slot| {
            *slot = Arc::new(view);
            false
        });
    }
}

type Stream = watch::Sender<Arc<Snapshot>>;

fn preview(
    stream: &Stream,
    world: &World,
    runs: &[Run],
    workers: &HashMap<&str, Vec<&Dispatch>>,
    tasks: &HashMap<String, Vec<Task>>,
) {
    let details = runs
        .iter()
        .map(|run| {
            let jobs: Vec<_> = workers
                .get(run.id.as_str())
                .into_iter()
                .flatten()
                .map(|d| &d.job)
                .collect();
            json!({"selected_run":run.id,"workers":jobs,"tasks":tasks.get(&run.id)})
        })
        .collect::<Vec<_>>();
    let frame = json!({
        "startup": if runs.is_empty() { "spaces" } else { "details" },
        "catalog": {"trees":world.trees,"truncated":world.truncated,"omitted":world.omitted,
                    "at":0,"treesOk":true,"chats":[],"chatsOk":false},
        "runs":runs, "details":details
    });
    stream.send_modify(|slot| {
        *slot = Arc::new(Snapshot {
            preview: Some(frame),
            revision: slot.revision + 1,
            ..Snapshot::default()
        });
    });
}

struct Collector {
    read: Reader,
    history: Arc<History>,
    workers: Option<IndexMap<String, Dispatch>>,
    full_read: i64,
    inboxes: HashMap<String, i64>,
    creators: HashMap<String, String>,
    confirmed_sleep: HashMap<String, i64>,
}

impl Collector {
    async fn collect(
        &mut self,
        view: &mut Snapshot,
        force: bool,
        progress: Option<&Stream>,
    ) -> Result<()> {
        let started = now();
        let previous = self.workers.as_ref().filter(|workers| {
            !force
                && started - self.full_read < 180_000
                && !workers.values().skip(100).any(|w| w.job.active)
        });
        let spaces = async {
            let reply = (self.read)(args(&["worktree", "ps", "--limit", "100"])).await?;
            let mut world = records::spaces(&reply)?;
            if let Some(stream) = progress {
                preview(stream, &world, &[], &HashMap::new(), &HashMap::new());
            }
            if world.trees.iter().any(|tree| tree.sleeping == Some(true)) {
                // The deadline includes waiting for a CLI slot alongside the main scan.
                let tabs = (self.read)(args(&["tab", "list", "--worktree", "all"]));
                let reply = tokio::time::timeout(std::time::Duration::from_secs(12), tabs)
                    .await
                    .ok()
                    .and_then(Result::ok);
                records::check_browser_tabs(
                    &mut world,
                    reply.as_ref(),
                    &mut self.confirmed_sleep,
                    started,
                );
            } else {
                self.confirmed_sleep.clear();
            }
            Ok::<_, anyhow::Error>(world)
        };
        // Task lists only require a run ID. Overlap them with the serial worker
        // cursor chain. The set is scoped to this scan and aborts on early exit.
        let mut fetching = tokio::task::JoinSet::new();
        let runs = async {
            let runs = pages(&self.read, "runs", records::header, None).await?;
            if progress.is_some() {
                let slots = Arc::new(tokio::sync::Semaphore::new(3));
                for id in runs.keys().take(RECENT).cloned() {
                    let read = self.read.clone();
                    let slots = slots.clone();
                    fetching.spawn(async move {
                        let _slot = slots.acquire().await.ok()?;
                        let tasks = task_list(&read, &id).await.ok()?;
                        Some((id, tasks))
                    });
                }
            }
            Ok::<_, anyhow::Error>(runs)
        };
        let (world, workers, runs, agents) = tokio::join!(
            spaces,
            pages(&self.read, "workers", records::dispatch, previous),
            runs,
            (self.read)(args(&["agent", "list", "--environment", "local"]))
        );
        let chats = match (&world, &workers, &agents) {
            (Ok(w), Ok(ws), Ok(a)) => records::conversations(a, w, ws.values()).ok(),
            _ => None,
        };
        if runs.is_err() || workers.is_err() || world.is_err() || chats.is_none() {
            let mut missing = vec![];
            if runs.is_err() {
                missing.push("런")
            }
            if workers.is_err() {
                missing.push("워커")
            }
            if world.is_err() {
                missing.push("공간")
            }
            if agents.is_err() || (chats.is_none() && world.is_ok() && workers.is_ok()) {
                missing.push("대화")
            }
            view.issue = format!("{} 조회 지연", missing.join("·"));
            if view.index.catalog.at == 0 {
                let mut catalog = Catalog {
                    chats_ok: chats.is_some(),
                    chats: chats.unwrap_or_default(),
                    ..Default::default()
                };
                if let Ok(w) = world {
                    catalog.trees = w.trees;
                    catalog.trees_ok = true;
                    catalog.omitted = w.omitted;
                    catalog.truncated = w.truncated;
                }
                view.index = Index {
                    catalog,
                    runs: runs
                        .unwrap_or_default()
                        .into_values()
                        .take(RECENT)
                        .collect(),
                };
            }
            return Ok(());
        }
        drop(agents);
        let world = world?;
        let chats = chats.expect("checked above");
        let workers = workers?;
        let mut grouped: HashMap<&str, Vec<&Dispatch>> = HashMap::new();
        for d in workers.values() {
            grouped.entry(&d.run).or_default().push(d);
        }
        let leads: HashMap<_, _> = chats.iter().map(|c| (c.id.as_str(), c)).collect();
        let mut runs: Vec<_> = runs?.into_values().collect();
        let mut early = HashMap::new();
        if let Some(stream) = progress {
            let live: Vec<_> = runs
                .iter()
                .enumerate()
                .filter(|(i, r)| {
                    *i < RECENT
                        || grouped
                            .get(r.id.as_str())
                            .is_some_and(|g| g.iter().any(|d| d.job.active))
                })
                .map(|(_, r)| r.clone())
                .collect();
            if !live.is_empty() {
                preview(stream, &world, &live, &grouped, &early);
            }
            while let Some(result) = fetching.join_next().await {
                if let Ok(Some((id, tasks))) = result
                    && grouped.get(id.as_str()).is_none_or(|group| {
                        group
                            .iter()
                            .all(|d| tasks.iter().any(|t| t.id == d.job.task_id))
                    })
                {
                    early.insert(id, tasks);
                }
            }
            if !early.is_empty() {
                preview(stream, &world, &live, &grouped, &early);
            }
        }
        let mut pending = Vec::new();
        for (i, run) in runs.iter_mut().enumerate() {
            let group = grouped
                .get(run.id.as_str())
                .map(Vec::as_slice)
                .unwrap_or_default();
            let active = group.iter().any(|d| d.job.active);
            let archived = i >= RECENT && !active;
            run.archived = Some(archived);
            let last = view.records.get(&run.id);
            if let Some(saved) = last {
                run.conversation.clone_from(&saved.run.conversation);
                run.workspaces.clone_from(&saved.run.workspaces);
                run.saved_at = Some(saved.saved_at.clone());
            }
            if !archived {
                let tasks = early.remove(&run.id);
                pending.push(self.refresh_run(run, group, last, (&world, &leads), force, tasks));
            }
        }
        let changes = join_all(pending).await;
        let mut failed = HashSet::new();
        let mut changed = Vec::new();
        for (run, outcome) in runs
            .iter()
            .filter(|r| r.archived != Some(true))
            .zip(changes)
        {
            if let Some(c) = &run.conversation {
                self.creators.insert(run.id.clone(), c.id.clone());
            }
            match outcome {
                Ok(Some((record, checked))) => {
                    if checked {
                        self.inboxes.insert(run.id.clone(), now());
                    }
                    view.records.insert(run.id.clone(), record.clone());
                    changed.push(record)
                }
                Err(_) => {
                    failed.insert(run.id.clone());
                }
                Ok(None) => {}
            }
        }
        let current: HashSet<_> = runs.iter().map(|r| r.id.as_str()).collect();
        let saved_only: Vec<_> = view
            .records
            .values()
            .filter(|r| !current.contains(r.run.id.as_str()))
            .map(|r| Run {
                archived: Some(true),
                saved_at: Some(r.saved_at.clone()),
                ..r.run.clone()
            })
            .collect();
        runs.extend(saved_only);
        let catalog = Catalog {
            trees: world.trees,
            chats,
            omitted: world.omitted,
            truncated: world.truncated,
            at: started,
            trees_ok: true,
            chats_ok: true,
        };
        view.index = Index { catalog, runs };
        self.history.save(Some(view.index.clone()), changed).await?;
        if previous.is_none() {
            self.full_read = started;
        }
        self.workers = Some(workers);
        view.failed = failed;
        view.issue.clear();
        Ok(())
    }

    async fn refresh_run(
        &self,
        run: &mut Run,
        group: &[&Dispatch],
        last: Option<&Arc<Saved>>,
        (world, leads): (&World, &HashMap<&str, &Chat>),
        force: bool,
        tasks: Option<Vec<Task>>,
    ) -> Result<Option<(Arc<Saved>, bool)>> {
        let mut sid = run
            .conversation
            .as_ref()
            .map(|c| c.id.clone())
            .or_else(|| self.creators.get(&run.id).cloned());
        if sid.is_none()
            && let Some(task) = group
                .iter()
                .filter(|d| d.root && valid_id(&d.job.task_id))
                .map(|d| d.job.task_id.as_str())
                .min()
            && let Ok(result) =
                (self.read)(orch("dispatch-show", &["--task", task, "--full"])).await
        {
            let creator = &result["dispatch"];
            if creator["creator_dispatch_id"]
                .as_str()
                .is_none_or(str::is_empty)
            {
                sid = creator["creator_orca_session_id"]
                    .as_str()
                    .filter(|s| valid_id(s))
                    .map(str::to_owned);
            }
        }
        let lead = sid.as_deref().and_then(|id| leads.get(id));
        if let Some(id) = sid {
            run.conversation = Some(Lead {
                id,
                title: lead
                    .map(|chat| chat.title.clone())
                    .or_else(|| run.conversation.as_ref()?.title.clone()),
            });
        }
        let mut names = IndexSet::new();
        if let Some(chat) = lead
            && !chat.workspace.is_empty()
        {
            names.insert(chat.workspace.clone());
        }
        for entry in group {
            let job = &entry.job;
            if let Some(t) = locate(&world.trees, &job.host_id, &job.workspace_id) {
                names.insert(root(&world.trees, t).name.clone());
            }
        }
        if !names.is_empty() {
            run.workspaces = Some(names.into_iter().collect());
        }
        let same = last.is_some_and(|r| matches_group(r, group));
        if let Some(prev) = last
            && same
            && !prev.tasks.is_empty()
            && prev.tasks.iter().all(|t| t.done)
            && !group.iter().any(|d| d.job.active)
            && prev.messages.is_empty()
        {
            if prev.run.conversation.as_ref().map(|c| &c.id)
                != run.conversation.as_ref().map(|c| &c.id)
            {
                return Ok(Some((
                    Arc::new(Saved {
                        run: run.clone(),
                        ..(**prev).clone()
                    }),
                    false,
                )));
            }
            return Ok(None);
        }
        record(
            &self.read,
            run,
            group,
            last.map(Arc::as_ref),
            force || !same,
            self.inboxes.get(&run.id).copied(),
            tasks,
        )
        .await
        .map(Some)
    }
}

fn matches_group(last: &Saved, group: &[&Dispatch]) -> bool {
    if last.workers.len() != group.len() {
        return false;
    }
    let known: HashMap<_, _> = last.workers.iter().map(|w| (&w.dispatch_id, w)).collect();
    group.iter().all(|entry| {
        let w = &entry.job;
        known.get(&w.dispatch_id).is_some_and(|old| {
            old.task_id == w.task_id
                && old.active == w.active
                && old.display_state == w.display_state
        })
    })
}

async fn task_list(read: &Reader, id: &str) -> Result<Vec<Task>> {
    let result = read(orch("task-list", &["--run", id, "--full"])).await?;
    if let Some(scope) = result.get("runId").filter(|v| !v.is_null() && *v != "") {
        ensure!(scope == id, "task scope mismatch");
    }
    records::rows(&result["tasks"])?
        .iter()
        .map(records::task)
        .collect()
}

async fn record(
    read: &Reader,
    run: &Run,
    group: &[&Dispatch],
    last: Option<&Saved>,
    changed: bool,
    last_inbox: Option<i64>,
    early: Option<Vec<Task>>,
) -> Result<(Arc<Saved>, bool)> {
    let workers: Vec<_> = group.iter().map(|d| d.job.clone()).collect();
    let check = run.archived != Some(true)
        && !workers.is_empty()
        && (changed
            || last.is_some_and(|r| !r.messages.is_empty())
            || workers.iter().any(|w| w.active)
            || now() - last_inbox.unwrap_or_default() > 120_000);
    let tasks = async {
        if !changed
            && let Some(last) = last
            && !last.tasks.is_empty()
            && workers.iter().all(|w| {
                last.tasks
                    .iter()
                    .any(|t| t.id == w.task_id && (!w.active || !t.done))
            })
        {
            return Ok(last.tasks.clone());
        }
        let tasks = match early {
            Some(tasks) => tasks,
            None => task_list(read, &run.id).await?,
        };
        ensure!(
            workers
                .iter()
                .all(|w| tasks.iter().any(|t| t.id == w.task_id)),
            "incomplete tasks"
        );
        Ok(tasks)
    };
    let messages = async {
        if !check {
            return Ok(last.map(|r| r.messages.clone()).unwrap_or_default());
        }
        let result = read(orch(
            "inbox",
            &["--terminal", &format!("run:{}", run.id), "--limit", "25"],
        ))
        .await?;
        records::questions(&result["messages"])
    };
    let (tasks, messages) = tokio::join!(tasks, messages);
    let saved = Saved {
        run: Run {
            saved_at: None,
            ..run.clone()
        },
        tasks: tasks?,
        messages: messages?,
        workers,
        saved_at: iso(now()),
    };
    Ok((Arc::new(saved), check))
}
