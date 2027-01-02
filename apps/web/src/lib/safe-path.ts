/**
 * A path on this site to go to after signing in (or out), or "/" for anything
 * else. Checking that it starts with a single slash is not enough: browsers
 * read "/\evil.com" and "/<tab>/evil.com" as another site. So it is resolved the
 * way a browser would, and must stay on the same origin.
 */
export function safePath(raw: unknown): string {
  if (typeof raw !== "string" || !raw.startsWith("/")) return "/";
  try {
    const base = "https://this-site.invalid";
    const url = new URL(raw, base);
    if (url.origin !== base) return "/";
    const path = url.pathname + url.search + url.hash;
    // "/.//evil.com" resolves to this origin but leaves a path that would not
    return path.startsWith("//") ? "/" : path;
  } catch {
    return "/";
  }
}
