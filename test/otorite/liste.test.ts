import { describe, expect, it } from "vitest";
import { type CatalogRow, type LocalRow, type TableRow, decide, deriveId, ownIdOf, ownPersons, parseDecisions, relevantCatalog, tableKey } from "../../src/core/otorite/index.js";

// Yapay satırlar: kullanıcının Şahıslar tablosu depoya girmez (CLAUDE.md).
const dia = (slug: string) => `https://islamansiklopedisi.org.tr/${slug}`;
const catalog: CatalogRow[] = [
  { shortName: "Örnekî", fullName: "Ebû Örnek Örnekî", originalName: "", deathDate: "(ö. 505/1111)", description: "Yapay âlim", source: dia("ornekci") },
  { shortName: "Denemeci", fullName: "", originalName: "", deathDate: "(ö. 300/912)", description: "", source: dia("denemeci") },
  { shortName: "Sınamacı", fullName: "", originalName: "", deathDate: "(ö. 700/1300)", description: "", source: dia("sinamaci") },
  { shortName: "İlgisiz", fullName: "", originalName: "", deathDate: "(ö. 100/718)", description: "", source: dia("ilgisiz") },
];
const row = (dia: string, death: string, extra: Partial<TableRow> = {}): TableRow => ({ dia, death, ei3: "", group: "Arap", ...extra });

