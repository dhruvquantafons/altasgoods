/**
 * Extra mock data for the customer account area ("Your account").
 *
 * Everything here is deterministic and anchored to MOCK_EPOCH (1 Oct 2026, 10:30 IST).
 * Where possible it is derived from the shared mock (myOrders, products) so the
 * account pages stay consistent with the storefront and the consoles. Each export
 * maps to a future API resource (noted beside it).
 */
import type { Order, Product } from "../types";
import type { RefundStatus, ReturnStatus } from "../status";
import { myOrders } from "./orders";

const DAY = 86400_000;

/** ISO timestamp for an IST wall-clock time, e.g. ist("2026-09-26", "14:05"). */
const ist = (date: string, time = "10:00") => new Date(`${date}T${time}:00+05:30`).toISOString();

/* ------------------------------- Profile ------------------------------- */
/** GET /v1/me */

/* ----------------------------- AltasGoods Credits -------------------------- */
/** GET /v1/me/credits and /v1/me/credits/ledger */

/* ------------------------------ Payments ------------------------------- */
/** GET /v1/me/payment-methods */

/* ------------------------------- Orders -------------------------------- */
/** The customer's orders, newest first. GET /v1/me/orders */

/* --------------------------- Return policy ----------------------------- */

export type Resolution = "refund" | "replacement" | "exchange";

export interface ReturnPolicy {
  days: number;
  resolutions: Resolution[];
  summary: string;
  note?: string;
}

/** Launch defaults from the returns policy (counted from the delivery date). */
export function returnPolicyFor(product: Product | undefined): ReturnPolicy {
  const cat = product?.categoryId ?? "";
  const hasVariants = (product?.variants.length ?? 0) > 0;
  switch (cat) {
    case "cat-fashion":
      return {
        days: 10,
        resolutions: hasVariants ? ["refund", "replacement", "exchange"] : ["refund", "replacement"],
        summary: hasVariants ? "10 days return, replacement or size exchange" : "10 days return or replacement",
        note: "Tags intact and unworn",
      };
    case "cat-home":
      return product?.subcategory === "Furniture"
        ? { days: 10, resolutions: ["refund", "replacement"], summary: "10 days return or replacement", note: "Only if installed by AltasGoods or the brand" }
        : { days: 7, resolutions: ["refund", "replacement"], summary: "7 days return or replacement" };
    case "cat-mobiles":
      return { days: 7, resolutions: ["replacement"], summary: "7 days replacement only", note: "For defective, damaged or wrong items. Reset the device and remove locks" };
    case "cat-electronics":
    case "cat-appliances":
      return { days: 7, resolutions: ["replacement"], summary: "7 days replacement only", note: "For defective, damaged or wrong items" };
    case "cat-beauty":
      return { days: 7, resolutions: ["refund", "replacement"], summary: "7 days return or replacement", note: "Refund only if unopened and sealed" };
    case "cat-grocery":
      return { days: 2, resolutions: ["refund"], summary: "2 days refund for damaged or wrong items" };
    default:
      return { days: 7, resolutions: ["replacement"], summary: "7 days replacement only" };
  }
}

export type ReturnReasonCode =
  | "DAMAGED_IN_TRANSIT"
  | "DEFECTIVE"
  | "WRONG_ITEM"
  | "MISSING_PARTS"
  | "NOT_AS_DESCRIBED"
  | "SIZE_FIT_ISSUE"
  | "QUALITY_NOT_EXPECTED"
  | "NO_LONGER_NEEDED"
  | "BETTER_PRICE"
  | "ORDERED_BY_MISTAKE";

export const RETURN_REASONS: { code: ReturnReasonCode; label: string; fault: "store" | "logistics" | "customer"; photos: boolean; fashionOnly?: boolean }[] = [
  { code: "DAMAGED_IN_TRANSIT", label: "Item arrived damaged", fault: "logistics", photos: true },
  { code: "DEFECTIVE", label: "Item is defective or not working", fault: "store", photos: true },
  { code: "WRONG_ITEM", label: "Received a different item", fault: "store", photos: true },
  { code: "MISSING_PARTS", label: "Parts or accessories are missing", fault: "store", photos: true },
  { code: "NOT_AS_DESCRIBED", label: "Item is not as described", fault: "store", photos: true },
  { code: "SIZE_FIT_ISSUE", label: "Size or fit is not right", fault: "customer", photos: false, fashionOnly: true },
  { code: "QUALITY_NOT_EXPECTED", label: "Quality is not as expected", fault: "customer", photos: false },
  { code: "NO_LONGER_NEEDED", label: "No longer needed", fault: "customer", photos: false },
  { code: "BETTER_PRICE", label: "Found a better price", fault: "customer", photos: false },
  { code: "ORDERED_BY_MISTAKE", label: "Ordered by mistake", fault: "customer", photos: false },
];

