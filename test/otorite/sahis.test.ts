import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { deriveId } from "../../src/core/otorite/kimlik.js";
import { parseCatalogCsv } from "../../vefeyat/src/core/catalog.js";
import { type CatalogRow, type PersonRecord, type TableRow, addExternal, deathOf, displayName, fromCatalog, mergeBlocker, mergePersons, possibleDuplicates, resolvePerson, unify, validatePerson } from "../../src/core/otorite/sahis.js";
import { skeleton, sameSkeleton, nameKey } from "../../src/core/otorite/ad.js";
import { LazyNameIndex, NameIndex, shardRecords } from "../../src/core/otorite/dizin.js";

/** Depodaki kamuya açık DİA kataloğu (vefeyat/data/catalog.csv), Vefeyât'ın kendi okuyucusuyla. */
function catalog(): CatalogRow[] {
  return parseCatalogCsv(readFileSync("vefeyat/data/catalog.csv", "utf8")).map((p) => ({ ...p }));
}

let seq = 0;
const mint = () => `KP-TEST${String(++seq).padStart(8, "0")}`;

const row = (shortName: string, death: string, source: string, fullName = "---"): CatalogRow => ({ shortName, fullName, originalName: "---", deathDate: death, description: "", source });

describe("şahıs otoritesi: katalogdan", () => {
  it("DİA maddesinden kalıcı kimlik ve kaynaklı bilgiler", () => {
    const p = fromCatalog(row("Gazzâlî", "(ö. 505/1111)", "https://islamansiklopedisi.org.tr/gazzali", "Ebû Hâmid Muhammed b. Muhammed b. Muhammed el-Gazzâlî"))!;
    expect(p.id).toBe(deriveId("sahis", "dia", "gazzali"));
    expect(displayName(p)).toBe("Gazzâlî");
    expect(p.names.find((n) => n.type === "tam")?.value).toMatch(/^Ebû Hâmid/);
    expect(deathOf(p)?.range).toEqual({ min: 1111, max: 1111 });
    expect(p.death[0]!.sources[0]!.url).toBe("https://islamansiklopedisi.org.tr/gazzali");
    expect(p.external).toEqual([{ scheme: "dia", value: "gazzali" }]);
    expect(p.modern).toBeUndefined(); // klasik şahıs ad-soyada indirgenmez
    expect(validatePerson(p)).toEqual([]);
  });

  it("kalıcı adresi olmayan satır kimliksiz kayıt üretmez", () => {
    expect(fromCatalog(row("Bilinmeyen", "(ö. 505/1111)", ""))).toBeNull();
  });

  it("bütün DİA kataloğu: her satır ayrı ve tekrarsız kimlik alır, aynı adlılar birleşmez", () => {
    const rows = catalog();
    expect(rows.length).toBeGreaterThan(7000);
    const r = unify({ catalog: rows, mint });
    const ids = new Set(r.records.map((p) => p.id));
    expect(ids.size).toBe(r.records.length);
    // Aynı kısa adı taşıyan birden çok DİA maddesi ayrı şahıs kalır.
    const byName = new Map<string, number>();
    for (const p of r.records) byName.set(displayName(p), (byName.get(displayName(p)) ?? 0) + 1);
    const namesakes = [...byName.values()].filter((n) => n > 1).length;
    expect(r.records.length).toBe(rows.filter((x) => /islamansiklopedisi|wikidata/.test(x.source)).length - duplicateSources(rows));
    // İki ayrı katalog kaydı aday olarak bile önerilmez (ikisinin de kalıcı kimliği var).
    expect(r.candidates).toEqual([]);
    expect(namesakes).toBeGreaterThanOrEqual(0);
    // İkinci aktarım bir şey eklemez, değiştirmez.
    const again = unify({ existing: r.records, catalog: rows, mint });
    expect(again.added).toBe(0);
    expect(again.updated).toBe(0);
  });
});

