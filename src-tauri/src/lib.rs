mod capture;
mod config;
mod engine;
mod hardware;
mod installer;
mod ocr;
mod onnx_ocr;

use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use chrono::Utc;
use config::{
    load_history, load_settings, save_history, save_settings, AppSettings, HistoryItem,
};
use engine::{EngineManager, EngineStatus};
use hardware::{all_model_presets, detect_hardware_profile, model_preset, HardwareProfile, ModelPreset};
use installer::{install_runtime, remove_runtime, runtime_info, RuntimeInstallInfo};
use ocr::run_ocr_request;
use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::TrayIconBuilder;
use tauri::{AppHandle, Emitter, LogicalPosition, Manager, RunEvent, State, WebviewUrl, WebviewWindowBuilder, WindowEvent};
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_global_shortcut::{GlobalShortcutExt, ShortcutState};
use tokio::sync::Mutex as TokioMutex;

struct InstallerCancel(Arc<AtomicBool>);
struct PendingOverlayState(TokioMutex<Option<RegionOverlayPayload>>);
struct PendingHudState(TokioMutex<Option<HudNotificationPayload>>);

#[derive(Debug, Clone, Serialize)]
pub struct HudNotificationPayload {
    pub title: String,
    pub detail: String,
    pub elapsed_ms: u64,
    pub is_error: bool,
    pub play_sound: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct SnipResultPayload {
    pub item: HistoryItem,
    pub image_b64: String,
    pub auto_copied: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct RegionOverlayPayload {
    pub snapshot: capture::ScreenSnapshot,
    pub mode: Option<String>,
}

#[tauri::command]
async fn get_settings(app: AppHandle) -> Result<AppSettings, String> {
    Ok(load_settings(&app))
}

#[tauri::command]
async fn get_hardware_profile() -> Result<HardwareProfile, String> {
    tokio::task::spawn_blocking(detect_hardware_profile)
        .await
        .map_err(|e| format!("Hardware detection error: {e}"))
}

#[tauri::command]
async fn get_model_presets() -> Result<Vec<ModelPreset>, String> {
    Ok(all_model_presets())
}

#[tauri::command]
async fn update_settings(
    app: AppHandle,
    engine: State<'_, Arc<EngineManager>>,
    settings: AppSettings,
) -> Result<AppSettings, String> {
    let prev = load_settings(&app);
    save_settings(&app, &settings)?;

    if prev.shortcut != settings.shortcut
        || prev.shortcut_formula != settings.shortcut_formula
        || prev.shortcut_toggle_window != settings.shortcut_toggle_window
    {
        register_all_shortcuts(&app, &settings)?;
    }

    if prev.always_on_top != settings.always_on_top {
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.set_always_on_top(settings.always_on_top);
        }
    }

    if (prev.model_id != settings.model_id || prev.gpu_layers != settings.gpu_layers)
        && !settings.use_custom_endpoint
    {
        if engine.status(&app).await.running && runtime_info(&app).installed {
            let _ = engine.ensure_running(&app).await;
        }
    }
    Ok(settings)
}

#[tauri::command]
async fn pause_global_shortcuts(app: AppHandle) -> Result<(), String> {
    let _ = app.global_shortcut().unregister_all();
    Ok(())
}

#[tauri::command]
async fn resume_global_shortcuts(app: AppHandle) -> Result<(), String> {
    let settings = load_settings(&app);
    register_all_shortcuts(&app, &settings)
}

#[tauri::command]
async fn set_always_on_top(app: AppHandle, on_top: bool) -> Result<AppSettings, String> {
    let mut settings = load_settings(&app);
    settings.always_on_top = on_top;
    save_settings(&app, &settings)?;
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.set_always_on_top(on_top);
    }
    Ok(settings)
}

#[tauri::command]
async fn hide_window(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.hide();
    }
    Ok(())
}

#[tauri::command]
async fn minimize_window(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.minimize();
    }
    Ok(())
}

#[tauri::command]
async fn get_pending_overlay(
    pending: State<'_, PendingOverlayState>,
) -> Result<Option<RegionOverlayPayload>, String> {
    Ok(pending.0.lock().await.clone())
}

#[tauri::command]
async fn close_overlay(
    app: AppHandle,
    pending: State<'_, PendingOverlayState>,
) -> Result<(), String> {
    *pending.0.lock().await = None;
    if let Some(win) = app.get_webview_window("overlay") {
        let _ = win.close();
    }
    Ok(())
}

#[tauri::command]
async fn get_pending_hud(
    pending: State<'_, PendingHudState>,
) -> Result<Option<HudNotificationPayload>, String> {
    Ok(pending.0.lock().await.clone())
}

