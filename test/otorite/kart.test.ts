import { cardEditions, parseEditionChoices } from "../../src/core/otorite/kart.js";
import { describe, expect, it } from "vitest";
import { type CatalogRow, type LibraryWork, type TableRow, addAddition, cardBibliography, creatorMatch, deriveId, personEntry } from "../../src/core/otorite/index.js";

// Yapay katalog ve kütüphane kayıtları.
const dia = (slug: string) => `https://islamansiklopedisi.org.tr/${slug}`;
const catalog: CatalogRow[] = [
  { shortName: "Örnekî", fullName: "Ebû Hâmid Muhammed b. Muhammed el-Örnekî", originalName: "", deathDate: "(ö. 505/1111)", description: "", source: dia("ornekci") },
  { shortName: "Fahreddin er-Denemî", fullName: "Ebû Abdillâh Fahreddîn Muhammed b. Ömer er-Denemî", originalName: "", deathDate: "(ö. 606/1210)", description: "", source: dia("fahreddin-er-denemi") },
  { shortName: "Ebû Bekir er-Denemî", fullName: "", originalName: "", deathDate: "(ö. 313/925)", description: "", source: dia("denemi-ebu-bekir") },
];
const input = { catalog, table: [] as TableRow[], local: [] };

const lib: LibraryWork[] = [
  { key: "A", title: "el-Müstasfâ", year: "1993", itemType: "book", creators: [{ family: "Örnekî", given: "Ebû Hâmid", role: "author" }] },
  { key: "B", title: "İhyâ", year: "2004", itemType: "book", creators: [{ family: "Örnekî", role: "author" }] },
  { key: "C", title: "Örnekî'de Kesb", year: "2010", itemType: "journalArticle", creators: [{ family: "Yazar", given: "Çağdaş", role: "author" }] },
  { key: "D", title: "Ebû Hâmid el-Örnekî ve Usûl", year: "2015", itemType: "thesis", creators: [{ family: "Araştırmacı", given: "Bir", role: "author" }] },
  { key: "E", title: "Başka Bir Kitap", itemType: "book", creators: [{ family: "Örnekî", given: "Ahmed", role: "author" }] },
  { key: "F", title: "el-Mahsûl", itemType: "book", creators: [{ family: "Denemî", role: "author" }] },
  { key: "G", title: "Tahkikli Eser", itemType: "book", creators: [{ family: "Başkası", role: "author" }, { family: "Örnekî", given: "Ebû Hâmid", role: "editor" }] },
];

describe("şahıs kartı", () => {
  it("seçilen katalog satırından kişinin girdisi kurulur; Şahıslarım'daki ekler kartta da görünür", () => {
    const id = deriveId("sahis", "dia", "ornekci");
    const e = personEntry({ ...input, additions: addAddition({}, id, { field: "disciplines", value: "fıkıh usulü", certainty: "muhtemel" }) }, catalog[0]!)!;
    expect(e.id).toBe(id);
    expect(e.url).toBe(dia("ornekci"));
    expect(e.facts.some((f) => f.value === "fıkıh usulü")).toBe(true);
  });

  it("Şahıslar tablosundan ya da kendi kaydından gelen kişi de bulunur", () => {
    const table: TableRow[] = [{ dia: "Tablodaki Kişi", death: "1950", ei3: "", group: "Batılı" }];
    const t = personEntry({ ...input, table }, { shortName: "Tablodaki Kişi", fullName: "", originalName: "", deathDate: "(ö. 1950)", description: "Şahıslar tablosu", source: "kunye:sahislar:tablodaki-kisi" });
    expect(t?.origins).toEqual(["Şahıslar tablosu"]);
    const l = personEntry({ ...input, local: [{ shortName: "Yerel Kişi", fullName: "", deathDate: "(ö. 1990)", description: "" }] }, { shortName: "Yerel Kişi", fullName: "", originalName: "", deathDate: "(ö. 1990)", description: "", source: "vefeyat:yerel:yerel-kisi" });
    expect(l?.origins).toEqual(["kendi kaydı"]);
  });

  it("yazar eşleşmesi: ad+soyad kuvvetli, yalnız soyad muhtemel, tutmayan ad eşleşmez", () => {
    const p = personEntry(input, catalog[0]!)!.record;
    expect(creatorMatch(p, { family: "Örnekî", given: "Ebû Hâmid", role: "author" })).toBe("kuvvetli");
    expect(creatorMatch(p, { family: "Örnekî", role: "author" })).toBe("muhtemel");
    expect(creatorMatch(p, { family: "Örnekî", given: "Ahmed", role: "author" })).toBeNull();
    // Aynı nisbeyi taşıyan iki kişi: yalnız "Denemî" ikisinin de meşhur adı değil, eşleşmez.
    const razi = personEntry(input, catalog[1]!)!.record;
    expect(creatorMatch(razi, { family: "Denemî", role: "author" })).toBeNull();
  });

  it("kendi eserleri ile başlığında adı geçenler ayrı; tahkik ayrı rolle", () => {
    const b = cardBibliography(personEntry(input, catalog[0]!)!.record, lib);
    expect(b.authored.map((x) => [x.work.key, x.certainty, x.role])).toEqual([
      ["A", "kuvvetli", "muellif"],
      ["G", "kuvvetli", "nesir"],
      ["B", "muhtemel", "muellif"],
    ]);
    expect(b.mentioned.tez.map((w) => w.key)).toEqual(["D"]);
    expect(b.mentioned.makale.map((w) => w.key)).toEqual(["C"]);
    // Kısa nisbe (altı harften kısa, "Denemî" değil "Râzî" gibi) tek başına başlıkta aranmaz.
    const short = cardBibliography(personEntry({ ...input, catalog: [{ ...catalog[2]!, shortName: "Râzî" }] }, { ...catalog[2]!, shortName: "Râzî" })!.record, [{ key: "R", title: "Râzî'nin Tefsiri", itemType: "book", creators: [] }]);
    expect(short.mentioned.kitap).toEqual([]);
    expect(b.authored.some((x) => x.work.key === "E")).toBe(false);
  });
});

