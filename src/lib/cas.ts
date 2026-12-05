import {
  ComputeEngine,
  compile,
  expandAll,
  factor,
  isFunction,
  isSymbol,
  type Expression,
} from "@cortex-js/compute-engine";

export type CasAction =
  | "simplify"
  | "expand"
  | "factor"
  | "evaluate"
  | "solve"
  | "derivative"
  | "integrate";

export interface CasActionResult {
  cleanedLatex: string;
  resultLatex: string | null;
  numericLatex: string | null;
  plotVariable: string | null;
  plotFn: ((x: number) => number) | null;
  error: string | null;
}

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
  if (expr.freeVariables.length > 0) return null;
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
    if (!compiled || typeof compiled.run !== "function") {
      return null;
    }
    const probes = [-2, -0.5, 0.5, 1, 2];
    const hasValidSample = probes.some((x) => {
      try {
        const v = compiled.run({ [variable]: x });
        return typeof v === "number" && Number.isFinite(v);
      } catch {
        return false;
      }
    });
    if (!hasValidSample) return null;

    return (x: number) => {
      try {
        const v = compiled.run({ [variable]: x });
        return typeof v === "number" && Number.isFinite(v) ? v : NaN;
      } catch {
        return NaN;
      }
    };
  } catch {
    return null;
  }
}

function resolvePlotTarget(
  ce: ComputeEngine,
  expr: Expression
): { plotVariable: string | null; plotFn: ((x: number) => number) | null } {
  if (isFunction(expr) && expr.operator === "Equal" && expr.op1 && expr.op2) {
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
      return { plotVariable: v, plotFn: buildPlotFn(rhs, v) };
    }
    if (
      isSymbol(rhs) &&
      (rhs.symbol === "y" || rhs.symbol === "f") &&
      lhsVars.length === 1 &&
      !lhsVars.includes("y")
    ) {
      const v = lhsVars[0];
      return { plotVariable: v, plotFn: buildPlotFn(lhs, v) };
    }
    if (expr.freeVariables.length === 1) {
      const v = expr.freeVariables[0];
      const diffExpr = ce.box(["Subtract", lhs, rhs]);
      return { plotVariable: v, plotFn: buildPlotFn(diffExpr, v) };
    }
    return { plotVariable: null, plotFn: null };
  }

  if (expr.freeVariables.length === 1) {
    const v = expr.freeVariables[0];
    return { plotVariable: v, plotFn: buildPlotFn(expr, v) };
  }

  return { plotVariable: null, plotFn: null };
}

export function runCasAction(
  rawLatex: string,
  action: CasAction
): CasActionResult {
  const cleanedLatex = cleanLatexForCas(rawLatex);
  if (!cleanedLatex) {
    return {
      cleanedLatex: "",
      resultLatex: null,
      numericLatex: null,
      plotVariable: null,
      plotFn: null,
      error: "Nothing to compute yet.",
    };
  }

  try {
    const ce = getComputeEngine();
    const expr = ce.parse(cleanedLatex);
    if (!expr || !expr.isValid) {
      return {
        cleanedLatex,
        resultLatex: null,
        numericLatex: null,
        plotVariable: null,
        plotFn: null,
        error: "Could not parse expression with local CAS.",
      };
    }

    const isEq =
      isFunction(expr) && expr.operator === "Equal" && Boolean(expr.op1 && expr.op2);
    const target =
      isEq &&
      isFunction(expr) &&
      expr.op1 &&
      expr.op2 &&
      isSymbol(expr.op1) &&
      (expr.op1.symbol === "y" || expr.op1.symbol === "f")
        ? expr.op2
        : expr;

    let resultExpr: Expression | null = null;
    let solutionsStr: string | null = null;

    switch (action) {
      case "simplify": {
        resultExpr = expr.simplify();
        break;
      }
      case "expand": {
        resultExpr = expandAll(target);
        break;
      }
      case "factor": {
        resultExpr = factor(target);
        break;
      }
      case "evaluate": {
        resultExpr = expr.evaluate();
        break;
      }
      case "solve": {
        const eq = isEq ? expr : ce.box(["Equal", expr, 0]);
        const vars = eq.freeVariables;
        const unknown = vars.length === 1 ? vars[0] : vars[0] ?? "x";
        const solved = eq.solve(unknown);
        if (Array.isArray(solved) && solved.length > 0) {
          const items = solved
            .map((s) =>
              s && typeof s === "object" && "latex" in s
                ? `${unknown} = ${String(s.latex)}`
                : null
            )
            .filter((item): item is string => item !== null);
          if (items.length > 0) {
            solutionsStr = items.join(", \\quad ");
          }
        }
        if (!solutionsStr) {
          return {
            cleanedLatex,
            resultLatex: null,
            numericLatex: null,
            ...resolvePlotTarget(ce, expr),
            error: `No closed-form solution found for ${unknown}.`,
          };
        }
        break;
      }
      case "derivative": {
        const vars = target.freeVariables;
        const v = vars.length >= 1 ? vars[0] : "x";
        resultExpr = ce.box(["D", target, v]).evaluate().simplify();
        break;
      }
      case "integrate": {
        const vars = target.freeVariables;
        const v = vars.length >= 1 ? vars[0] : "x";
        resultExpr = ce.box(["Integrate", target, v]).evaluate().simplify();
        break;
      }
    }

    const resultLatex =
      solutionsStr ?? (resultExpr ? resultExpr.latex || expr.latex : null);
    const scalar = resultExpr ? extractNumericValue(resultExpr) : null;
    const scalarStr = scalar !== null ? formatCleanScalar(scalar) : null;
    const numericLatex =
      scalarStr && scalarStr !== resultLatex ? scalarStr : null;

    const plotInfo = resolvePlotTarget(
      ce,
      (action === "derivative" || action === "integrate") && resultExpr
        ? resultExpr
        : expr
    );

    return {
      cleanedLatex,
      resultLatex,
      numericLatex,
      plotVariable: plotInfo.plotVariable,
      plotFn: plotInfo.plotFn,
      error: null,
    };
  } catch (err) {
    return {
      cleanedLatex,
      resultLatex: null,
      numericLatex: null,
      plotVariable: null,
      plotFn: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export function evaluateLatex(rawLatex: string): CasEvaluation {
  const res = runCasAction(rawLatex, "evaluate");
  return {
    cleanedLatex: res.cleanedLatex,
    simplifiedLatex: res.resultLatex,
    evaluatedLatex: res.resultLatex,
    numericLatex: res.numericLatex,
    solutionsLatex: null,
    plotVariable: res.plotVariable,
    plotFn: res.plotFn,
    error: res.error,
  };
}

export function samplePlotSegments(
  fn: (x: number) => number,
  xMin: number,
  xMax: number,
  steps = 200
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
