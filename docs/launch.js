function safeRenderMath(el, tex) {
  if (typeof katex === "undefined") {
    el.textContent = tex;
    return;
  }
  try {
    katex.render(tex, el, { throwOnError: false, displayMode: true });
  } catch {
    el.textContent = tex;
  }
}

// Window tabs
document.querySelectorAll(".win-tab").forEach((btn) => {
  btn.addEventListener("click", () => {
    const name = btn.dataset.tab;
    setActive(".win-tab", btn);
    document.querySelectorAll(".win-pane").forEach((p) => p.classList.toggle("active", p.dataset.pane === name));
    if (name === "draw") {
      resizeDrawingPad();
    }
  });
});

// Tab 1: Snip background presets + copy format
const codeOutput = document.getElementById("snip-code-out");
const GAUSSIAN_TEX = codeOutput.textContent;
const COPY_FORMATS = {
  bare: GAUSSIAN_TEX,
  inline: '$' + GAUSSIAN_TEX + '$',
  block: '$$' + GAUSSIAN_TEX + '$$',
  typst: "integral_(-infinity)^infinity e^(-x^2) dif x = sqrt(pi)"
};
const copyStatus = document.getElementById("copy-status");
const feedbackTimers = new WeakMap();

function setActive(selector, active) {
  document.querySelectorAll(selector).forEach((button) => {
    button.classList.toggle("active", button === active);
    button.setAttribute("aria-pressed", String(button === active));
  });
}

async function copyText(value, button) {
  let message;
  try {
    await navigator.clipboard.writeText(value);
    message = "Copied to clipboard";
  } catch {
    message = "Clipboard unavailable";
  }
  copyStatus.textContent = message;
  button.dataset.feedback = message === "Copied to clipboard" ? "Copied" : "Unavailable";
  clearTimeout(feedbackTimers.get(button));
  feedbackTimers.set(button, setTimeout(() => {
    delete button.dataset.feedback;
  }, 1400));
}

const heroCopy = document.getElementById("hero-copy-result");
heroCopy.addEventListener("click", () => {
  const example = String.raw`\int_{-\infty}^{\infty} e^{-\alpha x^2}\,dx = \sqrt{\frac{\pi}{\alpha}}, \quad \operatorname{Re}(\alpha) > 0`;
  void copyText(example, heroCopy);
});

const BG_PRESETS = {
  dark: { bg: "#242424", fg: "#f4f4f4" },
  board: { bg: "#515151", fg: "#f5f5f5" },
  light: { bg: "#f3f3f3", fg: "#181818" }
};

safeRenderMath(document.getElementById("snip-source-math"), GAUSSIAN_TEX);
safeRenderMath(document.getElementById("snip-out-math"), GAUSSIAN_TEX);

document.getElementById("bg-presets").addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  const preset = BG_PRESETS[chip.dataset.bg];
  if (!preset) return;
  setActive("#bg-presets .chip", chip);
  const card = document.getElementById("snip-source-card");
  card.style.background = preset.bg;
  card.style.color = preset.fg;
});

document.getElementById("fmt-pills").addEventListener("click", (e) => {
  const chip = e.target.closest("[data-fmt]");
  if (!chip) return;
  setActive("#fmt-pills [data-fmt]", chip);
  codeOutput.textContent = COPY_FORMATS[chip.dataset.fmt];
});

document.getElementById("copy-snip").addEventListener("click", (e) => {
  void copyText(codeOutput.textContent, e.currentTarget);
});

// Tab 2: CAS Companion + Plot
const CAS_EXAMPLES = {
  simplify: { input: "\\int_0^1 x^2\\, dx + \\frac{2}{3}", result: "1", fn: () => 1 },
  expand: { input: "(x + 1)^3", result: "x^3 + 3x^2 + 3x + 1", fn: (x) => (x + 1) ** 3 },
  factor: { input: "x^2 - 5x + 6", result: "(x - 2)(x - 3)", fn: (x) => x * x - 5 * x + 6 },
  solve: { input: "x^2 - 4 = 0", result: "x = 2,\\quad x = -2", fn: (x) => x * x - 4 },
  derivative: { input: "\\frac{d}{dx} \\sin(x^2)", result: "2x\\cos(x^2)", fn: (x) => 2 * x * Math.cos(x * x) },
  integrate: { input: "\\int x^2 \\, dx", result: "\\frac{x^3}{3}", fn: (x) => x ** 3 / 3 }
};

