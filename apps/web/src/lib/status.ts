/**
 * Canonical state machines for AltasGoods. Every dashboard renders statuses through
 * these maps so a status always has the same label and colour everywhere.
 * See docs/architecture/state-machines.md for the transition rules.
 */

export type Tone = "neutral" | "info" | "brand" | "success" | "warning" | "danger" | "accent";

export interface StatusMeta {
  label: string;
  tone: Tone;
  description?: string;
}

type StatusMap<K extends string> = Record<K, StatusMeta>;

/* ------------------------------- Order ------------------------------- */

export type OrderStatus =
  | "pending_payment"
  | "placed"
  | "confirmed"
  | "packed"
  | "ready_to_ship"
  | "shipped"
  | "in_transit"
  | "out_for_delivery"
  | "delivered"
  | "cancelled"
  | "undelivered"
  | "rto_in_transit"
  | "returned_to_seller"
  | "return_requested"
  | "returned";

export const ORDER_STATUS: StatusMap<OrderStatus> = {
  pending_payment: { label: "Payment pending", tone: "neutral", description: "Awaiting payment confirmation from the gateway" },
  placed: { label: "Placed", tone: "info", description: "Order received, waiting for seller confirmation" },
  confirmed: { label: "Confirmed", tone: "info", description: "Seller accepted the order" },
  packed: { label: "Packed", tone: "brand", description: "Packed, invoice and label generated" },
  ready_to_ship: { label: "Ready to ship", tone: "brand", description: "Manifested and awaiting pickup" },
  shipped: { label: "Shipped", tone: "brand", description: "Picked up by AltasGoods Logistics" },
  in_transit: { label: "In transit", tone: "brand", description: "Moving between hubs" },
  out_for_delivery: { label: "Out for delivery", tone: "accent", description: "With a delivery associate today" },
  delivered: { label: "Delivered", tone: "success" },
  cancelled: { label: "Cancelled", tone: "neutral" },
  undelivered: { label: "Delivery failed", tone: "warning", description: "Delivery attempt failed, re-attempt scheduled" },
  rto_in_transit: { label: "Returning to seller", tone: "danger", description: "Return to origin after failed attempts" },
  returned_to_seller: { label: "Returned to seller", tone: "neutral" },
  return_requested: { label: "Return requested", tone: "warning" },
  returned: { label: "Returned", tone: "neutral" },
};

/** Allowed forward transitions. Anything not listed is rejected by the backend. */
export const ORDER_TRANSITIONS: Record<OrderStatus, OrderStatus[]> = {
  pending_payment: ["placed", "cancelled"],
  placed: ["confirmed", "cancelled"],
  confirmed: ["packed", "cancelled"],
  packed: ["ready_to_ship", "cancelled"],
  ready_to_ship: ["shipped", "cancelled"],
  shipped: ["in_transit"],
  in_transit: ["out_for_delivery", "rto_in_transit"],
  out_for_delivery: ["delivered", "undelivered"],
  undelivered: ["out_for_delivery", "rto_in_transit"],
  rto_in_transit: ["returned_to_seller"],
  returned_to_seller: [],
  delivered: ["return_requested"],
  return_requested: ["returned", "delivered"],
  returned: [],
  cancelled: [],
};

/** Customer-facing progress steps used by the tracking timeline. */
export const ORDER_TRACKING_STEPS: { key: OrderStatus; label: string }[] = [
  { key: "placed", label: "Ordered" },
  { key: "packed", label: "Packed" },
  { key: "shipped", label: "Shipped" },
  { key: "out_for_delivery", label: "Out for delivery" },
  { key: "delivered", label: "Delivered" },
];

/* ------------------------------ Return ------------------------------- */

export type ReturnStatus =
  | "requested"
  | "approved"
  | "rejected"
  | "pickup_scheduled"
  | "picked_up"
  | "received"
  | "qc_passed"
  | "qc_failed"
  | "refund_initiated"
  | "replacement_shipped"
  | "completed"
  | "cancelled";

