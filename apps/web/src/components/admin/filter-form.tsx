"use client";

import { useRouter } from "next/navigation";
import { useTransition, type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";

/** The form of a FilterBar: applies without a full reload and shows that the list is loading. A plain GET form without JavaScript. */
export function FilterForm({ path, className, children, after }: { path: string; className?: string; children: ReactNode; after?: ReactNode }) {
  const router = useRouter();
  const [loading, startTransition] = useTransition();
  return (
    <form
      method="get"
      action={path}
      role="search"
      aria-busy={loading}
      className={className}
      onSubmit={(e) => {
        e.preventDefault();
        const query = new URLSearchParams();
        new FormData(e.currentTarget).forEach((v, k) => typeof v === "string" && query.append(k, v));
        startTransition(() => router.push(`${path}?${query}`));
      }}
    >
      {children}
      <Button type="submit" size="sm" variant="secondary" disabled={loading}>
        {loading && <Loader2 size={14} className="animate-spin" aria-hidden="true" />}
        Apply
      </Button>
      {after}
    </form>
  );
}
