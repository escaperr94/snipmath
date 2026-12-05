use crate::config::AppSettings;
use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use image::imageops::FilterType;
use image::ImageFormat;
use regex::Regex;
use serde::{Deserialize, Serialize};
use std::io::Cursor;
use std::sync::OnceLock;
use std::time::Instant;

#[derive(Debug, Clone, Serialize)]
pub struct OcrOutcome {
    pub raw_text: String,
    pub latex: String,
    pub elapsed_ms: u64,
    pub thumbnail_b64: String,
    pub image_b64: String,
}

#[derive(Debug, Deserialize)]
struct ChatCompletionResponse {
    choices: Vec<ChatChoice>,
}

#[derive(Debug, Deserialize)]
struct ChatChoice {
    message: ChatMessage,
}

#[derive(Debug, Deserialize)]
struct ChatMessage {
    content: String,
}

fn prompt_for_model_and_mode(model_id: &str, mode: &str, use_custom: bool) -> &'static str {
    if !use_custom && model_id.starts_with("glm-ocr") {
        match mode {
            "formula" => "Formula Recognition:",
            "table" => "Table Recognition:",
            _ => "Text Recognition:",
        }
    } else {
        match mode {
            "formula" => "Transcribe the mathematical formula in this image as clean single-line LaTeX. Output only the formula without explanations or markdown fences.",
            "table" => "Transcribe the table in this image as clean Markdown table syntax. Output only the table.",
            _ => "Transcribe all text and math in this image into clean Markdown with LaTeX math. Output only the transcription.",
        }
    }
}

pub fn strip_math_delimiters(input: &str) -> String {
    static RE_FENCE: OnceLock<Regex> = OnceLock::new();
    static RE_DBL_DOLLAR: OnceLock<Regex> = OnceLock::new();
    static RE_BRACKET: OnceLock<Regex> = OnceLock::new();
    static RE_PAREN: OnceLock<Regex> = OnceLock::new();
    static RE_SINGLE_DOLLAR: OnceLock<Regex> = OnceLock::new();

    let mut text = input.trim().to_string();

    let fence = RE_FENCE.get_or_init(|| {
        Regex::new(r"(?s)^```(?:markdown|latex|tex|html)?\s*\n(.*?)\n```$").unwrap()
    });
    if let Some(caps) = fence.captures(&text) {
        text = caps[1].trim().to_string();
    }

    let dbl_dollar = RE_DBL_DOLLAR.get_or_init(|| Regex::new(r"(?s)\$\$(.*?)\$\$").unwrap());
    text = dbl_dollar
        .replace_all(&text, |caps: &regex::Captures| caps[1].trim().to_string())
        .into_owned();

    let bracket = RE_BRACKET.get_or_init(|| Regex::new(r"(?s)\\\[(.*?)\\\]").unwrap());
    text = bracket
        .replace_all(&text, |caps: &regex::Captures| caps[1].trim().to_string())
        .into_owned();

    let paren = RE_PAREN.get_or_init(|| Regex::new(r"(?s)\\\((.*?)\\\)").unwrap());
    text = paren
        .replace_all(&text, |caps: &regex::Captures| caps[1].trim().to_string())
        .into_owned();

    let single_dollar = RE_SINGLE_DOLLAR
        .get_or_init(|| Regex::new(r"\$([^$\n]+?)\$").unwrap());
    text = single_dollar
        .replace_all(&text, |caps: &regex::Captures| {
            let inner = caps[1].trim();
            // Avoid stripping currency like "$50" if it starts with digit and has no math symbols
            if inner.chars().next().is_some_and(|c| c.is_ascii_digit())
                && !inner.contains('\\')
                && !inner.contains('^')
                && !inner.contains('_')
                && !inner.contains('=')
            {
                format!("${}", caps[1].to_string())
            } else {
                inner.to_string()
            }
        })
        .into_owned();

    text.trim().to_string()
}

