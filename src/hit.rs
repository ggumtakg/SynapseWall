use std::{
    ptr::null_mut,
    sync::Mutex,
    time::{Duration, Instant},
};
use windows::Win32::{System::Com::*, UI::Accessibility::*};
use windows_sys::Win32::{Foundation::*, UI::WindowsAndMessaging::*};
type Rect = [i32; 4];
type Entry = (String, Instant, Vec<Rect>);
static AREAS: Mutex<Vec<Entry>> = Mutex::new(Vec::new());
static READY: Mutex<Option<(i32, i32, Instant)>> = Mutex::new(None);
static CLICK: Mutex<(bool, Option<[i32; 2]>)> = Mutex::new((false, None));
#[tauri::command]
pub fn buttons(window: tauri::WebviewWindow, rects: Vec<Rect>) {
    if !window.label().starts_with("wall-") {
        return;
    }
    static START: std::sync::Once = std::sync::Once::new();
    if !rects.is_empty() {
        START.call_once(start);
    }
    let mut areas = AREAS.lock().unwrap();
    areas.retain(|(label, time, _)| {
        label != window.label() && time.elapsed() < Duration::from_millis(500)
    });
    areas.push((window.label().into(), Instant::now(), rects));
}
fn inside(p: POINT) -> bool {
    let Ok(areas) = AREAS.try_lock() else {
        return false;
    };
    areas.iter().any(|(_, time, r)| {
        time.elapsed() < Duration::from_millis(500)
            && r.iter().any(|[x, y, w, h]| {
                p.x >= *x && p.y >= *y && p.x < x.saturating_add(*w) && p.y < y.saturating_add(*h)
            })
    })
}
fn list(p: POINT) -> bool {
    unsafe {
        let mut buf = [0u16; 64];
        let child = WindowFromPoint(p);
        let n = GetClassNameW(child, buf.as_mut_ptr(), 64);
        if String::from_utf16_lossy(&buf[..n as usize]) != "SysListView32" {
            return false;
        }
        let n = GetClassNameW(GetParent(child), buf.as_mut_ptr(), 64);
        String::from_utf16_lossy(&buf[..n as usize]) == "SHELLDLL_DefView"
    }
}
unsafe extern "system" fn mouse(code: i32, msg: WPARAM, data: LPARAM) -> LRESULT {
    if code == HC_ACTION as i32 {
        if msg == WM_LBUTTONUP as usize {
            let mut c = CLICK.lock().unwrap();
            if c.0 {
                c.0 = false;
                return 1;
            }
        } else if msg == WM_LBUTTONDOWN as usize {
            let p = (*(data as *const MSLLHOOKSTRUCT)).pt;
            let allowed = READY
                .try_lock()
                .ok()
                .and_then(|v| *v)
                .is_some_and(|(x, y, t)| {
                    x == p.x && y == p.y && t.elapsed() < Duration::from_millis(110)
                });
            if allowed && inside(p) && list(p) {
                *CLICK.lock().unwrap() = (true, Some([p.x, p.y]));
                return 1;
            }
        }
    }
    CallNextHookEx(null_mut(), code, msg, data)
}
pub fn start() {
    std::thread::spawn(|| unsafe {
        let hook = SetWindowsHookExW(WH_MOUSE_LL, Some(mouse), null_mut(), 0);
        if hook.is_null() {
            return;
        }
        let mut msg = MSG::default();
        while GetMessageW(&mut msg, null_mut(), 0, 0) > 0 {
            TranslateMessage(&msg);
            DispatchMessageW(&msg);
        }
        UnhookWindowsHookEx(hook);
    });
    std::thread::spawn(|| unsafe {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let Ok(uia): windows::core::Result<IUIAutomation> =
            CoCreateInstance(&CUIAutomation, None, CLSCTX_INPROC_SERVER)
        else {
            return;
        };
        loop {
            std::thread::sleep(Duration::from_millis(25));
            let mut p = POINT::default();
            GetCursorPos(&mut p);
            let ok = inside(p)
                && list(p)
                && uia
                    .ElementFromPoint(windows::Win32::Foundation::POINT { x: p.x, y: p.y })
                    .and_then(|e| e.CurrentControlType())
                    .is_ok_and(|t| t == UIA_ListControlTypeId);
            *READY.lock().unwrap() = ok.then_some((p.x, p.y, Instant::now()));
        }
    });
}
pub fn sample() -> (bool, Option<[i32; 2]>) {
    let mut c = CLICK.lock().unwrap();
    let result = (c.0 || c.1.is_some(), c.1);
    if !c.0 {
        c.1 = None
    }
    result
}

#[test]
fn button_hit_test() {
    let r = [-120, 260, 40, 20];
    AREAS
        .lock()
        .unwrap()
        .push(("wall".into(), Instant::now(), vec![r]));
    assert!(inside(POINT { x: -105, y: 267 }));
    assert!(!inside(POINT { x: -80, y: 265 }));
    assert!(!inside(POINT { x: -123, y: 265 }));
    AREAS.lock().unwrap()[0].1 = Instant::now() - Duration::from_secs(1);
    assert!(!inside(POINT { x: -105, y: 267 }));
}
