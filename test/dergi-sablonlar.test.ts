/** The journals' templates that come with Künye (data/dergi-sablon/, W6.02): list, contents, and each one takes an article. */
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { fitToTemplate } from "../src/addin/dergisablon.js";
import { TEMPLATES } from "../src/core/dergisablonlar.js";
import { journalById } from "../src/core/dergiler.js";
import { ARTICLE, docx } from "./makale-docx.js";

const dir = new URL("../data/dergi-sablon/", import.meta.url);
const xml = {
  parse: (s: string) => new DOMParser().parseFromString(s, "text/xml") as unknown as Document,
  serialize: (d: Document) => new XMLSerializer().serializeToString(d as never),
};
const all = Object.entries(TEMPLATES).flatMap(([id, list]) => list.map((t) => ({ id, ...t })));
const article = docx(ARTICLE);

describe("Künye ile gelen dergi şablonları", () => {
  it("liste ile dosyalar birbirini tutar; her biri listedeki bir derginindir", () => {
    expect(readdirSync(dir).sort()).toEqual(all.map((t) => t.file).sort());
    for (const t of all) {
      expect(journalById(t.id), t.id).toBeDefined();
      expect(createHash("sha256").update(readFileSync(new URL(t.file, dir))).digest("hex").slice(0, 12), t.file).toBe(t.hash);
      expect(t.date).toMatch(/^\d{4}-\d\d-\d\d$/);
    }
  });

  it("birden çok şablonu olan dergide her birinin ayrı adı vardır", () => {
    for (const [id, list] of Object.entries(TEMPLATES)) if (list.length > 1) expect(new Set(list.map((t) => t.label)).size, id).toBe(list.length);
  });

  it("kişi adı taşıyan belge özellikleri, yorumlar, yazı tipleri ve makro yoktur", () => {
    for (const t of all) {
      const files = unzipSync(readFileSync(new URL(t.file, dir)));
      expect(Object.keys(files).filter((n) => /^docProps\/|^customXml\/|fonts\/|comments|people|vba/i.test(n)), t.file).toEqual([]);
      expect(strFromU8(files["word/document.xml"]!), t.file).not.toMatch(/<w:comment(?:Reference|Range)/);
    }
  });

  it.each(all)("$file makaleyi alır ve bütün denetimlerden geçer", (t) => {
    const r = fitToTemplate(article, readFileSync(new URL(t.file, dir)), xml, journalById(t.id));
    // Gümüşhane's template has no footnote text of its own; the pane says so.
    expect(r.checks.filter((c) => !c.ok).map((c) => c.label)).toEqual(t.id === "gifad" ? ["Dipnotlar"] : []);
  }, 20000);
});
