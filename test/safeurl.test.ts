import { describe, expect, it } from "vitest";
import { inlineType, safeUrl } from "../src/core/safeurl.js";

const O = "https://apoyraz58-max.github.io/derkenar/taskpane.html";

describe("safeUrl (E1.10, KI-025)", () => {
  it("keeps web and mail addresses", () => {
    expect(safeUrl("https://doi.org/10.1/x", O)).toBe("https://doi.org/10.1/x");
    expect(safeUrl("http://example.org", O)).toBe("http://example.org/");
    expect(safeUrl("mailto:a@b.c", O)).toBe("mailto:a@b.c");
    expect(safeUrl("  https://x.org/a  ", O)).toBe("https://x.org/a");
  });
  it("resolves relative addresses against the pane", () => {
    expect(safeUrl("kur.html", O)).toBe("https://apoyraz58-max.github.io/derkenar/kur.html");
  });
  it.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    " javascript:alert(1)",
    "java\tscript:alert(1)",
    "java\nscript:alert(1)",
    "\u0001javascript:alert(1)",
    "vbscript:msgbox(1)",
    "data:text/html,<script>alert(1)</script>",
    "file:///etc/passwd",
    "zotero://select/items/X",
    "blob:https://evil.example/uuid",
    "",
    "   ",
  ])("drops %j", (u) => {
    expect(safeUrl(u, O)).toBeNull();
  });
  it("drops non-strings", () => {
    expect(safeUrl(undefined, O)).toBeNull();
    expect(safeUrl(42, O)).toBeNull();
  });
  it("allows the pane's own blob: addresses only", () => {
    expect(safeUrl("blob:https://apoyraz58-max.github.io/1234", O)).toBe("blob:https://apoyraz58-max.github.io/1234");
  });
  it("accepts an extra scheme only when asked", () => {
    expect(safeUrl("zotero://select/items/X", O, ["zotero:"])).toBe("zotero://select/items/X");
    expect(safeUrl("javascript:1", O, ["zotero:"])).toBeNull();
  });
});

describe("inlineType (zararlı ek)", () => {
  it("opens only passive types", () => {
    expect(inlineType("application/pdf")).toBe("application/pdf");
    expect(inlineType("image/PNG; x=1")).toBe("image/png");
  });
  it.each(["text/html", "image/svg+xml", "application/xhtml+xml", "text/xml", "application/javascript", "", undefined, "text/plain"])("saves %j instead of opening it", (t) => {
    expect(inlineType(t)).toBeNull();
  });
});
