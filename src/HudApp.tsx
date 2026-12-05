import { useCallback, useEffect, useRef, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import { playErrorThud, playOcrSuccessChime } from "./lib/sound";

interface HudNotificationPayload {
  title: string;
  detail: string;
  elapsed_ms: number;
  is_error: boolean;
  play_sound: boolean;
}

export function HudApp() {
  const [payload, setPayload] = useState<HudNotificationPayload | null>(null);
  const [visible, setVisible] = useState(false);
  const [animKey, setAnimKey] = useState(0);
  const hideTimer = useRef<number | null>(null);
  const closeTimer = useRef<number | null>(null);

  const triggerHud = useCallback((next: HudNotificationPayload) => {
    if (hideTimer.current) window.clearTimeout(hideTimer.current);
    if (closeTimer.current) window.clearTimeout(closeTimer.current);

    setPayload(next);
    setAnimKey((k) => k + 1);
    setVisible(true);

    if (next.play_sound) {
      if (next.is_error) {
        playErrorThud();
      } else {
        playOcrSuccessChime();
      }
    }

    hideTimer.current = window.setTimeout(() => {
      setVisible(false);
      closeTimer.current = window.setTimeout(() => {
        void invoke("hide_hud");
      }, 320);
    }, 2100);
  }, []);

  useEffect(() => {
    void invoke<HudNotificationPayload | null>("get_pending_hud").then((res) => {
      if (res) triggerHud(res);
    });

    let unlisten: (() => void) | undefined;
    void listen<HudNotificationPayload>("hud-notify", (ev) => {
      triggerHud(ev.payload);
    }).then((fn) => {
      unlisten = fn;
    });

    return () => {
      if (hideTimer.current) window.clearTimeout(hideTimer.current);
      if (closeTimer.current) window.clearTimeout(closeTimer.current);
      unlisten?.();
    };
  }, [triggerHud]);

  if (!payload) return null;

  return (
    <div className="hud-window-stage">
      <div
        key={animKey}
        className={`floating-hud-pill ${visible ? "visible" : "hiding"} ${payload.is_error ? "is-error" : ""}`}
      >
        <div className="floating-hud-icon">
          {payload.is_error ? (
            <span className="floating-hud-err-dot" />
          ) : (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none">
              <circle
                cx="8"
                cy="8"
                r="7"
                fill="rgba(48, 209, 88, 0.16)"
              />
              <path
                className="hud-check-path"
                d="M4.8 8.2L7 10.4L11.4 5.8"
                stroke="#30d158"
                strokeWidth="1.75"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          )}
        </div>

        <div className="floating-hud-copy">
          <div className="floating-hud-top">
            <span className="floating-hud-title">{payload.title}</span>
            {payload.elapsed_ms > 0 && (
              <span className="floating-hud-ms">{payload.elapsed_ms}ms</span>
            )}
          </div>
          {payload.detail && (
            <div className="floating-hud-detail">{payload.detail}</div>
          )}
        </div>
      </div>
    </div>
  );
}
