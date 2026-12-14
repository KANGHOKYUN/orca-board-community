use crate::orca::{Reader, args};
use serde_json::{Value, json};
use std::time::{Duration, Instant};
use tokio::sync::Mutex;

// Account limits are independent of the board snapshot and its persistent history.
// Only the small, allowlisted projection below may be cached or sent to a client.
pub(crate) struct Usage {
    read: Reader,
    cached: Mutex<Option<(Instant, Value)>>,
}

impl Usage {
    pub fn new(read: Reader) -> Self {
        Self {
            read,
            cached: Mutex::new(None),
        }
    }

    pub async fn get(&self, fresh: bool) -> Value {
        let mut cache = self.cached.lock().await;
        if let Some((at, packet)) = cache.as_ref() {
            let ttl = if fresh {
                3
            } else if packet["unavailable"] == true {
                10
            } else {
                60
            };
            if at.elapsed() < Duration::from_secs(ttl) {
                return packet.clone();
            }
        }
        let result = (self.read)(args(&["account", "list"])).await;
        let packet = match result {
            Ok(data) if data["rateLimits"].is_object() => limits(&data["rateLimits"]),
            _ => json!({"providers": [], "unavailable": true}),
        };
        *cache = Some((Instant::now(), packet.clone()));
        packet
    }
}

fn timestamp(ms: &Value) -> Option<u64> {
    ms.as_u64()
        .filter(|n| (1..=8_640_000_000_000_000).contains(n))
}

fn window(data: &Value, fallback: &str, group: &str) -> Option<Value> {
    let percent = data["usedPercent"].as_f64()?;
    if !(0.0..=100.0).contains(&percent) {
        return None;
    }
    let period = match data["windowMinutes"].as_u64() {
        Some(1440) => "일간".into(),
        Some(10080) => "주간".into(),
        Some(43200) => "월간".into(),
        Some(n @ 1..=525600) if n % 60 == 0 => format!("{}시간", n / 60),
        Some(n @ 1..=525600) => format!("{n}분"),
        _ => fallback.to_owned(),
    };
    let name = format!("{group}{period}");
    Some(json!({"name": name, "usedPercent": percent, "resetsAt": timestamp(&data["resetsAt"])}))
}

fn windows(key: &str, data: &Value) -> Vec<Value> {
    let mut rows = Vec::new();
    if let Some(buckets) = data["buckets"].as_array() {
        for entry in buckets {
            let group = match (key, entry["id"].as_str(), entry["name"].as_str()) {
                ("antigravity", Some("gemini-weekly" | "gemini-5h"), _) => "Gemini ",
                ("antigravity", Some("3p-weekly"), _) => "외부 모델 ",
                ("copilot", _, Some("Chat")) => "채팅 ",
                ("copilot", _, Some("Completions")) => "코드 완성 ",
                _ => continue,
            };
            if let Some(row) = window(entry, "한도", group) {
                rows.push(row);
            }
        }
    }
    if rows.is_empty() {
        for (field, label) in [("session", "세션"), ("weekly", "주간"), ("monthly", "월간")] {
            if let Some(row) = window(&data[field], label, "") {
                rows.push(row);
            }
        }
    }
    rows
}

fn limits(input: &Value) -> Value {
    let mut providers = Vec::new();
    for (key, name) in [
        ("codex", "Codex"),
        ("claude", "Claude"),
        ("gemini", "Gemini"),
        ("antigravity", "Antigravity"),
        ("copilot", "GitHub Copilot"),
        ("cursor", "Cursor"),
        ("opencodeGo", "OpenCode Go"),
        ("kimi", "Kimi"),
        ("minimax", "MiniMax"),
        ("grok", "Grok"),
        ("zcode", "ZCode"),
        ("muse", "Muse"),
        ("deepseek", "DeepSeek"),
    ] {
        let data = &input[key];
        let failed = data["status"] == "error";
        if !failed && data["status"] != "ok" {
            continue;
        }
        // An error can accompany windows retained from an earlier account refresh.
        let rows = if failed {
            Vec::new()
        } else {
            windows(key, data)
        };
        if failed || !rows.is_empty() {
            providers.push(json!({
                "name": name, "failed": failed, "windows": rows,
                "updatedAt": timestamp(&data["updatedAt"])
            }));
        }
    }
    json!({"providers": providers, "unavailable": false})
}
