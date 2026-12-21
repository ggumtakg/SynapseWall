use std::ptr::null_mut;
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    Manager,
};
use windows_sys::{
    core::w,
    Win32::{
        Foundation::*,
        System::{Registry::*, Threading::*},
    },
};

pub fn single() -> bool {
    unsafe {
        let mutex = CreateMutexW(null_mut(), 0, w!("Local\\SynapseWall.Desktop.1"));
        if !mutex.is_null() && GetLastError() == ERROR_ALREADY_EXISTS {
            let event = OpenEventW(EVENT_MODIFY_STATE, 0, w!("Local\\SynapseWall.Restore.1"));
            if !event.is_null() {
                SetEvent(event);
                CloseHandle(event);
            }
            return false;
        }
        true
    }
}
fn open(app: &tauri::AppHandle) {
    if let Some(w) = app.get_webview_window("main") {
        let _ = w.show();
        let _ = w.unminimize();
        let _ = w.set_focus();
    }
}
pub fn install(app: &tauri::App) -> tauri::Result<()> {
    let show = MenuItem::with_id(app, "show", "SynapseWall 열기", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, "quit", "배경 해제 후 종료", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&show, &quit])?;
    let mut builder = TrayIconBuilder::new()
        .tooltip("SynapseWall")
        .menu(&menu)
        .show_menu_on_left_click(false);
    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }
    builder
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => open(app),
            "quit" => app.exit(0),
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if matches!(
                event,
                TrayIconEvent::Click {
                    button: MouseButton::Left,
                    button_state: MouseButtonState::Up,
                    ..
                }
            ) {
                open(tray.app_handle())
            }
        })
        .build(app)?;
    let handle = app.handle().clone();
    std::thread::spawn(move || unsafe {
        let event = CreateEventW(null_mut(), 0, 0, w!("Local\\SynapseWall.Restore.1"));
        if !event.is_null() {
            while WaitForSingleObject(event, INFINITE) == WAIT_OBJECT_0 {
                open(&handle)
            }
            CloseHandle(event);
        }
    });
    if !std::env::args().any(|s| s == "--tray") {
        open(app.handle())
    }
    Ok(())
}
#[tauri::command]
pub fn startup(window: tauri::WebviewWindow, enabled: bool) -> Result<(), String> {
    crate::guard(&window)?;
    let exe = std::env::current_exe().map_err(|e| e.to_string())?;
    let data: Vec<u16> = format!("\"{}\" --tray\0", exe.display())
        .encode_utf16()
        .collect();
    let result = unsafe {
        let mut key = null_mut();
        let err = RegCreateKeyExW(
            HKEY_CURRENT_USER,
            w!("Software\\Microsoft\\Windows\\CurrentVersion\\Run"),
            0,
            std::ptr::null(),
            0,
            KEY_SET_VALUE,
            null_mut(),
            &mut key,
            null_mut(),
        );
        if err != 0 {
            return Err(format!("자동 시작 설정 열기 실패 ({err})"));
        }
        let result = if enabled {
            RegSetValueExW(
                key,
                w!("SynapseWall"),
                0,
                REG_SZ,
                data.as_ptr().cast(),
                (data.len() * 2) as u32,
            )
        } else {
            RegDeleteValueW(key, w!("SynapseWall"))
        };
        RegCloseKey(key);
        result
    };
    if result == 0 || (!enabled && result == ERROR_FILE_NOT_FOUND) {
        Ok(())
    } else {
        Err(format!("자동 시작 설정 실패 ({result})"))
    }
}