describe("kartta baskı önerisi", () => {
  const p = personEntry(input, catalog[0]!)!.record;
  const editions = [lib[0]!, { ...lib[0]!, key: "H", year: "2011" }];
  const groups = (items: LibraryWork[]) => cardEditions(p.id, cardBibliography(p, items).authored);
  it("kitapları önerir, makale ve editör eşleşmelerini katmaz", () => {
    const result = groups([...editions, { ...lib[0]!, key: "J", itemType: "journalArticle" }, lib[6]!]);
    expect(result).toHaveLength(1);
    expect(result[0]!.members.map((m) => m.work.key)).toEqual(["H", "A"]);
    expect(groups([lib[0]!])).toHaveLength(0);
  });
  it("sıra değişse de onayı tanır, yeni baskı bilgisi için yeniden sorar", () => {
    const id = groups(editions)[0]!.id;
    expect(groups([...editions].reverse())[0]!.id).toBe(id);
    expect(groups(editions.map((w) => ({ ...w, edition: "2" })))[0]!.id).not.toBe(id);
    expect(parseEditionChoices([id, id, "KE-bozuk", p.id, null])).toEqual([id]);
  });
});

it("adı değişmiş tablo satırından yalnız aynı DİA maddesine kaynaklı bilgi taşır", () => {
  const selected = catalog[0]!;
  const table = [{ dia: "Başka Yazım", death: "1900-1950", ei3: "Variant", link: selected.source + "#1", group: "" }];
  const card = personEntry({ ...input, table }, selected)!;
  expect(card.otherNames).toContain("Variant");
  expect(card.births).toHaveLength(1);
  expect(card.disputed).toBe(true);
});

it("bağlantısız adaşlarda kart ilk satırı seçmez, tam adı ve tarihi izler", () => {
  const table = ["Birinci", "İkinci"].map((diaFull) => ({ dia: "Adaş", death: "1950", diaFull, ei3: "", group: "" }));
  const selected = { shortName: "Adaş", fullName: "", deathDate: "(ö. 1950)", source: "kunye:sahislar:adas", originalName: "", description: "" };
  expect(personEntry({ ...input, table }, selected)).toBeNull();
  const choose = (rows: TableRow[]) => personEntry({ ...input, table: rows }, { ...selected, fullName: "İkinci" })!;
  expect(choose(table).otherNames).toEqual(["İkinci"]);
  expect(choose([...table].reverse()).id).toBe(choose(table).id);
});

it("yerel Wikidata seçimi ve aynı Q kaydı ortak kimliği kullanır", () => {
  const local = [{ shortName: "Yapay", fullName: "", deathDate: "(ö. 1980)", description: "", identity: "wd:Q123" }];
  const person = { ...local[0]!, source: "vefeyat:yerel:yapay", originalName: "" };
  const external = { ...person, source: "https://www.wikidata.org/wiki/Q123" };
  const records = { table: [], catalog: [external], local };
  expect(personEntry(records, person)?.id).toBe(deriveId("sahis", "wikidata", "Q123"));
  expect(personEntry(records, external)?.localName).toBe("Yapay");
});

it("aynı kart yeniden açıldığında dizini kullanır, tablo yenilenince eski satırı göstermez", () => {
  let reads = 0;
  const table = [{ get dia() { reads++; return "Başka"; }, ei3: "", group: "" },
    { dia: "Örnekî", ei3: "Variant", group: "", link: catalog[0]!.source }];
  const card = () => personEntry({ ...input, table }, catalog[0]!)!;
  expect(card().otherNames).toContain("Variant");
  const first = reads;
  expect(card().otherNames).toContain("Variant");
  expect(reads).toBe(first);
  expect(personEntry({ ...input, table: table.slice(0, 1) }, catalog[0]!)!.otherNames).not.toContain("Variant");
});
