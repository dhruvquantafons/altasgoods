import Link from "next/link";
import { Fact, Placeholder } from "@/components/store/placeholder";
import { companyLegalName, realText } from "@/lib/legal";
import { Building2, Headset, Mail, Phone, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { STORE_CONTAINER } from "./store-header";

interface FooterProps {
  company: { legalName: string; cin: string; gstin: string; registeredOffice: string; customerCare: string; customerCareHours: string; email: string };
  codEnabled: boolean;
  grievance: { name: string; designation: string; email: string; phone: string; hours: string; ackHours: number; resolutionDays: number };
}

const columns = [
  {
    title: "About",
    links: [
      { label: "About AltasGoods", href: "/about" },
      { label: "Careers", href: "/careers" },
      { label: "Press", href: "/press" },
      { label: "Big Days sale", href: "/deals" },
    ],
  },
  {
    title: "Help",
    links: [
      { label: "Help centre", href: "/help" },
      { label: "Track your order", href: "/account/orders" },
      { label: "Payments", href: "/policies/payments" },
      { label: "AltasGoods Guarantee", href: "/policies/guarantee" },
      { label: "Contact us", href: "/contact" },
    ],
  },
  {
    title: "Policy",
    links: [
      { label: "Returns policy", href: "/policies/returns" },
      { label: "Shipping policy", href: "/policies/shipping" },
      { label: "Cancellation policy", href: "/policies/cancellation" },
      { label: "Terms of use", href: "/policies/terms" },
      { label: "Privacy", href: "/policies/privacy" },
      { label: "Grievance redressal", href: "/policies/grievance" },
    ],
  },
];

/** What checkout offers; cash on delivery only while Settings has it switched on. */
const payments = ["UPI", "Credit cards", "Debit cards", "Net banking", "EMI", "Pay Later"];

/** Whether the store has supplied any of these details; a block with none shows one placeholder, not a stack of them. */
const anySet = (...values: string[]) => values.some((v) => realText(v));

export function StoreFooter({ company, grievance, codEnabled }: FooterProps) {
  return (
    <footer className="mt-auto bg-brand-950 text-brand-100">
      <div className={`${STORE_CONTAINER} grid grid-cols-2 gap-x-6 gap-y-10 py-12 lg:grid-cols-[1.3fr_repeat(3,1fr)]`}>
        <div className="col-span-2 max-w-sm lg:col-span-1">
          <Logo inverted />
          <p className="mt-4 text-sm leading-relaxed text-brand-200">
            Honest prices, real delivery dates and easy returns. Every order is sold, packed and shipped by AltasGoods.
          </p>
        </div>
        {columns.map((col) => (
          <nav key={col.title} aria-label={col.title}>
            <p className="text-xs font-semibold tracking-wider text-brand-300 uppercase">{col.title}</p>
            <ul className="mt-4 flex flex-col gap-2.5">
              {col.links.map((l) => (
                <li key={l.label}>
                  <Link href={l.href} className="text-sm text-brand-100 transition-colors hover:text-white hover:underline hover:underline-offset-4">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      {/* Legal and grievance (Consumer Protection (E-Commerce) Rules, 2020) */}
      <div className="border-t border-white/10">
        <div className={`${STORE_CONTAINER} grid gap-8 py-8 md:grid-cols-3`}>
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold text-white">
              <Building2 size={16} strokeWidth={1.8} aria-hidden="true" /> Registered office
            </p>
            <address className="mt-2 text-[13px] leading-relaxed text-brand-200 not-italic">
              {anySet(company.legalName, company.registeredOffice, company.cin, company.gstin) ? (
                <>
                  <Fact value={company.legalName} />
                  <br />
                  <Fact value={company.registeredOffice} />
                  <br />
                  CIN <Fact value={company.cin} />
                  <br />
                  GSTIN <Fact value={company.gstin} />
                </>
              ) : (
                <Placeholder>Company details to be added by the store</Placeholder>
              )}
            </address>
          </div>
          <div>
            <p className="flex items-center gap-2 text-sm font-semibold text-white">
              <Headset size={16} strokeWidth={1.8} aria-hidden="true" /> Customer care
            </p>
            <p className="mt-2 text-[13px] leading-relaxed text-brand-200">
              {anySet(company.customerCare, company.customerCareHours, company.email) ? (
                <>
                  <Fact value={company.customerCare} link="tel" className="text-brand-100 hover:text-white" /> (toll free), <Fact value={company.customerCareHours} />
                  <br />
                  <Fact value={company.email} link="mailto" className="text-brand-100 hover:text-white" />
                </>
              ) : (
                <Placeholder>Contact details to be added by the store</Placeholder>
              )}
            </p>
          </div>
          <div id="grievance-officer">
            <p className="flex items-center gap-2 text-sm font-semibold text-white">
              <ShieldCheck size={16} strokeWidth={1.8} aria-hidden="true" /> Grievance Officer
            </p>
            <p className="mt-2 text-[13px] leading-relaxed text-brand-200">
              {anySet(grievance.name, grievance.email, grievance.phone, grievance.hours) ? (
                <>
                  <span className="text-brand-100">
                    <Fact value={grievance.name} />
                  </span>
                  , {grievance.designation}
                  <br />
                  <Mail size={12} className="mr-1 inline" aria-hidden="true" />
                  <Fact value={grievance.email} link="mailto" className="text-brand-100 hover:text-white" />
                  <span className="mx-1.5 text-brand-300">·</span>
                  <Phone size={12} className="mr-1 inline" aria-hidden="true" />
                  <Fact value={grievance.phone} link="tel" className="text-brand-100 hover:text-white" />
                  <br />
                  <Fact value={grievance.hours} />.
                </>
              ) : (
                <>
                  <Placeholder>Officer details to be added by the store</Placeholder>
                  <br />
                </>
              )}{" "}
              Complaints are acknowledged within {grievance.ackHours} hours and resolved within one month.
            </p>
          </div>
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className={`${STORE_CONTAINER} flex flex-col gap-4 py-6 lg:flex-row lg:items-center lg:justify-between`}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="mr-1 text-xs font-medium text-brand-300">We accept</span>
            {[...payments, ...(codEnabled ? ["Cash on delivery"] : [])].map((p) => (
              <span key={p} className="rounded-md border border-white/15 px-2 py-1 text-xs font-medium text-brand-100">
                {p}
              </span>
            ))}
          </div>
          <p className="text-xs text-brand-300">© {new Date().getFullYear()} {companyLegalName(company) ?? "AltasGoods"}. All rights reserved.</p>
        </div>
      </div>
    </footer>
  );
}
