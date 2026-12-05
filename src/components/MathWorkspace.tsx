import { useMemo, useRef, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Calculator,
  Check,
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  PenTool,
  Plus,
  RotateCw,
  Scan,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import { CasResultPanel } from "./CasResultPanel";
import { HandwritingPad } from "./HandwritingPad";
import {
  COPY_FORMAT_OPTIONS,
  formatOutput,
  renderKatexPreview,
} from "../lib/formats";
import { formatShortcutForDisplay, isMacOs } from "../lib/shortcuts";
import type {
  CopyFormat,
  InstallProgressEvent,
  ModelPreset,
  RuntimeInstallInfo,
} from "../types";

interface MathWorkspaceProps {
  mode: "markdown" | "formula" | "table";
  shortcut: string;
  activePreset?: ModelPreset;
  latex: string;
  imageB64: string | null;
  elapsedMs: number | null;
  busy: boolean;
  justScanned?: boolean;
  runtimeInfo: RuntimeInstallInfo | null;
  installing: boolean;
  installProgress: InstallProgressEvent | null;
  noteIndex: number;
  totalNotes: number;
  drawMode: boolean;
  casOpen: boolean;
  onToggleDrawMode: () => void;
  onToggleCas: () => void;
  onCopyRawLatex: (tex: string) => void;
  onStepNote: (delta: -1 | 1) => void;
  onNewNote: () => void;
  onLatexChange: (val: string) => void;
  onCopyFormat: (format: CopyFormat, formattedText: string) => void;
  onCopySvg: (svgString: string) => void;
  onRescan: () => void;
  onSnip: () => void;
  onInstallRuntime: () => void;
  onDropImageDataUrl: (dataUrl: string) => void;
}

function handleDragRegionMouseDown(e: React.MouseEvent) {
  if (e.button !== 0) return;
  const target = e.target as HTMLElement;
  if (target.closest("button, input, select, textarea, a, label")) return;
  void getCurrentWindow().startDragging();
}

export function MathWorkspace({
  mode,
  shortcut,
  activePreset,
  latex,
  imageB64,
  elapsedMs,
  busy,
  justScanned = false,
  runtimeInfo,
  installing,
  installProgress,
  noteIndex,
  totalNotes,
  drawMode,
  casOpen,
  onToggleDrawMode,
  onToggleCas,
  onCopyRawLatex,
  onStepNote,
  onNewNote,
  onLatexChange,
  onCopyFormat,
  onCopySvg,
  onRescan,
  onSnip,
  onInstallRuntime,
  onDropImageDataUrl,
}: MathWorkspaceProps) {
  const [showSource, setShowSource] = useState(false);
  const [fontScale, setFontScale] = useState(20);
  const [copiedFormat, setCopiedFormat] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const katexRef = useRef<HTMLDivElement>(null);

  const preview = useMemo(() => renderKatexPreview(latex, mode), [latex, mode]);

  const handleCopy = (format: CopyFormat) => {
    if (!latex.trim()) return;
    const formatted = formatOutput(latex, format);
    onCopyFormat(format, formatted);
    setCopiedFormat(format);
    setTimeout(() => setCopiedFormat(null), 1100);
  };

  const handleSvgCopy = () => {
    const el = katexRef.current;
    if (!el || !latex.trim()) return;
    const rect = el.getBoundingClientRect();
    const w = Math.max(Math.ceil(rect.width) + 24, 120);
    const h = Math.max(Math.ceil(rect.height) + 20, 48);
    const mathEl = el.querySelector("math");
    const bodyMarkup = mathEl
      ? mathEl.outerHTML
      : `<div xmlns="http://www.w3.org/1999/xhtml" style="font-family:sans-serif;font-size:${fontScale}px;color:#111;">${latex
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")}</div>`;

    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <foreignObject x="12" y="10" width="${w - 24}" height="${h - 20}">
    ${bodyMarkup}
  </foreignObject>
</svg>`;
    onCopySvg(svg);
    setCopiedFormat("svg");
    setTimeout(() => setCopiedFormat(null), 1100);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (!file || !file.type.startsWith("image/")) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        onDropImageDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const needsSetup = Boolean(runtimeInfo && !runtimeInfo.installed);
  const pasteLabel = isMacOs() ? "⌘V" : "Ctrl+V";
  const drawKbdLabel = isMacOs() ? "⌘D" : "Ctrl+D";
  const evalKbdLabel = isMacOs() ? "⌘E" : "Ctrl+E";
  const setupSummary = activePreset
    ? `${activePreset.name} · ${activePreset.size_label}`
    : "PP-FormulaNet-S (ONNX) · 224 MB";

  return (
    <main
      className={`math-workspace ${dragOver ? "dragover" : ""}`}
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
    >
      {drawMode ? (
        <HandwritingPad
          busy={busy}
          onRecognize={onDropImageDataUrl}
          onInsertLatex={(sym) => {
            const next = latex.trim() ? `${latex.trim()} ${sym}` : sym;
            onLatexChange(next);
            onCopyRawLatex(sym);
          }}
          onClose={onToggleDrawMode}
        />
      ) : !latex && !imageB64 ? (
        <div
          className="empty-canvas"
          data-tauri-drag-region
          onMouseDown={handleDragRegionMouseDown}
        >
          <button
            className="empty-trigger"
            onClick={onSnip}
            disabled={busy || needsSetup}
            title="Snip screen region"
          >
            <Scan size={32} strokeWidth={1.5} />
            <span className="empty-kbd">{formatShortcutForDisplay(shortcut)}</span>
            <span className="empty-sub">Drop · {pasteLabel} · Click</span>
          </button>

          <button
            type="button"
            className="wash-pill"
            onClick={onToggleDrawMode}
            disabled={busy || needsSetup}
            title={`Handwriting scratchpad (${drawKbdLabel})`}
          >
            <PenTool size={11} />
            <span>Draw formula ({drawKbdLabel})</span>
          </button>

          {needsSetup && (
            <div className="setup-row">
              <span>
                {installing && installProgress
                  ? `${installProgress.step} ${installProgress.detail}`
                  : setupSummary}
              </span>
              {installing && installProgress ? (
                <div className="progress-track" style={{ width: 100 }}>
                  <div
                    className="progress-fill"
                    style={{ width: `${Math.round(installProgress.progress * 100)}%` }}
                  />
                </div>
              ) : (
                <button className="snip-pill" onClick={onInstallRuntime}>
                  Download
                </button>
              )}
            </div>
          )}
        </div>
      ) : (
        <div className="active-canvas">
          <section
            className={`render-stage ${justScanned ? "scan-done-flash" : ""}`}
            onClick={(e) => {
              const t = e.target as HTMLElement;
              if (!t.closest("button") && window.getSelection()?.toString() === "") {
                handleCopy("bare");
              }
            }}
            title="Click to copy Bare LaTeX"
          >
            <div className="stage-floating-tools">
              <button
                className={`wash-disc ${casOpen ? "active-pin" : ""}`}
                onClick={onToggleCas}
                title={`Evaluate / Simplify / Plot (${evalKbdLabel})`}
                aria-label="Evaluate or plot formula"
              >
                <Calculator size={12} />
              </button>
              {imageB64 && (
                <>
                  <button
                    className="wash-disc"
                    onClick={onRescan}
                    disabled={busy}
                    title="Re-scan image with active model"
                    aria-label="Re-scan image"
                  >
                    <RotateCw size={12} />
                  </button>
                  <button
                    className="wash-disc"
                    onClick={() => setShowSource((s) => !s)}
                    title="Toggle source"
                    aria-label="Toggle source"
                  >
                    <ImageIcon size={12} />
                  </button>
                </>
              )}
              <button
                className="wash-disc"
                onClick={() => setFontScale((s) => Math.max(14, s - 2))}
                title="Zoom out"
                aria-label="Zoom out"
              >
                <ZoomOut size={12} />
              </button>
              <button
                className="wash-disc"
                onClick={() => setFontScale((s) => Math.min(34, s + 2))}
                title="Zoom in"
                aria-label="Zoom in"
              >
                <ZoomIn size={12} />
              </button>
            </div>

            {showSource && imageB64 && (
              <img
                className="source-thumb"
                src={`data:image/png;base64,${imageB64}`}
                alt="Source"
              />
            )}

            <div
              ref={katexRef}
              key={latex}
              className="katex-output"
              style={{ fontSize: `${fontScale}px` }}
              dangerouslySetInnerHTML={{ __html: preview.html }}
            />

            <span className="stage-copy-hint">Click to copy</span>

            {preview.error && (
              <div className="katex-error-note">{preview.error}</div>
            )}
          </section>

          {casOpen && latex.trim() && (
            <CasResultPanel
              latex={latex}
              onCopy={onCopyRawLatex}
              onReplace={(res) => onLatexChange(res)}
              onAppendResult={(res) => {
                const base = latex.trim();
                onLatexChange(base ? `${base} = ${res}` : res);
              }}
              onClose={onToggleCas}
            />
          )}

          <section className="editor-pane">
            <textarea
              className="latex-textarea"
              value={latex}
              onChange={(e) => onLatexChange(e.target.value)}
              placeholder="LaTeX / Markdown…"
              spellCheck={false}
            />
          </section>
        </div>
      )}

      <footer
        className="bottom-bar"
        data-tauri-drag-region
        onMouseDown={handleDragRegionMouseDown}
      >
        <div className="stepper">
          <button
            className="wash-disc"
            style={{ width: 22, height: 22 }}
            onClick={() => onStepNote(1)}
            disabled={totalNotes === 0 || noteIndex >= totalNotes - 1}
            title="Older note"
            aria-label="Older note"
          >
            <ChevronLeft size={12} />
          </button>
          <span className="stepper-count">
            {totalNotes > 0 && noteIndex >= 0
              ? `${noteIndex + 1}/${totalNotes}`
              : totalNotes > 0
                ? `·/${totalNotes}`
                : "0"}
          </span>
          <button
            className="wash-disc"
            style={{ width: 22, height: 22 }}
            onClick={() => onStepNote(-1)}
            disabled={totalNotes === 0 || noteIndex <= 0}
            title="Newer note"
            aria-label="Newer note"
          >
            <ChevronRight size={12} />
          </button>
          <button
            className="wash-disc"
            style={{ width: 22, height: 22 }}
            onClick={onNewNote}
            title="New scratchpad"
            aria-label="New scratchpad"
          >
            <Plus size={12} />
          </button>
          {elapsedMs !== null && (
            <span className="metric-chip">{elapsedMs}ms</span>
          )}
        </div>

        <div className="copy-strip">
          {COPY_FORMAT_OPTIONS.filter((o) => o.id !== "markdown").map((opt) => {
            const isCopied = copiedFormat === opt.id;
            return (
              <button
                key={opt.id}
                className={`copy-chip ${isCopied ? "copied" : ""}`}
                onClick={() => handleCopy(opt.id)}
                disabled={!latex.trim()}
              >
                {isCopied ? <Check size={10} /> : null}
                <span>{opt.id === "bare" ? "Bare" : opt.label}</span>
              </button>
            );
          })}
          <button
            className={`copy-chip ${copiedFormat === "svg" ? "copied" : ""}`}
            onClick={handleSvgCopy}
            disabled={!latex.trim()}
            title="Copy MathML SVG"
          >
            {copiedFormat === "svg" ? <Check size={10} /> : null}
            <span>SVG</span>
          </button>
        </div>
      </footer>
    </main>
  );
}
