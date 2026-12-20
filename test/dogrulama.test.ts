// Kaynak doğrulama (W3.06): yapay kayıtlarla; kullanıcı verisi yok.
import { describe, expect, it } from "vitest";
import { applyCorrection, candidateQuery, isbnKey, titleSimilarity, verifyItem, years, type Candidate } from "../src/core/dogrulama.js";
import { type Item, emptyItem } from "../src/core/zotero.js";

function book(fields: Record<string, string>, authors: [string, string][] = [["Yılmaz", "Ahmet"]], key = "K" + Math.random()): Item {
  const it = emptyItem("book");
  return { ...it, key, fields: { ...it.fields, ...fields }, creators: authors.map(([lastName, firstName]) => ({ creatorType: "author", lastName, firstName })) };
}
const cand = (item: Item, source = "Künye kitap kataloğu, kayıt no. KTP1"): Candidate => ({ item, source });

describe("yardımcılar", () => {
  it("ISBN-10 ve ISBN-13 aynı kitabı gösterir", () => {
    expect(isbnKey("975-6794-07-1")).toEqual(isbnKey("9789756794071"));
  });
  it("hicrî/milâdî tarihin iki yılı da sayılır", () => {
    expect(years("1318/1900")).toEqual([1318, 1900]);
  });
  it("alt başlığı eksik başlık yine tam benzer", () => {
    expect(titleSimilarity("Anahatlarıyla Tasavvuf", "Anahatlarıyla Tasavvuf ve Tarikatlar")).toBe(1);
    expect(titleSimilarity("İslam Hukuku", "Osmanlı Tarihi")).toBe(0);
  });
  it("aday araması başlığın baş sözcükleri ve yazarın soyadı", () => {
    expect(candidateQuery(book({ title: "Deneme Kitabı Üzerine Notlar" }))).toBe("deneme kitabi notlar yilmaz");
  });
});

describe("verifyItem", () => {
  const catalog = book({ title: "Deneme Kitabı", publisher: "Örnek Yayınları", place: "İstanbul", date: "2004", ISBN: "9789756794071" });

  it("ISBN tutar, alanlar aynı: doğrulanmış; eksik alan tamamlanabilir", () => {
    const v = verifyItem(book({ title: "Deneme kitabı", ISBN: "975-6794-07-1", publisher: "Örnek Yay.", date: "2004" }), [cand(catalog)]);
    expect(v.verdict).toBe("dogrulanmis");
    expect(v.matchedBy).toBe("ISBN");
    expect(v.fields.find((f) => f.field === "place")?.state).toBe("eksik-bende");
  });

  it("aynı yayın, yıl farklı: çelişkili", () => {
    const v = verifyItem(book({ title: "Deneme Kitabı", ISBN: "9789756794071", date: "2005" }), [cand(catalog)]);
    expect(v.verdict).toBe("celisen");
    expect(v.fields.find((f) => f.field === "date")?.state).toBe("farkli");
  });

  it("yazar farklıysa aynı başlık eşleşme sayılmaz", () => {
    const v = verifyItem(book({ title: "Deneme Kitabı" }, [["Kaya", "Mehmet"]]), [cand(catalog)]);
    expect(v.verdict).toBe("dogrulanamadi");
    expect(v.note).toMatch(/uydurma olduğunu göstermez/);
  });

  it("iki baskı, kayıtta yayınevi ve yıl yok: baskısı belirsiz", () => {
    const other = book({ title: "Deneme Kitabı", publisher: "Başka Yayınevi", place: "Ankara", date: "2015" });
    const v = verifyItem(book({ title: "Deneme Kitabı" }), [cand(catalog), cand(other, "Künye kitap kataloğu, kayıt no. KTP2")]);
    expect(v.verdict).toBe("baski-belirsiz");
    expect(v.editions).toHaveLength(2);
  });

  it("iki baskı, kayıt birine açıkça uyuyor: o baskıyla doğrulanır", () => {
    const other = book({ title: "Deneme Kitabı", publisher: "Başka Yayınevi", place: "Ankara", date: "2015" });
    const v = verifyItem(book({ title: "Deneme Kitabı", publisher: "Başka Yayınevi", date: "2015" }), [cand(catalog), cand(other, "KTP2")]);
    expect(v.verdict).toBe("dogrulanmis");
    expect(v.candidate?.source).toBe("KTP2");
  });

  it("benzer başlık ve aynı yazar, çelişki yok: muhtemel", () => {
    const v = verifyItem(book({ title: "Deneme Kitabı Yeni" }), [cand(catalog)]);
    expect(v.verdict).toBe("muhtemel");
  });

  it("benzer başlık, aynı yazar ama yıl farklı: inceleme gerekli", () => {
    const v = verifyItem(book({ title: "Deneme Kitabı Yeni", date: "1990" }), [cand(catalog)]);
    expect(v.verdict).toBe("inceleme");
  });

  it("aday yok: doğrulanamadı (uydurma denmez)", () => {
    const v = verifyItem(book({ title: "Hiç Olmayan Kitap" }), []);
    expect(v.verdict).toBe("dogrulanamadi");
  });

  it("makale DOI ile", () => {
    const art = emptyItem("journalArticle");
    const c = { ...art, key: "A", fields: { ...art.fields, title: "Bir Makale", DOI: "10.1234/ABC", publicationTitle: "Dergi", volume: "3", pages: "1-20" }, creators: [] };
    const mine = { ...art, key: "B", fields: { ...art.fields, title: "Bir makale", DOI: "https://doi.org/10.1234/abc", volume: "4" }, creators: [] };
    const v = verifyItem(mine, [cand(c, "makale")]);
    expect(v.verdict).toBe("celisen");
    expect(v.matchedBy).toBe("DOI");
  });

  it("düzeltme yalnız istenen alana yazılır", () => {
    const mine = book({ title: "Deneme Kitabı", ISBN: "9789756794071" });
    const v = verifyItem(mine, [cand(catalog)]);
    const place = v.fields.find((f) => f.field === "place")!;
    const fixed = applyCorrection(mine, place, catalog);
    expect(fixed.fields.place).toBe("İstanbul");
    expect(fixed.fields.publisher ?? "").toBe(mine.fields.publisher ?? "");
  });
});

