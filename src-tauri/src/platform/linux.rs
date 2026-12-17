use std::sync::{Mutex, OnceLock};
use tauri::WebviewWindow;
use x11rb::connection::Connection;
use x11rb::protocol::xproto::{Atom, AtomEnum, ConnectionExt, MapState, Window};
use x11rb::rust_connection::RustConnection;

use super::{cursor_to_logical, to_logical, CursorPos, Rect, Surfaces};

struct X11State {
    conn: RustConnection,
    root: Window,
    net_client_list_stacking: Atom,
    net_wm_pid: Atom,
    net_wm_state: Atom,
    net_wm_state_hidden: Atom,
    net_wm_state_fullscreen: Atom,
    net_frame_extents: Atom,
    net_workarea: Atom,
    net_active_window: Atom,
}

fn intern(conn: &RustConnection, name: &[u8]) -> Option<Atom> {
    conn.intern_atom(false, name).ok()?.reply().ok().map(|r| r.atom)
}

fn x11_state() -> Option<&'static Mutex<X11State>> {
    static STATE: OnceLock<Option<Mutex<X11State>>> = OnceLock::new();
    STATE
        .get_or_init(|| {
            let wayland = std::env::var_os("WAYLAND_DISPLAY").is_some();
            let display = std::env::var_os("DISPLAY").filter(|v| !v.is_empty());
            if wayland && display.is_none() {
                return None;
            }
            let (conn, screen_num) = RustConnection::connect(None).ok()?;
            let root = conn.setup().roots.get(screen_num)?.root;
            let state = X11State {
                net_client_list_stacking: intern(&conn, b"_NET_CLIENT_LIST_STACKING")?,
                net_wm_pid: intern(&conn, b"_NET_WM_PID")?,
                net_wm_state: intern(&conn, b"_NET_WM_STATE")?,
                net_wm_state_hidden: intern(&conn, b"_NET_WM_STATE_HIDDEN")?,
                net_wm_state_fullscreen: intern(&conn, b"_NET_WM_STATE_FULLSCREEN")?,
                net_frame_extents: intern(&conn, b"_NET_FRAME_EXTENTS")?,
                net_workarea: intern(&conn, b"_NET_WORKAREA")?,
                net_active_window: intern(&conn, b"_NET_ACTIVE_WINDOW")?,
                conn,
                root,
            };
            Some(Mutex::new(state))
        })
        .as_ref()
}

fn get_u32_list(conn: &RustConnection, win: Window, prop: Atom, ty: AtomEnum) -> Vec<u32> {
    let Ok(cookie) = conn.get_property(false, win, prop, ty, 0, 1024) else {
        return Vec::new();
    };
    let Ok(reply) = cookie.reply() else {
        return Vec::new();
    };
    reply
        .value32()
        .map(|iter| iter.collect())
        .unwrap_or_default()
}

pub fn surfaces(origin_phys: (f64, f64), screen_size_phys: (f64, f64), scale: f64) -> Surfaces {
    let Some(lock) = x11_state() else {
        return Surfaces::default();
    };
    let Ok(st) = lock.lock() else {
        return Surfaces::default();
    };

    let my_pid = std::process::id();
    let s = if scale > 0.0 { scale } else { 1.0 };

    // _NET_CLIENT_LIST_STACKING is bottom-to-top; reverse for front-to-back
    let mut list = get_u32_list(&st.conn, st.root, st.net_client_list_stacking, AtomEnum::WINDOW);
    list.reverse();

    let mut windows = Vec::new();
    for win in list {
        let pids = get_u32_list(&st.conn, win, st.net_wm_pid, AtomEnum::CARDINAL);
        if pids.first().copied() == Some(my_pid) {
            continue;
        }
        let states = get_u32_list(&st.conn, win, st.net_wm_state, AtomEnum::ATOM);
        if states.contains(&st.net_wm_state_hidden) {
            continue;
        }
        let Ok(attrs) = st.conn.get_window_attributes(win).and_then(|c| Ok(c.reply())) else {
            continue;
        };
        let Ok(attrs) = attrs else {
            continue;
        };
        if attrs.map_state != MapState::VIEWABLE {
            continue;
        }
        let Ok(geom_cookie) = st.conn.get_geometry(win) else {
            continue;
        };
        let Ok(geom) = geom_cookie.reply() else {
            continue;
        };
        let Ok(tr_cookie) = st.conn.translate_coordinates(win, st.root, 0, 0) else {
            continue;
        };
        let Ok(tr) = tr_cookie.reply() else {
            continue;
        };

        let extents = get_u32_list(&st.conn, win, st.net_frame_extents, AtomEnum::CARDINAL);
        let (fl, fr, ft, fb) = if extents.len() >= 4 {
            (
                extents[0] as f64,
                extents[1] as f64,
                extents[2] as f64,
                extents[3] as f64,
            )
        } else {
            (0.0, 0.0, 0.0, 0.0)
        };

        let px = tr.dst_x as f64 - fl;
        let py = tr.dst_y as f64 - ft;
        let pw = geom.width as f64 + fl + fr;
        let ph = geom.height as f64 + ft + fb;

        if pw / s <= 80.0 || ph / s <= 40.0 {
            continue;
        }
        windows.push(to_logical(
            win as u64,
            px,
            py,
            pw,
            ph,
            origin_phys,
            scale,
        ));
    }

    // Bottom panel from _NET_WORKAREA bottom gap
    let mut bar = None;
    let wa = get_u32_list(&st.conn, st.root, st.net_workarea, AtomEnum::CARDINAL);
    if wa.len() >= 4 {
        let wy = wa[1] as f64;
        let wh = wa[3] as f64;
        let gap = screen_size_phys.1 - (wy + wh);
        if gap / s > 16.0 && gap / s < 160.0 {
            bar = Some(to_logical(
                1,
                origin_phys.0,
                origin_phys.1 + wy + wh,
                screen_size_phys.0,
                gap,
                origin_phys,
                scale,
            ));
        }
    }

    // Active window fullscreen check
    let mut fullscreen = false;
    let active = get_u32_list(&st.conn, st.root, st.net_active_window, AtomEnum::WINDOW);
    if let Some(&aw) = active.first() {
        if aw != 0 {
            let states = get_u32_list(&st.conn, aw, st.net_wm_state, AtomEnum::ATOM);
            if states.contains(&st.net_wm_state_fullscreen) {
                fullscreen = true;
            }
        }
    }

    Surfaces {
        windows,
        bar,
        fullscreen,
    }
}

pub fn cursor(origin_phys: (f64, f64), scale: f64) -> Option<CursorPos> {
    let lock = x11_state()?;
    let st = lock.lock().ok()?;
    let reply = st.conn.query_pointer(st.root).ok()?.reply().ok()?;
    Some(cursor_to_logical(
        reply.root_x as f64,
        reply.root_y as f64,
        origin_phys,
        scale,
    ))
}

pub fn setup_overlay(_win: &WebviewWindow) {}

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
    false
}
