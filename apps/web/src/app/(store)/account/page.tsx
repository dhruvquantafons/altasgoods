import { loadAccountOrders } from "@/lib/api/account-orders";
import { loadMyReturns, toAccountReturn } from "@/lib/api/returns";
import { currentUser } from "@/lib/api/server";
import Link from "next/link";
import { ArrowRight, Heart, LifeBuoy, MapPin, Package, ShoppingBag, Undo2, UserRound } from "lucide-react";
import { dateLabel, greeting, isActive, itemState, trackIndex } from "@/components/account/lib";
import { PopularProducts } from "@/components/account/popular";
import { EmptyNote, MoreLink, Panel, TrackMeter } from "@/components/account/ui";
import { ProductImage } from "@/components/commerce/product-image";
import { StatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { IconTile } from "@/components/ui/misc";
import type { Tone } from "@/lib/status";
import { cn, formatINR, productSlug } from "@/lib/utils";

export const metadata = { title: "Overview" };

export default async function AccountOverviewPage() {
  const [user, accountOrders, accountReturns] = await Promise.all([
    currentUser(),
    loadAccountOrders(),
    loadMyReturns().then(
      (r) => r.returns.map((x) => toAccountReturn(x, "your original payment method")),
      () => [],
    ),
  ]);
  const firstName = user?.name?.trim().split(/\s+/)[0];
  const active = accountOrders.filter((o) => isActive(o.status));
  const arriving = [...active].sort((a, b) => trackIndex(b.status) - trackIndex(a.status) || +new Date(a.promisedBy) - +new Date(b.promisedBy)).slice(0, 4);
  const recent = accountOrders.filter((o) => !isActive(o.status)).slice(0, 4);
  const openReturns = accountReturns.filter((r) => !["completed", "rejected", "cancelled"].includes(r.status));

  const tiles: { label: string; value: string; hint: string; href: string; icon: typeof Package; tone: Tone }[] = [
    {
      label: "Orders",
      value: `${active.length} on the way`,
      hint: `${accountOrders.length} ${accountOrders.length === 1 ? "order" : "orders"} in all`,
      href: "/account/orders",
      icon: Package,
      tone: "brand",
    },
    { label: "Returns", value: `${openReturns.length} open`, hint: "Pickups and refunds", href: "/account/returns", icon: Undo2, tone: "info" },
  ];

  return (
    <>
      <div className="mb-6 flex flex-col gap-4 sm:mb-8 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-[22px] leading-tight font-semibold text-ink-900 sm:text-[26px]">{firstName ? `${greeting()}, ${firstName}` : greeting()}</h1>
          <p className="mt-1 text-sm text-ink-500">Your orders, money and account, all in one place.</p>
        </div>
      </div>

      <section aria-label="Account at a glance" className="mb-6 grid grid-cols-2 gap-3">
        {tiles.map((t) => (
          <Link
            key={t.label}
            href={t.href}
            className="lit group flex flex-col rounded-[var(--radius-card)] border border-line bg-surface p-4 shadow-card"
          >
            <div className="flex items-center justify-between">
              <IconTile icon={t.icon} tone={t.tone} size="sm" className="transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6" />
              <ArrowRight size={15} className="text-ink-300 transition group-hover:translate-x-1 group-hover:text-ink-600" aria-hidden="true" />
            </div>
            <p className="mt-3 text-[13px] font-medium text-ink-500">{t.label}</p>
            <p className="mt-0.5 truncate text-lg font-semibold tracking-tight text-ink-900 tabular-nums">{t.value}</p>
            <p className="mt-0.5 truncate text-xs text-ink-500">{t.hint}</p>
          </Link>
        ))}
      </section>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <div className="flex min-w-0 flex-col gap-6">
          {!accountOrders.length && (
            <Panel title="Your orders" className="flex-1">
              <EmptyNote
                icon={ShoppingBag}
                title="No orders yet"
                action={
                  <ButtonLink href="/s" size="sm">
                    Start shopping
                  </ButtonLink>
                }
              >
                Once you order something, you can track it, return it and download its invoice from here.
              </EmptyNote>
            </Panel>
          )}

          {arriving.length > 0 && (
            <Panel
              title="Arriving soon"
              description={`${active.length} ${active.length === 1 ? "order" : "orders"} on the way`}
              action={<MoreLink href="/account/orders?status=active">All active orders</MoreLink>}
              bodyClassName="px-0 pb-1 sm:px-0"
            >
              <ul className="divide-y divide-line">
                {arriving.map((o) => {
                  const first = o.items[0]!;
                  const st = itemState(o, first);
                  return (
                    <li key={o.id}>
                      <Link
                        href={`/account/orders/${o.id}`}
                        className="group flex flex-col gap-4 px-5 py-4 transition-colors hover:bg-ink-50/60 sm:flex-row sm:items-center sm:px-6"
                      >
                        <div className="flex min-w-0 flex-1 items-center gap-4">
                          <div className="relative shrink-0">
                            <ProductImage src={first.image} alt="" size={60} rounded="lg" />
                            {o.items.length > 1 && (
                              <span className="absolute -right-1.5 -bottom-1.5 rounded-full border-2 border-backdrop bg-ink-900 px-1.5 text-[10px] leading-4 font-semibold text-white">
                                +{o.items.length - 1}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                              <StatusBadge meta={st.meta} size="sm" />
                              <p className="text-[13.5px] font-semibold text-ink-900">{st.headline}</p>
                            </div>
                            <p className="mt-1 truncate text-[13px] text-ink-600 group-hover:text-ink-900">{first.title}</p>
                          </div>
                        </div>
                        <TrackMeter current={trackIndex(o.status)} className="sm:w-48 sm:shrink-0" />
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}

          {recent.length > 0 && (
            <Panel title="Recent orders" action={<MoreLink href="/account/orders">All orders</MoreLink>} bodyClassName="px-0 pb-1 sm:px-0">
              <ul className="divide-y divide-line">
                {recent.map((o) => {
                  const first = o.items[0]!;
                  const st = itemState(o, first);
                  const slug = productSlug(first.productId);
                  return (
                    <li key={o.id} className="flex items-center gap-4 px-5 py-4 sm:px-6">
                      <ProductImage src={first.image} alt="" size={52} rounded="md" />
                      <div className="min-w-0 flex-1">
                        <Link href={`/account/orders/${o.id}`} className="block truncate text-[13.5px] font-medium text-ink-900 hover:text-brand-700">
                          {first.title}
                          {o.items.length > 1 && <span className="font-normal text-ink-500"> and {o.items.length - 1} more</span>}
                        </Link>
                        <p className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-500">
                          <StatusBadge meta={st.meta} size="sm" />
                          <span>{st.headline}</span>
                        </p>
                      </div>
                      <div className="hidden shrink-0 text-right sm:block">
                        <p className="text-[13.5px] font-semibold text-ink-900 tabular-nums">{formatINR(o.total)}</p>
                        <p className="text-xs text-ink-500">{dateLabel(o.placedAt)}</p>
                      </div>
                      {slug && (
                        <ButtonLink href={`/p/${slug}`} size="sm" variant="secondary" className="hidden shrink-0 md:inline-flex">
                          Buy again
                        </ButtonLink>
                      )}
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}
        </div>

        <div className={cn("flex min-w-0 flex-col gap-6", accountOrders.length > 0 && "xl:sticky xl:top-30 xl:self-start")}>
          {openReturns.length > 0 && (
            <Panel title="Returns and refunds" action={<MoreLink href="/account/returns">View</MoreLink>}>
              <ul className="flex flex-col gap-4">
                {openReturns.slice(0, 3).map((r) => (
                  <li key={r.id} className="flex items-center gap-3">
                    <ProductImage src={r.image} alt="" size={40} rounded="md" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] font-medium text-ink-900">{r.productTitle}</p>
                      <p className="mt-0.5 truncate text-xs text-ink-500">
                        {r.refund ? `${formatINR(r.refund.amount)} to ${r.refund.destination}` : r.resolution === "replacement" ? "Replacement" : "Return"}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </Panel>
          )}

          <Panel title="Quick links" bodyClassName="pt-3">
            <ul className="-mx-2 grid grid-cols-2 gap-1 text-[13px]">
              {[
                { label: "Addresses", href: "/account/addresses", icon: MapPin },
                { label: "Wishlist", href: "/account/wishlist", icon: Heart },
                { label: "Login and security", href: "/account/profile", icon: UserRound },
                { label: "Help and support", href: "/account/support", icon: LifeBuoy },
              ].map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="group flex items-center gap-2 rounded-lg px-2 py-2.5 text-ink-700 transition-colors hover:bg-ink-50 hover:text-ink-900">
                    <l.icon size={15} className="shrink-0 text-ink-400 transition group-hover:scale-110 group-hover:text-brand-600" aria-hidden="true" />
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </Panel>
        </div>
      </div>

      <PopularProducts className="mt-6" />
    </>
  );
}
