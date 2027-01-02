import Image from "next/image";
import Link from "next/link";
import { ArrowRight, BadgeCheck, Lock, Timer, Undo2, Wallet } from "lucide-react";
import { DealCard } from "@/components/store/deal-card";
import { HeroCarousel } from "@/components/store/hero-carousel";
import { ProductCard } from "@/components/store/product-card";
import { Rail, RailItem } from "@/components/store/rail";
import { Section, SectionTitle } from "@/components/store/section";
import { SaleCountdown } from "@/components/store/countdown";
import { formatPromise, formatTime } from "@/components/store/delivery";
import { bestSellers, isBrowsable, recommendedForYou } from "@/lib/mock/store-extra";
import { getStoreBanners } from "@/lib/store-banners";
import { getStoreCatalog } from "@/lib/store-catalog";
import { getBrandSpotlights } from "@/lib/store-content";
import { getLiveSales, getStoreCoupons } from "@/lib/store-promotions";
import { ProductShot } from "@/components/store/product-shot";
import { cn } from "@/lib/utils";

export const metadata = {
  title: { absolute: "AltasGoods: Shop smarter, live better" },
};

export default async function HomePage() {
  const [catalog, liveSales, coupons, banners, spotlights] = await Promise.all([getStoreCatalog(), getLiveSales(), getStoreCoupons(), getStoreBanners(), getBrandSpotlights()]);
  const sale = liveSales[0];
  // products in a live sale that can be bought now, biggest discount first
  const deals = catalog.products
    .filter((p) => p.sale && isBrowsable(p))
    .sort((a, b) => b.sale!.percent - a.sale!.percent || b.soldLast30d - a.soldLast30d)
    .slice(0, 10);
  const coupon = coupons[0];
  const best = bestSellers(catalog.products);
  const recommended = recommendedForYou(catalog.products);
  const categories = catalog.categories.filter((c) => c.image);

  return (
    <div className="pb-16 lg:pb-24">
      <h1 className="sr-only">AltasGoods: shop electronics, fashion, home and more</h1>

      {/* Hero */}
      <Section className="pt-2 lg:pt-4">
        <HeroCarousel slides={banners.hero} />
      </Section>

      {/* Sale strip: the live sale, when there is one */}
      {sale && (
        <Section className="mt-6 lg:mt-8">
          <div className="relative overflow-hidden glass rounded-[24px] px-5 py-6 text-white sm:px-8 lg:px-10" data-reveal>
            <div className="pointer-events-none absolute -top-24 -right-10 size-80 rounded-full bg-brand-600/40 blur-3xl" aria-hidden="true" />
            <div className="pointer-events-none absolute -bottom-32 left-1/4 size-72 rounded-full bg-accent-400/20 blur-3xl" aria-hidden="true" />
            <div className="relative flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="max-w-xl">
                <p className="flex items-center gap-2 text-[13px] font-semibold text-accent-300">
                  <span className="relative flex size-2">
                    <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent-400 opacity-60" />
                    <span className="relative inline-flex size-2 rounded-full bg-accent-400" />
                  </span>
                  Live now, ends {formatPromise(sale.endsAt)} at {formatTime(sale.endsAt)}
                </p>
                <h2 className="mt-2 text-2xl font-semibold tracking-tight lg:text-[30px]">{sale.name}</h2>
                <p className="mt-1.5 text-sm text-brand-100 lg:text-[15px]">
                  {(sale.headline || `${sale.discountPercent}% off while the sale lasts`).replace(/\.$/, "")}
                  {coupon ? `. Plus ${coupon.description.toLowerCase()} with code ${coupon.code}.` : ""}
                </p>
              </div>
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center lg:gap-6">
                <SaleCountdown endsAt={sale.endsAt} size="md" />
                <Link
                  href="/deals"
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-accent-400 px-5 text-sm font-semibold text-ink-950 transition-colors hover:bg-accent-300"
                >
                  Explore deals <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            </div>
          </div>
        </Section>
      )}

      {/* Categories */}
      <Section className="mt-16 lg:mt-28" labelledBy="home-cats">
        <SectionTitle id="home-cats" title="Shop by category" />
        <ul className="dock glass grid grid-cols-5 gap-x-1.5 gap-y-4 rounded-[26px] p-3 sm:gap-x-4 sm:p-5 lg:grid-cols-10" data-reveal>
          {categories.map((c) => (
            <li key={c.id}>
              <Link href={`/c/${c.slug}`} className="group flex flex-col items-center text-center">
                <span className="relative block aspect-square w-full overflow-hidden rounded-[22%] bg-ink-50 ring-1 ring-line">
                  <Image
                    src={c.image!}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 10vw, 20vw"
                    className="object-cover"
                  />
                </span>
                <span className="mt-2 text-xs leading-tight font-medium text-ink-800 max-[389px]:text-[11px] group-hover:text-brand-700 sm:text-[13px]">{c.name}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Section>

      {/* Products in the live sales */}
      {deals.length > 0 && (
        <Section className="mt-16 lg:mt-28" labelledBy="home-dotd">
          <SectionTitle
            id="home-dotd"
            title={sale ? `${sale.name} deals` : "On sale now"}
            description="Sale prices, charged exactly as shown at checkout"
            eyebrow={
              sale ? (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-50 px-2.5 py-1 text-xs font-semibold text-accent-900 ring-1 ring-accent-100 ring-inset">
                  <Timer size={13} aria-hidden="true" /> Ends {formatPromise(sale.endsAt)} at {formatTime(sale.endsAt)}
                </span>
              ) : undefined
            }
            href="/deals"
            linkLabel="All deals"
          />
          <Rail label="Products on sale">
            {deals.map((product) => (
              <RailItem key={product.id}>
                <DealCard product={product} />
              </RailItem>
            ))}
          </Rail>
        </Section>
      )}

      {/* Best sellers */}
      <Section className="mt-16 lg:mt-28" labelledBy="home-best">
        <SectionTitle id="home-best" title="Best sellers" description="Most bought on AltasGoods in the last 30 days" href="/s?sort=popularity" />
        <Rail label="Best sellers">
          {best.map((p, i) => (
            <RailItem key={p.id}>
              <ProductCard product={p} priority={i < 2} sizes="(min-width: 1024px) 16vw, 45vw" />
            </RailItem>
          ))}
        </Rail>
      </Section>

      {/* Promo tiles */}
      <Section className="mt-16 lg:mt-28">
        <div className="grid gap-4 md:grid-cols-2" data-reveal="each">
          {banners.promo.map((t) => (
            <Link key={t.id} href={t.href} className="group relative block h-60 overflow-hidden rounded-[24px] bg-ink-100 ring-1 ring-line lg:h-80">
              <Image
                src={t.image}
                alt={t.alt}
                fill
                sizes="(min-width: 768px) 50vw, 100vw"
                className="object-cover transition-transform duration-1000 group-hover:scale-[1.06]"
              />
              <div
                className={cn("absolute inset-0", t.align === "right" ? "bg-gradient-to-l" : "bg-gradient-to-r", "from-ink-950/90 via-ink-950/55 to-transparent")}
                aria-hidden="true"
              />
              <div className="absolute inset-0 bg-ink-950/35 md:hidden" aria-hidden="true" />
              <div className={cn("relative flex h-full flex-col justify-center p-6 lg:p-8", t.align === "right" && "items-end text-right")}>
                <p className="text-[13px] font-medium text-accent-300">{t.eyebrow}</p>
                <p className="mt-2 max-w-[18rem] font-display text-[28px] leading-[1.08] font-medium tracking-[-0.03em] text-ink-900 lg:text-4xl">{t.title}</p>
                <p className="mt-1.5 text-sm text-ink-600">{t.body}</p>
                <span className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-ink-900">
                  Shop now <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      </Section>

      {/* Recommended */}
      <Section className="mt-16 lg:mt-28" labelledBy="home-rec">
        <SectionTitle id="home-rec" title="Picked for you" description="Hand-picked favourites from across the store" />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 lg:gap-4" data-reveal="each">
          {recommended.map((p, i) => (
            <ProductCard key={p.id} product={p} className={i >= 6 ? "hidden sm:flex" : undefined} sizes="(min-width: 1024px) 24vw, (min-width: 640px) 30vw, 45vw" />
          ))}
        </div>
      </Section>

      {/* Brand spotlights */}
      {spotlights.length > 0 && (
        <Section className="mt-16 lg:mt-28" labelledBy="home-brands">
          <SectionTitle id="home-brands" title="Brands in the spotlight" description="Verified brand stores on AltasGoods" />
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4" data-reveal="each">
            {spotlights.map((b) => (
              <Link key={b.id} href={`/s?brand=${b.brandSlug}`} style={{ backgroundImage: `linear-gradient(160deg, color-mix(in srgb, ${b.tone} 22%, transparent), transparent 70%)` }} className="group lit flex flex-col overflow-hidden rounded-[24px] border border-line bg-surface p-4 lg:p-5">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-ink-600">
                  <BadgeCheck size={14} className="text-brand-600" aria-hidden="true" /> Verified brand
                </span>
                <span className="mt-2 font-display text-xl font-semibold tracking-tight text-ink-900 lg:text-2xl">{b.brand}</span>
                <span className="mt-1 text-[13px] text-ink-600">{b.tagline}</span>
                <ProductShot className="mt-5 aspect-[4/3]" frame="rounded-xl bg-white/60">
                  <Image
                    src={b.image}
                    alt=""
                    fill
                    sizes="(min-width: 1024px) 22vw, 45vw"
                    className="shot-photo object-cover"
                  />
                </ProductShot>
                <span className="mt-4 inline-flex items-center gap-1 text-sm font-semibold text-ink-900">
                  Visit store <ArrowRight size={15} className="transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </span>
              </Link>
            ))}
          </div>
        </Section>
      )}

      {/* Trust strip */}
      <Section className="mt-16 lg:mt-28">
        <ul className="grid grid-cols-1 gap-x-8 gap-y-6 border-t border-line pt-8 sm:grid-cols-2 lg:grid-cols-4" data-reveal="each">
          {[
            { icon: Lock, title: "Secure payments", body: "UPI, cards and EMI through RBI regulated partners. We never store card numbers." },
            { icon: Undo2, title: "Easy returns", body: "Free doorstep pickup. Refunds go back to your original payment method." },
            { icon: BadgeCheck, title: "AltasGoods Assured", body: "Extra quality checks, faster delivery and simpler returns." },
            { icon: Wallet, title: "Pay on delivery", body: "Cash or UPI at your door, with no extra charge, ever." },
          ].map((t) => (
            <li key={t.title} className="flex gap-3.5">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                <t.icon size={19} strokeWidth={1.8} aria-hidden="true" />
              </span>
              <span>
                <span className="block text-[15px] font-semibold text-ink-900">{t.title}</span>
                <span className="mt-1 block text-[13px] leading-relaxed text-ink-500">{t.body}</span>
              </span>
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