#[tauri::command]
async fn hide_hud(app: AppHandle) -> Result<(), String> {
    if let Some(win) = app.get_webview_window("hud") {
        let _ = win.hide();
    }
    Ok(())
}

#[tauri::command]
async fn update_history_latex(
    app: AppHandle,
    id: String,
    latex: String,
) -> Result<Vec<HistoryItem>, String> {
    let mut items = load_history(&app);
    if let Some(item) = items.iter_mut().find(|i| i.id == id) {
        item.latex = latex;
    }
    save_history(&app, &items)?;
    Ok(items)
}

#[tauri::command]
async fn get_history(app: AppHandle) -> Result<Vec<HistoryItem>, String> {
    Ok(load_history(&app))
}

#[tauri::command]
async fn toggle_pin_history(app: AppHandle, id: String) -> Result<Vec<HistoryItem>, String> {
    let mut items = load_history(&app);
    if let Some(item) = items.iter_mut().find(|i| i.id == id) {
        item.pinned = !item.pinned;
    }
    save_history(&app, &items)?;
    Ok(items)
}

#[tauri::command]
async fn delete_history_item(app: AppHandle, id: String) -> Result<Vec<HistoryItem>, String> {
    let mut items = load_history(&app);
    items.retain(|i| i.id != id);
    save_history(&app, &items)?;
    Ok(items)
}

#[tauri::command]
async fn clear_history(app: AppHandle) -> Result<Vec<HistoryItem>, String> {
    let mut items = load_history(&app);
    items.retain(|i| i.pinned);
    save_history(&app, &items)?;
    Ok(items)
}

#[tauri::command]
async fn get_runtime_info(app: AppHandle) -> Result<RuntimeInstallInfo, String> {
    Ok(runtime_info(&app))
}

#[tauri::command]
async fn get_engine_status(
    app: AppHandle,
    engine: State<'_, Arc<EngineManager>>,
) -> Result<EngineStatus, String> {
    Ok(engine.status(&app).await)
}

#[tauri::command]
async fn install_glm_runtime(
    app: AppHandle,
    cancel: State<'_, InstallerCancel>,
    engine: State<'_, Arc<EngineManager>>,
    model_id: Option<String>,
) -> Result<RuntimeInstallInfo, String> {
    let mut settings = load_settings(&app);
    let target_model = model_id.unwrap_or_else(|| settings.model_id.clone());
    if settings.model_id != target_model {
        settings.model_id = target_model.clone();
        let _ = save_settings(&app, &settings);
    }
    let info = install_runtime(&app, &target_model, cancel.0.clone()).await?;
    let _ = engine.ensure_running(&app).await;
    Ok(info)
}

#[tauri::command]
async fn cancel_install(cancel: State<'_, InstallerCancel>) -> Result<(), String> {
    cancel.0.store(true, Ordering::Relaxed);
    Ok(())
}

#[tauri::command]
async fn remove_glm_runtime(
    app: AppHandle,
    engine: State<'_, Arc<EngineManager>>,
) -> Result<RuntimeInstallInfo, String> {
    engine.stop(&app).await;
    remove_runtime(&app)?;
    Ok(runtime_info(&app))
}

#[tauri::command]
async fn start_engine(
    app: AppHandle,
    engine: State<'_, Arc<EngineManager>>,
) -> Result<EngineStatus, String> {
    engine.ensure_running(&app).await?;
    Ok(engine.status(&app).await)
}

#[tauri::command]
async fn stop_engine(
    app: AppHandle,
    engine: State<'_, Arc<EngineManager>>,
) -> Result<EngineStatus, String> {
    engine.stop(&app).await;
    Ok(engine.status(&app).await)
}

#[tauri::command]
async fn ocr_image_base64(
    app: AppHandle,
    engine: State<'_, Arc<EngineManager>>,
    image_b64: String,
    mode: Option<String>,
) -> Result<SnipResultPayload, String> {
    let clean_b64 = image_b64
        .split_once(",")
        .map(|(_, rhs)| rhs)
        .unwrap_or(&image_b64);
    let bytes = B64
        .decode(clean_b64)
        .map_err(|e| format!("Invalid base64 image: {e}"))?;
    process_ocr_bytes(&app, &engine, &bytes, mode).await
}

#[tauri::command]
async fn ocr_file_path(
    app: AppHandle,
    engine: State<'_, Arc<EngineManager>>,
    path: String,
    mode: Option<String>,
) -> Result<SnipResultPayload, String> {
    let bytes = std::fs::read(&path).map_err(|e| format!("Failed reading file {path}: {e}"))?;
    process_ocr_bytes(&app, &engine, &bytes, mode).await
}

