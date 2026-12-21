use serde_json::{json, Value};
use std::{
    os::windows::process::CommandExt,
    process::{Command, Stdio},
    sync::Mutex,
    time::Duration,
};
pub fn executable(provider: &str) -> Result<Command, String> {
    let mut cmd = match provider {
        "codex" => {
            let path=std::path::PathBuf::from(std::env::var_os("APPDATA").unwrap_or_default()).join(r"npm\node_modules\@openai\codex\node_modules\@openai\codex-win32-x64\vendor\x86_64-pc-windows-msvc\bin\codex.exe");
            if path.is_file() {
                Command::new(path)
            } else {
                Command::new("codex.exe")
            }
        }
        "claude" => Command::new("claude.exe"),
        "gemini" => Command::new("agy.exe"),
        _ => return Err("지원하지 않는 AI".into()),
    };
    for name in [
        "OPENAI_API_KEY",
        "CODEX_API_KEY",
        "ANTHROPIC_API_KEY",
        "GEMINI_API_KEY",
        "GOOGLE_API_KEY",
    ] {
        cmd.env_remove(name);
    }
    cmd.creation_flags(0x08000000);
    Ok(cmd)
}
pub fn checked_effort(e: Option<&str>) -> Result<Option<&str>, String> {
    match e {
        None | Some("") => Ok(None),
        Some("none" | "minimal" | "low" | "medium" | "high" | "xhigh" | "max") => Ok(e),
        _ => Err("추론 수준을 확인하세요".into()),
    }
}
fn command(provider: &str, model: &str, effort: Option<&str>) -> Result<Command, String> {
    let mut base = executable(provider)?;
    if !model.is_empty()
        && (model.len() > 180 || model.starts_with('-') || model.chars().any(char::is_control))
    {
        return Err("모델 ID를 확인하세요".into());
    }
    if provider == "codex" {
        base.arg("exec");
    }
    if !model.is_empty() {
        base.args(["--model", model]);
    }
    if let Some(e) = checked_effort(effort)? {
        if provider == "codex" {
            base.arg("-c")
                .arg(format!("model_reasoning_effort=\"{e}\""));
        } else {
            base.args(["--effort", e]);
        }
    }
    let c = match provider {
        "codex" => {
            let mut c = base;
            c.args([
                "--skip-git-repo-check",
                "--ephemeral",
                "--sandbox",
                "read-only",
                "-",
            ]);
            c
        }
        "claude" => {
            let mut c = base;
            c.args(["--print", "--tools", "", "--no-session-persistence"]);
            c
        }
        "gemini" => {
            let mut c = base;
            c.args([
                "--sandbox",
                "--mode",
                "plan",
                "--disable-slash-commands",
                "--print-timeout",
                "0",
                "--print",
            ]);
            c
        }
        _ => return Err("지원하지 않는 AI".into()),
    };
    Ok(c)
}
type Stop = tokio::sync::oneshot::Sender<()>;
static CURRENT: Mutex<Option<(String, Stop)>> = Mutex::new(None);

