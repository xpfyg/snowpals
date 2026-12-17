use core::ffi::c_void;
use std::mem::size_of;
use tauri::WebviewWindow;
use windows_sys::Win32::Foundation::{BOOL, HWND, LPARAM, LRESULT, POINT, RECT, WPARAM};
use windows_sys::Win32::Graphics::Dwm::{
    DwmEnableBlurBehindWindow, DwmExtendFrameIntoClientArea, DwmGetWindowAttribute,
    DwmSetWindowAttribute, DWMNCRP_ENABLED, DWMWA_BORDER_COLOR, DWMWA_CLOAKED, DWMWA_COLOR_NONE,
    DWMWA_EXTENDED_FRAME_BOUNDS, DWMWA_NCRENDERING_POLICY, DWMWA_WINDOW_CORNER_PREFERENCE,
    DWMWCP_DONOTROUND, DWM_BB_BLURREGION, DWM_BB_ENABLE, DWM_BLURBEHIND,
};
use windows_sys::Win32::Graphics::Gdi::{
    CreateRectRgn, DeleteObject, FillRect, GetStockObject, GetWindowDC, ReleaseDC, BLACK_BRUSH,
    HBRUSH, HDC,
};
use windows_sys::Win32::UI::Controls::MARGINS;
use windows_sys::Win32::UI::Shell::{DefSubclassProc, RemoveWindowSubclass, SetWindowSubclass};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    EnumWindows, FindWindowW, GetClassNameW, GetClientRect, GetCursorPos, GetForegroundWindow,
    GetWindow, GetWindowLongPtrW, GetWindowRect, GetWindowTextLengthW, GetWindowThreadProcessId,
    IsIconic, IsWindowVisible, IsZoomed, SetWindowLongPtrW, SetWindowPos, ShowWindow, GWL_EXSTYLE,
    GWL_STYLE, GW_OWNER, HWND_TOPMOST, SWP_FRAMECHANGED, SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE,
    SW_HIDE, SW_SHOWNOACTIVATE, WM_ERASEBKGND, WM_NCACTIVATE, WM_NCCALCSIZE, WM_NCDESTROY,
    WM_NCPAINT, WS_BORDER, WS_CAPTION, WS_CLIPCHILDREN, WS_CLIPSIBLINGS, WS_DLGFRAME,
    WS_EX_APPWINDOW, WS_EX_CLIENTEDGE, WS_EX_DLGMODALFRAME, WS_EX_LAYERED, WS_EX_NOACTIVATE,
    WS_EX_STATICEDGE, WS_EX_TOOLWINDOW, WS_EX_TOPMOST, WS_EX_TRANSPARENT, WS_EX_WINDOWEDGE,
    WS_MAXIMIZEBOX, WS_MINIMIZEBOX, WS_POPUP, WS_SYSMENU, WS_THICKFRAME,
};

const OVERLAY_SUBCLASS_ID: usize = 0x534E_4F57;

const STRIP_STYLE: u32 = WS_CAPTION
    | WS_THICKFRAME
    | WS_MINIMIZEBOX
    | WS_MAXIMIZEBOX
    | WS_SYSMENU
    | WS_BORDER
    | WS_DLGFRAME;
const STRIP_EXSTYLE: u32 = WS_EX_WINDOWEDGE
    | WS_EX_CLIENTEDGE
    | WS_EX_STATICEDGE
    | WS_EX_DLGMODALFRAME
    | WS_EX_APPWINDOW;
const KEEP_EXSTYLE: u32 = WS_EX_TOOLWINDOW | WS_EX_NOACTIVATE | WS_EX_TOPMOST;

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
        "Progman"
            | "WorkerW"
            | "Shell_TrayWnd"
            | "Shell_SecondaryTrayWnd"
            | "#32768"
            | "Windows.UI.Core.CoreWindow"
            | "XamlExplorerHostIslandWindow"
            | "TopLevelWindowForOverflowXamlIsland"
            | "ForegroundStaging"
            | "MultitaskingViewFrame"
    )
}