export const CANCEL_REASONS = [
  "Ordered by mistake",
  "Found a better price elsewhere",
  "Delivery date is too late",
  "Want to change the delivery address",
  "Want to change the payment method",
  "Want a different size, colour or quantity",
  "Other reason",
];

/** Next pickup slots for a return, skipping Sundays. */
export function pickupSlots(days = 4, from: number = Date.now()) {
  const out: { date: string; windows: string[] }[] = [];
  let d = new Date(from + DAY);
  while (out.length < days) {
    const weekday = new Intl.DateTimeFormat("en-IN", { weekday: "short", timeZone: "Asia/Kolkata" }).format(d);
    if (weekday !== "Sun") out.push({ date: d.toISOString(), windows: ["9 AM to 12 PM", "12 PM to 3 PM", "3 PM to 7 PM"] });
    d = new Date(d.getTime() + DAY);
  }
  return out;
}

/* ------------------------------- Returns ------------------------------- */
/** GET /v1/me/returns */

export interface ReturnEvent {
  label: string;
  at?: string;
  note?: string;
  done: boolean;
}

export interface AccountRefund {
  id: string;
  orderId: string;
  returnId?: string;
  source: "Return" | "Cancellation";
  title: string;
  image?: string;
  amount: number;
  destination: string;
  instant: boolean;
  status: RefundStatus;
  initiatedAt: string;
  completedAt?: string;
  expectedBy?: string;
  reference?: string;
}

export interface AccountReturn {
  id: string;
  orderId: string;
  itemId: string;
  productId: string;
  productTitle: string;
  image: string;
  variant?: string;
  sellerId: string;
  reasonCode: ReturnReasonCode;
  reason: string;
  comment?: string;
  resolution: Resolution;
  status: ReturnStatus;
  amount: number;
  requestedAt: string;
  pickup?: { date: string; window: string; addressId: string };
  rejectionReason?: string;
  replacementEta?: string;
  refund?: Omit<AccountRefund, "source" | "title" | "image" | "orderId" | "returnId">;
  events: ReturnEvent[];
}

function deliveredLine(slug: string, preferStatus?: Order["status"]) {
  const pool = preferStatus ? [...myOrders.filter((o) => o.status === preferStatus), ...myOrders] : myOrders;
  for (const order of pool) {
    const item = order.items.find((it) => it.productId === `p-${slug}`);
    if (item && order.deliveredAt) return { order, item };
  }
  return undefined;
}

type ReturnSeed = Omit<AccountReturn, "orderId" | "itemId" | "productId" | "productTitle" | "image" | "variant" | "sellerId" | "amount" | "reason"> & {
  slug: string;
  preferStatus?: Order["status"];
};

