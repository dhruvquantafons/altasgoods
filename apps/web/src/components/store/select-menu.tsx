"use client";

import { Check } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";

interface OpenMenu {
  options: { label: string; disabled: boolean }[];
  chosen: number;
  label: string;
  /** Where the list goes, in viewport pixels; above the field when there is more room there */
  place: { left: number; width: number; maxHeight: number; top?: number; bottom?: number };
}

const GAP = 8;
const EDGE = 12;
const MAX_HEIGHT = 480;

function measure(select: HTMLSelectElement): OpenMenu["place"] {
  const box = select.getBoundingClientRect();
  const width = Math.min(Math.max(box.width, 216), window.innerWidth - EDGE * 2);
  // a field on the right of the page keeps its right edge, so the list does not stick out of the layout
  const wanted = box.left + box.width / 2 > window.innerWidth / 2 ? box.right - width : box.left;
  const left = Math.min(Math.max(wanted, EDGE), window.innerWidth - width - EDGE);
  const below = window.innerHeight - box.bottom - GAP - EDGE;
  const above = box.top - GAP - EDGE;
  return below >= Math.min(300, above)
    ? { left, width, maxHeight: Math.min(below, MAX_HEIGHT), top: box.bottom + GAP }
    : { left, width, maxHeight: Math.min(above, MAX_HEIGHT), bottom: window.innerHeight - box.top + GAP };
}

/**
 * The glass list shown for every <select> in the store. Browsers do not let a
 * page style their own list, so this opens in its place and then sets the real
 * <select>, which stays the source of truth: forms, labels, autofill and
 * onChange work as usual. Touch keeps the phone's own picker.
 *
 * Mounted once per layout. Staff screens do not mount it.
 */
