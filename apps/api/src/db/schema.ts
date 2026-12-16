/**
 * AltasGoods database schema: identity, catalog, cart, checkout, orders,
 * payments, returns and support. Follows docs/research/01-marketplace-workflows.md section 12:
 * money is integer paise, statuses use the canonical UPPER_SNAKE_CASE names,
 * and every order change is recorded in order_events.
 */
import { sql } from "drizzle-orm";
import {
  bigint,
  bigserial,
  boolean,
  check,
  customType,
  index,
  integer,
  jsonb,
  pgSequence,
  pgTable,
  primaryKey,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

const paise = (name: string) => bigint(name, { mode: "number" });
const ts = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const createdAt = () => ts("created_at").notNull().defaultNow();
const updatedAt = () =>
  ts("updated_at")
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());

const tsvector = customType<{ data: string }>({ dataType: () => "tsvector" });

/* ------------------------------ Status types ----------------------------- */

export const ORDER_STATUSES = [
  "PAYMENT_PENDING",
  "PAYMENT_FAILED",
  "ABANDONED",
  "CONFIRMED",
  "IN_PROGRESS",
  "PARTIALLY_SHIPPED",
  "SHIPPED",
  "PARTIALLY_DELIVERED",
  "DELIVERED",
  "CANCELLED",
  "CLOSED",
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** PENDING is internal: the line exists while payment is outstanding and is not ready to fulfil. */
export const ORDER_ITEM_STATUSES = [
  "PENDING",
  "NEW",
  "ACCEPTED",
  "PACKED",
  "READY_TO_SHIP",
  "SHIPPED",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CANCELLATION_REQUESTED",
  "CANCELLED",
  "RTO_IN_TRANSIT",
  "RTO_RECEIVED",
  "LOST",
  "RETURN_REQUESTED",
  "RETURN_IN_PROGRESS",
  "RETURNED",
  "REPLACED",
  "CLOSED",
] as const;
export type OrderItemStatus = (typeof ORDER_ITEM_STATUSES)[number];

export const PAYMENT_STATUSES = [
  "CREATED",
  "PENDING",
  "AUTHORIZED",
  "CAPTURED",
  "FAILED",
  "EXPIRED",
  "CANCELLED",
  "PARTIALLY_REFUNDED",
  "REFUNDED",
  "COD_PENDING",
  "COD_COLLECTED",
] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const PAYMENT_METHODS = ["UPI", "CARD", "NETBANKING", "EMI", "PAY_LATER", "COD"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

/**
 * PENDING waits for the refund job; PROCESSING is with the gateway; FAILED is
 * definitely not paid (the amount can be refunded again); NEEDS_ATTENTION ran
 * out of attempts without the gateway confirming either way, so the amount
 * stays reserved until someone checks it and retries.
 */
export const REFUND_STATUSES = ["PENDING", "PROCESSING", "COMPLETED", "FAILED", "NEEDS_ATTENTION"] as const;
export type RefundStatus = (typeof REFUND_STATUSES)[number];

/**
 * SOURCE goes back through the gateway (the refund job). MANUAL is money the
 * store pays itself, by UPI or bank transfer: PENDING until someone records
 * the payout with its reference, then COMPLETED. Never sent to the gateway.
 */
export const REFUND_METHODS = ["SOURCE", "MANUAL"] as const;
export type RefundMethod = (typeof REFUND_METHODS)[number];

/** QUEUED waits for its run_after; RUNNING is claimed by a worker; DONE and FAILED are final. */
export const JOB_STATUSES = ["QUEUED", "RUNNING", "DONE", "FAILED"] as const;
export type JobStatus = (typeof JOB_STATUSES)[number];

export type Actor = "CUSTOMER" | "SYSTEM" | "PAYMENT" | "LOGISTICS" | "STAFF";

/** AltasGoods Control roles. SUPER_ADMIN passes every staff check. */
export const STAFF_ROLES = ["SUPER_ADMIN", "OPS_ADMIN", "CATALOG_MANAGER", "AUDITOR", "SUPPORT_AGENT", "SUPPORT_SPECIALIST", "SUPPORT_SUPERVISOR"] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

/** Returns, spec section 11.3. */
export const RETURN_STATUSES = [
  "REQUESTED",
  "PENDING_REVIEW",
  "APPROVED",
  "REJECTED",
  "PICKUP_SCHEDULED",
  "OUT_FOR_PICKUP",
  "PICKUP_FAILED",
  "PICKED_UP",
  "IN_TRANSIT",
  "RECEIVED",
  "QC_PASSED",
  "QC_FAILED",
  "COMPLETED",
  "CANCELLED",
  "LOST",
] as const;
export type ReturnStatus = (typeof RETURN_STATUSES)[number];

/** Support tickets, spec section 11.11. */
export const TICKET_STATUSES = ["NEW", "OPEN", "PENDING_CUSTOMER", "PENDING_INTERNAL", "ESCALATED", "RESOLVED", "REOPENED", "CLOSED"] as const;
export type TicketStatus = (typeof TICKET_STATUSES)[number];
export const TICKET_PRIORITIES = ["LOW", "NORMAL", "HIGH", "URGENT"] as const;
export type TicketPriority = (typeof TICKET_PRIORITIES)[number];
export const TICKET_CHANNELS = ["CHAT", "EMAIL", "PHONE", "APP"] as const;
export type TicketChannel = (typeof TICKET_CHANNELS)[number];
export const TICKET_CATEGORIES = ["Delivery", "Return and refund", "Payment", "Product quality", "Account", "Other"] as const;
export type TicketCategory = (typeof TICKET_CATEGORIES)[number];
export const TICKET_ACTION_KINDS = ["REFUND", "REPLACEMENT", "GUARANTEE_CLAIM"] as const;
export type TicketActionKind = (typeof TICKET_ACTION_KINDS)[number];

/** What a ticket knows about its order, so actions can be checked even for imported history. */
export interface OrderSnapshot {
  total: number;
  paymentLabel: string;
  cod: boolean;
  items: { id: string; title: string; price: number; quantity: number }[];
}

export interface Attachment {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
}

export interface AddressSnapshot {
  name: string;
  phone: string;
  line1: string;
  line2?: string | null;
  landmark?: string | null;
  city: string;
  state: string;
  pincode: string;
  type: string;
}

const inList = (col: string, values: readonly string[]) => sql.raw(`${col} in (${values.map((v) => `'${v}'`).join(", ")})`);

/* -------------------------------- Identity ------------------------------- */

export const users = pgTable(
  "users",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    /** The sign in identity, stored lower case */
    email: text("email").notNull(),
    /** scrypt hash (see modules/auth/password.ts); null until a password is set through a reset */
    passwordHash: text("password_hash"),
    name: text("name"),
    /** Optional contact number; deliveries use the phone on each address */
    phone: text("phone"),
    emailVerifiedAt: ts("email_verified_at"),
    /** DELETED is an anonymised shopper (see AccountDeletionService): the row stays so orders, returns and reviews keep their owner */
    status: text("status").notNull().default("ACTIVE").$type<"ACTIVE" | "BLOCKED" | "DELETED">(),
    deletedAt: ts("deleted_at"),
    /** AltasGoods Control access; empty for shoppers */
    staffRoles: text("staff_roles")
      .array()
      .notNull()
      .$type<StaffRole[]>()
      .default(sql`'{}'::text[]`),
    /** Set when a Super Admin gave a temporary password; staff work waits until the owner picks their own */
    mustChangePassword: boolean("must_change_password").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("users_email_uq").on(sql`lower(${t.email})`)],
);

export const sessions = pgTable(
  "sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    refreshHash: text("refresh_hash").notNull(),
    userAgent: text("user_agent"),
    ip: text("ip"),
    expiresAt: ts("expires_at").notNull(),
    revokedAt: ts("revoked_at"),
    replacedBy: uuid("replaced_by"),
    lastUsedAt: ts("last_used_at"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("sessions_refresh_uq").on(t.refreshHash), index("sessions_user_idx").on(t.userId)],
);

/* -------------------------------- Catalog -------------------------------- */

export const categories = pgTable("categories", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  parentId: text("parent_id"),
  icon: text("icon"),
  image: text("image"),
  sortOrder: integer("sort_order").notNull().default(0),
  /** GST rate in basis points (1800 = 18%); null inherits from the parent category, then the store default */
  gstRateBp: integer("gst_rate_bp"),
  hsn: text("hsn"),
});

