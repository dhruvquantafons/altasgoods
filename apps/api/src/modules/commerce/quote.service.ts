import { Inject, Injectable } from "@nestjs/common";
import { and, eq, inArray, notInArray, sql } from "drizzle-orm";
import type { Clock } from "../../common/infra.module.js";
import { CLOCK, DB } from "../../common/tokens.js";
import type { Db, Tx } from "../../db/client.js";
import { coupons, offers, orders, products, type PaymentMethod } from "../../db/schema.js";
import { SettingsService } from "../admin/settings.service.js";
import { SalesService } from "./sales.service.js";
import { ServiceabilityService, type ServiceabilityResult } from "./serviceability.service.js";
import { couponDiscount, deliveryFee, promiseDate } from "./pricing.js";

export interface QuoteLineInput {
  offerId: string;
  variant: string;
  qty: number;
}

export interface QuoteInput {
  lines: QuoteLineInput[];
  couponCode?: string;
  /** Who is buying, for the coupon’s per-shopper limit. Without it only the store-wide limit applies. */
  userId?: string;
  paymentMethod?: PaymentMethod;
  /**
   * Where it is going and whether we can deliver there, from `destination()`. Looked up
   * before any transaction, because it may call the courier. Without it the
   * quote is for an unknown destination (the cart).
   */
  destination?: { pincode: string; area: ServiceabilityResult };
  /** lock offer rows for update (order placement) */
  lock?: boolean;
}

export type Quote = Awaited<ReturnType<QuoteService["build"]>>;

/** Prices a set of lines exactly as an order would be priced. */
@Injectable()
export class QuoteService {
  constructor(
    @Inject(DB) private readonly db: Db,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(SettingsService) private readonly settings: SettingsService,
    @Inject(SalesService) private readonly sales: SalesService,
    @Inject(ServiceabilityService) private readonly serviceability: ServiceabilityService,
  ) {}

  /** Whether we deliver these lines to a pincode. May call the courier, so never inside a transaction. */
  async destination(pincode: string, lines: QuoteLineInput[]) {
    const ids = [...new Set(lines.map((l) => l.offerId))];
    const rows = ids.length ? await this.db.select({ id: offers.id, weightGrams: offers.weightGrams }).from(offers).where(inArray(offers.id, ids)) : [];
    const weight = new Map(rows.map((r) => [r.id, r.weightGrams]));
    const weightGrams = lines.reduce((a, l) => a + (weight.get(l.offerId) ?? 0) * l.qty, 0);
    return { pincode, area: await this.serviceability.check(pincode, { weightGrams: weightGrams || undefined }) };
  }

  /**
   * How many orders this shopper has placed with a code. Cancelled and abandoned
   * orders release the coupon (payments.service expireStale), so they do not count.
   */
  private async redemptions(tx: Tx, userId: string | undefined, code: string) {
    if (!userId) return 0;
    const [row] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(orders)
      .where(and(eq(orders.userId, userId), eq(orders.couponCode, code), notInArray(orders.status, ["CANCELLED", "ABANDONED"])));
    return row?.n ?? 0;
  }

