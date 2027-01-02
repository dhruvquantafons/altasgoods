/**
 * Storefront content that is not in the catalog yet: merchandising slots,
 * deals, bank offers, Q&A, search facets, legal and help content. Helpers that
 * pick products take the live catalog's products (lib/store-catalog.ts);
 * client components receive plain snapshots built at the bottom of this file.
 */
import type { Brand, Category, Product } from "../types";
import type { CartProduct, NavCategory, Suggestion } from "@/components/store/types";

/* ----------------------------- Hero slides ---------------------------- */

export interface HeroSlide {
  id: string;
  image: string;
  alt: string;
  eyebrow: string;
  title: string;
  body: string;
  cta: string;
  href: string;
  /** where the copy sits and whether it reads light-on-dark */
  align: "left" | "right";
  theme: "dark" | "light";
  position?: string;
}

export const HERO_SLIDES: HeroSlide[] = [
  {
    id: "festive",
    image: "/images/banners/hero-festive.jpg",
    alt: "Lit clay diya with warm bokeh lights in the dark",
    eyebrow: "AltasGoods Big Days, live now",
    title: "The festive sale, done calmly",
    body: "Extra 20% off home, kitchen and electronics. Real prices, honest timers and easy returns on every deal.",
    cta: "Shop the sale",
    href: "/deals",
    align: "left",
    theme: "dark",
    position: "center",
  },
  {
    id: "electronics",
    image: "/images/banners/hero-electronics.jpg",
    alt: "Partly open laptop glowing with colourful light in a dark room",
    eyebrow: "New: Kestrel Air 14",
    title: "Thin, light and ready for anything",
    body: "Core Ultra 7, 16 GB and a 1 TB SSD in a slim body that goes anywhere.",
    cta: "Explore laptops",
    href: "/p/laptop-air",
    align: "left",
    theme: "dark",
    position: "70% center",
  },
  {
    id: "fashion",
    image: "/images/banners/hero-fashion.jpg",
    alt: "Folded garments on a wooden ladder rack beside dried pampas grass",
    eyebrow: "New season essentials",
    title: "Easy layers for the festive season",
    body: "Supima cotton, linen and handloom from ₹799, with 10 day returns and free exchange.",
    cta: "Shop fashion",
    href: "/c/fashion",
    align: "right",
    theme: "light",
    position: "left center",
  },
  {
    id: "home",
    image: "/images/banners/hero-home.jpg",
    alt: "Calm beige living room with a sectional sofa and framed art",
    eyebrow: "Home and furniture",
    title: "Quiet rooms, considered pieces",
    body: "Sofas, lighting and ceramics from independent studios across India.",
    cta: "Shop home",
    href: "/c/home",
    align: "left",
    theme: "light",
    position: "right center",
  },
];

export const PROMO_TILES = [
  {
    id: "beauty",
    image: "/images/banners/promo-beauty.jpg",
    alt: "White serum bottle with a gold collar on a soft neutral backdrop",
    eyebrow: "Beauty edit",
    title: "Skincare that keeps it simple",
    body: "Serums and moisturisers from ₹499",
    href: "/c/beauty",
    align: "right" as const,
  },
  {
    id: "sports",
    image: "/images/banners/promo-sports.jpg",
    alt: "Trail runner on a grassy ridge above misty mountains",
    eyebrow: "Sports and fitness",
    title: "Train for the hills",
    body: "Running shoes, mats and more from ₹899",
    href: "/c/sports",
    align: "left" as const,
  },
];

/* ------------------------------ Search ------------------------------- */

export const SORT_OPTIONS = [
  { key: "relevance", label: "Relevance" },
  { key: "popularity", label: "Popularity" },
  { key: "price_asc", label: "Price: low to high" },
  { key: "price_desc", label: "Price: high to low" },
  { key: "newest", label: "Newest first" },
  { key: "discount", label: "Discount" },
  { key: "rating", label: "Customer rating" },
] as const;

export const PRICE_BANDS = [
  { key: "0-999", label: "Under ₹1,000", min: 0, max: 999 },
  { key: "1000-4999", label: "₹1,000 to ₹4,999", min: 1000, max: 4999 },
  { key: "5000-19999", label: "₹5,000 to ₹19,999", min: 5000, max: 19999 },
  { key: "20000-49999", label: "₹20,000 to ₹49,999", min: 20000, max: 49999 },
  { key: "50000-", label: "₹50,000 and above", min: 50000, max: Infinity },
];