unsafe fn visible_window_rect(hwnd: HWND) -> Option<RECT> {
    let mut rc = RECT {
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
    };
    let ok = DwmGetWindowAttribute(
        hwnd,
        DWMWA_EXTENDED_FRAME_BOUNDS as u32,
        &mut rc as *mut _ as *mut c_void,
        size_of::<RECT>() as u32,
    ) == 0
        || GetWindowRect(hwnd, &mut rc) != 0;
    if ok {
        Some(rc)
    } else {
        None
    }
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

    if IsWindowVisible(hwnd) == 0 || IsIconic(hwnd) != 0 || IsZoomed(hwnd) != 0 {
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

    // Skip menus, context popups, owned floating layers, and non-activating overlays without a caption
    let style = GetWindowLongPtrW(hwnd, GWL_STYLE) as u32;
    let has_caption = (style & WS_CAPTION) == WS_CAPTION;
    let owned = !GetWindow(hwnd, GW_OWNER).is_null();
    if !has_caption && (owned || (ex & WS_EX_TOPMOST) != 0 || (ex & WS_EX_NOACTIVATE) != 0) {
        return 1;
    }

    let mut cloaked: i32 = 0;
    if DwmGetWindowAttribute(
        hwnd,
        DWMWA_CLOAKED as u32,
        &mut cloaked as *mut _ as *mut c_void,
        size_of::<i32>() as u32,
    ) == 0
        && cloaked != 0
    {
        return 1;
    }

    // Real desktop app windows always have a non-empty title; untitled layers are IME/shadow/helper windows
    if GetWindowTextLengthW(hwnd) == 0 {
        return 1;
    }

    let cls = window_class_name(hwnd);
    if is_shell_class(&cls) {
        return 1;
    }

    let Some(rc) = visible_window_rect(hwnd) else {
        return 1;
    };

    let pw = (rc.right - rc.left) as f64;
    let ph = (rc.bottom - rc.top) as f64;
    let s = if ctx.scale > 0.0 { ctx.scale } else { 1.0 };
    if pw / s <= 80.0 || ph / s <= 40.0 {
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

    // Skip custom-frameless maximized backdrop windows that span the full work area top-to-bottom
    if pw >= sw * 0.98 && (rc.top as f64) <= oy + 8.0 && (rc.bottom as f64) >= oy + sh - 64.0 * s {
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

    // Taskbar (Shell_TrayWnd): ignore when retracted by auto-hide (rc.top >= screen_bottom - 6)
    let mut bar = None;
    let tray_class: Vec<u16> = "Shell_TrayWnd\0".encode_utf16().collect();
    let screen_bottom = origin_phys.1 + screen_size_phys.1;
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
                let top = rc.top as f64;
                if pw > ph
                    && top > origin_phys.1 + screen_size_phys.1 * 0.6
                    && top < screen_bottom - 6.0
                {
                    bar = Some(to_logical(
                        1,
                        rc.left as f64,
                        top,
                        pw,
                        ph,
                        origin_phys,
                        scale,
                    ));
                }
            }
        }
    }

    // Fullscreen game/video check (exclude normal maximized desktop windows with WS_CAPTION!)
    let mut fullscreen = false;
    unsafe {
        let fg = GetForegroundWindow();
        if !fg.is_null() {
            let mut fg_pid: u32 = 0;
            GetWindowThreadProcessId(fg, &mut fg_pid);
            let cls = window_class_name(fg);
            if fg_pid != my_pid && !is_shell_class(&cls) {
                let style = GetWindowLongPtrW(fg, GWL_STYLE) as u32;
                let zoomed_with_caption = IsZoomed(fg) != 0 && (style & WS_CAPTION) == WS_CAPTION;
                if !zoomed_with_caption {
                    if let Some(rc) = visible_window_rect(fg) {
                        let ox = origin_phys.0;
                        let oy = origin_phys.1;
                        let sw = screen_size_phys.0;
                        let sh = screen_size_phys.1;
                        if (rc.left as f64) <= ox + 1.0
                            && (rc.top as f64) <= oy + 1.0
                            && (rc.right as f64) >= ox + sw - 1.0
                            && (rc.bottom as f64) >= oy + sh - 1.0
                        {
                            fullscreen = true;
                        }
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

unsafe extern "system" fn overlay_subclass_proc(
    hwnd: HWND,
    umsg: u32,
    wparam: WPARAM,
    lparam: LPARAM,
    _uidsubclass: usize,
    _dwrefdata: usize,
) -> LRESULT {
    match umsg {
        // Borderless 100% client area: client_rect == window_rect (top = 0, zero non-client area).
        WM_NCCALCSIZE => 0,
        // Never allow DefWindowProcW to paint a classic Win32 non-client caption or border.
        WM_NCPAINT => 0,
        // Return TRUE directly so DefWindowProcW never invokes xxxDrawCaptionBar on Win10.
        WM_NCACTIVATE => 1,
        // Paint background with stock BLACK_BRUSH (0x00000000 = R:0,G:0,B:0,A:0),
        // which DWM premultiplied-alpha glass composites as 100% transparent.
        WM_ERASEBKGND => {
            let hdc = wparam as HDC;
            if !hdc.is_null() {
                let mut rc = RECT {
                    left: 0,
                    top: 0,
                    right: 0,
                    bottom: 0,
                };
                if GetClientRect(hwnd, &mut rc) != 0 {
                    let brush = GetStockObject(BLACK_BRUSH) as HBRUSH;
                    if !brush.is_null() {
                        FillRect(hdc, &rc, brush);
                    }
                }
            }
            1
        }
        WM_NCDESTROY => {
            let _ = RemoveWindowSubclass(hwnd, Some(overlay_subclass_proc), OVERLAY_SUBCLASS_ID);
            DefSubclassProc(hwnd, umsg, wparam, lparam)
        }
        _ => DefSubclassProc(hwnd, umsg, wparam, lparam),
    }
}

unsafe fn clear_window_surface(h: HWND) {
    let mut rc = RECT {
        left: 0,
        top: 0,
        right: 0,
        bottom: 0,
    };
    if GetWindowRect(h, &mut rc) == 0 {
        return;
    }
    let hdc = GetWindowDC(h);
    if !hdc.is_null() {
        let local_rc = RECT {
            left: 0,
            top: 0,
            right: rc.right - rc.left,
            bottom: rc.bottom - rc.top,
        };
        let brush = GetStockObject(BLACK_BRUSH) as HBRUSH;
        if !brush.is_null() {
            FillRect(hdc, &local_rc, brush);
        }
        ReleaseDC(h, hdc);
    }
}

unsafe fn apply_dwm_glass_and_styles(h: HWND) -> bool {
    let _ = SetWindowSubclass(h, Some(overlay_subclass_proc), OVERLAY_SUBCLASS_ID, 0);

    let mut style_changed = false;
    let cur_style = GetWindowLongPtrW(h, GWL_STYLE) as u32;
    let next_style = (cur_style & !STRIP_STYLE) | WS_POPUP | WS_CLIPSIBLINGS | WS_CLIPCHILDREN;
    if next_style != cur_style {
        SetWindowLongPtrW(h, GWL_STYLE, (next_style as i32) as isize);
        style_changed = true;
    }

    let cur_ex = GetWindowLongPtrW(h, GWL_EXSTYLE) as u32;
    let next_ex = (cur_ex & !STRIP_EXSTYLE) | KEEP_EXSTYLE;
    if next_ex != cur_ex {
        SetWindowLongPtrW(h, GWL_EXSTYLE, (next_ex as i32) as isize);
    }

    // Keep DWM non-client composition ENABLED (DWMNCRP_DISABLED forces classic GDI title-bar
    // painting on Win10) and extend a sheet-of-glass frame across the entire window.
    let ncrp: i32 = DWMNCRP_ENABLED;
    let _ = DwmSetWindowAttribute(
        h,
        DWMWA_NCRENDERING_POLICY as u32,
        &ncrp as *const i32 as *const c_void,
        size_of::<i32>() as u32,
    );
    let margins = MARGINS {
        cxLeftWidth: -1,
        cxRightWidth: -1,
        cyTopHeight: -1,
        cyBottomHeight: -1,
    };
    let _ = DwmExtendFrameIntoClientArea(h, &margins);

    let empty_rgn = CreateRectRgn(0, 0, -1, -1);
    if !empty_rgn.is_null() {
        let bb = DWM_BLURBEHIND {
            dwFlags: DWM_BB_ENABLE | DWM_BB_BLURREGION,
            fEnable: 1,
            hRgnBlur: empty_rgn,
            fTransitionOnMaximized: 0,
        };
        let _ = DwmEnableBlurBehindWindow(h, &bb);
        let _ = DeleteObject(empty_rgn);
    }

    // Suppress Windows 11 1px grey DWM border & rounded-corner clipping on transparent overlay
    let corner_pref: i32 = DWMWCP_DONOTROUND;
    let _ = DwmSetWindowAttribute(
        h,
        DWMWA_WINDOW_CORNER_PREFERENCE as u32,
        &corner_pref as *const i32 as *const c_void,
        size_of::<i32>() as u32,
    );
    let border_none: u32 = DWMWA_COLOR_NONE;
    let _ = DwmSetWindowAttribute(
        h,
        DWMWA_BORDER_COLOR as u32,
        &border_none as *const u32 as *const c_void,
        size_of::<u32>() as u32,
    );

    style_changed
}

pub fn setup_overlay(win: &WebviewWindow) {
    if let Ok(hwnd) = win.hwnd() {
        let h = hwnd.0 as HWND;
        let style_changed = unsafe { apply_dwm_glass_and_styles(h) };
        if style_changed {
            unsafe {
                SetWindowPos(
                    h,
                    HWND_TOPMOST,
                    0,
                    0,
                    0,
                    0,
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED,
                );
                clear_window_surface(h);
            }
        } else {
            maintain_topmost(win);
        }
    }
}

pub fn place_overlay(win: &WebviewWindow, x: i32, y: i32, w: u32, h: u32) {
    if let Ok(hwnd) = win.hwnd() {
        let h_win = hwnd.0 as HWND;
        unsafe {
            let _ = apply_dwm_glass_and_styles(h_win);
            // +1px width avoids Windows DWM exact-monitor fullscreen optimization while keeping
            // vertical height exact and bypassing tao's WS_EX_WINDOWEDGE size adjustment.
            SetWindowPos(
                h_win,
                HWND_TOPMOST,
                x,
                y,
                (w as i32) + 1,
                h as i32,
                SWP_NOACTIVATE | SWP_FRAMECHANGED,
            );
            clear_window_surface(h_win);
        }
    }
}

pub fn set_visible(win: &WebviewWindow, visible: bool) {
    if let Ok(hwnd) = win.hwnd() {
        let h = hwnd.0 as HWND;
        if visible {
            unsafe {
                let _ = apply_dwm_glass_and_styles(h);
                SetWindowPos(
                    h,
                    HWND_TOPMOST,
                    0,
                    0,
                    0,
                    0,
                    SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED,
                );
                clear_window_surface(h);
                ShowWindow(h, SW_SHOWNOACTIVATE);
                clear_window_surface(h);
            }
            set_ignore_cursor(win, true);
        } else {
            set_ignore_cursor(win, true);
            unsafe {
                ShowWindow(h, SW_HIDE);
            }
        }
    }
}

/// Toggle click-through directly via GWL_EXSTYLE so tao never re-applies
/// WS_CAPTION / WS_EX_WINDOWEDGE + SWP_FRAMECHANGED + ShowWindow (which flashes a full-screen frame box).
pub fn set_ignore_cursor(win: &WebviewWindow, ignore: bool) {
    if let Ok(hwnd) = win.hwnd() {
        let h = hwnd.0 as HWND;
        unsafe {
            let cur_ex = GetWindowLongPtrW(h, GWL_EXSTYLE) as u32;
            let base = (cur_ex & !STRIP_EXSTYLE) | KEEP_EXSTYLE;
            let click_through = WS_EX_TRANSPARENT | WS_EX_LAYERED;
            let next_ex = if ignore {
                base | click_through
            } else {
                base & !click_through
            };
            if next_ex != cur_ex {
                SetWindowLongPtrW(h, GWL_EXSTYLE, (next_ex as i32) as isize);
            }
        }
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

pub fn is_display_asleep() -> bool {
    false
}
