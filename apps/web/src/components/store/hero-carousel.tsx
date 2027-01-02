"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { cn } from "@/lib/utils";

export interface HeroSlideData {
  id: string;
  image: string;
  alt: string;
  eyebrow: string;
  title: string;
  body: string;
  cta: string;
  href: string;
  align: "left" | "right";
  theme: "dark" | "light";
  position?: string;
}

const INTERVAL = 6000;
const REDUCED_MOTION = "(prefers-reduced-motion: reduce)";

const subscribeMotion = (cb: () => void) => {
  const mq = window.matchMedia(REDUCED_MOTION);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};

/**
 * Accessible hero carousel: live text beside a photo that fades into a
 * ribbon of light, and 6 s slides that keep
 * rotating like a marketplace banner. Arrows and dots restart the timer;
 * only the visible pause control (WCAG 2.2.2) or keyboard focus inside the
 * banner holds it. With reduced motion it starts paused and the play button
 * starts it.
 */
export function HeroCarousel({ slides }: { slides: HeroSlideData[] }) {
  const [index, setIndex] = useState(0);
  // "auto" follows the reduced motion setting; the button sets an explicit choice
  const [mode, setMode] = useState<"auto" | "playing" | "paused">("auto");
  const [keyboardHeld, setKeyboardHeld] = useState(false);
  const [round, setRound] = useState(0);
  const section = useRef<HTMLElement>(null);
  const reduced = useSyncExternalStore(
    subscribeMotion,
    () => window.matchMedia(REDUCED_MOTION).matches,
    () => false,
  );
  const playing = mode === "playing" || (mode === "auto" && !reduced);
  const running = playing && !keyboardHeld && slides.length > 1;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setIndex((i) => (i + 1) % slides.length), INTERVAL);
    return () => clearInterval(t);
  }, [running, slides.length, round]);

  const goTo = (i: number) => {
    setIndex((i + slides.length) % slides.length);
    // restart the full interval for the slide the shopper picked
    setRound((r) => r + 1);
  };

  return (
    <section
      ref={section}
      aria-roledescription="carousel"
      aria-label="Featured offers"
      className="relative isolate overflow-hidden rounded-[28px] bg-ink-950 ring-1 ring-line"
      onFocusCapture={(e) => {
        if ((e.target as HTMLElement).matches(":focus-visible")) setKeyboardHeld(true);
      }}
      onBlurCapture={(e) => {
        if (!section.current?.contains(e.relatedTarget as Node | null)) setKeyboardHeld(false);
      }}
    >
      <div className="relative h-[560px] sm:h-[460px] lg:h-[580px]">
        {slides.map((s, i) => {
          const active = i === index;
          const left = s.align === "left";
          return (
            <div
              key={s.id}
              role="group"
              aria-roledescription="slide"
              aria-label={`${i + 1} of ${slides.length}: ${s.title}`}
              aria-hidden={!active}
              inert={!active}
              className={cn("absolute inset-0 transition-[opacity,visibility] duration-700 ease-out", active ? "z-10 opacity-100" : "invisible z-0 opacity-0")}
            >
              {/* the photo fades into the light on the side the text is on, and downwards on phones */}
              <div
                className={cn(
                  "absolute inset-x-0 top-0 h-[62%] [mask-image:linear-gradient(to_bottom,#000_45%,transparent)] sm:h-full sm:w-[68%]",
                  left
                    ? "sm:left-auto sm:[mask-image:linear-gradient(to_left,#000_48%,transparent)]"
                    : "sm:right-auto sm:[mask-image:linear-gradient(to_right,#000_48%,transparent)]",
                )}
              >
                <Image
                  src={s.image}
                  alt={s.alt}
                  fill
                  loading={i === 0 ? "eager" : "lazy"}
                  fetchPriority={i === 0 ? "high" : undefined}
                  sizes="(min-width: 1400px) 920px, (min-width: 640px) 68vw, 100vw"
                  className={cn("object-cover transition-transform duration-[7000ms] ease-linear", active ? "scale-[1.06]" : "scale-100")}
                  style={{ objectPosition: s.position ?? "center" }}
                />
              </div>
              {/* keeps the text readable over the ribbon and over any photo */}
              <div
                aria-hidden="true"
                className={cn(
                  "absolute inset-0 bg-gradient-to-t from-ink-950 from-25% via-ink-950/70 via-50% to-transparent",
                  left ? "sm:bg-gradient-to-r" : "sm:bg-gradient-to-l",
                  "sm:from-ink-950/85 sm:from-10% sm:via-ink-950/50 sm:to-75%",
                )}
              />
              {/* the ribbon of light, added to the photo like a projector beam, under the text */}
              <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden mix-blend-screen">
                <div data-drift="0.12" className="absolute inset-0">
                  <div className="ribbon absolute top-[78%] left-[-20%] h-[34%] w-[140%] opacity-90 sm:top-[70%] sm:h-[40%]" />
                </div>
              </div>
              <div className={cn("relative flex h-full items-end p-6 pb-20 sm:items-center sm:p-10 lg:p-16", !left && "sm:justify-end")}>
                <div className="max-w-md lg:max-w-xl">
                  <p className="text-sm font-medium text-accent-300">{s.eyebrow}</p>
                  <h2 className="mt-3 text-[40px] leading-[1.02] font-medium tracking-[-0.045em] text-balance text-white sm:text-5xl lg:text-[72px]">{s.title}</h2>
                  <p className="mt-4 max-w-md text-[15px] leading-relaxed text-white/80 lg:text-[17px]">{s.body}</p>
                  <Link
                    href={s.href}
                    tabIndex={active ? 0 : -1}
                    className="group/cta mt-7 inline-flex h-12 items-center gap-2 rounded-full bg-veil px-6 text-[15px] font-semibold text-ink-950 transition-transform duration-300 hover:scale-[1.04] active:scale-[0.98]"
                  >
                    {s.cta}
                    <ArrowRight size={17} className="transition-transform duration-300 group-hover/cta:translate-x-1" aria-hidden="true" />
                  </Link>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* a single slide has nothing to rotate to */}
      {slides.length > 1 && (
        <div className="absolute right-4 bottom-4 z-20 flex items-center gap-1 glass rounded-full p-1 sm:right-6 sm:bottom-6">
          <button
            type="button"
            onClick={() => setMode(playing ? "paused" : "playing")}
            aria-label={playing ? "Pause slideshow" : "Play slideshow"}
            className="flex size-8 pointer-coarse:size-11 items-center justify-center rounded-full text-white/85 hover:bg-veil/15"
          >
            {playing ? <Pause size={14} fill="currentColor" aria-hidden="true" /> : <Play size={14} fill="currentColor" aria-hidden="true" />}
          </button>
          <button
            type="button"
            onClick={() => goTo(index - 1)}
            aria-label="Previous slide"
            className="flex size-8 pointer-coarse:size-11 items-center justify-center rounded-full text-white/85 hover:bg-veil/15"
          >
            <ChevronLeft size={17} aria-hidden="true" />
          </button>
          <div className="flex items-center gap-1.5 px-1" role="group" aria-label="Choose slide">
            {slides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                onClick={() => goTo(i)}
                aria-label={`Show slide ${i + 1}: ${s.title}`}
                aria-current={i === index ? "true" : undefined}
                className="flex h-6 pointer-coarse:h-11 items-center"
              >
                {i === index ? (
                  <span className="relative block h-1.5 w-6 overflow-hidden rounded-full bg-veil/30">
                    {/* fills over the slide's time while the banner rotates */}
                    <span
                      key={`${index}-${round}-${running}`}
                      className="absolute inset-0 origin-left rounded-full bg-veil"
                      style={running ? { animation: `hero-progress ${INTERVAL}ms linear` } : undefined}
                    />
                  </span>
                ) : (
                  <span className="block h-1.5 w-1.5 rounded-full bg-veil/40 transition-all duration-300 hover:bg-veil/70" />
                )}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={() => goTo(index + 1)}
            aria-label="Next slide"
            className="flex size-8 pointer-coarse:size-11 items-center justify-center rounded-full text-white/85 hover:bg-veil/15"
          >
            <ChevronRight size={17} aria-hidden="true" />
          </button>
        </div>
      )}
    </section>
  );
}
