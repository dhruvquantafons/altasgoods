import { describe, expect, it } from "vitest";
import { safePath } from "@/lib/safe-path";

describe("where sign in may lead", () => {
  it("keeps paths on this site", () => {
    for (const p of ["/", "/account/orders?page=2", "/p/some-product#reviews", "/admin/catalog?q=a%20b"]) expect(safePath(p)).toBe(p);
  });
  it("refuses every way of writing another site", () => {
    for (const p of ["https://evil.example", "//evil.example", "/\\evil.example", "/\\/evil.example", "/\t/evil.example", "/\n/evil.example", "/.//evil.example", "/x/..//evil.example", "\\\\evil.example", "javascript:alert(1)", "evil", "", undefined, ["/a"]])
      expect(safePath(p), JSON.stringify(p)).toBe("/");
  });
});