#[tauri::command]
async fn crop_and_ocr(
    app: AppHandle,
    engine: State<'_, Arc<EngineManager>>,
    snapshot_b64: String,
    x: u32,
    y: u32,
    width: u32,
    height: u32,
    mode: Option<String>,
) -> Result<SnipResultPayload, String> {
    let bytes = capture::crop_snapshot_b64(&snapshot_b64, x, y, width, height)?;
    process_ocr_bytes(&app, &engine, &bytes, mode).await
}

#[tauri::command]
async fn trigger_snip(
    app: AppHandle,
    engine: State<'_, Arc<EngineManager>>,
    mode: Option<String>,
) -> Result<Option<SnipResultPayload>, String> {
    perform_snip(&app, &engine, mode).await
}

async fn process_ocr_bytes(
    app: &AppHandle,
    engine: &EngineManager,
    bytes: &[u8],
    mode_override: Option<String>,
) -> Result<SnipResultPayload, String> {
    let settings = load_settings(app);
    let mode = mode_override.unwrap_or_else(|| settings.default_mode.clone());
    let preset = model_preset(&settings.model_id);

    let outcome = if !settings.use_custom_endpoint && preset.engine == "onnx" {
        onnx_ocr::run_onnx_formula_ocr(app, bytes, &settings).await?
    } else {
        let port = if settings.use_custom_endpoint {
            settings.port
        } else {
            engine.ensure_running(app).await?
        };
        let res = run_ocr_request(engine.client(), port, bytes, &mode, &settings).await?;
        if !settings.use_custom_endpoint {
            engine.touch().await;
        }
        res
    };

    let item = HistoryItem {
        id: uuid::Uuid::new_v4().to_string(),
        created_at: Utc::now().to_rfc3339(),
        mode: mode.clone(),
        raw_text: outcome.raw_text,
        latex: outcome.latex.clone(),
        elapsed_ms: outcome.elapsed_ms,
        pinned: false,
        thumbnail_b64: Some(outcome.thumbnail_b64),
    };

    let mut history = load_history(app);
    history.insert(0, item.clone());
    if history.len() > 200 {
        let mut pinned: Vec<HistoryItem> = history.iter().filter(|h| h.pinned).cloned().collect();
        let unpinned: Vec<HistoryItem> = history
            .into_iter()
            .filter(|h| !h.pinned)
            .take(150)
            .collect();
        pinned.extend(unpinned);
        history = pinned;
    }
    let _ = save_history(app, &history);

    let mut auto_copied = false;
    if settings.auto_copy && !item.latex.is_empty() {
        let text_to_copy = format_for_clipboard(&item.latex, &settings.default_copy_format);
        if app.clipboard().write_text(text_to_copy).is_ok() {
            auto_copied = true;
        }
    }

    let payload = SnipResultPayload {
        item: item.clone(),
        image_b64: outcome.image_b64,
        auto_copied,
    };
    let _ = app.emit("snip-complete", payload.clone());

    if settings.show_hud_toast {
        let first_line = item
            .latex
            .lines()
            .map(str::trim)
            .find(|l| !l.is_empty())
            .unwrap_or("Captured")
            .to_string();
        let detail: String = if first_line.chars().count() > 36 {
            let truncated: String = first_line.chars().take(35).collect();
            format!("{truncated}…")
        } else {
            first_line
        };

        show_floating_hud(
            app,
            HudNotificationPayload {
                title: if auto_copied {
                    "Copied".to_string()
                } else {
                    "Scanned".to_string()
                },
                detail,
                elapsed_ms: item.elapsed_ms,
                is_error: false,
                play_sound: settings.play_sound,
            },
        )
        .await;
    }

    if settings.focus_on_snip {
        if let Some(win) = app.get_webview_window("main") {
            let _ = win.show();
            let _ = win.set_focus();
        }
    }
    Ok(payload)
}

