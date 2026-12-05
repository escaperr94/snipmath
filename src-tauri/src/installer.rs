use crate::config::{bin_dir, llama_server_filename, load_settings, models_dir};
use crate::hardware::{all_model_presets, detect_hardware_profile, model_preset};
use flate2::read::GzDecoder;
use futures_util::StreamExt;
use serde::{Deserialize, Serialize};
use std::fs::{self, File};
use std::io::{self, Write};
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;
use tar::Archive;
use tauri::{AppHandle, Emitter};
use zip::ZipArchive;

#[derive(Debug, Clone, Serialize)]
pub struct InstallProgressEvent {
    pub step: String,
    pub progress: f64,
    pub detail: String,
}

#[derive(Debug, Deserialize)]
struct GithubRelease {
    tag_name: String,
    assets: Vec<GithubAsset>,
}

#[derive(Debug, Deserialize)]
struct GithubAsset {
    name: String,
    browser_download_url: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct RuntimeInstallInfo {
    pub installed: bool,
    pub active_model_id: String,
    pub installed_models: Vec<String>,
    pub backend_label: String,
    pub server_path: String,
    pub model_path: String,
    pub mmproj_path: String,
    pub model_size_mb: u64,
}

pub fn detect_backend_label() -> String {
    detect_hardware_profile().recommended_backend
}

pub fn runtime_info(app: &AppHandle) -> RuntimeInstallInfo {
    let settings = load_settings(app);
    let bin = bin_dir(app).unwrap_or_default();
    repair_bin_symlinks(&bin);
    let models = models_dir(app).unwrap_or_default();
    let server = bin.join(llama_server_filename());
    let active_preset = model_preset(&settings.model_id);
    let model = models.join(&active_preset.model_file);
    let aux = models.join(&active_preset.aux_file);

    let has_server = server.is_file();
    let mut installed_models = Vec::new();
    for preset in all_model_presets() {
        let model_ok = models.join(&preset.model_file).is_file()
            && models.join(&preset.aux_file).is_file();
        let engine_ok = preset.engine == "onnx" || has_server;
        if model_ok && engine_ok {
            installed_models.push(preset.id);
        }
    }

    for custom in &settings.custom_models {
        let ready = if custom.kind == "api" {
            true
        } else {
            has_server
                && Path::new(&custom.model_path).is_file()
                && Path::new(&custom.mmproj_path).is_file()
        };
        if ready {
            installed_models.push(custom.id.clone());
        }
    }

    if let Some(custom) = settings
        .custom_models
        .iter()
        .find(|c| c.id == settings.model_id)
    {
        if custom.kind == "api" {
            return RuntimeInstallInfo {
                installed: true,
                active_model_id: custom.id.clone(),
                installed_models,
                backend_label: format!("Custom API ({})", custom.api_model_name),
                server_path: server.to_string_lossy().to_string(),
                model_path: custom.endpoint_url.clone(),
                mmproj_path: String::new(),
                model_size_mb: 0,
            };
        }

        let custom_model = PathBuf::from(&custom.model_path);
        let custom_aux = PathBuf::from(&custom.mmproj_path);
        let custom_installed = has_server && custom_model.is_file() && custom_aux.is_file();
        let custom_bytes = fs::metadata(&custom_model).map(|m| m.len()).unwrap_or(0)
            + fs::metadata(&custom_aux).map(|m| m.len()).unwrap_or(0);
        return RuntimeInstallInfo {
            installed: custom_installed,
            active_model_id: custom.id.clone(),
            installed_models,
            backend_label: detect_backend_label(),
            server_path: server.to_string_lossy().to_string(),
            model_path: custom_model.to_string_lossy().to_string(),
            mmproj_path: custom_aux.to_string_lossy().to_string(),
            model_size_mb: custom_bytes / (1024 * 1024),
        };
    }

    let installed = (active_preset.engine == "onnx" || has_server)
        && model.is_file()
        && aux.is_file();
    let size_bytes = fs::metadata(&model).map(|m| m.len()).unwrap_or(0)
        + fs::metadata(&aux).map(|m| m.len()).unwrap_or(0);

    let backend_label = if active_preset.engine == "onnx" {
        "ONNX CPU (≤ 1s)".to_string()
    } else {
        detect_backend_label()
    };

    RuntimeInstallInfo {
        installed,
        active_model_id: active_preset.id,
        installed_models,
        backend_label,
        server_path: server.to_string_lossy().to_string(),
        model_path: model.to_string_lossy().to_string(),
        mmproj_path: aux.to_string_lossy().to_string(),
        model_size_mb: size_bytes / (1024 * 1024),
    }
}

fn emit_progress(app: &AppHandle, step: &str, progress: f64, detail: impl Into<String>) {
    let _ = app.emit(
        "install-progress",
        InstallProgressEvent {
            step: step.to_string(),
            progress,
            detail: detail.into(),
        },
    );
}

fn preferred_asset_patterns(gpu_vendor: &str) -> Vec<&'static str> {
    #[cfg(all(target_os = "macos", target_arch = "aarch64"))]
    {
        let _ = gpu_vendor;
        vec!["bin-macos-arm64.tar.gz"]
    }
    #[cfg(all(target_os = "macos", target_arch = "x86_64"))]
    {
        let _ = gpu_vendor;
        vec!["bin-macos-x64.tar.gz"]
    }
    #[cfg(all(target_os = "windows", target_arch = "x86_64"))]
    {
        if gpu_vendor == "nvidia" {
            vec![
                "bin-win-cuda-12.4-x64.zip",
                "bin-win-vulkan-x64.zip",
                "bin-win-cpu-x64.zip",
            ]
        } else {
            vec!["bin-win-vulkan-x64.zip", "bin-win-cpu-x64.zip"]
        }
    }
    #[cfg(all(target_os = "windows", target_arch = "aarch64"))]
    {
        let _ = gpu_vendor;
        vec!["bin-win-vulkan-arm64.zip", "bin-win-cpu-arm64.zip"]
    }
    #[cfg(all(target_os = "linux", target_arch = "x86_64"))]
    {
        let _ = gpu_vendor;
        vec!["bin-ubuntu-vulkan-x64.tar.gz", "bin-ubuntu-x64.tar.gz"]
    }
    #[cfg(all(target_os = "linux", target_arch = "aarch64"))]
    {
        let _ = gpu_vendor;
        vec!["bin-ubuntu-vulkan-arm64.tar.gz", "bin-ubuntu-arm64.tar.gz"]
    }
}

