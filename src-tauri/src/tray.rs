use std::sync::Mutex;
use tauri::{
    menu::{CheckMenuItem, Menu, MenuItem, PredefinedMenuItem, Submenu},
    tray::TrayIconBuilder,
    AppHandle, Emitter, Manager,
};
use tauri_plugin_autostart::ManagerExt;

use crate::config::{self, Intensity, Settings};

#[derive(Debug, Clone, Copy)]
pub struct MonitorInfo {
    pub origin_phys: (f64, f64),
    pub size_phys: (f64, f64),
    pub scale: f64,
}

pub struct AppState {
    pub settings: Mutex<Settings>,
    pub monitor: Mutex<MonitorInfo>,
}

pub fn build_tray(app: &AppHandle, initial: &Settings) -> tauri::Result<()> {
    let pause_label = if initial.paused { "展示" } else { "隐藏" };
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
    let festive_item = CheckMenuItem::with_id(
        app,
        "festive",
        "圣诞装饰与事件",
        true,
        initial.festive,
        None::<&str>,
    )?;
    let prop_cards_item = CheckMenuItem::with_id(
        app,
        "prop_cards",
        "🃏 礼物互动道具卡",
        true,
        initial.prop_cards,
        None::<&str>,
    )?;
    let music_item = CheckMenuItem::with_id(
        app,
        "music",
        "🎵 背景音乐",
        true,
        initial.music,
        None::<&str>,
    )?;
    let next_track_item =
        MenuItem::with_id(app, "next_track", "⏭ 切歌 (下一首)", true, None::<&str>)?;

    let summon_santa_item =
        MenuItem::with_id(app, "summon_santa", "🎁 召唤圣诞老人送礼", true, None::<&str>)?;
    let summon_plow_item =
        MenuItem::with_id(app, "summon_plow", "🚜 出动铲雪车清雪", true, None::<&str>)?;
    let reset_critters_item =
        MenuItem::with_id(app, "reset_critters", "🔄 重置小动物 (3只)", true, None::<&str>)?;
    let clear_item = MenuItem::with_id(app, "clear", "清除全部积雪", true, None::<&str>)?;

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
    let sep3 = PredefinedMenuItem::separator(app)?;
    let title_item = MenuItem::with_id(app, "title", "❄︎ SnowPals v0.3.1", false, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[
            &title_item,
            &sep1,
            &pause_item,
            &intensity_sub,
            &critters_item,
            &festive_item,
            &prop_cards_item,
            &music_item,
            &next_track_item,
            &sep2,
            &summon_santa_item,
            &summon_plow_item,
            &reset_critters_item,
            &clear_item,
            &sep3,
            &autostart_item,
            &quit_item,
        ],
    )?;

    let pause_clone = pause_item.clone();
    let s_clone = int_small.clone();
    let m_clone = int_medium.clone();
    let l_clone = int_large.clone();
    let critters_clone = critters_item.clone();
    let festive_clone = festive_item.clone();
    let prop_cards_clone = prop_cards_item.clone();
    let music_clone = music_item.clone();
    let autostart_clone = autostart_item.clone();

    let mut builder = TrayIconBuilder::with_id("main-tray")
        .menu(&menu)
        .show_menu_on_left_click(true)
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
                "summon_santa" => {
                    let _ = app.emit("summon_santa", ());
                }
                "summon_plow" => {
                    let _ = app.emit("summon_plow", ());
                }
                "reset_critters" => {
                    let _ = app.emit("reset_critters", ());
                }
                "pause" => {
                    let updated = {
                        let state = app.state::<AppState>();
                        let mut s = state.settings.lock().unwrap();
                        s.paused = !s.paused;
                        let _ = pause_clone.set_text(if s.paused { "展示" } else { "隐藏" });
                        s.clone()
                    };
                    config::save(app, &updated);
                    let _ = app.emit("settings", &updated);
                    let is_hidden = updated.paused;
                    let app_for_win = app.clone();
                    let _ = app.run_on_main_thread(move || {
                        if let Some(win) = app_for_win.get_webview_window("overlay") {
                            if is_hidden {
                                crate::platform::set_ignore_cursor(&win, true);
                                let _ = win.hide();
                            } else {
                                let _ = win.show();
                                crate::platform::setup_overlay(&win);
                                crate::platform::set_ignore_cursor(&win, true);
                            }
                        }
                    });
                }
                "music" => {
                    let updated = {
                        let state = app.state::<AppState>();
                        let mut s = state.settings.lock().unwrap();
                        s.music = !s.music;
                        let _ = music_clone.set_checked(s.music);
                        s.clone()
                    };
                    config::save(app, &updated);
                    let _ = app.emit("settings", &updated);
                }
                "next_track" => {
                    let _ = app.emit("next_track", ());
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
                "festive" => {
                    let updated = {
                        let state = app.state::<AppState>();
                        let mut s = state.settings.lock().unwrap();
                        s.festive = !s.festive;
                        let _ = festive_clone.set_checked(s.festive);
                        s.clone()
                    };
                    config::save(app, &updated);
                    let _ = app.emit("settings", &updated);
                }
                "prop_cards" => {
                    let updated = {
                        let state = app.state::<AppState>();
                        let mut s = state.settings.lock().unwrap();
                        s.prop_cards = !s.prop_cards;
                        let _ = prop_cards_clone.set_checked(s.prop_cards);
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
                    #[cfg(target_os = "macos")]
                    if next {
                        let running_from_dmg = std::env::current_exe()
                            .ok()
                            .and_then(|p| p.to_str().map(|s| s.starts_with("/Volumes/")))
                            .unwrap_or(false);
                        if running_from_dmg {
                            let state = app.state::<AppState>();
                            state.settings.lock().unwrap().autostart = false;
                            let _ = autostart_clone.set_checked(false);
                            let _ = autostart_clone.set_text("开机自启 (请先拖入应用程序)");
                            return;
                        }
                    }
                    let mgr = app.autolaunch();
                    let res = if next { mgr.enable() } else { mgr.disable() };
                    let actual = if res.is_ok() { next } else { !next };
                    let _ = autostart_clone.set_checked(actual);
                    let _ = autostart_clone.set_text("开机自启");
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
