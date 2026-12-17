use std::collections::HashMap;
use std::ffi::{c_void, CStr};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};

use core_foundation::array::CFArray;
use core_foundation::base::{CFType, TCFType};
use core_foundation::boolean::CFBoolean;
use core_foundation::dictionary::CFDictionary;
use core_foundation::number::CFNumber;
use core_foundation::string::CFString;
use core_graphics::display::{
    kCGNullWindowID, kCGWindowListExcludeDesktopElements, kCGWindowListOptionOnScreenOnly,
    CGDisplay, CGWindowListCopyWindowInfo,
};
use core_graphics::event::CGEvent;
use core_graphics::event_source::{CGEventSource, CGEventSourceStateID};
use core_graphics::geometry::{CGPoint, CGRect, CGSize};
use objc2::MainThreadMarker;
use objc2_app_kit::{
    NSApplicationActivationPolicy, NSRunningApplication, NSScreen, NSWindow,
    NSWindowCollectionBehavior,
};
use tauri::WebviewWindow;

use super::{CursorPos, Rect, Surfaces};

extern "C" {
    fn CFPreferencesCopyAppValue(
        key: core_foundation::string::CFStringRef,
        application_id: core_foundation::string::CFStringRef,
    ) -> core_foundation::base::CFTypeRef;
}

type CoreDockGetRectFn = unsafe extern "C" fn(*mut CGRect);
type CoreDockGetOrientationFn = unsafe extern "C" fn(*mut i32, *mut i32);

struct DockApi {
    get_rect: Option<CoreDockGetRectFn>,
    get_ori: Option<CoreDockGetOrientationFn>,
}

fn dock_api() -> &'static DockApi {
    static API: OnceLock<DockApi> = OnceLock::new();
    API.get_or_init(|| unsafe {
        let r_sym = libc::dlsym(
            libc::RTLD_DEFAULT,
            CStr::from_bytes_with_nul_unchecked(b"CoreDockGetRect\0").as_ptr(),
        );
        let o_sym = libc::dlsym(
            libc::RTLD_DEFAULT,
            CStr::from_bytes_with_nul_unchecked(b"CoreDockGetOrientationAndPinning\0").as_ptr(),
        );
        DockApi {
            get_rect: if r_sym.is_null() {
                None
            } else {
                Some(std::mem::transmute::<*mut c_void, CoreDockGetRectFn>(r_sym))
            },
            get_ori: if o_sym.is_null() {
                None
            } else {
                Some(std::mem::transmute::<*mut c_void, CoreDockGetOrientationFn>(
                    o_sym,
                ))
            },
        }
    })
}

struct DockPrefsCache {
    fetched: Instant,
    autohide: bool,
    est_width: f64,
}

fn dock_prefs(screen_w: f64) -> (bool, f64) {
    static CACHE: OnceLock<Mutex<DockPrefsCache>> = OnceLock::new();
    let lock = CACHE.get_or_init(|| {
        Mutex::new(DockPrefsCache {
            fetched: Instant::now() - Duration::from_secs(10),
            autohide: false,
            est_width: 560.0,
        })
    });
    let mut guard = lock.lock().unwrap();
    if guard.fetched.elapsed() < Duration::from_secs(5) {
        return (guard.autohide, guard.est_width);
    }

    let app_id = CFString::new("com.apple.dock");
    let autohide = unsafe {
        let k = CFString::new("autohide");
        let v = CFPreferencesCopyAppValue(k.as_concrete_TypeRef(), app_id.as_concrete_TypeRef());
        if v.is_null() {
            false
        } else {
            let cf = CFType::wrap_under_create_rule(v);
            cf.downcast::<CFBoolean>().map(bool::from).unwrap_or(false)
        }
    };

    let tile_size = unsafe {
        let k = CFString::new("tilesize");
        let v = CFPreferencesCopyAppValue(k.as_concrete_TypeRef(), app_id.as_concrete_TypeRef());
        if v.is_null() {
            52.0
        } else {
            let cf = CFType::wrap_under_create_rule(v);
            cf.downcast::<CFNumber>()
                .and_then(|n| n.to_f64())
                .unwrap_or(52.0)
        }
    };

    let pers_count = unsafe {
        let k = CFString::new("persistent-apps");
        let v = CFPreferencesCopyAppValue(k.as_concrete_TypeRef(), app_id.as_concrete_TypeRef());
        if v.is_null() {
            10usize
        } else {
            let cf = CFType::wrap_under_create_rule(v);
            cf.downcast::<CFArray<*const c_void>>()
                .map(|a| a.len() as usize)
                .unwrap_or(10)
        }
    };

    let total_tiles = (pers_count + 4).max(6) as f64;
    let raw_w = total_tiles * (tile_size + 6.4) + 36.0;
    let est_w = raw_w.clamp(340.0, (screen_w - 40.0).max(340.0));

    guard.fetched = Instant::now();
    guard.autohide = autohide;
    guard.est_width = est_w;
    (autohide, est_w)
}