async fn show_floating_hud(app: &AppHandle, payload: HudNotificationPayload) {
    let pending = app.state::<PendingHudState>();
    *pending.0.lock().await = Some(payload.clone());

    let hud_w = 360.0_f64;
    let hud_h = 68.0_f64;

    let (screen_w, scale) = app
        .primary_monitor()
        .ok()
        .flatten()
        .map(|m| (m.size().width as f64, m.scale_factor()))
        .unwrap_or((1440.0, 1.0));
    let logical_w = screen_w / scale.max(1.0);
    let x = ((logical_w - hud_w) / 2.0).max(16.0);
    let y = if cfg!(target_os = "macos") { 36.0 } else { 14.0 };

    if let Some(win) = app.get_webview_window("hud") {
        let _ = win.set_position(LogicalPosition::new(x, y));
        let _ = win.set_ignore_cursor_events(true);
        let _ = win.show();
        let _ = app.emit_to("hud", "hud-notify", payload);
        return;
    }

    if let Ok(win) = WebviewWindowBuilder::new(
        app,
        "hud",
        WebviewUrl::App("index.html?hud=1".into()),
    )
    .title("SnipMath HUD")
    .decorations(false)
    .transparent(true)
    .shadow(false)
    .always_on_top(true)
    .skip_taskbar(true)
    .focused(false)
    .resizable(false)
    .inner_size(hud_w, hud_h)
    .position(x, y)
    .build()
    {
        let _ = win.set_ignore_cursor_events(true);
        let _ = app.emit_to("hud", "hud-notify", payload);
    }
}

fn format_for_clipboard(bare: &str, format: &str) -> String {
    match format {
        "inline" => format!("${}$", bare.trim()),
        "block" => format!("$$\n{}\n$$", bare.trim()),
        "align" => format!("\\begin{{align*}}\n{}\n\\end{{align*}}", bare.trim()),
        _ => bare.to_string(),
    }
}

#[allow(unused_variables)]
async fn perform_snip(
    app: &AppHandle,
    engine: &EngineManager,
    mode: Option<String>,
) -> Result<Option<SnipResultPayload>, String> {
    #[cfg(target_os = "macos")]
    {
        if let Some(bytes) = capture::capture_interactive_macos().await? {
            let res = process_ocr_bytes(app, engine, &bytes, mode).await?;
            return Ok(Some(res));
        }
        return Ok(None);
    }

    #[cfg(not(target_os = "macos"))]
    {
        let snapshot = capture::capture_primary_screen_snapshot()?;
        let pending = app.state::<PendingOverlayState>();
        *pending.0.lock().await = Some(RegionOverlayPayload { snapshot, mode });

        if let Some(existing) = app.get_webview_window("overlay") {
            let _ = existing.close();
        }

        let overlay = WebviewWindowBuilder::new(
            app,
            "overlay",
            WebviewUrl::App("index.html?overlay=1".into()),
        )
        .title("SnipMath Capture")
        .fullscreen(true)
        .decorations(false)
        .always_on_top(true)
        .skip_taskbar(true)
        .resizable(false)
        .build()
        .map_err(|e| format!("Failed opening capture overlay: {e}"))?;

        let _ = overlay.set_focus();
        Ok(None)
    }
}

