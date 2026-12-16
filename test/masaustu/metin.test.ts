import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { afterEach, describe, expect, it } from "vitest";
import { TextIndex, foldText, snippet } from "../../desktop/kutuphane/metin-dizini.js";
import { extractPdf, joinText, sha256File } from "../../desktop/kutuphane/pdf-metin.js";
import { fromPdfLabels, printedPage } from "../../src/core/pagemap.js";
import { yapayKitap, yapayPdf } from "./yapay-pdf.js";

const tmp = () => mkdtempSync(join(tmpdir(), "kunye-metin-"));
const open: TextIndex[] = [];
afterEach(() => { for (const t of open.splice(0)) t.close(); });
const index = () => {
  const t = new TextIndex(join(tmp(), "metin.sqlite"));
  open.push(t);
  return t;
};

/** 1×1 beyaz JPEG (taranmış sayfa yerine; metni yok). */
const JPEG = Uint8Array.from(Buffer.from("/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAAMCAgICAgMCAgIDAwMDBAYEBAQEBAgGBgUGCQgKCgkICQkKDA8MCgsOCwkJDRENDg8QEBEQCgwSExIQEw8QEBD/yQALCAABAAEBAREA/8wABgAQEAX/2gAIAQEAAD8A0s8g/9k=", "base64"));

