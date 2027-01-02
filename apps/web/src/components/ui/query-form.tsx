"use client";

import { useRouter } from "next/navigation";
import { useTransition, type ComponentProps } from "react";

/**
 * A search or filter form: puts its fields in the address without a full
 * reload. While the results load it is aria-busy, and its submit button shows
 * a spinner (see globals.css). A plain GET form without JavaScript.
 */
export function QueryForm({ action, scroll, ...props }: Omit<ComponentProps<"form">, "action" | "method" | "onSubmit"> & { action: string; scroll?: boolean }) {
  const router = useRouter();
  const [loading, startTransition] = useTransition();
  return (
    <form
      method="get"
      action={action}
      aria-busy={loading}
      onSubmit={(e) => {
        e.preventDefault();
        const query = new URLSearchParams();
        new FormData(e.currentTarget).forEach((v, k) => typeof v === "string" && query.append(k, v));
        startTransition(() => router.push(`${action}?${query}`, { scroll }));
      }}
      {...props}
    />
  );
}
