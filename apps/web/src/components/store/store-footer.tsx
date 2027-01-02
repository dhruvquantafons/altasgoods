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

/** One legal block: a faint pane that lights up under the pointer. */
const DETAIL = "group rounded-[20px] px-3 py-4 transition-colors duration-300 hover:bg-veil/6 sm:px-4";

/** Whether the store has supplied any of these details; a block with none shows one placeholder, not a stack of them. */
const anySet = (...values: string[]) => values.some((v) => realText(v));

export function StoreFooter({ company, grievance, codEnabled }: FooterProps) {
  return (
    <footer className={`${STORE_CONTAINER} mt-auto pt-16 pb-4 text-brand-100 sm:pb-6`}>
      <div className="glass lit lit-still relative overflow-hidden rounded-[28px]">
        <div data-reveal="each" className="grid grid-cols-2 gap-x-6 gap-y-10 px-5 py-10 sm:px-8 sm:py-12 lg:grid-cols-[1.3fr_repeat(3,1fr)]">
          <div className="col-span-2 max-w-sm lg:col-span-1">
            <div className="w-fit transition-transform duration-300 ease-out hover:scale-105">
              <Logo inverted />
            </div>
            <p className="mt-4 text-sm leading-relaxed text-brand-200">
              Honest prices, real delivery dates and easy returns. Every order is sold, packed and shipped by AltasGoods.
            </p>
          </div>
          {columns.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <p className="text-sm font-semibold text-white">{col.title}</p>
              <ul className="mt-4 flex flex-col gap-2.5">
                {col.links.map((l) => (
                  <li key={l.label}>
                    <Link href={l.href} className="link-slide inline-block pb-0.5 text-sm text-brand-100 hover:text-white">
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
          <div className="grid gap-2 p-2 sm:p-4 md:grid-cols-3">
            <div className={DETAIL}>
              <p className="flex items-center gap-2 text-sm font-semibold text-white">
                <Building2 size={16} strokeWidth={1.8} aria-hidden="true" className="transition duration-300 group-hover:scale-115 group-hover:text-accent-300" /> Registered office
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
            <div className={DETAIL}>
              <p className="flex items-center gap-2 text-sm font-semibold text-white">
                <Headset size={16} strokeWidth={1.8} aria-hidden="true" className="transition duration-300 group-hover:scale-115 group-hover:text-accent-300" /> Customer care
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
            <div id="grievance-officer" className={DETAIL}>
              <p className="flex items-center gap-2 text-sm font-semibold text-white">
                <ShieldCheck size={16} strokeWidth={1.8} aria-hidden="true" className="transition duration-300 group-hover:scale-115 group-hover:text-accent-300" /> Grievance Officer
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
          <div className="flex flex-col gap-4 px-5 py-6 sm:px-8 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-xs font-medium text-brand-300">We accept</span>
              {[...payments, ...(codEnabled ? ["Cash on delivery"] : [])].map((p) => (
                <span key={p} className="rounded-md border border-white/15 px-2 py-1 text-xs font-medium text-brand-100 transition duration-200 hover:-translate-y-0.5 hover:border-white/35 hover:bg-veil/10 hover:text-white">
                  {p}
                </span>
              ))}
            </div>
            <p className="text-xs text-brand-300">© {new Date().getFullYear()} {companyLegalName(company) ?? "AltasGoods"}. All rights reserved.</p>
          </div>
        </div>
      </div>
    </footer>
  );
}
