import path from "node:path";
import type { NextConfig } from "next";

/**
 * Response headers for every route. The storefront renders no raw HTML
 * anywhere (no dangerouslySetInnerHTML; Markdown is parsed without rehype-raw),
 * so the CSP here is defence in depth rather than the only guard.
 *
 * `script-src` keeps 'unsafe-inline' because Next streams its bootstrap and RSC
 * payload as inline <script> tags; the alternative is a per-request nonce, which
 * needs every page dynamically rendered and would drop the storefront's cached
 * pages (see node_modules/next/dist/docs/app/guides/content-security-policy.md).
 * The directives that cost nothing are strict: no plugins, no framing, no
 * <base> rewriting, no cross-origin form posts, and scripts only from this
 * origin. Payments widen this on their own route alone (see below).
 */
// React's development build uses eval for its debugging tools; production never does
const DEV_EVAL = process.env.NODE_ENV === "development" ? " 'unsafe-eval'" : "";

const CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "frame-src 'none'",
  "form-action 'self'",
  `script-src 'self' 'unsafe-inline'${DEV_EVAL}`,
  "style-src 'self' 'unsafe-inline'",
  // uploaded product images are served same-origin from /media; data: and blob: cover inline previews
  "img-src 'self' data: blob:",
  "font-src 'self' data:",
  "connect-src 'self'",
  "manifest-src 'self'",
].join("; ");

/**
 * Razorpay Checkout runs on the pay page only. It loads its own script, talks to
 * its API, and frames bank and UPI pages for 3-D Secure, which are arbitrary
 * https origins — so `frame-src` has to stay open here or a card payment cannot
 * complete. Everywhere else keeps the strict policy above.
 */
const RAZORPAY = "https://checkout.razorpay.com https://*.razorpay.com";
const CHECKOUT_CSP = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  `script-src 'self' 'unsafe-inline'${DEV_EVAL} ${RAZORPAY}`,
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https:`,
  `font-src 'self' data: ${RAZORPAY}`,
  `connect-src 'self' ${RAZORPAY}`,
  // the gateway's own frame, and the bank page it sends the customer to
  "frame-src 'self' https:",
  `form-action 'self' ${RAZORPAY}`,
].join("; ");

/** Sent on every route. HSTS is only meaningful over TLS, so it is production only. */
const baseHeaders = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), interest-cohort=()" },
  // allow-popups, not same-origin: Razorpay Checkout opens a bank window for some
  // methods and needs window.opener back to report the result
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  ...(process.env.NODE_ENV === "production" ? [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains; preload" }] : []),
];

const nextConfig: NextConfig = {
  reactCompiler: true,
  // nothing should advertise the framework and version to a scanner
  poweredByHeader: false,
  // product images and return photos are uploaded through Server Actions (4 MB files plus form overhead)
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  // only bundled sample photos and uploaded product images, never with a query string
  images: {
    // On Vercel (services mode) the /_next/image optimizer answers 404, so images are served as-is there.
    unoptimized: !!process.env.VERCEL,
    localPatterns: [
      { pathname: "/images/**", search: "" },
      { pathname: "/media/**", search: "" },
    ],
  },
  async headers() {
    return [
      // the strict policy, first, so the pay page below can override its CSP
      { source: "/:path*", headers: [...baseHeaders, { key: "Content-Security-Policy", value: CSP }] },
      // Razorpay Checkout's own route
      { source: "/checkout/pay/:path*", headers: [{ key: "Content-Security-Policy", value: CHECKOUT_CSP }] },
      // signed-in pages and streamed files must never sit in a shared cache
      { source: "/account/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      { source: "/admin/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      { source: "/support/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      { source: "/logistics/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
      { source: "/checkout/:path*", headers: [{ key: "Cache-Control", value: "private, no-store" }] },
    ];
  },
  devIndicators: false,
  // A stray lockfile in the home directory confuses workspace root detection.
  turbopack: { root: path.resolve(__dirname) },
};

export default nextConfig;
