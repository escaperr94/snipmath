import { SYMBOL_STROKES } from "./symbolStrokes";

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
  { latex: "=", glyph: "=", label: "equals", keywords: ["equal"] },
  { latex: "+", glyph: "+", label: "plus", keywords: ["addition"] },
  { latex: "-", glyph: "−", label: "minus", keywords: ["subtraction"] },
  { latex: "<", glyph: "<", label: "less than", keywords: ["comparison"] },
  { latex: ">", glyph: ">", label: "greater than", keywords: ["comparison"] },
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

const GRID = 32;
const SIZE = GRID * GRID;
const MARGIN = 6;
const FONTS = [
  '"Times New Roman", Georgia, serif',
  'Arial, "DejaVu Sans", sans-serif',
];
const MAX_DISTANCE = 6;
const DIAGONAL = Math.SQRT2;

interface Shape {
  ink: number[];
  distance: Float32Array;
}

let cachedTemplates: Shape[][] | undefined;

function canvasContext(size: number) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  return canvas.getContext("2d", { willReadFrequently: true });
}

function readShape(ctx: CanvasRenderingContext2D): Shape | undefined {
  const pixels = ctx.getImageData(0, 0, GRID, GRID).data;
  const ink: number[] = [];
  const distance = new Float32Array(SIZE).fill(MAX_DISTANCE);
  for (let i = 0; i < SIZE; i++) {
    if (pixels[i * 4 + 3] >= 80) {
      ink.push(i);
      distance[i] = 0;
    }
  }
  if (ink.length === 0) return undefined;

  // Two passes propagate the distance to the nearest ink pixel.
  for (const direction of [1, -1]) {
    const start = direction === 1 ? 0 : SIZE - 1;
    for (let i = start; i >= 0 && i < SIZE; i += direction) {
      const x = i % GRID;
      const row = i - direction * GRID;
      const hasPreviousColumn = direction === 1 ? x > 0 : x < GRID - 1;
      const hasNextColumn = direction === 1 ? x < GRID - 1 : x > 0;
      let best = distance[i];
      if (hasPreviousColumn) best = Math.min(best, distance[i - direction] + 1);
      if (row >= 0 && row < SIZE) {
        best = Math.min(best, distance[row] + 1);
        if (hasPreviousColumn) best = Math.min(best, distance[row - direction] + DIAGONAL);
        if (hasNextColumn) best = Math.min(best, distance[row + direction] + DIAGONAL);
      }
      distance[i] = best;
    }
  }
  return { ink, distance };
}

function rasterizeGlyph(
  glyph: string,
  font: string,
  source: CanvasRenderingContext2D,
  output: CanvasRenderingContext2D
): Shape | undefined {
  const size = source.canvas.width;
  source.clearRect(0, 0, size, size);
  source.font = `48px ${font}`;
  source.textAlign = "center";
  source.textBaseline = "middle";
  source.fillText(glyph, size / 2, size / 2);

  const pixels = source.getImageData(0, 0, size, size).data;
  let minX = size, minY = size, maxX = -1, maxY = -1;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (pixels[(y * size + x) * 4 + 3] < 48) continue;
      minX = Math.min(x, minX);
      minY = Math.min(y, minY);
      maxX = Math.max(x, maxX);
      maxY = Math.max(y, maxY);
    }
  }
  if (maxX < 0) return undefined;
  const width = maxX - minX + 1;
  const height = maxY - minY + 1;
  const scale = (GRID - MARGIN) / Math.max(width, height, 8);
  output.clearRect(0, 0, GRID, GRID);
  output.drawImage(source.canvas, minX, minY, width, height,
    (GRID - width * scale) / 2, (GRID - height * scale) / 2,
    width * scale, height * scale);
  return readShape(output);
}

function rasterizeSketch(
  strokes: SketchStroke[],
  ctx: CanvasRenderingContext2D,
  stretch = 1
): Shape | undefined {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;

  for (const { points } of strokes) {
    for (const { x, y } of points) {
      minX = Math.min(x, minX);
      minY = Math.min(y, minY);
      maxX = Math.max(x, maxX);
      maxY = Math.max(y, maxY);
    }
  }
  if (!Number.isFinite(minX)) return undefined;

  const width = (maxX - minX) * stretch;
  const height = maxY - minY;
  const scale = (GRID - MARGIN) / Math.max(width, height, Number.EPSILON);
  const x = (value: number) => (GRID - width * scale) / 2 + (value - minX) * stretch * scale;
  const y = (value: number) => (GRID - height * scale) / 2 + (value - minY) * scale;

  ctx.clearRect(0, 0, GRID, GRID);
  ctx.lineWidth = 1.8;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  for (const { points } of strokes) {
    const first = points[0];
    if (!first) continue;
    ctx.beginPath();
    if (points.length === 1 || points.every((p) => p.x === first.x && p.y === first.y)) {
      ctx.arc(x(first.x), y(first.y), 1.05, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.moveTo(x(first.x), y(first.y));
      for (const p of points.slice(1)) ctx.lineTo(x(p.x), y(p.y));
      ctx.stroke();
    }
  }
  return readShape(ctx);
}

function getTemplates(output: CanvasRenderingContext2D): Shape[][] {
  if (cachedTemplates) return cachedTemplates;
  const source = canvasContext(80);
  cachedTemplates = MATH_SYMBOLS.map(({ glyph }) => {
    const templates: Shape[] = [];
    if (source) {
      for (const font of FONTS) {
        const template = rasterizeGlyph(glyph, font, source, output);
        if (template) templates.push(template);
      }
    }
    for (const drawing of SYMBOL_STROKES[glyph] ?? []) {
      const strokes = drawing.map((path) => {
        const points = [];
        for (let i = 0; i < path.length; i += 2) {
          points.push({ x: path[i], y: path[i + 1] });
        }
        return { points };
      });
      const shape = rasterizeSketch(strokes, output);
      if (shape) templates.push(shape);
    }
    return templates;
  });
  return cachedTemplates;
}

function missingInk(from: Shape, to: Shape): number {
  let cost = 0;
  for (const pixel of from.ink) cost += to.distance[pixel] ** 2;
  return cost / from.ink.length;
}

export function matchSymbolStrokes(
  strokes: SketchStroke[],
  limit = 8
): SymbolSpec[] {
  if (!strokes.some(({ points }) => points.length > 0)) return MATH_SYMBOLS.slice(0, limit);
  const ctx = canvasContext(GRID);
  if (!ctx) return MATH_SYMBOLS.slice(0, limit);

  const sketches = [1, 0.8, 1.25].map((stretch) => ({
    shape: rasterizeSketch(strokes, ctx, stretch),
    penalty: stretch === 1 ? 0 : 0.35,
  }));
  const templates = getTemplates(ctx);
  const scored = MATH_SYMBOLS.map((sym, index) => {
    let score = Infinity;
    for (const template of templates[index]) {
      for (const { shape, penalty } of sketches) {
        if (!shape) continue;
        // Both directions matter: a missing slash or accent should affect the rank.
        const cost = (missingInk(shape, template) + missingInk(template, shape)) / 2;
        score = Math.min(score, cost + penalty);
      }
    }
    return { sym, score };
  });

  scored.sort((a, b) => a.score - b.score);
  return scored.slice(0, limit).map(({ sym }) => sym);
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
