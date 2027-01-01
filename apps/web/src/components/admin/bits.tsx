/** Small presentational pieces shared by AltasGoods Control pages. No hooks, so they render in server and client components alike. */
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Mono identifier, optionally linked. */
export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("font-mono text-[13px] text-ink-800", className)}>{children}</span>;
}