async fn resolve_llama_assets(
    client: &reqwest::Client,
    gpu_vendor: &str,
) -> Result<(String, Vec<(String, String)>), String> {
    let releases: Vec<GithubRelease> = client
        .get("https://api.github.com/repos/ggml-org/llama.cpp/releases?per_page=8")
        .header("User-Agent", "SnipMath/1.0")
        .send()
        .await
        .map_err(|e| format!("Failed to query llama.cpp releases: {e}"))?
        .error_for_status()
        .map_err(|e| format!("GitHub API error: {e}"))?
        .json()
        .await
        .map_err(|e| format!("Failed to parse GitHub releases: {e}"))?;

    let patterns = preferred_asset_patterns(gpu_vendor);
    for rel in releases.into_iter().filter(|r| r.tag_name.starts_with('b')) {
        for pat in &patterns {
            if let Some(asset) = rel
                .assets
                .iter()
                .find(|a| a.name.contains(pat) && !a.name.starts_with("cudart-"))
            {
                let mut list = vec![(asset.name.clone(), asset.browser_download_url.clone())];
                // On Windows CUDA, bundle the matching cudart DLL archive too so zero CUDA Toolkit install is needed.
                if pat.contains("win-cuda-12.4-x64") {
                    if let Some(cudart) = rel
                        .assets
                        .iter()
                        .find(|a| a.name.contains("cudart-llama-bin-win-cuda-12.4-x64.zip"))
                    {
                        list.push((cudart.name.clone(), cudart.browser_download_url.clone()));
                    }
                }
                return Ok((rel.tag_name, list));
            }
        }
    }

    Err("No compatible llama.cpp release binary found for this OS/architecture.".to_string())
}

