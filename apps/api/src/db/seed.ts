/**
 * Seeds the catalog from the web app's demo data (apps/web/src/lib/mock), so
 * the storefront, the API and the dashboards share one catalog. The products
 * are placeholders until the client's own catalogue is added in AltasGoods
 * Control. No accounts are made: shoppers sign up, and staff are created with
 * `npm run admin:create`. Destructive: clears every table first, accounts
 * included. Refuses to run in production.
 */
import { fileURLToPath, pathToFileURL } from "node:url";
import { sql } from "drizzle-orm";
import { isProduction } from "../config/env.js";
import { HOUSE_SELLER_ID } from "../common/house.js";
import { RESERVED_BRAND, RESERVED_CATEGORY } from "../modules/catalog/reserved.js";
import { insertDefaultContent } from "../modules/content/ensure-defaults.js";
import { createDb, type Db } from "./client.js";
import * as t from "./schema.js";

export const WEB_MOCK = new URL("../../../web/src/lib/mock/", import.meta.url);

// Minimal shapes of the web mock modules (loaded dynamically, outside this project's type root)
interface MockCategory { id: string; slug: string; name: string; icon: string; image?: string; children?: { id: string; slug: string; name: string }[] }
interface MockOffer { sellerId: string; price: number; mrp: number; stock: number; deliveryDays: number; codAvailable: boolean; returnWindowDays: number }
interface MockProduct {
  id: string; slug: string; sku: string; title: string; brandId: string; categoryId: string; subcategory: string; image: string; description: string;
  highlights: string[]; specs: unknown[]; variants: unknown[]; rating: number; ratingCount: number; reviewCount: number; tags: string[];
  assured: boolean; featuredSellerId: string; listingStatus: string; soldLast30d: number; createdAt: string; offers: MockOffer[];
}
interface MockCoupon { code: string; description: string; type: "percent" | "flat"; value: number; maxDiscount?: number; minOrder: number; usage: number; limit: number; startsAt: string; endsAt: string; status: string; fundedBy: string }

async function loadMock() {
  const load = (f: string) => import(pathToFileURL(fileURLToPath(new URL(f, WEB_MOCK))).href);
  const catalog = await load("catalog.ts");
  const engagement = await load("engagement.ts");
  return {
    categories: catalog.categories as MockCategory[],
    brands: catalog.brands as { id: string; slug: string; name: string; verified: boolean }[],
    products: catalog.products as MockProduct[],
    coupons: engagement.coupons as MockCoupon[],
  };
}

// The demo data is written as of this moment (NOW in apps/web/src/lib/utils.ts).
// Coupon windows are shifted by the time since then so seeded sales stay live.
const MOCK_NOW = Date.parse("2026-10-01T10:30:00+05:30");
const shiftFromMock = (iso: string) => new Date(Date.parse(iso) + Math.max(0, Date.now() - MOCK_NOW));

const WEIGHT_BY_CATEGORY: Record<string, number> = { "cat-home": 2500, "cat-appliances": 4500, "cat-electronics": 1200, "cat-mobiles": 450, "cat-fashion": 600, "cat-sports": 1500 };

/** A sample sale for development, so the homepage sale strip and deals page have something live. Not used by tests. */
export async function seedSampleSale(db: Db) {
  const day = 86_400_000;
  await db.insert(t.sales).values({
    name: "AltasGoods Big Days",
    slug: "big-days",
    headline: "Up to 20% off home, kitchen and electronics",
    description: "Prices are cut for the whole sale and charged exactly as shown at checkout.",
    discountPercent: 20,
    scope: "CATEGORIES",
    categoryIds: ["cat-home", "cat-appliances", "cat-electronics"],
    startsAt: new Date(Date.now() - day),
    endsAt: new Date(Date.now() + 14 * day),
  });
}

