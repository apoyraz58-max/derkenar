import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { type PageSnapshot, diaSlug, extractCandidates, normalizeDate } from "../../src/core/sayfa-kunye.js";

const ornek = (f: string) => JSON.parse(readFileSync(new URL(`./ornek/${f}`, import.meta.url), "utf8")) as PageSnapshot;
const snap = (p: Partial<PageSnapshot>): PageSnapshot => ({ url: "https://ornek.edu.tr/kayit/1", title: "", metas: [], jsonld: [], coins: [], ...p });

describe("gerçek sayfa: DergiPark makalesi (citation_* + DC.*)", () => {
  const [c, ...rest] = extractCandidates(ornek("dergipark-makale.json"));
  it("tek aday, yüksek güven, DOI ve PDF bağlantısı", () => {
    expect(rest).toHaveLength(0);
    expect(c!.confidence).toBe("yuksek");
    expect(c!.doi).toBe("10.5152/ilted.2022.2243108");
    expect(c!.pdfUrl).toBe("https://dergipark.org.tr/tr/download/article-file/2517645");
  });
  it("künye alanları sayfadaki gibi; olmayan alan uydurulmaz", () => {
    const f = c!.item.fields;
    expect(c!.item.itemType).toBe("journalArticle");
    expect(f.title).toBe("An Analysis of the Legal Provisions of Entering the Mosque for Menstruated Women");
    expect(f.publicationTitle).toBe("İlahiyat Tetkikleri Dergisi");
    expect(f.issue).toBe("57");
    expect(f.pages).toBe("63-70");
    expect(f.date).toBe("2022-06-30");
    expect(f.ISSN).toBe("2458-7508, 2602-3946");
    expect(f.language).toBe("en");
    // Sayfada cilt yok: yazılmaz.
    expect(f.volume).toBeUndefined();
    expect(c!.item.creators).toEqual([{ creatorType: "author", firstName: "Tuba Erkoç", lastName: "Baydar" }]);
    expect(c!.evidence.title).toBe("citation_title");
    expect(c!.item.source).toBe("connector");
  });
  it("PDF yalnız bağlantı olarak kalır (indirilmez)", () => {
    expect(c!.item.attachments).toEqual([expect.objectContaining({ kind: "link", url: c!.pdfUrl })]);
  });
});

describe("gerçek sayfa: DİA maddesi", () => {
  it("adresinden tanınır; künye yerleşik DİA kataloğundan gelecek", () => {
    const [c] = extractCandidates(ornek("dia-madde.json"));
    expect(c!.diaSlug).toBe("gazzali");
    expect(c!.item.fields.title).toBe("GAZZÂLÎ");
    expect(c!.confidence).toBe("dusuk");
  });
  it("yalnız DİA alan adı", () => {
    expect(diaSlug("https://islamansiklopedisi.org.tr/gazzali#4-tasavvufi-gorusleri")).toBe("gazzali");
    expect(diaSlug("https://islamansiklopedisi.org.tr.kotu.com/gazzali")).toBeNull();
    expect(diaSlug("https://islamansiklopedisi.org.tr/")).toBeNull();
  });
});