fn dict_i64(dict: &CFDictionary<CFString, CFType>, key: &str) -> Option<i64> {
    let k = CFString::new(key);
    dict.find(&k)
        .and_then(|v| v.downcast::<CFNumber>())
        .and_then(|n| n.to_i64())
}

fn dict_f64(dict: &CFDictionary<CFString, CFType>, key: &str) -> Option<f64> {
    let k = CFString::new(key);
    dict.find(&k)
        .and_then(|v| v.downcast::<CFNumber>())
        .and_then(|n| n.to_f64())
}

fn dict_bool(dict: &CFDictionary<CFString, CFType>, key: &str) -> Option<bool> {
    let k = CFString::new(key);
    dict.find(&k)
        .and_then(|v| v.downcast::<CFBoolean>())
        .map(bool::from)
}

fn dict_string(dict: &CFDictionary<CFString, CFType>, key: &str) -> Option<String> {
    let k = CFString::new(key);
    dict.find(&k)
        .and_then(|v| v.downcast::<CFString>())
        .map(|s| s.to_string())
}

fn dict_rect(dict: &CFDictionary<CFString, CFType>, key: &str) -> Option<(f64, f64, f64, f64)> {
    let k = CFString::new(key);
    let raw = dict
        .find(&k)?
        .downcast::<CFDictionary<*const c_void, *const c_void>>()?;
    let sub: CFDictionary<CFString, CFType> =
        unsafe { CFDictionary::wrap_under_get_rule(raw.as_concrete_TypeRef()) };
    let x = dict_f64(&sub, "X")?;
    let y = dict_f64(&sub, "Y")?;
    let w = dict_f64(&sub, "Width")?;
    let h = dict_f64(&sub, "Height")?;
    Some((x, y, w, h))
}

fn is_regular_visible_app(pid: i32) -> bool {
    static PID_CACHE: OnceLock<Mutex<HashMap<i32, (Instant, bool)>>> = OnceLock::new();
    let lock = PID_CACHE.get_or_init(|| Mutex::new(HashMap::new()));
    let mut guard = lock.lock().unwrap();
    if let Some(&(ts, ok)) = guard.get(&pid) {
        if ts.elapsed() < Duration::from_secs(2) {
            return ok;
        }
    }
    let ok = match NSRunningApplication::runningApplicationWithProcessIdentifier(pid) {
        Some(app) => {
            !app.isTerminated()
                && !app.isHidden()
                && app.activationPolicy() == NSApplicationActivationPolicy::Regular
        }
        None => false,
    };
    if guard.len() > 128 {
        guard.retain(|_, (ts, _)| ts.elapsed() < Duration::from_secs(10));
    }
    guard.insert(pid, (Instant::now(), ok));
    ok
}