export const DISCOUNT_BANDS = [10, 25, 40, 50];
export const RATING_OPTIONS = [4, 3];
export const DELIVERY_OPTIONS = [
  { key: "1", label: "Get it by tomorrow", days: 1 },
  { key: "2", label: "Get it in 2 days", days: 2 },
  { key: "3", label: "Get it in 3 days", days: 3 },
];

/* --------------------------- Merchandising --------------------------- */

export function isBrowsable(p: Product) {
  return p.listingStatus !== "suppressed";
}

export function inStock(p: Product) {
  return p.offers.some((o) => o.stock > 0);
}

export const bestSellers = (products: Product[]) =>
  products
    .filter((p) => isBrowsable(p) && inStock(p))
    .sort((a, b) => b.soldLast30d - a.soldLast30d)
    .slice(0, 12);

const recommendedKeys = ["laptop-air", "bag-leather", "coffee-maker", "lamp-arc", "perfume-noir", "shoes-running", "camera-mirrorless", "mugs-stone", "dress-summer", "keyboard-mech", "chair-lounge", "tea-assam"];
/** Hand-picked slugs first (when they are on sale), topped up with recent best sellers. */
export const recommendedForYou = (products: Product[]) => {
  const picked = recommendedKeys.map((k) => products.find((p) => p.slug === k)).filter((p): p is Product => !!p);
  const more = [...products].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt)).filter((p) => !picked.includes(p));
  return [...picked, ...more].slice(0, 12);
};

export function similarProducts(products: Product[], p: Product, n = 10) {
  const sameSub = products.filter((x) => x.id !== p.id && x.subcategory === p.subcategory && isBrowsable(x));
  const sameCat = products.filter((x) => x.id !== p.id && x.categoryId === p.categoryId && x.subcategory !== p.subcategory && isBrowsable(x));
  const rest = products.filter((x) => x.id !== p.id && x.categoryId !== p.categoryId && isBrowsable(x)).sort((a, b) => b.soldLast30d - a.soldLast30d);
  return [...sameSub, ...sameCat, ...rest].slice(0, n);
}

const FBT: Record<string, string[]> = {
  "phone-aurora": ["earbuds-pods", "watch-smart"],
  "phone-nova": ["earbuds-pods", "watch-smart"],
  "tablet-slate": ["keyboard-mech", "earbuds-pods"],
  "laptop-air": ["keyboard-mech", "backpack-urban"],
  "laptop-pro": ["monitor-ultra", "keyboard-mech"],
  "headphones-studio": ["earbuds-pods", "speaker-boom"],
  "coffee-maker": ["coffee-beans", "mugs-stone"],
  "coffee-beans": ["coffee-maker", "mugs-stone"],
  "mugs-stone": ["coffee-beans", "tea-assam"],
  "sofa-oslo": ["cushions-linen", "lamp-arc"],
  "tee-classic": ["jacket-denim", "sneakers-white"],
  "yoga-mat": ["dumbbells-hex", "shoes-running"],
  "serum-glow": ["cream-hydra", "lipstick-velvet"],
};

export function frequentlyBoughtWith(products: Product[], p: Product) {
  // suppressed listings cannot be ordered, so they never appear in (or anchor) a bundle; the curated pairs are filtered too
  if (!isBrowsable(p)) return [];
  const keys = FBT[p.slug];
  if (keys) return keys.map((k) => products.find((x) => x.slug === k)).filter((x): x is Product => !!x && isBrowsable(x));
  return products
    .filter((x) => x.id !== p.id && x.categoryId === p.categoryId && x.subcategory !== p.subcategory && isBrowsable(x) && inStock(x))
    .sort((a, b) => b.soldLast30d - a.soldLast30d)
    .slice(0, 2);
}

/** Brands with products in a category, most products first. */
export function topBrandsIn(products: Product[], categoryId: string) {
  const counts = new Map<string, { name: string; slug: string; n: number }>();
  for (const p of products.filter((x) => x.categoryId === categoryId)) {
    const c = counts.get(p.brandId) ?? { name: p.brandName, slug: p.brandSlug, n: 0 };
    c.n++;
    counts.set(p.brandId, c);
  }
  return [...counts.entries()].sort((a, b) => b[1].n - a[1].n).map(([id, b]) => ({ id, name: b.name, slug: b.slug }));
}

/* --------------------------- Policy and legal -------------------------- */

