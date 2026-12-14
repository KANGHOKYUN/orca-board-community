use crate::model::*;
use indexmap::{IndexMap, IndexSet};
use serde_json::{Value, json};

fn projection(saved: &Saved, trees: &[Tree], archived: bool) -> Value {
    let mut pods = IndexMap::<String, Value>::new();
    let mut workers = saved.workers.clone();
    let names = saved.run.workspaces.as_deref().unwrap_or_default();
    for w in &mut workers {
        let key = json!([w.host_id, w.workspace_id]).to_string();
        if w.workspace_id.starts_with("folder:") {
            if let Some(node) = locate(trees, &w.host_id, &w.workspace_id) {
                w.workspace.clone_from(&node.name);
            } else if let [only] = names {
                w.workspace.clone_from(only);
            }
        }
        let group = pods.entry(key.clone()).or_insert_with(|| {
            json!({
                "key":key,"label":w.workspace,"workspaceId":w.workspace_id,"dispatchIds":[]
            })
        });
        group["dispatchIds"]
            .as_array_mut()
            .unwrap()
            .push(json!(w.dispatch_id));
        if archived && w.active {
            w.active = false;
            w.display_state = "unknown".into();
        }
    }
    let tasks = &saved.tasks;
    let stage = if tasks.iter().any(|t| t.role == "review")
        && !tasks.iter().any(|t| t.active && t.role == "build")
    {
        "verify"
    } else if tasks.iter().any(|t| t.role != "prep") || !workers.is_empty() {
        "orchestrate"
    } else {
        "plan"
    };
    let messages = if archived {
        &[][..]
    } else {
        &saved.messages[..]
    };
    json!({"selected_run":saved.run.id,"archived":archived,"stage":stage,"workers":workers,"tasks":tasks,"messages":messages,
        "topology":{"pods":pods.into_values().collect::<Vec<_>>(),
          "sources":{"workers":{"complete":true},"tasks":{"complete":true}}}})
}
fn empty(id: Option<&str>, archived: bool) -> Value {
    json!({"selected_run":id,"archived":archived,"stage":"plan","workers":[],"tasks":[],"messages":[],
        "topology":{"pods":[]},"section_errors":{},"stale_since":null})
}

impl Snapshot {
    fn detail(&self, run: &Run) -> Value {
        let archived = run.archived == Some(true);
        let saved = self.records.get(&run.id);
        let mut value = match saved {
            Some(r) => projection(r, &self.index.catalog.trees, archived),
            None => empty(Some(&run.id), archived),
        };
        if saved.is_none() || self.failed.contains(&run.id) {
            value["section_errors"] = json!({"workers":"워커 상세 조회 지연"});
            value["stale_since"] = json!(
                saved
                    .map(|r| r.saved_at.clone())
                    .unwrap_or_else(|| iso(self.last_scan))
            );
        } else {
            value["section_errors"] = json!({});
            value["stale_since"] = Value::Null;
        }
        value
    }
    fn listed(&self, id: Option<&str>, workspace: Option<&str>) -> Vec<&Run> {
        let workspace = workspace.map(str::to_lowercase);
        self.index
            .runs
            .iter()
            .filter(|r| {
                (r.archived != Some(true)
                    || Some(r.id.as_str()) == id
                    || self.records.contains_key(&r.id))
                    && workspace.as_ref().is_none_or(|name| {
                        r.workspaces
                            .iter()
                            .flatten()
                            .any(|w| w.to_lowercase() == *name)
                    })
            })
            .collect()
    }
    pub fn overview(&self) -> Value {
        self.overview_for(None)
    }

    pub fn overview_for(&self, requested: Option<&str>) -> Value {
        let mut listed = self.listed(None, None);
        // A bookmarked run outside the recent window still belongs in this response.
        if let Some(id) = requested
            && let Some(index) = listed.iter().position(|r| r.id == id)
            && index >= 40
        {
            listed.swap(39, index);
        }
        let mut missing = IndexSet::new();
        if !self.issue.is_empty() {
            missing.insert("runs");
        }
        let mut entries = Vec::new();
        for run in listed.iter().take(40) {
            let mut entry = json!({"run":run});
            let detail = self.detail(run);
            if detail["section_errors"].get("workers").is_some() {
                missing.insert("workers");
            }
            entry["detail"] = detail;
            entries.push(entry);
        }
        let cat = &self.index.catalog;
        let chats = cat.chats_ok.then(|| {
            cat.chats.iter().map(|c|json!({
            "id":c.id,"title":c.title,"agent":c.model,"working":c.working,"workspace":c.workspace,
            "host":c.host,"tree":c.tree,
            "at":c.at.filter(|t|*t!=0).map(|t|t as f64/1000.)
        })).collect::<Vec<_>>()
        });
        let mut value = json!({"chats":chats,"truncated":listed.len()>entries.len(),
            "staleSince":(!missing.is_empty()).then(||iso(self.generated())),
            "missing":missing.into_iter().collect::<Vec<_>>()});
        value["entries"] = Value::Array(entries);
        if cat.trees_ok {
            value["trees"] = json!(cat.trees);
            value["partialTrees"] = json!(cat.truncated || cat.omitted != 0);
        }
        value
    }
    pub fn state(&self, id: Option<&str>, workspace: Option<&str>) -> Value {
        let runs = self.listed(id, workspace);
        let selected = match id {
            Some(id) => runs.iter().find(|r| r.id == id),
            None => runs.first(),
        };
        let mut out = selected
            .map(|r| self.detail(r))
            .unwrap_or_else(|| empty(None, false));
        let mut errors = Vec::new();
        if let Some(text) = out["section_errors"]["workers"].as_str() {
            errors.push(text.to_owned())
        }
        if !self.issue.is_empty() {
            out["section_errors"]["runs"] = json!(self.issue);
            errors.push(self.issue.clone());
            if out["stale_since"].is_null() {
                out["stale_since"] = json!(iso(self.generated()));
            }
        }
        let spaces: IndexSet<_> = self
            .index
            .runs
            .iter()
            .flat_map(|r| r.workspaces.iter().flatten())
            .collect();
        out["error"] = json!((!errors.is_empty()).then(|| errors.join(" · ")));
        out["runs"] = json!(runs);
        out["generated_at"] = json!(iso(self.generated()));
        out["selected_workspace"] = json!(workspace);
        out["available_workspaces"] = json!(spaces.into_iter().collect::<Vec<_>>());
        out
    }
}
