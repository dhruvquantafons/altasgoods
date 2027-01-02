"use client";

import { useRef, type PointerEvent } from "react";
import { cn } from "@/lib/utils";

/**
 * The grip at the top of a phone sheet. Dragging it pulls the sheet (the
 * nearest [data-sheet]) down; far or fast enough closes it, otherwise it
 * springs back. The sheet keeps its own close button for everyone else.
 */
export function SheetHandle({ onClose, className }: { onClose: () => void; className?: string }) {
  const drag = useRef<{ y: number; at: number; sheet: HTMLElement } | null>(null);

  const start = (e: PointerEvent<HTMLDivElement>) => {
    const sheet = e.currentTarget.closest<HTMLElement>("[data-sheet]");
    if (!sheet) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    sheet.style.transition = "none";
    drag.current = { y: e.clientY, at: e.timeStamp, sheet };
  };
  const move = (e: PointerEvent) => {
    const d = drag.current;
    if (d) d.sheet.style.translate = `0 ${Math.max(0, e.clientY - d.y)}px`;
  };
  const end = (e: PointerEvent, cancelled = false) => {
    const d = drag.current;
    if (!d) return;
    drag.current = null;
    const pulled = e.clientY - d.y;
    if (!cancelled && (pulled > 110 || (pulled > 30 && pulled / (e.timeStamp - d.at) > 0.6))) return onClose();
    d.sheet.style.transition = "translate 260ms cubic-bezier(0.2, 0.8, 0.2, 1)";
    d.sheet.style.translate = "";
  };

  return (
    <div
      aria-hidden="true"
      data-sheet-handle
      onPointerDown={start}
      onPointerMove={move}
      onPointerUp={end}
      onPointerCancel={(e) => end(e, true)}
      className={cn("flex h-6 shrink-0 cursor-grab touch-none items-center justify-center", className)}
    >
      <span className="h-1 w-10 rounded-full bg-ink-300" />
    </div>
  );
}
