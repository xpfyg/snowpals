use std::mem::size_of;
use tauri::WebviewWindow;
use windows_sys::Win32::Foundation::{BOOL, HWND, LPARAM, POINT, RECT};
use windows_sys::Win32::Graphics::Dwm::{
    DwmGetWindowAttribute, DWMWA_CLOAKED, DWMWA_EXTENDED_FRAME_BOUNDS,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    EnumWindows, FindWindowW, GetClassNameW, GetCursorPos, GetForegroundWindow, GetWindowLongPtrW,
    GetWindowRect, GetWindowTextLengthW, GetWindowThreadProcessId, IsIconic, IsWindowVisible,
    SetWindowLongPtrW, SetWindowPos, GWL_EXSTYLE, HWND_TOPMOST, SWP_NOACTIVATE, SWP_NOMOVE,
    SWP_NOSIZE, WS_EX_LAYERED, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_EX_TRANSPARENT,
};

use super::{cursor_to_logical, to_logical, CursorPos, Rect, Surfaces};

fn window_class_name(hwnd: HWND) -> String {
    let mut buf = [0u16; 128];
    let len = unsafe { GetClassNameW(hwnd, buf.as_mut_ptr(), buf.len() as i32) };
    if len <= 0 {
        return String::new();
    }
    String::from_utf16_lossy(&buf[..len as usize])
}

fn is_shell_class(cls: &str) -> bool {
    matches!(
        cls,
        "Progman" | "WorkerW" | "Shell_TrayWnd" | "Shell_SecondaryTrayWnd"
    )
}

struct EnumCtx {
    my_pid: u32,
    origin_phys: (f64, f64),
    size_phys: (f64, f64),
    scale: f64,
    out: Vec<Rect>,
}

unsafe extern "system" fn enum_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
    let ctx = &mut *(lparam as *mut EnumCtx);

    if IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 {
        return 1;
    }

    let mut pid: u32 = 0;
    GetWindowThreadProcessId(hwnd, &mut pid);
    if pid == ctx.my_pid {
        return 1;
    }

    let ex = GetWindowLongPtrW(hwnd, GWL_EXSTYLE) as u32;
    if (ex & WS_EX_TOOLWINDOW) != 0 {
        return 1;
    }
    if (ex & WS_EX_LAYERED) != 0 && (ex & WS_EX_TRANSPARENT) != 0 {
        return 1;
    }

    let mut cloaked: i32 = 0;
    if DwmGetWindowAttribute(
        hwnd,
        DWMWA_CLOAKED as u32,
        &mut cloaked as *mut _ as *mut _,
        size_of::<i32>() as u32,
    ) == 0
        && cloaked != 0
    {
        return 1;
    }

    let cls = window_class_name(hwnd);
    if is_shell_class(&cls) {
        return 1;
    }

    let mut rc = RECT {
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
    };
    let ok = DwmGetWindowAttribute(
        hwnd,
        DWMWA_EXTENDED_FRAME_BOUNDS as u32,
        &mut rc as *mut _ as *mut _,
        size_of::<RECT>() as u32,
    ) == 0
        || GetWindowRect(hwnd, &mut rc) != 0;
    if !ok {
        return 1;
    }

    let pw = (rc.right - rc.left) as f64;
    let ph = (rc.bottom - rc.top) as f64;
    let s = if ctx.scale > 0.0 { ctx.scale } else { 1.0 };
    if pw / s <= 80.0 || ph / s <= 40.0 {
        return 1;
    }

    let title_len = GetWindowTextLengthW(hwnd);
    if title_len == 0 && (pw / s < 300.0 || ph / s < 200.0) {
        return 1;
    }

    let ox = ctx.origin_phys.0;
    let oy = ctx.origin_phys.1;
    let sw = ctx.size_phys.0;
    let sh = ctx.size_phys.1;
    if (rc.right as f64) <= ox
        || (rc.left as f64) >= ox + sw
        || (rc.bottom as f64) <= oy
        || (rc.top as f64) >= oy + sh
    {
        return 1;
    }

    ctx.out.push(to_logical(
        hwnd as usize as u64,
        rc.left as f64,
        rc.top as f64,
        pw,
        ph,
        ctx.origin_phys,
        ctx.scale,
    ));

    1
}

