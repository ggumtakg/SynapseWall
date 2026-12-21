use crate::layout::Display;
use std::ptr::{null, null_mut};
use windows::Win32::System::Com::*;
use windows_sys::{
    core::w,
    Win32::{
        Foundation::*,
        Graphics::Gdi::*,
        System::{SystemInformation::*, Threading::GetSystemTimes},
        UI::WindowsAndMessaging::*,
    },
};

pub fn init() {
    unsafe {
        let _ = CoInitializeEx(None, COINIT_APARTMENTTHREADED);
    }
}
unsafe extern "system" fn find(parent: HWND, data: LPARAM) -> windows_sys::core::BOOL {
    if !FindWindowExW(parent, null_mut(), w!("SHELLDLL_DefView"), null()).is_null() {
        *(data as *mut HWND) = parent;
        return 0;
    }
    1
}
pub fn attach(win: HWND, d: &Display) -> Result<(), String> {
    unsafe {
        let prog = FindWindowW(w!("Progman"), null());
        if prog.is_null() {
            return Err("Explorer를 찾을 수 없습니다".into());
        }
        SendMessageTimeoutW(prog, 0x052c, 0xd, 1, SMTO_ABORTIFHUNG, 1000, null_mut());
        let mut icons: HWND = null_mut();
        EnumWindows(Some(find), &mut icons as *mut HWND as isize);
        if icons.is_null() {
            return Err("바탕화면 아이콘 창을 찾지 못했습니다".into());
        }
        let raised = icons == prog
            && GetWindowLongW(prog, GWL_EXSTYLE) as u32 & WS_EX_NOREDIRECTIONBITMAP != 0;
        let parent = if raised {
            prog
        } else {
            FindWindowExW(null_mut(), icons, w!("WorkerW"), null())
        };
        if parent.is_null() {
            return Err("배경 레이어를 찾지 못했습니다".into());
        }
        let style = GetWindowLongW(win, GWL_STYLE) as u32;
        SetWindowLongW(
            win,
            GWL_STYLE,
            ((style & !(WS_POPUP | WS_CAPTION | WS_THICKFRAME)) | WS_CHILD) as i32,
        );
        let ex = GetWindowLongW(win, GWL_EXSTYLE) as u32;
        SetWindowLongW(
            win,
            GWL_EXSTYLE,
            ((ex & !WS_EX_APPWINDOW)
                | WS_EX_TOOLWINDOW
                | WS_EX_NOACTIVATE
                | if raised { WS_EX_LAYERED } else { 0 }) as i32,
        );
        if raised {
            SetLayeredWindowAttributes(win, 0, 255, LWA_ALPHA);
        }
        SetParent(win, parent);
        if GetParent(win) != parent {
            return Err(format!(
                "Explorer 연결 실패 {}",
                std::io::Error::last_os_error()
            ));
        }
        let mut p = POINT { x: d.x, y: d.y };
        ScreenToClient(parent, &mut p);
        let after = if raised {
            FindWindowExW(prog, null_mut(), w!("SHELLDLL_DefView"), null())
        } else {
            HWND_TOP
        };
        if SetWindowPos(
            win,
            after,
            p.x,
            p.y,
            d.w,
            d.h,
            SWP_NOACTIVATE | SWP_FRAMECHANGED | SWP_SHOWWINDOW,
        ) == 0
        {
            return Err("배경 위치 지정 실패".into());
        }
        Ok(())
    }
}
#[derive(serde::Serialize)]
pub struct Input {
    x: i32,
    y: i32,
    pub down: bool,
    pub press: Option<[i32; 2]>,
    pub cpu: f64,
    pub ram: u32,
    #[serde(flatten)]
    pub levels: crate::audio::Levels,
    pub cover: Vec<[i32; 4]>,
}
#[derive(Default)]
pub struct Stats(u64, u64, f64, u32, Vec<[i32; 4]>);
fn ticks(t: FILETIME) -> u64 {
    ((t.dwHighDateTime as u64) << 32) + t.dwLowDateTime as u64
}
impl Stats {
    pub fn sample(&mut self, levels: crate::audio::Levels, refresh: bool, scan: bool) -> Input {
        unsafe {
            let mut p = POINT::default();
            GetCursorPos(&mut p);
            if refresh {
                let (mut i, mut k, mut u) = (
                    FILETIME::default(),
                    FILETIME::default(),
                    FILETIME::default(),
                );
                if GetSystemTimes(&mut i, &mut k, &mut u) != 0 {
                    let total = ticks(k) + ticks(u);
                    if total > self.1 {
                        self.2 = (1.
                            - ticks(i).saturating_sub(self.0) as f64 / (total - self.1) as f64)
                            .clamp(0., 1.);
                    }
                    self.0 = ticks(i);
                    self.1 = total;
                }
                let mut m = MEMORYSTATUSEX::default();
                m.dwLength = std::mem::size_of_val(&m) as u32;
                if GlobalMemoryStatusEx(&mut m) != 0 {
                    self.3 = m.dwMemoryLoad;
                }
            }
            if scan {
                self.4.clear();
                EnumWindows(Some(visible), &mut self.4 as *mut _ as isize);
            }
            let (down, press) = crate::hit::sample();
            Input {
                x: p.x,
                y: p.y,
                down,
                press,
                cpu: self.2,
                ram: self.3,
                levels,
                cover: self.4.clone(),
            }
        }
    }
}

unsafe extern "system" fn visible(h: HWND, data: LPARAM) -> windows_sys::core::BOOL {
    use windows_sys::Win32::Graphics::Dwm::*;
    if IsWindowVisible(h) == 0
        || IsIconic(h) != 0
        || GetWindowLongW(h, GWL_EXSTYLE) as u32 & (WS_EX_TRANSPARENT | WS_EX_TOOLWINDOW) != 0
    {
        return 1;
    }
    let mut name = [0; 128];
    let len = GetClassNameW(h, name.as_mut_ptr(), 128);
    if matches!(
        String::from_utf16_lossy(&name[..len as usize]).as_str(),
        "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd"
    ) {
        return 1;
    }
    let mut cloaked = 0u32;
    DwmGetWindowAttribute(h, DWMWA_CLOAKED as u32, &mut cloaked as *mut _ as _, 4);
    let mut r = RECT::default();
    if cloaked == 0 && GetClientRect(h, &mut r) != 0 && r.right > 200 && r.bottom > 200 {
        let mut pt = POINT::default();
        ClientToScreen(h, &mut pt);
        (*(data as *mut Vec<[i32; 4]>)).push([pt.x, pt.y, pt.x + r.right, pt.y + r.bottom]);
    }
    1
}
