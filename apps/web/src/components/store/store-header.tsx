import Link from "next/link";
import { Suspense } from "react";
import { HelpCircle, Package } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { AccountMenu, CartButton, DeliverTo, MobileNav, SearchBox, SearchBoxFallback, WishlistLink, type StaffLink } from "./header-client";
import { MegaMenu } from "./mega-menu";
import type { AddressLite, NavCategory, Suggestion } from "./types";

export const STORE_CONTAINER = "mx-auto w-full max-w-[1400px] px-4 sm:px-6 lg:px-8";

export function StoreHeader({
  categories,
  suggestions,
  addresses,
  customer,
}: {
  categories: NavCategory[];
  suggestions: Suggestion[];
  addresses: AddressLite[];
  customer: { signedIn: boolean; firstName: string; workspaces?: StaffLink[] };
}) {
  const cats = categories.map((c) => ({ slug: c.slug, name: c.name }));
  return (
    <>
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[80] focus:rounded-lg focus:bg-white focus:px-3 focus:py-2 focus:text-sm focus:shadow-pop">
        Skip to content
      </a>

      {/* Utility bar */}
      <div className="hidden lg:block">
        <div className={`${STORE_CONTAINER} flex h-10 items-center justify-between`}>
          <DeliverTo addresses={addresses} name={customer.firstName} />
          <nav aria-label="Utility" className="flex items-center gap-1 text-[13px] text-ink-600">
            <Link href="/help" className="flex h-7 items-center gap-1.5 rounded-md px-2 transition-colors hover:bg-ink-100 hover:text-ink-900">
              <HelpCircle size={14} strokeWidth={1.9} aria-hidden="true" />
              Help
            </Link>
          </nav>
        </div>
      </div>

      {/* Main bar: sticks to the top on phones, floats as a glass bar on desktop */}
      <header className="glass-bar sticky top-0 z-40 lg:top-3 lg:mx-auto lg:w-[calc(100%-4rem)] lg:max-w-[1336px] lg:rounded-[22px]">
        <div className="flex h-14 items-center gap-2 px-4 sm:px-6 lg:h-16 lg:gap-6 lg:pr-4 lg:pl-5">
          <MobileNav categories={categories} customer={customer} />
          <Logo className="shrink-0" />
          <Suspense fallback={<SearchBoxFallback categories={cats} className="hidden max-w-3xl flex-1 lg:block" />}>
            <SearchBox categories={cats} suggestions={suggestions} className="hidden max-w-3xl flex-1 lg:block" />
          </Suspense>
          <div className="ml-auto flex items-center gap-0.5 lg:ml-0">
            <AccountMenu customer={customer} />
            <Link href="/account/orders" className="hidden h-11 items-center gap-2 rounded-lg px-2.5 text-sm font-medium text-ink-800 transition-colors hover:bg-ink-50 lg:inline-flex">
              <Package size={21} strokeWidth={1.8} aria-hidden="true" />
              <span className="hidden xl:inline">Orders</span>
              <span className="sr-only xl:hidden">Orders</span>
            </Link>
            <WishlistLink />
            <CartButton />
          </div>
        </div>
        {/* Mobile search, always visible */}
        <div className="px-4 pb-3 sm:px-6 lg:hidden">
          <Suspense fallback={<SearchBoxFallback categories={cats} />}>
            <SearchBox categories={cats} suggestions={suggestions} />
          </Suspense>
        </div>
      </header>

      {/* Mobile deliver-to line */}
      <div className="px-4 sm:px-6 lg:hidden">
        <DeliverTo addresses={addresses} name={customer.firstName} variant="line" />
      </div>

      {/* Category row with mega menu (desktop) */}
      <div className="relative z-30 hidden pt-2 lg:block">
        <div className={STORE_CONTAINER}>
          <MegaMenu categories={categories} dealLabel="Big Days deals" />
        </div>
      </div>

      {/* Category chips (mobile) */}
      <nav aria-label="Categories" className="lg:hidden">
        <ul className="flex gap-2 overflow-x-auto px-4 pt-1 pb-2.5 scrollbar-none sm:px-6">
          <li className="shrink-0">
            <Link href="/deals" className="flex h-8 items-center rounded-full bg-accent-50 px-3.5 text-[13px] font-semibold text-accent-900 ring-1 ring-accent-100 ring-inset">
              Deals
            </Link>
          </li>
          {categories.map((c) => (
            <li key={c.slug} className="shrink-0">
              <Link href={`/c/${c.slug}`} className="flex h-8 items-center rounded-full border border-line bg-surface px-3.5 text-[13px] font-medium text-ink-700">
                {c.name}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}