export async function seed(db: Db) {
  if (isProduction()) throw new Error("Refusing to seed a production database");
  const m = await loadMock();

  await db.execute(sql`truncate table jobs, email_log, refunds, payment_events, payments, order_notes, order_events, order_items, orders, cart_items, addresses, coupons,
    return_events, returns, customer_uploads,
    support_attachments, support_actions, support_events, support_messages, support_tickets,
    media, files,
    audit_events, store_settings, sales, banners, reviews,
    content_pages, help_faqs, help_topics, job_roles, press_releases, about_content, brand_spotlights,
    offers, products, seller_members, sellers, brands, categories, sessions, users restart identity cascade`);
  await db.execute(sql`alter sequence order_number_seq restart with 10001`);
  await db.execute(sql`alter sequence support_ticket_seq restart with 60001`);
  await db.execute(sql`alter sequence return_seq restart with 70001`);

  await db.insert(t.categories).values(
    m.categories.flatMap((c, i) => [
      { id: c.id, slug: c.slug, name: c.name, icon: c.icon, image: c.image ?? null, sortOrder: i },
      ...(c.children ?? []).map((ch, j) => ({ id: ch.id, slug: `${c.slug}-${ch.slug}`, name: ch.name, parentId: c.id, icon: c.icon, sortOrder: j })),
    ]),
  );
  await db.insert(t.brands).values(m.brands.map((b) => ({ id: b.id, slug: b.slug, name: b.name, verified: b.verified })));
  // where archived products go when their category or brand is deleted
  await db.insert(t.categories).values({ ...RESERVED_CATEGORY, sortOrder: 9999 });
  await db.insert(t.brands).values({ ...RESERVED_BRAND });

  await db.insert(t.sellers).values({
    id: HOUSE_SELLER_ID,
    slug: "altasgoods",
    displayName: "AltasGoods",
    legalName: "AltasGoods",
    ownerName: "AltasGoods",
    email: "support@altasgoods.in",
    phone: "",
    city: "Bengaluru",
    state: "Karnataka",
    pincode: "560001",
  });

  const brandName = new Map(m.brands.map((b) => [b.id, b.name]));
  const categoryName = new Map(m.categories.map((c) => [c.id, c.name]));
  await db.insert(t.products).values(
    m.products.map((p) => ({
      id: p.id,
      slug: p.slug,
      sku: p.sku,
      title: p.title,
      brandId: p.brandId,
      categoryId: p.categoryId,
      subcategory: p.subcategory,
      description: p.description,
      highlights: p.highlights,
      specs: p.specs as never,
      variants: p.variants as never,
      images: [p.image],
      rating: p.rating,
      ratingCount: p.ratingCount,
      reviewCount: p.reviewCount,
      tags: p.tags,
      assured: p.assured,
      listingStatus: p.listingStatus === "suppressed" ? ("INACTIVE" as const) : ("LIVE" as const),
      soldLast30d: p.soldLast30d,
      searchText: `${p.title} ${brandName.get(p.brandId) ?? ""} ${categoryName.get(p.categoryId) ?? ""} ${p.subcategory}`,
      createdAt: new Date(p.createdAt),
    })),
  );
  // the store's own price and stock: the demo data's featured offer for each product
  await db.insert(t.offers).values(
    m.products.map((p) => {
      const o = p.offers.find((x) => x.sellerId === p.featuredSellerId) ?? p.offers[0]!;
      return {
        productId: p.id,
        sellerId: HOUSE_SELLER_ID,
        pricePaise: o.price * 100,
        mrpPaise: o.mrp * 100,
        // demo stock is generous so seeded orders never run a product dry
        stock: o.stock === 0 ? 0 : Math.max(o.stock, 25),
        deliveryDays: o.deliveryDays,
        codAvailable: o.codAvailable,
        returnWindowDays: o.returnWindowDays,
        weightGrams: WEIGHT_BY_CATEGORY[p.categoryId] ?? 800,
      };
    }),
  );

  // coupons a seller funded in the demo data have no place in a single store
  await db.insert(t.coupons).values(
    m.coupons.filter((c) => c.fundedBy !== "seller").map((c) => ({
      code: c.code,
      description: c.description,
      type: (c.type === "percent" ? "PERCENT" : "FLAT") as "PERCENT" | "FLAT",
      value: c.type === "percent" ? c.value : c.value * 100,
      maxDiscountPaise: c.maxDiscount ? c.maxDiscount * 100 : null,
      minOrderPaise: c.minOrder * 100,
      startsAt: shiftFromMock(c.startsAt),
      endsAt: shiftFromMock(c.endsAt),
      status: (c.status === "paused" ? "PAUSED" : "ACTIVE") as "ACTIVE" | "PAUSED",
      fundedBy: c.fundedBy === "bank" ? ("BANK" as const) : ("STORE" as const),
      usageLimit: c.limit,
      // open seasonal promos: anyone may use them on every order until the store-wide limit runs out
      perCustomerLimit: null,
      usageCount: c.usage,
    })),
  );

  // the homepage banners the storefront shipped with, now editable in Storefront CMS
  const store = await import(pathToFileURL(fileURLToPath(new URL("store-extra.ts", WEB_MOCK))).href);
  type Slide = { image: string; alt: string; eyebrow: string; title: string; body: string; cta?: string; href: string; align: "left" | "right"; theme?: "dark" | "light"; position?: string };
  await db.insert(t.banners).values([
    ...(store.HERO_SLIDES as Slide[]).map((b, i) => ({ placement: "HERO" as const, eyebrow: b.eyebrow, title: b.title, body: b.body, ctaLabel: b.cta ?? "", href: b.href, image: b.image, alt: b.alt, align: b.align, theme: b.theme ?? "dark", position: b.position ?? "center", sortOrder: i })),
    ...(store.PROMO_TILES as Slide[]).map((b, i) => ({ placement: "PROMO" as const, eyebrow: b.eyebrow, title: b.title, body: b.body, href: b.href, image: b.image, alt: b.alt, align: b.align, sortOrder: i })),
  ]);

  // policies, help, careers, press, about and brand spotlights: the same starting content the API adds at startup
  await insertDefaultContent(db);

  return { products: m.products.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { db, pool } = createDb();
  const counts = await seed(db);
  await seedSampleSale(db);
  await pool.end();
  console.log(`Seeded ${counts.products} products. No accounts exist yet: run npm run admin:create for a staff account, and sign up at /signup to shop.`);
}
