import { describe, expect, it } from "vitest";
import { cslJson, formatAs } from "../src/core/exporters.js";
import { exportLosses, lossSummary } from "../src/core/exportloss.js";
import { mergeReimport, parseFile } from "../src/core/importers.js";
import { report, zoteroRdf } from "../src/core/zoteroexport.js";
import type { Item } from "../src/core/zotero.js";

// Synthetic records: no user data.
const base = { tags: [], collections: [], relations: [], notes: [], dateAdded: "2020-01-01T00:00:00Z", dateModified: "2020-01-01T00:00:00Z", source: "manual" };
const items: Item[] = [
  { ...base, key: "AAAA2222", itemType: "book", fields: { title: "Tefsîr", place: "Kahire", publisher: "y.y.", date: "1374/1955", numberOfVolumes: "30", edition: "2", shortTitle: "Tefsîr", language: "ar", url: "https://example.org", ISBN: "9789754600000" }, creators: [{ creatorType: "author", lastName: "Taberî", firstName: "Muhammed b. Cerîr et-" }, { creatorType: "nasir", lastName: "Şâkir", firstName: "Mahmûd" }, { creatorType: "muhakkik", lastName: "Türkî", firstName: "Abdullah" }], tags: [{ tag: "tefsir" }], collections: ["C1"], notes: [{ key: "N1", note: "<p>not</p>" }], citeMode: "sozluk" } as Item,
  { ...base, key: "BBBB3333", itemType: "manuscript", fields: { title: "Şerḥ", archive: "Süleymaniye Kütüphanesi", archiveLocation: "Ayasofya", callNumber: "1234", place: "İstanbul", numPages: "1a-200b" }, creators: [{ creatorType: "author", lastName: "Kārî", firstName: "Ali el-" }] } as Item,
  { ...base, key: "CCCC4444", itemType: "journalArticle", fields: { title: "Makale", publicationTitle: "Dergi", volume: "12", issue: "3", pages: "1-20", date: "2004-05", DOI: "10.1/x", journalAbbreviation: "D" }, creators: [{ creatorType: "author", lastName: "Kaya", firstName: "Mahmut" }] } as Item,
];
const what = async (text: string, name: string) => exportLosses(items, (await parseFile(text, name)).items).map((l) => l.what);

describe("dışa aktarım kaybı", () => {
  it("RDF yalnız Künye'ye özgü atıf sistemi seçimini kaybeder", async () => {
    expect(await what(zoteroRdf(items, [{ key: "C1", name: "K" } as never]), "x.rdf")).toEqual(["Atıf sistemi seçimi (hadis, sözlük)"]);
  });

  it("CSL JSON alanları taşır; not, etiket ve koleksiyonu kaybeder", async () => {
    const lost = await what(cslJson(items), "x.json");
    expect(lost).toEqual(expect.arrayContaining(["Notlar", "Etiketler", "Koleksiyonlar"]));
    expect(lost.filter((w) => w.startsWith("Alan:"))).toEqual([]);
  });

  it("RIS: hicrî/milâdî tarih, nâşir ve bozuk DOI korunur; taşınamayan alanlar bildirilir", async () => {
    const text = await formatAs(items, "ris");
    expect(text).toContain("N1  - Tarih: 1374/1955");
    expect(text).toContain("N1  - DOI: 10.1/x");
    const back = (await parseFile(text, "x.ris")).items;
    expect(back[0]!.fields.date).toBe("1374/1955");
    expect(back[0]!.creators.find((c) => c.creatorType === "nasir")).toMatchObject({ lastName: "Şâkir", firstName: "Mahmûd" });
    const lost = exportLosses(items, back).map((l) => l.what);
    expect(lost).not.toContain("Alan: Tarih");
    expect(lost).toEqual(expect.arrayContaining(["Notlar", "Alan: Dergi Kısaltması", "Alan: Sayfa Sayısı"]));
  });

  it("BibTeX: not satırları ayrı kalır, tarih korunur; kayıplar bildirilir", async () => {
    const text = await formatAs(items, "bibtex");
    const back = (await parseFile(text, "x.bib")).items;
    expect(back[0]!.fields.date).toBe("1374/1955");
    expect(back[0]!.creators.find((c) => c.creatorType === "nasir")).toMatchObject({ lastName: "Şâkir", firstName: "Mahmûd" });
    const lost = exportLosses(items, back).map((l) => l.what);
    expect(lost).not.toContain("Alan: Tarih");
    expect(lost).toEqual(expect.arrayContaining(["Rol: Muhakkik (thk.)", "Koleksiyonlar"]));
  });

  it("bozuk DOI RIS dışa aktarımını düşürmez", async () => {
    const one = { ...items[2]!, fields: { ...items[2]!.fields, DOI: "doi 10.1234 eksik" } } as Item;
    await expect(formatAs([one], "ris")).resolves.toContain("TI  - Makale");
  });

  it("özet iletisi: kayıp varsa kayıpsız biçimi önerir, yoksa temiz der", () => {
    expect(lossSummary("RIS", [{ what: "Notlar", count: 3 }], 10, 10)).toBe('RIS biçimi şunları taşımaz: Notlar (3 kayıt). Kayıpsız aktarım için "Künye yedeği" ya da RDF seçin.');
    expect(lossSummary("RDF", [], 500, 800)).toContain("500/800 kayıt");
  });

  it("HTML raporu not içindeki betiği çalıştırmaz", () => {
    const evil = { ...items[1]!, notes: [{ key: "N2", note: '<img src=x onerror="alert(1)"><script>alert(2)</script>' }] } as Item;
    const html = report([evil], []);
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).toContain("Content-Security-Policy");
  });

  it("RIS yeniden içe aktarılınca kütüphanedeki not, etiket, alan, rol ve atıf sistemi silinmez", async () => {
    const back = (await parseFile(await formatAs(items, "ris"), "x.ris")).items;
    const merged = mergeReimport(back[0]!, items[0]!, true);
    expect(merged.notes).toEqual(items[0]!.notes);
    expect(merged.tags).toEqual(items[0]!.tags);
    expect(merged.citeMode).toBe("sozluk");
    const manuscript = mergeReimport(back[1]!, items[1]!, true);
    expect(manuscript.fields.archiveLocation).toBe("Ayasofya");
    expect(manuscript.fields.numPages).toBe("1a-200b");
    const bib = (await parseFile(await formatAs(items, "bibtex"), "x.bib")).items;
    expect(mergeReimport(bib[0]!, items[0]!, true).creators.map((c) => c.creatorType)).toContain("muhakkik");
  });

  it("dosyadaki yeni değer kazanır; RDF ve eşitlemede kayıt bütünüyle gelir, atıf sistemi kalır", () => {
    const changed = { ...items[0]!, fields: { ...items[0]!.fields, title: "Yeni" }, notes: [], tags: [], citeMode: undefined } as Item;
    expect(mergeReimport(changed, items[0]!, true).fields.title).toBe("Yeni");
    const whole = mergeReimport(changed, items[0]!, false);
    expect(whole.notes).toEqual([]);
    expect(whole.citeMode).toBe("sozluk");
  });
});
