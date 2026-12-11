import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { checkCandidate, saveCandidate } from "../../desktop/kutuphane/connector.js";
import { CatalogService } from "../../desktop/kutuphane/katalog.js";
import { LibraryService } from "../../desktop/kutuphane/servis.js";
import { type ArticleRec, type DiaData, encodePostings } from "../../src/core/builtin.js";
import { extractCandidates } from "../../src/core/sayfa-kunye.js";
import { emptyItem } from "../../src/core/zotero.js";

const tmp = () => mkdtempSync(join(tmpdir(), "kunye-connector-"));
const w = (dir: string, p: string, v: unknown) => {
  mkdirSync(join(dir, p, ".."), { recursive: true });
  writeFileSync(join(dir, p), JSON.stringify(v));
};

/** Yapay yerleşik veri: iki DİA maddesi bölümü ve bir makale (gerçek kayıt değil). */
function bundled(): string {
  const dir = tmp();
  const dia: DiaData = {
    name: "yapay DİA",
    source: "test",
    entries: [
      { n: 1, t: "Örnek (Hayatı)", a: [["Yazar", "Bir"]], v: "13", y: "1996", p: "İstanbul", pg: "489-505", web: "ornek" },
      { n: 2, t: "Örnek (Görüşleri)", a: [["Yazar", "İki"]], v: "13", y: "1996", p: "İstanbul", pg: "515-518", web: "ornek#4-gorusleri" },
    ],
  };
  w(dir, "dia.json", dia);
  const rec: ArticleRec = ["M0", "Kaya|Fatma", "Bir Makale Üzerine", "Yapay Dergi", 2001, null, "3", "1", "5", "9", "", "10.9999/abc", "", "tr", "y"];
  w(dir, "makale/meta.json", { name: "yapay", source: "test", count: 1, per: 1, shards: ["bir", "mak", "uze"] });
  w(dir, "makale/t/bir.json", { bir: encodePostings([0]) });
  w(dir, "makale/t/mak.json", { makale: encodePostings([0]) });
  w(dir, "makale/t/uze.json", { uzerine: encodePostings([0]) });
  w(dir, "makale/r/0.json", [rec]);
  return dir;
}

const services = () => ({ lib: new LibraryService({ dir: tmp() }), cat: new CatalogService({ bundledDir: bundled(), cacheDir: tmp(), remote: null }) });

const snapshot = (url: string, metas: { name: string; content: string }[]) => ({ url, title: "", metas, jsonld: [], coins: [] });

