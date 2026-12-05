import { useMemo, useState } from "react";
import katex from "katex";
import {
  Check,
  Copy,
  LineChart,
  Plus,
  RotateCcw,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { samplePlotSegments, type CasEvaluation } from "../lib/cas";

interface CasResultPanelProps {
  cas: CasEvaluation;
  onCopy: (tex: string) => void;
  onAppendResult: (resultTex: string) => void;
  onClose: () => void;
}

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
  cas,
  onCopy,
  onAppendResult,
  onClose,
}: CasResultPanelProps) {
  const [showPlot, setShowPlot] = useState(Boolean(cas.plotFn));
  const [halfRange, setHalfRange] = useState(6);
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [copied, setCopied] = useState(false);

  const primaryResult =
    cas.evaluatedLatex ?? cas.simplifiedLatex ?? cas.numericLatex ?? "";

  const plotData = useMemo(() => {
    if (!cas.plotFn || !showPlot) return null;
    return samplePlotSegments(cas.plotFn, -halfRange, halfRange, 220);
  }, [cas.plotFn, halfRange, showPlot]);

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
      <div className="cas-head">
        <div className="cas-title-row">
          <span className="cas-badge">CAS · Offline</span>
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
                onClick={handleCopyPrimary}
                title="Copy computed LaTeX result"
              >
                {copied ? <Check size={10} /> : <Copy size={10} />}
                <span>{copied ? "Copied" : "Copy"}</span>
              </button>
              <button
                type="button"
                className="wash-pill"
                style={{ height: 22, padding: "0 8px", fontSize: 10.5 }}
                onClick={() => onAppendResult(primaryResult)}
                title="Append = result to workspace"
              >
                <Plus size={10} />
                <span>Append =</span>
              </button>
            </>
          )}

          {cas.plotFn && (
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

          <button
            type="button"
            className="mini-icon-btn"
            onClick={onClose}
            aria-label="Close CAS panel"
          >
            <X size={11} />
          </button>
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
