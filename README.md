<div align="center">

<img src="src-tauri/icons/icon.png" width="116" height="116" alt="SnipMath App Icon" />

# SnipMath

**Fast, local, cross-platform Math OCR for macOS, Windows, and Linux.**

Snip any formula, table, or Markdown block on screen and copy clean **LaTeX**, **Typst**, or **MathML SVG** directly to your clipboard without cloud subscriptions or accounts.

<p>
  <a href="https://escaperr94.github.io/snipmath/">
    <img src="https://img.shields.io/badge/Launch_Page-get_SnipMath-000000?style=for-the-badge&logo=safari&logoColor=white" alt="Launch Page" />
  </a>
  <a href="https://github.com/escaperr94/snipmath/releases/tag/v1.0.6">
    <img src="https://img.shields.io/badge/Release-v1.0.6-30d158?style=for-the-badge&logo=github&logoColor=white" alt="Release v1.0.6" />
  </a>
  <img src="https://img.shields.io/badge/OS-macOS_%7C_Windows_%7C_Linux-222226?style=for-the-badge" alt="macOS Windows Linux" />
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-44444a?style=for-the-badge" alt="MIT License" />
  </a>
</p>

<p>
  <a href="https://escaperr94.github.io/snipmath/">Launch Page</a> ·
  <a href="#download">Direct Downloads</a> ·
  <a href="#autonomous-local-ocr-models">OCR Models</a> ·
  <a href="#default-shortcuts">Shortcuts</a> ·
  <a href="#build-from-source">Build from Source</a>
</p>

</div>

---

## Download

