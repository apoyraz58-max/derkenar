// Zararlı kaynakça verisi (W1.08): bench/lib/zararli.ts'teki sentetik dosyalar
// içe aktarılır, İSNAD ve Chicago ile işlenir; Word'e gidecek metin denetlenir.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BAD_URLS, PAYLOADS, zararliBibtex, zararliCslJson, zararliRis } from "../bench/lib/zararli.js";
import { FIELD_RENDER_LIMIT, Renderer } from "../src/core/engine.js";
import { htmlToSegments, segmentsText, wordSafeText } from "../src/core/html.js";
import { parseFile } from "../src/core/importers.js";
import { safeUrl } from "../src/core/safeurl.js";
import { toCsl } from "../src/core/zotero.js";

const dir = new URL("../data/styles/", import.meta.url);
const style = (id: string) => readFileSync(new URL(`${id}.csl`, dir), "utf8");
const locales = (l: string) => {
  try {
    return readFileSync(new URL(`locales-${l}.xml`, dir), "utf8");
  } catch {
    return undefined;
  }
};

const FILES = [
  ["zararli.json", zararliCslJson(), 6],
  ["zararli.ris", zararliRis(), 6],
  ["zararli.bib", zararliBibtex(), 5],
] as const;

/** The only markup citeproc output may carry: formatting tags with a style or class. */
const FORMATTING = /^<\/?(?:i|b|em|strong|sup|sub|span|div)(?:\s+(?:style|class)="[^"<>]*")*\s*>$/;
const tags = (html: string) => html.match(/<[^>]*>/g) ?? [];
const CONTROL = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/;

describe("zararlı kaynakça dosyaları (W1.08)", () => {
  for (const [name, text, count] of FILES) {
    it(`${name}: içe aktarılır, adres süzülür, çıktı düz metindir`, async () => {
      const t = performance.now();
      const r = await parseFile(text, name);
      expect(performance.now() - t).toBeLessThan(3000);
      expect(r.items).toHaveLength(count);
      // The library keeps what the file says (data is not rewritten on import) …
      expect(r.items.some((i) => (i.fields.title ?? "").includes("<s"))).toBe(true);
      // … but no address from it is ever used as a link.
      // (BibTeX percent-encodes a leading space: that reads as a page path on the pane's own site.)
      for (const i of r.items) expect(new URL(safeUrl(i.fields.url, "https://kunye.example/pane/") ?? "https://kunye.example/").protocol, i.fields.url).toBe("https:");

      for (const id of ["isnad-dipnotlu", "chicago-notes-bibliography"]) {
        const rr = new Renderer(style(id), locales);
        rr.setItems(Object.fromEntries(r.items.map((i) => [i.key, toCsl(i)])));
        const start = performance.now();
        const out = rr.renderCitations(r.items.map((i, n) => ({ id: `c${n}`, items: [{ id: i.key, locator: "5", prefix: PAYLOADS.script, suffix: PAYLOADS.img }], noteIndex: n + 1 })));
        const bib = rr.bibliography();
        expect(performance.now() - start, `${id}: işleme süresi`).toBeLessThan(5000);
        const htmls = [...out.values(), ...(bib?.entries.map((e) => e.html) ?? [])];
        expect(htmls.length).toBe(count + (bib?.entries.length ?? 0));
        for (const html of htmls) {
          for (const tag of tags(html)) expect(tag, id).toMatch(FORMATTING);
          const words = segmentsText(htmlToSegments(html));
          expect(words, id).not.toMatch(CONTROL);
          expect(words.length).toBeLessThan(FIELD_RENDER_LIMIT + 2000);
        }
        // The payloads are shown as the text they are, not dropped silently.
        expect(segmentsText(htmlToSegments(out.get("c0")!))).toContain("<script>");
      }
    }, 60_000);
  }

  it("çok uzun alan: atıf işlenir, metin sınırda kesilir, kütüphane değeri değişmez", async () => {
    const r = await parseFile(zararliCslJson(), "zararli.json");
    const long = r.items.find((i) => (i.fields.title ?? "").length > FIELD_RENDER_LIMIT)!;
    expect(long.fields.title).toBe(PAYLOADS.long);
    const rr = new Renderer(style("isnad-dipnotlu"), locales);
    rr.setItems({ [long.key]: toCsl(long) });
    const t = performance.now();
    const html = rr.renderCitations([{ id: "c", items: [{ id: long.key }], noteIndex: 1 }]).get("c")!;
    expect(performance.now() - t).toBeLessThan(2000);
    expect(html).toContain("…");
    expect(long.fields.title).toBe(PAYLOADS.long);
  });

  it("Word'e yazılamayan denetim karakterleri atılır, sekme ve satır sonu kalır", () => {
    expect(wordSafeText(PAYLOADS.control)).toBe("Denetimkarakteri");
    expect(wordSafeText("a\tb\nc\rd")).toBe("a\tb\nc\rd");
    expect(segmentsText(htmlToSegments("x&#0;y<i>z\u0007</i>"))).toBe("xyz");
  });

  it("tehlikeli adreslerin hepsi reddedilir", () => {
    for (const u of BAD_URLS) expect(safeUrl(u, "https://kunye.example/pane/"), u).toBeNull();
  });
});
