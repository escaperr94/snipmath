use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use image::ImageFormat;
use serde::Serialize;
use std::io::Cursor;

#[cfg(target_os = "linux")]
use futures_util::StreamExt;
#[cfg(target_os = "linux")]
use std::collections::HashMap;
#[cfg(target_os = "linux")]
use std::ffi::OsString;
#[cfg(target_os = "linux")]
use std::os::unix::ffi::OsStringExt;
#[cfg(target_os = "linux")]
use std::path::PathBuf;
#[cfg(target_os = "linux")]
use std::time::{Duration, Instant};

#[derive(Debug, Clone, Serialize)]
pub struct ScreenSnapshot {
    pub image_b64: String,
    pub width: u32,
    pub height: u32,
}

#[cfg(target_os = "linux")]
pub fn is_wayland_from_env(val: Option<&str>) -> bool {
    val.map(|s| !s.trim().is_empty()).unwrap_or(false)
}

#[cfg(target_os = "linux")]
pub fn is_wayland() -> bool {
    let val = std::env::var("WAYLAND_DISPLAY").ok();
    is_wayland_from_env(val.as_deref())
}

#[cfg(target_os = "linux")]
pub fn decode_file_uri(uri: &str) -> Result<PathBuf, String> {
    let rest = uri
        .strip_prefix("file://")
        .ok_or_else(|| format!("Unsupported screenshot URI scheme: {uri}"))?;

    // Strip optional query or fragment components before percent-decoding.
    let without_qf = rest
        .split_once('#')
        .map(|(head, _)| head)
        .unwrap_or(rest);
    let without_qf = without_qf
        .split_once('?')
        .map(|(head, _)| head)
        .unwrap_or(without_qf);

    let encoded_path = if without_qf.starts_with('/') {
        without_qf
    } else if without_qf.starts_with("localhost/") {
        &without_qf["localhost".len()..]
    } else {
        return Err(format!("Unsupported non-local file URI host: {uri}"));
    };

    let bytes = encoded_path.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            if i + 2 >= bytes.len() {
                return Err(format!("Truncated percent-encoding in URI: {uri}"));
            }
            let hi = hex_val(bytes[i + 1])
                .ok_or_else(|| format!("Invalid percent-encoding in URI: {uri}"))?;
            let lo = hex_val(bytes[i + 2])
                .ok_or_else(|| format!("Invalid percent-encoding in URI: {uri}"))?;
            out.push((hi << 4) | lo);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }

    if out.is_empty() {
        return Err(format!("Empty file path in URI: {uri}"));
    }
    Ok(PathBuf::from(OsString::from_vec(out)))
}

#[cfg(target_os = "linux")]
fn hex_val(b: u8) -> Option<u8> {
    match b {
        b'0'..=b'9' => Some(b - b'0'),
        b'a'..=b'f' => Some(b - b'a' + 10),
        b'A'..=b'F' => Some(b - b'A' + 10),
        _ => None,
    }
}

#[cfg(target_os = "linux")]
fn find_in_path(bin: &str) -> Option<PathBuf> {
    let path_var = std::env::var_os("PATH")?;
    for dir in std::env::split_paths(&path_var) {
        let candidate = dir.join(bin);
        if candidate.is_file() {
            use std::os::unix::fs::PermissionsExt;
            if let Ok(meta) = std::fs::metadata(&candidate) {
                if meta.permissions().mode() & 0o111 != 0 {
                    return Some(candidate);
                }
            }
        }
    }
    None
}

#[cfg(target_os = "linux")]
enum WaylandBackendOutcome {
    Captured(Vec<u8>),
    Cancelled,
    Unavailable(String),
}

