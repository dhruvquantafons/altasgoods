import { useEffect, useRef, type RefObject } from "react";

/**
 * For a side menu: put the ref on the highlight of the open page's link, and it
 * slides there from the link of the page you left.
 */
export function useSlidingMarker(pathname: string): RefObject<HTMLSpanElement | null> {
  const marker = useRef<HTMLSpanElement>(null);
  const lastTop = useRef<number | null>(null);
  useEffect(() => {
    const el = marker.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top - el.closest("nav")!.getBoundingClientRect().top;
    const from = lastTop.current;
    lastTop.current = top;
    if (from === null || from === top || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    el.animate([{ transform: `translateY(${from - top}px)` }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)" });
  }, [pathname]);
  return marker;
}
