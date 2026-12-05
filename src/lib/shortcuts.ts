export function isMacOs(): boolean {
  if (typeof navigator === "undefined") return false;
  return /Mac|iPhone|iPad|iPod/i.test(navigator.platform || navigator.userAgent);
}

const KEY_SYMBOL_MAP: Record<string, string> = {
  Enter: "↩",
  Space: "Space",
  Escape: "Esc",
  Backspace: "⌫",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
};

export function formatShortcutForDisplay(shortcut: string): string {
  const clean = shortcut.trim();
  if (!clean) return "None";
  const mac = isMacOs();
  const parts = clean.split("+").map((p) => p.trim()).filter(Boolean);
  const formatted = parts.map((part) => {
    const lower = part.toLowerCase();
    if (lower === "commandorcontrol" || lower === "mod" || lower === "super" || lower === "meta" || lower === "cmd") {
      return mac ? "⌘" : "Ctrl";
    }
    if (lower === "alt" || lower === "option") {
      return mac ? "⌥" : "Alt";
    }
    if (lower === "shift") {
      return mac ? "⇧" : "Shift";
    }
    if (lower === "control" || lower === "ctrl") {
      return mac ? "⌃" : "Ctrl";
    }
    if (mac && KEY_SYMBOL_MAP[part]) {
      return KEY_SYMBOL_MAP[part];
    }
    return part.length === 1 ? part.toUpperCase() : part;
  });
  return mac ? formatted.join("") : formatted.join("+");
}

const MODIFIER_KEYS = new Set([
  "Shift",
  "Control",
  "Alt",
  "Meta",
  "OS",
  "CapsLock",
  "NumLock",
  "ScrollLock",
  "Fn",
]);

function normalizeKeyFromEvent(e: KeyboardEvent): string | null {
  if (MODIFIER_KEYS.has(e.key)) return null;

  if (e.code === "Space") return "Space";
  if (e.key === "Enter") return "Enter";
  if (e.key === "Tab") return "Tab";
  if (e.code.startsWith("Key")) return e.code.slice(3).toUpperCase();
  if (e.code.startsWith("Digit")) return e.code.slice(5);
  if (/^F\d{1,2}$/.test(e.key)) return e.key;

  switch (e.code) {
    case "BracketLeft":
      return "[";
    case "BracketRight":
      return "]";
    case "Backslash":
      return "\\";
    case "Slash":
      return "/";
    case "Semicolon":
      return ";";
    case "Quote":
      return "'";
    case "Comma":
      return ",";
    case "Period":
      return ".";
    case "Minus":
      return "-";
    case "Equal":
      return "=";
    case "Backquote":
      return "`";
    default:
      break;
  }

  if (e.key.length === 1) return e.key.toUpperCase();
  if (e.key.startsWith("Arrow")) return e.key;
  return null;
}

export function eventToShortcutString(
  e: KeyboardEvent,
  mode: "global" | "inApp"
): string | null {
  const key = normalizeKeyFromEvent(e);
  if (!key) return null;

  const hasPrimary = e.metaKey || e.ctrlKey;
  if (!hasPrimary && !e.altKey) {
    return null;
  }

  const mods: string[] = [];
  if (hasPrimary) {
    mods.push(mode === "global" ? "CommandOrControl" : "Mod");
  }
  if (e.altKey) {
    mods.push("Alt");
  }
  if (e.shiftKey) {
    mods.push("Shift");
  }

  return [...mods, key].join("+");
}

export function matchesShortcut(e: KeyboardEvent, shortcut: string): boolean {
  const clean = shortcut.trim();
  if (!clean) return false;

  const parts = clean.split("+").map((p) => p.trim());
  let needMod = false;
  let needAlt = false;
  let needShift = false;
  let targetKey = "";

  for (const part of parts) {
    const lower = part.toLowerCase();
    if (lower === "mod" || lower === "commandorcontrol" || lower === "meta" || lower === "cmd" || lower === "super") {
      needMod = true;
    } else if (lower === "alt" || lower === "option") {
      needAlt = true;
    } else if (lower === "shift") {
      needShift = true;
    } else {
      targetKey = part;
    }
  }

  const hasMod = e.metaKey || e.ctrlKey;
  if (hasMod !== needMod || e.altKey !== needAlt || e.shiftKey !== needShift) {
    return false;
  }

  const eventKey = normalizeKeyFromEvent(e);
  if (!eventKey) return false;
  return eventKey.toLowerCase() === targetKey.toLowerCase();
}