pub fn prepare_images(
    image_bytes: &[u8],
    max_side: u32,
) -> Result<(String, String), String> {
    let img = image::load_from_memory(image_bytes)
        .map_err(|e| format!("Could not decode image: {e}"))?;

    let w = img.width();
    let h = img.height();

    // Downscale HiDPI / Retina captures quickly using Triangle filter to cut vision tokens
    let infer_img = if max_side > 0 && w.max(h) > max_side {
        img.resize(max_side, max_side, FilterType::Triangle)
    } else {
        img.clone()
    };

    let mut png_buf = Cursor::new(Vec::new());
    infer_img
        .write_to(&mut png_buf, ImageFormat::Png)
        .map_err(|e| format!("Failed encoding PNG: {e}"))?;
    let image_b64 = B64.encode(png_buf.into_inner());

    // Compact JPEG thumbnail for history & preview card
    let thumb = img.thumbnail(360, 220);
    let mut thumb_buf = Cursor::new(Vec::new());
    thumb
        .to_rgb8()
        .write_to(&mut thumb_buf, ImageFormat::Jpeg)
        .map_err(|e| format!("Failed encoding thumbnail: {e}"))?;
    let thumbnail_b64 = B64.encode(thumb_buf.into_inner());

    Ok((image_b64, thumbnail_b64))
}

pub async fn run_ocr_request(
    client: &reqwest::Client,
    port: u16,
    image_bytes: &[u8],
    mode: &str,
    settings: &AppSettings,
) -> Result<OcrOutcome, String> {
    let started = Instant::now();
    let max_side = settings.max_image_side;
    let bytes_owned = image_bytes.to_vec();

    let (image_b64, thumbnail_b64) = tokio::task::spawn_blocking(move || {
        prepare_images(&bytes_owned, max_side)
    })
    .await
    .map_err(|e| format!("Image prep task failed: {e}"))??;

    let prompt = prompt_for_model_and_mode(&settings.model_id, mode, settings.use_custom_endpoint);
    let max_tokens: u32 = if mode == "formula" { 512 } else { 1024 };
    let model_name = if settings.use_custom_endpoint && !settings.custom_model_name.trim().is_empty() {
        settings.custom_model_name.trim()
    } else {
        "glm-ocr"
    };

    let payload = serde_json::json!({
        "model": model_name,
        "temperature": 0.0,
        "top_k": 1,
        "max_tokens": max_tokens,
        "messages": [
            {
                "role": "user",
                "content": [
                    { "type": "text", "text": prompt },
                    {
                        "type": "image_url",
                        "image_url": {
                            "url": format!("data:image/png;base64,{image_b64}")
                        }
                    }
                ]
            }
        ]
    });

    let endpoint = if settings.use_custom_endpoint && !settings.custom_endpoint_url.trim().is_empty() {
        settings.custom_endpoint_url.trim().to_string()
    } else {
        format!("http://127.0.0.1:{port}/v1/chat/completions")
    };

    let mut req = client.post(&endpoint).json(&payload);
    if settings.use_custom_endpoint && !settings.custom_api_key.trim().is_empty() {
        req = req.bearer_auth(settings.custom_api_key.trim());
    }

    let resp = req
        .send()
        .await
        .map_err(|e| format!("Inference request failed: {e}"))?;

    if !resp.status().is_success() {
        let status = resp.status();
        let body = resp.text().await.unwrap_or_default();
        return Err(format!("Inference server returned {status}: {body}"));
    }

    let parsed: ChatCompletionResponse = resp
        .json()
        .await
        .map_err(|e| format!("Invalid llama-server JSON: {e}"))?;

    let raw_text = parsed
        .choices
        .into_iter()
        .next()
        .map(|c| c.message.content.trim().to_string())
        .unwrap_or_default();

    let mut latex = if settings.strip_math_delimiters {
        strip_math_delimiters(&raw_text)
    } else {
        raw_text.clone()
    };

    if mode == "formula" {
        latex = latex
            .lines()
            .map(str::trim)
            .filter(|l| !l.is_empty())
            .collect::<Vec<_>>()
            .join(" ");
    }

    let elapsed_ms = started.elapsed().as_millis() as u64;

    Ok(OcrOutcome {
        raw_text,
        latex,
        elapsed_ms,
        thumbnail_b64,
        image_b64,
    })
}
