use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use image::ImageFormat;
use serde::Serialize;
use std::io::Cursor;

#[derive(Debug, Clone, Serialize)]
pub struct ScreenSnapshot {
    pub image_b64: String,
    pub width: u32,
    pub height: u32,
}

#[cfg(target_os = "macos")]
pub async fn capture_interactive_macos() -> Result<Option<Vec<u8>>, String> {
    let tmp = std::env::temp_dir().join(format!("snipmath-{}.png", uuid::Uuid::new_v4()));
    let status = tokio::process::Command::new("/usr/sbin/screencapture")
        .arg("-i")
        .arg("-x")
        .arg("-t")
        .arg("png")
        .arg(&tmp)
        .status()
        .await
        .map_err(|e| format!("Failed launching screencapture: {e}"))?;

    if !status.success() || !tmp.exists() {
        let _ = std::fs::remove_file(&tmp);
        return Ok(None);
    }

    let bytes = std::fs::read(&tmp).map_err(|e| format!("Failed reading capture: {e}"))?;
    let _ = std::fs::remove_file(&tmp);
    Ok(Some(bytes))
}

#[allow(dead_code)]
pub fn capture_primary_screen_snapshot() -> Result<ScreenSnapshot, String> {
    let monitors = xcap::Monitor::all().map_err(|e| format!("Monitor enumeration failed: {e}"))?;
    let monitor = monitors
        .into_iter()
        .find(|m| m.is_primary().unwrap_or(false))
        .ok_or_else(|| "No primary monitor found.".to_string())?;

    let rgba = monitor
        .capture_image()
        .map_err(|e| format!("Screen capture failed: {e}"))?;
    let width = rgba.width();
    let height = rgba.height();

    let dyn_img = image::DynamicImage::ImageRgba8(rgba);
    let mut buf = Cursor::new(Vec::new());
    dyn_img
        .write_to(&mut buf, ImageFormat::Png)
        .map_err(|e| format!("PNG encode failed: {e}"))?;

    Ok(ScreenSnapshot {
        image_b64: B64.encode(buf.into_inner()),
        width,
        height,
    })
}

pub fn crop_snapshot_b64(
    image_b64: &str,
    x: u32,
    y: u32,
    width: u32,
    height: u32,
) -> Result<Vec<u8>, String> {
    let bytes = B64
        .decode(image_b64)
        .map_err(|e| format!("Invalid snapshot base64: {e}"))?;
    let img =
        image::load_from_memory(&bytes).map_err(|e| format!("Invalid snapshot image: {e}"))?;

    let clamped_x = x.min(img.width().saturating_sub(1));
    let clamped_y = y.min(img.height().saturating_sub(1));
    let clamped_w = width.max(4).min(img.width().saturating_sub(clamped_x));
    let clamped_h = height.max(4).min(img.height().saturating_sub(clamped_y));

    let cropped = img.crop_imm(clamped_x, clamped_y, clamped_w, clamped_h);
    let mut buf = Cursor::new(Vec::new());
    cropped
        .write_to(&mut buf, ImageFormat::Png)
        .map_err(|e| format!("PNG encode failed: {e}"))?;
    Ok(buf.into_inner())
}
