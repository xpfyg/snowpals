use std::sync::Mutex;
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu},
    tray::TrayIconBuilder,
    AppHandle, Emitter, Manager,
};
use tauri_plugin_autostart::ManagerExt;

use crate::config::{self, Intensity, Settings};

pub struct AppState {
    pub settings: Mutex<Settings>,
}

pub fn build_tray(app: &AppHandle, initial: &Settings) -> tauri::Result<()> {
    let pause_label = if initial.paused { "继续" } else { "暂停" };
    let pause_item = MenuItem::with_id(app, "pause", pause_label, true, None::<&str>)?;

    let int_small = CheckMenuItem::with_id(
        app,
        "int_small",
        "小雪",
        true,
        initial.intensity == Intensity::Small,
        None::<&str>,
    )?;
    let int_medium = CheckMenuItem::with_id(
        app,
        "int_medium",
        "中雪",
        true,
        initial.intensity == Intensity::Medium,
        None::<&str>,
    )?;
    let int_large = CheckMenuItem::with_id(
        app,
        "int_large",
        "大雪",
        true,
        initial.intensity == Intensity::Large,
        None::<&str>,
    )?;
    let intensity_sub = Submenu::with_items(
        app,
        "雪量",
        true,
        &[&int_small, &int_medium, &int_large],
    )?;

    let critters_item =
        CheckMenuItem::with_id(app, "critters", "小动物", true, initial.critters, None::<&str>)?;
    let clear_item = MenuItem::with_id(app, "clear", "清除积雪", true, None::<&str>)?;
    let autostart_item = CheckMenuItem::with_id(
        app,
        "autostart",
        "开机自启",
        true,
        initial.autostart,
        None::<&str>,
    )?;
    let quit_item = MenuItem::with_id(app, "quit", "退出", true, None::<&str>)?;

    let sep1 = PredefinedMenuItem::separator(app)?;
    let sep2 = PredefinedMenuItem::separator(app)?;
    let title_item = MenuItem::with_id(app, "title", "❄︎ SnowPals", false, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &title_item,
            &sep1,
            &pause_item,
            &intensity_sub,
            &critters_item,
            &clear_item,
            &autostart_item,
            &sep2,
            &quit_item,
        ],
    )?;

    let pause_clone = pause_item.clone();
    let s_clone = int_small.clone();
    let m_clone = int_medium.clone();
    let l_clone = int_large.clone();
    let critters_clone = critters_item.clone();
    let autostart_clone = autostart_item.clone();

    let mut builder = TrayIconBuilder::with_id("main-tray")
        .menu(&menu)
        .tooltip("SnowPals")
        .on_menu_event(move |app, event| {
            let id = event.id().as_ref();
            match id {
                "quit" => {
                    app.exit(0);
                }
                "clear" => {
                    let _ = app.emit("clear", ());
                }
                "pause" => {
                    let updated = {
                        let state = app.state::<AppState>();
                        let mut s = state.settings.lock().unwrap();
                        s.paused = !s.paused;
                        let _ = pause_clone.set_text(if s.paused { "继续" } else { "暂停" });
                        s.clone()
                    };
                    config::save(app, &updated);
                    let _ = app.emit("settings", &updated);
                }
                "int_small" | "int_medium" | "int_large" => {
                    let next = match id {
                        "int_small" => Intensity::Small,
                        "int_large" => Intensity::Large,
                        _ => Intensity::Medium,
                    };
                    let _ = s_clone.set_checked(next == Intensity::Small);
                    let _ = m_clone.set_checked(next == Intensity::Medium);
                    let _ = l_clone.set_checked(next == Intensity::Large);
                    let updated = {
                        let state = app.state::<AppState>();
                        let mut s = state.settings.lock().unwrap();
                        s.intensity = next;
                        s.clone()
                    };
                    config::save(app, &updated);
                    let _ = app.emit("settings", &updated);
                }
                "critters" => {
                    let updated = {
                        let state = app.state::<AppState>();
                        let mut s = state.settings.lock().unwrap();
                        s.critters = !s.critters;
                        let _ = critters_clone.set_checked(s.critters);
                        s.clone()
                    };
                    config::save(app, &updated);
                    let _ = app.emit("settings", &updated);
                }
                "autostart" => {
                    let next = {
                        let state = app.state::<AppState>();
                        let mut s = state.settings.lock().unwrap();
                        s.autostart = !s.autostart;
                        s.autostart
                    };
                    let mgr = app.autolaunch();
                    let res = if next { mgr.enable() } else { mgr.disable() };
                    let actual = if res.is_ok() { next } else { !next };
                    let _ = autostart_clone.set_checked(actual);
                    let updated = {
                        let state = app.state::<AppState>();
                        let mut s = state.settings.lock().unwrap();
                        s.autostart = actual;
                        s.clone()
                    };
                    config::save(app, &updated);
                    let _ = app.emit("settings", &updated);
                }
                _ => {}
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder.build(app)?;
    Ok(())
}