describe("PDF metin çıkarma ve tam metin dizini", () => {
  it("Türkçe metin, sayfa etiketleri, içindekiler ve metinsiz sayfa", async () => {
    const dir = tmp();
    const path = join(dir, "deneme.pdf");
    writeFileSync(path, yapayPdf({
      pages: [
        { lines: ["Önsöz", "İlim ve amel; ihlâs ile şükür."] },
        { lines: ["Birinci bölüm", "Gazzâlî der ki: ilim amelsiz olmaz."] },
        { jpeg: { bytes: JPEG, width: 1, height: 1 } },
      ],
      labels: { 0: { style: "r" }, 1: { style: "D", start: 1 } },
      outline: [{ title: "Önsöz", page: 0 }, { title: "Birinci bölüm", page: 1 }],
    }));
    const pages: string[] = [];
    const info = await extractPdf(pdfjs, path, (p) => { pages.push(p.text); });
    expect(info.pages).toBe(3);
    expect(pages[0]).toBe("Önsöz\nİlim ve amel; ihlâs ile şükür.");
    expect(pages[1]).toContain("Gazzâlî der ki");
    expect(info.empty).toEqual([3]);
    expect(info.labels).toEqual(["i", "1", "2"]);
    expect(printedPage(fromPdfLabels(info.labels), 2)).toBe("1");
    expect(info.outline).toEqual([{ title: "Önsöz", page: 1, level: 0 }, { title: "Birinci bölüm", page: 2, level: 0 }]);
    expect(await sha256File(path)).toMatch(/^[0-9a-f]{64}$/);
  });

  it("dizin: normalleştirmeli arama, belge içi ve kaynaklar arası; parça güvenli metin", () => {
    const t = index();
    expect(t.begin("EK000001", "KAYNAK01", "a".repeat(64))).toBe(true);
    t.putPage("EK000001", 1, "Önsöz. İlim ve amel; ihlâs ile şükür.", "metin");
    t.putPage("EK000001", 2, "Gazzâlî der ki: ilim amelsiz, amel ilimsiz olmaz. İlim, ilim, ilim.", "metin");
    t.finish("EK000001", 2, []);
    t.begin("EK000002", "KAYNAK02", "b".repeat(64));
    t.putPage("EK000002", 7, "قال الغزالي: العِلْمُ بلا عمل جنون", "metin");
    t.putPage("EK000002", 8, "İhyâü ulûmi'd-dîn şerhi", "metin");
    t.finish("EK000002", 8, []);

    const all = t.search("ILIM amel");
    expect(all.hits.map((h) => [h.attachmentKey, h.page])).toEqual(expect.arrayContaining([["EK000001", 1], ["EK000001", 2]]));
    expect(all.documents).toEqual([{ attachmentKey: "EK000001", itemKey: "KAYNAK01", pages: 2 }]);
    expect(t.search("ihlas").hits[0]!.page).toBe(1);
    expect(t.search("ihya ulumi").hits[0]).toMatchObject({ attachmentKey: "EK000002", page: 8, itemKey: "KAYNAK02" });
    // Arapça: harekeli metin harekesiz sorguyla bulunur.
    expect(t.search("العلم").hits[0]).toMatchObject({ attachmentKey: "EK000002", page: 7 });
    expect(t.search("الْعِلْمُ").hits[0]).toMatchObject({ page: 7 });
    expect(foldText("أحمد إلى")).toBe(foldText("احمد الي"));
    const inDoc = t.search("ilim", { attachmentKey: "EK000001" });
    expect(inDoc.hits.map((h) => h.page)).toEqual([1, 2]);
    expect(inDoc.hits[1]!.count).toBe(5);
    expect(inDoc.hits[1]!.snippet.filter((s) => s.hit).length).toBeGreaterThan(0);
    expect(t.search("il").tooShort).toBe(true);
    expect(t.search("yok-boyle-bir-sey").hits).toEqual([]);
    // Sorguda FTS sözdizimi yorumlanmaz.
    expect(() => t.search('ilim" OR "x')).not.toThrow();
  });

  it("OCR metni boş sayfayı doldurur, PDF'nin kendi metnini ezmez; aynı özetle yeniden dizinlenmez", () => {
    const t = index();
    t.begin("EK000003", "KAYNAK03", "c".repeat(64));
    t.putPage("EK000003", 1, "Asıl metin", "metin");
    t.putPage("EK000003", 2, "", "metin");
    t.finish("EK000003", 2, [2]);
    t.putPage("EK000003", 1, "OCR yanlış okuma", "ocr");
    t.putPage("EK000003", 2, "Taranmış sayfadan tanınan metin", "ocr");
    expect(t.pageText("EK000003", 1)).toEqual({ text: "Asıl metin", source: "metin" });
    expect(t.state("EK000003")).toMatchObject({ ocrPages: 1, empty: [], state: "tam" });
    expect(t.search("taranmis").hits[0]).toMatchObject({ page: 2, source: "ocr" });
    expect(t.begin("EK000003", "KAYNAK03", "c".repeat(64))).toBe(false);
    // Dosya değişti: eski metin atılır.
    expect(t.begin("EK000003", "KAYNAK03", "d".repeat(64))).toBe(true);
    expect(t.search("asil metin").hits).toEqual([]);
    t.forget("EK000003");
    expect(t.state("EK000003")).toBeNull();
  });

  it("büyük PDF parça parça okunur: 300 sayfa dizinlenir, arama sınırlı döner", async () => {
    const dir = tmp();
    const path = join(dir, "kitap.pdf");
    writeFileSync(path, yapayKitap(300, 20));
    const t = index();
    t.begin("EK000004", "KAYNAK04", await sha256File(path));
    const info = await extractPdf(pdfjs, path, (p) => t.putPage("EK000004", p.page, p.text, "metin"));
    t.finish("EK000004", info.pages, info.empty);
    expect(t.stats().pages).toBe(300);
    const r = t.search("fiziksel sayfa 250");
    expect(r.hits.map((h) => h.page)).toContain(250);
    const many = t.search("ihlas", { limit: 10 });
    expect(many.hits).toHaveLength(10);
    expect(many.total).toBe(300);
    expect(many.truncated).toBe(true);
  });

  it("iptal edilen çıkarma durur", async () => {
    const dir = tmp();
    const path = join(dir, "kitap.pdf");
    writeFileSync(path, yapayKitap(50, 5));
    const ac = new AbortController();
    let n = 0;
    await expect(extractPdf(pdfjs, path, () => { if (++n === 3) ac.abort(); }, { signal: ac.signal })).rejects.toThrow(/İptal/);
    expect(n).toBe(3);
  });

  it("yardımcılar: metin birleştirme ve parça", () => {
    expect(joinText([{ str: "a  b", hasEOL: true }, { str: " c" }, { str: undefined }])).toBe("a b\nc");
    const s = snippet(Array.from({ length: 60 }, (_, i) => `s${i}`).join(" ") + " hedef sözcük", ["hedef"]);
    expect(s[0]!.text.startsWith("… s48")).toBe(true);
    expect(s.find((x) => x.hit)!.text).toBe("hedef");
  });
});