fn register_one_snip_shortcut(
    app: &AppHandle,
    shortcut_str: &str,
    mode: Option<&'static str>,
) -> Result<(), String> {
    if shortcut_str.trim().is_empty() {
        return Ok(());
    }
    app.global_shortcut()
        .on_shortcut(shortcut_str, move |app, _shortcut, event| {
            if event.state == ShortcutState::Pressed {
                let handle = app.clone();
                let mode_owned = mode.map(String::from);
                tauri::async_runtime::spawn(async move {
                    let engine = handle.state::<Arc<EngineManager>>();
                    if let Err(err) = perform_snip(&handle, &engine, mode_owned).await {
                        let _ = handle.emit("snip-error", err);
                        if let Some(win) = handle.get_webview_window("main") {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }
                });
            }
        })
        .map_err(|e| format!("Failed registering shortcut '{shortcut_str}': {e}"))
}

fn register_all_shortcuts(app: &AppHandle, settings: &AppSettings) -> Result<(), String> {
    let gs = app.global_shortcut();
    let _ = gs.unregister_all();

    register_one_snip_shortcut(app, &settings.shortcut, None)?;
    register_one_snip_shortcut(app, &settings.shortcut_formula, Some("formula"))?;

    if !settings.shortcut_toggle_window.trim().is_empty() {
        gs.on_shortcut(
            settings.shortcut_toggle_window.as_str(),
            |app, _shortcut, event| {
                if event.state == ShortcutState::Pressed {
                    if let Some(win) = app.get_webview_window("main") {
                        let visible = win.is_visible().unwrap_or(false);
                        if visible {
                            let _ = win.hide();
                        } else {
                            let _ = win.show();
                            let _ = win.set_focus();
                        }
                    }
                }
            },
        )
        .map_err(|e| {
            format!(
                "Failed registering shortcut '{}': {e}",
                settings.shortcut_toggle_window
            )
        })?;
    }

    Ok(())
}

fn setup_tray(app: &AppHandle) -> tauri::Result<()> {
    let snip_item = MenuItem::with_id(app, "snip", "Snip Math Region", true, None::<&str>)?;
    let show_item = MenuItem::with_id(app, "show", "Open SnipMath", true, None::<&str>)?;
    let stop_item = MenuItem::with_id(app, "stop_engine", "Unload Model", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", "Quit SnipMath", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&snip_item, &show_item, &stop_item, &quit_item])?;

    let tray_bytes = include_bytes!("../icons/tray-icon.png");
    let icon = tauri::image::Image::from_bytes(tray_bytes)?;

    #[allow(unused_mut)]
    let mut builder = TrayIconBuilder::with_id("main")
        .icon(icon)
        .tooltip("SnipMath — Local Math OCR")
        .menu(&menu)
        .on_menu_event(|app, event| match event.id.as_ref() {
            "snip" => {
                let handle = app.clone();
                tauri::async_runtime::spawn(async move {
                    let engine = handle.state::<Arc<EngineManager>>();
                    if let Err(err) = perform_snip(&handle, &engine, None).await {
                        let _ = handle.emit("snip-error", err);
                    }
                });
            }
            "show" => {
                if let Some(win) = app.get_webview_window("main") {
                    let _ = win.show();
                    let _ = win.set_focus();
                }
            }
            "stop_engine" => {
                let handle = app.clone();
                tauri::async_runtime::spawn(async move {
                    let engine = handle.state::<Arc<EngineManager>>();
                    engine.stop(&handle).await;
                });
            }
            "quit" => {
                app.exit(0);
            }
            _ => {}
        });

    #[cfg(target_os = "macos")]
    {
        builder = builder.icon_as_template(true);
    }

    builder.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let engine = Arc::new(EngineManager::new());
    let engine_for_exit = engine.clone();
    let engine_for_watchdog = engine.clone();

    let app = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_global_shortcut::Builder::new().build())
        .manage(engine)
        .manage(InstallerCancel(Arc::new(AtomicBool::new(false))))
        .manage(PendingOverlayState(TokioMutex::new(None)))
        .manage(PendingHudState(TokioMutex::new(None)))
        .invoke_handler(tauri::generate_handler![
            get_settings,
            get_hardware_profile,
            get_model_presets,
            update_settings,
            pause_global_shortcuts,
            resume_global_shortcuts,
            set_always_on_top,
            hide_window,
            minimize_window,
            get_pending_overlay,
            close_overlay,
            get_pending_hud,
            hide_hud,
            update_history_latex,
            get_history,
            toggle_pin_history,
            delete_history_item,
            clear_history,
            get_runtime_info,
            get_engine_status,
            install_glm_runtime,
            cancel_install,
            remove_glm_runtime,
            start_engine,
            stop_engine,
            ocr_image_base64,
            ocr_file_path,
            crop_and_ocr,
            trigger_snip,
        ])
        .on_window_event(|window, event| {
            if window.label() == "main" {
                if let WindowEvent::CloseRequested { api, .. } = event {
                    let settings = load_settings(window.app_handle());
                    if settings.close_to_tray {
                        api.prevent_close();
                        let _ = window.hide();
                    }
                }
            }
        })
        .setup(move |app| {
            let handle = app.handle().clone();
            let _ = setup_tray(&handle);

            let settings = load_settings(&handle);
            if let Some(win) = handle.get_webview_window("main") {
                let _ = win.set_always_on_top(settings.always_on_top);
            }
            if let Err(err) = register_all_shortcuts(&handle, &settings) {
                eprintln!("[snipmath] Shortcut warning: {err}");
            }

            let prewarm_handle = handle.clone();
            let prewarm_engine = engine_for_watchdog.clone();
            tauri::async_runtime::spawn(async move {
                if !load_settings(&prewarm_handle).use_custom_endpoint
                    && runtime_info(&prewarm_handle).installed
                {
                    let _ = prewarm_engine.ensure_running(&prewarm_handle).await;
                }
            });

            let watchdog_handle = handle.clone();
            tauri::async_runtime::spawn(async move {
                loop {
                    tokio::time::sleep(std::time::Duration::from_secs(15)).await;
                    engine_for_watchdog.check_idle(&watchdog_handle).await;
                }
            });

            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while building SnipMath");

    app.run(move |app_handle, event| {
        if let RunEvent::Exit = event {
            tauri::async_runtime::block_on(engine_for_exit.stop(app_handle));
        }
    });
}