#[cfg(target_os = "linux")]
async fn capture_via_portal() -> WaylandBackendOutcome {
    let conn = match zbus::Connection::session().await {
        Ok(c) => c,
        Err(e) => return WaylandBackendOutcome::Unavailable(format!("D-Bus session unavailable: {e}")),
    };

    let Some(unique_name) = conn.unique_name() else {
        return WaylandBackendOutcome::Unavailable(
            "D-Bus connection has no unique name".to_string(),
        );
    };

    let sender_segment = unique_name
        .as_str()
        .trim_start_matches(':')
        .replace('.', "_");
    let handle_token = format!("snipmath_{}", uuid::Uuid::new_v4().simple());
    let expected_path = format!("/org/freedesktop/portal/desktop/request/{sender_segment}/{handle_token}");

    let rule = match zbus::MatchRule::builder()
        .msg_type(zbus::message::Type::Signal)
        .interface("org.freedesktop.portal.Request")
        .and_then(|b| b.member("Response"))
        .and_then(|b| b.path(expected_path.as_str()))
    {
        Ok(b) => b.build(),
        Err(e) => {
            return WaylandBackendOutcome::Unavailable(format!(
                "Failed building portal match rule: {e}"
            ))
        }
    };

    let mut stream = match zbus::MessageStream::for_match_rule(rule, &conn, Some(4)).await {
        Ok(s) => s,
        Err(e) => {
            return WaylandBackendOutcome::Unavailable(format!(
                "Failed subscribing to portal Response signal: {e}"
            ))
        }
    };

    let mut options: HashMap<&str, zbus::zvariant::Value<'_>> = HashMap::new();
    options.insert(
        "handle_token",
        zbus::zvariant::Value::from(handle_token.as_str()),
    );
    options.insert("interactive", zbus::zvariant::Value::from(true));

    let reply = match conn
        .call_method(
            Some("org.freedesktop.portal.Desktop"),
            "/org/freedesktop/portal/desktop",
            Some("org.freedesktop.portal.Screenshot"),
            "Screenshot",
            &("", options),
        )
        .await
    {
        Ok(r) => r,
        Err(e) => {
            return WaylandBackendOutcome::Unavailable(format!(
                "xdg-desktop-portal Screenshot call failed: {e}"
            ))
        }
    };

    if let Ok(actual_path) = reply.body().deserialize::<zbus::zvariant::OwnedObjectPath>() {
        if actual_path.as_str() != expected_path {
            if let Ok(alt_rule) = zbus::MatchRule::builder()
                .msg_type(zbus::message::Type::Signal)
                .interface("org.freedesktop.portal.Request")
                .and_then(|b| b.member("Response"))
                .and_then(|b| b.path(actual_path.as_str()))
            {
                if let Ok(alt_stream) =
                    zbus::MessageStream::for_match_rule(alt_rule.build(), &conn, Some(4)).await
                {
                    stream = alt_stream;
                }
            }
        }
    }

    let msg_opt = tokio::time::timeout(Duration::from_secs(180), stream.next()).await;
    let msg = match msg_opt {
        Ok(Some(Ok(m))) => m,
        Ok(Some(Err(e))) => {
            return WaylandBackendOutcome::Unavailable(format!("Portal response stream error: {e}"))
        }
        Ok(None) => {
            return WaylandBackendOutcome::Unavailable(
                "Portal response stream closed unexpectedly".to_string(),
            )
        }
        Err(_) => return WaylandBackendOutcome::Cancelled,
    };

    let (response_code, mut results): (u32, HashMap<String, zbus::zvariant::OwnedValue>) =
        match msg.body().deserialize() {
            Ok(parsed) => parsed,
            Err(e) => {
                return WaylandBackendOutcome::Unavailable(format!(
                    "Failed decoding portal Response payload: {e}"
                ))
            }
        };

    match response_code {
        0 => {
            let uri = match results
                .remove("uri")
                .and_then(|v| String::try_from(v).ok())
            {
                Some(u) => u,
                None => {
                    return WaylandBackendOutcome::Unavailable(
                        "Portal screenshot response did not include a URI".to_string(),
                    )
                }
            };
            let path = match decode_file_uri(&uri) {
                Ok(p) => p,
                Err(e) => return WaylandBackendOutcome::Unavailable(e),
            };
            match std::fs::read(&path) {
                Ok(bytes) if !bytes.is_empty() => WaylandBackendOutcome::Captured(bytes),
                Ok(_) => WaylandBackendOutcome::Unavailable(format!(
                    "Portal screenshot file was empty: {}",
                    path.display()
                )),
                Err(e) => WaylandBackendOutcome::Unavailable(format!(
                    "Failed reading portal screenshot {}: {e}",
                    path.display()
                )),
            }
        }
        1 => WaylandBackendOutcome::Cancelled,
        other => WaylandBackendOutcome::Unavailable(format!(
            "Portal screenshot failed with response code {other}"
        )),
    }
}

