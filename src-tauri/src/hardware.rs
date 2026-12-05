use serde::Serialize;
use std::process::Command;

#[derive(Debug, Clone, Serialize)]
pub struct HardwareProfile {
    pub os: String,
    pub arch: String,
    pub ram_gb: u64,
    pub gpu_name: String,
    pub gpu_vendor: String, // "apple" | "nvidia" | "amd" | "intel" | "cpu"
    pub recommended_backend: String,
    pub recommended_model_id: String,
    pub recommendation_tip: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ModelPreset {
    pub id: String,
    pub name: String,
    pub engine: String, // "llama" | "onnx"
    pub tier_badge: String,
    pub size_label: String,
    pub description: String,
    pub repo: String,
    pub model_file: String,
    pub model_url: String,
    pub aux_file: String,
    pub aux_url: String,
    pub aux_fallback_url: Option<String>,
    pub uses_raw_template: bool,
    pub best_for: String,
}

pub fn all_model_presets() -> Vec<ModelPreset> {
    vec![
        ModelPreset {
            id: "glm-ocr-q8".to_string(),
            name: "GLM-OCR Q8_0".to_string(),
            engine: "llama".to_string(),
            tier_badge: "Best Choice".to_string(),
            size_label: "1.35 GB".to_string(),
            description: "Apple Silicon (Metal), Windows/Linux GPU (CUDA / Vulkan / iGPU)".to_string(),
            repo: "ggml-org/GLM-OCR-GGUF".to_string(),
            model_file: "GLM-OCR-Q8_0.gguf".to_string(),
            model_url: "https://huggingface.co/ggml-org/GLM-OCR-GGUF/resolve/main/GLM-OCR-Q8_0.gguf".to_string(),
            aux_file: "mmproj-GLM-OCR-Q8_0.gguf".to_string(),
            aux_url: "https://huggingface.co/ggml-org/GLM-OCR-GGUF/resolve/main/mmproj-GLM-OCR-Q8_0.gguf".to_string(),
            aux_fallback_url: None,
            uses_raw_template: true,
            best_for: "Highest accuracy for LaTeX, Markdown, tables & text".to_string(),
        },
        ModelPreset {
            id: "glm-ocr-q4".to_string(),
            name: "GLM-OCR Q4_K_M".to_string(),
            engine: "llama".to_string(),
            tier_badge: "Light RAM".to_string(),
            size_label: "0.95 GB".to_string(),
            description: "~30% less RAM — 8 GB laptops & light iGPUs".to_string(),
            repo: "WinstonJC/GLM-OCR-Q4_K_M-GGUF".to_string(),
            model_file: "glm-ocr-q4_k_m.gguf".to_string(),
            model_url: "https://huggingface.co/WinstonJC/GLM-OCR-Q4_K_M-GGUF/resolve/main/glm-ocr-q4_k_m.gguf".to_string(),
            aux_file: "mmproj-GLM-OCR-Q8_0.gguf".to_string(),
            aux_url: "https://huggingface.co/ggml-org/GLM-OCR-GGUF/resolve/main/mmproj-GLM-OCR-Q8_0.gguf".to_string(),
            aux_fallback_url: None,
            uses_raw_template: true,
            best_for: "Full GLM-OCR versatility with smaller memory footprint".to_string(),
        },
        ModelPreset {
            id: "pp-formulanet-s".to_string(),
            name: "PP-FormulaNet-S (ONNX)".to_string(),
            engine: "onnx".to_string(),
            tier_badge: "CPU ≤ 1s".to_string(),
            size_label: "224 MB".to_string(),
            description: "Ultra-fast CPU ≤ 1s — no GPU required".to_string(),
            repo: "PaddlePaddle/PP-FormulaNet_plus-S".to_string(),
            model_file: "pp-formulanet_plus-s.onnx".to_string(),
            model_url: "https://github.com/GreatV/oar-ocr/releases/download/v0.3.0/pp-formulanet_plus-s.onnx".to_string(),
            aux_file: "pp-formulanet-tokenizer.json".to_string(),
            aux_url: "https://www.modelscope.cn/models/greatv/oar-ocr/resolve/master/pp-formulanet-tokenizer.json".to_string(),
            aux_fallback_url: Some("https://huggingface.co/ningpp/PP-FormulaNet-L-ONNX/resolve/main/tokenizer.json".to_string()),
            uses_raw_template: false,
            best_for: "Instant CPU-only LaTeX formula recognition on any PC".to_string(),
        },
    ]
}

pub fn model_preset(id: &str) -> ModelPreset {
    let presets = all_model_presets();
    presets
        .iter()
        .find(|p| p.id == id)
        .cloned()
        .unwrap_or_else(|| presets[0].clone())
}

pub fn detect_hardware_profile() -> HardwareProfile {
    let os = std::env::consts::OS.to_string();
    let arch = std::env::consts::ARCH.to_string();

    #[cfg(target_os = "macos")]
    {
        let ram_bytes = Command::new("sysctl")
            .args(["-n", "hw.memsize"])
            .output()
            .ok()
            .and_then(|o| String::from_utf8_lossy(&o.stdout).trim().parse::<u64>().ok())
            .unwrap_or(16 * 1024 * 1024 * 1024);
        let ram_gb = ram_bytes / (1024 * 1024 * 1024);

        let brand = Command::new("sysctl")
            .args(["-n", "machdep.cpu.brand_string"])
            .output()
            .ok()
            .map(|o| String::from_utf8_lossy(&o.stdout).trim().to_string())
            .filter(|s| !s.is_empty())
            .unwrap_or_else(|| "Apple Mac".to_string());

        let is_arm = arch == "aarch64";
        let gpu_vendor = if is_arm { "apple" } else { "cpu" }.to_string();

        let (recommended_backend, recommended_model_id, recommendation_tip) = if is_arm && ram_gb > 8 {
            (
                "Apple Silicon Metal",
                "glm-ocr-q8",
                format!("{brand} ({ram_gb} GB) — GLM-OCR Q8_0 on Metal GPU is the best pick."),
            )
        } else if is_arm {
            (
                "Apple Silicon Metal",
                "glm-ocr-q4",
                format!("{brand} ({ram_gb} GB) — GLM-OCR Q4_K_M saves ~30% unified RAM on 8 GB Macs."),
            )
        } else {
            (
                "ONNX CPU (≤ 1s)",
                "pp-formulanet-s",
                format!("{brand} (Intel Mac) — PP-FormulaNet-S ONNX runs LaTeX OCR in ≤ 1s on CPU."),
            )
        };

        return HardwareProfile {
            os,
            arch,
            ram_gb,
            gpu_name: brand,
            gpu_vendor,
            recommended_backend: recommended_backend.to_string(),
            recommended_model_id: recommended_model_id.to_string(),
            recommendation_tip,
        };
    }

    #[cfg(target_os = "windows")]
    {
        let mut gpu_name = "CPU Only".to_string();
        let mut gpu_vendor = "cpu".to_string();
        let mut ram_gb: u64 = 16;

        if let Ok(out) = Command::new("powershell")
            .args([
                "-NoProfile",
                "-Command",
                "Get-CimInstance Win32_VideoController | Select-Object -ExpandProperty Name",
            ])
            .output()
        {
            let text = String::from_utf8_lossy(&out.stdout);
            let names: Vec<String> = text
                .lines()
                .map(str::trim)
                .filter(|l| !l.is_empty())
                .map(String::from)
                .collect();
            if let Some(nv) = names.iter().find(|n| n.to_lowercase().contains("nvidia")) {
                gpu_name = nv.clone();
                gpu_vendor = "nvidia".to_string();
            } else if let Some(amd) = names
                .iter()
                .find(|n| n.to_lowercase().contains("amd") || n.to_lowercase().contains("radeon"))
            {
                gpu_name = amd.clone();
                gpu_vendor = "amd".to_string();
            } else if let Some(intel) = names.iter().find(|n| n.to_lowercase().contains("intel")) {
                gpu_name = intel.clone();
                gpu_vendor = "intel".to_string();
            } else if let Some(first) = names.first() {
                let lower = first.to_lowercase();
                if !lower.contains("microsoft basic") && !lower.contains("virtual") && !lower.contains("vmware") {
                    gpu_name = first.clone();
                }
            }
        }

        if let Ok(out) = Command::new("powershell")
            .args([
                "-NoProfile",
                "-Command",
                "(Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory",
            ])
            .output()
        {
            if let Ok(bytes) = String::from_utf8_lossy(&out.stdout).trim().parse::<u64>() {
                ram_gb = bytes / (1024 * 1024 * 1024);
            }
        }

        let (recommended_backend, recommended_model_id, recommendation_tip) = match gpu_vendor.as_str() {
            "nvidia" if ram_gb >= 12 => (
                "NVIDIA CUDA 12.4",
                "glm-ocr-q8",
                format!("{gpu_name} ({ram_gb} GB) — GLM-OCR Q8_0 on CUDA is auto-picked as Best Choice."),
            ),
            "amd" if ram_gb >= 12 => (
                "Windows Vulkan GPU",
                "glm-ocr-q8",
                format!("{gpu_name} ({ram_gb} GB) — GLM-OCR Q8_0 on Vulkan GPU is auto-picked as Best Choice."),
            ),
            "nvidia" | "amd" | "intel" => (
                if gpu_vendor == "nvidia" { "NVIDIA CUDA 12.4" } else { "Windows Vulkan GPU" },
                "glm-ocr-q4",
                format!("{gpu_name} ({ram_gb} GB) — GLM-OCR Q4_K_M saves ~30% RAM; or pick PP-FormulaNet-S for instant CPU math."),
            ),
            _ => (
                "ONNX CPU (≤ 1s)",
                "pp-formulanet-s",
                "No GPU detected — PP-FormulaNet-S (224 MB ONNX) is auto-picked for ≤ 1s CPU LaTeX OCR.".to_string(),
            ),
        };

        return HardwareProfile {
            os,
            arch,
            ram_gb,
            gpu_name,
            gpu_vendor,
            recommended_backend: recommended_backend.to_string(),
            recommended_model_id: recommended_model_id.to_string(),
            recommendation_tip,
        };
    }

    #[cfg(target_os = "linux")]
    {
        let mut ram_gb: u64 = 16;
        if let Ok(meminfo) = std::fs::read_to_string("/proc/meminfo") {
            if let Some(line) = meminfo.lines().find(|l| l.starts_with("MemTotal:")) {
                if let Some(kb) = line.split_whitespace().nth(1).and_then(|s| s.parse::<u64>().ok()) {
                    ram_gb = kb / (1024 * 1024);
                }
            }
        }

        let mut gpu_name = "CPU Only".to_string();
        let mut gpu_vendor = "cpu".to_string();

        if let Ok(out) = Command::new("nvidia-smi")
            .args(["--query-gpu=name", "--format=csv,noheader"])
            .output()
        {
            let name = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if out.status.success() && !name.is_empty() {
                gpu_name = name.lines().next().unwrap_or(&name).to_string();
                gpu_vendor = "nvidia".to_string();
            }
        }

        if gpu_vendor == "cpu" {
            if let Ok(out) = Command::new("lspci").output() {
                let text = String::from_utf8_lossy(&out.stdout);
                for line in text.lines() {
                    let lower = line.to_lowercase();
                    if lower.contains("vga") || lower.contains("3d") || lower.contains("display") {
                        let parsed = line.split(": ").nth(1).unwrap_or(line).trim().to_string();
                        if lower.contains("nvidia") {
                            gpu_name = parsed;
                            gpu_vendor = "nvidia".to_string();
                            break;
                        } else if lower.contains("amd") || lower.contains("radeon") {
                            gpu_name = parsed;
                            gpu_vendor = "amd".to_string();
                            break;
                        } else if lower.contains("intel") {
                            gpu_name = parsed;
                            gpu_vendor = "intel".to_string();
                            break;
                        }
                    }
                }
            }
        }

        let (recommended_backend, recommended_model_id, recommendation_tip) = match gpu_vendor.as_str() {
            "nvidia" | "amd" if ram_gb >= 12 => (
                "Linux Vulkan GPU",
                "glm-ocr-q8",
                format!("{gpu_name} ({ram_gb} GB) — GLM-OCR Q8_0 on Vulkan GPU is auto-picked as Best Choice."),
            ),
            "nvidia" | "amd" | "intel" => (
                "Linux Vulkan GPU",
                "glm-ocr-q4",
                format!("{gpu_name} ({ram_gb} GB) — GLM-OCR Q4_K_M saves ~30% RAM; or pick PP-FormulaNet-S for instant CPU math."),
            ),
            _ => (
                "ONNX CPU (≤ 1s)",
                "pp-formulanet-s",
                "No GPU detected — PP-FormulaNet-S (224 MB ONNX) is auto-picked for ≤ 1s CPU LaTeX OCR.".to_string(),
            ),
        };

        HardwareProfile {
            os,
            arch,
            ram_gb,
            gpu_name,
            gpu_vendor,
            recommended_backend: recommended_backend.to_string(),
            recommended_model_id: recommended_model_id.to_string(),
            recommendation_tip,
        }
    }
}