  async build(tx: Tx, input: QuoteInput) {
    const now = this.clock.now();
    const [settings, live] = await Promise.all([this.settings.get(tx), this.sales.live(now, tx)]);
    // the price the customer pays: any live sale applied, exactly as the catalog shows it
    const priceOf = (p: { product: { id: string; categoryId: string }; offer: { pricePaise: number } }) => this.sales.priceFor(live, p.product, p.offer.pricePaise).pricePaise;
    const ids = [...new Set(input.lines.map((l) => l.offerId))];
    const query = tx
      .select({ offer: offers, product: products })
      .from(offers)
      .innerJoin(products, eq(products.id, offers.productId))
      .where(inArray(offers.id, ids.length ? ids : ["00000000-0000-0000-0000-000000000000"]));
    const rows = input.lock ? await query.for("update", { of: offers }) : await query;
    const byId = new Map(rows.map((r) => [r.offer.id, r]));

    const issues: { offerId: string; code: string; message: string }[] = [];
    const requested = new Map<string, number>();
    for (const l of input.lines) requested.set(l.offerId, (requested.get(l.offerId) ?? 0) + l.qty);

    const priced = input.lines.flatMap((l) => {
      const r = byId.get(l.offerId);
      if (!r || r.offer.status !== "ACTIVE" || r.product.listingStatus !== "LIVE") {
        issues.push({ offerId: l.offerId, code: "UNAVAILABLE", message: "This item is no longer available" });
        return [];
      }
      const want = requested.get(l.offerId)!;
      if (r.offer.stock < want) {
        issues.push({
          offerId: l.offerId,
          code: r.offer.stock === 0 ? "OUT_OF_STOCK" : "INSUFFICIENT_STOCK",
          message: r.offer.stock === 0 ? `${r.product.title} is out of stock` : `Only ${r.offer.stock} left of ${r.product.title}`,
        });
      }
      return [{ input: l, ...r }];
    });

    // everything ships together from the store, promised by the slowest line
    // and, for a known destination, slowed by the area's extra days or the courier's longer estimate
    const dest = input.destination;
    const slowest = priced.reduce((days, p) => Math.max(days, p.offer.deliveryDays), 0);
    const promised = promiseDate(now, dest ? Math.max(slowest + dest.area.extraDays, dest.area.etaDays ?? 0) : slowest);
    if (dest && !dest.area.serviceable) {
      issues.push({ offerId: priced[0]?.offer.id ?? ids[0] ?? "", code: "PINCODE_UNSERVICEABLE", message: `We don't deliver to ${dest.pincode} yet` });
    }
    const lines = priced.map((p) => ({
      offerId: p.offer.id,
      productId: p.product.id,
      slug: p.product.slug,
      title: p.product.title,
      image: p.product.images[0] ?? "",
      variant: p.input.variant,
      qty: p.input.qty,
      unitPricePaise: priceOf(p),
      mrpPaise: p.offer.mrpPaise,
      lineTotalPaise: priceOf(p) * p.input.qty,
    }));

    const mrpTotal = priced.reduce((a, p) => a + p.offer.mrpPaise * p.input.qty, 0);
    const subtotal = lines.reduce((a, l) => a + l.lineTotalPaise, 0);
    const delivery = lines.length ? deliveryFee(subtotal, settings.delivery) : 0;

    let coupon: { code: string; applied: boolean; message: string } | null = null;
    let couponDiscountPaise = 0;
    if (input.couponCode) {
      // locked when placing an order, so two orders of the same shopper cannot both pass the limits
      const codeQuery = tx.select().from(coupons).where(eq(coupons.code, input.couponCode));
      const [c] = input.lock ? await codeQuery.for("update") : await codeQuery;
      if (!c) coupon = { code: input.couponCode, applied: false, message: "This coupon code is not valid" };
      else {
        const r = couponDiscount(c, subtotal, now, await this.redemptions(tx, input.userId, c.code));
        couponDiscountPaise = r.discountPaise;
        coupon = { code: c.code, applied: r.discountPaise > 0, message: r.message };
      }
    }

    const total = subtotal - couponDiscountPaise + delivery;
    const codBlocker = priced.find((p) => !p.offer.codAvailable);
    const cod = !settings.cod.enabled
      ? { available: false, reason: "Cash on delivery is switched off" }
      : codBlocker
      ? { available: false, reason: `Pay on delivery is not available for ${codBlocker.product.title}` }
      : dest && !dest.area.codAvailable
        ? { available: false, reason: `Pay on delivery is not available at ${dest.pincode}` }
        : total > settings.cod.maxOrderPaise
        ? { available: false, reason: `Pay on delivery is available for orders up to ₹${(settings.cod.maxOrderPaise / 100).toLocaleString("en-IN")}` }
        : { available: true, reason: null };
    if (input.paymentMethod === "COD" && !cod.available) issues.push({ offerId: priced[0]?.offer.id ?? ids[0] ?? "", code: "COD_UNAVAILABLE", message: cod.reason! });

    return {
      lines,
      promisedBy: promised.toISOString(),
      mrpTotalPaise: mrpTotal,
      subtotalPaise: subtotal,
      couponDiscountPaise,
      coupon,
      deliveryFeePaise: delivery,
      totalPaise: total,
      savingsPaise: mrpTotal - subtotal + couponDiscountPaise,
      cod,
      issues,
      canPlaceOrder: issues.length === 0 && priced.length > 0,
    };
  }
}

/** The quote as it leaves the API. */
export const publicQuote = (q: Quote) => q;
