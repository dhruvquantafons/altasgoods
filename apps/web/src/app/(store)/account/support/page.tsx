import Link from "next/link";
import { ChevronRight, CreditCard, Mail, Package, PhoneCall, ShieldCheck, ShoppingBag, Ticket, Undo2, UserRound } from "lucide-react";
import { CUSTOMER_TICKET_STATUS, dateLabel, isActive, itemState, shortTitle } from "@/components/account/lib";
import { CallBackButton, ChatButton, GuaranteeClaimButton, RaiseTicketButton, TicketReplyButton } from "@/components/account/support-forms";
import { EmptyNote, Notice, Panel } from "@/components/account/ui";
import { ProductImage } from "@/components/commerce/product-image";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { IconTile } from "@/components/ui/misc";
import { PageHeader } from "@/components/ui/page-header";
import { loadAccountOrders } from "@/lib/api/account-orders";
import { api, currentUser } from "@/lib/api/server";
import { currentTime } from "@/lib/api/support";
import { getStoreSettings } from "@/lib/store-settings";
import { callBackAvailable, PLACEHOLDER_TEXT, realText } from "@/lib/legal";
import { Fact, Placeholder } from "@/components/store/placeholder";
import type { OrderStatus } from "@/lib/status";
import { UI_TICKET_STATUS } from "@/lib/support-status";
import { cn, formatPhone, timeAgo } from "@/lib/utils";

export const metadata = { title: "Help and support" };

const TOPICS = [
  { key: "delivery", label: "Delivery and tracking", body: "Late, missing or marked delivered", icon: Package },
  { key: "return", label: "Returns and refunds", body: "Pickups, replacements, refund status", icon: Undo2 },
  { key: "payment", label: "Payments", body: "Charges, EMI, UPI and Pay Later", icon: CreditCard },
  { key: "account", label: "Account and security", body: "Sign-in, OTP, profile and privacy", icon: UserRound },
];

const TOPIC_CATEGORY: Record<string, string> = {
  delivery: "Delivery",
  return: "Return and refund",
  cancel: "Delivery",
  payment: "Payment",
  account: "Account",
  other: "Other",
};

function issuesFor(status: OrderStatus) {
  if (isActive(status)) return ["Where is my order?", "Change delivery date", "Cancel an item", "Payment question"];
  if (status === "delivered") return ["Return or replace", "Item damaged or wrong", "Did not receive it", "Invoice and warranty"];
  if (status === "cancelled") return ["Refund status", "Why was it cancelled?"];
  return ["Refund status", "Something else"];
}

