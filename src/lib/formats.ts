import katex from "katex";
import type { CopyFormat } from "../types";

export const COPY_FORMAT_OPTIONS: { id: CopyFormat; label: string }[] = [
  { id: "bare", label: "Bare LaTeX" },
  { id: "inline", label: "$…$" },
  { id: "block", label: "$$…$$" },
  { id: "align", label: "align*" },
  { id: "typst", label: "Typst" },
  { id: "markdown", label: "Markdown" },
];

/**
 * Converts clean LaTeX math into idiomatic Typst math syntax.
 */
export function latexToTypst(latex: string): string {
  let out = latex.trim();

  // Convert nested \frac{a}{b} -> (a)/(b) iteratively
  const fracRe = /\\(?:d|t)?frac\{([^{}]+)\}\{([^{}]+)\}/g;
  for (let i = 0; i < 6; i++) {
    const next = out.replace(fracRe, "($1)/($2)");
    if (next === out) break;
    out = next;
  }

  // Convert \sqrt[n]{x} and \sqrt{x}
  out = out.replace(/\\sqrt\[([^\]]+)\]\{([^{}]+)\}/g, "root($1, $2)");
  out = out.replace(/\\sqrt\{([^{}]+)\}/g, "sqrt($1)");

  // Blackboard bold sets
  out = out.replace(/\\mathbb\{([A-Z])\}/g, "$1$1");

  // Text & operator wrappers
  out = out.replace(/\\text\{([^{}]*)\}/g, '"$1"');
  out = out.replace(/\\mathrm\{([^{}]*)\}/g, 'upright("$1")');
  out = out.replace(/\\mathbf\{([^{}]*)\}/g, "bold($1)");
  out = out.replace(/\\left\(/g, "(").replace(/\\right\)/g, ")");
  out = out.replace(/\\left\[/g, "[").replace(/\\right\]/g, "]");
  out = out.replace(/\\left\\\{/g, "{").replace(/\\right\\\}/g, "}");
  out = out.replace(/\\left\|/g, "abs(").replace(/\\right\|/g, ")");

  const replacements: [RegExp, string][] = [
    [/\\infty/g, "infinity"],
    [/\\cdot/g, "dot.op"],
    [/\\times/g, "times"],
    [/\\div/g, "div"],
    [/\\pm/g, "plus.minus"],
    [/\\mp/g, "minus.plus"],
    [/\\leq?/g, "<="],
    [/\\geq?/g, ">="],
    [/\\neq?/g, "!="],
    [/\\approx/g, "approx"],
    [/\\equiv/g, "equiv"],
    [/\\sim/g, "tilde.op"],
    [/\\to\b|\\rightarrow/g, "->"],
    [/\\leftarrow/g, "<-"],
    [/\\Rightarrow/g, "=>"],
    [/\\Leftrightarrow/g, "<=>"],
    [/\\forall/g, "forall"],
    [/\\exists/g, "exists"],
    [/\\in\b/g, "in"],
    [/\\notin\b/g, "in.not"],
    [/\\subset\b/g, "subset"],
    [/\\subseteq\b/g, "subset.eq"],
    [/\\cup\b/g, "union"],
    [/\\cap\b/g, "sect"],
    [/\\partial/g, "diff"],
    [/\\nabla/g, "nabla"],
    [/\\sum\b/g, "sum"],
    [/\\prod\b/g, "product"],
    [/\\int\b/g, "integral"],
    [/\\iint\b/g, "integral.double"],
    [/\\iiint\b/g, "integral.triple"],
    [/\\oint\b/g, "integral.cont"],
    [/\\lim\b/g, "lim"],
    [/\\sin\b/g, "sin"],
    [/\\cos\b/g, "cos"],
    [/\\tan\b/g, "tan"],
    [/\\ln\b/g, "ln"],
    [/\\log\b/g, "log"],
    [/\\exp\b/g, "exp"],
    [/\\det\b/g, "det"],
    [/\\arg\b/g, "arg"],
    [/\\alpha/g, "alpha"],
    [/\\beta/g, "beta"],
    [/\\gamma/g, "gamma"],
    [/\\delta/g, "delta"],
    [/\\epsilon|\\varepsilon/g, "epsilon"],
    [/\\theta|\\vartheta/g, "theta"],
    [/\\lambda/g, "lambda"],
    [/\\mu/g, "mu"],
    [/\\pi/g, "pi"],
    [/\\rho/g, "rho"],
    [/\\sigma/g, "sigma"],
    [/\\tau/g, "tau"],
    [/\\phi|\\varphi/g, "phi"],
    [/\\omega/g, "omega"],
    [/\\Gamma/g, "Gamma"],
    [/\\Delta/g, "Delta"],
    [/\\Theta/g, "Theta"],
    [/\\Lambda/g, "Lambda"],
    [/\\Sigma/g, "Sigma"],
    [/\\Phi/g, "Phi"],
    [/\\Omega/g, "Omega"],
    [/\\quad/g, "quad"],
    [/\\qquad/g, "wide"],
    [/\\,|\\:|\\;/g, " "],
  ];

  for (const [re, sub] of replacements) {
    out = out.replace(re, sub);
  }

  // Subscript/superscript braces _{...} -> _(...), ^{...} -> ^(...)
  out = out.replace(/\_\{([^{}]+)\}/g, "_($1)").replace(/\^\{([^{}]+)\}/g, "^($1)");
  return out.replace(/\s{2,}/g, " ").trim();
}

export function formatOutput(bareText: string, format: CopyFormat): string {
  const clean = bareText.trim();
  switch (format) {
    case "bare":
      return clean;
    case "inline":
      return `$${clean}$`;
    case "block":
      return `$$\n${clean}\n$$`;
    case "align":
      return `\\begin{align*}\n${clean}\n\\end{align*}`;
    case "typst":
      return latexToTypst(clean);
    case "markdown":
      return clean;
  }
}

export function renderKatexPreview(
  text: string,
  mode: string
): { html: string; error: string | null } {
  const trimmed = text.trim();
  if (!trimmed) {
    return { html: "", error: null };
  }

  // If mode is formula or looks like pure LaTeX, render directly as display math
  const looksLikeMath =
    mode === "formula" ||
    (!trimmed.includes("\n\n") &&
      !trimmed.startsWith("#") &&
      !trimmed.startsWith("|") &&
      (trimmed.includes("\\") || trimmed.includes("^") || trimmed.includes("_")));

  if (looksLikeMath) {
    try {
      const html = katex.renderToString(trimmed, {
        displayMode: true,
        throwOnError: true,
        strict: false,
      });
      return { html, error: null };
    } catch (err) {
      // Fall back to permissive KaTeX render + surface the syntax note
      const fallbackHtml = katex.renderToString(trimmed, {
        displayMode: true,
        throwOnError: false,
        strict: false,
      });
      return {
        html: fallbackHtml,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  // Mixed Markdown / plain text: escape HTML and preserve line breaks cleanly
  const escaped = trimmed
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\n/g, "<br/>");
  return { html: `<div class="markdown-preview">${escaped}</div>`, error: null };
}