export const RETURN_STATUS: StatusMap<ReturnStatus> = {
  requested: { label: "Requested", tone: "warning" },
  approved: { label: "Approved", tone: "info" },
  rejected: { label: "Rejected", tone: "danger" },
  pickup_scheduled: { label: "Pickup scheduled", tone: "info" },
  picked_up: { label: "Picked up", tone: "brand" },
  received: { label: "Received", tone: "brand" },
  qc_passed: { label: "QC passed", tone: "success" },
  qc_failed: { label: "QC failed", tone: "danger" },
  refund_initiated: { label: "Refund initiated", tone: "accent" },
  replacement_shipped: { label: "Replacement shipped", tone: "brand" },
  completed: { label: "Completed", tone: "success" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

/* ------------------------------ Refund ------------------------------- */

export type RefundStatus = "initiated" | "processing" | "completed" | "failed";

export const REFUND_STATUS: StatusMap<RefundStatus> = {
  initiated: { label: "Initiated", tone: "info" },
  processing: { label: "Processing", tone: "brand" },
  completed: { label: "Completed", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
};

/* ------------------------------ Payment ------------------------------ */

export type PaymentMethod = "upi" | "card" | "netbanking" | "wallet" | "emi" | "paylater" | "cod" | "giftcard";

export const PAYMENT_METHOD: Record<PaymentMethod, string> = {
  upi: "UPI",
  card: "Credit / Debit card",
  netbanking: "Net banking",
  wallet: "Wallet balance",
  emi: "EMI",
  paylater: "AltasGoods Pay Later",
  cod: "Cash on delivery",
  giftcard: "Gift card",
};

export type PaymentStatus =
  | "pending"
  | "authorized"
  | "captured"
  | "failed"
  | "refunded"
  | "partially_refunded"
  | "cod_pending"
  | "cod_collected";

export const PAYMENT_STATUS: StatusMap<PaymentStatus> = {
  pending: { label: "Pending", tone: "neutral" },
  authorized: { label: "Authorised", tone: "info" },
  captured: { label: "Paid", tone: "success" },
  failed: { label: "Failed", tone: "danger" },
  refunded: { label: "Refunded", tone: "neutral" },
  partially_refunded: { label: "Part refunded", tone: "warning" },
  cod_pending: { label: "COD due", tone: "warning" },
  cod_collected: { label: "COD collected", tone: "success" },
};

/* ------------------------------ Listing ------------------------------ */

export type ListingStatus =
  | "draft"
  | "pending_review"
  | "live"
  | "inactive"
  | "out_of_stock"
  | "suppressed"
  | "rejected"
  | "blocked";

/* ------------------------------ Shipment ----------------------------- */

export type ShipmentStatus =
  | "manifested"
  | "pickup_scheduled"
  | "picked_up"
  | "at_origin_hub"
  | "in_transit"
  | "at_destination_hub"
  | "out_for_delivery"
  | "delivered"
  | "ndr"
  | "rto_initiated"
  | "rto_in_transit"
  | "rto_delivered"
  | "lost"
  | "damaged";

/* ------------------------------- Support ----------------------------- */

export type TicketStatus = "open" | "in_progress" | "awaiting_customer" | "pending_internal" | "escalated" | "resolved" | "reopened" | "closed";
export type TicketPriority = "low" | "normal" | "high" | "urgent";

export const TICKET_STATUS: StatusMap<TicketStatus> = {
  open: { label: "Open", tone: "info" },
  in_progress: { label: "In progress", tone: "brand" },
  awaiting_customer: { label: "Awaiting customer", tone: "neutral" },
  pending_internal: { label: "Pending internal", tone: "accent" },
  escalated: { label: "Escalated", tone: "danger" },
  resolved: { label: "Resolved", tone: "success" },
  reopened: { label: "Reopened", tone: "warning" },
  closed: { label: "Closed", tone: "neutral" },
};

export const TICKET_PRIORITY: StatusMap<TicketPriority> = {
  low: { label: "Low", tone: "neutral" },
  normal: { label: "Normal", tone: "info" },
  high: { label: "High", tone: "warning" },
  urgent: { label: "Urgent", tone: "danger" },
};

/* ------------------------------ Marketing ---------------------------- */

export type CouponStatus = "scheduled" | "active" | "paused" | "expired";
