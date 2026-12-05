use crate::config::{bin_dir, llama_server_filename, load_settings, models_dir};
use crate::hardware::model_preset;
use crate::installer::detect_backend_label;
use serde::Serialize;
use std::path::Path;
use std::process::Stdio;
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter};
use tokio::process::{Child, Command};
use tokio::sync::Mutex;

const CHAT_TEMPLATE_RAW: &str = "{% for message in messages %}{{ message.content }}{% endfor %}";

#[derive(Debug, Clone, Serialize)]
pub struct EngineStatus {
    pub running: bool,
    pub installed: bool,
    pub active_model_id: String,
    pub port: u16,
    pub backend: String,
    pub idle_seconds_remaining: Option<u64>,
}

struct RunningServer {
    child: Child,
    port: u16,
    model_id: String,
    gpu_layers: i32,
    last_used: Instant,
}

pub struct EngineManager {
    inner: Mutex<Option<RunningServer>>,
    http_client: reqwest::Client,
}

impl EngineManager {
    pub fn new() -> Self {
        let http_client = reqwest::Client::builder()
            .pool_max_idle_per_host(4)
            .pool_idle_timeout(Duration::from_secs(300))
            .tcp_nodelay(true)
            .timeout(Duration::from_secs(90))
            .build()
            .expect("failed to build reqwest client");

        Self {
            inner: Mutex::new(None),
            http_client,
        }
    }

    pub fn client(&self) -> &reqwest::Client {
        &self.http_client
    }

    pub async fn status(&self, app: &AppHandle) -> EngineStatus {
        let settings = load_settings(app);
        let rt = crate::installer::runtime_info(app);
        if let Some(custom) = settings
            .custom_models
            .iter()
            .find(|c| c.id == settings.model_id)
        {
            if custom.kind == "api" {
                return EngineStatus {
                    running: true,
                    installed: true,
                    active_model_id: settings.model_id,
                    port: settings.port,
                    backend: format!("Custom API ({})", custom.api_model_name),
                    idle_seconds_remaining: None,
                };
            }
        }
        let is_onnx = !settings
            .custom_models
            .iter()
            .any(|c| c.id == settings.model_id)
            && model_preset(&settings.model_id).engine == "onnx";
        let mut guard = self.inner.lock().await;

        let mut running = false;
        let mut remaining = None;

        if is_onnx {
            running = rt.installed;
        } else if let Some(ref mut srv) = *guard {
            match srv.child.try_wait() {
                Ok(None) => {
                    running = true;
                    if settings.idle_unload_secs > 0 {
                        let elapsed = srv.last_used.elapsed().as_secs();
                        remaining = Some(settings.idle_unload_secs.saturating_sub(elapsed));
                    }
                }
                _ => {
                    *guard = None;
                }
            }
        }

        EngineStatus {
            running,
            installed: rt.installed,
            active_model_id: settings.model_id,
            port: settings.port,
            backend: if is_onnx {
                "ONNX CPU (≤ 1s)".to_string()
            } else {
                detect_backend_label()
            },
            idle_seconds_remaining: remaining,
        }
    }

    pub async fn touch(&self) {
        let mut guard = self.inner.lock().await;
        if let Some(ref mut srv) = *guard {
            srv.last_used = Instant::now();
        }
    }

    fn spawn_server_process(
        server_exe: &Path,
        bin: &Path,
        log_path: &Path,
        model_path: &Path,
        mmproj_path: &Path,
        port: u16,
        gpu_layers: i32,
        uses_raw_template: bool,
        fast_flags: bool,
    ) -> Result<Child, String> {
        let stderr_cfg = std::fs::File::create(log_path)
            .map(Stdio::from)
            .unwrap_or_else(|_| Stdio::null());

        let mut cmd = Command::new(server_exe);
        cmd.arg("-m")
            .arg(model_path)
            .arg("--mmproj")
            .arg(mmproj_path)
            .arg("--host")
            .arg("127.0.0.1")
            .arg("--port")
            .arg(port.to_string())
            .arg("-ngl")
            .arg(gpu_layers.to_string())
            .arg("-c")
            .arg("4096")
            .arg("-np")
            .arg("1")
            .stdout(Stdio::null())
            .stderr(stderr_cfg);

        if uses_raw_template {
            cmd.arg("--chat-template").arg(CHAT_TEMPLATE_RAW);
        }

        if fast_flags {
            cmd.arg("-fa")
                .arg("on")
                .arg("--batch-size")
                .arg("2048")
                .arg("--ubatch-size")
                .arg("1024")
                .arg("--cache-type-k")
                .arg("q8_0")
                .arg("--cache-type-v")
                .arg("q8_0");
        }

        #[cfg(target_os = "macos")]
        cmd.env("DYLD_LIBRARY_PATH", bin);

        #[cfg(target_os = "linux")]
        cmd.env("LD_LIBRARY_PATH", bin);

        #[cfg(target_os = "windows")]
        cmd.creation_flags(0x08000000);

        cmd.spawn()
            .map_err(|e| format!("Failed to spawn llama-server: {e}"))
    }

