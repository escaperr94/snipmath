use crate::config::{models_dir, AppSettings};
use crate::hardware::model_preset;
use crate::ocr::{prepare_images, strip_math_delimiters, OcrOutcome};
use image::imageops::{overlay, resize, FilterType};
use image::{DynamicImage, RgbImage};
use ort::session::{builder::GraphOptimizationLevel, Session};
use ort::value::Tensor;
use regex::Regex;
use serde::Deserialize;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::Path;
use std::sync::{LazyLock, Mutex, OnceLock};
use std::time::Instant;

const TARGET_SIZE: u32 = 384;
const CROP_THRESHOLD: u8 = 220;
const NORM_MEAN: f32 = 0.7931;
const NORM_STD: f32 = 0.1738;
const SOS_TOKEN_ID: i64 = 0;
const PAD_TOKEN_ID: i64 = 1;
const EOS_TOKEN_ID: i64 = 2;

#[derive(Debug, Deserialize)]
struct TokenizerJson {
    model: TokenizerModelJson,
    #[serde(default)]
    added_tokens: Vec<AddedTokenJson>,
}

#[derive(Debug, Deserialize)]
struct TokenizerModelJson {
    vocab: HashMap<String, i64>,
}

#[derive(Debug, Deserialize)]
struct AddedTokenJson {
    id: i64,
    #[serde(default)]
    special: bool,
}

struct BpeDecoder {
    id_to_token: HashMap<i64, String>,
    special_ids: HashSet<i64>,
    unicode_to_byte: HashMap<char, u8>,
}

impl BpeDecoder {
    fn from_file(path: &Path) -> Result<Self, String> {
        let raw = fs::read_to_string(path)
            .map_err(|e| format!("Failed reading ONNX tokenizer {}: {e}", path.display()))?;
        let parsed: TokenizerJson = serde_json::from_str(&raw)
            .map_err(|e| format!("Invalid ONNX tokenizer JSON: {e}"))?;

        let mut id_to_token = HashMap::with_capacity(parsed.model.vocab.len());
        for (tok, id) in parsed.model.vocab {
            id_to_token.insert(id, tok);
        }

        let mut special_ids = HashSet::from([SOS_TOKEN_ID, PAD_TOKEN_ID, EOS_TOKEN_ID]);
        for item in parsed.added_tokens {
            if item.special {
                special_ids.insert(item.id);
            }
        }

        Ok(Self {
            id_to_token,
            special_ids,
            unicode_to_byte: build_gpt2_unicode_to_byte(),
        })
    }

    fn decode_tokens(&self, ids: &[i64]) -> String {
        let mut raw_tokens = String::new();
        for &id in ids {
            if id == EOS_TOKEN_ID {
                break;
            }
            if self.special_ids.contains(&id) {
                continue;
            }
            if let Some(tok) = self.id_to_token.get(&id) {
                raw_tokens.push_str(tok);
            }
        }

        let mut bytes = Vec::with_capacity(raw_tokens.len());
        for ch in raw_tokens.chars() {
            if let Some(&b) = self.unicode_to_byte.get(&ch) {
                bytes.push(b);
            } else {
                let mut buf = [0u8; 4];
                bytes.extend_from_slice(ch.encode_utf8(&mut buf).as_bytes());
            }
        }

        let decoded = String::from_utf8_lossy(&bytes).trim().to_string();
        normalize_latex(&decoded)
    }
}

/// Builds the inverse of OpenAI GPT-2 `bytes_to_unicode()` used by ByteLevel BPE.
fn build_gpt2_unicode_to_byte() -> HashMap<char, u8> {
    let mut bs: Vec<u16> = (u16::from(b'!')..=u16::from(b'~'))
        .chain(0xa1u16..=0xacu16)
        .chain(0xaeu16..=0xffu16)
        .collect();
    let mut cs: Vec<u32> = bs.iter().map(|&b| u32::from(b)).collect();
    let mut n: u32 = 0;
    for b in 0u16..=255 {
        if !bs.contains(&b) {
            bs.push(b);
            cs.push(256 + n);
            n += 1;
        }
    }

    let mut map = HashMap::with_capacity(256);
    for (b, c) in bs.into_iter().zip(cs.into_iter()) {
        if let Some(ch) = char::from_u32(c) {
            map.insert(ch, b as u8);
        }
    }
    map
}