export const brands = pgTable("brands", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  verified: boolean("verified").notNull().default(false),
});

/** Kept for the single built-in store record (HOUSE_SELLER_ID) that offers, order lines and returns point at. */
export const sellers = pgTable("sellers", {
  id: text("id").primaryKey(),
  slug: text("slug").notNull().unique(),
  displayName: text("display_name").notNull(),
  legalName: text("legal_name").notNull(),
  ownerName: text("owner_name").notNull(),
  email: text("email").notNull(),
  phone: text("phone").notNull(),
  gstin: text("gstin"),
  pan: text("pan"),
  city: text("city").notNull(),
  state: text("state").notNull(),
  pincode: text("pincode").notNull(),
  status: text("status").notNull().default("ACTIVE"),
  tier: text("tier").notNull().default("Bronze").$type<"Bronze" | "Silver" | "Gold" | "Platinum">(),
  rating: real("rating").notNull().default(0),
  ratingCount: integer("rating_count").notNull().default(0),
  joinedAt: ts("joined_at").notNull().defaultNow(),
});

export const sellerMembers = pgTable(
  "seller_members",
  {
    sellerId: text("seller_id")
      .notNull()
      .references(() => sellers.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("OWNER").$type<"OWNER" | "MANAGER" | "OPERATIONS" | "CATALOG" | "FINANCE" | "READ_ONLY">(),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.sellerId, t.userId] }), index("seller_members_user_idx").on(t.userId)],
);

