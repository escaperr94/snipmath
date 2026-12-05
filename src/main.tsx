import React from "react";
import ReactDOM from "react-dom/client";
import "katex/dist/katex.min.css";
import "./styles/tokens.css";
import "./styles/app.css";
import { getCurrentWebviewWindow } from "@tauri-apps/api/webviewWindow";
import { App } from "./App";
import { HudApp } from "./HudApp";
import { OverlayApp } from "./OverlayApp";

let windowLabel = "main";
try {
  windowLabel = getCurrentWebviewWindow().label;
} catch {
  // Fallback for plain browser preview
}
const params = new URLSearchParams(window.location.search);
const isOverlay = windowLabel === "overlay" || params.get("overlay") === "1";
const isHud = windowLabel === "hud" || params.get("hud") === "1";

if (isHud) {
  document.documentElement.classList.add("hud-mode");
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    {isOverlay ? <OverlayApp /> : isHud ? <HudApp /> : <App />}
  </React.StrictMode>
);