#[cfg(target_os = "linux")]
async fn capture_via_slurp_grim() -> WaylandBackendOutcome {
    let (Some(slurp), Some(grim)) = (find_in_path("slurp"), find_in_path("grim")) else {
        return WaylandBackendOutcome::Unavailable("slurp/grim not installed".to_string());
    };

    let slurp_out = match tokio::process::Command::new(slurp).output().await {
        Ok(out) => out,
        Err(e) => {
            return WaylandBackendOutcome::Unavailable(format!("Failed launching slurp: {e}"))
        }
    };

    if !slurp_out.status.success() {
        return WaylandBackendOutcome::Cancelled;
    }

    let geometry = String::from_utf8_lossy(&slurp_out.stdout).trim().to_string();
    if geometry.is_empty() {
        return WaylandBackendOutcome::Cancelled;
    }

    let grim_out = match tokio::process::Command::new(grim)
        .arg("-g")
        .arg(&geometry)
        .arg("-")
        .output()
        .await
    {
        Ok(out) => out,
        Err(e) => {
            return WaylandBackendOutcome::Unavailable(format!("Failed launching grim: {e}"))
        }
    };

    if !grim_out.status.success() || grim_out.stdout.is_empty() {
        let stderr = String::from_utf8_lossy(&grim_out.stderr);
        return WaylandBackendOutcome::Unavailable(format!(
            "grim capture failed: {}",
            stderr.trim()
        ));
    }

    WaylandBackendOutcome::Captured(grim_out.stdout)
}

#[cfg(target_os = "linux")]
fn png_looks_complete(bytes: &[u8]) -> bool {
    const PNG_SIG: &[u8; 8] = b"\x89PNG\r\n\x1a\n";
    const IEND_CHUNK: &[u8; 12] = b"\x00\x00\x00\x00IEND\xaeB`\x82";
    bytes.len() >= PNG_SIG.len() + IEND_CHUNK.len()
        && bytes.starts_with(PNG_SIG)
        && bytes.ends_with(IEND_CHUNK)
}

