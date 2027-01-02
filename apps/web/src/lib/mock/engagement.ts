import type { Coupon, Ticket } from "../types";
import type { OrderStatus, TicketPriority, TicketStatus } from "../status";
import { MOCK_EPOCH, pick, seeded } from "../utils";
import { orders } from "./orders";

/* ------------------------------- Tickets ------------------------------ */

/** Template: category, subject, opening message, order states the complaint makes sense for (none = no order). */
const ticketTemplates: [Ticket["category"], string, string, OrderStatus[]][] = [
  ["Delivery", "Order not delivered but marked as delivered", "Hi, the app shows my order as delivered yesterday evening but I have not received anything. Please check with the delivery person.", ["delivered"]],
  ["Delivery", "Delivery delayed beyond promised date", "My order is still showing in transit and the promised date is close. Can you share an update?", ["in_transit", "shipped", "undelivered"]],
  ["Return and refund", "Refund not received after return pickup", "The return was picked up a few days ago but I have not received my refund yet.", ["returned", "return_requested"]],
  ["Return and refund", "Return request rejected", "My return request was rejected saying the product is not eligible, but the item is clearly defective.", ["delivered", "return_requested"]],
  ["Payment", "Amount debited but order not placed", "Money was debited from my UPI account but the order failed. Please help me get the amount back.", ["pending_payment", "cancelled"]],
  ["Payment", "EMI not applied on credit card", "I chose no cost EMI at checkout but my bank has charged the full amount.", ["confirmed", "packed", "ready_to_ship", "shipped", "in_transit", "delivered"]],
  ["Product quality", "Received damaged product", "The product I received is damaged. I want a replacement as soon as possible.", ["delivered"]],
  ["Product quality", "Wrong colour delivered", "I ordered a different colour from the one I received.", ["delivered"]],
  ["Account", "Unable to log in with OTP", "I am not receiving the OTP on my registered mobile number.", []],
  ["Delivery", "My order was cancelled without a reason", "My order was cancelled. I want to know why and when the item will be back.", ["cancelled"]],
  ["Other", "Need GST invoice for business purchase", "Please share a GST invoice with my company GSTIN for order reimbursement.", ["delivered"]],
];

/** Resolution targets by priority (spec 11.11): urgent P1 24 h, high P2 48 h, normal P3 72 h, low P4 7 days. */
export const TICKET_RESOLUTION_HOURS: Record<TicketPriority, number> = { urgent: 24, high: 48, normal: 72, low: 168 };

const agents = ["Revathi S", "Kabir Anand", "Megha Pillai", "Joseph Mathew", "Ayesha Siddiqui"];
const tr = seeded(2718);
const clamp = (ms: number) => new Date(Math.min(ms, MOCK_EPOCH.getTime() - 5 * 60_000)).toISOString();

export const tickets: Ticket[] = Array.from({ length: 48 }, (_, i) => {
  const [category, subject, body, fits] = ticketTemplates[i % ticketTemplates.length]!;
  const candidates = fits.length ? orders.filter((o) => fits.includes(o.status)) : orders;
  const order = candidates[(i * 7) % candidates.length] ?? orders[i % orders.length]!;
  const status = pick(tr, ["open", "open", "in_progress", "in_progress", "awaiting_customer", "escalated", "resolved", "resolved", "closed"] as TicketStatus[]);
  const priority = pick(tr, ["normal", "normal", "high", "low", "urgent"] as TicketPriority[]);
  const channel = pick(tr, ["chat", "chat", "app", "email", "phone"] as Ticket["channel"][]);
  const active = !["resolved", "closed"].includes(status);
  // active work is recent; resolved and closed tickets go back up to 9 days
  const ageHours = active ? 0.3 + Math.pow(tr(), 1.6) * (priority === "low" ? 96 : 40) : 24 + tr() * 190;
  // the complaint can never predate the order it is about
  const createdMs = Math.max(MOCK_EPOCH.getTime() - ageHours * 3600_000, new Date(order.placedAt).getTime() + 30 * 60_000);
  const createdAt = new Date(Math.min(createdMs, MOCK_EPOCH.getTime() - 10 * 60_000));
  const assignee = status === "open" && tr() < 0.6 ? undefined : pick(tr, agents);
  const via = { chat: "chat", app: "the app", email: "email", phone: "a phone call" }[channel];
  const messages: Ticket["messages"] = [
    { from: "customer", author: order.customerName, body, at: createdAt.toISOString() },
    { from: "system", author: "AltasGoods", body: `Ticket created via ${via}.${fits.length ? ` Linked to order ${order.id}.` : ""}`, at: clamp(createdAt.getTime() + 60_000) },
  ];
  if (status !== "open")
    messages.push({ from: "agent", author: assignee ?? "Support", body: "Thank you for reaching out. I have checked this and raised it with the concerned team. I will update you as soon as I hear back.", at: clamp(createdAt.getTime() + 40 * 60_000) });
  if (status === "awaiting_customer")
    messages.push({ from: "agent", author: assignee ?? "Support", body: "Could you please share a photo of the product and the packaging so we can process this faster?", at: clamp(createdAt.getTime() + 90 * 60_000) });
  return {
    id: `TK-${String(51840 + i * 17)}`,
    subject,
    customerName: order.customerName,
    orderId: fits.length ? order.id : undefined,
    category,
    channel,
    priority,
    status,
    assignee,
    createdAt: createdAt.toISOString(),
    updatedAt: messages.at(-1)!.at,
    slaDueAt: new Date(createdAt.getTime() + TICKET_RESOLUTION_HOURS[priority] * 3600_000).toISOString(),
    messages,
  };
}).sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));

