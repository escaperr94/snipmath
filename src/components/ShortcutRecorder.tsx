import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import {
  eventToShortcutString,
  formatShortcutForDisplay,
} from "../lib/shortcuts";

interface ShortcutRecorderProps {
  value: string;
  isGlobal?: boolean;
  allowClear?: boolean;
  onChange: (next: string) => void;
}

export function ShortcutRecorder({
  value,
  isGlobal = false,
  allowClear = false,
  onChange,
}: ShortcutRecorderProps) {
  const [recording, setRecording] = useState(false);

  useEffect(() => {
    if (!recording) return;

    if (isGlobal) {
      void invoke("pause_global_shortcuts");
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      e.preventDefault();
      e.stopPropagation();

      if (e.key === "Escape") {
        setRecording(false);
        return;
      }

      if (allowClear && (e.key === "Backspace" || e.key === "Delete")) {
        onChange("");
        setRecording(false);
        return;
      }

      const next = eventToShortcutString(e, isGlobal ? "global" : "inApp");
      if (next) {
        onChange(next);
        setRecording(false);
      }
    };

    const handleBlur = () => setRecording(false);

    window.addEventListener("keydown", handleKeyDown, true);
    window.addEventListener("blur", handleBlur);
    return () => {
      window.removeEventListener("keydown", handleKeyDown, true);
      window.removeEventListener("blur", handleBlur);
      if (isGlobal) {
        void invoke("resume_global_shortcuts");
      }
    };
  }, [allowClear, isGlobal, onChange, recording]);

  return (
    <div className="shortcut-recorder-wrap">
      <button
        type="button"
        className={`shortcut-pill ${recording ? "recording" : ""} ${!value ? "empty" : ""}`}
        onClick={() => setRecording((r) => !r)}
        title={recording ? "Press key combination (Esc to cancel)" : "Click to record shortcut"}
      >
        {recording ? "Press keys…" : formatShortcutForDisplay(value)}
      </button>
      {allowClear && value && !recording && (
        <button
          type="button"
          className="mini-icon-btn"
          onClick={() => onChange("")}
          title="Clear shortcut"
          aria-label="Clear shortcut"
        >
          ×
        </button>
      )}
    </div>
  );
}
