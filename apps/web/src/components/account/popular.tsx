import { getStoreCatalog } from "@/lib/store-catalog";
import { MoreLink, Panel, ProductRail, ProductTile } from "./ui";

/** Best sellers, for the overview and for account pages that have nothing of their own to show yet. */
export async function PopularProducts({ className }: { className?: string }) {
  const { products } = await getStoreCatalog();
  const popular = [...products].sort((a, b) => b.soldLast30d - a.soldLast30d || b.ratingCount - a.ratingCount).slice(0, 6);
  if (!popular.length) return null;
  return (
    <Panel title="Popular right now" description="Best sellers this month" action={<MoreLink href="/s">Keep shopping</MoreLink>} className={className}>
      <ProductRail>
        {popular.map((p) => (
          <ProductTile key={p.id} product={p} />
        ))}
      </ProductRail>
    </Panel>
  );
}