/* ------------------------------- Coupons ------------------------------ */

export const coupons: Coupon[] = [
  { id: "cp-1", code: "BIGDAYS10", description: "10% off sitewide during AltasGoods Big Days", type: "percent", value: 10, maxDiscount: 1500, minOrder: 999, usage: 48210, limit: 100000, startsAt: "2026-09-26T00:00:00+05:30", endsAt: "2026-10-05T23:59:00+05:30", status: "active", fundedBy: "blubuy" },
  { id: "cp-2", code: "BLUFIRST", description: "Flat 200 off on your first order", type: "flat", value: 200, minOrder: 499, usage: 12904, limit: 50000, startsAt: "2026-01-01T00:00:00+05:30", endsAt: "2026-12-31T23:59:00+05:30", status: "active", fundedBy: "blubuy" },
  { id: "cp-3", code: "UPI150", description: "Flat 150 off on UPI payments above 1,999", type: "flat", value: 150, minOrder: 1999, usage: 30877, limit: 60000, startsAt: "2026-09-20T00:00:00+05:30", endsAt: "2026-10-10T23:59:00+05:30", status: "active", fundedBy: "bank" },
  { id: "cp-5", code: "APEXAUDIO", description: "Apex Retail: 12% off headphones and speakers", type: "percent", value: 12, maxDiscount: 2000, minOrder: 2999, usage: 642, limit: 2000, startsAt: "2026-09-26T00:00:00+05:30", endsAt: "2026-10-05T23:59:00+05:30", status: "active", fundedBy: "seller" },
  { id: "cp-6", code: "DIWALI25", description: "Diwali specials, up to 25% off home decor", type: "percent", value: 25, maxDiscount: 2500, minOrder: 1999, usage: 0, limit: 40000, startsAt: "2026-10-28T00:00:00+05:30", endsAt: "2026-11-09T23:59:00+05:30", status: "scheduled", fundedBy: "blubuy" },
  { id: "cp-7", code: "HDFC1500", description: "Instant 1,500 off on HDFC credit cards", type: "flat", value: 1500, minOrder: 14999, usage: 6230, limit: 20000, startsAt: "2026-09-26T00:00:00+05:30", endsAt: "2026-10-05T23:59:00+05:30", status: "active", fundedBy: "bank" },
  { id: "cp-8", code: "MONSOON15", description: "Monsoon sale 15% off fashion", type: "percent", value: 15, maxDiscount: 800, minOrder: 999, usage: 22145, limit: 30000, startsAt: "2026-07-01T00:00:00+05:30", endsAt: "2026-07-31T23:59:00+05:30", status: "expired", fundedBy: "blubuy" },
  { id: "cp-9", code: "APEXKITCHEN", description: "Apex Retail: 300 off kitchen appliances", type: "flat", value: 300, minOrder: 2999, usage: 118, limit: 1000, startsAt: "2026-09-15T00:00:00+05:30", endsAt: "2026-10-15T23:59:00+05:30", status: "paused", fundedBy: "seller" },
];
