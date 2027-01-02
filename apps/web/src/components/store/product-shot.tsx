import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/**
 * The frame of a product photo that turns towards the pointer when its card
 * (.lit or .shot-card) is hovered; see "shot" in globals.css. `className` sizes
 * the frame, `frame` styles it (corners, background). Mark the picture
 * shot-photo and anything over it shot-float.
 */
export function ProductShot({ className, frame, children }: { className?: string; frame?: string; children: ReactNode }) {
  return (
    <span className={cn("relative block", className)}>
      <span className={cn("shot block overflow-hidden", frame)}>{children}</span>
    </span>
  );
}