let activeCasKey = "simplify";

function renderCasDemo(key) {
  activeCasKey = key;
  const item = CAS_EXAMPLES[key];
  if (!item) return;
  document.getElementById("cas-input-label").textContent = "Input: " + item.input;
  safeRenderMath(document.getElementById("cas-res-math"), item.result);

  const path = document.getElementById("demo-plot-path");
  const samples = Array.from({ length: 121 }, (_, i) => item.fn(-5 + i / 12));
  const plotScale = Math.max(1, ...samples.map(Math.abs));
  const curve = samples.map((y, i) => {
    const px = 12 + (i / 120) * 336;
    const py = 66 - (y / plotScale) * 54;
    return (i === 0 ? "M" : "L") + px.toFixed(1) + "," + py.toFixed(1);
  });
  path.setAttribute("d", curve.join(" "));
}

document.getElementById("cas-pills").addEventListener("click", (e) => {
  const chip = e.target.closest(".chip");
  if (!chip) return;
  setActive("#cas-pills .chip", chip);
  renderCasDemo(chip.dataset.cas);
});

document.getElementById("cas-copy-btn").addEventListener("click", (e) => {
  void copyText(CAS_EXAMPLES[activeCasKey].result, e.currentTarget);
});

renderCasDemo(activeCasKey);

document.getElementById("demo-plot-svg").addEventListener("pointermove", (e) => {
  const svg = e.currentTarget;
  const transform = svg.getScreenCTM();
  if (!transform) return;
  const point = new DOMPoint(e.clientX, e.clientY).matrixTransform(transform.inverse());
  const ratio = Math.max(0, Math.min(1, (point.x - 12) / 336));
  const x = -5 + ratio * 10;
  const y = CAS_EXAMPLES[activeCasKey].fn(x);
  document.getElementById("plot-coord").textContent = x.toFixed(2) + ", " + y.toFixed(2);
});

document.getElementById("demo-plot-svg").addEventListener("pointerleave", () => {
  document.getElementById("plot-coord").textContent = "Hover curve";
});

// Tab 3: Interactive Mini Draw Pad + Symbol Copy
const resizeDrawingPad = (() => {
  const canvas = document.getElementById("demo-draw-canvas");
  const wrap = document.getElementById("demo-draw-wrap");
  const hint = document.getElementById("demo-draw-hint");
  const clearBtn = document.getElementById("draw-clear-btn");
  if (!canvas || !wrap) return;
  const ctx = canvas.getContext("2d");
  let drawing = false;

  function syncSize() {
    const width = wrap.clientWidth;
    const height = wrap.clientHeight;
    if (!width || !height || (canvas.width === width && canvas.height === height)) return;
    const previous = document.createElement("canvas");
    previous.width = canvas.width;
    previous.height = canvas.height;
    previous.getContext("2d").drawImage(canvas, 0, 0);
    canvas.width = width;
    canvas.height = height;
    ctx.drawImage(previous, 0, 0, width, height);
  }

  new ResizeObserver(syncSize).observe(wrap);

  canvas.addEventListener("pointerdown", (e) => {
    canvas.setPointerCapture(e.pointerId);
    const rect = canvas.getBoundingClientRect();
    drawing = true;
    hint.style.display = "none";
    ctx.strokeStyle = "#f4f4f4";
    ctx.lineWidth = 2.6;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(e.clientX - rect.left, e.clientY - rect.top);
  });

  canvas.addEventListener("pointermove", (e) => {
    if (!drawing) return;
    const rect = canvas.getBoundingClientRect();
    ctx.lineTo(e.clientX - rect.left, e.clientY - rect.top);
    ctx.stroke();
  });

  canvas.addEventListener("lostpointercapture", () => { drawing = false; });

  clearBtn.addEventListener("click", () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    hint.style.display = "";
  });

  return syncSize;
})();