#[cfg(target_os = "linux")]
async fn capture_via_niri() -> WaylandBackendOutcome {
    let niri_socket_set = std::env::var_os("NIRI_SOCKET")
        .map(|v| !v.is_empty())
        .unwrap_or(false);
    if !niri_socket_set {
        return WaylandBackendOutcome::Unavailable("NIRI_SOCKET is not set".to_string());
    }
    let Some(niri) = find_in_path("niri") else {
        return WaylandBackendOutcome::Unavailable("niri binary not found in PATH".to_string());
    };

    let tmp_base = std::env::temp_dir();
    let abs_tmp_dir = if tmp_base.is_absolute() {
        tmp_base
    } else {
        PathBuf::from("/tmp")
    };
    let tmp_path = abs_tmp_dir.join(format!("snipmath-niri-{}.png", uuid::Uuid::new_v4()));
    let _ = std::fs::remove_file(&tmp_path);

    let out = match tokio::process::Command::new(niri)
        .args(["msg", "action", "screenshot", "--show-pointer", "false", "--path"])
        .arg(&tmp_path)
        .output()
        .await
    {
        Ok(o) => o,
        Err(e) => {
            return WaylandBackendOutcome::Unavailable(format!(
                "Failed invoking niri screenshot action: {e}"
            ))
        }
    };

    if !out.status.success() {
        let stderr = String::from_utf8_lossy(&out.stderr);
        let _ = std::fs::remove_file(&tmp_path);
        return WaylandBackendOutcome::Unavailable(format!(
            "niri screenshot command failed: {}",
            stderr.trim()
        ));
    }

    let deadline = Instant::now() + Duration::from_secs(60);
    let mut last_size: Option<u64> = None;
    let mut stable_ticks = 0u8;

    while Instant::now() < deadline {
        if let Ok(meta) = std::fs::metadata(&tmp_path) {
            let size = meta.len();
            if size > 0 {
                if let Ok(bytes) = std::fs::read(&tmp_path) {
                    if png_looks_complete(&bytes) {
                        let _ = std::fs::remove_file(&tmp_path);
                        return WaylandBackendOutcome::Captured(bytes);
                    }
                    if last_size == Some(size) {
                        stable_ticks += 1;
                        if stable_ticks >= 3 {
                            let _ = std::fs::remove_file(&tmp_path);
                            return WaylandBackendOutcome::Captured(bytes);
                        }
                    } else {
                        last_size = Some(size);
                        stable_ticks = 0;
                    }
                }
            }
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }

    let _ = std::fs::remove_file(&tmp_path);
    WaylandBackendOutcome::Cancelled
}

/// Layered interactive capture on Linux Wayland:
/// 1. `xdg-desktop-portal` (`org.freedesktop.portal.Screenshot`)
/// 2. `slurp` + `grim` (wlroots compositors without portal)
/// 3. `niri msg action screenshot` (bare `niri` without portal/slurp+grim)
#[cfg(target_os = "linux")]
pub async fn capture_interactive_wayland() -> Result<Option<Vec<u8>>, String> {
    let mut errors = Vec::new();

    match capture_via_portal().await {
        WaylandBackendOutcome::Captured(bytes) => return Ok(Some(bytes)),
        WaylandBackendOutcome::Cancelled => return Ok(None),
        WaylandBackendOutcome::Unavailable(reason) => {
            eprintln!("[snipmath] Wayland portal capture unavailable ({reason}), trying fallbacks");
            errors.push(format!("portal: {reason}"));
        }
    }

    match capture_via_slurp_grim().await {
        WaylandBackendOutcome::Captured(bytes) => return Ok(Some(bytes)),
        WaylandBackendOutcome::Cancelled => return Ok(None),
        WaylandBackendOutcome::Unavailable(reason) => {
            errors.push(format!("slurp+grim: {reason}"));
        }
    }

    match capture_via_niri().await {
        WaylandBackendOutcome::Captured(bytes) => return Ok(Some(bytes)),
        WaylandBackendOutcome::Cancelled => return Ok(None),
        WaylandBackendOutcome::Unavailable(reason) => {
            errors.push(format!("niri: {reason}"));
        }
    }

    Err(format!(
        "Wayland screen capture unavailable (install xdg-desktop-portal screenshot backend or slurp+grim). Details: {}",
        errors.join("; ")
    ))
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
    let mut fallback = None;
    let mut primary = None;
    for m in monitors {
        if m.is_primary().unwrap_or(false) {
            primary = Some(m);
            break;
        }
        if fallback.is_none() {
            fallback = Some(m);
        }
    }
    let monitor = primary
        .or(fallback)
        .ok_or_else(|| "No monitor found.".to_string())?;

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

#[cfg(all(test, target_os = "linux"))]
mod tests {
    use super::*;
    use std::path::Path;

    #[test]
    fn wayland_detection_handles_missing_and_blank_values() {
        assert!(is_wayland_from_env(Some("wayland-1")));
        assert!(is_wayland_from_env(Some("wayland-0")));
        assert!(!is_wayland_from_env(Some("")));
        assert!(!is_wayland_from_env(Some("   ")));
        assert!(!is_wayland_from_env(None));
    }

    #[test]
    fn decode_file_uri_handles_spaces_utf8_and_localhost() {
        assert_eq!(
            decode_file_uri("file:///home/kana/Pictures/Screenshot%20from%202026-12-05.png")
                .unwrap(),
            Path::new("/home/kana/Pictures/Screenshot from 2026-12-05.png")
        );
        assert_eq!(
            decode_file_uri("file://localhost/tmp/test%2B1.png").unwrap(),
            Path::new("/tmp/test+1.png")
        );
        // UTF-8 percent-encoded "π.png" (%CF%80)
        assert_eq!(
            decode_file_uri("file:///tmp/%CF%80.png").unwrap(),
            Path::new("/tmp/π.png")
        );
        assert_eq!(
            decode_file_uri("file:///tmp/shot.png?foo=1#bar").unwrap(),
            Path::new("/tmp/shot.png")
        );
    }

    #[test]
    fn decode_file_uri_rejects_invalid_inputs() {
        assert!(decode_file_uri("https://example.com/a.png").is_err());
        assert!(decode_file_uri("file://remote-host/tmp/a.png").is_err());
        assert!(decode_file_uri("file:///tmp/bad%2").is_err());
        assert!(decode_file_uri("file:///tmp/bad%ZZ.png").is_err());
    }

    #[test]
    fn png_completeness_check_detects_header_and_iend() {
        let mut valid = Vec::new();
        valid.extend_from_slice(b"\x89PNG\r\n\x1a\n");
        valid.extend_from_slice(b"\x00\x00\x00\x00IEND\xaeB`\x82");
        assert!(png_looks_complete(&valid));
        assert!(!png_looks_complete(b"\x89PNG\r\n\x1a\npartial"));
        assert!(!png_looks_complete(b"not a png"));
    }
}