export function SelectMenu() {
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const [active, setActive] = useState(-1);
  const [closing, setClosing] = useState(false);
  const [pill, setPill] = useState<{ top: number; height: number } | null>(null);
  const field = useRef<HTMLSelectElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: "", at: 0 });

  const close = useCallback((refocus = true) => {
    const select = field.current;
    if (select) delete select.dataset.menuOpen;
    if (refocus) select?.focus({ preventScroll: true });
    setClosing(true);
  }, []);

  const choose = (i: number) => {
    const select = field.current;
    if (!menu || !select || closing || !menu.options[i] || menu.options[i].disabled) return;
    close();
    if (select.selectedIndex === i) return;
    select.selectedIndex = i;
    select.dispatchEvent(new Event("input", { bubbles: true }));
    select.dispatchEvent(new Event("change", { bubbles: true }));
  };

  // open in place of the browser's list
  useEffect(() => {
    let touch = false;
    const open = (select: HTMLSelectElement) => {
      if (field.current) delete field.current.dataset.menuOpen;
      field.current = select;
      select.dataset.menuOpen = "";
      setMenu({
        options: [...select.options].map((o) => ({ label: o.label, disabled: o.disabled })),
        chosen: select.selectedIndex,
        label: select.labels?.[0]?.textContent?.trim() || select.getAttribute("aria-label") || "Options",
        place: measure(select),
      });
      setActive(select.selectedIndex);
      setClosing(false);
    };
    const target = (e: Event) => (e.target instanceof HTMLSelectElement && !e.target.disabled && !e.target.multiple ? e.target : null);
    const onPointer = (e: PointerEvent) => {
      touch = e.pointerType === "touch";
    };
    const onMouse = (e: MouseEvent) => {
      const select = target(e);
      if (!select || touch || e.button !== 0) return;
      e.preventDefault();
      // a second press on the field closes it, which the outside-press handler below has just done
      if (select.dataset.menuOpen === undefined && select.dataset.menuClosed === undefined) open(select);
      delete select.dataset.menuClosed;
    };
    const onKey = (e: KeyboardEvent) => {
      const select = target(e);
      if (!select || select.dataset.menuOpen !== undefined) return;
      if (e.key === " " || e.key === "Enter" || ((e.key === "ArrowDown" || e.key === "ArrowUp") && !e.ctrlKey && !e.metaKey)) {
        e.preventDefault();
        open(select);
      }
    };
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("mousedown", onMouse);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("mousedown", onMouse);
      document.removeEventListener("keydown", onKey);
    };
  }, []);

  // keys, presses outside and anything that moves the field
  useEffect(() => {
    if (!menu || closing) return;
    const { options } = menu;
    const select = field.current;
    const step = (from: number, by: 1 | -1) => {
      for (let i = from + by; i >= 0 && i < options.length; i += by) if (!options[i]!.disabled) return i;
      return from;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab") return close();
      // the list owns the keyboard while it is open: Escape must not also close a dialog behind it
      e.stopPropagation();
      if (e.key === "Escape") close();
      else if (e.key === "Enter" || e.key === " ") list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.click();
      else if (e.key === "ArrowDown") setActive(step(active, 1));
      else if (e.key === "ArrowUp") setActive(step(active, -1));
      else if (e.key === "Home") setActive(step(-1, 1));
      else if (e.key === "End") setActive(step(options.length, -1));
      else if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const t = typed.current;
        t.text = (e.timeStamp - t.at < 700 ? t.text : "") + e.key.toLowerCase();
        t.at = e.timeStamp;
        const hit = options.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(t.text));
        if (hit >= 0) setActive(hit);
      } else return;
      e.preventDefault();
    };
    const onPress = (e: PointerEvent) => {
      if (list.current?.parentElement?.contains(e.target as Node)) return;
      if (select && e.target === select) select.dataset.menuClosed = "";
      close(e.target === select);
    };
    // only when the field itself moved: the tail of an earlier scroll can arrive just after opening
    const top = select?.getBoundingClientRect().top ?? 0;
    const onScroll = () => {
      if (select && Math.abs(select.getBoundingClientRect().top - top) > 4) close(false);
    };
    const onResize = () => close(false);
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPress, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPress, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [menu, closing, active, close]);

  useEffect(() => {
    if (menu) list.current?.focus({ preventScroll: true });
  }, [menu]);

  // the highlight glides to the active row
  useLayoutEffect(() => {
    const row = list.current?.querySelector<HTMLElement>(`[data-index="${active}"]`);
    setPill(row ? { top: row.offsetTop, height: row.offsetHeight } : null);
    row?.scrollIntoView({ block: "nearest" });
  }, [menu, active]);

  if (!menu) return null;
  const { place } = menu;
  return createPortal(
    <div
      className={cn("shadow-pop fixed z-[90] overflow-hidden rounded-2xl border", closing ? "select-menu-out" : "select-menu-in")}
      style={{ left: place.left, width: place.width, top: place.top, bottom: place.bottom, transformOrigin: place.top === undefined ? "bottom" : "top" }}
      onAnimationEnd={(e) => {
        if (closing && e.target === e.currentTarget) setMenu(null);
      }}
    >
      <ul
        ref={list}
        role="listbox"
        aria-label={menu.label}
        aria-activedescendant={active >= 0 ? `select-menu-${active}` : undefined}
        tabIndex={-1}
        className="relative overflow-y-auto overscroll-contain p-1.5 outline-none scrollbar-thin"
        style={{ maxHeight: place.maxHeight }}
      >
        {pill && (
          <li
            role="presentation"
            className="pointer-events-none absolute inset-x-1.5 top-0 rounded-[10px] bg-brand-600 shadow-xs transition-[translate,height] duration-200 ease-[cubic-bezier(0.2,0.8,0.2,1)]"
            style={{ translate: `0 ${pill.top}px`, height: pill.height }}
          />
        )}
        {menu.options.map((o, i) => (
          <li
            key={i}
            id={`select-menu-${i}`}
            data-index={i}
            role="option"
            aria-selected={i === menu.chosen}
            aria-disabled={o.disabled || undefined}
            onPointerMove={() => !o.disabled && active !== i && setActive(i)}
            onClick={() => choose(i)}
            className={cn(
              "select-menu-row relative flex min-h-9 cursor-pointer items-center gap-3 rounded-[10px] px-3 py-1.5 text-sm transition-[color,padding] duration-200",
              o.disabled ? "cursor-default text-ink-300" : i === active ? "pl-4 text-white" : "text-ink-700",
              i === menu.chosen && "font-semibold",
            )}
            style={{ animationDelay: `${Math.min(i, 12) * 16}ms` }}
          >
            <span className="min-w-0 flex-1">{o.label}</span>
            {i === menu.chosen && <Check size={15} strokeWidth={2.4} className="shrink-0" aria-hidden="true" />}
          </li>
        ))}
      </ul>
    </div>,
    document.body,
  );
}
