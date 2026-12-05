export interface SymbolSpec {
  latex: string;
  glyph: string;
  label: string;
  keywords: string[];
}

export interface SketchStroke {
  points: { x: number; y: number }[];
}

export const MATH_SYMBOLS: SymbolSpec[] = [
  // Greek lowercase
  { latex: "\\alpha", glyph: "α", label: "alpha", keywords: ["greek", "a"] },
  { latex: "\\beta", glyph: "β", label: "beta", keywords: ["greek", "b"] },
  { latex: "\\gamma", glyph: "γ", label: "gamma", keywords: ["greek", "y"] },
  { latex: "\\delta", glyph: "δ", label: "delta", keywords: ["greek", "d"] },
  { latex: "\\epsilon", glyph: "ϵ", label: "epsilon", keywords: ["greek", "e"] },
  { latex: "\\varepsilon", glyph: "ε", label: "varepsilon", keywords: ["greek", "e"] },
  { latex: "\\zeta", glyph: "ζ", label: "zeta", keywords: ["greek", "z"] },
  { latex: "\\eta", glyph: "η", label: "eta", keywords: ["greek", "n"] },
  { latex: "\\theta", glyph: "θ", label: "theta", keywords: ["greek", "angle"] },
  { latex: "\\vartheta", glyph: "ϑ", label: "vartheta", keywords: ["greek", "theta"] },
  { latex: "\\iota", glyph: "ι", label: "iota", keywords: ["greek", "i"] },
  { latex: "\\kappa", glyph: "κ", label: "kappa", keywords: ["greek", "k"] },
  { latex: "\\lambda", glyph: "λ", label: "lambda", keywords: ["greek", "eigenvalue"] },
  { latex: "\\mu", glyph: "μ", label: "mu", keywords: ["greek", "micro", "mean"] },
  { latex: "\\nu", glyph: "ν", label: "nu", keywords: ["greek", "freq"] },
  { latex: "\\xi", glyph: "ξ", label: "xi", keywords: ["greek"] },
  { latex: "\\pi", glyph: "π", label: "pi", keywords: ["greek", "circle"] },
  { latex: "\\rho", glyph: "ρ", label: "rho", keywords: ["greek", "density"] },
  { latex: "\\sigma", glyph: "σ", label: "sigma", keywords: ["greek", "std"] },
  { latex: "\\tau", glyph: "τ", label: "tau", keywords: ["greek", "time"] },
  { latex: "\\phi", glyph: "ϕ", label: "phi", keywords: ["greek", "angle"] },
  { latex: "\\varphi", glyph: "φ", label: "varphi", keywords: ["greek", "phi", "golden"] },
  { latex: "\\chi", glyph: "χ", label: "chi", keywords: ["greek", "x"] },
  { latex: "\\psi", glyph: "ψ", label: "psi", keywords: ["greek", "wavefunction"] },
  { latex: "\\omega", glyph: "ω", label: "omega", keywords: ["greek", "w", "angular"] },

  // Greek uppercase
  { latex: "\\Gamma", glyph: "Γ", label: "Gamma", keywords: ["greek", "capital"] },
  { latex: "\\Delta", glyph: "Δ", label: "Delta", keywords: ["greek", "change", "triangle"] },
  { latex: "\\Theta", glyph: "Θ", label: "Theta", keywords: ["greek", "bigO"] },
  { latex: "\\Lambda", glyph: "Λ", label: "Lambda", keywords: ["greek", "matrix"] },
  { latex: "\\Xi", glyph: "Ξ", label: "Xi", keywords: ["greek"] },
  { latex: "\\Pi", glyph: "Π", label: "Pi", keywords: ["greek", "product"] },
  { latex: "\\Sigma", glyph: "Σ", label: "Sigma", keywords: ["greek", "sum"] },
  { latex: "\\Phi", glyph: "Φ", label: "Phi", keywords: ["greek", "flux"] },
  { latex: "\\Psi", glyph: "Ψ", label: "Psi", keywords: ["greek"] },
  { latex: "\\Omega", glyph: "Ω", label: "Omega", keywords: ["greek", "ohm"] },

  // Calculus & big operators
  { latex: "\\int", glyph: "∫", label: "int", keywords: ["integral", "calculus", "antiderivative"] },
  { latex: "\\iint", glyph: "∬", label: "iint", keywords: ["double integral", "surface"] },
  { latex: "\\oint", glyph: "∮", label: "oint", keywords: ["contour integral", "loop"] },
  { latex: "\\partial", glyph: "∂", label: "partial", keywords: ["derivative", "curly d"] },
  { latex: "\\nabla", glyph: "∇", label: "nabla", keywords: ["grad", "gradient", "del", "div", "curl"] },
  { latex: "\\infty", glyph: "∞", label: "infty", keywords: ["infinity", "forever"] },
  { latex: "\\sum", glyph: "∑", label: "sum", keywords: ["summation", "sigma"] },
  { latex: "\\prod", glyph: "∏", label: "prod", keywords: ["product", "pi"] },
  { latex: "\\sqrt{}", glyph: "√", label: "sqrt", keywords: ["root", "radical"] },

  // Relations & comparisons
  { latex: "\\leq", glyph: "≤", label: "leq", keywords: ["less equal", "le"] },
  { latex: "\\geq", glyph: "≥", label: "geq", keywords: ["greater equal", "ge"] },
  { latex: "\\neq", glyph: "≠", label: "neq", keywords: ["not equal"] },
  { latex: "\\approx", glyph: "≈", label: "approx", keywords: ["approximately", "wavy"] },
  { latex: "\\equiv", glyph: "≡", label: "equiv", keywords: ["equivalent", "congruent", "mod"] },
  { latex: "\\sim", glyph: "∼", label: "sim", keywords: ["similar", "tilde", "distributed"] },
  { latex: "\\simeq", glyph: "≃", label: "simeq", keywords: ["similar equal"] },
  { latex: "\\cong", glyph: "≅", label: "cong", keywords: ["congruent", "isomorphic"] },
  { latex: "\\propto", glyph: "∝", label: "propto", keywords: ["proportional"] },
  { latex: "\\ll", glyph: "≪", label: "ll", keywords: ["much less"] },
  { latex: "\\gg", glyph: "≫", label: "gg", keywords: ["much greater"] },
  { latex: "\\perp", glyph: "⊥", label: "perp", keywords: ["perpendicular", "orthogonal"] },
  { latex: "\\parallel", glyph: "∥", label: "parallel", keywords: ["norm"] },
  { latex: "\\mid", glyph: "∣", label: "mid", keywords: ["divides", "given"] },

  // Sets & membership
  { latex: "\\in", glyph: "∈", label: "in", keywords: ["element", "member", "set"] },
  { latex: "\\notin", glyph: "∉", label: "notin", keywords: ["not element"] },
  { latex: "\\ni", glyph: "∋", label: "ni", keywords: ["contains"] },
  { latex: "\\subset", glyph: "⊂", label: "subset", keywords: ["proper subset"] },
  { latex: "\\subseteq", glyph: "⊆", label: "subseteq", keywords: ["subset equal"] },
  { latex: "\\supset", glyph: "⊃", label: "supset", keywords: ["superset"] },
  { latex: "\\supseteq", glyph: "⊇", label: "supseteq", keywords: ["superset equal"] },
  { latex: "\\cup", glyph: "∪", label: "cup", keywords: ["union", "or"] },
  { latex: "\\cap", glyph: "∩", label: "cap", keywords: ["intersection", "and"] },
  { latex: "\\setminus", glyph: "∖", label: "setminus", keywords: ["difference"] },
  { latex: "\\emptyset", glyph: "∅", label: "emptyset", keywords: ["null", "empty", "zero"] },

  // Logic
  { latex: "\\forall", glyph: "∀", label: "forall", keywords: ["for all", "universal", "upside down A"] },
  { latex: "\\exists", glyph: "∃", label: "exists", keywords: ["there exists", "backward E"] },
  { latex: "\\nexists", glyph: "∄", label: "nexists", keywords: ["does not exist"] },
  { latex: "\\neg", glyph: "¬", label: "neg", keywords: ["not", "logic"] },
  { latex: "\\land", glyph: "∧", label: "land", keywords: ["and", "wedge"] },
  { latex: "\\lor", glyph: "∨", label: "lor", keywords: ["or", "vee"] },
  { latex: "\\implies", glyph: "⟹", label: "implies", keywords: ["arrow", "logic"] },
  { latex: "\\iff", glyph: "⟺", label: "iff", keywords: ["if and only if", "equivalent"] },
  { latex: "\\therefore", glyph: "∴", label: "therefore", keywords: ["dots"] },
  { latex: "\\because", glyph: "∵", label: "because", keywords: ["dots"] },

  // Arrows
  { latex: "\\to", glyph: "→", label: "to", keywords: ["right arrow", "rightarrow", "limit"] },
  { latex: "\\leftarrow", glyph: "←", label: "leftarrow", keywords: ["left arrow"] },
  { latex: "\\leftrightarrow", glyph: "↔", label: "leftrightarrow", keywords: ["both arrow"] },
  { latex: "\\mapsto", glyph: "↦", label: "mapsto", keywords: ["function map"] },
  { latex: "\\Rightarrow", glyph: "⇒", label: "Rightarrow", keywords: ["double right arrow", "implies"] },
  { latex: "\\Leftrightarrow", glyph: "⇔", label: "Leftrightarrow", keywords: ["double arrow"] },
  { latex: "\\uparrow", glyph: "↑", label: "uparrow", keywords: ["up arrow"] },
  { latex: "\\downarrow", glyph: "↓", label: "downarrow", keywords: ["down arrow"] },

  // Operators & number sets
  { latex: "\\pm", glyph: "±", label: "pm", keywords: ["plus minus"] },
  { latex: "\\mp", glyph: "∓", label: "mp", keywords: ["minus plus"] },
  { latex: "\\times", glyph: "×", label: "times", keywords: ["multiply", "cross"] },
  { latex: "\\div", glyph: "÷", label: "div", keywords: ["divide"] },
  { latex: "\\cdot", glyph: "·", label: "cdot", keywords: ["dot", "multiply"] },
  { latex: "\\circ", glyph: "∘", label: "circ", keywords: ["compose", "circle", "ring"] },
  { latex: "\\otimes", glyph: "⊗", label: "otimes", keywords: ["tensor", "kronecker"] },
  { latex: "\\oplus", glyph: "⊕", label: "oplus", keywords: ["direct sum", "xor"] },
  { latex: "\\dagger", glyph: "†", label: "dagger", keywords: ["adjoint", "hermitian"] },
  { latex: "\\mathbb{R}", glyph: "ℝ", label: "mathbb{R}", keywords: ["real numbers"] },
  { latex: "\\mathbb{N}", glyph: "ℕ", label: "mathbb{N}", keywords: ["natural numbers"] },
  { latex: "\\mathbb{Z}", glyph: "ℤ", label: "mathbb{Z}", keywords: ["integers"] },
  { latex: "\\mathbb{Q}", glyph: "ℚ", label: "mathbb{Q}", keywords: ["rationals"] },
  { latex: "\\mathbb{C}", glyph: "ℂ", label: "mathbb{C}", keywords: ["complex"] },
  { latex: "\\hbar", glyph: "ℏ", label: "hbar", keywords: ["planck", "quantum"] },
  { latex: "\\ell", glyph: "ℓ", label: "ell", keywords: ["script l"] },
  { latex: "\\aleph", glyph: "ℵ", label: "aleph", keywords: ["cardinal"] },
  { latex: "\\angle", glyph: "∠", label: "angle", keywords: ["geometry"] },
  { latex: "\\degree", glyph: "°", label: "degree", keywords: ["circle", "temp"] },
];

