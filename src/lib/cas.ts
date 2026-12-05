import {
  ComputeEngine,
  compile,
  isFunction,
  isSymbol,
  type Expression,
} from "@cortex-js/compute-engine";

export interface CasEvaluation {
  cleanedLatex: string;
  simplifiedLatex: string | null;
  evaluatedLatex: string | null;
  numericLatex: string | null;
  solutionsLatex: string[] | null;
  plotVariable: string | null;
  plotFn: ((x: number) => number) | null;
  error: string | null;
}

export interface PlotPoint {
  x: number;
  y: number;
}

export interface SampledPlot {
  segments: PlotPoint[][];
  yMin: number;
  yMax: number;
}

let engineSingleton: ComputeEngine | null = null;

function getComputeEngine(): ComputeEngine {
  if (!engineSingleton) {
    engineSingleton = new ComputeEngine();
  }
  return engineSingleton;
}

function cleanLatexForCas(raw: string): string {
  let s = raw.trim();
  if (s.startsWith("$$") && s.endsWith("$$") && s.length >= 4) {
    s = s.slice(2, -2).trim();
  } else if (s.startsWith("$") && s.endsWith("$") && s.length >= 2) {
    s = s.slice(1, -1).trim();
  } else if (s.startsWith("\\[") && s.endsWith("\\]") && s.length >= 4) {
    s = s.slice(2, -2).trim();
  } else if (s.startsWith("\\(") && s.endsWith("\\)") && s.length >= 4) {
    s = s.slice(2, -2).trim();
  }
  s = s
    .replace(/^\\begin\{(?:align\*?|equation\*?|gather\*?)\}/, "")
    .replace(/\\end\{(?:align\*?|equation\*?|gather\*?)\}$/, "")
    .trim();
  return s;
}

function formatCleanScalar(val: number): string | null {
  if (!Number.isFinite(val)) return null;
  if (Math.abs(val) < 1e-12) return "0";
  const rounded = Number(val.toPrecision(10));
  return Number.isFinite(rounded) ? String(rounded) : null;
}

function extractNumericValue(expr: Expression): number | null {
  try {
    const nExpr = expr.N();
    const rawVal = nExpr.value;
    if (typeof rawVal === "number" && Number.isFinite(rawVal)) {
      return rawVal;
    }
    const [nv] = nExpr.toNumericValue();
    if (nv && Math.abs(nv.im) < 1e-12 && Number.isFinite(nv.re)) {
      return nv.re;
    }
  } catch {
    // Not a real numeric scalar
  }
  return null;
}

function buildPlotFn(
  targetExpr: Expression,
  variable: string
): ((x: number) => number) | null {
  try {
    const compiled = compile(targetExpr);
    if (compiled && typeof compiled.run === "function") {
      const testVal = compiled.run({ [variable]: 1 });
      if (typeof testVal === "number") {
        return (x: number) => {
          try {
            const v = compiled.run({ [variable]: x });
            return typeof v === "number" && Number.isFinite(v) ? v : NaN;
          } catch {
            return NaN;
          }
        };
      }
    }
  } catch {
    // Fall back to symbolic substitution
  }

  try {
    const probeVal = extractNumericValue(targetExpr.subs({ [variable]: 1 }));
    if (probeVal !== null) {
      return (x: number) => {
        try {
          const val = extractNumericValue(targetExpr.subs({ [variable]: x }));
          return val !== null && Number.isFinite(val) ? val : NaN;
        } catch {
          return NaN;
        }
      };
    }
  } catch {
    return null;
  }

  return null;
}