// Aşağıdakiler standartların (schema.org, COinS/OpenURL, Dublin Core) belgelediği biçimlerde
// elle yazılmış örneklerdir; gerçek bir kayda ait değildir.
describe("standart biçimler (yapay örnekler)", () => {
  it("JSON-LD kitap: ISBN, yayınevi, yazar", () => {
    const ld = JSON.stringify({ "@context": "https://schema.org", "@graph": [{ "@type": "WebPage", name: "x" }, { "@type": "Book", name: "Örnek Kitap", author: [{ "@type": "Person", givenName: "Ali", familyName: "Veli" }], publisher: { "@type": "Organization", name: "Örnek Yayınları" }, datePublished: "2019", isbn: "978-605-0000-00-2", inLanguage: "tr", numberOfPages: 320 }] });
    const [c] = extractCandidates(snap({ jsonld: [ld] }));
    expect(c!.item.itemType).toBe("book");
    expect(c!.item.fields).toMatchObject({ title: "Örnek Kitap", publisher: "Örnek Yayınları", date: "2019", ISBN: "9786050000002", numberOfPages: "320", language: "tr" });
    expect(c!.item.creators).toEqual([{ creatorType: "author", lastName: "Veli", firstName: "Ali" }]);
    expect(c!.confidence).toBe("yuksek");
  });
  it("JSON-LD makale: dergi, cilt, sayı, sayfa, DOI", () => {
    const ld = JSON.stringify({ "@type": "ScholarlyArticle", headline: "Örnek Makale", author: "Ayşe Yılmaz", datePublished: "2021-03-15", pageStart: 10, pageEnd: 25, identifier: "https://doi.org/10.1234/ornek.5", isPartOf: { "@type": "PublicationIssue", issueNumber: 2, isPartOf: { "@type": "PublicationVolume", volumeNumber: 7, isPartOf: { "@type": "Periodical", name: "Örnek Dergisi", issn: "1234-5678" } } } });
    const [c] = extractCandidates(snap({ jsonld: [ld] }));
    expect(c!.item.fields).toMatchObject({ title: "Örnek Makale", issue: "2", volume: "7", pages: "10-25", DOI: "10.1234/ornek.5", date: "2021-03-15", publicationTitle: "Örnek Dergisi", ISSN: "1234-5678" });
  });
  it("COinS: katalog sonuç listesindeki her kayıt ayrı aday", () => {
    const a = "ctx_ver=Z39.88-2004&rft_val_fmt=info%3Aofi%2Ffmt%3Akev%3Amtx%3Abook&rft.genre=book&rft.btitle=Birinci+Kitap&rft.aulast=Demir&rft.aufirst=Hasan&rft.date=1998&rft.pub=Yay%C4%B1nevi&rft.place=Ankara";
    const b = "ctx_ver=Z39.88-2004&rft_val_fmt=info%3Aofi%2Ffmt%3Akev%3Amtx%3Ajournal&rft.genre=article&rft.atitle=Bir+Makale&rft.jtitle=Bir+Dergi&rft.au=Kaya%2C+Fatma&rft.volume=3&rft.spage=5&rft.epage=9&rft.date=2001&rft_id=info%3Adoi%2F10.9999%2Fabc";
    const cs = extractCandidates(snap({ coins: [a, b] }));
    expect(cs).toHaveLength(2);
    expect(cs[0]!.item).toMatchObject({ itemType: "book", fields: { title: "Birinci Kitap", publisher: "Yayınevi", place: "Ankara", date: "1998" } });
    expect(cs[0]!.item.creators[0]).toMatchObject({ lastName: "Demir", firstName: "Hasan" });
    expect(cs[1]!.item).toMatchObject({ itemType: "journalArticle", fields: { publicationTitle: "Bir Dergi", volume: "3", pages: "5-9", DOI: "10.9999/abc" } });
  });
  it("yalnız Dublin Core (DSpace tarzı açık arşiv)", () => {
    const [c] = extractCandidates(snap({ metas: [{ name: "DC.title", content: "Bir Tez" }, { name: "DC.creator", content: "Öztürk, Mehmet" }, { name: "DCTERMS.issued", content: "2015" }, { name: "DC.identifier", content: "https://doi.org/10.5555/tez.1" }] }));
    expect(c!.item.fields).toMatchObject({ title: "Bir Tez", date: "2015", extra: "DOI: 10.5555/tez.1" });
    expect(c!.doi).toBe("10.5555/tez.1");
    expect(c!.item.creators[0]).toMatchObject({ lastName: "Öztürk", firstName: "Mehmet" });
  });
  it("tez: citation_dissertation_institution", () => {
    const [c] = extractCandidates(snap({ metas: [{ name: "citation_title", content: "Tez Başlığı" }, { name: "citation_author", content: "Can, Ece" }, { name: "citation_dissertation_institution", content: "Marmara Üniversitesi" }, { name: "citation_date", content: "2020" }] }));
    expect(c!.item.itemType).toBe("thesis");
    expect(c!.item.fields.university).toBe("Marmara Üniversitesi");
  });
  it("üstverisi olmayan sayfa: aday yok (sayfa başlığından künye kurulmaz)", () => {
    expect(extractCandidates(snap({ title: "Haberler", metas: [{ property: "og:title", content: "Haberler" }, { property: "og:type", content: "website" }] }))).toEqual([]);
  });
  it("yalnız Open Graph makale: düşük güven", () => {
    const [c] = extractCandidates(snap({ metas: [{ property: "og:title", content: "Bir Yazı" }, { property: "og:type", content: "article" }] }));
    expect(c!.confidence).toBe("dusuk");
    expect(c!.item.creators).toEqual([]);
  });
  it("PDF bağlantısı yalnız http(s)", () => {
    const [c] = extractCandidates(snap({ metas: [{ name: "citation_title", content: "X" }, { name: "citation_pdf_url", content: "javascript:alert(1)" }] }));
    expect(c!.pdfUrl).toBeUndefined();
    expect(c!.item.attachments).toBeUndefined();
  });
  it("bozuk JSON-LD sessizce atlanır", () => {
    expect(extractCandidates(snap({ jsonld: ["{bozuk"] }))).toEqual([]);
  });
});

describe("tarih", () => {
  it.each([
    ["2022-06-30", "2022-06-30"],
    ["2022/6/3", "2022-06-03"],
    ["30.06.2022", "2022-06-30"],
    ["Haziran 2019", "2019"],
    ["yok", ""],
  ])("%s → %s", (a, b) => expect(normalizeDate(a)).toBe(b));
});