fn normalize_latex(latex: &str) -> String {
    static TEXT_CMD_RE: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"(\\(?:operatorname|mathrm|text|mathbf)\s?\*?\s*\{[^{}]*\})").unwrap());
    static LETTER_NONLETTER_RE: LazyLock<Regex> =
        LazyLock::new(|| Regex::new(r"([a-zA-Z])\s+([^a-zA-Z\s])").unwrap());

    let mut out = latex.replace('"', "");
    out = TEXT_CMD_RE
        .replace_all(&out, |caps: &regex::Captures| caps[1].replace(' ', ""))
        .into_owned();

    // Collapse redundant spaces between non-letters (matches LaTeXOCRDecode behavior)
    let mut prev = String::new();
    for _ in 0..8 {
        if prev == out {
            break;
        }
        prev = out.clone();
        let chars: Vec<char> = out.chars().collect();
        let mut next = String::with_capacity(out.len());
        let mut i = 0;
        while i < chars.len() {
            if i + 1 < chars.len() && chars[i] == '\\' && chars[i + 1] == ' ' {
                next.push(chars[i]);
                i += 1;
            } else if i + 1 < chars.len() && chars[i + 1].is_whitespace() {
                let is_nonletter_left = !chars[i].is_ascii_alphabetic();
                let mut j = i + 1;
                while j < chars.len() && chars[j].is_whitespace() {
                    j += 1;
                }
                if j < chars.len() && is_nonletter_left && !chars[j].is_ascii_alphabetic() {
                    next.push(chars[i]);
                    i = j;
                } else {
                    next.push(chars[i]);
                    i += 1;
                }
            } else {
                next.push(chars[i]);
                i += 1;
            }
        }
        out = next;
    }

    out = LETTER_NONLETTER_RE.replace_all(&out, "$1$2").into_owned();
    out.split_whitespace().collect::<Vec<_>>().join(" ")
}

struct OnnxFormulaEngine {
    model_path: String,
    session: Session,
    decoder: BpeDecoder,
}

static ONNX_ENGINE: OnceLock<Mutex<Option<OnnxFormulaEngine>>> = OnceLock::new();

fn median_u8(values: &mut [u8]) -> u8 {
    if values.is_empty() {
        return 255;
    }
    values.sort_unstable();
    values[values.len() / 2]
}

fn clean_formula_image(img: &RgbImage) -> RgbImage {
    let (w, h) = img.dimensions();
    if w == 0 || h == 0 {
        return img.clone();
    }

    let mut rs = Vec::with_capacity(((w + h) * 2) as usize);
    let mut gs = Vec::with_capacity(((w + h) * 2) as usize);
    let mut bs = Vec::with_capacity(((w + h) * 2) as usize);

    for x in 0..w {
        for y in [0, h - 1] {
            let p = img.get_pixel(x, y);
            rs.push(p[0]);
            gs.push(p[1]);
            bs.push(p[2]);
        }
    }
    if h > 2 {
        for y in 1..(h - 1) {
            for x in [0, w - 1] {
                let p = img.get_pixel(x, y);
                rs.push(p[0]);
                gs.push(p[1]);
                bs.push(p[2]);
            }
        }
    }

    let bg_r = median_u8(&mut rs) as f32;
    let bg_g = median_u8(&mut gs) as f32;
    let bg_b = median_u8(&mut bs) as f32;

    let mut dists = Vec::with_capacity((w * h) as usize);
    let mut max_dist = 0.0_f32;
    for p in img.pixels() {
        let dr = p[0] as f32 - bg_r;
        let dg = p[1] as f32 - bg_g;
        let db = p[2] as f32 - bg_b;
        let dist = (dr * dr + dg * dg + db * db).sqrt();
        if dist > max_dist {
            max_dist = dist;
        }
        dists.push(dist);
    }

    if max_dist < 18.0 {
        return img.clone();
    }

    let noise_floor = (max_dist * 0.14).clamp(8.0, 28.0);
    let active_span = (max_dist - noise_floor).max(1.0);

    let mut out = RgbImage::new(w, h);
    for (idx, p) in out.pixels_mut().enumerate() {
        let d = dists[idx];
        let val = if d <= noise_floor {
            255
        } else {
            let norm = ((d - noise_floor) / active_span).clamp(0.0, 1.0);
            let ink = norm.powf(1.25);
            ((1.0 - ink) * 255.0).round().clamp(0.0, 255.0) as u8
        };
        *p = image::Rgb([val, val, val]);
    }
    out
}

fn preprocess_formula_image(image_bytes: &[u8]) -> Result<Vec<f32>, String> {
    let img = image::load_from_memory(image_bytes)
        .map_err(|e| format!("Could not decode image: {e}"))?
        .to_rgb8();

    let cleaned = clean_formula_image(&img);
    let cropped = crop_margin(&cleaned);
    let padded = resize_and_pad(&cropped, TARGET_SIZE, TARGET_SIZE);

    let len = (TARGET_SIZE * TARGET_SIZE) as usize;
    let mut tensor = vec![1.0_f32; len];

    for (x, y, pixel) in padded.enumerate_pixels() {
        let r = (pixel[0] as f32 / 255.0 - NORM_MEAN) / NORM_STD;
        let g = (pixel[1] as f32 / 255.0 - NORM_MEAN) / NORM_STD;
        let b = (pixel[2] as f32 / 255.0 - NORM_MEAN) / NORM_STD;
        let gray = 0.299 * r + 0.587 * g + 0.114 * b;
        tensor[(y as usize) * (TARGET_SIZE as usize) + (x as usize)] = gray;
    }

    Ok(tensor)
}