const returnSeeds: ReturnSeed[] = [
  {
    slug: "vase-ceramic",
    id: "RT-30916",
    reasonCode: "DAMAGED_IN_TRANSIT",
    comment: "One of the two vases has a chip on the rim.",
    resolution: "refund",
    status: "picked_up",
    requestedAt: ist("2026-09-26", "18:40"),
    pickup: { date: ist("2026-09-30", "08:00"), window: "8 AM to 11 AM", addressId: "addr-2" },
    refund: { id: "RF-82107", amount: 1299, destination: "AltasGoods Credits", instant: true, status: "completed", initiatedAt: ist("2026-09-30", "09:05"), completedAt: ist("2026-09-30", "09:32"), reference: "BBCR-90412" },
    events: [
      { label: "Return requested", at: ist("2026-09-26", "18:40"), done: true },
      { label: "Approved", at: ist("2026-09-26", "18:41"), note: "Within the 7 day return window", done: true },
      { label: "Pickup scheduled", at: ist("2026-09-26", "18:41"), note: "Wed, 30 Sept, 8 AM to 11 AM", done: true },
      { label: "Picked up", at: ist("2026-09-30", "08:52"), note: "Doorstep check passed", done: true },
      { label: "Refunded to AltasGoods Credits", at: ist("2026-09-30", "09:32"), note: "Instant refund at pickup", done: true },
      { label: "Received by seller", done: false },
    ],
  },
  {
    slug: "tablet-slate",
    preferStatus: "return_requested",
    id: "RT-30924",
    reasonCode: "DEFECTIVE",
    comment: "Touch screen stops responding after a few minutes.",
    resolution: "replacement",
    status: "pickup_scheduled",
    requestedAt: ist("2026-09-21", "21:15"),
    pickup: { date: ist("2026-10-02", "09:00"), window: "9 AM to 12 PM", addressId: "addr-1" },
    replacementEta: ist("2026-10-04", "19:00"),
    events: [
      { label: "Replacement requested", at: ist("2026-09-21", "21:15"), done: true },
      { label: "Approved after technician check", at: ist("2026-09-24", "16:20"), note: "Fault confirmed by video call", done: true },
      { label: "Pickup scheduled", at: ist("2026-09-29", "10:05"), note: "Rescheduled at your request to Fri, 2 Oct", done: true },
      { label: "Pickup", done: false },
      { label: "Replacement shipped", done: false },
    ],
  },
  {
    slug: "dress-summer",
    id: "RT-30931",
    reasonCode: "SIZE_FIT_ISSUE",
    comment: "Runs one size small around the shoulders.",
    resolution: "refund",
    status: "received",
    requestedAt: ist("2026-09-27", "10:05"),
    pickup: { date: ist("2026-09-29", "12:00"), window: "12 PM to 3 PM", addressId: "addr-2" },
    refund: { id: "RF-82131", amount: 1999, destination: "UPI, ananya.sharma@kaveri", instant: false, status: "processing", initiatedAt: ist("2026-09-29", "13:25"), expectedBy: ist("2026-10-01", "23:59"), reference: "UTR 627310458812" },
    events: [
      { label: "Return requested", at: ist("2026-09-27", "10:05"), done: true },
      { label: "Approved", at: ist("2026-09-27", "10:05"), note: "Within the 10 day return window", done: true },
      { label: "Picked up", at: ist("2026-09-29", "13:20"), note: "Doorstep check passed", done: true },
      { label: "Refund initiated", at: ist("2026-09-29", "13:25"), note: "To your UPI account", done: true },
      { label: "Received by Loom House Fashions", at: ist("2026-09-30", "17:10"), done: true },
      { label: "Refund credited", note: "Expected by today", done: false },
    ],
  },
  {
    slug: "watch-smart",
    id: "RT-30902",
    reasonCode: "MISSING_PARTS",
    comment: "Charging cable was not in the box.",
    resolution: "replacement",
    status: "replacement_shipped",
    requestedAt: ist("2026-09-27", "19:30"),
    pickup: { date: ist("2026-09-29", "09:00"), window: "9 AM to 12 PM", addressId: "addr-2" },
    replacementEta: ist("2026-10-02", "19:00"),
    events: [
      { label: "Replacement requested", at: ist("2026-09-27", "19:30"), done: true },
      { label: "Approved", at: ist("2026-09-27", "19:31"), note: "Replacement ships before the pickup", done: true },
      { label: "Replacement shipped", at: ist("2026-09-28", "15:10"), note: "Arriving by Fri, 2 Oct", done: true },
      { label: "Original item picked up", at: ist("2026-09-29", "10:40"), done: true },
      { label: "Replacement delivered", done: false },
    ],
  },
  {
    slug: "bag-leather",
    id: "RT-30887",
    reasonCode: "NOT_AS_DESCRIBED",
    comment: "The colour is a lot darker than the photos.",
    resolution: "refund",
    status: "rejected",
    requestedAt: ist("2026-09-23", "08:50"),
    pickup: { date: ist("2026-09-25", "12:00"), window: "12 PM to 3 PM", addressId: "addr-1" },
    rejectionReason: "The doorstep check could not be completed because the brand tag had been removed. If you think this is a mistake you can file an AltasGoods Guarantee claim.",
    events: [
      { label: "Return requested", at: ist("2026-09-23", "08:50"), done: true },
      { label: "Approved", at: ist("2026-09-23", "08:51"), done: true },
      { label: "Pickup attempted", at: ist("2026-09-25", "13:35"), note: "Doorstep check not passed: brand tag missing", done: true },
      { label: "Return closed", at: ist("2026-09-25", "13:40"), done: true },
    ],
  },
  {
    slug: "tea-assam",
    id: "RT-30744",
    reasonCode: "DAMAGED_IN_TRANSIT",
    comment: "Pouch was torn and the tea had spilled.",
    resolution: "refund",
    status: "completed",
    requestedAt: ist("2026-08-31", "20:10"),
    refund: { id: "RF-81988", amount: 399, destination: "Bank account ending 2210 (IMPS)", instant: false, status: "completed", initiatedAt: ist("2026-09-01", "10:15"), completedAt: ist("2026-09-02", "11:40"), reference: "UTR 624519730021" },
    events: [
      { label: "Return requested", at: ist("2026-08-31", "20:10"), done: true },
      { label: "Approved without pickup", at: ist("2026-08-31", "20:11"), note: "Low value item, no need to send it back", done: true },
      { label: "Refund initiated", at: ist("2026-09-01", "10:15"), note: "Cash on delivery order, refunded to your verified bank account", done: true },
      { label: "Refund credited", at: ist("2026-09-02", "11:40"), done: true },
    ],
  },
];