export const products = pgTable(
  "products",
  {
    id: text("id").primaryKey(),
    slug: text("slug").notNull().unique(),
    sku: text("sku").notNull(),
    title: text("title").notNull(),
    brandId: text("brand_id")
      .notNull()
      .references(() => brands.id),
    categoryId: text("category_id")
      .notNull()
      .references(() => categories.id),
    subcategory: text("subcategory").notNull(),
    /** GST override in basis points and HSN; null inherits from the category, then the store default */
    gstRateBp: integer("gst_rate_bp"),
    hsn: text("hsn"),
    /** Legal Metrology declarations the store sets per product; a missing key shows a placeholder on the product page */
    legal: jsonb("legal").$type<{ manufacturer?: string; packer?: string; importer?: string; consumerCare?: string; countryOfOrigin?: string }>(),
    description: text("description").notNull().default(""),
    highlights: jsonb("highlights").notNull().$type<string[]>().default([]),
    specs: jsonb("specs").notNull().$type<{ group: string; items: { label: string; value: string }[] }[]>().default([]),
    variants: jsonb("variants").notNull().$type<{ name: string; values: { label: string; swatch?: string; available: boolean }[] }[]>().default([]),
    images: jsonb("images").notNull().$type<string[]>().default([]),
    rating: real("rating").notNull().default(0),
    ratingCount: integer("rating_count").notNull().default(0),
    reviewCount: integer("review_count").notNull().default(0),
    tags: text("tags")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    assured: boolean("assured").notNull().default(false),
    /** LIVE and INACTIVE are the admin's on/off switch; ARCHIVED hides the product everywhere and can be restored. */
    listingStatus: text("listing_status").notNull().default("LIVE").$type<"LIVE" | "INACTIVE" | "ARCHIVED">(),
    soldLast30d: integer("sold_last_30d").notNull().default(0),
    /** title, brand, category and subcategory, maintained by the catalog service */
    searchText: text("search_text").notNull().default(""),
    searchVector: tsvector("search_vector").generatedAlwaysAs(sql`to_tsvector('simple', search_text)`),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("products_category_idx").on(t.categoryId),
    index("products_brand_idx").on(t.brandId),
    index("products_search_idx").using("gin", t.searchVector),
    index("products_search_trgm_idx").using("gin", sql`${t.searchText} gin_trgm_ops`),
  ],
);

/** Old product addresses after a slug change. Each points at the product id, so chains of renames keep working. */
export const productSlugRedirects = pgTable("product_slug_redirects", {
  oldSlug: text("old_slug").primaryKey(),
  productId: text("product_id")
    .notNull()
    .references(() => products.id, { onDelete: "cascade" }),
  createdAt: createdAt(),
});

export const offers = pgTable(
  "offers",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    sellerId: text("seller_id")
      .notNull()
      .references(() => sellers.id),
    pricePaise: paise("price_paise").notNull(),
    mrpPaise: paise("mrp_paise").notNull(),
    stock: integer("stock").notNull().default(0),
    handlingDays: integer("handling_days").notNull().default(1),
    deliveryDays: integer("delivery_days").notNull().default(3),
    codAvailable: boolean("cod_available").notNull().default(true),
    returnWindowDays: integer("return_window_days").notNull().default(7),
    weightGrams: integer("weight_grams").notNull().default(800),
    status: text("status").notNull().default("ACTIVE").$type<"ACTIVE" | "PAUSED">(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("offers_product_seller_uq").on(t.productId, t.sellerId),
    index("offers_seller_idx").on(t.sellerId),
    check("offers_stock_nonneg", sql`${t.stock} >= 0`),
    check("offers_price_le_mrp", sql`${t.pricePaise} <= ${t.mrpPaise}`),
  ],
);

/* ---------------------------- Customer data ------------------------------ */

export const addresses = pgTable(
  "addresses",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    phone: text("phone").notNull(),
    line1: text("line1").notNull(),
    line2: text("line2"),
    landmark: text("landmark"),
    city: text("city").notNull(),
    state: text("state").notNull(),
    pincode: text("pincode").notNull(),
    type: text("type").notNull().default("HOME").$type<"HOME" | "WORK" | "OTHER">(),
    isDefault: boolean("is_default").notNull().default(false),
    deletedAt: ts("deleted_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("addresses_user_idx").on(t.userId)],
);

export const cartItems = pgTable(
  "cart_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    offerId: uuid("offer_id")
      .notNull()
      .references(() => offers.id, { onDelete: "cascade" }),
    variant: text("variant").notNull().default(""),
    qty: integer("qty").notNull().default(1),
    savedForLater: boolean("saved_for_later").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex("cart_items_line_uq").on(t.userId, t.offerId, t.variant), check("cart_qty_range", sql`${t.qty} between 1 and 10`)],
);

/** Products a customer saved for later, so the wishlist follows them across devices. */
export const wishlistItems = pgTable(
  "wishlist_items",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    createdAt: createdAt(),
  },
  (t) => [primaryKey({ columns: [t.userId, t.productId] })],
);

