import { Check, Download, X } from "lucide-react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { isMacOs } from "../lib/shortcuts";
import { ShortcutRecorder } from "./ShortcutRecorder";
import type {
  AppSettings,
  HardwareProfile,
  InstallProgressEvent,
  ModelPreset,
} from "../types";

interface OnboardingViewProps {
  settings: AppSettings;
  hardware: HardwareProfile | null;
  presets: ModelPreset[];
  installing: boolean;
  installProgress: InstallProgressEvent | null;
  onUpdateSettings: (next: AppSettings) => void;
  onInstall: (modelId: string) => void;
  onCancelInstall: () => void;
  onUseExternalApi: () => void;
}

const WIN_LINUX_PRESETS = [
  { label: "Ctrl+Alt+M", value: "CommandOrControl+Alt+M" },
  { label: "Alt+Shift+S", value: "Alt+Shift+S" },
  { label: "Alt+Q", value: "Alt+Q" },
];

const MAC_PRESETS = [
  { label: "⌘⌥⇧E", value: "CommandOrControl+Alt+Shift+E" },
  { label: "⌘⇧M", value: "CommandOrControl+Shift+M" },
  { label: "⌥⇧S", value: "Alt+Shift+S" },
];

function handleDragMouseDown(e: React.MouseEvent) {
  if (e.button !== 0) return;
  const target = e.target as HTMLElement;
  if (target.closest("button, input, select, textarea, a, label")) return;
  void getCurrentWindow().startDragging();
}

export function OnboardingView({
  settings,
  hardware,
  presets,
  installing,
  installProgress,
  onUpdateSettings,
  onInstall,
  onCancelInstall,
  onUseExternalApi,
}: OnboardingViewProps) {
  const mac = isMacOs();
  const shortcutPresets = mac ? MAC_PRESETS : WIN_LINUX_PRESETS;
  const activePreset =
    presets.find((p) => p.id === settings.model_id) ?? presets[0];

  return (
    <main
      className="onboarding-shell"
      data-tauri-drag-region
      onMouseDown={handleDragMouseDown}
    >
      <div className="onboarding-head" data-tauri-drag-region>
        <div>
          <h1 className="onboarding-title">Setup SnipMath</h1>
          {hardware && (
            <div className="onboarding-hw">
              {hardware.recommended_backend} · {hardware.ram_gb} GB RAM
            </div>
          )}
        </div>
      </div>

      <div className="onboarding-section">
        <div className="onboarding-label">1. Choose local OCR model</div>
        <div className="settings-card-group">
          {presets.map((p) => {
            const isSelected = settings.model_id === p.id;
            const isRec = hardware?.recommended_model_id === p.id;
            return (
              <div
                key={p.id}
                className={`settings-row model-tier-row ${isSelected ? "selected" : ""}`}
                onClick={() => {
                  if (!installing && settings.model_id !== p.id) {
                    onUpdateSettings({ ...settings, model_id: p.id });
                  }
                }}
              >
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div className="model-tier-head">
                    <span className="settings-row-title">{p.name}</span>
                    <span className="tier-badge">{p.tier_badge}</span>
                    {isRec && (
                      <span className="tier-badge recommended">Recommended</span>
                    )}
                    <span className="tier-size">{p.size_label}</span>
                  </div>
                  <div className="settings-row-sub">{p.description}</div>
                </div>
                {isSelected && (
                  <Check size={13} color="var(--green)" style={{ flexShrink: 0 }} />
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="onboarding-section">
        <div className="onboarding-label">2. Global snip hotkey & capture flow</div>
        <div className="settings-card-group">
          <div className="settings-row">
            <div>
              <div className="settings-row-title">Snip shortcut</div>
              <div className="preset-chip-row">
                {shortcutPresets.map((sp) => (
                  <button
                    key={sp.value}
                    type="button"
                    className={`preset-chip ${settings.shortcut === sp.value ? "active" : ""}`}
                    onClick={() =>
                      onUpdateSettings({ ...settings, shortcut: sp.value })
                    }
                  >
                    {sp.label}
                  </button>
                ))}
              </div>
            </div>
            <ShortcutRecorder
              value={settings.shortcut}
              isGlobal
              onChange={(v) => onUpdateSettings({ ...settings, shortcut: v })}
            />
          </div>

          <div className="settings-row">
            <div>
              <div className="settings-row-title">
                Silent snip-to-copy (HUD pill only)
              </div>
              <div className="settings-row-sub">
                Copies LaTeX quietly and notifies with top HUD pill.
              </div>
            </div>
            <label className="apple-switch">
              <input
                type="checkbox"
                checked={!settings.focus_on_snip}
                onChange={(e) =>
                  onUpdateSettings({
                    ...settings,
                    focus_on_snip: !e.target.checked,
                  })
                }
              />
              <span className="apple-switch-track" />
            </label>
          </div>
        </div>
      </div>

      <div className="onboarding-footer">
        {installing && installProgress ? (
          <div style={{ flex: 1 }}>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                fontSize: 11,
                marginBottom: 6,
                color: "var(--ink-2)",
              }}
            >
              <span>{installProgress.step}</span>
              <span style={{ fontFamily: "var(--mono)" }}>
                {installProgress.detail}
              </span>
            </div>
            <div className="progress-track">
              <div
                className="progress-fill"
                style={{
                  width: `${Math.round(installProgress.progress * 100)}%`,
                }}
              />
            </div>
          </div>
        ) : (
          <button
            className="mini-text-btn"
            onClick={onUseExternalApi}
            type="button"
          >
            Use external API instead
          </button>
        )}

        {installing ? (
          <button
            className="wash-pill"
            onClick={onCancelInstall}
            type="button"
          >
            <X size={12} />
            <span>Cancel</span>
          </button>
        ) : (
          <button
            className="snip-pill"
            style={{ height: 30, padding: "0 14px", fontSize: 12 }}
            onClick={() => onInstall(settings.model_id)}
            type="button"
          >
            <Download size={12} />
            <span>
              Download & Start ({activePreset?.size_label ?? "1.35 GB"})
            </span>
          </button>
        )}
      </div>
    </main>
  );
}
