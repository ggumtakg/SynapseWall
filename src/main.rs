#![windows_subsystem = "windows"]
mod ai;
mod audio;
mod codex_image;
mod desktop;
mod hit;
mod layout;
mod models;
mod resident;
use layout::{Display, Mode};
use std::sync::{
    atomic::{AtomicBool, AtomicUsize, Ordering},
    Mutex,
};
use tauri::{AppHandle, Emitter, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
static SEQ: AtomicUsize = AtomicUsize::new(0);
static SOUND: AtomicBool = AtomicBool::new(false);
static ACTIVE: Mutex<Vec<String>> = Mutex::new(Vec::new());
fn guard(w: &WebviewWindow) -> Result<(), String> {
    if w.label() == "main" {
        Ok(())
    } else {
        Err("접근 거부".into())
    }
}
#[tauri::command]
fn monitors(app: AppHandle) -> Result<Vec<Display>, String> {
    let mut screens: Vec<_> = app
        .available_monitors()
        .map_err(|e| e.to_string())?
        .iter()
        .enumerate()
        .map(|(i, m)| Display {
            id: m.name().cloned().unwrap_or_else(|| i.to_string()),
            x: m.position().x,
            y: m.position().y,
            w: m.size().width as i32,
            h: m.size().height as i32,
        })
        .collect();
    screens.sort_by_key(|d| (d.x, d.y));
    Ok(screens)
}
#[tauri::command]
fn sound(window: WebviewWindow, on: bool) -> Result<(), String> {
    guard(&window)?;
    SOUND.store(on, Ordering::Relaxed);
    Ok(())
}
fn close(app: &AppHandle, labels: Vec<String>) {
    for l in labels {
        if let Some(w) = app.get_webview_window(&l) {
            let _ = w.destroy();
        }
    }
}
#[tauri::command]
async fn apply(window: WebviewWindow, app: AppHandle, mode: Option<Mode>) -> Result<(), String> {
    guard(&window)?;
    let mut next = vec![];
    if mode.is_some() {
        let ds = monitors(app.clone())?;
        if layout::bounds(&ds).is_none() {
            return Err("모니터 없음".into());
        }
        let seq = SEQ.fetch_add(1, Ordering::Relaxed);
        for (i, d) in ds.iter().enumerate() {
            let label = format!("wall-{seq}-{i}");
            let result = (|| {
                let w = WebviewWindowBuilder::new(
                    &app,
                    &label,
                    WebviewUrl::App(format!("wall.html?i={i}&seq={seq}").into()),
                )
                .visible(false)
                .focused(false)
                .decorations(false)
                .skip_taskbar(true)
                .shadow(false)
                .resizable(false)
                .build()
                .map_err(|e| e.to_string())?;
                next.push(label);
                desktop::attach(w.hwnd().map_err(|e| e.to_string())?.0, d)
            })();
            if let Err(e) = result {
                close(&app, next);
                return Err(e);
            }
        }
    }
    let old = std::mem::replace(&mut *ACTIVE.lock().unwrap(), next);
    close(&app, old);
    Ok(())
}
fn main() {
    if !resident::single() {
        return;
    }
    tauri::Builder::default()
        .setup(|app| {
            resident::install(app)?;
            let handle = app.handle().clone();
            std::thread::spawn(move || {
                desktop::init();

                let mut stats = desktop::Stats::default();
                let mut output = audio::Output::default();
                let mut enabled = false;
                let mut n = 0u64;
                loop {
                    let on = SOUND.load(Ordering::Relaxed);
                    let levels = output.poll(on, on != enabled || n % 60 == 0);
                    enabled = on;
                    let input = stats.sample(levels, n % 30 == 0, n % 8 == 0);
                    let _ = handle.emit("frame", &input);
                    n += 1;
                    std::thread::sleep(std::time::Duration::from_millis(33));
                }
            });
            Ok(())
        })
        .on_window_event(|w, event| {
            if w.label() == "main" {
                if let tauri::WindowEvent::CloseRequested { api, .. } = event {
                    api.prevent_close();
                    let _ = w.hide();
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            resident::startup,
            monitors,
            apply,
            sound,
            hit::buttons,
            ai::weather,
            models::list_models,
            ai::cancel_generation,
            codex_image::codex_account,
            codex_image::codex_image,
            ai::media_generate,
            ai::generate
        ])
        .run(tauri::generate_context!())
        .expect("SynapseWall");
}