const GRID = 24;
const VEC_LEN = GRID * GRID;
let cachedTemplates: Float32Array[] | null = null;

function blurAndNormalize(alphaData: Uint8ClampedArray): Float32Array {
  const blurred = new Float32Array(VEC_LEN);
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      let sum = 0;
      let count = 0;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = y + dy;
        if (ny < 0 || ny >= GRID) continue;
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          if (nx < 0 || nx >= GRID) continue;
          const idx = (ny * GRID + nx) * 4 + 3;
          const w = dx === 0 && dy === 0 ? 2 : 1;
          sum += (alphaData[idx] / 255) * w;
          count += w;
        }
      }
      blurred[y * GRID + x] = sum / Math.max(count, 1);
    }
  }

  let normSq = 0;
  for (let i = 0; i < VEC_LEN; i++) {
    normSq += blurred[i] * blurred[i];
  }
  const norm = Math.sqrt(normSq);
  if (norm > 1e-6) {
    for (let i = 0; i < VEC_LEN; i++) {
      blurred[i] /= norm;
    }
  }
  return blurred;
}

function rasterizeGlyphVector(glyph: string): Float32Array {
  const hiSize = 64;
  const hiCanvas = document.createElement("canvas");
  hiCanvas.width = hiSize;
  hiCanvas.height = hiSize;
  const hiCtx = hiCanvas.getContext("2d");
  if (!hiCtx) return new Float32Array(VEC_LEN);

  hiCtx.clearRect(0, 0, hiSize, hiSize);
  hiCtx.fillStyle = "#000000";
  hiCtx.font = '44px "Times New Roman", "STIXGeneral", Georgia, serif';
  hiCtx.textAlign = "center";
  hiCtx.textBaseline = "middle";
  hiCtx.fillText(glyph, hiSize / 2, hiSize / 2);

  const imgData = hiCtx.getImageData(0, 0, hiSize, hiSize).data;
  let minX = hiSize;
  let minY = hiSize;
  let maxX = 0;
  let maxY = 0;
  let hasInk = false;

  for (let y = 0; y < hiSize; y++) {
    for (let x = 0; x < hiSize; x++) {
      if (imgData[(y * hiSize + x) * 4 + 3] > 20) {
        hasInk = true;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  const outCanvas = document.createElement("canvas");
  outCanvas.width = GRID;
  outCanvas.height = GRID;
  const outCtx = outCanvas.getContext("2d");
  if (!outCtx || !hasInk) return new Float32Array(VEC_LEN);

  const bw = Math.max(maxX - minX + 1, 1);
  const bh = Math.max(maxY - minY + 1, 1);
  const scale = (GRID - 4) / Math.max(bw, bh);
  const dw = bw * scale;
  const dh = bh * scale;
  const dx = (GRID - dw) / 2;
  const dy = (GRID - dh) / 2;

  outCtx.drawImage(hiCanvas, minX, minY, bw, bh, dx, dy, dw, dh);
  return blurAndNormalize(outCtx.getImageData(0, 0, GRID, GRID).data);
}

function getTemplates(): Float32Array[] {
  if (!cachedTemplates) {
    cachedTemplates = MATH_SYMBOLS.map((sym) => rasterizeGlyphVector(sym.glyph));
  }
  return cachedTemplates;
}

function rasterizeSketch(strokes: SketchStroke[]): Float32Array {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;

  for (const s of strokes) {
    for (const p of s.points) {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
  }

  const canvas = document.createElement("canvas");
  canvas.width = GRID;
  canvas.height = GRID;
  const ctx = canvas.getContext("2d");
  if (!ctx || !Number.isFinite(minX)) return new Float32Array(VEC_LEN);

  const bw = Math.max(maxX - minX, 12);
  const bh = Math.max(maxY - minY, 12);
  const scale = (GRID - 4) / Math.max(bw, bh);
  const offsetX = (GRID - (maxX - minX) * scale) / 2 - minX * scale;
  const offsetY = (GRID - (maxY - minY) * scale) / 2 - minY * scale;

  ctx.clearRect(0, 0, GRID, GRID);
  ctx.strokeStyle = "#000000";
  ctx.fillStyle = "#000000";
  ctx.lineWidth = 2.0;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (const s of strokes) {
    const pts = s.points;
    if (pts.length === 0) continue;
    if (pts.length === 1) {
      ctx.beginPath();
      ctx.arc(
        pts[0].x * scale + offsetX,
        pts[0].y * scale + offsetY,
        1.1,
        0,
        Math.PI * 2
      );
      ctx.fill();
      continue;
    }
    ctx.beginPath();
    ctx.moveTo(pts[0].x * scale + offsetX, pts[0].y * scale + offsetY);
    for (let i = 1; i < pts.length; i++) {
      ctx.lineTo(pts[i].x * scale + offsetX, pts[i].y * scale + offsetY);
    }
    ctx.stroke();
  }

  return blurAndNormalize(ctx.getImageData(0, 0, GRID, GRID).data);
}

export function matchSymbolStrokes(
  strokes: SketchStroke[],
  limit = 8
): SymbolSpec[] {
  if (strokes.length === 0) {
    return MATH_SYMBOLS.slice(0, limit);
  }
  const sketchVec = rasterizeSketch(strokes);
  const templates = getTemplates();
  const scored = MATH_SYMBOLS.map((sym, idx) => {
    const tpl = templates[idx];
    let dot = 0;
    for (let i = 0; i < VEC_LEN; i++) {
      dot += sketchVec[i] * tpl[i];
    }
    return { sym, score: dot };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((item) => item.sym);
}

export function searchSymbols(query: string, limit = 16): SymbolSpec[] {
  const q = query.trim().toLowerCase().replace(/^\\/, "");
  if (!q) return MATH_SYMBOLS.slice(0, limit);
  return MATH_SYMBOLS.filter(
    (s) =>
      s.label.toLowerCase().includes(q) ||
      s.latex.toLowerCase().includes(q) ||
      s.keywords.some((kw) => kw.toLowerCase().includes(q))
  ).slice(0, limit);
}
