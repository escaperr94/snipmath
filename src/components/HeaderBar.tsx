import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Command,
  Minus,
  Moon,
  PenTool,
  Pin,
  Settings,
  Sun,
  X,
} from "lucide-react";
import { formatShortcutForDisplay, isMacOs } from "../lib/shortcuts";
import type { EngineStatus } from "../types";

interface HeaderBarProps {
  mode: "markdown" | "formula" | "table";
  activeModelName?: string;
  status: EngineStatus;
  busy: boolean;
  shortcut: string;
  theme: "system" | "light" | "dark";
  alwaysOnTop: boolean;
  drawMode?: boolean;
  onModeChange: (mode: "markdown" | "formula" | "table") => void;
  onToggleAlwaysOnTop: () => void;
  onToggleDrawMode?: () => void;
  onOpenPalette: () => void;
  onSnip: () => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
}

function handleDragRegionMouseDown(e: React.MouseEvent) {
  if (e.button !== 0) return;
  const target = e.target as HTMLElement;
  if (target.closest("button, input, select, textarea, a, label")) return;
  void getCurrentWindow().startDragging();
}

export function HeaderBar({
  mode,
  activeModelName,
  status,
  busy,
  shortcut,
  theme,
  alwaysOnTop,
  drawMode = false,
  onModeChange,
  onToggleAlwaysOnTop,
  onToggleDrawMode,
  onOpenPalette,
  onSnip,
  onToggleTheme,
  onOpenSettings,
}: HeaderBarProps) {
  const mac = isMacOs();
  const dotClass = !status.installed
    ? "missing"
    : status.running
      ? "warm"
      : "standby";

  return (
    <header
      className={`header-bar ${mac ? "is-mac" : "is-win"}`}
      data-tauri-drag-region
      onMouseDown={handleDragRegionMouseDown}
    >
      <div className="header-left" data-tauri-drag-region>
        {mode === "table" && (
          <button
            className="mode-chip"
            onClick={() => onModeChange("markdown")}
            title="Table mode active — click to switch back to standard math/markdown"
          >
            Table
          </button>
        )}
        {activeModelName && (
          <span
            className="header-model-hint"
            data-tauri-drag-region
            title={`${activeModelName} · ${status.backend}`}
          >
            <span className={`dot ${dotClass}`} />
            <span>{activeModelName}</span>
          </span>
        )}
      </div>

      <div className="header-right">
        <button
          className={`wash-disc ${alwaysOnTop ? "active-pin" : ""}`}
          onClick={onToggleAlwaysOnTop}
          title="Float on top"
          aria-label="Float on top"
        >
          <Pin size={12} />
        </button>

        {onToggleDrawMode && (
          <button
            className={`wash-disc ${drawMode ? "active-pin" : ""}`}
            onClick={onToggleDrawMode}
            title={`Draw formula (${mac ? "⌘D" : "Ctrl+D"})`}
            aria-label="Draw formula"
          >
            <PenTool size={12} />
          </button>
        )}

        <button
          className="wash-disc"
          onClick={onOpenPalette}
          title="History & Commands"
          aria-label="Command palette"
        >
          <Command size={12} />
        </button>

        <button
          className="wash-disc"
          onClick={onToggleTheme}
          title={`Appearance: ${theme}`}
          aria-label="Toggle theme"
        >
          {theme === "dark" ? <Sun size={12} /> : <Moon size={12} />}
        </button>

        <button
          className="wash-disc"
          onClick={onOpenSettings}
          title="Settings"
          aria-label="Settings"
        >
          <span style={{ position: "relative", display: "inline-flex" }}>
            <Settings size={12} />
            <span
              className={`dot ${dotClass}`}
              style={{
                position: "absolute",
                right: -3,
                top: -3,
                width: 5,
                height: 5,
              }}
            />
          </span>
        </button>

        <button
          className="snip-pill"
          onClick={onSnip}
          disabled={busy || !status.installed}
          title="Snip screen region"
        >
          <span>{busy ? "…" : "Snip"}</span>
          <span className="snip-kbd">{formatShortcutForDisplay(shortcut)}</span>
        </button>

        {!mac && (
          <div className="win-chrome-controls">
            <button
              className="wash-disc"
              onClick={() => void invoke("minimize_window")}
              title="Minimize"
              aria-label="Minimize"
            >
              <Minus size={12} />
            </button>
            <button
              className="wash-disc win-close"
              onClick={() => void invoke("hide_window")}
              title="Close"
              aria-label="Close"
            >
              <X size={12} />
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
