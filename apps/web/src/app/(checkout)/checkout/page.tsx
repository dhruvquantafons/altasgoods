import { CheckoutFlow } from "@/components/store/checkout-flow";
import { lineKey } from "@/components/store/pricing";
import { api, currentUser } from "@/lib/api/server";
import { toAddressLite } from "@/lib/api/store-adapters";
import { cartCatalog } from "@/lib/mock/store-extra";
import { getStoreCatalog } from "@/lib/store-catalog";
import { getStoreCoupons } from "@/lib/store-promotions";

export const metadata = { title: "Secure checkout" };

export default async function CheckoutPage(props: PageProps<"/checkout">) {
  const sp = await props.searchParams;
  const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";
  const client = await api();
  const [catalog, coupons, user, saved] = await Promise.all([getStoreCatalog(), getStoreCoupons(), currentUser(), client.GET("/v1/me/addresses")]);
  const addresses = (saved.data ?? []).map(toAddressLite);
  const buyId = one(sp.buy);
  const product = buyId ? catalog.product(buyId) : undefined;
  const variant = one(sp.variant) || undefined;
  const buyNow = product
    ? { key: lineKey(product.id, variant), productId: product.id, qty: Math.max(1, Math.min(10, Number(one(sp.qty)) || 1)), variant }
    : undefined;


  return (
    <CheckoutFlow
      catalog={cartCatalog(catalog.products)}
      coupons={coupons}
      customer={{ name: user?.name ?? "", phone: user?.phone?.replace(/^\+91/, "") ?? "" }}
      addresses={addresses}
      buyNow={buyNow}
    />
  );
}
