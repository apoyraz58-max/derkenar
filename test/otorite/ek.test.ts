import { describe, expect, it } from "vitest";
import { type CatalogRow, type PersonAdditions, type TableRow, addAddition, checkAddition, deriveId, ownPersons, parseAdditions, removeAddition } from "../../src/core/otorite/index.js";

// Yapay katalog ve tablo satırları; kaynak adları yapaydır.
const dia = (slug: string) => `https://islamansiklopedisi.org.tr/${slug}`;
const catalog: CatalogRow[] = [{ shortName: "Örnekî", fullName: "", originalName: "", deathDate: "(ö. 505/1111)", description: "", source: dia("ornekci") }];
const table: TableRow[] = [{ dia: "Örnekî", death: "504/1110", ei3: "", group: "Arap", link: dia("ornekci") }];
const ID = deriveId("sahis", "dia", "ornekci");
const src = { kind: "kitap" as const, title: "Yapay Tabakat", volume: "II", page: "45" };
const list = (additions: PersonAdditions) => ownPersons({ catalog, table, local: [], additions }).entries[0]!;

describe("şahıs kaydına kaynaklı bilgi", () => {
  it("mezhep ve ilmî gelenek kaynaksız eklenemez; disiplin eklenebilir ama kaynaksız görünür", () => {
    expect(checkAddition({ field: "madhhab", value: "Hanefî", certainty: "kuvvetli" }).ok).toBe(false);
    expect(checkAddition({ field: "traditions", value: "Mâtürîdî", certainty: "kuvvetli" }).ok).toBe(false);
    expect(checkAddition({ field: "madhhab", value: "Hanefî", certainty: "kuvvetli", source: src }).ok).toBe(true);
    const d = checkAddition({ field: "disciplines", value: "fıkıh usulü", certainty: "muhtemel" });
    expect(d.ok).toBe(true);
    let all = addAddition({}, ID, (d as { addition: never }).addition);
    all = addAddition(all, ID, { field: "madhhab", value: "Hanefî", certainty: "kuvvetli", source: src });
    const facts = list(all).facts;
    expect(facts.find((f) => f.field === "disciplines")).toMatchObject({ value: "fıkıh usulü", unsourced: true });
    expect(facts.find((f) => f.field === "madhhab")).toMatchObject({ value: "Hanefî", sources: ["Yapay Tabakat, II, 45"], unsourced: false });
  });

  it("şehir rol ister; kaynak adresi yalnız https", () => {
    expect(checkAddition({ field: "places", value: "Buhara", certainty: "kuvvetli", source: src }).ok).toBe(false);
    expect(checkAddition({ field: "places", value: "Buhara", role: "dogum", certainty: "kuvvetli", source: src }).ok).toBe(true);
    expect(checkAddition({ field: "bioSources", value: "x", certainty: "kesin", source: { ...src, url: "javascript:alert(1)" } }).ok).toBe(false);
  });

  it("dış kimlik doğrulanır; çelişen ikinci kimlik reddedilir", () => {
    expect(checkAddition({ field: "external", role: "orcid", value: "0000-0002-1825-0097", certainty: "kesin" }).ok).toBe(true);
    expect(checkAddition({ field: "external", role: "orcid", value: "0000-0002-1825-0098", certainty: "kesin" }).ok).toBe(false);
    const record = list({}).record;
    const r = checkAddition({ field: "external", role: "dia", value: "baska-madde", certainty: "kesin" }, record);
    expect(r.ok).toBe(false);
    const w = checkAddition({ field: "external", role: "wikidata", value: "https://www.wikidata.org/wiki/Q42", certainty: "kesin" }, record);
    expect(w.ok && w.addition.value).toBe("Q42");
    const e = list(addAddition({}, ID, (w as { addition: never }).addition));
    expect(e.facts.find((f) => f.label === "WIKIDATA")).toMatchObject({ value: "Q42", url: "https://www.wikidata.org/wiki/Q42" });
  });

  it("bir rivayeti reddetmek onu silmez; ihtilaf kalkar; ret geri alınabilir", () => {
    const before = list({});
    expect(before.disputed).toBe(true);
    const all = addAddition({}, ID, { field: "reject", role: "death", value: "504/1110", certainty: "kesin", note: "Yanlış okuma" });
    const after = list(all);
    expect(after.disputed).toBe(false);
    expect(after.deaths.map((d) => d.text)).toEqual(["ö. 505/1111"]);
    const r = after.rivayet.find((x) => x.text === "504/1110")!;
    expect(r).toMatchObject({ rejected: true, from: "Şahıslar tablosu" });
    const undone = list(removeAddition(all, ID, r.rejectKey!));
    expect(undone.disputed).toBe(true);
  });

  it("aynı ek ikinci kez eklenince çoğalmaz; ek kaldırılabilir", () => {
    const a = { field: "disciplines" as const, value: "kelâm", certainty: "muhtemel" as const };
    let all = addAddition(addAddition({}, ID, a), ID, a);
    expect(all[ID]).toHaveLength(1);
    const key = list(all).facts.find((f) => f.value === "kelâm")!.additionKey!;
    all = removeAddition(all, ID, key);
    expect(all[ID]).toBeUndefined();
    expect(list(all).facts.some((f) => f.value === "kelâm")).toBe(false);
  });

  it("birleştirilmiş kayda eklenen bilgi hedef kayıtta görünür", () => {
    const t: TableRow[] = [{ dia: "Örnekî", death: "505/1111", ei3: "", group: "Arap" }];
    const own = ownPersons({ catalog, table: t, local: [] }).entries[0]!;
    const all = addAddition({}, own.id, { field: "disciplines", value: "kelâm", certainty: "muhtemel" });
    const merged = ownPersons({ catalog, table: t, local: [], additions: all, decisions: [{ a: own.id, b: ID, verdict: "ayni", at: "" }] }).entries[0]!;
    expect(merged.id).toBe(ID);
    expect(merged.facts.some((f) => f.value === "kelâm")).toBe(true);
  });

  it("depodan gelen bozuk ek düşer", () => {
    const parsed = parseAdditions({ [ID]: [{ key: "k", field: "disciplines", value: "x", certainty: "kesin", at: "t" }, { field: "yok" }], "bozuk": [] });
    expect(Object.keys(parsed)).toEqual([ID]);
    expect(parsed[ID]).toHaveLength(1);
    expect(parseAdditions(null)).toEqual({});
  });
});