pub fn surfaces(origin_phys: (f64, f64), screen_size_phys: (f64, f64), scale: f64) -> Surfaces {
    let my_pid = std::process::id();
    let mut ctx = EnumCtx {
        my_pid,
        origin_phys,
        size_phys: screen_size_phys,
        scale,
        out: Vec::new(),
    };

    unsafe {
        EnumWindows(Some(enum_proc), &mut ctx as *mut EnumCtx as LPARAM);
    }

    // Taskbar (Shell_TrayWnd)
    let mut bar = None;
    let tray_class: Vec<u16> = "Shell_TrayWnd\0".encode_utf16().collect();
    unsafe {
        let tb = FindWindowW(tray_class.as_ptr(), std::ptr::null());
        if !tb.is_null() && IsWindowVisible(tb) != 0 {
            let mut rc = RECT {
                left: 0,
                top: 0,
                right: 0,
                bottom: 0,
            };
            if GetWindowRect(tb, &mut rc) != 0 {
                let pw = (rc.right - rc.left) as f64;
                let ph = (rc.bottom - rc.top) as f64;
                if pw > ph && (rc.top as f64) > origin_phys.1 + screen_size_phys.1 * 0.6 {
                    bar = Some(to_logical(
                        1,
                        rc.left as f64,
                        rc.top as f64,
                        pw,
                        ph,
                        origin_phys,
                        scale,
                    ));
                }
            }
        }
    }

    // Fullscreen foreground app check
    let mut fullscreen = false;
    unsafe {
        let fg = GetForegroundWindow();
        if !fg.is_null() {
            let mut fg_pid: u32 = 0;
            GetWindowThreadProcessId(fg, &mut fg_pid);
            let cls = window_class_name(fg);
            if fg_pid != my_pid && !is_shell_class(&cls) {
                let mut rc = RECT {
                    left: 0,
                    top: 0,
                    right: 0,
                    bottom: 0,
                };
                if GetWindowRect(fg, &mut rc) != 0 {
                    let ox = origin_phys.0;
                    let oy = origin_phys.1;
                    let sw = screen_size_phys.0;
                    let sh = screen_size_phys.1;
                    if (rc.left as f64) <= ox + 2.0
                        && (rc.top as f64) <= oy + 2.0
                        && (rc.right as f64) >= ox + sw - 2.0
                        && (rc.bottom as f64) >= oy + sh - 2.0
                    {
                        fullscreen = true;
                    }
                }
            }
        }
    }

    Surfaces {
        windows: ctx.out,
        bar,
        fullscreen,
    }
}

pub fn cursor(origin_phys: (f64, f64), scale: f64) -> Option<CursorPos> {
    let mut pt = POINT { x: 0, y: 0 };
    let ok = unsafe { GetCursorPos(&mut pt) };
    if ok == 0 {
        return None;
    }
    Some(cursor_to_logical(pt.x as f64, pt.y as f64, origin_phys, scale))
}

pub fn setup_overlay(win: &WebviewWindow) {
    if let Ok(hwnd) = win.hwnd() {
        let h = hwnd.0 as HWND;
        unsafe {
            let ex = GetWindowLongPtrW(h, GWL_EXSTYLE);
            let next = ex | (WS_EX_TOOLWINDOW as isize) | (WS_EX_NOACTIVATE as isize);
            SetWindowLongPtrW(h, GWL_EXSTYLE, next);
        }
        maintain_topmost(win);
    }
}

pub fn maintain_topmost(win: &WebviewWindow) {
    if let Ok(hwnd) = win.hwnd() {
        let h = hwnd.0 as HWND;
        unsafe {
            SetWindowPos(
                h,
                HWND_TOPMOST,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
            );
        }
    }
}
