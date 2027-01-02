/**
 * Extra mock data for the AltasGoods Hub Console (logistics, FC Console, Rider app
 * preview) and the AltasGoods Care Desk. Deterministic and anchored to MOCK_EPOCH like the
 * rest of the mock layer. Each block mirrors an entity in
 * docs/research/01-marketplace-workflows.md section 12.
 */
import type { Customer, Ticket } from "../types";
import type { TicketPriority } from "../status";
import { between, MOCK_EPOCH, seeded, sum } from "../utils";
import { hourlyDeliveries } from "./logistics";
import { getOrder } from "./orders";
import { customers } from "./people";

/* ================================================================== */
/* Time helpers (Asia/Kolkata)                                         */
/* ================================================================== */

const nowIstMinutes = (MOCK_EPOCH.getUTCHours() * 60 + MOCK_EPOCH.getUTCMinutes() + 330) % 1440;

/** Midnight IST of the MOCK_EPOCH day. */
export const DAY_START = new Date(MOCK_EPOCH.getTime() - nowIstMinutes * 60_000);

/** ISO timestamp for a clock time on the MOCK_EPOCH day (dayOffset -1 is yesterday). */
export function istAt(hour: number, minute = 0, dayOffset = 0) {
  return new Date(DAY_START.getTime() + dayOffset * 86_400_000 + (hour * 60 + minute) * 60_000).toISOString();
}

/** Current hour of the day in IST (10 at 10:30 AM). */
export const NOW_HOUR = Math.floor(nowIstMinutes / 60);

/* ================================================================== */
/* Hub day: plan, completed hours and yesterday                        */
/* ================================================================== */

/** Hours of today's delivery window that have fully finished (8 AM and 9 AM at 10:30 AM). */
export const completedHours = hourlyDeliveries.filter((_, i) => (8 + i + 1) * 60 <= nowIstMinutes);

/** Deliveries in the running (incomplete) hour. Counted in totals, never charted. */
export const currentHourDelivered = hourlyDeliveries.find((_, i) => 8 + i === NOW_HOUR)?.delivered ?? 0;

export const HUB_DAY = {
  planned: sum(hourlyDeliveries, (h) => h.planned),
  deliveredSoFar: sum(completedHours, (h) => h.delivered) + currentHourDelivered,
  plannedSoFar: sum(completedHours, (h) => h.planned),
  deliveredCompletedHours: sum(completedHours, (h) => h.delivered),
  shift: "Morning shift, 7:00 AM to 4:00 PM",
  wave2At: istAt(13, 0),
  firstAttemptRate: 91.8,
  firstAttemptRateYesterday: 90.6,
  yesterdayDelivered: 0,
};

/** Yesterday's full-day deliveries per hour at the current hub (complete day). */
export const yesterdayHourly = hourlyDeliveries.map((h, i) => {
  const r = seeded(700 + i)();
  return { hour: h.hour, delivered: Math.round(h.planned * (0.9 + r * 0.14)) };
});
HUB_DAY.yesterdayDelivered = sum(yesterdayHourly, (h) => h.delivered);

/* ================================================================== */
/* Beats (delivery zones) served by Whitefield Delivery Hub            */
/* ================================================================== */

/* ================================================================== */
/* Associate profiles (supplements the shared associates list)         */
/* ================================================================== */

/* ================================================================== */
/* Runsheets (section 11.12)                                           */
/* ================================================================== */

/* ================================================================== */
/* Line haul, bags, inbound discrepancies                              */
/* ================================================================== */

/* ================================================================== */
/* NDR cases (section 11.7)                                            */
/* ================================================================== */

/* ================================================================== */
/* Reverse pickups (doorstep QC) and RTO back to sellers               */
/* ================================================================== */

/* ================================================================== */
/* COD: associate cash, deposits, bank slips, remittance (11.12)       */
/* ================================================================== */

/* ================================================================== */
/* FC Console snapshots (section 9.7)                                  */
/* ================================================================== */

/* ================================================================== */
/* Network: lanes and pincode directory                                */
/* ================================================================== */

/* ================================================================== */
/* Care Desk: agents, SLA policy, macros, articles, daily stats        */
/* ================================================================== */

export type AgentLevel = "L1" | "L2" | "Supervisor";
export type AgentPresence = "online" | "busy" | "away" | "offline";

export interface CareAgent {
  name: string;
  fullName: string;
  level: AgentLevel;
  team: string;
  presence: AgentPresence;
  activeChats: number;
  capacity: number;
  handledToday: number;
  handled7d: number;
  frtMins: number;
  ahtMins: number;
  csat: number;
  sla: number;
  qa: number;
  refundLimit: number;
  trend: number[];
}

const agentSeeds: [string, string, AgentLevel, string, AgentPresence][] = [
  ["Revathi S", "Revathi Subramanian", "L2", "Orders and delivery", "online"],
  ["Kabir Anand", "Kabir Anand", "L1", "Orders and delivery", "busy"],
  ["Megha Pillai", "Megha Pillai", "L2", "Returns and refunds", "online"],
  ["Joseph Mathew", "Joseph Mathew", "L1", "Payments", "busy"],
  ["Ayesha Siddiqui", "Ayesha Siddiqui", "L1", "Returns and refunds", "away"],
  ["Nitin Bhatt", "Nitin Bhatt", "L1", "Orders and delivery", "online"],
  ["Sana Mirza", "Sana Mirza", "L1", "Account", "online"],
  ["Rohan Pinto", "Rohan Pinto", "L2", "Escalations", "busy"],
  ["Divya Raman", "Divya Raman", "L1", "Payments", "offline"],
];