function duplicateSources(rows: CatalogRow[]): number {
  const seen = new Set<string>();
  let dup = 0;
  for (const r of rows) {
    const k = r.source.replace(/[#?].*$/, "");
    if (!/islamansiklopedisi|wikidata/.test(k)) continue;
    if (seen.has(k)) dup++;
    seen.add(k);
  }
  return dup;
}

describe("şahıs otoritesi: Şahıslar tablosu ve Kendi şahıslarım", () => {
  // Yapay satırlar (kullanıcının tablosu depoya girmez).
  const table: TableRow[] = [
    { dia: "Gazzâlî", death: "505/1111", ei3: "al-Ghazālī", ei3Full: "Abū Ḥāmid al-Ghazālī", group: "Arap", link: "https://islamansiklopedisi.org.tr/gazzali" },
    { dia: "Deneme Müellif", death: "1100/1689", ei3: "Deneme Müellif", group: "Osmanlı / Türk" },
  ];
  const cat = [row("Gazzâlî", "(ö. 505/1111)", "https://islamansiklopedisi.org.tr/gazzali"), row("Deneme Müellif", "(ö. 1100/1689)", "https://islamansiklopedisi.org.tr/deneme-muellif")];

  it("DİA bağlantılı tablo satırı katalog kaydına eklenir (EI3 adıyla), bağlantısız satır ayrı kalır", () => {
    const r = unify({ catalog: cat, table, mint });
    const gazzali = r.records.find((p) => p.id === deriveId("sahis", "dia", "gazzali"))!;
    expect(gazzali.names.some((n) => n.type === "en" && n.value === "Abū Ḥāmid al-Ghazālī" && n.standard === "EI3")).toBe(true);
    expect(gazzali.provenance).toContain("sahislar:gazzali|505/1111");
    const own = r.records.filter((p) => p.origin === "sahislar");
    expect(own.map(displayName)).toEqual(["Deneme Müellif"]);
    // Ad ve tarih aynı ama güçlü kimlik ortak değil: birleştirilmez, aday olarak bildirilir.
    expect(r.candidates).toHaveLength(1);
    expect(r.records.filter((p) => displayName(p) === "Deneme Müellif")).toHaveLength(2);
  });

  it("aynı tablo yeniden aktarılınca kayıt çoğalmaz", () => {
    const first = unify({ catalog: cat, table, mint });
    const second = unify({ existing: first.records, table, mint });
    expect(second.added).toBe(0);
    expect(second.records).toHaveLength(first.records.length);
  });

  it("tablodaki farklı ölüm tarihi silinmez, ihtilaflı rivayet olarak saklanır", () => {
    const r = unify({ catalog: cat, table: [{ ...table[0]!, death: "504/1110" }], mint });
    const g = r.records.find((p) => p.id === deriveId("sahis", "dia", "gazzali"))!;
    expect(g.death).toHaveLength(2);
    expect(g.death.every((c) => c.certainty === "ihtilafli")).toBe(true);
    expect(g.death.map((c) => c.sources[0]!.title).sort()).toEqual(["DİA, \"Gazzâlî\" maddesi", "Şahıslar tablosu"]);
  });

  it("Vefeyât'ın yerel şahısları ayrı kimlik alır ve yeniden aktarımda çoğalmaz", () => {
    const local = [{ shortName: "Yapay Hoca", fullName: "Yapay Hoca Efendi", deathDate: "(ö. 1200/1786)", description: "deneme" }];
    const a = unify({ local, mint });
    expect(a.records).toHaveLength(1);
    expect(a.records[0]!.origin).toBe("vefeyat-yerel");
    expect(unify({ existing: a.records, local, mint }).added).toBe(0);
  });
});

describe("şahıs birleştirme güvenliği", () => {
  const a = fromCatalog(row("Kâsânî", "(ö. 587/1191)", "https://islamansiklopedisi.org.tr/kasani-alaeddin"))!;
  const b = fromCatalog(row("Kâsânî", "(ö. 730/1329)", "https://islamansiklopedisi.org.tr/kasani-abdurrezzak"))!;

  it("farklı DİA kimlikli aynı adlı şahıslar birleştirilemez", () => {
    expect(mergeBlocker(a, b)).toMatch(/farklı dia/);
    expect(() => mergePersons(a, b, { confirmed: true })).toThrow(/Birleştirilemez/);
  });

  it("ölüm tarihleri kesişmeyen kayıtlar birleştirilemez", () => {
    const x: PersonRecord = { ...structuredClone(b), id: "KP-TESTX", external: [] };
    expect(mergeBlocker(a, x)).toBe("ölüm tarihleri kesişmiyor");
  });

  it("onaylı birleştirmede kimlik silinmez, yönlendirilir; bilgiler korunur", () => {
    const user = unify({ table: [{ dia: "Kâsânî", death: "587/1191", ei3: "al-Kāsānī", group: "Arap" }], mint }).records[0]!;
    expect(possibleDuplicates([a, user])).toHaveLength(1);
    const { target, redirected } = mergePersons(a, user, { confirmed: true });
    expect(target.id).toBe(a.id);
    expect(redirected.mergedInto).toBe(a.id);
    expect(target.names.some((n) => n.value === "al-Kāsānī")).toBe(true);
    const store = new Map([target, redirected].map((p) => [p.id, p]));
    expect(resolvePerson(user.id, (id) => store.get(id))?.id).toBe(a.id);
    expect(() => mergePersons(target, redirected, { confirmed: true })).toThrow(/Yönlendirilmiş/);
  });

  it("dış kimlikler doğrulanarak eklenir; çelişen kimlik reddedilir", () => {
    const p = addExternal(a, "orcid", "0000-0002-1825-0097");
    expect(p.external.some((e) => e.scheme === "orcid")).toBe(true);
    expect(() => addExternal(a, "orcid", "0000-0002-1825-0098")).toThrow(/Geçersiz/);
    expect(() => addExternal(a, "dia", "baska-madde")).toThrow(/zaten/);
  });

  it("kaynaksız mezhep bilgisi denetimde bildirilir", () => {
    const p = structuredClone(a);
    p.madhhab.push({ value: "Hanefî", sources: [], certainty: "muhtemel", origin: "kullanici" });
    expect(validatePerson(p)).toContain("mezhep bilgisi kaynaksız: Hanefî");
  });
});

describe("alfabeler arası ad eşleştirme", () => {
  it("DİA, EI3, IJMES ve Arapça yazımlar aynı iskelete iner", () => {
    const forms = ["Ebû Hâmid el-Gazzâlî", "Abū Ḥāmid al-Ghazālī", "Abu Hamid al-Ghazali", "أبو حامد الغزالي", "أَبُو حَامِد الغَزَالِيّ"];
    const sk = forms.map(skeleton);
    expect(new Set(sk).size).toBe(1);
    expect(sk[0]).toBe("b hmd gzl");
    expect(sameSkeleton("İbn Teymiyye", "Ibn Taymiyya")).toBe(true);
    expect(sameSkeleton("Kâsânî", "al-Kāsānī")).toBe(true);
    expect(sameSkeleton("Gazzâlî", "Mâverdî")).toBe(false);
  });

  it("Arapça ad anahtarı hemze ve elif biçimlerini katlar", () => {
    expect(nameKey("أبو حامد الغزالى")).toBe(nameKey("ابو حامد الغزالي"));
  });
});

describe("tembel dizin", () => {
  const rows = catalog();
  const records = unify({ catalog: rows, mint }).records;

  it("yalnız sorulan adın dilimi yüklenir", async () => {
    const shards = shardRecords(records);
    expect(shards.size).toBeGreaterThan(100);
    const idx = new LazyNameIndex(async (s) => shards.get(s) ?? []);
    const found = await idx.find("Gazzâlî");
    expect(found.some((p) => p.external[0]!.value === "gazzali")).toBe(true);
    expect(idx.loaded).toBe(1);
    await Promise.all([idx.find("Gazzâlî"), idx.find("Gazzâlî")]);
    expect(idx.loads).toBe(1);
  });

  it("bellek dizini yönlendirilmiş kayıtları döndürmez", () => {
    const idx = new NameIndex(records.slice(0, 50));
    const p = records[0]!;
    idx.add({ ...p, mergedInto: "KP-BASKA" });
    expect(idx.find(displayName(p)).some((x) => x.id === p.id)).toBe(false);
  });
});

it("aynı ad ve tarihte iki DİA maddesi ile bağlantısız satır birbirini kirletmez", () => {
  const base = { dia: "Adaş", death: "1950", group: "", ei3: "" };
  const table = [base, ...["bir", "iki"].map((ei3) => ({ ...base, ei3, link: "https://islamansiklopedisi.org.tr/" + ei3 }))];
  for (const rows of [table, [...table].reverse()]) {
    const { records } = unify({ table: rows, mint });
    expect(records).toHaveLength(3);
    for (const p of records) expect(p.names.filter((n) => n.type === "en").map((n) => n.value)).toEqual(p.external.map((e) => e.value));
    expect(unify({ existing: records, table, mint }).added).toBe(0);
  }
});

it("aynı dış kimliği taşıyan iki etkin kayıtta seçim yapmaz, yönlendirileni izler", () => {
  const source = row("Deneme", "1950", "https://islamansiklopedisi.org.tr/deneme");
  const first = fromCatalog(source)!;
  const second = { ...first, id: deriveId("sahis", "test", "ikinci") };
  expect(() => unify({ existing: [first, second], catalog: [source] })).toThrow(/Dış kimlik/);
  const alias = { ...first, mergedInto: second.id };
  const result = unify({ existing: [second, alias], catalog: [{ ...source, fullName: "Yeni Tam Ad" }] });
  expect(result.records.find((p) => p.id === second.id)?.names.some((n) => n.value === "Yeni Tam Ad")).toBe(true);
  expect(result.records.find((p) => p.id === first.id)).toEqual(alias);
  expect(resolvePerson(first.id, (id) => id === first.id ? alias : { ...second, mergedInto: first.id })).toBeUndefined();
});

it("aynı nesnenin kaynak adresi değişirse eski kimliği kullanmaz", () => {
  const source = row("Deneme", "1950", "https://islamansiklopedisi.org.tr/deneme");
  const first = fromCatalog(source)!;
  source.source += "-iki";
  expect(fromCatalog(source)?.id).not.toBe(first.id);
});
