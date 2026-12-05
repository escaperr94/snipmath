import { useCallback, useEffect, useRef, useState } from "react";
import { Eraser, PenTool, Sparkles, Trash2, Undo2, X } from "lucide-react";

interface InkPoint {
  x: number;
  y: number;
  p: number;
}

interface InkStroke {
  points: InkPoint[];
}

interface HandwritingPadProps {
  busy: boolean;
  onRecognize: (dataUrl: string) => void;
  onClose: () => void;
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

export function HandwritingPad({
  busy,
  onRecognize,
  onClose,
}: HandwritingPadProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [strokes, setStrokes] = useState<InkStroke[]>([]);
  const strokesRef = useRef<InkStroke[]>([]);
  const activeStrokeRef = useRef<InkStroke | null>(null);
  const [tool, setTool] = useState<"pen" | "eraser">("pen");

  useEffect(() => {
    strokesRef.current = strokes;
  }, [strokes]);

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

  const handleRecognize = useCallback(() => {
    const list = strokesRef.current;
    if (list.length === 0 || busy) return;

    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const s of list) {
      for (const p of s.points) {
        if (p.x < minX) minX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.x > maxX) maxX = p.x;
        if (p.y > maxY) maxY = p.y;
      }
    }
    if (!Number.isFinite(minX)) return;

    const pad = 28;
    const contentW = Math.max(maxX - minX + pad * 2, 160);
    const contentH = Math.max(maxY - minY + pad * 2, 96);
    const scale = 2;

    const offscreen = document.createElement("canvas");
    offscreen.width = Math.ceil(contentW * scale);
    offscreen.height = Math.ceil(contentH * scale);
    const ctx = offscreen.getContext("2d");
    if (!ctx) return;

    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, offscreen.width, offscreen.height);

    ctx.save();
    ctx.scale(scale, scale);
    ctx.translate(
      -(minX - pad) + (contentW - (maxX - minX + pad * 2)) * 0.5,
      -(minY - pad) + (contentH - (maxY - minY + pad * 2)) * 0.5
    );
    ctx.strokeStyle = "#000000";
    ctx.fillStyle = "#000000";
    for (const s of list) {
      drawSmoothStroke(ctx, s, 3.0);
    }
    ctx.restore();

    onRecognize(offscreen.toDataURL("image/png"));
  }, [busy, onRecognize]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        setStrokes((prev) => prev.slice(0, -1));
        return;
      }
      if (e.key === "Enter" && !e.shiftKey && strokesRef.current.length > 0) {
        e.preventDefault();
        handleRecognize();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [handleRecognize]);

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

  const toLocalPoint = (e: React.PointerEvent<HTMLCanvasElement>): InkPoint => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
      p: e.pointerType === "pen" ? e.pressure : 0,
    };
  };

  return (
    <div className="handwriting-pad">
      <div className="handwriting-toolbar">
        <div style={{ display: "flex", alignItems: "center", gap: 4 }}>
          <button
            type="button"
            className={`wash-pill ${tool === "pen" ? "active" : ""}`}
            style={{ height: 24, padding: "0 9px", fontSize: 11 }}
            onClick={() => setTool("pen")}
          >
            <PenTool size={11} />
            <span>Pen</span>
          </button>
          <button
            type="button"
            className={`wash-pill ${tool === "eraser" ? "active" : ""}`}
            style={{ height: 24, padding: "0 9px", fontSize: 11 }}
            onClick={() => setTool("eraser")}
          >
            <Eraser size={11} />
            <span>Erase</span>
          </button>
          <button
            type="button"
            className="wash-disc"
            style={{ width: 24, height: 24 }}
            disabled={strokes.length === 0}
            onClick={() => setStrokes((prev) => prev.slice(0, -1))}
            title="Undo stroke"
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

        <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <button
            type="button"
            className="wash-pill"
            style={{ height: 24, padding: "0 9px", fontSize: 11 }}
            onClick={onClose}
          >
            <X size={11} />
            <span>Close</span>
          </button>
          <button
            type="button"
            className="snip-pill"
            style={{ height: 24, padding: "0 11px", fontSize: 11 }}
            disabled={strokes.length === 0 || busy}
            onClick={handleRecognize}
          >
            <Sparkles size={11} />
            <span>{busy ? "Scanning…" : "Recognize"}</span>
          </button>
        </div>
      </div>

      <div ref={wrapRef} className="handwriting-canvas-wrap">
        {strokes.length === 0 && (
          <div className="handwriting-placeholder">
            Draw any symbol, fraction, integral, or matrix · Press Enter to scan
          </div>
        )}
        <canvas
          ref={canvasRef}
          className="handwriting-canvas"
          onPointerDown={(e) => {
            if (e.button !== 0 && e.pointerType === "mouse") return;
            e.currentTarget.setPointerCapture(e.pointerId);
            const pt = toLocalPoint(e);
            if (tool === "eraser") {
              eraseAt(pt.x, pt.y);
              return;
            }
            const nextStroke: InkStroke = { points: [pt] };
            activeStrokeRef.current = nextStroke;
            redraw(strokesRef.current, nextStroke);
          }}
          onPointerMove={(e) => {
            const pt = toLocalPoint(e);
            if (tool === "eraser") {
              if (e.buttons > 0) eraseAt(pt.x, pt.y);
              return;
            }
            const draft = activeStrokeRef.current;
            if (!draft) return;
            draft.points.push(pt);
            redraw(strokesRef.current, draft);
          }}
          onPointerUp={() => {
            const draft = activeStrokeRef.current;
            if (!draft) return;
            activeStrokeRef.current = null;
            setStrokes((prev) => [...prev, draft]);
          }}
          onPointerCancel={() => {
            activeStrokeRef.current = null;
            redraw(strokesRef.current, null);
          }}
        />
      </div>
    </div>
  );
}