    async fn wait_until_healthy(&self, port: u16, log_path: &Path) -> Result<(), String> {
        let health_url = format!("http://127.0.0.1:{port}/health");
        for _ in 0..140 {
            {
                let mut guard = self.inner.lock().await;
                if let Some(ref mut srv) = *guard {
                    if let Ok(Some(status)) = srv.child.try_wait() {
                        *guard = None;
                        let tail = std::fs::read_to_string(log_path)
                            .ok()
                            .and_then(|s| {
                                s.lines()
                                    .rev()
                                    .find(|l| !l.trim().is_empty())
                                    .map(|l| l.trim().to_string())
                            })
                            .unwrap_or_default();
                        return Err(if tail.is_empty() {
                            format!("llama-server exited ({status}).")
                        } else {
                            format!("llama-server exited ({status}): {tail}")
                        });
                    }
                }
            }

            if let Ok(resp) = self.http_client.get(&health_url).send().await {
                if resp.status().is_success() {
                    return Ok(());
                }
            }
            tokio::time::sleep(Duration::from_millis(200)).await;
        }

        Err("Timed out waiting for llama-server.".to_string())
    }

    pub async fn ensure_running(&self, app: &AppHandle) -> Result<u16, String> {
        let settings = load_settings(app);
        let bin = bin_dir(app)?;
        crate::installer::repair_bin_symlinks(&bin);
        let log_path = crate::config::app_data_dir(app)?.join("llama-server.log");
        let models = models_dir(app)?;
        let server_exe = bin.join(llama_server_filename());

        let (target_id, display_name, model_path, mmproj_path, uses_raw_template) =
            if let Some(custom) = settings
                .custom_models
                .iter()
                .find(|c| c.id == settings.model_id)
            {
                if custom.kind == "api" {
                    self.stop(app).await;
                    return Ok(0);
                }
                (
                    custom.id.clone(),
                    custom.name.clone(),
                    std::path::PathBuf::from(&custom.model_path),
                    std::path::PathBuf::from(&custom.mmproj_path),
                    false,
                )
            } else {
                let preset = model_preset(&settings.model_id);
                if preset.engine == "onnx" {
                    self.stop(app).await;
                    return Ok(0);
                }
                (
                    preset.id.clone(),
                    preset.name.clone(),
                    models.join(&preset.model_file),
                    models.join(&preset.aux_file),
                    preset.uses_raw_template,
                )
            };

        let mut need_restart = false;
        {
            let mut guard = self.inner.lock().await;
            if let Some(ref mut srv) = *guard {
                if let Ok(None) = srv.child.try_wait() {
                    if srv.model_id == target_id && srv.gpu_layers == settings.gpu_layers {
                        srv.last_used = Instant::now();
                        return Ok(srv.port);
                    }
                    need_restart = true;
                } else {
                    *guard = None;
                }
            }
        }

        if need_restart {
            self.stop(app).await;
        }

        if !server_exe.is_file() || !model_path.is_file() || !mmproj_path.is_file() {
            return Err(format!("{display_name} is not installed yet. Download or configure it in Settings."));
        }

        let port = settings.port;

        for fast_flags in [true, false] {
            let child = Self::spawn_server_process(
                &server_exe,
                &bin,
                &log_path,
                &model_path,
                &mmproj_path,
                port,
                settings.gpu_layers,
                uses_raw_template,
                fast_flags,
            )?;

            {
                let mut guard = self.inner.lock().await;
                *guard = Some(RunningServer {
                    child,
                    port,
                    model_id: target_id.clone(),
                    gpu_layers: settings.gpu_layers,
                    last_used: Instant::now(),
                });
            }

            match self.wait_until_healthy(port, &log_path).await {
                Ok(()) => {
                    let _ = app.emit("engine-status-changed", ());
                    return Ok(port);
                }
                Err(err) if fast_flags => {
                    self.stop(app).await;
                    eprintln!("[snipmath] Retrying llama-server without optional fast flags ({err})");
                    continue;
                }
                Err(err) => {
                    self.stop(app).await;
                    return Err(err);
                }
            }
        }

        Err("Could not start llama-server.".to_string())
    }

    pub async fn stop(&self, app: &AppHandle) {
        let mut guard = self.inner.lock().await;
        if let Some(mut srv) = guard.take() {
            let _ = srv.child.kill().await;
            let _ = srv.child.wait().await;
        }
        crate::onnx_ocr::unload_onnx_session();
        let _ = app.emit("engine-status-changed", ());
    }

    pub async fn check_idle(&self, app: &AppHandle) {
        let settings = load_settings(app);
        if settings.idle_unload_secs == 0 {
            return;
        }

        let should_stop = {
            let mut guard = self.inner.lock().await;
            match *guard {
                Some(ref mut srv) => {
                    if let Ok(Some(_)) = srv.child.try_wait() {
                        *guard = None;
                        false
                    } else {
                        srv.last_used.elapsed().as_secs() >= settings.idle_unload_secs
                    }
                }
                None => false,
            }
        };

        if should_stop {
            self.stop(app).await;
        }
    }
}