pub fn surfaces(origin_phys: (f64, f64), screen_size_phys: (f64, f64), scale: f64) -> Surfaces {
    let s = if scale > 0.0 { scale } else { 1.0 };
    let origin_x = origin_phys.0 / s;
    let origin_y = origin_phys.1 / s;
    let screen_w = screen_size_phys.0 / s;
    let screen_h = screen_size_phys.1 / s;
    let my_pid = std::process::id() as i64;

    let mut windows = Vec::new();
    let mut menu_bar_visible = false;
    let mut fullscreen_candidates: Vec<(f64, f64, f64, f64, String)> = Vec::new();

    unsafe {
        let opts = kCGWindowListOptionOnScreenOnly | kCGWindowListExcludeDesktopElements;
        let arr_ref = CGWindowListCopyWindowInfo(opts, kCGNullWindowID);
        if !arr_ref.is_null() {
            let arr: CFArray<CFDictionary<CFString, CFType>> =
                CFArray::wrap_under_create_rule(arr_ref as *const _);
            for dict in arr.iter() {
                let layer = dict_i64(&dict, "kCGWindowLayer").unwrap_or(-1);
                let onscreen = dict_bool(&dict, "kCGWindowIsOnscreen").unwrap_or(true);
                let alpha = dict_f64(&dict, "kCGWindowAlpha").unwrap_or(1.0);

                // Detect primary-screen menu bar visibility (layer 24 owned by Window Server)
                if layer == 24 && onscreen && alpha >= 0.5 {
                    let owner = dict_string(&dict, "kCGWindowOwnerName").unwrap_or_default();
                    if owner == "Window Server" {
                        if let Some((bx, by, bw, _bh)) = dict_rect(&dict, "kCGWindowBounds") {
                            let lx = bx - origin_x;
                            let ly = by - origin_y;
                            if lx < screen_w && lx + bw > 0.0 && ly <= 4.0 {
                                menu_bar_visible = true;
                            }
                        }
                    }
                    continue;
                }

                if layer != 0 {
                    continue;
                }
                let pid = dict_i64(&dict, "kCGWindowOwnerPID").unwrap_or(-1);
                if pid <= 0 || pid == my_pid {
                    continue;
                }
                if !onscreen {
                    continue;
                }
                if dict_i64(&dict, "kCGWindowStoreType") == Some(0) {
                    continue;
                }
                if dict_i64(&dict, "kCGWindowSharingState") == Some(0) {
                    continue;
                }
                if alpha < 0.05 {
                    continue;
                }
                let owner = dict_string(&dict, "kCGWindowOwnerName").unwrap_or_default();
                if matches!(
                    owner.as_str(),
                    "" | "Dock"
                        | "程序坞"
                        | "Wallpaper"
                        | "Window Server"
                        | "Control Center"
                        | "ControlCenter"
                        | "控制中心"
                        | "Notification Center"
                        | "NotificationCenter"
                        | "通知中心"
                        | "WindowManager"
                        | "Screenshot"
                        | "截屏"
                        | "screencaptureui"
                ) {
                    continue;
                }
                if !is_regular_visible_app(pid as i32) {
                    continue;
                }
                let Some((bx, by, bw, bh)) = dict_rect(&dict, "kCGWindowBounds") else {
                    continue;
                };
                if bw <= 80.0 || bh <= 40.0 {
                    continue;
                }
                let lx = bx - origin_x;
                let ly = by - origin_y;
                if lx + bw <= 0.0 || lx >= screen_w || ly + bh <= 0.0 || ly >= screen_h {
                    continue;
                }

                let notch_safe_top = (screen_h * 0.055).max(56.0);
                if lx <= 2.0
                    && lx + bw >= screen_w - 2.0
                    && ly <= notch_safe_top
                    && ly + bh >= screen_h - 2.0
                {
                    fullscreen_candidates.push((lx, ly, bw, bh, owner.clone()));
                }

                // Maximized / workspace-filling windows act as backdrop: don't put a snow strip under the menu bar
                if bw >= screen_w * 0.96 && ly <= 56.0 && ly + bh >= screen_h - 96.0 {
                    continue;
                }
                let id = dict_i64(&dict, "kCGWindowNumber").unwrap_or(0) as u64;
                windows.push(Rect {
                    id,
                    x: (lx * 10.0).round() / 10.0,
                    y: (ly * 10.0).round() / 10.0,
                    w: (bw * 10.0).round() / 10.0,
                    h: (bh * 10.0).round() / 10.0,
                });
            }
        }
    }

    let fullscreen = fullscreen_candidates.iter().any(|&(_lx, ly, _bw, _bh, ref owner)| {
        let is_finder = matches!(owner.as_str(), "Finder" | "访达");
        if is_finder && menu_bar_visible {
            return false;
        }
        !menu_bar_visible || ly <= 2.0
    });

    // Dock detection with anti-jitter during hover magnification
    let (autohide, est_w) = dock_prefs(screen_w);
    let cur = cursor(origin_phys, scale);
    let auto_hidden_offscreen = autohide && cur.map(|c| c.y < screen_h - 96.0).unwrap_or(true);

    static LAST_BAR: OnceLock<Mutex<Option<Rect>>> = OnceLock::new();
    let last_bar_lock = LAST_BAR.get_or_init(|| Mutex::new(None));

    let mut bar = None;
    if !auto_hidden_offscreen {
        // Freeze bar rect while cursor hovers over Dock so magnification doesn't jitter snow/trees/critters
        let frozen = {
            let prev = last_bar_lock.lock().unwrap();
            if let (Some(ref p), Some(c)) = (&*prev, cur) {
                let on_primary = p.x + p.w > 24.0 && p.x < screen_w - 24.0 && p.y < screen_h;
                if on_primary
                    && c.x >= p.x - 36.0
                    && c.x <= p.x + p.w + 36.0
                    && c.y >= p.y - 26.0
                    && c.y <= p.y + p.h + 26.0
                {
                    Some(p.clone())
                } else {
                    None
                }
            } else {
                None
            }
        };

        if let Some(f) = frozen {
            bar = Some(f);
        } else {
            let api = dock_api();
            if let (Some(get_rect), Some(get_ori)) = (api.get_rect, api.get_ori) {
                let mut rect = CGRect::new(&CGPoint::new(0.0, 0.0), &CGSize::new(0.0, 0.0));
                let mut ori: i32 = 0;
                let mut pin: i32 = 0;
                unsafe {
                    get_rect(&mut rect);
                    get_ori(&mut ori, &mut pin);
                }
                if ori == 2 && rect.size.width > 60.0 && rect.size.height > 16.0 {
                    let inset = 7.0;
                    let bx = rect.origin.x - origin_x + inset;
                    let by = rect.origin.y - origin_y + 4.0;
                    let bw = (rect.size.width - inset * 2.0).max(60.0);
                    let bh = rect.size.height;
                    bar = clamp_dock_rect(bx, by, bw, bh, screen_w, screen_h);
                }
            } else if !autohide {
                let est_h = 64.0;
                let bx = (screen_w - est_w) * 0.5;
                let by = screen_h - est_h;
                bar = clamp_dock_rect(bx, by, est_w, est_h, screen_w, screen_h);
            }
            *last_bar_lock.lock().unwrap() = bar.clone();
        }
    } else {
        *last_bar_lock.lock().unwrap() = None;
    }

    Surfaces {
        windows,
        bar,
        fullscreen,
    }
}

