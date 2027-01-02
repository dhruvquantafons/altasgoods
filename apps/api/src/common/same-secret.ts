import { createHash, timingSafeEqual } from "node:crypto";

const digest = (v: string) => createHash("sha256").update(v).digest();

/**
 * Whether two secrets (a signature, a webhook token) are the same, in constant
 * time. Both are hashed first, so the values may differ in length or hold any
 * characters: timingSafeEqual on its own throws when the byte lengths differ.
 */
export const sameSecret = (a: string, b: string) => timingSafeEqual(digest(a), digest(b));