const LIMITS: Record<AgentLevel, number> = { L1: 2000, L2: 10000, Supervisor: 50000 };

export const careAgents: CareAgent[] = agentSeeds.map(([name, fullName, level, team, presence], i) => {
  const r = seeded(1200 + i);
  return {
    name,
    fullName,
    level,
    team,
    presence,
    activeChats: presence === "offline" || presence === "away" ? 0 : between(r, 0, 3),
    capacity: 3,
    handledToday: presence === "offline" ? 0 : between(r, 9, 24),
    handled7d: between(r, 140, 260),
    frtMins: Math.round((1.4 + r() * 4.2) * 10) / 10,
    ahtMins: Math.round((7 + r() * 9) * 10) / 10,
    csat: Math.round((84 + r() * 12) * 10) / 10,
    sla: Math.round((88 + r() * 11) * 10) / 10,
    qa: between(r, 78, 97),
    refundLimit: LIMITS[level],
    trend: Array.from({ length: 7 }, () => between(r, 18, 42)),
  };
});

/** The signed-in Care Desk user (matches the shell user, Revathi Subramanian). */
export const CURRENT_AGENT = careAgents[0]!;

export const SUPERVISOR = { name: "Arvind Menon", role: "Care Desk supervisor", limit: LIMITS.Supervisor };

const REPLY_WINDOW: Record<TicketPriority, [number, number]> = { urgent: [2, 24], high: [6, 90], normal: [12, 330], low: [40, 1500] };

/** Minutes since the customer's latest follow-up on an active ticket (deterministic per ticket). */
function followUpMins(t: Ticket) {
  const r = seeded(Number(t.id.replace(/\D/g, "")) || 1)();
  const [min, max] = REPLY_WINDOW[t.priority];
  return Math.round(min + r * (max - min));
}

export interface ThreadEntry {
  kind: "customer" | "agent" | "system" | "note";
  author: string;
  body: string;
  at: string;
}

const notesByCategory: Record<Ticket["category"], string> = {
  Delivery: "Checked the POD for this AWB: OTP was not used and the DA geo-tag is 380 m from the geocoded address. Raised a logistics investigation with Whitefield hub, response due in 24 hours.",
  "Return and refund": "Return was picked up with doorstep QC passed. Refund is waiting for seller QC grading at the FC. Auto-pass kicks in after 48 hours of receipt.",
  Payment: "Gateway shows the UPI payment as success after the order was abandoned at 30 minutes. Auto-refund T+1 is queued, ARN will be shared once posted.",
  "Product quality": "Customer shared 3 photos with visible crack on the display. Eligible for replacement within the 7 day window, stock available.",
  Account: "OTP delivery logs show DND filtering on the operator route. Switched the customer to the voice OTP fallback.",
  Other: "GSTIN validated on the GST portal. Business invoice can be regenerated by our finance team within the same month.",
};

const followUpBody: Record<"open" | "in_progress" | "escalated", string> = {
  open: "Following up on this. Could someone please look into it?",
  in_progress: "Any update on this? I have been waiting since yesterday.",
  escalated: "It has been more than two days now. I need this resolved today or I will raise a formal complaint.",
};

/** Keeps every entry in the past (shared mock messages can land after MOCK_EPOCH for fresh tickets). */
function clampToNow(entries: ThreadEntry[]) {
  entries.sort((a, b) => +new Date(a.at) - +new Date(b.at));
  let limit = MOCK_EPOCH.getTime() - 2 * 60_000;
  for (let i = entries.length - 1; i >= 0; i--) {
    const at = +new Date(entries[i]!.at);
    if (at > limit) entries[i]!.at = new Date(limit).toISOString();
    limit = Math.min(at, limit) - 3 * 60_000;
  }
  return entries;
}

/** Full conversation for the agent workspace: shared messages plus internal notes and follow-ups. */
export function ticketThread(t: Ticket): ThreadEntry[] {
  const entries: ThreadEntry[] = t.messages.map((m) => ({ kind: m.from, author: m.author, body: m.body, at: m.at }));
  const created = new Date(t.createdAt).getTime();
  if (t.status !== "open") {
    entries.push({ kind: "note", author: t.assignee ?? CURRENT_AGENT.name, body: notesByCategory[t.category], at: new Date(created + 3.2 * 3600_000).toISOString() });
  }
  if (t.status === "escalated") {
    entries.push({ kind: "system", author: "AltasGoods", body: "Escalated to the L2 specialist queue: resolution SLA at risk and customer asked for escalation.", at: new Date(Math.min(created + 21 * 3600_000, MOCK_EPOCH.getTime() - 3 * 3600_000)).toISOString() });
  }
  clampToNow(entries);
  if (t.status === "open" || t.status === "in_progress" || t.status === "escalated") {
    const lastAt = Math.max(...entries.map((e) => +new Date(e.at)));
    const at = MOCK_EPOCH.getTime() - followUpMins(t) * 60_000;
    if (at > lastAt + 30 * 60_000) entries.push({ kind: "customer", author: t.customerName, body: followUpBody[t.status], at: new Date(at).toISOString() });
  }
  return entries.sort((a, b) => +new Date(a.at) - +new Date(b.at));
}

/** Customer behind a ticket (via the linked order, else by name). */
export function ticketCustomer(t: Ticket): Customer | undefined {
  const order = t.orderId ? getOrder(t.orderId) : undefined;
  return customers.find((c) => c.id === order?.customerId) ?? customers.find((c) => c.name === t.customerName);
}

/* ================================================================== */
/* Shipment journey: route, scans, attempts and proof of delivery      */
/* ================================================================== */