async fn download_with_progress(
    client: &reqwest::Client,
    url: &str,
    dest: &Path,
    app: &AppHandle,
    step: &str,
    start_progress: f64,
    span_progress: f64,
    cancel_flag: &AtomicBool,
) -> Result<(), String> {
    if cancel_flag.load(Ordering::Relaxed) {
        return Err("Installation cancelled.".to_string());
    }

    let tmp_dest = dest.with_extension("part");
    let resp = client
        .get(url)
        .header("User-Agent", "SnipMath/1.0")
        .send()
        .await
        .map_err(|e| format!("Download error ({url}): {e}"))?
        .error_for_status()
        .map_err(|e| format!("HTTP error downloading {url}: {e}"))?;

    let total = resp.content_length().unwrap_or(0);
    let mut downloaded: u64 = 0;
    let mut file =
        File::create(&tmp_dest).map_err(|e| format!("Failed creating temp file: {e}"))?;
    let mut stream = resp.bytes_stream();
    let mut last_emit_pct: i64 = -1;

    while let Some(chunk) = stream.next().await {
        if cancel_flag.load(Ordering::Relaxed) {
            drop(file);
            let _ = fs::remove_file(&tmp_dest);
            return Err("Installation cancelled.".to_string());
        }

        let bytes = chunk.map_err(|e| format!("Stream read error: {e}"))?;
        file.write_all(&bytes)
            .map_err(|e| format!("Write error: {e}"))?;
        downloaded += bytes.len() as u64;

        if total > 0 {
            let ratio = (downloaded as f64 / total as f64).min(1.0);
            let pct = (ratio * 100.0) as i64;
            if pct != last_emit_pct {
                last_emit_pct = pct;
                let mb_done = downloaded as f64 / (1024.0 * 1024.0);
                let mb_total = total as f64 / (1024.0 * 1024.0);
                emit_progress(
                    app,
                    step,
                    start_progress + span_progress * ratio,
                    format!("{mb_done:.0} / {mb_total:.0} MB"),
                );
            }
        }
    }

    file.flush().map_err(|e| format!("Flush error: {e}"))?;
    drop(file);

    if dest.exists() {
        let _ = fs::remove_file(dest);
    }
    fs::rename(&tmp_dest, dest).map_err(|e| format!("Rename failed: {e}"))?;
    Ok(())
}

fn should_keep_binary_entry(file_name: &str) -> bool {
    file_name == "llama-server"
        || file_name == "llama-server.exe"
        || file_name.ends_with(".dylib")
        || file_name.ends_with(".so")
        || file_name.contains(".so.")
        || file_name.ends_with(".dll")
        || file_name.ends_with(".metal")
        || file_name.ends_with(".metallib")
}

#[cfg(unix)]
fn mark_executable(path: &Path) {
    use std::os::unix::fs::PermissionsExt;
    if let Ok(meta) = fs::metadata(path) {
        let mut perms = meta.permissions();
        perms.set_mode(0o755);
        let _ = fs::set_permissions(path, perms);
    }
}

#[cfg(not(unix))]
fn mark_executable(_path: &Path) {}