fn cancel(id: &str) -> bool {
    let mut current = CURRENT.lock().unwrap();
    if current.as_ref().is_some_and(|(job, _)| job == id) {
        let (_, stop) = current.take().unwrap();
        let _ = stop.send(());
        true
    } else {
        false
    }
}
#[tauri::command]
pub fn cancel_generation(window: tauri::WebviewWindow, job: String) -> Result<bool, String> {
    crate::guard(&window)?;
    Ok(cancel(&job))
}
pub(crate) async fn cancellable<T>(
    job: String,
    task: impl std::future::Future<Output = Result<T, String>>,
) -> Result<T, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    {
        let mut active = CURRENT.lock().unwrap();
        if active.is_some() {
            return Err("이미 생성 중입니다".into());
        }
        *active = Some((job.clone(), tx));
    }
    let result =
        tokio::select! {biased; _=rx=>Err("생성을 취소했습니다".into()),result=task=>result};
    let mut active = CURRENT.lock().unwrap();
    if active.as_ref().is_some_and(|(id, _)| id == &job) {
        *active = None;
    }
    result
}
async fn cli(
    provider: &str,
    model: &str,
    prompt: String,
    effort: Option<&str>,
) -> Result<String, String> {
    let dir = tempfile::tempdir().map_err(|e| e.to_string())?;
    let mut child = tokio::process::Command::from(command(provider, model, effort)?)
        .kill_on_drop(true)
        .current_dir(dir.path())
        .creation_flags(0x08000000)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .map_err(|e| format!("CLI 실행 실패 {e}"))?;
    let mut input = child.stdin.take().unwrap();
    use tokio::io::AsyncWriteExt;
    let send = async move {
        let _ = input.write_all(prompt.as_bytes()).await;
        drop(input)
    };
    let (_, output) = tokio::join!(send, child.wait_with_output());
    let output = output.map_err(|e| e.to_string())?;
    if !output.status.success() {
        return Err(format!(
            "{provider} CLI 요청 실패 ({}). 로그인, 권한 및 사용 한도를 확인하세요.",
            output.status
        ));
    }
    Ok(String::from_utf8_lossy(&output.stdout).into_owned())
}
pub fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .build()
        .map_err(|e| e.to_string())
}
#[tauri::command]
pub async fn generate(
    job: String,
    window: tauri::WebviewWindow,
    provider: String,
    model: String,
    key: Option<String>,
    prompt: String,
    effort: Option<String>,
) -> Result<String, String> {
    crate::guard(&window)?;
    cancellable(job,async move {
    if prompt.len() > 300000 {
        return Err("요청이 너무 깁니다".into());
    }
    let effort=checked_effort(effort.as_deref())?;
    let Some(key) = key else {
        return cli(&provider,&model,prompt,effort).await;
    };
    if model.is_empty()
        || !model
            .bytes()
            .all(|v| v.is_ascii_alphanumeric() || b"-._".contains(&v))
        || key.trim().is_empty()
    {
        return Err("모델 ID와 API 키를 입력하세요".into());
    }
    let c = client()?;
    let body=|mut b:Value|{
     if let Some(e)=effort {
      match provider.as_str(){
      "codex"=>b["reasoning"]=json!({"effort":e}),
      "claude"=>b["output_config"]=json!({"effort":e}),
      _=>b["generationConfig"]=json!({"thinkingConfig":{"thinkingLevel":e.to_uppercase()}})
      }
     }
     b
    };
    let req=match provider.as_str(){
 "codex"=>c.post("https://api.openai.com/v1/responses").bearer_auth(key).json(&body(json!({"model":model,"input":prompt,"store":false}))),
 "claude"=>c.post("https://api.anthropic.com/v1/messages").header("x-api-key",key).header("anthropic-version","2023-06-01").json(&body(json!({"model":model,"max_tokens":8192,"messages":[{"role":"user","content":prompt}]}))),
 "gemini"=>c.post(format!("https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent")).header("x-goog-api-key",key).json(&body(json!({"contents":[{"parts":[{"text":prompt}]}]}))),
 _=>return Err("지원하지 않는 AI".into())
 };
    let result: Value = req
        .send()
        .await
        .map_err(|_| "API 연결 실패")?
        .error_for_status()
        .map_err(|e| format!("API 오류 {:?} · 키, 모델 및 잔액을 확인하세요", e.status()))?
        .json()
        .await
        .map_err(|_| "응답 해석 실패")?;
    let value = match provider.as_str() {
        "codex" => result["output"]
            .as_array()
            .and_then(|a| a.iter().find(|v| v["type"] == "message"))
            .and_then(|v| v.pointer("/content/0/text")),
        "claude" => result["content"].as_array().and_then(|a|a.iter().find(|x|x["type"]=="text")).map(|v|&v["text"]),
        _ => result.pointer("/candidates/0/content/parts/0/text"),
    };
    value
        .and_then(Value::as_str)
        .map(String::from)
        .ok_or("AI가 장면을 반환하지 않았습니다".into())
    }).await
}
#[tauri::command]
pub async fn weather(window: tauri::WebviewWindow, lat: f64, lon: f64) -> Result<Value, String> {
    crate::guard(&window)?;
    if lat.abs() > 90. || lon.abs() > 180. {
        return Err("좌표 오류".into());
    }
    let data:Value=client()?.get(format!("https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}&current=weather_code,temperature_2m,wind_speed_10m,precipitation&daily=sunrise,sunset&timezone=auto&forecast_days=1&timeformat=unixtime")).timeout(Duration::from_secs(20)).send().await.map_err(|_|"날씨 연결 실패")?.error_for_status().map_err(|_|"좌표 확인 필요")?.json().await.map_err(|_|"날씨 응답 오류")?;
    let mut current = data["current"].clone();
    if !current.is_object() {
        return Err("날씨 응답 오류".into());
    }
    current["sunrise"] = data["daily"]["sunrise"][0].clone();
    current["sunset"] = data["daily"]["sunset"][0].clone();
    Ok(current)
}

