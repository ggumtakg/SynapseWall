use serde_json::{json, Value};
use std::{
    io::{BufRead, BufReader, Write},
    process::Stdio,
    time::Duration,
};
#[derive(serde::Serialize, Debug)]
pub struct Model {
    id: String,
    name: String,
    efforts: Vec<String>,
}
fn item(id: &str, name: Option<&str>) -> Option<Model> {
    let id = id.trim().trim_start_matches("models/");
    if id.is_empty()
        || id == "default"
        || id.len() > 180
        || id.starts_with('-')
        || id.chars().any(char::is_control)
    {
        return None;
    }
    Some(Model {
        id: id.into(),
        efforts: vec![],
        name: name.filter(|s| !s.is_empty()).unwrap_or(id).into(),
    })
}
fn rows(arr: &[Value]) -> Vec<Model> {
    arr.iter()
        .filter(|x| x["hidden"] != true && x["visibility"] != "hide")
        .filter_map(|x| {
            let id = ["model", "value", "slug", "id", "name"]
                .iter()
                .find_map(|k| x[*k].as_str())
                .or_else(|| x.as_str())?;
            let mut model = item(id, x["displayName"].as_str().or(x["display_name"].as_str()))?;
            if let Some(levels) = x["supportedReasoningEfforts"]
                .as_array()
                .or_else(|| x["supportedEffortLevels"].as_array())
            {
                model.efforts = levels
                    .iter()
                    .filter_map(|v| v["reasoningEffort"].as_str().or_else(|| v.as_str()))
                    .map(String::from)
                    .collect();
            }
            Some(model)
        })
        .collect()
}
fn agy(text: &str) -> Vec<Model> {
    if let Ok(v) = serde_json::from_str::<Value>(text) {
        if let Some(a) = v.as_array().or_else(|| v["models"].as_array()) {
            return rows(a);
        }
    }
    text.lines()
        .filter_map(|l| {
            let line = l.trim().trim_start_matches(['*', '-', '•', ' ']);
            let id = line
                .split_whitespace()
                .next()?
                .trim_matches(['|', ',', ':']);
            let lower = id.to_lowercase();
            if !["gemini", "claude", "gpt-", "auto", "antigravity"]
                .iter()
                .any(|s| lower.starts_with(s))
            {
                return None;
            }
            let id = if !id.contains('-') && line.contains(' ') {
                line.trim_end_matches(" (default)")
            } else {
                id
            };
            item(id, None)
        })
        .collect()
}
fn probe(provider: &str) -> Result<Vec<Model>, String> {
    let dir = tempfile::tempdir().map_err(|e| e.to_string())?;
    let mut cmd = crate::ai::executable(provider)?;
    let messages = match provider {
        "codex" => {
            cmd.arg("app-server");
            vec![
                json!({"method":"initialize","id":1,"params":{"clientInfo":{"name":"SynapseWall","version":"0.1.0"}}}),
                json!({"method":"initialized"}),
                json!({"method":"model/list","id":2,"params":{"limit":100,"includeHidden":false}}),
            ]
        }
        "claude" => {
            cmd.args([
                "--print",
                "--input-format",
                "stream-json",
                "--output-format",
                "stream-json",
                "--verbose",
                "--no-session-persistence",
                "--tools",
                "",
            ]);
            vec![
                json!({"type":"control_request","request_id":"sw","request":{"subtype":"initialize"}}),
            ]
        }
        "gemini" => {
            cmd.arg("models");
            vec![]
        }
        _ => return Err("지원하지 않는 AI".into()),
    };
    let mut child = cmd
        .current_dir(dir.path())
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| "CLI 설치 경로를 확인하세요")?;
    let mut stdin = child.stdin.take().unwrap();
    let output = BufReader::new(child.stdout.take().unwrap());
    let (tx, rx) = std::sync::mpsc::channel();
    let google = provider == "gemini";
    std::thread::spawn(move || {
        let mut lines = String::new();
        for line in output.lines().map_while(Result::ok) {
            if google {
                lines.push_str(&line);
                lines.push('\n');
                continue;
            }
            let Ok(v) = serde_json::from_str::<Value>(&line) else {
                continue;
            };
            let arr = if v["id"] == 2 {
                v.pointer("/result/data")
            } else {
                v.pointer("/response/response/models")
            };
            if let Some(a) = arr.and_then(Value::as_array) {
                let _ = tx.send(rows(a));
                return;
            }
        }
        let _ = tx.send(agy(&lines));
    });
    for msg in messages {
        if writeln!(stdin, "{msg}").is_err() {
            break;
        }
    }
    let result = rx.recv_timeout(Duration::from_secs(15));
    drop(stdin);
    if !matches!(child.try_wait(), Ok(Some(_))) {
        let _ = child.kill();
    }
    let _ = child.wait();
    let list = result.unwrap_or_default();
    if list.is_empty() {
        if provider == "gemini" {
            return Err("agy models 조회 실패 · Antigravity 로그인과 연결을 확인하세요".into());
        }
        return Err("CLI 모델 목록을 가져오지 못했습니다. 로그인과 버전을 확인하세요".into());
    }
    Ok(list)
}
async fn api(provider: &str, key: &str) -> Result<Vec<Model>, String> {
    if key.trim().is_empty() {
        return Err("API 키를 입력하세요".into());
    }
    let client = crate::ai::client()?;
    let mut out = vec![];
    let mut cursor = String::new();
    for _ in 0..12 {
        let req = match provider {
            "codex" => client
                .get("https://api.openai.com/v1/models")
                .bearer_auth(key),
            "claude" => {
                let mut r = client
                    .get("https://api.anthropic.com/v1/models?limit=100")
                    .header("x-api-key", key)
                    .header("anthropic-version", "2023-06-01");
                if !cursor.is_empty() {
                    r = r.query(&[("after_id", &cursor)])
                }
                r
            }
            "gemini" => {
                let mut r = client
                    .get("https://generativelanguage.googleapis.com/v1beta/models?pageSize=100")
                    .header("x-goog-api-key", key);
                if !cursor.is_empty() {
                    r = r.query(&[("pageToken", &cursor)])
                }
                r
            }
            _ => return Err("지원하지 않는 AI".into()),
        };
        let v: Value = req
            .timeout(Duration::from_secs(15))
            .send()
            .await
            .map_err(|_| "모델 목록 연결 실패")?
            .error_for_status()
            .map_err(|e| {
                format!(
                    "모델 목록 조회 실패 · HTTP {} 안내에 따라 키와 권한을 확인하세요",
                    e.status().map(|s| s.as_u16()).unwrap_or_default()
                )
            })?
            .json()
            .await
            .map_err(|_| "모델 응답 해석 실패")?;
        if let Some(a) = v["models"].as_array().or_else(|| v["data"].as_array()) {
            out.extend(rows(a))
        }
        let next = if v["has_more"] == true {
            v["last_id"].as_str()
        } else {
            v["nextPageToken"].as_str()
        };
        match next {
            Some(n) if !n.is_empty() && n != cursor => cursor = n.to_owned(),
            _ => break,
        }
    }
    out.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(out)
}
#[tauri::command]
pub async fn list_models(
    window: tauri::WebviewWindow,
    provider: String,
    key: Option<String>,
) -> Result<Vec<Model>, String> {
    crate::guard(&window)?;
    if let Some(key) = key {
        return api(&provider, &key).await;
    }
    tauri::async_runtime::spawn_blocking(move || probe(&provider))
        .await
        .map_err(|e| e.to_string())?
}
#[test]
fn supported_schemas() {
    let list = rows(&[
        json!({"model":"gpt-a","displayName":"A","supportedReasoningEfforts":[{"reasoningEffort":"medium"},{"reasoningEffort":"high"}]}),
        json!({"value":"opus"}),
        json!({"name":"models/gemini-x"}),
        json!({"id":"claude-b"}),
        json!({"id":"hidden","hidden":true}),
        json!({"value":"default"}),
    ]);
    assert_eq!(list[0].efforts, ["medium", "high"]);
    assert_eq!(
        list.iter().map(|m| m.id.as_str()).collect::<Vec<_>>(),
        ["gpt-a", "opus", "gemini-x", "claude-b"]
    );
    assert_eq!(
        agy("Available models:\n * gemini-test (default)\n   gemini-x").len(),
        2
    )
}
#[test]
#[ignore]
fn local_clients() {
    for p in ["codex", "claude"] {
        let m = probe(p).unwrap();
        println!("{}: {}", p, m.len());
        assert!(!m.is_empty())
    }
}
