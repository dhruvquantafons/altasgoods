"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { House, LayoutGrid, Search, ShoppingCart, UserRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { useCart } from "./cart-context";

/** Puts the cursor in the header's search box. It has to happen inside the tap, or phones keep the keyboard closed. */
function focusSearch() {
  const box = [...document.querySelectorAll<HTMLInputElement>('header input[type="search"], header input[role="combobox"]')].find((el) => el.offsetParent);
  box?.focus();
}

/**
 * The phone's main navigation, in reach of a thumb. A product page and a
 * filled cart have their own bar there, with the button that matters most.
 */
export function PhoneTabBar({ signedIn, menuOpen, onMenu }: { signedIn: boolean; menuOpen: boolean; onMenu: () => void }) {
  const pathname = usePathname();
  const { count } = useCart();
  if (pathname.startsWith("/p/") || (pathname === "/cart" && count > 0)) return null;

  const item = (active: boolean) =>
    cn(
      "relative flex h-14 w-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-[color,scale] duration-150 active:scale-90",
      "before:absolute before:top-0 before:h-0.5 before:w-8 before:rounded-full before:bg-accent-400 before:transition-[scale,opacity] before:duration-300",
      active ? "text-ink-900 before:scale-x-100" : "text-ink-500 before:scale-x-0 before:opacity-0",
    );
  const shopping = /^\/(c|s|deals)(\/|$)/.test(pathname);
  const account = /^\/(account|login)(\/|$)/.test(pathname);

  return (
    <nav aria-label="Main" className="phone-tabs glass fixed inset-x-0 bottom-0 z-40 border-x-0 border-b-0 pb-[env(safe-area-inset-bottom)] lg:hidden">
      <ul className="mx-auto grid max-w-xl grid-cols-5">
        <li>
          <Link href="/" aria-current={pathname === "/" ? "page" : undefined} className={item(pathname === "/")}>
            <House size={21} strokeWidth={1.8} aria-hidden="true" />
            Home
          </Link>
        </li>
        <li>
          <button type="button" aria-haspopup="dialog" aria-expanded={menuOpen} onClick={onMenu} className={item(shopping)}>
            <LayoutGrid size={21} strokeWidth={1.8} aria-hidden="true" />
            Categories
          </button>
        </li>
        <li>
          <button type="button" onClick={focusSearch} className={item(false)}>
            <Search size={21} strokeWidth={1.8} aria-hidden="true" />
            Search
          </button>
        </li>
        <li>
          <Link href="/cart" aria-current={pathname === "/cart" ? "page" : undefined} className={item(pathname === "/cart")}>
            <span className="relative">
              <ShoppingCart size={21} strokeWidth={1.8} aria-hidden="true" />
              {count > 0 && (
                <span key={count} aria-hidden="true" className="absolute -top-2 left-3 flex h-[18px] min-w-[18px] animate-fade-in items-center justify-center rounded-full bg-brand-600 px-1 text-[11px] leading-none font-semibold text-white tabular-nums">
                  {count > 99 ? "99+" : count}
                </span>
              )}
            </span>
            Cart
            {count > 0 && <span className="sr-only">, {count} item{count === 1 ? "" : "s"}</span>}
          </Link>
        </li>
        <li>
          <Link href={signedIn ? "/account" : "/login"} aria-current={account ? "page" : undefined} className={item(account)}>
            <UserRound size={21} strokeWidth={1.8} aria-hidden="true" />
            {signedIn ? "Account" : "Sign in"}
          </Link>
        </li>
      </ul>
    </nav>
  );
}

/** Category shortcuts under the phone header, on the pages people browse from. */
export function CategoryChips({ categories }: { categories: { slug: string; name: string }[] }) {
  const pathname = usePathname();
  if (!/^\/(c\/.*|s|deals)?$/.test(pathname)) return null;
  const chip = (on: boolean, off: string) => cn("flex h-9 items-center rounded-full px-3.5 text-[13px] transition-[scale] duration-150 active:scale-95", on ? "bg-brand-600 font-semibold text-white" : off);
  return (
    <nav aria-label="Categories" className="lg:hidden">
      <ul className="flex gap-2 overflow-x-auto px-4 pt-3 pb-1 scrollbar-none sm:px-6">
        <li className="shrink-0">
          <Link href="/deals" aria-current={pathname === "/deals" ? "page" : undefined} className={chip(pathname === "/deals", "bg-accent-50 font-semibold text-accent-900 ring-1 ring-accent-100 ring-inset")}>
            Deals
          </Link>
        </li>
        {categories.map((c) => {
          const on = pathname === `/c/${c.slug}`;
          return (
            <li key={c.slug} className="shrink-0">
              <Link href={`/c/${c.slug}`} aria-current={on ? "page" : undefined} className={chip(on, "border border-line bg-surface font-medium text-ink-700")}>
                {c.name}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