fn decode_media(data: &Value, kind: &str) -> Result<Vec<u8>, String> {
    use base64::{engine::general_purpose::STANDARD, Engine};
    let encoded = data
        .pointer("/data/0/b64_json")
        .or_else(|| {
            data["steps"]
                .as_array()?
                .iter()
                .rev()
                .filter(|step| step["type"] == "model_output")
                .filter_map(|step| step["content"].as_array())
                .flatten()
                .find(|part| part["type"] == kind)?
                .get("data")
        })
        .and_then(Value::as_str)
        .ok_or("결과에 미디어가 없습니다. 모델과 요청 내용을 확인하세요.")?;
    let bytes = STANDARD.decode(encoded).map_err(|_| "미디어 디코딩 실패")?;
    let valid = match kind {
        "video" => bytes.get(4..8) == Some(b"ftyp"),
        "image" => {
            bytes.starts_with(b"\x89PNG\r\n\x1a\n")
                || bytes.starts_with(b"\xff\xd8\xff")
                || bytes.get(8..12) == Some(b"WEBP")
        }
        _ => false,
    };
    if !valid {
        return Err("지원하지 않는 미디어 형식".into());
    }
    Ok(bytes)
}
#[tauri::command]
pub async fn media_generate(
    job: String,
    window: tauri::WebviewWindow,
    provider: String,
    model: String,
    key: String,
    prompt: String,
    kind: String,
    portrait: Option<bool>,
) -> Result<tauri::ipc::Response, String> {
    crate::guard(&window)?;
    cancellable(job, async move {
        if key.trim().is_empty()
            || model.is_empty()
            || prompt.trim().is_empty()
            || prompt.len() > 16000
        {
            return Err("API 키, 모델 ID, 요청 내용을 확인하세요".into());
        }
        let c = client()?;
        let req = match (provider.as_str(), kind.as_str()) {
            ("codex", "image") => c
                .post("https://api.openai.com/v1/images/generations")
                .bearer_auth(key)
                .json(&json!({"model":model,"prompt":prompt,"n":1,"size":if portrait.unwrap_or(false) {"1024x1536"} else {"1536x1024"}})),
            ("gemini", "image" | "video") => c
                .post("https://generativelanguage.googleapis.com/v1beta/interactions")
                .header("x-goog-api-key", key)
                .header("Api-Revision", "2026-05-20")
                .json(&json!({"model":model,"input":prompt})),
            _ => return Err("선택한 공급자에서 지원하지 않는 형식입니다".into()),
        };
        let result: Value = req
            .send()
            .await
            .map_err(|_| "연결 중단 또는 시간 초과. 재요청 전 공급자에서 사용량을 확인하세요.")?
            .error_for_status()
            .map_err(|e| {
                format!(
                    "생성 실패 ({:?}) · 모델, 권한, 결제 설정을 확인하세요",
                    e.status()
                )
            })?
            .json()
            .await
            .map_err(|_| "미디어 응답 해석 실패")?;
        Ok(tauri::ipc::Response::new(decode_media(&result, &kind)?))
    })
    .await
}
#[test]
fn media_responses() {
    let open = json!({"data":[{"b64_json":"iVBORw0KGgo="}]});
    assert!(decode_media(&open, "image").is_ok());
    let gem = json!({"steps":[{"type":"user_input","content":[{"type":"video","data":"AAAA"}]},{"type":"model_output","content":[{"type":"video","data":"AAAAAGZ0eXA="}]}]});
    assert!(decode_media(&gem, "video").is_ok());
    assert!(decode_media(&gem, "image").is_err());
    assert!(decode_media(&json!({}), "video").is_err());
}

#[test]
fn selected_model_reaches_all_clients() {
    for name in ["codex", "claude", "gemini"] {
        let cmd = command(name, "chosen-model", None).unwrap();
        assert!(cmd
            .get_args()
            .collect::<Vec<_>>()
            .windows(2)
            .any(|p| p[0] == "--model" && p[1] == "chosen-model"));
        assert!(!command(name, "", None)
            .unwrap()
            .get_args()
            .any(|p| p == "--model"));
        assert!(command(name, "--help", None).is_err());
    }
}

#[tokio::test]
async fn cancellation_is_scoped() {
    let pending = cancellable("A".into(), std::future::pending::<Result<(), String>>());
    let stop = async {
        tokio::task::yield_now().await;
        assert!(!cancel("B"));
        assert!(cancel("A"))
    };
    let (result, _) = tokio::join!(pending, stop);
    assert!(result.is_err());
    assert_eq!(cancellable("B".into(), async { Ok(42) }).await, Ok(42));
}

#[test]
fn effort_flags() {
    for provider in ["codex", "gemini", "claude"] {
        let cmd = command(provider, "m", Some("high")).unwrap();
        let args: Vec<_> = cmd
            .get_args()
            .map(|x| x.to_string_lossy().to_string())
            .collect();
        assert!(args.iter().any(|a| a.contains("high")));
        assert!(command(provider, "m", Some("--bad")).is_err());
    }
}