export const accountReturns: AccountReturn[] = returnSeeds
  .flatMap((seed) => {
    const { slug, preferStatus, ...rest } = seed;
    const line = deliveredLine(slug, preferStatus);
    if (!line) return [];
    const reason = RETURN_REASONS.find((r) => r.code === seed.reasonCode)!.label;
    return [
      {
        ...rest,
        orderId: line.order.id,
        itemId: line.item.id,
        productId: line.item.productId,
        productTitle: line.item.title,
        image: line.item.image,
        variant: line.item.variant,
        sellerId: line.item.sellerId,
        amount: line.item.price * line.item.quantity,
        reason,
      },
    ];
  })
  .sort((a, b) => +new Date(b.requestedAt) - +new Date(a.requestedAt));

export function returnForItem(orderId: string, itemId: string) {
  return accountReturns.find((r) => r.orderId === orderId && r.itemId === itemId);
}

/* ------------------------------ Addresses ------------------------------ */

/** Small pincode directory used to auto-fill city and state. */
export const PINCODES: Record<string, { city: string; state: string; locality: string }> = {
  "560087": { city: "Bengaluru", state: "Karnataka", locality: "Whitefield" },
  "560103": { city: "Bengaluru", state: "Karnataka", locality: "Bellandur" },
  "560034": { city: "Bengaluru", state: "Karnataka", locality: "Koramangala" },
  "560038": { city: "Bengaluru", state: "Karnataka", locality: "Indiranagar" },
  "110048": { city: "New Delhi", state: "Delhi", locality: "Greater Kailash" },
  "400050": { city: "Mumbai", state: "Maharashtra", locality: "Bandra West" },
  "411038": { city: "Pune", state: "Maharashtra", locality: "Kothrud" },
  "600020": { city: "Chennai", state: "Tamil Nadu", locality: "Adyar" },
  "500033": { city: "Hyderabad", state: "Telangana", locality: "Jubilee Hills" },
  "700019": { city: "Kolkata", state: "West Bengal", locality: "Ballygunge" },
};

export const INDIAN_STATES = [
  "Andhra Pradesh", "Assam", "Bihar", "Chandigarh", "Chhattisgarh", "Delhi", "Goa", "Gujarat", "Haryana", "Himachal Pradesh",
  "Jammu and Kashmir", "Jharkhand", "Karnataka", "Kerala", "Madhya Pradesh", "Maharashtra", "Odisha", "Puducherry", "Punjab",
  "Rajasthan", "Tamil Nadu", "Telangana", "Uttar Pradesh", "Uttarakhand", "West Bengal",
];

/* ------------------------------- Wishlist ------------------------------ */
/** GET /v1/me/lists */

/* ------------------------------- Support ------------------------------- */
/** GET /v1/me/tickets */
