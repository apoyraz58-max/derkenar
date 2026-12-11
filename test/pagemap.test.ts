import { describe, expect, it } from "vitest";
import { IDENTITY, fromPdfLabels, fromRoman, normalizeMap, physicalPages, printedPage, setPrintedFrom, toRoman } from "../src/core/pagemap.js";

describe("fiziksel sayfa ↔ basılı sayfa", () => {
  it("Roma rakamları gidiş-dönüş", () => {
    for (const n of [1, 4, 9, 14, 40, 90, 400, 1994, 3999]) expect(fromRoman(toRoman(n))).toBe(n);
    expect(toRoman(14)).toBe("xiv");
    expect(fromRoman("iiii")).toBeNull();
    expect(fromRoman("abc")).toBeNull();
  });

  it("eşleme yoksa fiziksel sayfa aynen", () => {
    expect(printedPage(IDENTITY, 7)).toBe("7");
    expect(physicalPages(IDENTITY, "7", 10)).toEqual([7]);
  });

  it("ön söz Roma, metin 1'den; kapak numarasız", () => {
    let m = setPrintedFrom(IDENTITY, 1, null);
    m = setPrintedFrom(m, 3, 1, "roman");
    m = setPrintedFrom(m, 13, 1);
    expect(m.source).toBe("user");
    expect([1, 2, 3, 4, 12, 13, 14, 500].map((p) => printedPage(m, p))).toEqual(["", "", "i", "ii", "x", "1", "2", "488"]);
    expect(physicalPages(m, "ii", 600)).toEqual([4]);
    expect(physicalPages(m, "1", 600)).toEqual([13]);
    expect(physicalPages(m, "488", 600)).toEqual([500]);
    expect(physicalPages(m, "", 600)).toEqual([]);
    expect(physicalPages(m, "5000", 600)).toEqual([]);
  });

  it("aynı numara iki bölümde: iki fiziksel sayfa döner", () => {
    const m = normalizeMap({ source: "user", segments: [{ from: 1, style: "arabic", start: 1 }, { from: 21, style: "arabic", start: 1, prefix: "" }] });
    expect(physicalPages(m, "3", 40)).toEqual([3, 23]);
  });

  it("PDF etiketlerinden bölüm kurulur", () => {
    const labels = ["Kapak", "i", "ii", "iii", "1", "2", "3", "A-1", "A-2"];
    const m = fromPdfLabels(labels);
    expect(m.source).toBe("pdf");
    expect(labels.map((_, i) => printedPage(m, i + 1))).toEqual(labels);
    expect(m.segments.length).toBe(4);
    expect(physicalPages(m, "A-2", 9)).toEqual([9]);
  });

  it("PDF etiketleri fiziksel sırayla aynıysa eşleme yoktur", () => {
    expect(fromPdfLabels(["1", "2", "3"])).toBe(IDENTITY);
    expect(fromPdfLabels(null)).toBe(IDENTITY);
  });

  it("geçersiz bölümler temizlenir, ilk bölüm her zaman 1'den", () => {
    const m = normalizeMap({ source: "user", segments: [{ from: 5, style: "arabic", start: 10 }, { from: 0, style: "roman" }, { from: 5, style: "roman" }] });
    expect(m.segments[0]).toEqual({ from: 1, style: "arabic", start: 1 });
    // Aynı fiziksel sayfada iki bölüm: sonra yazılan geçerlidir.
    expect(m.segments).toHaveLength(2);
    expect(printedPage(m, 6)).toBe("ii");
    expect(printedPage(m, 4)).toBe("4");
  });

  it("önekli bölüm: setPrintedFrom öneki saklar (KI-085)", () => {
    let m = setPrintedFrom(IDENTITY, 1, 1);
    m = setPrintedFrom(m, 10, 1, "arabic", " A-");
    expect(m.segments.find((s) => s.from === 10)?.prefix).toBe("A-");
    expect([9, 10, 12].map((p) => printedPage(m, p))).toEqual(["9", "A-1", "A-3"]);
    expect(physicalPages(m, "A-3", 20)).toEqual([12]);
    m = setPrintedFrom(m, 10, 1);
    expect(m.segments.find((s) => s.from === 10)?.prefix).toBeUndefined();
  });
});