describe("Connector masaüstü tarafı", () => {
  it("DİA adresi: yerleşik katalogdaki madde bölümü önerilir (adres parçası tam eşleşir)", async () => {
    const { lib, cat } = services();
    const [c] = extractCandidates({ ...snapshot("https://islamansiklopedisi.org.tr/ornek#4-gorusleri", []), title: "ÖRNEK - TDV İslâm Ansiklopedisi" });
    const r = await checkCandidate(lib, cat, c!);
    expect(r.existing).toBeUndefined();
    expect(r.suggestions.map((s) => s.item.fields.title)).toEqual(["Örnek (Görüşleri)"]);
    const [b] = extractCandidates({ ...snapshot("https://islamansiklopedisi.org.tr/ornek", []), title: "ÖRNEK" });
    expect((await checkCandidate(lib, cat, b!)).suggestions).toHaveLength(2);
  });

  it("DOI'si yerleşik makale kataloğundakiyle aynı: katalog künyesi önerilir", async () => {
    const { lib, cat } = services();
    const [c] = extractCandidates(snapshot("https://dergi.ornek.edu.tr/m/5", [
      { name: "citation_title", content: "Bir Makale Üzerine" },
      { name: "citation_author", content: "Kaya, Fatma" },
      { name: "citation_journal_title", content: "Yapay Dergi" },
      { name: "citation_date", content: "2001" },
      { name: "citation_doi", content: "10.9999/ABC" },
    ]));
    const r = await checkCandidate(lib, cat, c!);
    expect(r.suggestions).toHaveLength(1);
    expect(r.suggestions[0]!.from).toBe("makale");
  });

  it("kaydedilen aday ikinci kez yeni kayıt açmaz; sayfa adresi var olan kayda bağlantı olur", async () => {
    const { lib, cat } = services();
    const [c] = extractCandidates(snapshot("https://dergi.ornek.edu.tr/m/7", [
      { name: "citation_title", content: "Yalnız Burada Olan Makale" },
      { name: "citation_author", content: "Er, Ali" },
      { name: "citation_journal_title", content: "Başka Dergi" },
      { name: "citation_date", content: "2010" },
    ]));
    const first = saveCandidate(lib, c!.item);
    expect(first.created).toBe(true);
    expect(lib.get(first.key)!.source).toBe("connector");
    expect((await checkCandidate(lib, cat, c!)).existing?.key).toBe(first.key);
    // Aynı makale başka adresten (ör. açık arşiv kopyası) gelir.
    const [again] = extractCandidates(snapshot("https://acikarsiv.ornek.edu.tr/handle/1", [
      { name: "DC.title", content: "Yalnız burada olan makale" },
      { name: "DC.creator", content: "Er, Ali" },
      { name: "DC.source", content: "Başka Dergi" },
      { name: "DC.date", content: "2010" },
    ]));
    const second = saveCandidate(lib, again!.item);
    expect(second).toMatchObject({ created: false, key: first.key });
    expect(lib.get(first.key)!.attachments?.some((a) => a.url === "https://acikarsiv.ornek.edu.tr/handle/1")).toBe(true);
    expect([...lib.iterateItems()]).toHaveLength(1);
  });

  it("yılı farklı aynı başlık ayrı kayıttır (yeni baskı ya da başka eser)", () => {
    const { lib } = services();
    const a = emptyItem("book", "manual");
    a.fields = { title: "Ortak Başlık", date: "1990" };
    a.creators = [{ creatorType: "author", lastName: "Aydın", firstName: "Kemal" }];
    lib.save(a);
    const b = emptyItem("book", "connector");
    b.fields = { title: "Ortak Başlık", date: "2015" };
    b.creators = [{ creatorType: "author", lastName: "Aydın", firstName: "Kemal" }];
    expect(saveCandidate(lib, b).created).toBe(true);
  });

  it("geçersiz künye kaydedilmez", () => {
    const { lib } = services();
    expect(() => saveCandidate(lib, { itemType: "" } as never)).toThrow();
  });

  it("kimlik dizini kütüphanedeki sonraki değişiklikleri görür (düzenleme, çöp, yeni kayıt)", async () => {
    const { lib, cat } = services();
    const a = { ...emptyItem("journalArticle"), fields: { title: "Yapay Kimlik Makalesi", date: "2010", DOI: "10.9999/a" }, creators: [{ creatorType: "author", lastName: "Kaya", firstName: "Ali" }] };
    lib.save(a);
    const probe = (doi: string) => ({ ...emptyItem("journalArticle"), fields: { title: "Başka başlık", date: "2010", DOI: doi } });
    expect((await checkCandidate(lib, cat, { item: probe("10.9999/a") })).existing?.key).toBe(a.key);
    // Düzenleme: DOI değişti; eski DOI artık eşleşmez, yenisi eşleşir.
    lib.save({ ...lib.get(a.key)!, fields: { ...lib.get(a.key)!.fields, DOI: "10.9999/b" } });
    expect((await checkCandidate(lib, cat, { item: probe("10.9999/a") })).existing).toBeUndefined();
    expect((await checkCandidate(lib, cat, { item: probe("10.9999/b") })).existing?.key).toBe(a.key);
    // Çöpe atılan kayıt eş sayılmaz; kaydetme yeni kayıt açar.
    lib.trash([a.key]);
    expect((await checkCandidate(lib, cat, { item: probe("10.9999/b") })).existing).toBeUndefined();
    // Dizin kurulduktan sonra (ör. eşitlemeyle) gelen kayıt da bulunur.
    const b = { ...emptyItem("book"), fields: { title: "Sonradan Gelen Kitap", date: "2001", ISBN: "978-975-389-123-4" } };
    lib.store.putMany([{ kind: "item", key: b.key, data: b as unknown as Record<string, unknown> }]);
    const r = saveCandidate(lib, { ...emptyItem("book"), fields: { title: "Sonradan Gelen Kitap", date: "2001", ISBN: "9789753891234" } });
    expect(r).toMatchObject({ key: b.key, created: false });
  });
});