export default async function SupportPage(props: PageProps<"/account/support">) {
  const sp = await props.searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
  const focusId = one(sp.order);
  const topic = one(sp.topic);
  const [user, myOrders, convs, { company, grievance }] = await Promise.all([currentUser(), loadAccountOrders(), (async () => (await (await api()).GET("/v1/me/support/tickets")).data ?? [])(), getStoreSettings()]);
  const now = currentTime();
  const focus = focusId ? myOrders.find((o) => o.id === focusId) : undefined;
  const recent = [focus, ...myOrders.filter((o) => o.id !== focus?.id)].filter((o): o is NonNullable<typeof o> => Boolean(o)).slice(0, 4);
  const orderOptions = myOrders.slice(0, 12).map((o) => ({ id: o.id, label: `${o.id}, ${shortTitle(o.items[0]!.title)}` }));
  const openTickets = convs.filter((t) => !["RESOLVED", "CLOSED"].includes(t.status));
  const waiting = openTickets.find((t) => t.status === "PENDING_CUSTOMER");
  const chat = convs.find((t) => t.channel === "CHAT" && t.canReply && t.status !== "RESOLVED");
  const claims = convs.filter((t) => t.subject.startsWith("AltasGoods Guarantee claim"));
  const firstName = (user?.name ?? "").split(" ")[0];

  const ordersPanel = (
    <Panel title="Get help with a recent order" description="Pick an order and tell us what is wrong." bodyClassName="px-0 pb-1 sm:px-0">
      <ul className="divide-y divide-line">
        {recent.map((o) => {
          const st = itemState(o, o.items[0]!);
          const highlighted = o.id === focus?.id;
          return (
            <li key={o.id} className={highlighted ? "bg-brand-50/50" : undefined}>
              <div className="flex flex-col gap-3 px-5 py-4 sm:px-6">
                <div className="flex items-center gap-3.5">
                  <ProductImage src={o.items[0]!.image} alt="" size={48} rounded="md" />
                  <div className="min-w-0 flex-1">
                    <Link href={`/account/orders/${o.id}`} className="block truncate text-[13.5px] font-medium text-ink-900 hover:text-brand-700">
                      {o.items[0]!.title}
                      {o.items.length > 1 && <span className="font-normal text-ink-500"> and {o.items.length - 1} more</span>}
                    </Link>
                    <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-500">
                      <StatusBadge meta={st.meta} size="sm" />
                      <span className="font-mono text-[12px]">{o.id}</span>
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 sm:pl-[62px]">
                  {issuesFor(o.status).map((q) => (
                    <Link
                      key={q}
                      href={q === "Return or replace" ? `/account/orders/${o.id}/return` : q === "Cancel an item" || q === "Where is my order?" ? `/account/orders/${o.id}` : `/account/support?order=${o.id}&chat=1`}
                      className="inline-flex h-8 items-center rounded-full border border-line bg-surface px-3 text-[12.5px] font-medium text-ink-700 transition-colors hover:border-brand-300 hover:text-brand-700"
                    >
                      {q}
                    </Link>
                  ))}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <div className="border-t border-line px-5 py-3 sm:px-6">
        <Link href="/account/orders" className="text-[13px] font-medium text-brand-700 hover:underline">
          See all orders
        </Link>
      </div>
    </Panel>
  );

  const ticketsPanel = (
    <Panel title="My tickets" description={`${openTickets.length} open`} bodyClassName="px-0 pb-1 sm:px-0">
      <ul className="divide-y divide-line">
        {convs.map((t) => {
          const last = t.messages.at(-1);
          return (
            <li key={t.id} className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-start sm:gap-6 sm:px-6">
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[13.5px] font-semibold text-ink-900">{t.subject}</p>
                </div>
                <p className="mt-0.5 text-xs text-ink-500">
                  <span className="font-mono text-[12px] text-ink-700">{t.id}</span> · {t.category}
                  {t.orderId && (
                    <>
                      {" "}
                      ·{" "}
                      <Link href={`/account/orders/${t.orderId}`} className="font-mono text-[12px] text-brand-700 hover:underline">
                        {t.orderId}
                      </Link>
                    </>
                  )}{" "}
                  · Opened {dateLabel(t.createdAt)}
                </p>
                {last && (
                  <p className="mt-2 line-clamp-3 rounded-lg bg-ink-50 px-3 py-2 text-[13px] whitespace-pre-line text-ink-700">
                    <span className="font-medium text-ink-900">{last.kind === "CUSTOMER" ? "You" : last.author}:</span> {last.body}
                  </p>
                )}
              </div>
              <div className="flex shrink-0 flex-row items-center gap-3 sm:flex-col sm:items-end sm:gap-1.5">
                <StatusBadge meta={CUSTOMER_TICKET_STATUS[UI_TICKET_STATUS[t.status]]} size="sm" />
                <p className="text-xs text-ink-500">Updated {timeAgo(t.updatedAt, now)}</p>
                {t.status === "RESOLVED" ? <TicketReplyButton ticketId={t.id} label="Reopen" reopen /> : t.canReply && <TicketReplyButton ticketId={t.id} label="Reply" />}
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );

  const topicsPanel = (
    <Panel title="Browse help topics">
      <ul className="grid gap-3 sm:grid-cols-2">
        {TOPICS.map((tp) => (
          <li key={tp.key}>
            <Link href={`/account/support?topic=${tp.key}`} scroll={false} className="lit group flex h-full items-center gap-3.5 rounded-xl border border-line p-4">
              <IconTile icon={tp.icon} className="transition-transform duration-300 group-hover:scale-110 group-hover:-rotate-6" />
              <span className="min-w-0 flex-1">
                <span className="block text-[13.5px] font-semibold text-ink-900 group-hover:text-brand-700">{tp.label}</span>
                <span className="mt-0.5 block text-xs text-ink-500">{tp.body}</span>
              </span>
              <ChevronRight size={15} className="shrink-0 text-ink-300 transition group-hover:translate-x-1 group-hover:text-brand-600" aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </Panel>
  );

  return (
    <>
      <PageHeader
        title="Help and support"
        description="Get help with an order in a couple of taps, or reach AltasGoods Care any time, day or night."
        actions={
          <>
            <RaiseTicketButton orders={orderOptions} defaultOrderId={focus?.id} defaultCategory={topic ? TOPIC_CATEGORY[topic] : undefined} autoOpen={Boolean(topic && topic !== "guarantee")} />
            <ChatButton autoOpen={one(sp.chat) === "1"} orderLabel={focus?.id} firstName={firstName} conversation={chat} />
          </>
        }
      />

      {waiting && (
        <Notice tone="warning" title="We are waiting for your reply" className="mb-6">
          Ticket {waiting.id}, {waiting.subject.toLowerCase()}, needs an answer from you so we can finish looking into it.
        </Notice>
      )}

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-6">
          {/* whatever has something in it comes first; what is still empty sits together below */}
          {recent.length > 0 && ordersPanel}
          {convs.length > 0 && ticketsPanel}
          {topicsPanel}
          {(!recent.length || !convs.length) && (
            <div className={cn("grid flex-1 gap-6", !recent.length && !convs.length && "md:grid-cols-2")}>
              {!recent.length && (
                <Panel title="Get help with a recent order">
                  <EmptyNote
                    icon={ShoppingBag}
                    title="No orders yet"
                    action={
                      <ButtonLink href="/s" size="sm" variant="secondary">
                        Start shopping
                      </ButtonLink>
                    }
                  >
                    Once you order, pick it here to track it, return it or report a problem.
                  </EmptyNote>
                </Panel>
              )}
              {!convs.length && (
                <Panel title="My tickets">
                  <EmptyNote
                    icon={Ticket}
                    title="No tickets yet"
                    action={
                      <ButtonLink href="/account/support?topic=other" scroll={false} size="sm" variant="secondary">
                        Ask a question
                      </ButtonLink>
                    }
                  >
                    Raise a ticket and it shows up here, with every reply from AltasGoods Care.
                  </EmptyNote>
                </Panel>
              )}
            </div>
          )}
        </div>

        <div className="min-w-0">
          {/* beside a long list the cards stay in view; beside a short one they end level with it */}
          <div className={cn("flex flex-col gap-6", recent.length || convs.length ? "xl:sticky xl:top-30" : "h-full")}>
            <section className="lit lit-still relative overflow-hidden rounded-[var(--radius-card)] bg-brand-950 p-5 text-white sm:p-6">
              <div className="pointer-events-none absolute -top-20 -right-16 size-56 rounded-full bg-brand-600/40 blur-3xl" aria-hidden="true" />
              <div className="relative">
                <p className="text-[13px] font-medium text-brand-200">AltasGoods Care</p>
                <p className="mt-1 font-display text-lg font-semibold">Talk to a person, 24 x 7</p>
                <p className="mt-1.5 text-sm text-brand-100">Average wait right now is under a minute.</p>
                <div className="mt-4 flex flex-col gap-2">
                  <ChatButton orderLabel={focus?.id} firstName={firstName} conversation={chat} variant="secondary" className="w-full" />
                  {user?.phone && callBackAvailable(company) && <CallBackButton phone={formatPhone(user.phone)} className="w-full text-white hover:bg-veil/10" />}
                  {user?.phone && !callBackAvailable(company) && (
                    <p className="flex flex-wrap items-center justify-center gap-2 text-xs text-brand-100">
                      Call backs: <Placeholder>{PLACEHOLDER_TEXT}</Placeholder>
                    </p>
                  )}
                </div>
              </div>
            </section>

            <Panel title="AltasGoods Guarantee" className="flex-1" action={<ShieldCheck size={18} className="text-brand-600" aria-hidden="true" />}>
              <p className="text-[13px] leading-relaxed text-pretty text-ink-600">
                If an item never arrives, is not what was described, or a refund is not issued, we step in.
              </p>
              <ul className="mt-3 flex list-disc flex-col gap-1.5 pl-4 text-xs text-ink-600 marker:text-brand-600">
                <li>File within 90 days of the latest promised date</li>
                <li>For damaged or different items, open a return first and wait 48 hours</li>
                <li>We decide within 7 days and refund you directly</li>
              </ul>
              <GuaranteeClaimButton orders={orderOptions} defaultOrderId={focus?.id} autoOpen={topic === "guarantee"} className="mt-4 w-full" />
              {!orderOptions.length && <p className="mt-2 text-center text-xs text-ink-500">You can file a claim once you have an order.</p>}
              {claims.length > 0 && (
                <div className="mt-5 border-t border-line pt-4">
                  <p className="text-xs font-semibold tracking-wide text-ink-500 uppercase">Your claims</p>
                  {claims.map((c) => (
                    <div key={c.id} className="mt-2.5">
                      <p className="text-[13px] font-medium text-ink-900">{c.subject.replace("AltasGoods Guarantee claim: ", "")}</p>
                      <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-ink-500">
                        <Badge size="sm" tone={c.status === "RESOLVED" || c.status === "CLOSED" ? "success" : "info"} dot>
                          {CUSTOMER_TICKET_STATUS[UI_TICKET_STATUS[c.status]].label}
                        </Badge>
                        <span>
                          <span className="font-mono">{c.id}</span>, {c.orderId ?? ""}, {dateLabel(c.createdAt)}
                        </span>
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </Panel>
          </div>
        </div>
      </div>

      <Panel title="Grievance Officer" className="mt-6">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between md:gap-10">
          <p className="max-w-xl text-[13px] leading-relaxed text-ink-600">
            Not happy with how we handled something? Our Grievance Officer acknowledges within {grievance.ackHours} hours and resolves within {grievance.resolutionDays} days.
          </p>
          {[grievance.name, grievance.email, grievance.phone, grievance.address].some((v) => realText(v)) ? (
            <div className="shrink-0 text-[13px] text-ink-700">
              <p className="font-medium text-ink-900">
                <Fact value={grievance.name} />
              </p>
              <ul className="mt-1.5 flex flex-wrap gap-x-5 gap-y-1.5">
                <li className="flex items-center gap-2">
                  <Mail size={14} className="text-ink-400" aria-hidden="true" />
                  <Fact value={grievance.email} link="mailto" className="hover:text-brand-700 hover:underline" />
                </li>
                <li className="flex items-center gap-2">
                  <PhoneCall size={14} className="text-ink-400" aria-hidden="true" />
                  <Fact value={grievance.phone} link="tel" className="hover:text-brand-700 hover:underline" />
                </li>
              </ul>
              <p className="mt-1.5 max-w-sm text-xs text-ink-500">
                <Fact value={company.legalName} />, <Fact value={grievance.address} />
              </p>
            </div>
          ) : (
            <Placeholder>Officer details to be added by the store</Placeholder>
          )}
        </div>
      </Panel>
    </>
  );
}