fn crop_margin(img: &RgbImage) -> RgbImage {
    let gray = DynamicImage::ImageRgb8(img.clone()).to_luma8();
    let (width, height) = gray.dimensions();
    let mut min_val = u8::MAX;
    let mut max_val = u8::MIN;
    for p in gray.pixels() {
        min_val = min_val.min(p[0]);
        max_val = max_val.max(p[0]);
    }
    if max_val == min_val {
        return img.clone();
    }

    let range = (max_val - min_val) as f32;
    let mut min_x = width;
    let mut min_y = height;
    let mut max_x = 0;
    let mut max_y = 0;

    for (x, y, p) in gray.enumerate_pixels() {
        let normalized = (((p[0] - min_val) as f32 / range) * 255.0) as u8;
        if normalized < CROP_THRESHOLD {
            min_x = min_x.min(x);
            min_y = min_y.min(y);
            max_x = max_x.max(x);
            max_y = max_y.max(y);
        }
    }

    if min_x >= max_x || min_y >= max_y {
        return img.clone();
    }

    let cw = max_x - min_x + 1;
    let ch = max_y - min_y + 1;
    let cropped = image::imageops::crop_imm(img, min_x, min_y, cw, ch).to_image();
    let mut padded = RgbImage::from_pixel(cw + 12, ch + 12, image::Rgb([255, 255, 255]));
    overlay(&mut padded, &cropped, 6, 6);
    padded
}

fn resize_and_pad(img: &RgbImage, target_w: u32, target_h: u32) -> RgbImage {
    let (w, h) = img.dimensions();
    if w == 0 || h == 0 {
        return RgbImage::new(target_w, target_h);
    }
    let scale = (target_w.min(target_h) as f32) / (w.max(h) as f32);
    let new_w = ((w as f32 * scale) as u32).clamp(1, target_w);
    let new_h = ((h as f32 * scale) as u32).clamp(1, target_h);
    let resized = resize(img, new_w, new_h, FilterType::Triangle);

    let mut canvas = RgbImage::from_pixel(target_w, target_h, image::Rgb([0, 0, 0]));
    let pad_left = ((target_w - new_w) / 2) as i64;
    let pad_top = ((target_h - new_h) / 2) as i64;
    overlay(&mut canvas, &resized, pad_left, pad_top);
    canvas
}

fn run_sync_onnx(
    model_path: &Path,
    tokenizer_path: &Path,
    image_bytes: &[u8],
) -> Result<String, String> {
    let tensor_data = preprocess_formula_image(image_bytes)?;
    let input_tensor = Tensor::from_array((
        [1usize, 1usize, TARGET_SIZE as usize, TARGET_SIZE as usize],
        tensor_data,
    ))
    .map_err(|e| format!("Failed creating ONNX tensor: {e}"))?;

    let lock = ONNX_ENGINE.get_or_init(|| Mutex::new(None));
    let mut guard = lock
        .lock()
        .map_err(|_| "ONNX engine lock poisoned".to_string())?;

    let model_key = model_path.to_string_lossy().to_string();
    let needs_load = guard
        .as_ref()
        .is_none_or(|eng| eng.model_path != model_key);

    if needs_load {
        let threads = std::thread::available_parallelism()
            .map(|n| n.get().clamp(2, 8))
            .unwrap_or(4);
        let session = Session::builder()
            .map_err(|e| format!("ORT session builder error: {e}"))?
            .with_optimization_level(GraphOptimizationLevel::Level3)
            .map_err(|e| format!("ORT optimization config error: {e}"))?
            .with_intra_threads(threads)
            .map_err(|e| format!("ORT thread config error: {e}"))?
            .commit_from_file(model_path)
            .map_err(|e| format!("Failed loading {}: {e}", model_path.display()))?;

        let decoder = BpeDecoder::from_file(tokenizer_path)?;
        *guard = Some(OnnxFormulaEngine {
            model_path: model_key,
            session,
            decoder,
        });
    }

    let engine = guard.as_mut().expect("ONNX engine initialized");
    let input_name = engine
        .session
        .inputs
        .first()
        .map(|i| i.name.clone())
        .ok_or_else(|| "PP-FormulaNet ONNX model has no inputs".to_string())?;

    let outputs = engine
        .session
        .run(ort::inputs![input_name => input_tensor])
        .map_err(|e| format!("PP-FormulaNet ONNX inference failed: {e}"))?;

    for (_name, value) in outputs.iter() {
        if let Ok((shape, data)) = value.try_extract_tensor::<i64>() {
            if shape.len() == 2 && !data.is_empty() {
                return Ok(engine.decoder.decode_tokens(data));
            }
        }
    }

    // Fallback: inspect outputs if token tensor is i32 on some exports
    for (_name, value) in outputs.iter() {
        if let Ok((shape, data)) = value.try_extract_tensor::<i32>() {
            if shape.len() == 2 && !data.is_empty() {
                let ids: Vec<i64> = data.iter().map(|&v| i64::from(v)).collect();
                return Ok(engine.decoder.decode_tokens(&ids));
            }
        }
    }

    let summary: Vec<String> = outputs
        .iter()
        .map(|(n, v)| match v.dtype() {
            ort::value::ValueType::Tensor { ty, shape, .. } => format!("{n}:{ty:?}{shape:?}"),
            other => format!("{n}:{other:?}"),
        })
        .collect();
    Err(format!(
        "Unexpected ONNX output tensor layout ({})",
        summary.join(", ")
    ))
}

