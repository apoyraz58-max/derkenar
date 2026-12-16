import { describe, expect, it } from "vitest";
import { TextIndex } from "../../desktop/kutuphane/metin-dizini.js";
import { checkSlip, findBiographies, proposedPage, verifiedSlip, type EditionResults } from "../../desktop/kutuphane/tabakat.js";
import { deriveId } from "../../src/core/otorite/kimlik.js";
import { IDENTITY, setPrintedFrom } from "../../src/core/pagemap.js";

const kp = deriveId("sahis", "test", "yapay");
const doc = { attachmentKey: "EK000001", itemKey: "KITAP001", dateModified: "2026-12-12", pageMap: IDENTITY };
function fixture() {
  const t = new TextIndex(":memory:");
  t.begin(doc.attachmentKey, doc.itemKey, "abc");
  t.putPage(doc.attachmentKey, 1, "Metinde Yapay Fakih zikrediliyor.\nYapay Fakih dedi ki", "metin");
  t.putPage(doc.attachmentKey, 2, "١٢ ـ الْفَقِيهُ التَّجْرِيبِيُّ\nنص تجريبي", "ocr");
  t.putPage(doc.attachmentKey, 3, "12. Yapay Fakih (ö. 1900)\nYapay pasaj\n13. Diğer kişi", "metin");
  t.finish(doc.attachmentKey, 4, [4]);
  return t;
}

describe("11F · yerel tabakat", () => {
  it("yalnız seçili PDF’de başlık adaylarını alır, metin anması ve sonraki maddeyi dışlar", () => {
    const index = fixture();
    try {
      index.begin("EK000002", doc.itemKey, "xyz");
      index.putPage("EK000002", 1, "Yapay Fakih", "metin");
      index.finish("EK000002", 1, []);
      const result = findBiographies(index, doc.itemKey, doc.attachmentKey, "abc", ["Yapay Fakih", "الفقيه التجريبي", "Fakih"]);
      expect(result.hits.map((h) => [h.page, h.source])).toEqual([[2, "ocr"], [3, "metin"]]);
      expect(result.hits[1]?.excerpt).toBe("12. Yapay Fakih (ö. 1900)\nYapay pasaj");
      expect(result.emptyPages).toBe(1);
    } finally { index.close(); }
  });
  it("eksik, başka nüshaya bağlı veya değişmiş dizinden aday üretmez", () => {
    const index = fixture();
    try {
      for (const [item, att, sha] of [["X", doc.attachmentKey, "abc"], [doc.itemKey, "X", "abc"], [doc.itemKey, doc.attachmentKey, "yeni"]] as const) {
        expect(() => findBiographies(index, item, att, sha, ["Yapay"])).toThrow(/dizini/);
      }
      expect(() => findBiographies(index, doc.itemKey, doc.attachmentKey, "abc", ["---"])).toThrow(/ad girin/);
    } finally { index.close(); }
  });
  it("fiziksel sayfa basılı sayfaya dönüşmez, doğrulama nüsha ve pasaj değişiminde geçersizleşir", () => {
    const index = fixture();
    try {
      const r: EditionResults = { doc, ...findBiographies(index, doc.itemKey, doc.attachmentKey, "abc", ["Yapay Fakih"]) };
      const hit = r.hits[0]!;
      const slip = (current: EditionResults, page = "21", confirm = true) => verifiedSlip(r, current, hit, kp, "2", page, confirm);
      expect(proposedPage(doc, 3)).toBe("");
      const mapped = { ...doc, pageMap: setPrintedFrom(IDENTITY, 3, 21, "arabic") };
      expect(proposedPage(mapped, 3)).toBe("21");
      expect(() => slip(r, "21", false)).toThrow();
      expect(() => slip(r, "")).toThrow();
      expect(() => slip({ ...r, doc: mapped })).toThrow();
      expect(() => slip({ ...r, sha: "yeni" })).toThrow();
      expect(() => slip({ ...r, hits: [] })).toThrow();
      expect(slip(r)).toMatchObject({ physicalPage: 3, page: "21", volume: "2", tags: [kp, "Tabakat"], quote: hit.excerpt });
    } finally { index.close(); }
  });
  it("yaygın başlıkları sınırlar ve sonucu eksiksiz gibi göstermez", () => {
    const index = fixture();
    try {
      index.putPage(doc.attachmentKey, 4, "Yapay Fakih\n".repeat(60), "metin");
      const r = findBiographies(index, doc.itemKey, doc.attachmentKey, "abc", ["Yapay Fakih"]);
      expect(r.hits).toHaveLength(40);
      expect(r.truncated).toBe(true);
    } finally { index.close(); }
  });
});

it("tahkik yalnız pasaj ve konumu sınar, OCR ve konum çelişkilerini gizlemez", () => {
  const index = fixture();
  try {
    const slip = { itemKey: doc.itemKey, attachmentKey: doc.attachmentKey, key: "FIS00001", quote: "نص تجريبي",
      tags: ["Tabakat", kp], volume: "1", physicalPage: 2, page: "30", dateModified: "", dateAdded: "" };
    const mapped = { ...doc, volume: "2", pageMap: setPrintedFrom(IDENTITY, 2, 32) };
    expect(checkSlip(index, "abc", mapped, slip)).toEqual([
      "Pasaj bu PDF sayfasında bulundu.", "Basılı sayfa farklı. Eşlemedeki değer 32", "Cilt farklı. Belgedeki değer 2",
      "OCR metnini sayfa görüntüsüyle karşılaştırın.",
    ]);
    const notes = checkSlip(index, "abc", doc, { ...slip, quote: "Başka pasaj" });
    expect(notes[0]).toMatch(/bulunamadı/);
    expect(notes[1]).toMatch(/eşlemesi yok/);
    expect(() => checkSlip(index, "başka", doc, slip)).toThrow();
  } finally { index.close(); }
});
