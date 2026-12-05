import { useEffect, useRef, useState } from "react";
import type { ScreenSnapshot } from "../types";

interface RegionCropperProps {
  snapshot: ScreenSnapshot;
  onConfirm: (rect: { x: number; y: number; width: number; height: number }) => void;
  onCancel: () => void;
}

export function RegionCropper({
  snapshot,
  onConfirm,
  onCancel,
}: RegionCropperProps) {
  const [start, setStart] = useState<{ x: number; y: number } | null>(null);
  const [current, setCurrent] = useState<{ x: number; y: number } | null>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    overlayRef.current?.focus();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        onCancel();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onCancel]);

  const selection =
    start && current
      ? {
          left: Math.min(start.x, current.x),
          top: Math.min(start.y, current.y),
          width: Math.abs(current.x - start.x),
          height: Math.abs(current.y - start.y),
        }
      : null;

  const scaleX = snapshot.width / Math.max(window.innerWidth, 1);
  const scaleY = snapshot.height / Math.max(window.innerHeight, 1);

  const handleMouseUp = () => {
    if (!selection || selection.width < 8 || selection.height < 8) {
      setStart(null);
      setCurrent(null);
      return;
    }

    onConfirm({
      x: Math.round(selection.left * scaleX),
      y: Math.round(selection.top * scaleY),
      width: Math.round(selection.width * scaleX),
      height: Math.round(selection.height * scaleY),
    });
  };

  const pixelW = selection ? Math.round(selection.width * scaleX) : 0;
  const pixelH = selection ? Math.round(selection.height * scaleY) : 0;

  return (
    <div
      ref={overlayRef}
      className="cropper-overlay"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Escape") onCancel();
      }}
      onMouseDown={(e) => {
        if (e.button !== 0) return;
        setStart({ x: e.clientX, y: e.clientY });
        setCurrent({ x: e.clientX, y: e.clientY });
      }}
      onMouseMove={(e) => {
        if (start) setCurrent({ x: e.clientX, y: e.clientY });
      }}
      onMouseUp={handleMouseUp}
    >
      <div className="cropper-hud">Drag to capture · Esc to cancel</div>
      <img
        src={`data:image/png;base64,${snapshot.image_b64}`}
        alt="Screen snapshot"
      />
      {selection && (
        <div
          className="cropper-selection"
          style={{
            left: selection.left,
            top: selection.top,
            width: selection.width,
            height: selection.height,
          }}
        >
          {pixelW >= 8 && pixelH >= 8 && (
            <div className="cropper-dims">
              {pixelW} × {pixelH}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