export const coupons = pgTable("coupons", {
  code: text("code").primaryKey(),
  description: text("description").notNull(),
  type: text("type").notNull().$type<"PERCENT" | "FLAT">(),
  /** percent for PERCENT, paise for FLAT */
  value: integer("value").notNull(),
  maxDiscountPaise: paise("max_discount_paise"),
  minOrderPaise: paise("min_order_paise").notNull().default(0),
  startsAt: ts("starts_at").notNull(),
  endsAt: ts("ends_at").notNull(),
  status: text("status").notNull().default("ACTIVE").$type<"ACTIVE" | "PAUSED">(),
  fundedBy: text("funded_by").notNull().default("STORE").$type<"STORE" | "BANK">(),
  usageLimit: integer("usage_limit"),
  usageCount: integer("usage_count").notNull().default(0),
  /** How many times one shopper may redeem this code. Null lifts the per-shopper cap entirely. */
  perCustomerLimit: integer("per_customer_limit").default(1),
  /** listed on the storefront (cart, checkout, deals); hidden codes still work when typed */
  showOnStorefront: boolean("show_on_storefront").notNull().default(true),
  createdAt: createdAt(),
});

/**
 * A sale: a percentage off every product it covers while it runs. Prices are
 * worked out from it at read time (catalog, cart, checkout), so a sale starts
 * and ends on its own; where sales overlap, the biggest discount wins.
 */
export const sales = pgTable(
  "sales",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    name: text("name").notNull(),
    slug: text("slug").notNull(),
    headline: text("headline").notNull().default(""),
    description: text("description").notNull().default(""),
    discountPercent: integer("discount_percent").notNull(),
    scope: text("scope").notNull().$type<"ALL" | "CATEGORIES" | "PRODUCTS">(),
    categoryIds: text("category_ids")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    productIds: text("product_ids")
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    startsAt: ts("starts_at").notNull(),
    endsAt: ts("ends_at").notNull(),
    status: text("status").notNull().default("ACTIVE").$type<"ACTIVE" | "PAUSED">(),
    /** an image path (/images/... or /media/...) for the storefront sale banner */
    bannerImage: text("banner_image"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("sales_slug_uq").on(t.slug),
    index("sales_window_idx").on(t.status, t.startsAt, t.endsAt),
    check("sales_percent_ck", sql`${t.discountPercent} between 1 and 90`),
    check("sales_window_ck", sql`${t.endsAt} > ${t.startsAt}`),
  ],
);

/* --------------------------------- Orders -------------------------------- */

export const orderNumberSeq = pgSequence("order_number_seq", { startWith: 10001 });

export const orders = pgTable(
  "orders",
  {
    id: text("id").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    status: text("status").notNull().$type<OrderStatus>(),
    paymentMethod: text("payment_method").notNull().$type<PaymentMethod>(),
    paymentStatus: text("payment_status").notNull().$type<PaymentStatus>(),
    address: jsonb("address").notNull().$type<AddressSnapshot>(),
    mrpTotalPaise: paise("mrp_total_paise").notNull(),
    subtotalPaise: paise("subtotal_paise").notNull(),
    couponDiscountPaise: paise("coupon_discount_paise").notNull().default(0),
    deliveryFeePaise: paise("delivery_fee_paise").notNull().default(0),
    totalPaise: paise("total_paise").notNull(),
    couponCode: text("coupon_code"),
    idempotencyKey: text("idempotency_key").notNull(),
    channel: text("channel").notNull().default("WEB").$type<"WEB" | "ANDROID" | "IOS">(),
    paymentDueBy: ts("payment_due_by"),
    placedAt: ts("placed_at").notNull().defaultNow(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("orders_idempotency_uq").on(t.userId, t.idempotencyKey),
    index("orders_user_idx").on(t.userId, t.placedAt),
    index("orders_status_idx").on(t.status),
    check("orders_status_ck", inList("status", ORDER_STATUSES)),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    productId: text("product_id")
      .notNull()
      .references(() => products.id),
    offerId: uuid("offer_id")
      .notNull()
      .references(() => offers.id),
    sellerId: text("seller_id")
      .notNull()
      .references(() => sellers.id),
    title: text("title").notNull(),
    image: text("image").notNull(),
    variant: text("variant").notNull().default(""),
    qty: integer("qty").notNull(),
    unitPricePaise: paise("unit_price_paise").notNull(),
    mrpPaise: paise("mrp_paise").notNull(),
    /** the GST rate the line was sold at, in basis points, with its HSN and the GST its price includes */
    gstRateBp: integer("gst_rate_bp").notNull().default(0),
    hsn: text("hsn"),
    taxPaise: integer("tax_paise").notNull().default(0),
    status: text("status").notNull().$type<OrderItemStatus>(),
    dispatchBy: ts("dispatch_by"),
    promisedBy: ts("promised_by").notNull(),
    shippedAt: ts("shipped_at"),
    deliveredAt: ts("delivered_at"),
    cancelledAt: ts("cancelled_at"),
    cancelReason: text("cancel_reason"),
    awb: text("awb"),
    /** who carries the parcel; null for lines shipped before couriers were connected (simulated) */
    shippingProvider: text("shipping_provider").$type<"SIMULATED" | "SHIPROCKET">(),
    courier: text("courier"),
    /** the courier aggregator's order and shipment ids (Shiprocket order_id and shipment_id) */
    carrierOrderRef: text("carrier_order_ref"),
    shipmentRef: text("shipment_ref"),
    labelUrl: text("label_url"),
    /** the courier's latest status, word for word */
    trackingStatus: text("tracking_status"),
    trackedAt: ts("tracked_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("order_items_order_idx").on(t.orderId),
    index("order_items_status_idx").on(t.status, t.createdAt),
    index("order_items_awb_idx").on(t.awb, t.shippingProvider),
    check("order_items_qty_ck", sql`${t.qty} between 1 and 10`),
    check("order_items_status_ck", inList("status", ORDER_ITEM_STATUSES)),
  ],
);

export const orderEvents = pgTable(
  "order_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    orderItemId: uuid("order_item_id"),
    fromStatus: text("from_status"),
    toStatus: text("to_status").notNull(),
    actor: text("actor").notNull().$type<Actor>(),
    actorId: text("actor_id"),
    note: text("note"),
    createdAt: createdAt(),
  },
  (t) => [index("order_events_order_idx").on(t.orderId, t.createdAt)],
);

/** Staff-only notes on an order. Never part of any customer response. */
export const orderNotes = pgTable(
  "order_notes",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    authorId: uuid("author_id").references(() => users.id, { onDelete: "set null" }),
    /** kept as written, so the note still reads well after an account is removed */
    authorName: text("author_name").notNull(),
    body: text("body").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("order_notes_order_idx").on(t.orderId, t.createdAt), check("order_notes_body_ck", sql`char_length(${t.body}) between 1 and 2000`)],
);

