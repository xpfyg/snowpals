mod config;
mod platform;
mod tray;

use std::sync::Mutex;
use std::time::{Duration, Instant};
use tauri::{Emitter, Manager, PhysicalPosition, PhysicalSize, State, WebviewWindow};
use tauri_plugin_autostart::MacosLauncher;

use config::Settings;
use tray::{AppState, MonitorInfo};

#[tauri::command]
fn set_interactive(win: WebviewWindow, on: bool) {
    let _ = win.set_ignore_cursor_events(!on);
}

#[tauri::command]
fn get_settings(state: State<'_, AppState>) -> Settings {
    state.settings.lock().unwrap().clone()
}

#[tauri::command]
fn get_surfaces(state: State<'_, AppState>) -> platform::Surfaces {
    let m = *state.monitor.lock().unwrap();
    platform::surfaces(m.origin_phys, m.size_phys, m.scale)
}

#[tauri::command]
fn is_debug() -> bool {
    std::env::var("SNOWPALS_DEBUG").as_deref() == Ok("1")
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|_app, _args, _cwd| {}))
        .plugin(tauri_plugin_autostart::init(
            MacosLauncher::LaunchAgent,
            None,
        ))
        .invoke_handler(tauri::generate_handler![
            set_interactive,
            get_settings,
            get_surfaces,
            is_debug
        ])
        .setup(|app| {
            #[cfg(target_os = "macos")]
            app.set_activation_policy(tauri::ActivationPolicy::Accessory);

            let initial = config::load(app.handle());

            let win = app
                .get_webview_window("overlay")
                .expect("overlay window missing");

            let (origin_phys, size_phys, scale) = if let Ok(Some(mon)) = win.primary_monitor() {
                let pos = *mon.position();
                let sz = *mon.size();
                let sc = mon.scale_factor();
                let _ = win.set_position(PhysicalPosition::new(pos.x, pos.y));
                let _ = win.set_size(PhysicalSize::new(sz.width, sz.height));
                (
                    (pos.x as f64, pos.y as f64),
                    (sz.width as f64, sz.height as f64),
                    sc,
                )
            } else {
                ((0.0, 0.0), (1440.0, 900.0), 1.0)
            };

            app.manage(AppState {
                settings: Mutex::new(initial.clone()),
                monitor: Mutex::new(MonitorInfo {
                    origin_phys,
                    size_phys,
                    scale,
                }),
            });

            tray::build_tray(app.handle(), &initial)?;

            platform::setup_overlay(&win);
            let _ = win.set_ignore_cursor_events(true);
            let _ = win.show();
            platform::setup_overlay(&win);

            let debug = is_debug();
            if debug {
                eprintln!(
                    "[snowpals-debug] monitor origin_phys={:?} size_phys={:?} scale={} outer_pos={:?} outer_size={:?} inner_size={:?}",
                    origin_phys,
                    size_phys,
                    scale,
                    win.outer_position(),
                    win.outer_size(),
                    win.inner_size()
                );
            }

            // Thread A: poll surfaces (~6.6 Hz, emit on change or every 2 s)
            let app_surfaces = app.handle().clone();
            let win_topmost = win.clone();
            std::thread::spawn(move || {
                let mut last: Option<platform::Surfaces> = None;
                let mut last_emit = Instant::now() - Duration::from_secs(5);
                let mut last_topmost = Instant::now();
                let mut first_emit = true;
                loop {
                    let s = platform::surfaces(origin_phys, size_phys, scale);
                    let changed = last.as_ref() != Some(&s);
                    if changed || last_emit.elapsed() >= Duration::from_secs(2) {
                        if debug && changed {
                            eprintln!(
                                "[snowpals-debug] surfaces changed: bar={:?} windows_count={}",
                                s.bar,
                                s.windows.len()
                            );
                            if first_emit {
                                for (i, w) in s.windows.iter().take(5).enumerate() {
                                    eprintln!("[snowpals-debug]   win[{}] = {:?}", i, w);
                                }
                                first_emit = false;
                            }
                        }
                        let _ = app_surfaces.emit("surfaces", &s);
                        last = Some(s);
                        last_emit = Instant::now();
                    }
                    if last_topmost.elapsed() >= Duration::from_secs(2) {
                        platform::maintain_topmost(&win_topmost);
                        last_topmost = Instant::now();
                    }
                    std::thread::sleep(Duration::from_millis(150));
                }
            });

            // Thread B: poll cursor (~60 Hz, emit only when moved)
            let app_cursor = app.handle().clone();
            std::thread::spawn(move || {
                let mut last: Option<platform::CursorPos> = None;
                loop {
                    if let Some(pos) = platform::cursor(origin_phys, scale) {
                        if last != Some(pos) {
                            let _ = app_cursor.emit("cursor", pos);
                            last = Some(pos);
                        }
                    }
                    std::thread::sleep(Duration::from_millis(16));
                }
            });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running SnowPals");
}
