"use client";

import Image from "next/image";
import Link from "next/link";
import { useState } from "react";
import { Plus, ShoppingCart } from "lucide-react";
import { cn, formatINR } from "@/lib/utils";
import { useCart } from "./cart-context";

/* ----------------------- Frequently bought together ---------------------- */

export interface FbtItem {
  id: string;
  slug: string;
  title: string;
  image: string;
  price: number;
  mrp: number;
  inStock: boolean;
}

/** Opt-in bundle: add-ons start unticked, nothing is added without a tap. */
export function FrequentlyBoughtTogether({ items }: { items: FbtItem[] }) {
  const [picked, setPicked] = useState<Record<string, boolean>>({});
  const { add, notify } = useCart();
  const [main, ...addons] = items;
  if (!main) return null;
  const chosen = [main, ...addons.filter((a) => picked[a.id])];
  const total = chosen.reduce((s, x) => s + x.price, 0);
  const mrp = chosen.reduce((s, x) => s + x.mrp, 0);

  return (
    <div className="grid gap-6 rounded-2xl border border-line p-5 lg:grid-cols-[1fr_300px] lg:items-center lg:p-6">
      <ul className="flex flex-col gap-3 sm:flex-row sm:items-stretch sm:gap-2">
        {items.map((it, i) => {
          const isMain = i === 0;
          const on = isMain || !!picked[it.id];
          return (
            <li key={it.id} className="flex items-center gap-2 sm:flex-1 sm:flex-col sm:items-stretch">
              {i > 0 && (
                <span className="hidden size-7 shrink-0 items-center justify-center self-center rounded-full bg-ink-100 text-ink-500 sm:-mx-1 sm:my-0 sm:flex" aria-hidden="true">
                  <Plus size={14} />
                </span>
              )}
              <label
                className={cn(
                  "flex flex-1 cursor-pointer gap-3 rounded-xl border p-3 transition-colors sm:flex-col",
                  on ? "border-brand-300 bg-brand-50/40" : "border-line hover:border-line-strong",
                  isMain && "cursor-default",
                )}
              >
                <span className="relative size-20 shrink-0 overflow-hidden rounded-lg bg-ink-50 sm:aspect-square sm:size-auto sm:w-full">
                  <Image src={it.image} alt="" fill sizes="160px" className="object-cover" />
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-start gap-2">
                    <input
                      type="checkbox"
                      checked={on}
                      disabled={isMain || !it.inStock}
                      onChange={() => setPicked((p) => ({ ...p, [it.id]: !p[it.id] }))}
                      className="mt-0.5 size-4 shrink-0 accent-brand-600"
                      aria-label={isMain ? "This item, always included" : `Add ${it.title}`}
                    />
                    <span className="line-clamp-2 text-[13px] leading-snug text-ink-800">
                      {isMain && <span className="font-semibold">This item: </span>}
                      {isMain ? (
                        it.title
                      ) : (
                        <Link href={`/p/${it.slug}`} className="hover:underline">
                          {it.title}
                        </Link>
                      )}
                    </span>
                  </span>
                  <span className="mt-1.5 pl-6 text-sm font-semibold text-ink-900 tabular-nums">{formatINR(it.price)}</span>
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      <div className="rounded-xl bg-ink-50 p-4">
        <p className="text-sm text-ink-600">
          Total for {chosen.length} item{chosen.length === 1 ? "" : "s"}
        </p>
        <p className="mt-1 flex items-baseline gap-2">
          <span className="text-2xl font-semibold tracking-tight text-ink-900 tabular-nums">{formatINR(total)}</span>
          {mrp > total && <span className="text-[13px] text-ink-500 line-through tabular-nums">{formatINR(mrp)}</span>}
        </p>
        <p className="mt-1 text-xs text-ink-500">Tick the items you want. Nothing is added unless you choose it.</p>
        <button
          type="button"
          onClick={() => {
            chosen.forEach((c) => add({ productId: c.id, silent: true }));
            notify({ message: `${chosen.length} item${chosen.length === 1 ? "" : "s"} added to your cart`, action: { label: "View cart", href: "/cart" } });
          }}
          className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 text-sm font-semibold text-white hover:bg-brand-700"
        >
          <ShoppingCart size={17} aria-hidden="true" />
          {chosen.length === 1 ? "Add this item to cart" : `Add ${chosen.length} items to cart`}
        </button>
      </div>
    </div>
  );
}
