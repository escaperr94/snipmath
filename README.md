# SnipMath

Fast, local, cross-platform Math OCR desktop app for macOS, Windows, and Linux. Snip any formula, text block, or table on screen and copy clean LaTeX, Markdown, Typst, or MathML SVG directly to your clipboard without cloud subscriptions or accounts.

## Download

Prebuilt installers for every platform are published on [GitHub Releases](https://github.com/escaperr94/snipmath/releases/latest):

| Platform | Architecture | Installer / Package |
| --- | --- | --- |
| macOS | Apple Silicon (`aarch64`) | `.dmg` |
| macOS | Intel (`x86_64`) | `.dmg` |
| Windows | `x64` | `.exe` (NSIS) / `.msi` |
| Linux | `x64` | `.AppImage` / `.deb` |

## Autonomous Local OCR Models

On first launch, SnipMath inspects your OS, GPU, and system RAM automatically, recommends the fastest compatible model, and downloads the required runtime with one click inside the app:

| Model | Size | Engine | Best For |
| --- | --- | --- | --- |
| **GLM-OCR Q8_0** *(Best Choice)* | ~1.35 GB | llama.cpp (Metal / CUDA / Vulkan) | Apple Silicon Macs (`> 8 GB` RAM) and Windows/Linux GPUs (`>= 12 GB` RAM). Highest accuracy for LaTeX, Markdown, tables, and text. |
| **GLM-OCR Q4_K_M** *(Light RAM)* | ~0.95 GB | llama.cpp (Metal / CUDA / Vulkan) | 8 GB RAM laptops and integrated GPUs. Uses ~30% less memory than Q8_0. |
| **PP-FormulaNet-S (ONNX)** *(CPU <= 1s)* | ~224 MB | Built-in ONNX Runtime | CPU-only machines and Intel Macs with no discrete GPU. Instant formula recognition in under 1 second with no background server needed. |

Prefer a remote API or existing local server? Enable **Custom Endpoint** in Settings to connect SnipMath to Ollama, vLLM, LM Studio, or any OpenAI-compatible vision endpoint.

## Features

- **Bare LaTeX by Default**: Strips `$` and `$$` delimiters automatically so you control wrapping with one-click bottom pills (`Bare`, `$…$`, `$$…$$`, `align*`, `Typst`, and `SVG`).
- **Floating HUD Notification & Audio Chime**: Works across macOS, Windows, and Linux. Even when the main window is hidden (silent snip-to-copy mode), a lightweight top-center notification pill and subtle harmonic chime confirm each scan and copy.
- **Compact Floating Scratchpad**: Always-on-top draggable window with live KaTeX preview, zoom controls, inline LaTeX editor, Re-scan button, source image preview, and quick note stepping.
- **Interactive Shortcut Recorder**: Remap all 3 global hotkeys (*Snip screen*, *Snip LaTeX only*, *Toggle window*) and all in-app shortcuts directly in Settings by pressing keys.
- **Smart Clipboard & Drag-and-Drop**: Paste screenshots with `Cmd/Ctrl + V` or drag image files onto the scratchpad to run OCR immediately.
- **Idle Memory Unload**: Automatically unloads `llama-server` weights after inactivity so your RAM stays free.

## Default Shortcuts

### Global Shortcuts

| Action | Default |
| --- | --- |
| Snip screen region | `Cmd/Ctrl + Alt + Shift + E` |
| Snip LaTeX only | Unassigned (configurable in Settings) |
| Toggle floating window | Unassigned (configurable in Settings) |

### In-App Shortcuts

| Action | Default |
| --- | --- |
| Command palette & history search | `Cmd/Ctrl + K` |
| New scratchpad | `Cmd/Ctrl + N` |
| Float on top (pin) | `Cmd/Ctrl + P` |
| Older / newer note | `Cmd/Ctrl + [` / `Cmd/Ctrl + ]` |
| Copy formatted output & hide window | `Cmd/Ctrl + Enter` |
| Quick copy (`Bare`, `$…$`, `$$…$$`, `Typst`) | `Cmd/Ctrl + 1..4` |
| Paste image for OCR | `Cmd/Ctrl + V` |
| Hide window / dismiss modal | `Esc` |

All global and in-app shortcuts can be customized or reset in Settings.

## Platform Notes

### macOS
1. Open the `.dmg` and drag **SnipMath.app** into **Applications**.
2. Because open-source builds are not notarized with a paid Apple Developer ID yet, if macOS shows an *"app is damaged"* or Gatekeeper warning on first launch, run:
   ```bash
   xattr -cr /Applications/SnipMath.app
   ```
3. Grant **Screen Recording** permission when prompted so global screen capture can read selected regions.

### Windows
- **NVIDIA GPUs**: SnipMath automatically downloads the CUDA 12.4 `llama.cpp` runtime plus matching `cudart` libraries. No separate CUDA Toolkit installation is required.
- **AMD / Intel iGPUs**: Automatically selects the Vulkan GPU backend, or use **PP-FormulaNet-S (ONNX)** on CPU-only laptops.
- **Frameless Window Controls**: Includes native minimize and close-to-tray buttons plus a fullscreen capture overlay with live pixel dimensions.

### Linux
- **GPU & CPU Support**: Uses Vulkan on NVIDIA/AMD/Intel GPUs and falls back cleanly to **PP-FormulaNet-S (ONNX)** on CPU-only setups.
- Requires X11 or Wayland screen capture permissions (`libxcb` / `pipewire` / `xdg-desktop-portal`).

## Build From Source

### Prerequisites
- [Node.js](https://nodejs.org/) 22+
- [Rust](https://www.rust-lang.org/) `1.93.0` (`rustup install 1.93.0`)
- [Tauri v2 system prerequisites](https://v2.tauri.app/start/prerequisites/)

On Ubuntu / Debian, install system libraries:
```bash
sudo apt-get update
sudo apt-get install -y libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf libxdo-dev libxcb1-dev libxcb-randr0-dev libdbus-1-dev pkg-config libpipewire-0.3-dev
```

### Commands
```bash
git clone https://github.com/escaperr94/snipmath.git
cd snipmath
npm install

# Run in development mode
npm run tauri dev

# Build production installer for your current OS
npm run tauri build
```

> **Note for macOS local builds with Homebrew Rust**: Keep `DEVELOPER_DIR` unset (use Apple Command Line Tools) so Cargo proc-macro dylibs link properly.

## License

[MIT](LICENSE)
