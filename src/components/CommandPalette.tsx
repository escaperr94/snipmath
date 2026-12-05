import { useEffect, useMemo, useRef, useState } from "react";
import { Pin, Search, Table2, Trash2 } from "lucide-react";
import type { HistoryItem } from "../types";

interface CommandPaletteProps {
  items: HistoryItem[];
  mode: "markdown" | "formula" | "table";
  activeModelId?: string;
  availableModels?: { id: string; name: string }[];
  onSwitchModel?: (id: string) => void;
  onToggleTableMode: () => void;
  onDraw?: () => void;
  onEvaluate?: () => void;
  canEvaluate?: boolean;
  onClose: () => void;
  onSelect: (item: HistoryItem) => void;
  onTogglePin: (id: string) => void;
  onDelete: (id: string) => void;
  onClearUnpinned: () => void;
  onNewNote: () => void;
  onSnip: () => void;
}

export function CommandPalette({
  items,
  mode,
  activeModelId,
  availableModels,
  onSwitchModel,
  onToggleTableMode,
  onDraw,
  onEvaluate,
  canEvaluate = false,
  onClose,
  onSelect,
  onTogglePin,
  onDelete,
  onClearUnpinned,
  onNewNote,
  onSnip,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [cursor, setCursor] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const sorted = [
      ...items.filter((i) => i.pinned),
      ...items.filter((i) => !i.pinned),
    ];
    if (!q) return sorted;
    return sorted.filter(
      (i) =>
        i.latex.toLowerCase().includes(q) || i.mode.toLowerCase().includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    setCursor(0);
  }, [query]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      onClose();
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setCursor((c) => Math.min(filtered.length - 1, c + 1));
      return;
    }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      setCursor((c) => Math.max(0, c - 1));
      return;
    }
    if (e.key === "Enter" && filtered[cursor]) {
      e.preventDefault();
      onSelect(filtered[cursor]);
      onClose();
    }
  };

  return (
    <div className="palette-backdrop" onClick={onClose}>
      <div
        className="palette-card"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="palette-input-row">
          <Search size={13} />
          <input
            ref={inputRef}
            type="text"
            placeholder="Search snips…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            className={`wash-pill ${mode === "table" ? "active" : ""}`}
            style={{ height: 22, padding: "0 8px", fontSize: 11 }}
            onClick={() => {
              onToggleTableMode();
              onClose();
            }}
            title="Toggle Table OCR mode"
          >
            <Table2 size={11} />
            <span>{mode === "table" ? "Table On" : "Table"}</span>
          </button>
          {onDraw && (
            <button
              className="wash-pill"
              style={{ height: 22, padding: "0 8px", fontSize: 11 }}
              onClick={() => {
                onClose();
                onDraw();
              }}
              title="Open Handwriting Scratchpad"
            >
              Draw
            </button>
          )}
          {onEvaluate && canEvaluate && (
            <button
              className="wash-pill"
              style={{ height: 22, padding: "0 8px", fontSize: 11 }}
              onClick={() => {
                onClose();
                onEvaluate();
              }}
              title="Evaluate / Simplify / 2D Plot"
            >
              Eval
            </button>
          )}
          <button
            className="wash-pill"
            style={{ height: 22, padding: "0 8px", fontSize: 11 }}
            onClick={() => {
              onClose();
              onSnip();
            }}
          >
            Snip
          </button>
          <button
            className="wash-pill"
            style={{ height: 22, padding: "0 8px", fontSize: 11 }}
            onClick={() => {
              onNewNote();
              onClose();
            }}
          >
            New
          </button>
        </div>

        <div className="palette-list">
          {availableModels && availableModels.length > 1 && onSwitchModel && (
            <>
              <div className="palette-group-label">
                <span>Switch OCR Model</span>
              </div>
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 6,
                  padding: "4px 10px 8px",
                }}
              >
                {availableModels.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    className={`preset-chip ${activeModelId === m.id ? "active" : ""}`}
                    onClick={() => {
                      onSwitchModel(m.id);
                      onClose();
                    }}
                  >
                    {m.name}
                  </button>
                ))}
              </div>
            </>
          )}

          {filtered.length > 0 && (
            <div className="palette-group-label">
              <span>History ({filtered.length})</span>
              {items.some((i) => !i.pinned) && (
                <button
                  className="mini-icon-btn"
                  style={{ width: "auto", padding: "0 6px", fontSize: 10.5 }}
                  onClick={onClearUnpinned}
                >
                  Clear
                </button>
              )}
            </div>
          )}

          {filtered.map((item, idx) => (
            <div
              key={item.id}
              className={`palette-row ${idx === cursor ? "selected" : ""}`}
              onClick={() => {
                onSelect(item);
                onClose();
              }}
              onMouseEnter={() => setCursor(idx)}
            >
              <div className="palette-row-main">{item.latex || "…"}</div>
              <div
                className="palette-row-meta"
                onClick={(e) => e.stopPropagation()}
              >
                <span>{item.elapsed_ms}ms</span>
                <button
                  className={`mini-icon-btn ${item.pinned ? "pinned" : ""}`}
                  onClick={() => onTogglePin(item.id)}
                  aria-label="Pin"
                >
                  <Pin size={11} />
                </button>
                <button
                  className="mini-icon-btn"
                  onClick={() => onDelete(item.id)}
                  aria-label="Delete"
                >
                  <Trash2 size={11} />
                </button>
              </div>
            </div>
          ))}

          {filtered.length === 0 && (
            <div
              style={{
                padding: "20px 12px",
                textAlign: "center",
                fontSize: 12,
                color: "var(--ink-3)",
              }}
            >
              Empty
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