export function evaluateLatex(rawLatex: string): CasEvaluation {
  const cleanedLatex = cleanLatexForCas(rawLatex);
  if (!cleanedLatex) {
    return {
      cleanedLatex: "",
      simplifiedLatex: null,
      evaluatedLatex: null,
      numericLatex: null,
      solutionsLatex: null,
      plotVariable: null,
      plotFn: null,
      error: "Nothing to evaluate yet.",
    };
  }

  try {
    const ce = getComputeEngine();
    const expr = ce.parse(cleanedLatex);
    if (!expr || !expr.isValid) {
      return {
        cleanedLatex,
        simplifiedLatex: null,
        evaluatedLatex: null,
        numericLatex: null,
        solutionsLatex: null,
        plotVariable: null,
        plotFn: null,
        error: "Could not parse expression with local CAS.",
      };
    }

    let solutionsLatex: string[] | null = null;
    let plotVariable: string | null = null;
    let plotFn: ((x: number) => number) | null = null;

    if (
      isFunction(expr) &&
      expr.operator === "Equal" &&
      expr.op1 &&
      expr.op2
    ) {
      const lhs = expr.op1;
      const rhs = expr.op2;
      const lhsVars = lhs.freeVariables;
      const rhsVars = rhs.freeVariables;

      if (
        isSymbol(lhs) &&
        (lhs.symbol === "y" || lhs.symbol === "f") &&
        rhsVars.length === 1 &&
        !rhsVars.includes("y")
      ) {
        const v = rhsVars[0];
        plotVariable = v;
        plotFn = buildPlotFn(rhs, v);
      } else if (
        isSymbol(rhs) &&
        (rhs.symbol === "y" || rhs.symbol === "f") &&
        lhsVars.length === 1 &&
        !lhsVars.includes("y")
      ) {
        const v = lhsVars[0];
        plotVariable = v;
        plotFn = buildPlotFn(lhs, v);
      } else if (expr.freeVariables.length === 1) {
        const unknown = expr.freeVariables[0];
        try {
          const solved = expr.solve(unknown);
          if (Array.isArray(solved) && solved.length > 0) {
            const list = solved
              .map((s) =>
                s && typeof s === "object" && "latex" in s
                  ? `${unknown} = ${String(s.latex)}`
                  : null
              )
              .filter((item): item is string => item !== null);
            if (list.length > 0) solutionsLatex = list;
          }
        } catch {
          // Ignore unsolvable symbolic equations
        }
        const diffExpr = ce.box(["Subtract", lhs, rhs]);
        plotVariable = unknown;
        plotFn = buildPlotFn(diffExpr, unknown);
      }

      return {
        cleanedLatex,
        simplifiedLatex: null,
        evaluatedLatex: solutionsLatex ? solutionsLatex.join(", \\quad ") : null,
        numericLatex: null,
        solutionsLatex,
        plotVariable,
        plotFn,
        error:
          solutionsLatex || plotFn
            ? null
            : "Equation parsed, but no single-variable solution or 2D plot was found.",
      };
    }

    const simplified = expr.simplify();
    const evaluated = expr.evaluate();
    const simplifiedLatex =
      simplified.latex && simplified.latex !== expr.latex
        ? simplified.latex
        : null;
    const evaluatedLatex = evaluated.latex || expr.latex;

    const scalar =
      evaluated.freeVariables.length === 0
        ? extractNumericValue(evaluated)
        : null;
    const scalarStr = scalar !== null ? formatCleanScalar(scalar) : null;
    const numericLatex =
      scalarStr && scalarStr !== evaluatedLatex && scalarStr !== simplifiedLatex
        ? scalarStr
        : null;

    if (evaluated.freeVariables.length === 1) {
      const v = evaluated.freeVariables[0];
      plotVariable = v;
      plotFn = buildPlotFn(evaluated, v);
    }

    return {
      cleanedLatex,
      simplifiedLatex,
      evaluatedLatex,
      numericLatex,
      solutionsLatex: null,
      plotVariable,
      plotFn,
      error: null,
    };
  } catch (err) {
    return {
      cleanedLatex,
      simplifiedLatex: null,
      evaluatedLatex: null,
      numericLatex: null,
      solutionsLatex: null,
      plotVariable: null,
      plotFn: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function samplePlotSegments(
  fn: (x: number) => number,
  xMin: number,
  xMax: number,
  steps = 240
): SampledPlot {
  const raw: (PlotPoint | null)[] = [];
  const finiteYs: number[] = [];

  for (let i = 0; i <= steps; i++) {
    const x = xMin + ((xMax - xMin) * i) / steps;
    const y = fn(x);
    if (Number.isFinite(y) && Math.abs(y) < 1e6) {
      raw.push({ x, y });
      finiteYs.push(y);
    } else {
      raw.push(null);
    }
  }

  if (finiteYs.length === 0) {
    return { segments: [], yMin: -5, yMax: 5 };
  }

  const sorted = [...finiteYs].sort((a, b) => a - b);
  const lowIdx = Math.floor(sorted.length * 0.04);
  const highIdx = Math.min(sorted.length - 1, Math.ceil(sorted.length * 0.96));
  let yMin = sorted[lowIdx];
  let yMax = sorted[highIdx];

  if (Math.abs(yMax - yMin) < 1e-6) {
    yMin -= 1;
    yMax += 1;
  } else {
    const pad = (yMax - yMin) * 0.14;
    yMin -= pad;
    yMax += pad;
  }

  const jumpLimit = Math.max(12, (yMax - yMin) * 2.5);
  const segments: PlotPoint[][] = [];
  let current: PlotPoint[] = [];

  for (const pt of raw) {
    if (!pt || pt.y < yMin - jumpLimit || pt.y > yMax + jumpLimit) {
      if (current.length > 1) segments.push(current);
      current = [];
      continue;
    }
    const prev = current[current.length - 1];
    if (prev && Math.abs(pt.y - prev.y) > jumpLimit) {
      if (current.length > 1) segments.push(current);
      current = [pt];
      continue;
    }
    current.push(pt);
  }
  if (current.length > 1) segments.push(current);

  return { segments, yMin, yMax };
}
