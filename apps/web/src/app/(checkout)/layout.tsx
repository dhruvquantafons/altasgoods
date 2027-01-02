import type { Metadata, Viewport } from "next";
import { companyEmail, companyPhone } from "@/lib/legal";
import Link from "next/link";
import { HelpCircle, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { CartProvider } from "@/components/store/cart-context";
import { StoreBackdrop } from "@/components/store/store-motion";
import { SelectMenu } from "@/components/store/select-menu";
import { StoreSettingsProvider } from "@/components/store/store-settings";
import { currentUser } from "@/lib/api/server";
import { getStoreSettings } from "@/lib/store-settings";

export const metadata: Metadata = {
  title: { default: "Secure checkout", template: "%s | AltasGoods" },
};

export const viewport: Viewport = { themeColor: "#070b16" };

/** Enclosed, distraction-free checkout: logo, secure label and help only. */
export default async function CheckoutLayout({ children }: { children: React.ReactNode }) {
  const [settings, user] = await Promise.all([getStoreSettings(), currentUser()]);
  const care = companyPhone(settings.company);
  const email = companyEmail(settings.company);
  return (
    <StoreSettingsProvider
      rules={{ fee: settings.delivery.feePaise / 100, freeFrom: settings.delivery.freeFromPaise / 100, codLimit: settings.cod.maxOrderPaise / 100, codEnabled: settings.cod.enabled }}
    >
      <CartProvider signedIn={!!user}>
        <div data-theme="glass" className="flex min-h-screen flex-col">
          <StoreBackdrop />
          <SelectMenu />
          <header className="glass-bar relative">
            <div className="mx-auto flex h-16 w-full max-w-[1200px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
              <Logo />
              <p className="flex items-center gap-2 text-sm font-semibold text-ink-800">
                <ShieldCheck size={18} className="text-success-600" aria-hidden="true" />
                <span className="hidden sm:inline">Secure checkout</span>
                <span className="sm:hidden">Secure</span>
              </p>
              <Link href="/help" className="flex items-center gap-1.5 text-sm font-medium text-ink-600 hover:text-ink-900">
                <HelpCircle size={17} aria-hidden="true" /> Help
              </Link>
            </div>
          </header>
          <main id="main" className="flex-1">
            {children}
          </main>
          <footer className="border-t border-line">
            <div className="mx-auto flex w-full max-w-[1200px] flex-col gap-2 px-4 py-5 text-xs text-ink-500 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
              <p>
                Payments are processed by RBI regulated partners. AltasGoods never stores your card number. Need help?{" "}
                {care ? `Call ${care} (toll free).` : email ? `Email ${email}.` : "Use Help."}
              </p>
              <p className="flex gap-4">
                <Link href="/policies/terms" className="hover:text-ink-800">
                  Terms
                </Link>
                <Link href="/policies/privacy" className="hover:text-ink-800">
                  Privacy
                </Link>
                <Link href="/policies/returns" className="hover:text-ink-800">
                  Returns
                </Link>
              </p>
            </div>
          </footer>
        </div>
      </CartProvider>
    </StoreSettingsProvider>
  );
}
