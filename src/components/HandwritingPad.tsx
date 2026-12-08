import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import katex from "katex";
import {
  Check,
  Eraser,
  PenTool,
  Search,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import {
  matchSymbolStrokes,
  searchSymbols,
  type SymbolSpec,
} from "../lib/detexify";

interface InkPoint {
  x: number;
  y: number;
  p: number;
}

interface InkStroke {
  points: InkPoint[];
}

interface HandwritingPadProps {
  onInsertLatex: (snippet: string) => void;
  onClose?: () => void;
}

function drawSmoothStroke(
  ctx: CanvasRenderingContext2D,
  stroke: InkStroke,
  baseWidth: number
) {
  const pts = stroke.points;
  if (pts.length === 0) return;

  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  if (pts.length === 1) {
    ctx.beginPath();
    ctx.arc(pts[0].x, pts[0].y, baseWidth * 0.5, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  ctx.beginPath();
  ctx.moveTo(pts[0].x, pts[0].y);
  for (let i = 1; i < pts.length - 1; i++) {
    const midX = (pts[i].x + pts[i + 1].x) * 0.5;
    const midY = (pts[i].y + pts[i + 1].y) * 0.5;
    const pressure = pts[i].p > 0 ? 0.75 + pts[i].p * 0.65 : 1;
    ctx.lineWidth = baseWidth * pressure;
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, midX, midY);
  }
  const last = pts[pts.length - 1];
  ctx.lineWidth = baseWidth * (last.p > 0 ? 0.75 + last.p * 0.65 : 1);
  ctx.lineTo(last.x, last.y);
  ctx.stroke();
}

function renderSymbolHtml(sym: SymbolSpec): string {
  const displayTex = sym.latex === "\\sqrt{}" ? "\\sqrt{\\square}" : sym.latex;
  try {
    return katex.renderToString(displayTex, {
      throwOnError: false,
      displayMode: false,
    });
  } catch {
    return sym.glyph;
  }
}

export function HandwritingPad({
  onInsertLatex,
  onClose,
}: HandwritingPadProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [strokes, setStrokes] = useState<InkStroke[]>([]);
  const strokesRef = useRef<InkStroke[]>([]);
  const activeStrokeRef = useRef<InkStroke | null>(null);
  const activePointerRef = useRef<number | null>(null);
  const [tool, setTool] = useState<"pen" | "eraser">("pen");
  const [symQuery, setSymQuery] = useState("");
  const [pickedSymbol, setPickedSymbol] = useState<string | null>(null);

  useEffect(() => {
    strokesRef.current = strokes;
  }, [strokes]);

  const symbolCandidates = useMemo(() => {
    if (symQuery.trim()) {
      return searchSymbols(symQuery, 16);
    }
    return matchSymbolStrokes(strokes, 8);
  }, [strokes, symQuery]);

  const redraw = useCallback((list: InkStroke[], draft: InkStroke | null) => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const dpr = Math.max(window.devicePixelRatio || 1, 1);
    const rect = wrap.getBoundingClientRect();
    const targetW = Math.max(Math.round(rect.width * dpr), 1);
    const targetH = Math.max(Math.round(rect.height * dpr), 1);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, rect.width, rect.height);

    const ink =
      getComputedStyle(document.documentElement)
        .getPropertyValue("--ink-1")
        .trim() || "#f5f5f7";
    ctx.strokeStyle = ink;
    ctx.fillStyle = ink;

    for (const s of list) {
      drawSmoothStroke(ctx, s, 2.8);
    }
    if (draft) {
      drawSmoothStroke(ctx, draft, 2.8);
    }
    ctx.restore();
  }, []);

  useEffect(() => {
    redraw(strokes, activeStrokeRef.current);
  }, [strokes, redraw]);

  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const obs = new ResizeObserver(() => {
      redraw(strokesRef.current, activeStrokeRef.current);
    });
    obs.observe(wrap);
    return () => obs.disconnect();
  }, [redraw]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeTag = (document.activeElement as HTMLElement)?.tagName;
      if (activeTag === "INPUT") return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        setStrokes((prev) => prev.slice(0, -1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const eraseAt = (x: number, y: number) => {
    const radiusSq = 14 * 14;
    setStrokes((prev) => {
      const next = prev.filter(
        (s) =>
          !s.points.some((pt) => (pt.x - x) ** 2 + (pt.y - y) ** 2 <= radiusSq)
      );
      return next.length === prev.length ? prev : next;
    });
  };

  const toLocalPoint = (e: PointerEvent, rect: DOMRect): InkPoint => {
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      p: e.pointerType === "pen" ? e.pressure : 0,
    };
  };

  const handlePickSymbol = (sym: SymbolSpec) => {
    onInsertLatex(sym.latex);
    setPickedSymbol(sym.latex);
    window.setTimeout(() => {
      setPickedSymbol((cur) => (cur === sym.latex ? null : cur));
    }, 900);
  };

  return (
    <div className="handwriting-pad">
      <div className="handwriting-toolbar">
        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <span className="cas-badge">Detexify</span>
          <button
            type="button"
            className={`wash-pill ${tool === "pen" ? "active" : ""}`}
            style={{ height: 24, padding: "0 8px", fontSize: 11 }}
            onClick={() => setTool("pen")}
            title="Pen"
          >
            <PenTool size={11} />
            <span>Pen</span>
          </button>
          <button
            type="button"
            className={`wash-pill ${tool === "eraser" ? "active" : ""}`}
            style={{ height: 24, padding: "0 8px", fontSize: 11 }}
            onClick={() => setTool("eraser")}
            title="Stroke eraser"
          >
            <Eraser size={11} />
          </button>
          <button
            type="button"
            className="wash-disc"
            style={{ width: 24, height: 24 }}
            disabled={strokes.length === 0}
            onClick={() => setStrokes((prev) => prev.slice(0, -1))}
            title="Undo stroke (⌘Z)"
          >
            <Undo2 size={11} />
          </button>
          <button
            type="button"
            className="wash-disc"
            style={{ width: 24, height: 24 }}
            disabled={strokes.length === 0}
            onClick={() => setStrokes([])}
            title="Clear canvas"
          >
            <Trash2 size={11} />
          </button>
        </div>

        {onClose && (
          <button
            type="button"
            className="wash-pill"
            style={{ height: 24, padding: "0 9px", fontSize: 11 }}
            onClick={onClose}
          >
            <X size={11} />
            <span>Back to OCR</span>
          </button>
        )}
      </div>

      <div className="detexify-split">
        <div ref={wrapRef} className="handwriting-canvas-wrap">
          {strokes.length === 0 && (
            <div className="handwriting-placeholder">
              Sketch any LaTeX symbol (∫, ∇, α, ⊆, ∀) to get ranked matches
            </div>
          )}
          <canvas
            ref={canvasRef}
            className="handwriting-canvas"
            onPointerDown={(e) => {
              if (activePointerRef.current !== null || (e.button !== 0 && e.pointerType === "mouse")) return;
              activePointerRef.current = e.pointerId;
              e.currentTarget.setPointerCapture(e.pointerId);
              const pt = toLocalPoint(e.nativeEvent, e.currentTarget.getBoundingClientRect());
              if (tool === "eraser") {
                eraseAt(pt.x, pt.y);
                return;
              }
              const nextStroke: InkStroke = { points: [pt] };
              activeStrokeRef.current = nextStroke;
              redraw(strokesRef.current, nextStroke);
            }}
            onPointerMove={(e) => {
              if (e.pointerId !== activePointerRef.current) return;
              const rect = e.currentTarget.getBoundingClientRect();
              if (tool === "eraser") {
                const pt = toLocalPoint(e.nativeEvent, rect);
                if (e.buttons > 0) eraseAt(pt.x, pt.y);
                return;
              }
              const draft = activeStrokeRef.current;
              if (!draft) return;
              const samples = e.nativeEvent.getCoalescedEvents?.();
              for (const point of samples?.length ? samples : [e.nativeEvent]) {
                draft.points.push(toLocalPoint(point, rect));
              }
              redraw(strokesRef.current, draft);
            }}
            onPointerUp={(e) => {
              if (e.pointerId !== activePointerRef.current) return;
              activePointerRef.current = null;
              const draft = activeStrokeRef.current;
              if (!draft) return;
              const last = draft.points[draft.points.length - 1];
              const end = toLocalPoint(e.nativeEvent, e.currentTarget.getBoundingClientRect());
              if (end.x !== last.x || end.y !== last.y) draft.points.push(end);
              activeStrokeRef.current = null;
              setStrokes((prev) => [...prev, draft]);
            }}
            onLostPointerCapture={(e) => {
              if (e.pointerId !== activePointerRef.current) return;
              activePointerRef.current = null;
              activeStrokeRef.current = null;
              redraw(strokesRef.current, null);
            }}
          />
        </div>

        <aside className="detexify-sidebar">
          <div className="detexify-search-row">
            <Search size={11} />
            <input
              type="text"
              className="detexify-search"
              placeholder="Filter symbols…"
              value={symQuery}
              onChange={(e) => setSymQuery(e.target.value)}
            />
          </div>

          <div className="detexify-list">
            {symbolCandidates.map((sym) => {
              const isPicked = pickedSymbol === sym.latex;
              return (
                <button
                  key={sym.latex}
                  type="button"
                  className={`detexify-card ${isPicked ? "picked" : ""}`}
                  onClick={() => handlePickSymbol(sym)}
                  title={`Insert & copy ${sym.latex}`}
                >
                  <span
                    className="detexify-glyph"
                    dangerouslySetInnerHTML={{ __html: renderSymbolHtml(sym) }}
                  />
                  <span className="detexify-cmd">
                    {isPicked ? <Check size={10} /> : null}
                    <span>{sym.latex}</span>
                  </span>
                </button>
              );
            })}
            {symbolCandidates.length === 0 && (
              <div className="detexify-empty">No matching symbol</div>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
}