describe("kaynaklar arasında ihtilaflı katalog kaydı (W3.01)", () => {
  const shown = book({ title: "Deneme Kitabı", publisher: "Örnek Yayınları", place: "İstanbul", date: "2004", ISBN: "9789756794071" });
  const disputed: Candidate = { item: shown, source: "Künye kitap kataloğu, kayıt no. KTP2", disputes: { date: ["2004", "2006"] } };

  it("kaynaklardan birinin yılını taşıyan kayıt çelişkili sayılmaz ama doğrulanmış da sayılmaz", () => {
    const v = verifyItem(book({ title: "Deneme Kitabı", ISBN: "9789756794071", date: "2006" }), [disputed]);
    expect(v.verdict).toBe("muhtemel");
    const f = v.fields.find((x) => x.field === "date")!;
    expect(f.state).toBe("ihtilafli");
    expect(f.catalog).toBe("2004 / 2006");
    expect(v.note).toContain("kaynaklar şu alanlarda ayrılıyor: Yıl");
  });

  it("gösterilen değerle tutan kayıt da ihtilaflı alanda doğrulanmış sayılmaz", () => {
    const v = verifyItem(book({ title: "Deneme Kitabı", ISBN: "9789756794071", date: "2004" }), [disputed]);
    expect(v.verdict).toBe("muhtemel");
  });

  it("hiçbir kaynağın değeriyle tutmayan alan yine çelişkili; katalog bütün değerleri gösterir", () => {
    const v = verifyItem(book({ title: "Deneme Kitabı", ISBN: "9789756794071", date: "2010" }), [disputed]);
    expect(v.verdict).toBe("celisen");
    expect(v.fields.find((x) => x.field === "date")).toMatchObject({ state: "farkli", catalog: "2004 / 2006" });
  });

  it("ihtilafsız kayıtta sonuç değişmez", () => {
    expect(verifyItem(book({ title: "Deneme Kitabı", ISBN: "9789756794071", date: "2004" }), [cand(shown)]).verdict).toBe("dogrulanmis");
  });
});

describe("karşılaştırılmayan ihtilaflı alan (KI-161)", () => {
  it("atıf alanları tutunca doğrulanmış, ama ayrılık notta yazılır", async () => {
    const { verifyItem } = await import("../src/core/dogrulama.js");
    const { emptyItem } = await import("../src/core/zotero.js");
    const mk = () => {
      const it = emptyItem("book");
      Object.assign(it.fields, { title: "Yapay Kitap", publisher: "Yapay Yayınları", place: "İstanbul", date: "2011", ISBN: "9789759014292" });
      it.creators = [{ creatorType: "author", lastName: "Yapayoğlu", firstName: "Ali" }];
      return it;
    };
    const mine = mk();
    const cat = mk();
    cat.key = "CAT";
    const v = verifyItem(mine, [{ item: cat, source: "katalog", disputes: { numPages: ["88", "87"] } }]);
    expect(v.verdict).toBe("dogrulanmis");
    expect(v.note).toContain("sayfa sayısı (88 / 87)");
    expect(verifyItem(mine, [{ item: cat, source: "katalog" }]).note).not.toContain("ayrılıyor");
  });
});