/// Clamp a bottom Dock rect to the primary monitor, returning None if Dock hopped to a side monitor.
fn clamp_dock_rect(
    bx: f64,
    by: f64,
    bw: f64,
    bh: f64,
    screen_w: f64,
    screen_h: f64,
) -> Option<Rect> {
    if by <= 20.0 || by >= screen_h {
        return None;
    }
    let clamped_x = bx.max(0.0);
    let clamped_right = (bx + bw).min(screen_w);
    let clamped_w = clamped_right - clamped_x;
    if clamped_w < 60.0 {
        return None;
    }
    Some(Rect {
        id: 1,
        x: (clamped_x * 10.0).round() / 10.0,
        y: (by * 10.0).round() / 10.0,
        w: (clamped_w * 10.0).round() / 10.0,
        h: (bh * 10.0).round() / 10.0,
    })
}

pub fn cursor(origin_phys: (f64, f64), scale: f64) -> Option<CursorPos> {
    let s = if scale > 0.0 { scale } else { 1.0 };
    let origin_x = origin_phys.0 / s;
    let origin_y = origin_phys.1 / s;
    let source = CGEventSource::new(CGEventSourceStateID::HIDSystemState).ok()?;
    let event = CGEvent::new(source).ok()?;
    let loc = event.location();
    Some(CursorPos {
        x: ((loc.x - origin_x) * 2.0).round() / 2.0,
        y: ((loc.y - origin_y) * 2.0).round() / 2.0,
    })
}

pub fn setup_overlay(win: &WebviewWindow) {
    if let Ok(ptr) = win.ns_window() {
        unsafe {
            let ns_win = &*(ptr as *const NSWindow);
            // kCGStatusWindowLevel (25) + 1 = 26, sits above Dock (20)
            ns_win.setLevel(26);
            ns_win.setCollectionBehavior(
                NSWindowCollectionBehavior::CanJoinAllSpaces
                    | NSWindowCollectionBehavior::Stationary
                    | NSWindowCollectionBehavior::IgnoresCycle,
            );
            ns_win.setHasShadow(false);
            if let Some(mtm) = MainThreadMarker::new() {
                let screens = NSScreen::screens(mtm);
                if let Some(screen) = screens.firstObject() {
                    ns_win.setFrame_display(screen.frame(), true);
                }
            }
        }
    }
}

pub fn place_overlay(win: &WebviewWindow, x: i32, y: i32, w: u32, h: u32) {
    let _ = win.set_position(tauri::PhysicalPosition::new(x, y));
    let _ = win.set_size(tauri::PhysicalSize::new(w, h));
    setup_overlay(win);
}

pub fn set_visible(win: &WebviewWindow, visible: bool) {
    if visible {
        let _ = win.show();
        setup_overlay(win);
        set_ignore_cursor(win, true);
    } else {
        set_ignore_cursor(win, true);
        let _ = win.hide();
    }
}

pub fn maintain_topmost(_win: &WebviewWindow) {}

pub fn set_ignore_cursor(win: &WebviewWindow, ignore: bool) {
    let _ = win.set_ignore_cursor_events(ignore);
}

pub fn is_display_asleep() -> bool {
    CGDisplay::main().is_asleep()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn clamp_dock_rect_ignores_side_monitor_dock() {
        // Dock moved to a left external display
        assert_eq!(clamp_dock_rect(-1600.0, 920.0, 900.0, 65.0, 1512.0, 982.0), None);
        // Dock moved to a right external display
        assert_eq!(clamp_dock_rect(1700.0, 920.0, 900.0, 65.0, 1512.0, 982.0), None);
        // Dock on primary display
        let bar = clamp_dock_rect(245.0, 921.0, 1022.0, 65.0, 1512.0, 982.0).unwrap();
        assert_eq!(bar.x, 245.0);
        assert_eq!(bar.w, 1022.0);
    }
}
