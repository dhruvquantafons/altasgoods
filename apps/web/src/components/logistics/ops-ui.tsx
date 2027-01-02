/**
 * Small server-safe building blocks shared by the Hub Console and the Care Desk:
 * time and masking helpers, compact metric tiles, segmented progress, pagination.
 */
import Link from "next/link";
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import type { Tone } from "@/lib/status";
import { cn } from "@/lib/utils";

/* ------------------------------ Time ------------------------------ */

const TZ = "Asia/Kolkata";
const timeFmt = new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit", timeZone: TZ });
const dayFmt = new Intl.DateTimeFormat("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: TZ });
const shortFmt = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", timeZone: TZ });
const keyFmt = new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone: TZ });

/** "10:30 am" in IST. */
export function formatTime(d: string | Date) {
  return timeFmt.format(new Date(d));
}

/** "Thu, 1 Oct" in IST. */
export function formatDay(d: string | Date) {
  return dayFmt.format(new Date(d));
}

export function dayDiff(d: string | Date, now: number = Date.now()) {
  const a = new Date(keyFmt.format(new Date(d))).getTime();
  const b = new Date(keyFmt.format(now)).getTime();
  return Math.round((a - b) / 86_400_000);
}

/** "Today, 10:30 am", "Yesterday, 6:10 pm", "Tomorrow, 9:00 am" or "28 Sep, 3:20 pm". */
export function formatDayTime(d: string | Date) {
  const diff = dayDiff(d);
  const prefix = diff === 0 ? "Today" : diff === -1 ? "Yesterday" : diff === 1 ? "Tomorrow" : shortFmt.format(new Date(d));
  return `${prefix}, ${formatTime(d)}`;
}

/** "45 min", "2 h 10 min", "3 d 4 h". */
export function durationLabel(mins: number) {
  const m = Math.abs(Math.round(mins));
  if (m < 60) return `${m} min`;
  if (m < 1440) {
    const h = Math.floor(m / 60);
    const r = m % 60;
    return r ? `${h} h ${r} min` : `${h} h`;
  }
  const d = Math.floor(m / 1440);
  const h = Math.floor((m % 1440) / 60);
  return h ? `${d} d ${h} h` : `${d} d`;
}

/** Minutes from `now` until a timestamp (negative when in the past). */
export function minsUntil(d: string | Date, now: number = Date.now()) {
  return Math.round((new Date(d).getTime() - now) / 60_000);
}

/* ----------------------------- Masking ---------------------------- */

/** PII masking by default (section 8.2): "+91 98XXXXXX21". */
export function maskPhone(phone: string) {
  const d = phone.replace(/\D/g, "").slice(-10);
  return `+91 ${d.slice(0, 2)}XXXXXX${d.slice(-2)}`;
}

/* ------------------------------ Query ----------------------------- */

/** Builds "?a=1&b=2", dropping empty values. */
export function qs(params: Record<string, string | number | undefined | null>) {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") sp.set(k, String(v));
  const s = sp.toString();
  return s ? `?${s}` : "";
}

export function one(v: string | string[] | undefined) {
  return Array.isArray(v) ? v[0] : v;
}

/* ------------------------------ Atoms ----------------------------- */

export function Mono({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn("font-mono text-[13px] tracking-tight", className)}>{children}</span>;
}

const toneText: Record<Tone, string> = {
  neutral: "text-ink-900",
  info: "text-info-700",
  brand: "text-brand-700",
  success: "text-success-700",
  warning: "text-warning-700",
  danger: "text-danger-700",
  accent: "text-accent-700",
};

/**
 * Compact metric for dense strips: label, value, one line of context.
 * Use StatCard for the hero KPI row and this for secondary strips.
 */
export function MetricTile({
  label,
  value,
  hint,
  icon: Icon,
  tone = "neutral",
  href,
  className,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  tone?: Tone;
  href?: string;
  className?: string;
}) {
  const body = (
    <>
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-[12.5px] font-medium text-ink-500">{label}</p>
        {Icon && <Icon size={15} strokeWidth={1.8} className="shrink-0 text-ink-400" aria-hidden="true" />}
      </div>
      <p className={cn("mt-1.5 text-[22px] leading-none font-semibold tracking-tight tabular-nums", toneText[tone])}>{value}</p>
      {hint && <p className="mt-1.5 truncate text-xs text-ink-500">{hint}</p>}
    </>
  );
  const cls = cn("block min-w-0 rounded-[var(--radius-card)] border border-line bg-surface px-4 py-3.5 shadow-card", href && "transition-shadow hover:shadow-raised", className);
  return href ? (
    <Link href={href} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

/** Label and value in a single row, for side panels. */
export function KeyRow({ label, children, className }: { label: string; children: ReactNode; className?: string }) {
  return (
    <div className={cn("flex items-start justify-between gap-4 py-2 text-[13px]", className)}>
      <dt className="shrink-0 text-ink-500">{label}</dt>
      <dd className="min-w-0 text-right font-medium text-ink-900">{children}</dd>
    </div>
  );
}

/** URL driven pagination footer for operational lists. */
export function Pager({
  page,
  pageSize,
  total,
  hrefFor,
  label = "results",
}: {
  page: number;
  pageSize: number;
  total: number;
  hrefFor: (page: number) => string;
  label?: string;
}) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  const from = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const btn = "inline-flex h-8 items-center gap-1 rounded-lg border border-line-strong bg-white px-2.5 text-[13px] font-medium";
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-5 py-3 text-[13px] text-ink-500">
      <span>
        <span className="font-medium text-ink-800 tabular-nums">
          {from} to {to}
        </span>{" "}
        of <span className="font-medium text-ink-800 tabular-nums">{total.toLocaleString("en-IN")}</span> {label}
      </span>
      <div className="flex items-center gap-1.5">
        {page > 1 ? (
          <Link href={hrefFor(page - 1)} scroll={false} className={cn(btn, "text-ink-700 hover:bg-ink-50")}>
            <ChevronLeft size={15} aria-hidden="true" />
            Previous
          </Link>
        ) : (
          <span className={cn(btn, "text-ink-300")} aria-disabled="true">
            <ChevronLeft size={15} aria-hidden="true" />
            Previous
          </span>
        )}
        <span className="px-1.5 tabular-nums">
          {page} / {pages}
        </span>
        {page < pages ? (
          <Link href={hrefFor(page + 1)} scroll={false} className={cn(btn, "text-ink-700 hover:bg-ink-50")}>
            Next
            <ChevronRight size={15} aria-hidden="true" />
          </Link>
        ) : (
          <span className={cn(btn, "text-ink-300")} aria-disabled="true">
            Next
            <ChevronRight size={15} aria-hidden="true" />
          </span>
        )}
      </div>
    </div>
  );
}
