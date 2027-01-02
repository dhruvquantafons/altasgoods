"use client";

import { usePathname } from "next/navigation";
import { useEffect } from "react";

const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";
const RISE: Keyframe[] = [
  { opacity: 0, transform: "translateY(36px) scale(0.985)" },
  { opacity: 1, transform: "none" },
];

/**
 * Motion for the store and staff screens, in one place:
 * - blocks marked data-reveal (or the children of data-reveal="each") rise into
 *   place the first time they are scrolled to;
 * - data-drift blocks move a little slower than the page;
 * - .lit and .shot-card cards get the pointer position, for the light and the
 *   product photo that follow it: --mx and --my in pixels, --px and --py from -1 to 1.
 *
 * Only blocks still below the screen are ever hidden, and only by a running
 * script, so the page is complete without JavaScript. Nothing runs when the
 * device asks for reduced motion.
 */
export function StoreMotion() {
  const pathname = usePathname();

  useEffect(() => {
    if (window.matchMedia(REDUCED_MOTION).matches) return;
    const waiting = new Map<HTMLElement, number>();
    const running = new Set<Animation>();
    let frame = 0;
    /** Plays every waiting block whose top has come onto the screen, including any that a fast scroll has already passed. */
    const play = () => {
      frame = 0;
      for (const [el, delay] of waiting) {
        if (el.getBoundingClientRect().top > window.innerHeight * 0.94) continue;
        waiting.delete(el);
        observer.unobserve(el);
        el.style.opacity = "";
        // no forwards fill, so no stray transform is left behind
        running.add(el.animate(RISE, { duration: 750, delay, easing: "cubic-bezier(0.2, 0.8, 0.2, 1)", fill: "backwards" }));
      }
    };
    const onScroll = () => {
      if (waiting.size && !frame) frame = requestAnimationFrame(play);
    };
    // for blocks that come into view without a scroll, as when something above them closes
    const observer = new IntersectionObserver(play);

    for (const block of document.querySelectorAll<HTMLElement>("[data-reveal]")) {
      const each = block.dataset.reveal === "each";
      const items = each ? ([...block.children] as HTMLElement[]) : [block];
      items.forEach((el, i) => {
        if (el.getBoundingClientRect().top < window.innerHeight) return;
        // hidden by style, not by a paused animation: the browser keeps a layer for each of those
        el.style.opacity = "0";
        waiting.set(el, each ? (i % 6) * 70 : 0);
        observer.observe(el);
      });
    }

    const showAll = () => {
      for (const el of waiting.keys()) el.style.opacity = "";
      for (const animation of running) animation.cancel();
      waiting.clear();
      observer.disconnect();
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("beforeprint", showAll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("beforeprint", showAll);
      showAll();
    };
  }, [pathname]);

  useEffect(() => {
    if (window.matchMedia(REDUCED_MOTION).matches) return;
    let frame = 0;
    const drift = () => {
      frame = 0;
      for (const el of document.querySelectorAll<HTMLElement>("[data-drift]")) el.style.translate = `0 ${Math.round(window.scrollY * Number(el.dataset.drift))}px`;
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(drift);
    };
    const onPointer = (e: PointerEvent) => {
      const card = e.target instanceof Element ? e.target.closest<HTMLElement>(".lit, .shot-card") : null;
      if (!card) return;
      const box = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${Math.round(e.clientX - box.left)}px`);
      card.style.setProperty("--my", `${Math.round(e.clientY - box.top)}px`);
      card.style.setProperty("--px", (((e.clientX - box.left) / box.width) * 2 - 1).toFixed(2));
      card.style.setProperty("--py", (((e.clientY - box.top) / box.height) * 2 - 1).toFixed(2));
    };
    const onTouch = () => {};
    window.addEventListener("scroll", onScroll, { passive: true });
    document.addEventListener("pointermove", onPointer, { passive: true });
    // iPhones show a pressed state (:active) only on pages that listen for touches
    document.addEventListener("touchstart", onTouch, { passive: true });
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      document.removeEventListener("pointermove", onPointer);
      document.removeEventListener("touchstart", onTouch);
    };
  }, []);

  return null;
}

/** The light behind every staff page: a pale sky, blue on one side and marigold on the other. */
export function DaylightBackdrop() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 bg-[radial-gradient(50%_60%_at_0%_0%,rgb(74_128_255/0.3),transparent),radial-gradient(42%_50%_at_100%_8%,rgb(255_190_92/0.3),transparent),radial-gradient(55%_60%_at_80%_100%,rgb(108_152_255/0.24),transparent)]"
    />
  );
}

/** The light behind every store page: dim, fixed, and never in the way of text. */
export function StoreBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
      <div className="ribbon absolute -top-[22rem] left-[-15%] h-[30rem] w-[130%] opacity-30" />
      <div className="absolute inset-x-0 bottom-0 h-2/3 bg-[radial-gradient(60%_80%_at_15%_100%,rgb(35_88_224/0.2),transparent),radial-gradient(45%_60%_at_95%_90%,rgb(255_179_48/0.08),transparent)]" />
    </div>
  );
}
