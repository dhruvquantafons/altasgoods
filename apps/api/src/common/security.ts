import type { NextFunction, Request, Response } from "express";
import { isProduction } from "../config/env.js";

/**
 * Response headers for every API answer. Hand written rather than a helmet
 * dependency: an API that returns JSON, images and CSV needs a handful of
 * headers, not a framework.
 *
 * Handlers that know better override these afterwards, because Express
 * middleware runs first and `res.setHeader` in a handler replaces the value:
 * product images swap in `public, max-age=31536000, immutable` (MediaController),
 * and exports keep their own `no-store`.
 */
export function securityHeaders(req: Request, res: Response, next: NextFunction) {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  // an API answer should never be the referrer for anything
  res.setHeader("Referrer-Policy", "no-referrer");
  // uploads are fetched by the web server, never embedded cross-site by a browser
  res.setHeader("Cross-Origin-Resource-Policy", "same-site");
  /**
   * Nothing the API returns should be able to load anything or be framed. Order
   * detail, a customer's address and a support attachment must not sit in a
   * shared cache either; a handler serving public bytes overrides this.
   */
  res.setHeader("Cache-Control", "private, no-store");
  /**
   * No scripts, no framing, no forms. `img-src` and `style-src` stay open
   * enough that opening an uploaded image or a PDF straight from the API still
   * renders; `sandbox` is deliberately left out, as it stops the browser's own
   * PDF viewer. Swagger UI loads its own assets, so /docs is exempt.
   */
  if (!req.path.startsWith("/docs")) {
    res.setHeader("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; img-src 'self'; style-src 'unsafe-inline'");
  }
  if (isProduction()) res.setHeader("Strict-Transport-Security", "max-age=63072000; includeSubDomains; preload");
  next();
}