document.getElementById("demo-symbol-grid").addEventListener("click", (e) => {
  const btn = e.target.closest(".symbol-btn");
  if (!btn) return;
  void copyText(btn.dataset.tex, btn);
});

// The walkthrough first loads as a still, with native video controls after playback starts.
(function initWalkthrough() {
  const video = document.getElementById("launch-video");
  const playButton = document.getElementById("film-play");
  const buttons = Array.from(document.querySelectorAll("#chapter-bar .chapter-btn"));
  let activeChapter = null;

  video.controls = false;
  playButton.hidden = false;

  const play = (time) => {
    video.controls = true;
    playButton.hidden = true;
    if (time !== undefined) video.currentTime = time;
    video.play().catch(() => {
      // Native controls remain available for manual playback.
    });
  };

  playButton.addEventListener("click", () => {
    play();
    video.focus({ preventScroll: true });
  });

  document.getElementById("hero-watch").addEventListener("click", () => {
    document.getElementById("how-to-use").open = true;
    play();
  });

  buttons.forEach((button) => {
    button.addEventListener("click", () => {
      activeChapter = button;
      setActive("#chapter-bar .chapter-btn", button);
      play(Number(button.dataset.time));
    });
  });

  document.getElementById("how-to-use").addEventListener("toggle", (event) => {
    if (!event.currentTarget.open) video.pause();
  });

  video.addEventListener("timeupdate", () => {
    const current = video.currentTime;
    const chapter = buttons.reduce((chapter, button) => current >= Number(button.dataset.time) ? button : chapter, null);
    if (chapter === activeChapter) return;
    activeChapter = chapter;
    setActive("#chapter-bar .chapter-btn", chapter);
  });
})();

// Open the visitor's platform when they click Download.
document.querySelector('.hero-actions a[href="#download"]').addEventListener("click", () => {
  const platforms = [navigator.userAgentData?.platform, navigator.platform];
  for (const section of document.querySelectorAll(".dl-panel")) {
    const platform = section.dataset.platform === "macOS" ? "mac" : section.dataset.platform.toLowerCase();
    if (platforms.some((value) => value?.toLowerCase().includes(platform))) section.open = true;
  }
});

// Copy macOS xattr command
document.getElementById("copy-xattr").addEventListener("click", (e) => {
  const command = document.getElementById("mac-install-command").textContent;
  void copyText(command, e.currentTarget);
});

// Keep the static download links usable when GitHub's API is unavailable.
async function showLatestDownloads() {
  const version = document.querySelector(".release-version");
  const links = Array.from(document.querySelectorAll(".dl-link"));
  const fallbackTag = version.textContent.trim();
  const repository = "escaperr94/snipmath";

  try {
    const response = await fetch(`https://api.github.com/repos/${repository}/releases/latest`, {
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok) return;
    const release = await response.json();
    const tag = release.tag_name;
    if (typeof tag !== "string" || !/^v\d+\.\d+\.\d+$/.test(tag) || !Array.isArray(release.assets)) return;
    if (tag === fallbackTag) return;

    const assets = new Map(release.assets.map((asset) => [asset.name, asset]));
    const downloads = links.map((link) => {
      const filename = new URL(link.href).pathname.split("/").pop().replace(fallbackTag.slice(1), tag.slice(1));
      return assets.get(filename);
    });
    // Only promote a release when it has an installer for every download listed.
    if (downloads.some((asset) => !asset || !Number.isFinite(asset.size) || asset.size <= 0)) return;

    links.forEach((link, index) => {
      const { name, size } = downloads[index];
      link.href = `https://github.com/${repository}/releases/download/${tag}/${encodeURIComponent(name)}`;
      link.querySelector(".dl-size").textContent = `${(size / (1024 * 1024)).toFixed(1)} MB`;
    });
    version.textContent = tag;
  } catch {
    // The bundled links point to a published release.
  }
}

void showLatestDownloads();
