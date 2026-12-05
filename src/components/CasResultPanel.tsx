import { useEffect, useMemo, useState } from "react";
import katex from "katex";
import {
  Check,
  Copy,
  LineChart,
  Plus,
  Replace,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  runCasAction,
  samplePlotSegments,
  type CasAction,
  type CasActionResult,
} from "../lib/cas";

interface CasResultPanelProps {
  latex: string;
  onCopy: (tex: string) => void;
  onReplace: (tex: string) => void;
  onAppendResult: (resultTex: string) => void;
  onClose: () => void;
}

const ACTIONS: { id: CasAction; label: string }[] = [
  { id: "simplify", label: "Simplify" },
  { id: "expand", label: "Expand" },
  { id: "factor", label: "Factor" },
  { id: "evaluate", label: "Eval" },
  { id: "solve", label: "Solve" },
  { id: "derivative", label: "d/dx" },
];

function renderTex(tex: string): string {
  try {
    return katex.renderToString(tex, {
      throwOnError: false,
      displayMode: false,
    });
  } catch {
    return tex;
  }
}

export function CasResultPanel({
  latex,
  onCopy,
  onReplace,
  onAppendResult,
  onClose,
}: CasResultPanelProps) {
  const [action, setAction] = useState<CasAction>("simplify");
  const [debouncedLatex, setDebouncedLatex] = useState(latex);
  const [showPlot, setShowPlot] = useState(false);
  const [halfRange, setHalfRange] = useState(6);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedLatex(latex);
    }, 200);
    return () => window.clearTimeout(timer);
  }, [latex]);

  const cas: CasActionResult = useMemo(
    () => runCasAction(debouncedLatex, action),
    [debouncedLatex, action]
  );

  const primaryResult = cas.resultLatex ?? cas.numericLatex ?? "";

  const plotData = useMemo(() => {
    if (!cas.plotFn) return null;
    const sampled = samplePlotSegments(cas.plotFn, -halfRange, halfRange, 200);
    return sampled.segments.length > 0 ? sampled : null;
  }, [cas.plotFn, halfRange]);

  useEffect(() => {
    setShowPlot(Boolean(plotData));
  }, [Boolean(plotData), debouncedLatex]);

  const svgW = 420;
  const svgH = 148;
  const padX = 28;
  const padY = 14;
  const innerW = svgW - padX * 2;
  const innerH = svgH - padY * 2;

  const mapX = (x: number) =>
    padX + ((x + halfRange) / (2 * halfRange)) * innerW;
  const mapY = (y: number, yMin: number, yMax: number) =>
    padY + (1 - (y - yMin) / Math.max(yMax - yMin, 1e-6)) * innerH;

  const hoverPoint = useMemo(() => {
    if (hoverX === null || !cas.plotFn || !plotData) return null;
    const y = cas.plotFn(hoverX);
    if (!Number.isFinite(y) || y < plotData.yMin || y > plotData.yMax) {
      return null;
    }
    return {
      x: hoverX,
      y,
      cx: mapX(hoverX),
      cy: mapY(y, plotData.yMin, plotData.yMax),
    };
  }, [cas.plotFn, halfRange, hoverX, plotData]);

  const handleCopyPrimary = () => {
    if (!primaryResult) return;
    onCopy(primaryResult);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1100);
  };

  return (
    <section className="cas-panel">
      <div className="cas-action-bar">
        <div className="cas-actions">
          <span className="cas-badge">CAS</span>
          {ACTIONS.map((a) => (
            <button
              key={a.id}
              type="button"
              className={`preset-chip ${action === a.id ? "active" : ""}`}
              onClick={() => setAction(a.id)}
            >
              {a.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="mini-icon-btn"
          onClick={onClose}
          aria-label="Close CAS companion"
        >
          <X size={11} />
        </button>
      </div>

      <div className="cas-head">
        <div className="cas-title-row">
          {cas.error ? (
            <span className="cas-error">{cas.error}</span>
          ) : (
            <div className="cas-result-wrap">
              <span
                className="cas-katex"
                dangerouslySetInnerHTML={{
                  __html: renderTex(primaryResult || cas.cleanedLatex),
                }}
              />
              {cas.numericLatex && cas.numericLatex !== primaryResult && (
                <span className="cas-approx">
                  ≈{" "}
                  <span
                    dangerouslySetInnerHTML={{
                      __html: renderTex(cas.numericLatex),
                    }}
                  />
                </span>
              )}
            </div>
          )}
        </div>

        <div className="cas-actions">
          {primaryResult && (
            <>
              <button
                type="button"
                className="wash-pill"
                style={{ height: 22, padding: "0 8px", fontSize: 10.5 }}
                onClick={() => onReplace(primaryResult)}
                title="Replace current expression with result"
              >
                <Replace size={10} />
                <span>Replace</span>
              </button>
              <button
                type="button"
                className="wash-pill"
                style={{ height: 22, padding: "0 8px", fontSize: 10.5 }}
                onClick={() => onAppendResult(primaryResult)}
                title="Append = result to expression"
              >
                <Plus size={10} />
                <span>Append =</span>
              </button>
              <button
                type="button"
                className="wash-pill"
                style={{ height: 22, padding: "0 8px", fontSize: 10.5 }}
                onClick={handleCopyPrimary}
                title="Copy LaTeX result"
              >
                {copied ? <Check size={10} /> : <Copy size={10} />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
            </>
          )}

          {plotData && (
            <button
              type="button"
              className={`wash-pill ${showPlot ? "active" : ""}`}
              style={{ height: 22, padding: "0 8px", fontSize: 10.5 }}
              onClick={() => setShowPlot((v) => !v)}
              title="Toggle 2D plot"
            >
              <LineChart size={10} />
              <span>Plot</span>
            </button>
          )}
        </div>
      </div>

      {plotData && showPlot && (
        <div className="cas-plot-wrap">
          <div className="cas-plot-tools">
            <span className="cas-plot-coord">
              {hoverPoint
                ? `${cas.plotVariable ?? "x"} = ${hoverPoint.x.toFixed(2)}, y = ${hoverPoint.y.toFixed(3)}`
                : `[−${halfRange}, ${halfRange}]`}
            </span>
            <div style={{ display: "flex", gap: 4 }}>
              <button
                type="button"
                className="mini-icon-btn"
                onClick={() => setHalfRange((r) => Math.max(1, r / 2))}
                title="Zoom in plot"
              >
                <ZoomIn size={11} />
              </button>
              <button
                type="button"
                className="mini-icon-btn"
                onClick={() => setHalfRange((r) => Math.min(48, r * 2))}
                title="Zoom out plot"
              >
                <ZoomOut size={11} />
              </button>
              <button
                type="button"
                className="mini-icon-btn"
                onClick={() => setHalfRange(6)}
                title="Reset domain"
              >
                <RotateCcw size={10} />
              </button>
            </div>
          </div>

          <svg
            className="cas-plot-svg"
            viewBox={`0 0 ${svgW} ${svgH}`}
            onMouseMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const ratioX =
                ((e.clientX - rect.left) / Math.max(rect.width, 1)) * svgW;
              const norm = (ratioX - padX) / innerW;
              if (norm >= 0 && norm <= 1) {
                setHoverX(-halfRange + norm * 2 * halfRange);
              } else {
                setHoverX(null);
              }
            }}
            onMouseLeave={() => setHoverX(null)}
          >
            {plotData.yMin <= 0 && plotData.yMax >= 0 && (
              <line
                x1={padX}
                y1={mapY(0, plotData.yMin, plotData.yMax)}
                x2={svgW - padX}
                y2={mapY(0, plotData.yMin, plotData.yMax)}
                className="cas-axis"
              />
            )}
            <line
              x1={mapX(0)}
              y1={padY}
              x2={mapX(0)}
              y2={svgH - padY}
              className="cas-axis"
            />
            {plotData.segments.map((seg, idx) => {
              const d = seg
                .map((p, i) => {
                  const px = mapX(p.x).toFixed(2);
                  const py = mapY(p.y, plotData.yMin, plotData.yMax).toFixed(2);
                  return `${i === 0 ? "M" : "L"}${px},${py}`;
                })
                .join(" ");
              return <path key={idx} d={d} className="cas-curve" />;
            })}
            {hoverPoint && (
              <>
                <line
                  x1={hoverPoint.cx}
                  y1={padY}
                  x2={hoverPoint.cx}
                  y2={svgH - padY}
                  className="cas-hover-line"
                />
                <circle
                  cx={hoverPoint.cx}
                  cy={hoverPoint.cy}
                  r={3.5}
                  className="cas-hover-dot"
                />
              </>
            )}
          </svg>
        </div>
      )}
    </section>
  );
}
