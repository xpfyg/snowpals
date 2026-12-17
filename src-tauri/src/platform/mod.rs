use serde::Serialize;
use tauri::WebviewWindow;

#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Rect {
    pub id: u64,
    pub x: f64,
    pub y: f64,
    pub w: f64,
    pub h: f64,
}

#[derive(Debug, Clone, Serialize, PartialEq, Default)]
pub struct Surfaces {
    pub windows: Vec<Rect>,
    pub bar: Option<Rect>,
    pub fullscreen: bool,
}

#[derive(Debug, Clone, Copy, Serialize, PartialEq)]
pub struct CursorPos {
    pub x: f64,
    pub y: f64,
}

/// Convert physical coordinates (x, y, w, h) relative to physical monitor origin into
/// CSS logical pixels relative to overlay top-left.
#[allow(dead_code)]
pub fn to_logical(
    id: u64,
    phys_x: f64,
    phys_y: f64,
    phys_w: f64,
    phys_h: f64,
    origin_phys: (f64, f64),
    scale: f64,
) -> Rect {
    let s = if scale > 0.0 { scale } else { 1.0 };
    Rect {
        id,
        x: ((phys_x - origin_phys.0) / s * 10.0).round() / 10.0,
        y: ((phys_y - origin_phys.1) / s * 10.0).round() / 10.0,
        w: (phys_w / s * 10.0).round() / 10.0,
        h: (phys_h / s * 10.0).round() / 10.0,
    }
}

#[allow(dead_code)]
pub fn cursor_to_logical(
    phys_x: f64,
    phys_y: f64,
    origin_phys: (f64, f64),
    scale: f64,
) -> CursorPos {
    let s = if scale > 0.0 { scale } else { 1.0 };
    CursorPos {
        x: ((phys_x - origin_phys.0) / s * 2.0).round() / 2.0,
        y: ((phys_y - origin_phys.1) / s * 2.0).round() / 2.0,
    }
}

#[cfg(target_os = "macos")]
mod macos;
#[cfg(target_os = "macos")]
pub use macos::{
    cursor, is_display_asleep, maintain_topmost, place_overlay, set_ignore_cursor, set_visible,
    setup_overlay, surfaces,
};

#[cfg(windows)]
mod windows;
#[cfg(windows)]
pub use windows::{
    cursor, is_display_asleep, maintain_topmost, place_overlay, set_ignore_cursor, set_visible,
    setup_overlay, surfaces,
};

#[cfg(target_os = "linux")]
mod linux;
#[cfg(target_os = "linux")]
pub use linux::{
    cursor, is_display_asleep, maintain_topmost, place_overlay, set_ignore_cursor, set_visible,
    setup_overlay, surfaces,
};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn to_logical_scales_and_offsets() {
        let r = to_logical(42, 300.0, 200.0, 800.0, 600.0, (100.0, 50.0), 2.0);
        assert_eq!(r.id, 42);
        assert_eq!(r.x, 100.0);
        assert_eq!(r.y, 75.0);
        assert_eq!(r.w, 400.0);
        assert_eq!(r.h, 300.0);
    }

    #[test]
    fn to_logical_handles_zero_scale_safely() {
        let r = to_logical(1, 10.0, 20.0, 100.0, 50.0, (0.0, 0.0), 0.0);
        assert_eq!(r.x, 10.0);
        assert_eq!(r.w, 100.0);
    }

    #[test]
    fn cursor_to_logical_converts_correctly() {
        let c = cursor_to_logical(500.0, 300.0, (100.0, 100.0), 2.0);
        assert_eq!(c.x, 200.0);
        assert_eq!(c.y, 100.0);
    }
}

#[allow(dead_code)]
pub fn _check_win(_w: &WebviewWindow) {}