describe("Şahıslarım: tek liste", () => {
  it("katalogdan yalnız kullanıcının kayıtlarına dokunan satırlar alınır", () => {
    const rel = relevantCatalog(catalog, [row("Örnekî", "505/1111")], [{ shortName: "Sınamacı", fullName: "", deathDate: "", description: "" }]);
    expect(new Set(rel.map((r) => r.shortName))).toEqual(new Set(["Örnekî", "Sınamacı"]));
    expect(relevantCatalog(catalog, [], [])).toEqual([]);
  });

  it("DİA bağlantılı tablo satırı DİA kaydıyla tek girdi olur; farklı ölüm tarihi ihtilaflı gösterilir", () => {
    const list = ownPersons({ catalog, table: [row("Örnekî", "504/1110", { link: dia("ornekci"), ei3: "al-Örnekī" })], local: [] });
    expect(list.entries).toHaveLength(1);
    const e = list.entries[0]!;
    expect(e.id).toBe(deriveId("sahis", "dia", "ornekci"));
    expect(e.origins).toEqual(["DİA", "Şahıslar tablosu"]);
    expect(e.otherNames).toContain("al-Örnekī");
    expect(e.disputed).toBe(true);
    expect(e.deaths.map((d) => d.from).sort()).toEqual(["DİA", "Şahıslar tablosu"]);
    expect(e.candidates).toEqual([]);
  });

  it("bağlantısız aynı adlı satır birleştirilmez, aday olarak önerilir", () => {
    const list = ownPersons({ catalog, table: [row("Denemeci", "300/912")], local: [] });
    const e = list.entries[0]!;
    expect(e.origins).toEqual(["Şahıslar tablosu"]);
    expect(e.url).toBeUndefined();
    expect(e.candidates).toHaveLength(1);
    expect(e.candidates[0]!.id).toBe(deriveId("sahis", "dia", "denemeci"));
    expect(e.candidates[0]!.origin).toBe("DİA");
  });

  it("ölüm tarihi kesişmeyen adaş önerilmez", () => {
    const list = ownPersons({ catalog, table: [row("Denemeci", "1950")], local: [] });
    expect(list.entries[0]!.candidates).toEqual([]);
  });

  it("'aynı kişi' kararı DİA kimliğini korur, tablo kaydını yönlendirir", () => {
    const table = [row("Denemeci", "300/912", { ei3: "al-Denemejī" })];
    const own = ownIdOf(tableKey(table[0]!));
    const diaId = deriveId("sahis", "dia", "denemeci");
    const list = ownPersons({ catalog, table, local: [], decisions: decide([], own, diaId, "ayni") });
    expect(list.entries).toHaveLength(1);
    const e = list.entries[0]!;
    expect(e.id).toBe(diaId);
    expect(e.merged).toEqual([own]);
    expect(e.origins).toEqual(["DİA", "Şahıslar tablosu"]);
    expect(e.otherNames).toContain("al-Denemejī");
    expect(e.candidates).toEqual([]);
    expect(list.distinctTableNames).toEqual([]);
  });

  it("'farklı kişiler' kararı öneriyi susturur ve Vefeyât'a ayrı kişi olarak bildirilir", () => {
    const table = [row("Denemeci", "300/912")];
    const own = ownIdOf(tableKey(table[0]!));
    const list = ownPersons({ catalog, table, local: [], decisions: decide([], deriveId("sahis", "dia", "denemeci"), own, "farkli") });
    expect(list.entries[0]!.candidates).toEqual([]);
    expect(list.entries[0]!.id).toBe(own);
    expect(list.distinctTableNames).toEqual(["Denemeci"]);
    expect(list.entries[0]!.keptApart).toEqual([{ id: deriveId("sahis", "dia", "denemeci"), name: "Denemeci" }]);
  });

  it("kararın geri alınması öneriyi geri getirir", () => {
    const table = [row("Denemeci", "300/912")];
    const own = ownIdOf(tableKey(table[0]!));
    const diaId = deriveId("sahis", "dia", "denemeci");
    let decisions = decide([], own, diaId, "farkli");
    decisions = decide(decisions, diaId, own, null);
    expect(decisions).toEqual([]);
    expect(ownPersons({ catalog, table, local: [], decisions }).entries[0]!.candidates).toHaveLength(1);
  });

  it("uygulanamayan karar bildirilir, liste bozulmaz", () => {
    const table = [row("Denemeci", "300/912")];
    const list = ownPersons({ catalog, table, local: [], decisions: decide([], "KP-YOK", deriveId("sahis", "dia", "denemeci"), "ayni") });
    expect(list.stale).toHaveLength(1);
    expect(list.entries[0]!.candidates).toHaveLength(1);
  });

  it("kendi kaydı ile tablo satırı aynı listede; aralarındaki öneri bir kez gösterilir", () => {
    const local: LocalRow[] = [{ shortName: "Yeni Yazar", fullName: "", deathDate: "(ö. 1990)", description: "Tarihçi" }];
    const list = ownPersons({ catalog, table: [row("Yeni Yazar", "1990")], local });
    expect(list.entries).toHaveLength(2);
    expect(list.entries.flatMap((e) => e.origins).sort()).toEqual(["kendi kaydı", "Şahıslar tablosu"]);
    expect(list.entries.reduce((n, e) => n + e.candidates.length, 0)).toBe(1);
    expect(list.entries.find((e) => e.origins.includes("kendi kaydı"))!.localName).toBe("Yeni Yazar");
    const local2 = ownPersons({ catalog, table: [], local: [{ shortName: "Ömürlü", fullName: "", deathDate: "(1913-1998)", description: "" }] });
    expect([local2.entries[0]!.births, local2.entries[0]!.deaths.map((d) => d.text)]).toEqual([["1913"], ["1998"]]);
  });

  it("kimlikler belirlenimci: aynı girdi her seferinde aynı kimlikleri verir", () => {
    const input = { catalog, table: [row("Denemeci", "300/912"), row("Başka", "")], local: [{ shortName: "Yeni Yazar", fullName: "", deathDate: "1990", description: "" }] };
    expect(ownPersons(input).entries.map((e) => e.id)).toEqual(ownPersons(input).entries.map((e) => e.id));
  });

  it("depodan gelen bozuk karar düşer", () => {
    expect(parseDecisions([{ a: "x", b: "y", verdict: "ayni", at: "t" }, { a: 1 }, null, { a: "x", b: "y", verdict: "belki", at: "t" }])).toHaveLength(1);
    expect(parseDecisions("bozuk")).toEqual([]);
  });
});

it("sabit tablo kimliğiyle ad ve ölüm tarihi değişikliği kararı taşıyan KP'yi değiştirmez", () => {
  const key = (dia: string, death: string) => ownIdOf(tableKey({ dia, death, group: "", ei3: "", recordId: "deneme_1" }));
  expect(key("Örnek", "1950")).toBe(key("Örnekî", "1951"));
});
