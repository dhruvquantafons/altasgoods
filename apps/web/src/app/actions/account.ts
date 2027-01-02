"use server";

import { revalidatePath, updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { api } from "@/lib/api/server";
import { clearSession } from "@/lib/api/session";
import type { Address, User } from "@/lib/api/types";
import { CATALOG_TAG } from "@/lib/store-catalog";

/** My Account mutations, made with the session cookie on the server. */

type Result<T> = { ok: true; data: T } | { ok: false; error: string; code?: string };

const fail = (e: unknown, fallback: string): { ok: false; error: string; code?: string } => {
  const p = (e ?? {}) as { detail?: string; code?: string; errors?: { message: string }[] };
  return { ok: false, error: p.errors?.[0]?.message ?? p.detail ?? fallback, code: p.code };
};
const offline = { ok: false as const, error: "AltasGoods is unreachable right now. Please try again in a moment.", code: "API_UNAVAILABLE" };

async function run<T>(call: () => Promise<{ data?: T; error?: unknown; response: Response }>, fallback: string, revalidate?: string): Promise<Result<T>> {
  try {
    const r = await call();
    if (!r.response.ok) return fail(r.error, fallback);
    if (revalidate) revalidatePath(revalidate, "layout");
    return { ok: true, data: r.data as T };
  } catch {
    return offline;
  }
}

export async function updateProfile(patch: { name?: string; phone?: string | null }): Promise<Result<User>> {
  return run(async () => (await api()).PATCH("/v1/me", { body: patch }), "Could not save your details", "/account");
}

/** Sends a code to confirm the current email, or a new one that will become the sign in email (which takes the password). */
export async function requestEmailCode(email: string, password?: string): Promise<Result<{ email: string; devCode?: string }>> {
  return run(async () => (await api()).POST("/v1/me/email/otp", { body: { email, ...(password ? { password } : {}) } }), "Could not send the code");
}

export async function verifyEmailCode(code: string): Promise<Result<User>> {
  return run(async () => (await api()).POST("/v1/me/email/verify", { body: { code } }), "Could not verify the code", "/account");
}

export async function changePassword(input: { currentPassword: string; newPassword: string }): Promise<Result<undefined>> {
  return run(async () => (await api()).POST("/v1/me/password", { body: input }), "Could not change your password");
}

/**
 * Deletes (anonymises) the signed-in shopper's account with their password. On success the
 * session cookies are cleared, as on sign out, and they are sent to the goodbye page.
 */
export async function deleteAccount(password: string): Promise<Result<undefined>> {
  const r = await run(async () => (await api()).DELETE("/v1/me", { body: { password } }), "Could not delete your account");
  if (!r.ok) return r;
  await clearSession();
  // redirected here, like sign out: clearing the cookies from an action makes Next re-render the
  // page the shopper is on, and with no session that render is a redirect the client cannot read
  redirect("/signed-out?deleted=1");
}

export async function signOutOtherDevices(): Promise<Result<undefined>> {
  return run(async () => (await api()).POST("/v1/me/sessions/sign-out-others"), "Could not sign out your other devices");
}

export interface AddressInput {
  name: string;
  phone: string;
  line1: string;
  line2?: string;
  landmark?: string;
  city: string;
  state: string;
  pincode: string;
  type: "HOME" | "WORK" | "OTHER";
  isDefault?: boolean;
}

export async function saveAddress(id: string | undefined, input: AddressInput): Promise<Result<Address>> {
  return id
    ? run(async () => (await api()).PATCH("/v1/me/addresses/{id}", { params: { path: { id } }, body: input }), "Could not save this address", "/account/addresses")
    : run(async () => (await api()).POST("/v1/me/addresses", { body: { ...input, isDefault: input.isDefault ?? false } }), "Could not save this address", "/account/addresses");
}

export async function makeDefaultAddress(id: string): Promise<Result<Address>> {
  return run(async () => (await api()).PATCH("/v1/me/addresses/{id}", { params: { path: { id } }, body: { isDefault: true } }), "Could not update your default address", "/account/addresses");
}

export async function listAddresses(): Promise<Result<Address[]>> {
  return run(async () => (await api()).GET("/v1/me/addresses"), "Could not load your addresses");
}

export async function deleteAddress(id: string): Promise<Result<undefined>> {
  return run(async () => (await api()).DELETE("/v1/me/addresses/{id}", { params: { path: { id } } }), "Could not remove this address", "/account/addresses");
}

/* --------------------------------- Reviews --------------------------------- */

export interface ReviewDraft {
  rating: number;
  title: string;
  body: string;
}

/** Reviews change a product's rating, so the storefront's cached catalog refreshes too. */
function refreshReviews(slug?: string) {
  updateTag(CATALOG_TAG);
  revalidatePath("/account/reviews");
  if (slug) revalidatePath(`/p/${slug}`);
}

export async function createReview(productId: string, slug: string, draft: ReviewDraft): Promise<Result<{ status: string }>> {
  const r = await run(async () => (await api()).POST("/v1/me/reviews", { body: { productId, ...draft } }), "Could not save your review");
  if (r.ok) refreshReviews(slug);
  return r.ok ? { ok: true, data: { status: r.data.status } } : r;
}

export async function updateReview(id: string, slug: string, draft: ReviewDraft): Promise<Result<{ status: string }>> {
  const r = await run(async () => (await api()).PATCH("/v1/me/reviews/{id}", { params: { path: { id } }, body: draft }), "Could not save your review");
  if (r.ok) refreshReviews(slug);
  return r.ok ? { ok: true, data: { status: r.data.status } } : r;
}

export async function deleteReview(id: string, slug: string): Promise<Result<undefined>> {
  const r = await run(async () => (await api()).DELETE("/v1/me/reviews/{id}", { params: { path: { id } } }), "Could not delete your review");
  if (r.ok) refreshReviews(slug);
  return r;
}