export function returnPolicyFor(p: Product, windowDays?: number) {
  const cat = p.categorySlug;
  const sub = p.subcategory;
  if (cat === "fashion") return { days: 10, short: "10 day return or exchange", detail: "Return, replacement or size and colour exchange within 10 days of delivery. Tags intact and unworn." };
  if (cat === "home" && sub === "Furniture") return { days: 10, short: "10 day return or replacement", detail: "Returnable within 10 days if installed by AltasGoods or the brand installer." };
  if (cat === "home") return { days: 7, short: "7 day return or replacement", detail: "Return or replacement within 7 days of delivery." };
  if (cat === "mobiles") return { days: 7, short: "7 day replacement", detail: "Replacement within 7 days for defective, damaged or wrong items. Reset the device and remove locks before pickup." };
  if (cat === "beauty") return { days: 7, short: "7 day return if unopened", detail: "Refund if unopened and sealed. Replacement if damaged or wrong." };
  if (cat === "grocery") return { days: 2, short: "2 day refund on damage", detail: "Refund for damaged, expired or wrong items reported within 2 days." };
  // the API honours damage and wrong-item claims for at least 7 days, whatever the product says
  const days = Math.max(7, windowDays ?? 7);
  return { days, short: `${days} day replacement`, detail: `Replacement within ${days} days for defective, damaged or wrong items.` };
}

export function warrantyFor(p: Product) {
  const spec = p.specs.flatMap((s) => s.items).find((i) => i.label === "Warranty")?.value;
  if (spec) return `${spec} warranty`;
  const cat = p.categorySlug;
  if (cat === "mobiles") return "1 year brand warranty on the device, 6 months on accessories";
  if (cat === "electronics") return "1 year brand warranty";
  if (cat === "appliances") return "2 years comprehensive brand warranty";
  return "No warranty applicable";
}

/* ------------------------- Client snapshots --------------------------- */

const LARGE_SUBS = new Set(["Furniture", "Large Appliances", "Air Conditioners", "Washing Machines", "Cycling"]);

export function toCartProduct(p: Product): CartProduct {
  const o = p.offers.find((x) => x.sellerId === p.featuredSellerId) ?? p.offers[0]!;
  return {
    id: p.id,
    slug: p.slug,
    title: p.title,
    brand: p.brandName,
    image: p.image,
    category: p.categoryName,
    categorySlug: p.categorySlug,
    subcategory: p.subcategory,
    rating: p.rating,
    ratingCount: p.ratingCount,
    large: LARGE_SUBS.has(p.subcategory),
    defaultVariant: p.variants.length ? p.variants.map((v) => v.values.find((x) => x.available)?.label).filter(Boolean).join(", ") : undefined,
    offer: {
      price: o.price,
      mrp: o.mrp,
      stock: o.stock,
      deliveryDays: o.deliveryDays,
      codAvailable: o.codAvailable,
      returnPolicy: returnPolicyFor(p, o.returnWindowDays).short,
      assured: p.assured,
    },
  };
}

/** Whole catalogue as plain data for the cart and checkout. */
export function cartCatalog(products: Product[]) {
  return Object.fromEntries(products.map((p) => [p.id, toCartProduct(p)]));
}

/* --------------------------- Navigation data -------------------------- */

export function navCategories(categories: Category[], products: Product[]): NavCategory[] {
  return categories.map((c) => ({
    slug: c.slug,
    name: c.name,
    short: c.name.split(" & ")[0]!,
    icon: c.icon,
    image: c.image ?? "",
    subs: (c.children ?? []).map((s) => ({ name: s.name, slug: s.slug })),
    brands: topBrandsIn(products, c.id).slice(0, 6).map((b) => ({ name: b.name, slug: b.slug })),
    featured: products
      .filter((p) => p.categoryId === c.id && isBrowsable(p))
      .sort((a, b) => b.soldLast30d - a.soldLast30d)
      .slice(0, 2)
      .map((p) => ({ slug: p.slug, title: p.title.split(/[,(]/)[0]!.trim(), image: p.image, price: p.price })),
  }));
}

/** Autocomplete corpus for the header search (small, plain data). */
export function searchSuggestions(categories: Category[], brands: Brand[], products: Product[]): Suggestion[] {
  return [
    ...categories.flatMap((c) => [
      { label: c.name, href: `/c/${c.slug}`, kind: "category" as const },
      ...(c.children ?? []).map((s) => ({ label: s.name, href: `/s?q=${encodeURIComponent(s.name)}&cat=${c.slug}`, kind: "category" as const, context: c.name })),
    ]),
    ...brands.map((b) => ({ label: b.name, href: `/s?brand=${b.slug}`, kind: "brand" as const })),
    ...products.filter(isBrowsable).map((p) => ({ label: p.title.split(/[,(]/)[0]!.trim(), href: `/p/${p.slug}`, kind: "product" as const, context: p.categoryName })),
  ];
}
