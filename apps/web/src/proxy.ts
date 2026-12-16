import { NextResponse, type NextRequest } from "next/server";
import { forwardingHeaders } from "@/lib/api/forwarded";
import { adminHome, canSeePath } from "@/lib/api/staff";

/**
 * Optimistic session handling (no database work here):
 * 1. refreshes an expired or expiring access token with the refresh token, and
 *    hands the new token to this same request so Server Components see it;
 * 2. sends signed-out visitors of protected areas to sign in;
 * 3. keeps each staff area to the roles that can see it (AREA_ROLES in
 *    lib/api/staff.ts): a Catalog Manager only reaches the catalog pages,
 *    the Care Desk only the Care Desk, Shipping only admins;
 * 4. sends staff holding a temporary password (the token's pwc claim) to
 *    change it before any staff area opens.
 * Real authorisation happens in the API on every call.
 */
const ACCESS = "bb_at";
const REFRESH = "bb_rt";
const PROTECTED = [/^\/account(\/|$)/, /^\/checkout(\/|$)/, /^\/order\//, /^\/admin(\/|$)/, /^\/support(\/|$)/, /^\/logistics(\/|$)/, /^\/portals(\/|$)/];
const STAFF_AREAS = /^\/(admin|support|logistics|portals)(\/|$)/;
const allowed = (path: string, staff: string[]) => staff.length > 0 && canSeePath(path, staff);
/** where a temporary password is changed; outside the staff areas, so it always opens */
const CHANGE_PASSWORD = "/account/profile?change=1";

/**
 * Where the proxy reaches the API. On Vercel (services mode) ALTASGOODS_API_URL is a binding,
 * and bindings do not exist in middleware, so the proxy goes through this site's own public
 * route instead.
 *
 * vercel.json does NOT publish the whole API: only the two provider webhooks, the cron tick and
 * /v1/auth/refresh reach the api service from the internet. Everything else is called by this
 * app over the private binding, so the API is not an internet-facing surface.
 * Drop /v1/auth/refresh from that allowlist and token refresh here stops working; widen it back
 * to /v1/(.*) and the whole authenticated API is exposed again. Keep the two in step.
 */
const apiUrl = (origin: string) =>
  process.env.ALTASGOODS_API_URL ?? process.env.BLUBUY_API_URL ?? (process.env.VERCEL ? origin : "http://localhost:4000");
const cookieBase = { httpOnly: true, sameSite: "lax" as const, path: "/", secure: process.env.NODE_ENV === "production" };

function claims(token?: string): { exp: number; staff: string[]; pwc: boolean } | null {
  if (!token) return null;
  try {
    const p = JSON.parse(Buffer.from(token.split(".")[1] ?? "", "base64url").toString("utf8"));
    return { exp: Number(p.exp), staff: p.staff ?? [], pwc: p.pwc === true };
  } catch {
    return null;
  }
}

export async function proxy(req: NextRequest) {
  let access = req.cookies.get(ACCESS)?.value;
  const refresh = req.cookies.get(REFRESH)?.value;
  let refreshed: { accessToken: string; refreshToken: string } | null = null;
  let clear = false;

  const path = req.nextUrl.pathname;
  const current = claims(access);
  // roles live in the token: refresh once when a staff area needs one the token lacks,
  // so someone given a staff role since sign in gets straight in; likewise once a
  // temporary password was changed, the next token no longer says so
  const lacksGrant = !!current && STAFF_AREAS.test(path) && (!allowed(path, current.staff) || current.pwc);
  if ((!current || current.exp * 1000 < Date.now() + 30_000 || lacksGrant) && refresh) {
    try {
      const r = await fetch(`${apiUrl(req.nextUrl.origin)}/v1/auth/refresh`, {
        method: "POST",
        // the session records the visitor's browser and address, not this server's
        headers: { ...forwardingHeaders(req.headers), "content-type": "application/json" },
        body: JSON.stringify({ refreshToken: refresh }),
        signal: AbortSignal.timeout(3000),
      });
      if (r.ok) {
        refreshed = await r.json();
        access = refreshed!.accessToken;
        req.cookies.set(ACCESS, refreshed!.accessToken);
        req.cookies.set(REFRESH, refreshed!.refreshToken);
      } else if (r.status === 401) {
        clear = true;
        access = undefined;
        req.cookies.delete(ACCESS);
        req.cookies.delete(REFRESH);
      }
    } catch {
      // API unreachable: carry on, pages show their own offline state
    }
  }

  const session = claims(access);
  const signedIn = !!session && session.exp * 1000 > Date.now();
  let res: NextResponse;
  if (PROTECTED.some((r) => r.test(path)) && !signedIn) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", path + req.nextUrl.search);
    if (STAFF_AREAS.test(path)) url.searchParams.set("as", "staff");
    res = NextResponse.redirect(url);
  } else if (signedIn && STAFF_AREAS.test(path) && session!.pwc && session!.staff.length) {
    res = NextResponse.redirect(new URL(CHANGE_PASSWORD, req.url));
  } else if (signedIn && /^\/admin(\/|$)/.test(path) && !allowed(path, session!.staff) && adminHome(session!.staff)) {
    // a page of AltasGoods Control their roles do not cover: their own starting page instead
    res = NextResponse.redirect(new URL(adminHome(session!.staff)!, req.url));
  } else if (signedIn && STAFF_AREAS.test(path) && !allowed(path, session!.staff)) {
    const url = new URL("/login", req.url);
    url.searchParams.set("next", path + req.nextUrl.search);
    url.searchParams.set("as", "staff");
    url.searchParams.set("denied", "1");
    res = NextResponse.redirect(url);
  } else {
    res = NextResponse.next({ request: { headers: req.headers } });
  }

  if (refreshed) {
    res.cookies.set({ name: ACCESS, value: refreshed.accessToken, ...cookieBase, maxAge: 15 * 60 });
    res.cookies.set({ name: REFRESH, value: refreshed.refreshToken, ...cookieBase, maxAge: 30 * 24 * 3600 });
  } else if (clear) {
    res.cookies.delete(ACCESS);
    res.cookies.delete(REFRESH);
  }
  return res;
}

export const config = {
  // pages only: skip static files, images and Next internals
  matcher: ["/((?!_next/static|_next/image|images/|favicon.ico|.*\\.(?:png|jpg|jpeg|svg|webp|ico)$).*)"],
};