/* -------------------------------- Payments ------------------------------- */

export const payments = pgTable(
  "payments",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id, { onDelete: "cascade" }),
    provider: text("provider").notNull().$type<"SANDBOX" | "RAZORPAY" | "COD">(),
    method: text("method").notNull().$type<PaymentMethod>(),
    amountPaise: paise("amount_paise").notNull(),
    status: text("status").notNull().$type<PaymentStatus>(),
    providerRef: text("provider_ref"),
    failureReason: text("failure_reason"),
    capturedAt: ts("captured_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("payments_order_idx").on(t.orderId), index("payments_provider_ref_idx").on(t.providerRef), check("payments_status_ck", inList("status", PAYMENT_STATUSES))],
);

/** Every provider webhook, keyed by the provider's event id so redelivery is a no-op. */
export const paymentEvents = pgTable("payment_events", {
  id: text("id").primaryKey(),
  paymentId: uuid("payment_id").notNull(),
  type: text("type").notNull(),
  payload: jsonb("payload").notNull(),
  receivedAt: createdAt(),
});

export const refunds = pgTable(
  "refunds",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    paymentId: uuid("payment_id")
      .notNull()
      .references(() => payments.id),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id),
    orderItemId: uuid("order_item_id"),
    amountPaise: paise("amount_paise").notNull(),
    status: text("status").notNull().$type<RefundStatus>(),
    reason: text("reason").notNull(),
    /** the gateway's id for this refund, once the gateway has it */
    providerRefundId: text("provider_refund_id"),
    method: text("method").notNull().default("SOURCE").$type<RefundMethod>(),
    /** for a MANUAL refund: the UTR or UPI reference of the payout */
    reference: text("reference"),
    /** the staff member who issued it, when one did */
    createdBy: uuid("created_by").references(() => users.id, { onDelete: "set null" }),
    /** staff-only remark */
    note: text("note"),
    completedAt: ts("completed_at"),
    createdAt: createdAt(),
  },
  (t) => [
    index("refunds_order_idx").on(t.orderId),
    index("refunds_status_idx").on(t.status),
    check("refunds_status_ck", inList("status", REFUND_STATUSES)),
    check("refunds_method_ck", inList("method", REFUND_METHODS)),
  ],
);

/* ---------------------------------- Jobs ---------------------------------- */

/**
 * Durable background work (refunds, emails). A producer inserts the row in
 * the same transaction as the change that needs it, so the two commit or
 * roll back together; workers claim due rows with FOR UPDATE SKIP LOCKED.
 */
export const jobs = pgTable(
  "jobs",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    kind: text("kind").notNull(),
    payload: jsonb("payload").notNull(),
    status: text("status").notNull().default("QUEUED").$type<JobStatus>(),
    /** runs started so far, including one in progress */
    attempts: integer("attempts").notNull().default(0),
    runAfter: ts("run_after").notNull().defaultNow(),
    /** when the current run was claimed; a RUNNING job claimed long ago is taken over */
    lockedAt: ts("locked_at"),
    lastError: text("last_error"),
    /** optional: at most one QUEUED or RUNNING job holds a key, so the same work is never queued twice (customer emails) */
    dedupeKey: text("dedupe_key"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("jobs_due_idx").on(t.status, t.runAfter),
    check("jobs_status_ck", inList("status", JOB_STATUSES)),
    uniqueIndex("jobs_dedupe_open_uq").on(t.dedupeKey).where(sql`status in ('QUEUED', 'RUNNING')`),
  ],
);

/**
 * Customer emails that went out, one row per dedupe key (such as
 * order-placed:<orderId>). The email job checks it before sending and writes
 * it after, so a job that runs again never sends the same email twice.
 */
