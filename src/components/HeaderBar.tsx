import { invoke } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import {
  Command,
  Minus,
  Moon,
  Pin,
  Settings,
  Sun,
  X,
} from "lucide-react";
import { formatShortcutForDisplay, isMacOs } from "../lib/shortcuts";
import type { EngineStatus } from "../types";

export type WorkspaceTab = "ocr" | "detexify" | "cas";

interface HeaderBarProps {
  mode: "markdown" | "formula" | "table";
  activeTab: WorkspaceTab;
  activeModelName?: string;
  status: EngineStatus;
  busy: boolean;
  shortcut: string;
  theme: "system" | "light" | "dark";
  alwaysOnTop: boolean;
  onModeChange: (mode: "markdown" | "formula" | "table") => void;
  onTabChange: (tab: WorkspaceTab) => void;
  onToggleAlwaysOnTop: () => void;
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
  activeTab,
  activeModelName,
  status,
  busy,
  shortcut,
  theme,
  alwaysOnTop,
  onModeChange,
  onTabChange,
  onToggleAlwaysOnTop,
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
        {activeModelName && (
          <span
            className="header-model-hint"
            data-tauri-drag-region
            title={`${activeModelName} · ${status.backend}`}
          >
            <span className={`dot ${dotClass}`} />
          </span>
        )}
        <div className="header-tabs" role="tablist" aria-label="Workspace mode">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "ocr"}
            className={`header-tab ${activeTab === "ocr" ? "active" : ""}`}
            onClick={() => onTabChange("ocr")}
          >
            OCR
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "detexify"}
            className={`header-tab ${activeTab === "detexify" ? "active" : ""}`}
            onClick={() => onTabChange("detexify")}
            title={`Symbol Lookup (${mac ? "⌘D" : "Ctrl+D"})`}
          >
            Detexify
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "cas"}
            className={`header-tab ${activeTab === "cas" ? "active" : ""}`}
            onClick={() => onTabChange("cas")}
            title={`CAS Companion (${mac ? "⌘E" : "Ctrl+E"})`}
          >
            CAS
          </button>
        </div>
        {activeTab === "ocr" && mode === "table" && (
          <button
            className="mode-chip"
            onClick={() => onModeChange("markdown")}
            title="Table mode active — click to switch back to standard math/markdown"
          >
            Table
          </button>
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