pub async fn run_onnx_formula_ocr(
    app: &tauri::AppHandle,
    image_bytes: &[u8],
    settings: &AppSettings,
) -> Result<OcrOutcome, String> {
    let started = Instant::now();
    let preset = model_preset(&settings.model_id);
    let models = models_dir(app)?;
    let model_path = models.join(&preset.model_file);
    let tokenizer_path = models.join(&preset.aux_file);

    if !model_path.is_file() || !tokenizer_path.is_file() {
        return Err(format!(
            "{} is not installed yet. Download it in Settings.",
            preset.name
        ));
    }

    let max_side = settings.max_image_side;
    let bytes_owned = image_bytes.to_vec();
    let bytes_for_infer = image_bytes.to_vec();

    let (raw_text, (image_b64, thumbnail_b64)) = tokio::task::spawn_blocking(move || {
        let raw = run_sync_onnx(&model_path, &tokenizer_path, &bytes_for_infer)?;
        let imgs = prepare_images(&bytes_owned, max_side)?;
        Ok::<(String, (String, String)), String>((raw, imgs))
    })
    .await
    .map_err(|e| format!("ONNX OCR task panicked: {e}"))??;

    let latex = if settings.strip_math_delimiters {
        strip_math_delimiters(&raw_text)
    } else {
        raw_text.clone()
    };

    let elapsed_ms = started.elapsed().as_millis() as u64;

    Ok(OcrOutcome {
        raw_text,
        latex,
        elapsed_ms,
        thumbnail_b64,
        image_b64,
    })
}

pub fn unload_onnx_session() {
    if let Some(lock) = ONNX_ENGINE.get() {
        if let Ok(mut guard) = lock.lock() {
            *guard = None;
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn dark_background_inverts_and_crops_formula() {
        let mut dark = RgbImage::from_pixel(64, 40, image::Rgb([17, 17, 19]));
        for y in 14..26 {
            for x in 18..46 {
                dark.put_pixel(x, y, image::Rgb([255, 255, 255]));
            }
        }

        let cleaned = clean_formula_image(&dark);
        assert_eq!(cleaned.get_pixel(0, 0), &image::Rgb([255, 255, 255]));
        assert_eq!(cleaned.get_pixel(30, 20), &image::Rgb([0, 0, 0]));

        let cropped = crop_margin(&cleaned);
        assert_eq!(cropped.dimensions(), (40, 24));
    }

    #[test]
    fn colored_chalkboard_becomes_black_on_white() {
        let mut board = RgbImage::from_pixel(64, 40, image::Rgb([27, 67, 50]));
        for y in 14..26 {
            for x in 18..46 {
                board.put_pixel(x, y, image::Rgb([255, 224, 102]));
            }
        }

        let cleaned = clean_formula_image(&board);
        assert_eq!(cleaned.get_pixel(0, 0), &image::Rgb([255, 255, 255]));
        assert_eq!(cleaned.get_pixel(30, 20), &image::Rgb([0, 0, 0]));

        let cropped = crop_margin(&cleaned);
        assert_eq!(cropped.dimensions(), (40, 24));
    }

    #[test]
    fn light_background_stays_clean_black_on_white() {
        let mut light = RgbImage::from_pixel(64, 40, image::Rgb([255, 255, 255]));
        for y in 14..26 {
            for x in 18..46 {
                light.put_pixel(x, y, image::Rgb([0, 0, 0]));
            }
        }

        let cleaned = clean_formula_image(&light);
        assert_eq!(cleaned.get_pixel(0, 0), &image::Rgb([255, 255, 255]));
        assert_eq!(cleaned.get_pixel(30, 20), &image::Rgb([0, 0, 0]));

        let cropped = crop_margin(&cleaned);
        assert_eq!(cropped.dimensions(), (40, 24));
    }
}