export const emailLog = pgTable(
  "email_log",
  {
    dedupeKey: text("dedupe_key").primaryKey(),
    kind: text("kind").notNull(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    sentAt: ts("sent_at").notNull().defaultNow(),
    providerMessageId: text("provider_message_id"),
  },
  (t) => [index("email_log_user_idx").on(t.userId)],
);

/* ---------------------------------- Files --------------------------------- */

const bytea = customType<{ data: Buffer }>({ dataType: () => "bytea" });

/**
 * Uploaded file bytes. Kept apart from the metadata so the storage can move to
 * object storage (S3 with KMS) without touching the tables that reference it.
 */
export const files = pgTable("files", {
  id: uuid("id").primaryKey().defaultRandom(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  sha256: text("sha256").notNull(),
  content: bytea("content").notNull(),
  createdAt: createdAt(),
});

/** Public images, such as product photos. Only files listed here are served without sign in; every other file stays private. */
export const media = pgTable("media", {
  id: uuid("id").primaryKey().defaultRandom(),
  fileId: uuid("file_id")
    .notNull()
    .references(() => files.id),
  kind: text("kind").notNull().default("PRODUCT_IMAGE").$type<"PRODUCT_IMAGE">(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  createdById: uuid("created_by_id"),
  createdAt: createdAt(),
});

/* --------------------------------- Support -------------------------------- */

/** Ticket numbers continue after the imported history: TK-60001, TK-60002, ... */
export const supportTicketSeq = pgSequence("support_ticket_seq", { startWith: 60001 });

export const supportTickets = pgTable(
  "support_tickets",
  {
    id: text("id").primaryKey(),
    subject: text("subject").notNull(),
    category: text("category").notNull().$type<TicketCategory>(),
    channel: text("channel").notNull().$type<TicketChannel>(),
    priority: text("priority").notNull().default("NORMAL").$type<TicketPriority>(),
    status: text("status").notNull().default("NEW").$type<TicketStatus>(),
    /** the customer; userId is set for customers with an AltasGoods account in this database */
    customerName: text("customer_name").notNull(),
    customerRef: text("customer_ref"),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    /** an order in this database, or a reference to an order from the imported history */
    orderId: text("order_id"),
    orderSnapshot: jsonb("order_snapshot").$type<OrderSnapshot>(),
    assigneeId: uuid("assignee_id").references(() => users.id, { onDelete: "set null" }),
    firstResponseAt: ts("first_response_at"),
    lastCustomerAt: ts("last_customer_at"),
    resolvedAt: ts("resolved_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("support_tickets_status_idx").on(t.status, t.priority),
    index("support_tickets_user_idx").on(t.userId),
    index("support_tickets_assignee_idx").on(t.assigneeId),
    check("support_tickets_status_ck", inList("status", TICKET_STATUSES)),
  ],
);

export const supportMessages = pgTable(
  "support_messages",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    ticketId: text("ticket_id")
      .notNull()
      .references(() => supportTickets.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().$type<"CUSTOMER" | "AGENT" | "SYSTEM" | "NOTE">(),
    author: text("author").notNull(),
    authorId: uuid("author_id"),
    body: text("body").notNull(),
    attachments: jsonb("attachments").notNull().$type<Attachment[]>().default([]),
    at: ts("at").notNull().defaultNow(),
  },
  (t) => [index("support_messages_ticket_idx").on(t.ticketId, t.at)],
);

/** Audit trail: every status, priority and assignment change and every action. */
export const supportEvents = pgTable(
  "support_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    ticketId: text("ticket_id")
      .notNull()
      .references(() => supportTickets.id, { onDelete: "cascade" }),
    type: text("type").notNull().$type<"CREATED" | "STATUS" | "PRIORITY" | "ASSIGNEE" | "ACTION" | "APPROVAL">(),
    fromValue: text("from_value"),
    toValue: text("to_value"),
    actor: text("actor").notNull(),
    actorId: uuid("actor_id"),
    at: ts("at").notNull().defaultNow(),
  },
  (t) => [index("support_events_ticket_idx").on(t.ticketId, t.at)],
);

/** Refunds, replacements and Guarantee claims raised from a ticket. */
export const supportActions = pgTable(
  "support_actions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    ticketId: text("ticket_id")
      .notNull()
      .references(() => supportTickets.id, { onDelete: "cascade" }),
    kind: text("kind").notNull().$type<TicketActionKind>(),
    status: text("status").notNull(),
    orderId: text("order_id"),
    amountPaise: paise("amount_paise"),
    details: jsonb("details").notNull().$type<Record<string, unknown>>().default({}),
    createdBy: text("created_by").notNull(),
    createdById: uuid("created_by_id"),
    decidedBy: text("decided_by"),
    decidedById: uuid("decided_by_id"),
    decidedAt: ts("decided_at"),
    createdAt: createdAt(),
  },
  (t) => [index("support_actions_ticket_idx").on(t.ticketId)],
);

/** Files attached to ticket messages (bytes live in the file store). */
export const supportAttachments = pgTable(
  "support_attachments",
  {
    id: uuid("id").primaryKey(),
    ticketId: text("ticket_id")
      .notNull()
      .references(() => supportTickets.id, { onDelete: "cascade" }),
    fileId: uuid("file_id")
      .notNull()
      .references(() => files.id),
    name: text("name").notNull(),
    mimeType: text("mime_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    uploadedById: uuid("uploaded_by_id"),
    createdAt: createdAt(),
  },
  (t) => [index("support_attachments_ticket_idx").on(t.ticketId)],
);

/* --------------------------------- Returns -------------------------------- */

/** Return numbers: RT-70001, RT-70002, ... */
export const returnSeq = pgSequence("return_seq", { startWith: 70001 });

/** One return per order line (spec 11.3), from request through pickup, QC and the resolution. */
export const returns = pgTable(
  "returns",
  {
    id: text("id").primaryKey(),
    orderId: text("order_id")
      .notNull()
      .references(() => orders.id),
    orderItemId: uuid("order_item_id")
      .notNull()
      .references(() => orderItems.id),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id),
    sellerId: text("seller_id")
      .notNull()
      .references(() => sellers.id),
    qty: integer("qty").notNull(),
    reasonCode: text("reason_code").notNull(),
    reasonLabel: text("reason_label").notNull(),
    /** STORE covers a defective, damaged or wrong item */
    fault: text("fault").notNull().$type<"STORE" | "LOGISTICS" | "CUSTOMER">(),
    comments: text("comments"),
    photos: jsonb("photos").notNull().$type<{ id: string; name: string }[]>().default([]),
    resolution: text("resolution").notNull().$type<"REFUND" | "REPLACEMENT" | "EXCHANGE">(),
    exchangeSize: text("exchange_size"),
    refundTo: text("refund_to").$type<"SOURCE" | "CREDITS" | "BANK">(),
    refundUpi: text("refund_upi"),
    refundAmountPaise: paise("refund_amount_paise").notNull().default(0),
    instantRefund: boolean("instant_refund").notNull().default(false),
    refundStatus: text("refund_status"),
    refundId: uuid("refund_id"),
    status: text("status").notNull().$type<ReturnStatus>(),
    pickupDate: text("pickup_date"),
    pickupSlot: text("pickup_slot"),
    address: jsonb("address").notNull().$type<AddressSnapshot>(),
    awb: text("awb"),
    qcNote: text("qc_note"),
    /** the store's note when it decides an out-of-policy return */
    decisionNote: text("seller_note"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index("returns_user_idx").on(t.userId, t.createdAt),
    index("returns_status_idx").on(t.status, t.updatedAt),
    index("returns_item_idx").on(t.orderItemId),
    check("returns_status_ck", inList("status", RETURN_STATUSES)),
  ],
);

export const returnEvents = pgTable(
  "return_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    returnId: text("return_id")
      .notNull()
      .references(() => returns.id, { onDelete: "cascade" }),
    fromStatus: text("from_status").$type<ReturnStatus>(),
    toStatus: text("to_status").notNull().$type<ReturnStatus>(),
    actor: text("actor").notNull().$type<Actor>(),
    note: text("note"),
    at: ts("at").notNull().defaultNow(),
  },
  (t) => [index("return_events_return_idx").on(t.returnId, t.at)],
);

/** Files a shopper uploads (return photos), owned by them until attached. */
export const customerUploads = pgTable("customer_uploads", {
  id: uuid("id").primaryKey().defaultRandom(),
  userId: uuid("user_id")
    .notNull()
    .references(() => users.id, { onDelete: "cascade" }),
  fileId: uuid("file_id")
    .notNull()
    .references(() => files.id),
  name: text("name").notNull(),
  mimeType: text("mime_type").notNull(),
  sizeBytes: integer("size_bytes").notNull(),
  createdAt: createdAt(),
});

/* ------------------------------- Admin ------------------------------- */

/** Who changed what in AltasGoods Control. Order and ticket histories keep their own detailed events. */
export const auditEvents = pgTable(
  "audit_events",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    actorId: uuid("actor_id").references(() => users.id, { onDelete: "set null" }),
    /** kept as written, so the log still reads well after an account is removed */
    actorName: text("actor_name").notNull(),
    /** entity.verb, for example product.update or settings.update */
    action: text("action").notNull(),
    entityType: text("entity_type").notNull(),
    entityId: text("entity_id"),
    summary: text("summary").notNull(),
    /** the fields that changed: { field: [before, after] } */
    changes: jsonb("changes").$type<Record<string, [unknown, unknown]>>(),
    createdAt: createdAt(),
  },
  (t) => [index("audit_events_created_idx").on(t.createdAt), index("audit_events_entity_idx").on(t.entityType, t.entityId)],
);

/** Store-wide settings, one row per group (only "store" today). */
export const storeSettings = pgTable("store_settings", {
  id: text("id").primaryKey(),
  value: jsonb("value").notNull().$type<Record<string, unknown>>(),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
  updatedAt: updatedAt(),
});

/** Storefront CMS: homepage hero slides and promo tiles, managed in AltasGoods Control. */
export const banners = pgTable(
  "banners",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    placement: text("placement").notNull().$type<"HERO" | "PROMO">(),
    eyebrow: text("eyebrow").notNull().default(""),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    /** the button on a hero slide; promo tiles are links as a whole */
    ctaLabel: text("cta_label").notNull().default(""),
    href: text("href").notNull(),
    /** /images/... shipped with the storefront, or /media/... uploaded in AltasGoods Control */
    image: text("image").notNull(),
    alt: text("alt").notNull().default(""),
    align: text("align").notNull().default("left").$type<"left" | "right">(),
    theme: text("theme").notNull().default("dark").$type<"dark" | "light">(),
    /** CSS object-position for the image, for example "70% center" */
    position: text("position").notNull().default("center"),
    sortOrder: integer("sort_order").notNull().default(0),
    active: boolean("active").notNull().default(true),
    startsAt: ts("starts_at"),
    endsAt: ts("ends_at"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [index("banners_placement_idx").on(t.placement, t.sortOrder)],
);

/**
 * Customer reviews. Only someone with a delivered order line for the product
 * can write one, once per product. Publishing one updates the product's
 * rating, rating_count and review_count as a running total.
 */
export const reviews = pgTable(
  "reviews",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    productId: text("product_id")
      .notNull()
      .references(() => products.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    orderItemId: uuid("order_item_id").references(() => orderItems.id, { onDelete: "set null" }),
    rating: integer("rating").notNull(),
    title: text("title").notNull(),
    body: text("body").notNull().default(""),
    status: text("status").notNull().$type<"PENDING" | "PUBLISHED" | "HIDDEN">(),
    /** the store's public reply, shown under the review */
    reply: text("reply"),
    repliedAt: ts("replied_at"),
    /** internal: why it was hidden, for the team */
    adminNote: text("admin_note"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex("reviews_user_product_uq").on(t.userId, t.productId),
    index("reviews_product_idx").on(t.productId, t.status, t.createdAt),
    index("reviews_status_idx").on(t.status, t.createdAt),
    check("reviews_rating_ck", sql`${t.rating} between 1 and 5`),
  ],
);

/* --------------------------- Editable storefront content --------------------------- */

/** One section of a content page. The body is Markdown (no raw HTML). */
export type ContentSection = { id: string; heading: string; body: string };

/** Policies and other pages written in sections. Edited in AltasGoods Control, Content. */
export const contentPages = pgTable("content_pages", {
  slug: text("slug").primaryKey(),
  kind: text("kind").notNull().default("policy").$type<"policy" | "page">(),
  title: text("title").notNull(),
  /** short label for navigation */
  nav: text("nav").notNull(),
  summary: text("summary").notNull().default(""),
  sections: jsonb("sections").notNull().$type<ContentSection[]>().default([]),
  /** slugs of other pages shown under "Related" */
  related: text("related")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  published: boolean("published").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
  updatedAt: updatedAt(),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
});

export const helpFaqs = pgTable("help_faqs", {
  id: text("id").primaryKey(),
  group: text("group").notNull(),
  q: text("q").notNull(),
  /** Markdown */
  a: text("a").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const helpTopics = pgTable("help_topics", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  /** a lucide icon name, drawn by the storefront's NamedIcon */
  icon: text("icon").notNull(),
  href: text("href").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const jobRoles = pgTable("job_roles", {
  slug: text("slug").primaryKey(),
  title: text("title").notNull(),
  team: text("team").notNull(),
  location: text("location").notNull(),
  type: text("type").notNull().default("Full time"),
  experience: text("experience").notNull().default(""),
  /** YYYY-MM-DD */
  posted: text("posted").notNull(),
  summary: text("summary").notNull().default(""),
  responsibilities: text("responsibilities")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  requirements: text("requirements")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  niceToHave: text("nice_to_have")
    .array()
    .notNull()
    .default(sql`'{}'::text[]`),
  published: boolean("published").notNull().default(true),
  sortOrder: integer("sort_order").notNull().default(0),
});

export const pressReleases = pgTable("press_releases", {
  slug: text("slug").primaryKey(),
  /** YYYY-MM-DD */
  date: text("date").notNull(),
  title: text("title").notNull(),
  summary: text("summary").notNull().default(""),
  category: text("category").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
});

/** The numbers, principles, milestones and offices of the About page: one row, id "about". */
export type AboutDoc = {
  numbers: { value: string; label: string }[];
  principles: { title: string; body: string }[];
  milestones: { date: string; title: string; body: string }[];
  offices: { city: string; note: string; address: string }[];
};
export const aboutContent = pgTable("about_content", {
  id: text("id").primaryKey(),
  doc: jsonb("doc").notNull().$type<AboutDoc>(),
  updatedAt: updatedAt(),
  updatedBy: uuid("updated_by").references(() => users.id, { onDelete: "set null" }),
});

/** "Brands in the spotlight" on the homepage. Hidden while the product is missing or not LIVE. */
export const brandSpotlights = pgTable("brand_spotlights", {
  id: uuid("id").primaryKey().defaultRandom(),
  brand: text("brand").notNull(),
  tagline: text("tagline").notNull().default(""),
  productId: text("product_id").references(() => products.id, { onDelete: "set null" }),
  /** background colour of the card, as #rrggbb */
  tone: text("tone").notNull().default("#f1efea"),
  image: text("image").notNull(),
  sortOrder: integer("sort_order").notNull().default(0),
  active: boolean("active").notNull().default(true),
});
