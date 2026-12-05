use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct InAppShortcuts {
    pub palette: String,
    pub new_note: String,
    pub pin: String,
    pub prev_note: String,
    pub next_note: String,
    pub copy_and_hide: String,
}

impl Default for InAppShortcuts {
    fn default() -> Self {
        Self {
            palette: "Mod+K".to_string(),
            new_note: "Mod+N".to_string(),
            pin: "Mod+P".to_string(),
            prev_note: "Mod+[".to_string(),
            next_note: "Mod+]".to_string(),
            copy_and_hide: "Mod+Enter".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct CustomModelEntry {
    pub id: String,
    pub name: String,
    pub kind: String, // "api" | "gguf"
    pub endpoint_url: String,
    pub api_model_name: String,
    pub api_key: String,
    pub model_path: String,
    pub mmproj_path: String,
}

impl Default for CustomModelEntry {
    fn default() -> Self {
        Self {
            id: String::new(),
            name: String::new(),
            kind: "api".to_string(),
            endpoint_url: String::new(),
            api_model_name: String::new(),
            api_key: String::new(),
            model_path: String::new(),
            mmproj_path: String::new(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(default)]
pub struct AppSettings {
    pub default_mode: String,        // "markdown" | "formula" | "table"
    pub default_copy_format: String, // "bare" | "inline" | "block" | "align" | "markdown" | "typst"
    pub model_id: String,            // "glm-ocr-q8" | "glm-ocr-q4" | "pp-formulanet-s" | custom id
    pub custom_models: Vec<CustomModelEntry>,
    pub use_custom_endpoint: bool,
    pub custom_endpoint_url: String,
    pub custom_model_name: String,
    pub custom_api_key: String,
    pub strip_math_delimiters: bool,
    pub auto_copy: bool,
    pub focus_on_snip: bool,
    pub always_on_top: bool,
    pub close_to_tray: bool,
    pub show_hud_toast: bool,
    pub play_sound: bool,
    pub onboarding_completed: bool,
    pub window_opacity: f64,
    pub gpu_layers: i32,
    pub idle_unload_secs: u64,
    pub max_image_side: u32,
    pub port: u16,
    pub shortcut: String,
    pub shortcut_formula: String,
    pub shortcut_toggle_window: String,
    pub in_app_shortcuts: InAppShortcuts,
    pub theme: String, // "system" | "light" | "dark"
}

impl Default for AppSettings {
    fn default() -> Self {
        #[cfg(target_os = "macos")]
        let default_shortcut = "CommandOrControl+Alt+Shift+E".to_string();
        #[cfg(not(target_os = "macos"))]
        let default_shortcut = "CommandOrControl+Alt+M".to_string();

        Self {
            default_mode: "markdown".to_string(),
            default_copy_format: "bare".to_string(),
            model_id: "pp-formulanet-s".to_string(),
            custom_models: Vec::new(),
            use_custom_endpoint: false,
            custom_endpoint_url: "http://127.0.0.1:11434/v1/chat/completions".to_string(),
            custom_model_name: "glm-ocr".to_string(),
            custom_api_key: String::new(),
            strip_math_delimiters: true,
            auto_copy: true,
            focus_on_snip: true,
            always_on_top: true,
            close_to_tray: true,
            show_hud_toast: true,
            play_sound: true,
            onboarding_completed: false,
            window_opacity: 1.0,
            gpu_layers: 99,
            idle_unload_secs: 180,
            max_image_side: 960,
            port: 47835,
            shortcut: default_shortcut,
            shortcut_formula: String::new(),
            shortcut_toggle_window: String::new(),
            in_app_shortcuts: InAppShortcuts::default(),
            theme: "dark".to_string(),
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct HistoryItem {
    pub id: String,
    pub created_at: String,
    pub mode: String,
    pub raw_text: String,
    pub latex: String,
    pub elapsed_ms: u64,
    pub pinned: bool,
    pub thumbnail_b64: Option<String>,
}

pub fn app_data_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create app data dir: {e}"))?;
    Ok(dir)
}

pub fn bin_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app_data_dir(app)?.join("bin");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create bin dir: {e}"))?;
    Ok(dir)
}

pub fn models_dir(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app_data_dir(app)?.join("models");
    fs::create_dir_all(&dir).map_err(|e| format!("Failed to create models dir: {e}"))?;
    Ok(dir)
}

pub fn llama_server_filename() -> &'static str {
    if cfg!(target_os = "windows") {
        "llama-server.exe"
    } else {
        "llama-server"
    }
}

pub fn load_settings(app: &AppHandle) -> AppSettings {
    let Ok(dir) = app_data_dir(app) else {
        return AppSettings::default();
    };
    let path = dir.join("settings.json");
    match fs::read_to_string(&path) {
        Ok(raw) => {
            let mut settings: AppSettings = serde_json::from_str(&raw).unwrap_or_default();
            let valid = crate::hardware::all_model_presets()
                .iter()
                .any(|p| p.id == settings.model_id)
                || settings
                    .custom_models
                    .iter()
                    .any(|c| c.id == settings.model_id);
            if !valid {
                settings.model_id = if settings.model_id == "glm-ocr-f16" {
                    "glm-ocr-q8".to_string()
                } else {
                    crate::hardware::detect_hardware_profile().recommended_model_id
                };
                let _ = save_settings(app, &settings);
            }
            settings
        }
        Err(_) => {
            let mut settings = AppSettings::default();
            settings.model_id = crate::hardware::detect_hardware_profile().recommended_model_id;
            let _ = save_settings(app, &settings);
            settings
        }
    }
}

pub fn save_settings(app: &AppHandle, settings: &AppSettings) -> Result<(), String> {
    let dir = app_data_dir(app)?;
    let path = dir.join("settings.json");
    let json = serde_json::to_string_pretty(settings)
        .map_err(|e| format!("Failed to serialize settings: {e}"))?;
    fs::write(path, json).map_err(|e| format!("Failed to write settings: {e}"))
}

pub fn load_history(app: &AppHandle) -> Vec<HistoryItem> {
    let Ok(dir) = app_data_dir(app) else {
        return Vec::new();
    };
    let path = dir.join("history.json");
    match fs::read_to_string(path) {
        Ok(raw) => serde_json::from_str(&raw).unwrap_or_default(),
        Err(_) => Vec::new(),
    }
}

pub fn save_history(app: &AppHandle, items: &[HistoryItem]) -> Result<(), String> {
    let dir = app_data_dir(app)?;
    let path = dir.join("history.json");
    let json = serde_json::to_string_pretty(items)
        .map_err(|e| format!("Failed to serialize history: {e}"))?;
    fs::write(path, json).map_err(|e| format!("Failed to write history: {e}"))
}