fn extract_tar_gz(archive_path: &Path, target_bin_dir: &Path) -> Result<(), String> {
    let file = File::open(archive_path).map_err(|e| format!("Open tar.gz failed: {e}"))?;
    let gz = GzDecoder::new(file);
    let mut archive = Archive::new(gz);
    let mut deferred_symlinks: Vec<(PathBuf, String)> = Vec::new();

    for entry_res in archive
        .entries()
        .map_err(|e| format!("Read tar entries failed: {e}"))?
    {
        let mut entry = entry_res.map_err(|e| format!("Tar entry error: {e}"))?;
        let entry_type = entry.header().entry_type();
        if entry_type.is_dir() {
            continue;
        }
        let path = entry
            .path()
            .map_err(|e| format!("Invalid tar path: {e}"))?
            .into_owned();
        let Some(file_name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if !should_keep_binary_entry(file_name) {
            continue;
        }

        let out_path = target_bin_dir.join(file_name);

        if entry_type.is_symlink() {
            if let Ok(Some(link_target)) = entry.link_name() {
                if let Some(target_name) = link_target.file_name().and_then(|n| n.to_str()) {
                    deferred_symlinks.push((out_path, target_name.to_string()));
                }
            }
            continue;
        }

        if entry_type.is_file() {
            if out_path.exists() {
                let _ = fs::remove_file(&out_path);
            }
            let mut out_file =
                File::create(&out_path).map_err(|e| format!("Create {file_name} failed: {e}"))?;
            io::copy(&mut entry, &mut out_file)
                .map_err(|e| format!("Extract {file_name} failed: {e}"))?;
            mark_executable(&out_path);
        }
    }

    #[cfg(unix)]
    for (link_path, target_name) in deferred_symlinks {
        if link_path.symlink_metadata().is_ok() {
            let _ = fs::remove_file(&link_path);
        }
        std::os::unix::fs::symlink(&target_name, &link_path)
            .map_err(|e| format!("Symlink {} -> {target_name} failed: {e}", link_path.display()))?;
    }

    Ok(())
}

/// Self-heals 0-byte placeholder files left by earlier symlink extraction bugs.
#[cfg(unix)]
pub fn repair_bin_symlinks(bin_dir: &Path) {
    let Ok(entries) = fs::read_dir(bin_dir) else {
        return;
    };

    let mut non_empty_libs: Vec<String> = Vec::new();
    let mut zero_byte_libs: Vec<PathBuf> = Vec::new();

    for entry in entries.flatten() {
        let path = entry.path();
        let Ok(meta) = fs::symlink_metadata(&path) else {
            continue;
        };
        if meta.file_type().is_symlink() || !meta.is_file() {
            continue;
        }
        let Some(name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if !(name.ends_with(".dylib") || name.contains(".so")) {
            continue;
        }
        if meta.len() == 0 {
            zero_byte_libs.push(path);
        } else {
            non_empty_libs.push(name.to_string());
        }
    }

    for zero_path in zero_byte_libs {
        let Some(name) = zero_path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        let stem = name.split('.').next().unwrap_or(name);
        let prefix = name
            .strip_suffix(".dylib")
            .or_else(|| name.split(".so").next())
            .unwrap_or(stem);

        let target = non_empty_libs
            .iter()
            .find(|cand| cand.starts_with(prefix) && *cand != name)
            .or_else(|| {
                non_empty_libs
                    .iter()
                    .find(|cand| cand.starts_with(&format!("{stem}.")) && *cand != name)
            });

        if let Some(target_name) = target {
            let _ = fs::remove_file(&zero_path);
            let _ = std::os::unix::fs::symlink(target_name, &zero_path);
        }
    }
}

#[cfg(not(unix))]
pub fn repair_bin_symlinks(_bin_dir: &Path) {}

fn extract_zip(archive_path: &Path, target_bin_dir: &Path) -> Result<(), String> {
    let file = File::open(archive_path).map_err(|e| format!("Open zip failed: {e}"))?;
    let mut zip = ZipArchive::new(file).map_err(|e| format!("Read zip failed: {e}"))?;

    for idx in 0..zip.len() {
        let mut entry = zip
            .by_index(idx)
            .map_err(|e| format!("Zip entry error: {e}"))?;
        if entry.is_dir() {
            continue;
        }
        let path = PathBuf::from(entry.name());
        let Some(file_name) = path.file_name().and_then(|n| n.to_str()) else {
            continue;
        };
        if !should_keep_binary_entry(file_name) {
            continue;
        }

        let out_path = target_bin_dir.join(file_name);
        let mut out_file =
            File::create(&out_path).map_err(|e| format!("Create {file_name} failed: {e}"))?;
        io::copy(&mut entry, &mut out_file)
            .map_err(|e| format!("Extract {file_name} failed: {e}"))?;
        mark_executable(&out_path);
    }

    Ok(())
}

pub async fn install_runtime(
    app: &AppHandle,
    model_id: &str,
    cancel_flag: Arc<AtomicBool>,
) -> Result<RuntimeInstallInfo, String> {
    cancel_flag.store(false, Ordering::Relaxed);
    let bin = bin_dir(app)?;
    let models = models_dir(app)?;
    let hw = detect_hardware_profile();
    let settings = load_settings(app);
    let custom_model = settings
        .custom_models
        .iter()
        .find(|c| c.id == model_id)
        .cloned();
    if let Some(ref custom) = custom_model {
        if custom.kind == "api" {
            return Ok(runtime_info(app));
        }
    }
    let preset = model_preset(model_id);

    let client = reqwest::Client::builder()
        .connect_timeout(std::time::Duration::from_secs(20))
        .build()
        .map_err(|e| format!("HTTP client error: {e}"))?;

    // 1. Download & extract llama.cpp server binary only for GGUF ("llama") presets or custom GGUF models
    let server_path = bin.join(llama_server_filename());
    let is_llama = custom_model
        .as_ref()
        .is_some_and(|c| c.kind == "gguf")
        || preset.engine == "llama";
    if is_llama && !server_path.is_file() {
        emit_progress(app, "Resolving llama.cpp", 0.03, &hw.recommended_backend);
        let (tag, assets) = resolve_llama_assets(&client, &hw.gpu_vendor).await?;
        let count = assets.len().max(1) as f64;

        for (idx, (asset_name, asset_url)) in assets.into_iter().enumerate() {
            let archive_path = bin.join(&asset_name);
            let start = 0.05 + (0.20 * (idx as f64 / count));
            let span = 0.20 / count;

            emit_progress(app, "Downloading engine", start, format!("{tag} · {asset_name}"));
            download_with_progress(
                &client,
                &asset_url,
                &archive_path,
                app,
                "Downloading engine",
                start,
                span,
                &cancel_flag,
            )
            .await?;

            emit_progress(app, "Extracting runtime", start + span, asset_name.clone());
            let bin_clone = bin.clone();
            let archive_clone = archive_path.clone();
            tokio::task::spawn_blocking(move || {
                if asset_name.ends_with(".zip") {
                    extract_zip(&archive_clone, &bin_clone)
                } else {
                    extract_tar_gz(&archive_clone, &bin_clone)
                }
            })
            .await
            .map_err(|e| format!("Extract join error: {e}"))??;
            let _ = fs::remove_file(&archive_path);
        }

        if !server_path.is_file() {
            return Err("Archive extracted, but llama-server executable was not found.".to_string());
        }
    }

    if let Some(custom) = custom_model {
        emit_progress(app, "Ready", 1.0, &custom.name);
        return Ok(runtime_info(app));
    }

    // 2. Download auxiliary file (mmproj for GGUF or tokenizer.json for ONNX)
    let aux_path = models.join(&preset.aux_file);
    if !aux_path.is_file() {
        let aux_label = if preset.engine == "onnx" {
            "Downloading tokenizer"
        } else {
            "Downloading projector"
        };
        let (aux_start, aux_span) = if is_llama { (0.30, 0.22) } else { (0.04, 0.12) };
        emit_progress(app, aux_label, aux_start, &preset.aux_file);
        let first_try = download_with_progress(
            &client,
            &preset.aux_url,
            &aux_path,
            app,
            aux_label,
            aux_start,
            aux_span,
            &cancel_flag,
        )
        .await;

        if let Err(primary_err) = first_try {
            if let Some(fallback_url) = preset.aux_fallback_url.as_deref() {
                download_with_progress(
                    &client,
                    fallback_url,
                    &aux_path,
                    app,
                    aux_label,
                    aux_start,
                    aux_span,
                    &cancel_flag,
                )
                .await
                .map_err(|e| format!("{primary_err}; fallback failed: {e}"))?;
            } else {
                return Err(primary_err);
            }
        }
    }

    // 3. Download model weights (.gguf or .onnx)
    let model_path = models.join(&preset.model_file);
    if !model_path.is_file() {
        let (model_start, model_span) = if is_llama { (0.52, 0.46) } else { (0.16, 0.82) };
        emit_progress(app, &format!("Downloading {}", preset.name), model_start, &preset.size_label);
        download_with_progress(
            &client,
            &preset.model_url,
            &model_path,
            app,
            &format!("Downloading {}", preset.name),
            model_start,
            model_span,
            &cancel_flag,
        )
        .await?;
    }

    emit_progress(app, "Ready", 1.0, &preset.name);
    Ok(runtime_info(app))
}

pub fn remove_runtime(app: &AppHandle) -> Result<(), String> {
    let bin = bin_dir(app)?;
    let models = models_dir(app)?;
    if bin.exists() {
        fs::remove_dir_all(&bin).map_err(|e| format!("Failed removing bin dir: {e}"))?;
    }
    if models.exists() {
        fs::remove_dir_all(&models).map_err(|e| format!("Failed removing models dir: {e}"))?;
    }
    Ok(())
}
