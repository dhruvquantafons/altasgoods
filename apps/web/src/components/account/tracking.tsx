import { Stepper, Timeline } from "@/components/ui/misc";
import type { Order } from "@/lib/types";
import { dateTimeLabel, trackIndex, trackSteps } from "./lib";

/** Horizontal Ordered > Packed > Shipped > Out for delivery > Delivered stepper. */
export function TrackingStepper({ order, className }: { order: Order; className?: string }) {
  const current = trackIndex(order.status);
  if (current < 0) return null;
  return <Stepper steps={trackSteps(order)} current={current} className={className} />;
}

/** Full event history, newest first, collapsed behind a disclosure. */
export function TrackingHistory({ order, awb }: { order: Order; awb: string }) {
  const events = [...order.timeline].reverse();
  return (
    <details className="group rounded-xl border border-line bg-ink-50/50 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-4 py-3 text-[13px] font-medium text-ink-800 hover:bg-ink-50">
        <span>
          See all updates <span className="font-normal text-ink-500">({events.length})</span>
        </span>
        <span className="flex items-center gap-2 text-xs font-normal text-ink-500">
          <span className="hidden sm:inline">Tracking ID</span>
          <span className="font-mono text-[12px] text-ink-700">{awb}</span>
          <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true" className="text-ink-400 transition-transform group-open:rotate-180">
            <path d="m6 9 6 6 6-6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </summary>
      <div className="border-t border-line px-4 pt-4 pb-4">
        <Timeline
          items={events.map((e, i) => ({
            title: e.label,
            time: dateTimeLabel(e.at),
            description: e.location,
            tone: i === 0 ? (e.status === "delivered" ? "success" : e.status === "cancelled" || e.status === "undelivered" ? "warning" : "brand") : "neutral",
          }))}
        />
      </div>
    </details>
  );
}