Get the installer for your platform on the [**SnipMath Launch Page**](https://escaperr94.github.io/snipmath/) or download directly from [`v1.0.6`](https://github.com/escaperr94/snipmath/releases/tag/v1.0.6):

| Platform | Architecture | Direct Installer | Size |
| --- | --- | --- | --- |
| **macOS** | Apple Silicon (`aarch64`) | [`SnipMath_1.0.6_aarch64.dmg`](https://github.com/escaperr94/snipmath/releases/download/v1.0.6/SnipMath_1.0.6_aarch64.dmg) | 17.9 MB |
| **macOS** | Intel (`x86_64`) | [`SnipMath_1.0.6_x64.dmg`](https://github.com/escaperr94/snipmath/releases/download/v1.0.6/SnipMath_1.0.6_x64.dmg) | 19.3 MB |
| **Windows** | `x64` (NSIS) | [`SnipMath_1.0.6_x64-setup.exe`](https://github.com/escaperr94/snipmath/releases/download/v1.0.6/SnipMath_1.0.6_x64-setup.exe) | 10.5 MB |
| **Windows** | `x64` (MSI) | [`SnipMath_1.0.6_x64_en-US.msi`](https://github.com/escaperr94/snipmath/releases/download/v1.0.6/SnipMath_1.0.6_x64_en-US.msi) | 23.2 MB |
| **Linux** | `x86_64` (Portable) | [`SnipMath_1.0.6_amd64.AppImage`](https://github.com/escaperr94/snipmath/releases/download/v1.0.6/SnipMath_1.0.6_amd64.AppImage) | 92.8 MB |
| **Linux** | Debian / Ubuntu | [`SnipMath_1.0.6_amd64.deb`](https://github.com/escaperr94/snipmath/releases/download/v1.0.6/SnipMath_1.0.6_amd64.deb) | 19.9 MB |
| **Linux** | Fedora / RHEL | [`SnipMath-1.0.6-1.x86_64.rpm`](https://github.com/escaperr94/snipmath/releases/download/v1.0.6/SnipMath-1.0.6-1.x86_64.rpm) | 19.9 MB |

---

## Autonomous Local OCR Models

On first launch, SnipMath recommends and sets up **PP-FormulaNet-S (ONNX)** (`~224 MB`) across macOS, Windows, and Linux for sub-second LaTeX OCR directly on CPU with zero background server.

Need extra models later? Click **Add Model** in Settings to plug in and swap custom local `.gguf` vision models or OpenAI-compatible APIs (**Ollama**, **LM Studio**, **vLLM**) anytime, and switch models in one click via `Cmd/Ctrl + K`.

---

## Features

* **3-Tab Workspace (`OCR` | `Detexify` | `CAS`)**: Dedicated core tabs in the header for screen OCR, handwriting symbol lookup, and interactive symbolic math.
* **Dedicated CAS Tab (`Cmd/Ctrl + E`)**: Quick templates (`∫`, `d/dx`, `lim`, `det`, `Solve`, `Plot`), `Simplify`, `Expand`, `Factor`, `Eval`, `Solve`, `d/dx`, `∫ dx`, and interactive 2D plots 100% offline.
* **Detexify Symbol Tab (`Cmd/Ctrl + D`)**: Sketch any symbol on a dot-grid canvas to get Top-8 ranked LaTeX candidates plus keyword filter; click once to insert and copy.
* **Universal Dark & Colored Background Preprocessing**: Automatically normalizes white, dark-mode, chalkboard, sepia, and colored background snips plus handwriting contrast into crisp ink before ONNX inference.
* **Bare LaTeX First**: Strips `$` and `$$` delimiters automatically so you control wrapping with one-click bottom pills (`Bare`, `$…$`, `$$…$$`, `align*`, `Typst`, and `SVG`).
* **Floating HUD & Audio Chime**: Works uniformly across **macOS, Windows, and Linux**. Even when the main window stays hidden (`silent snip-to-copy`), a top-center `#000` floating HUD pill and soft harmonic chime confirm every scan.
* **Compact Floating Scratchpad**: Always-on-top draggable window with live KaTeX preview, zoom controls, inline editor, Re-scan button, source thumbnail preview, and history stepping.
* **Streamlined First-Run Onboarding & Interactive Shortcut Recorder**: Sets up **PP-FormulaNet-S (224 MB)** out of the box, lets you pick a 1-click OS hotkey (`Ctrl+Alt+M`, `Alt+Shift+S`, `Alt+Q` on Windows/Linux or `Cmd+Opt+Shift+E` on macOS), and lets you add/swap extra models later.
* **Smart Clipboard & Drag-and-Drop**: Paste screenshots with `Cmd/Ctrl + V` or drag image files directly onto the canvas.
* **Idle Memory Unload**: Unloads `llama-server` weights after inactivity so RAM stays free.

---

## Default Shortcuts

| Context | Action | Default Shortcut |
| --- | --- | --- |
| **Global** | Snip screen region | `Cmd+Opt+Shift+E` (macOS) / `Ctrl+Alt+M` (Win & Linux) |
| **Global** | Snip LaTeX formula only | Unassigned *(configurable in Settings)* |
| **Global** | Toggle floating window | Unassigned *(configurable in Settings)* |
| **In-App** | Open CAS tab (Compute & 2D Plot) | `Cmd/Ctrl + E` |
| **In-App** | Open Detexify symbol lookup tab | `Cmd/Ctrl + D` |
| **In-App** | Command palette & history search | `Cmd/Ctrl + K` |
| **In-App** | Copy formatted output & hide window | `Cmd/Ctrl + Enter` |
| **In-App** | New scratchpad | `Cmd/Ctrl + N` |
| **In-App** | Float on top (pin) | `Cmd/Ctrl + P` |
| **In-App** | Older / newer note | `Cmd/Ctrl + [` / `Cmd/Ctrl + ]` |
| **In-App** | Quick copy (`Bare`, `$…$`, `$$…$$`, `Typst`) | `Cmd/Ctrl + 1..4` |
| **In-App** | Paste image for OCR / Dismiss | `Cmd/Ctrl + V` / `Esc` |

---

## Platform Setup Notes

<details>
<summary><strong>macOS</strong> (Apple Silicon & Intel, Screen Recording & Gatekeeper)</summary>

1. Open the `.dmg` and drag **SnipMath.app** into **Applications**.
2. Because open-source builds are not notarized with a paid Apple Developer ID, if macOS displays a Gatekeeper warning on first launch, clear the quarantine attribute once:
   ```bash
   xattr -cr /Applications/SnipMath.app
   ```
3. Grant **Screen Recording** permission when prompted so global region capture works.

</details>

<details>
<summary><strong>Windows</strong> (Auto CUDA 12.4 / Vulkan / ONNX CPU)</summary>

* **NVIDIA GPUs**: Automatically downloads the CUDA 12.4 `llama.cpp` runtime plus matching `cudart` DLLs. No separate CUDA Toolkit install required.
* **AMD / Intel iGPUs**: Uses Vulkan automatically, or pick **PP-FormulaNet-S (ONNX)** for fast CPU inference.
* Frameless top chrome includes native minimize and close-to-tray buttons.

</details>

<details>
<summary><strong>Linux</strong> (AppImage, .deb, .rpm)</summary>

* Uses Vulkan on NVIDIA/AMD/Intel GPUs and **PP-FormulaNet-S (ONNX)** on CPU-only setups.
* Works on X11 and Wayland (`libxcb`, `pipewire`, and `xdg-desktop-portal`).

</details>

---

## Build From Source

### Prerequisites
* [Node.js](https://nodejs.org/) 22+
* [Rust](https://www.rust-lang.org/) `1.93.0` (`rustup install 1.93.0`)
* [Tauri v2 system prerequisites](https://v2.tauri.app/start/prerequisites/)

On Ubuntu / Debian:
```bash
sudo apt-get update
sudo apt-get install -y libwebkit2gtk-4.1-dev libappindicator3-dev librsvg2-dev patchelf libxdo-dev libxcb1-dev libxcb-randr0-dev libdbus-1-dev pkg-config libpipewire-0.3-dev
```

### Build Commands
```bash
git clone https://github.com/escaperr94/snipmath.git
cd snipmath
npm install

# Development mode
npm run tauri dev

# Production bundle for your current OS
npm run tauri build
```

> **macOS note**: Keep `DEVELOPER_DIR` unset when building with Homebrew Rust so Cargo proc-macro dylibs link properly.

---

## License

Released under the [MIT License](LICENSE).
