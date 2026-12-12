import { describe, expect, it } from "vitest";
import { type ExpressionRecord, type ManifestationRecord, type ManuscriptRecord, type PassageRecord, type WorkRecord, WorkAuthority, validateWork } from "../../src/core/otorite/eser.js";
import { type PersonRelation, checkChronology, checkRelation, checkWork, contemporaneity, displayRange } from "../../src/core/otorite/iliski.js";
import { deriveId, mintId } from "../../src/core/otorite/kimlik.js";
import { type PersonRecord, emptyPerson } from "../../src/core/otorite/sahis.js";
import { parseDate } from "../../src/core/otorite/tarih.js";
import { noteContext, resolveMention, candidatesFor, WEIGHTS } from "../../src/core/otorite/teshis.js";

const t = "2026-12-11T00:00:00.000Z";
const src = { kind: "kitap" as const, title: "Yapay kaynak", volume: "1", page: "10" };

/** Yapay şahıs: kimliği ve tarihleri testte verilir (gerçek biyografi iddiası değildir). */
function person(slug: string, name: string, death?: string, birth?: string, extra: Partial<PersonRecord> = {}): PersonRecord {
  const p = emptyPerson(deriveId("sahis", "dia", slug), "dia", name);
  if (death) p.death.push({ value: parseDate(death), sources: [src], certainty: "kuvvetli", origin: "katalog" });
  if (birth) p.birth.push({ value: parseDate(birth), sources: [src], certainty: "kuvvetli", origin: "katalog" });
  return { ...p, ...extra };
}

function work(title: string, author: string, composed?: string): WorkRecord {
  return { id: mintId("eser"), titles: [{ type: "meshur", value: title }], attributions: [{ value: author, sources: [src], certainty: "kesin", origin: "kullanici" }], composed: composed ? [{ value: parseDate(composed), sources: [src], certainty: "kuvvetli", origin: "kullanici" }] : [], subjects: [], relations: [], external: [], modified: t };
}

describe("eser otoritesi (LRM)", () => {
  const author = person("yapay-musannif", "Yapay Musannif", "593/1197");
  const sarih = person("yapay-sarih", "Yapay Şârih", "786/1384");
  const metin = work("el-Yapay", author.id);
  const serh = { ...work("Şerhu'l-Yapay", sarih.id), relations: [{ type: "serh" as const, target: metin.id, sources: [src], certainty: "kesin" as const }] };
  const asil: ExpressionRecord = { id: mintId("versiyon"), work: metin.id, type: "asil", language: "ar", translators: [], modified: t };
  const tercume: ExpressionRecord = { id: mintId("versiyon"), work: metin.id, type: "tercume", language: "tr", translators: [{ value: sarih.id, sources: [src], certainty: "muhtemel", origin: "kullanici" }], modified: t };
  const baskiA: ManifestationRecord = { id: mintId("baski"), expression: asil.id, type: "tahkik", editors: [], publisher: "Yapay Yayınevi", year: "1990", volumes: 4, itemKeys: ["ITEMA001", "ITEMA002"], modified: t };
  const baskiB: ManifestationRecord = { id: mintId("baski"), expression: asil.id, type: "baski", editors: [], year: "1318", itemKeys: ["ITEMB001"], modified: t };
  const nusha: ManuscriptRecord = { id: mintId("nusha"), expression: asil.id, library: "Yapay Kütüphane", shelfmark: "Yapay 123", itemKeys: [], modified: t };
  const pasaj: PassageRecord = { id: mintId("pasaj"), work: metin.id, at: { manifestation: baskiA.id, volume: "2", page: "45" }, modified: t };

  function authority(): WorkAuthority {
    const a = new WorkAuthority();
    for (const e of [metin, serh, asil, tercume, baskiA, baskiB, nusha, pasaj]) a.put(structuredClone(e));
    return a;
  }

  it("baskı sahipliğini sessizce değiştirmez, güncellemede eski bağı kaldırır", () => {
    const a = authority();
    expect(() => a.put({ ...baskiB, itemKeys: ["YENI", "ITEMA001"] })).toThrow(/bağlı/);
    expect(a.chainOfItem("YENI")).toEqual({});
    expect(a.chainOfItem("ITEMB001").manifestation?.id).toBe(baskiB.id);
    expect(() => a.put({ ...baskiB, id: asil.id })).toThrow(/kimliği/);
    a.put({ ...baskiA, itemKeys: ["ITEMA002"] });
    expect(a.chainOfItem("ITEMA001")).toEqual({});
  });

  it("yönlendirilen versiyonu ve baskıyı izler, döngüde eser uydurmaz", () => {
    const a = authority();
    a.put({ ...asil, mergedInto: tercume.id });
    expect(a.family(metin.id)?.manifestations).toHaveLength(2);
    a.put({ ...baskiA, mergedInto: baskiB.id });
    expect(a.chainOfItem("ITEMA001")).toMatchObject({ manifestation: { id: baskiB.id }, expression: { id: tercume.id } });
    a.put({ ...tercume, mergedInto: asil.id });
    expect(a.chainOfItem("ITEMA001").work).toBeUndefined();
    a.put({ ...metin, mergedInto: serh.id });
    a.put({ ...serh, mergedInto: metin.id });
    expect(a.work(metin.id)).toBeUndefined();
  });

  it("birleşen şerhin iki nispetini ihtilaflı ve iki ilişki kaynağını görünür tutar", () => {
    const a = authority();
    const copy = work("İkinci kayıt", author.id);
    copy.relations.push({ ...serh.relations[0]!, sources: [{ ...src, page: "27" }] });
    a.put(copy);
    const result = a.mergeWorks(serh.id, copy.id, { confirmed: true });
    expect(validateWork(result, () => true)).toEqual([]);
    expect(result.attributions.map((c) => c.certainty)).toEqual(["ihtilafli", "ihtilafli"]);
    expect(result.relations.flatMap((r) => r.sources.map((s) => s.page))).toEqual(["10", "27"]);
  });

  it("baskılar, tercüme ve nüsha aynı esere bağlanır; kütüphane kaydından esere varılır", () => {
    const a = authority();
    const fam = a.family(metin.id)!;
    expect(fam.expressions.map((e) => e.type).sort()).toEqual(["asil", "tercume"]);
    expect(fam.manifestations).toHaveLength(2);
    expect(fam.manuscripts.map((m) => m.shelfmark)).toEqual(["Yapay 123"]);
    expect(a.chainOfItem("ITEMA002").work?.id).toBe(metin.id);
    expect(a.chainOfItem("ITEMA002").manifestation?.volumes).toBe(4);
    expect(a.chainOfItem("YOK")).toEqual({});
  });

  it("şerh ilişkisi iki yönden görünür; şahsın eserleri listelenir", () => {
    const a = authority();
    expect(a.relationsOf(metin.id).incoming.map((x) => x.from.titles[0]!.value)).toEqual(["Şerhu'l-Yapay"]);
    expect(a.worksOf(author.id).map((x) => x.work.id)).toEqual([metin.id]);
  });

  it("eser birleştirme kimliği yönlendirir, baskıları ve kütüphane kayıtlarını korur", () => {
    const a = authority();
    const kopya = work("Kitâbü'l-Yapay", author.id);
    const kopyaAsil: ExpressionRecord = { id: mintId("versiyon"), work: kopya.id, type: "asil", translators: [], modified: t };
    const kopyaBaski: ManifestationRecord = { id: mintId("baski"), expression: kopyaAsil.id, type: "baski", editors: [], itemKeys: ["ITEMC001"], modified: t };
    for (const e of [kopya, kopyaAsil, kopyaBaski]) a.put(e);
    const merged = a.mergeWorks(metin.id, kopya.id, { confirmed: true });
    expect(merged.titles.map((x) => x.value)).toContain("Kitâbü'l-Yapay");
    expect(a.work(kopya.id)?.id).toBe(metin.id);
    expect(a.works.get(kopya.id)?.mergedInto).toBe(metin.id);
    // Eski eserin kütüphane kaydı (atıf yapılan kaynak) aynı anahtarla, artık birleşik esere varır.
    expect(a.chainOfItem("ITEMC001").work?.id).toBe(metin.id);
    expect(a.chainOfItem("ITEMC001").manifestation?.itemKeys).toEqual(["ITEMC001"]);
    expect(a.family(metin.id)!.manifestations).toHaveLength(3);
    // Pasajın baskıya özgü cilt/sayfası değişmez.
    expect(a.passages.get(pasaj.id)?.at).toEqual({ manifestation: baskiA.id, volume: "2", page: "45" });
  });

  it("şerh ile metni ya da farklı dış kimlikli eserleri birleştirmez", () => {
    const a = authority();
    expect(() => a.mergeWorks(metin.id, serh.id, { confirmed: true })).toThrow(/şerhi/);
    const x = { ...work("X", author.id), external: [{ scheme: "wikidata" as const, value: "Q1" }] };
    const y = { ...work("Y", author.id), external: [{ scheme: "wikidata" as const, value: "Q2" }] };
    a.put(x); a.put(y);
    expect(() => a.mergeWorks(x.id, y.id, { confirmed: true })).toThrow(/farklı wikidata/);
  });

  it("ihtilaflı nispet işaretlenmeli; kaynaksız ilişki bildirilir", () => {
    const disputed: WorkRecord = { ...work("Nispeti ihtilaflı", author.id), attributions: [
      { value: author.id, sources: [src], certainty: "ihtilafli", origin: "kullanici" },
      { value: sarih.id, sources: [src], certainty: "ihtilafli", origin: "kullanici" },
    ] };
    const exists = (id: string) => [author.id, sarih.id].includes(id);
    expect(validateWork(disputed, exists)).toEqual([]);
    const a = new WorkAuthority();
    a.put(disputed);
    expect(a.worksOf(author.id)[0]!.disputed).toBe(true);
    const bad: WorkRecord = { ...disputed, attributions: disputed.attributions.map((c) => ({ ...c, certainty: "kuvvetli" as const })), relations: [{ type: "reddiye", target: metin.id, sources: [], certainty: "muhtemel" }] };
    expect(validateWork(bad, exists)).toEqual(["birden çok nispet var ama ihtilaflı işaretlenmemiş", "kaynaksız ilişki: reddiyesi"]);
  });

  it("müellif-eser uyuşmazlıkları bulunur", () => {
    const geç = work("Geç eser", author.id, "650/1252");
    const persons = new Map([author, sarih].map((p) => [p.id, p]));
    expect(checkWork(geç, (id) => persons.get(id), () => undefined)[0]?.verdict).toBe("imkansiz");
    const once = person("yapay-erken", "Yapay Erken", "400/1010", "350/961");
    persons.set(once.id, once);
    const imkansizSerh: WorkRecord = { ...work("Erken şerh", once.id), relations: [{ type: "serh", target: metin.id, sources: [src], certainty: "kesin" }] };
    const authorWithBirth = { ...author, birth: [{ value: parseDate("510/1116"), sources: [src], certainty: "kuvvetli" as const, origin: "katalog" as const }] };
    persons.set(author.id, authorWithBirth);
    const f = checkWork(imkansizSerh, (id) => persons.get(id), (id) => (id === metin.id ? metin : undefined));
    expect(f.some((x) => x.verdict === "imkansiz" && /önce ölmüş/.test(x.message))).toBe(true);
    expect(checkWork(serh, (id) => persons.get(id), (id) => (id === metin.id ? metin : undefined))).toEqual([]);
  });
});

describe("ilmî ilişkiler ve kronoloji", () => {
  const hoca = person("yapay-hoca", "Yapay Hoca", "500/1107", "430/1039");
  const talebe = person("yapay-talebe", "Yapay Talebe", "560/1165", "480/1087");
  const sonraki = person("yapay-sonraki", "Yapay Sonraki", "700/1301", "640/1242");
  const tarihsiz = person("yapay-tarihsiz", "Yapay Tarihsiz");
  const all = new Map([hoca, talebe, sonraki, tarihsiz].map((p) => [p.id, p]));
  const get = (id: string) => all.get(id);
  const rel = (type: PersonRelation["type"], from: PersonRecord, to: PersonRecord, extra: Partial<PersonRelation> = {}): PersonRelation => ({ type, from: from.id, to: to.id, sources: [src], certainty: "kuvvetli", ...extra });

  it("kaynaksız ilişki kaydedilemez", () => {
    expect(checkRelation({ ...rel("hoca-talebe", hoca, talebe), sources: [] })).toEqual(["İlişki kaynaksız kaydedilemez."]);
    expect(checkRelation({ ...rel("hoca-talebe", hoca, talebe), sources: [{ ...src, title: "  " }] })).toHaveLength(1);
    expect(checkRelation(rel("eser-okuma", hoca, talebe))).toEqual(["Eser okumada okunan eser belirtilmeli."]);
    expect(checkRelation(rel("hoca-talebe", hoca, talebe))).toEqual([]);
  });

  it("tutarlı, şüpheli ve imkânsız hoca-talebe ilişkileri", () => {
    expect(checkChronology(rel("hoca-talebe", hoca, talebe), get)[0]!.verdict).toBe("tutarli");
    expect(checkChronology(rel("hoca-talebe", hoca, sonraki), get)[0]!.verdict).toBe("imkansiz");
    const cocuk = person("yapay-cocuk", "Yapay Çocuk", "580/1184", "498/1105");
    all.set(cocuk.id, cocuk);
    expect(checkChronology(rel("hoca-talebe", hoca, cocuk), get).map((f) => f.verdict)).toContain("supheli");
  });

  it("ilişki tarihi ömür dışında ise imkânsız; ölmüş birine reddiye yazılabilir", () => {
    expect(checkChronology(rel("karsilasma", hoca, talebe, { date: parseDate("520/1126") }), get).some((f) => f.verdict === "imkansiz")).toBe(true);
    expect(checkChronology(rel("reddiye", sonraki, hoca, { date: parseDate("680/1281") }), get)[0]!.verdict).toBe("tutarli");
    expect(checkChronology(rel("serh-telifi", sonraki, hoca, { date: parseDate("680/1281") }), get)[0]!.verdict).toBe("tutarli");
    expect(checkChronology(rel("reddiye", hoca, sonraki), get).some((f) => f.verdict === "imkansiz")).toBe(true);
  });

  it("aynı dönemde yaşamak görüşme kanıtı sayılmaz", () => {
    const c = contemporaneity(hoca, talebe);
    expect(c.verdict).toBe("tutarli");
    expect(c.message).toMatch(/kanıtı değildir/);
    expect(contemporaneity(hoca, tarihsiz).verdict).toBe("denetlenemedi");
    const yalnizOlum = [person("a-olum", "A", "500/1107"), person("b-olum", "B", "505/1111")] as const;
    expect(contemporaneity(yalnizOlum[0], yalnizOlum[1]).verdict).toBe("denetlenemedi");
  });

  it("görselleştirmede kesinlik payı gizlenmez", () => {
    expect(displayRange(parseDate("505/1111"))).toEqual({ range: { min: 1111, max: 1111 }, approximate: false });
    expect(displayRange(parseDate("y. 505/1111")).approximate).toBe(true);
    expect(displayRange(parseDate("VI./XII. yüzyıl")).approximate).toBe(true);
    expect(displayRange(undefined)).toEqual({ approximate: true });
  });
});

describe("bağlamsal şahıs teşhisi", () => {
  // Aynı kısa adı taşıyan iki yapay şahıs.
  const a = person("yapay-kasani-a", "Yapay Kâsânî", "587/1191", undefined, { disciplines: [{ value: "Fıkıh", sources: [src], certainty: "kesin", origin: "katalog" }], madhhab: [{ value: "Hanefî", sources: [src], certainty: "kesin", origin: "katalog" }] });
  const b = person("yapay-kasani-b", "Yapay Kâsânî", "730/1329", undefined, { disciplines: [{ value: "Tasavvuf", sources: [src], certainty: "kesin", origin: "katalog" }] });
  const cands = [a, b];

  it("adaylar ad anahtarıyla bulunur", () => {
    expect(candidatesFor("Yapay Kâsânî", cands)).toHaveLength(2);
    expect(candidatesFor("yapay kasani", cands)).toHaveLength(2);
  });

  it("bağlam yetersizse karar kullanıcıya bırakılır", () => {
    const r = resolveMention("Yapay Kâsânî", cands, { text: "Yapay Kâsânî bu meseleyi ele almıştır." });
    expect(r.decision).toBe("onay");
    expect(r.ranked).toHaveLength(2);
  });

  it("mezhep/disiplin ipuçları sıralamayı değiştirir ama tek başına otomatik karar verdirmez", () => {
    const r = resolveMention("Yapay Kâsânî", cands, { text: "Hanefî fakih Yapay Kâsânî fıkıh usulünde…" });
    expect(r.ranked[0]!.person.id).toBe(a.id);
    expect(r.decision).toBe("onay");
  });

  it("adayın eseri yakında geçiyorsa ve çelişki yoksa otomatik", () => {
    const r = resolveMention("Yapay Kâsânî", cands, { text: "Yapay Kâsânî, Bedâi'de…", worksNearby: [{ title: "Bedâi‘", authors: [a.id] }] });
    expect(r.decision).toBe("otomatik");
    expect(r.ranked[0]!.person.id).toBe(a.id);
    expect(r.why).toMatch(/eseri geçiyor/);
  });

  it("eser ipucu tarihle çelişirse otomatik karar verilmez", () => {
    const r = resolveMention("Yapay Kâsânî", cands, { text: "…", worksNearby: [{ title: "Bedâi‘", authors: [a.id] }], datesNearby: [parseDate("720/1320").range!] });
    expect(r.decision).toBe("onay");
  });

  it("aynı belgedeki önceki onay ve araştırmacının reddi dikkate alınır", () => {
    const r = resolveMention("Yapay Kâsânî", cands, { text: "…", confirmedInDocument: b.id });
    expect(r.ranked[0]!.person.id).toBe(b.id);
    expect(r.ranked[0]!.score).toBe(WEIGHTS.confirmedInDocument);
    const rej = resolveMention("Yapay Kâsânî", cands, { text: "…", rejected: [a.id] });
    expect(rej.ranked.map((s) => s.person.id)).toEqual([b.id]);
    expect(rej.decision).toBe("otomatik");
  });

  it("tek aday bağlamla çelişiyorsa yine sorulur", () => {
    const r = resolveMention("Yapay Kâsânî", [b], { text: "…", datesNearby: [parseDate("500/1107").range!] });
    expect(r.decision).toBe("onay");
  });

  it("otoritede olmayan ad", () => {
    expect(resolveMention("Bilinmeyen", [], { text: "" }).decision).toBe("yok");
  });
});

it("dipnotta baskı yılını, başka şahsın tarihini ve ihtilaflı nispeti ayırır", () => {
  const c = { person: "A", title: "Yapay eser", certainty: "kesin", sources: ["Kaynak"] };
  const ctx = noteContext("Kemal", "Kemal (ö. 505/1111), Yapay eser, 2025. Ali (ö. 1990)", [
    c, c, { ...c, person: "B", certainty: "ihtilafli" }, { ...c, person: "C", sources: [] },
  ]);
  expect(ctx.datesNearby).toEqual([parseDate("505/1111").range]);
  expect(ctx.worksNearby).toEqual([{ title: c.title, authors: ["A"] }]);
  expect(noteContext("Kemal", "Yapay eserler 2025", [c]).worksNearby).toEqual([]);
});

// Denetim (AUDIT-ADIM-11 B-01): ihtilaflı tarihlerde tek rivayetle "imkânsız" hükmü verilmez.
describe("ihtilaflı tarihlerde kronoloji", () => {
  const second = (p: PersonRecord, death: string) => {
    p.death.push({ value: parseDate(death), sources: [{ ...src, title: "İkinci yapay kaynak" }], certainty: "kuvvetli", origin: "kullanici" });
    return p;
  };
  const rel = (from: string, to: string, type: PersonRelation["type"] = "hoca-talebe"): PersonRelation =>
    ({ from, to, type, certainty: "kuvvetli", sources: [src] });

  it("hocanın bir rivayette talebeden önce, diğerinde sonra ölmesi imkânsızlık sayılmaz", () => {
    const hoca = second(person("ihtilafli-hoca", "İhtilaflı Hoca", "1600"), "1630");
    const talebe = person("ihtilafli-talebe", "İhtilaflı Talebe", "1680", "1610");
    const get = (id: string) => [hoca, talebe].find((p) => p.id === id);
    const findings = checkChronology(rel(hoca.id, talebe.id), get);
    expect(findings.some((f) => f.verdict === "imkansiz")).toBe(false);
    expect(contemporaneity(hoca, talebe).verdict).not.toBe("imkansiz");
  });

  it("bütün rivayetlerde imkânsız olan ilişki yine reddedilir", () => {
    const hoca = second(person("erken-hoca", "Erken Hoca", "1550"), "1560");
    const talebe = person("gec-talebe", "Geç Talebe", "1680", "1610");
    const get = (id: string) => [hoca, talebe].find((p) => p.id === id);
    expect(checkChronology(rel(hoca.id, talebe.id), get).some((f) => f.verdict === "imkansiz")).toBe(true);
  });

  it("reddedilmiş rivayet hesaba katılmaz", () => {
    const hoca = second(person("reddli-hoca", "Reddli Hoca", "1550"), "1630");
    hoca.death[1]!.rejected = true;
    const talebe = person("reddli-talebe", "Reddli Talebe", "1680", "1610");
    const get = (id: string) => [hoca, talebe].find((p) => p.id === id);
    expect(checkChronology(rel(hoca.id, talebe.id), get).some((f) => f.verdict === "imkansiz")).toBe(true);
  });

  it("ilişki tarihi yalnız bir rivayete göre ölümden sonraysa imkânsız denmez", () => {
    const a = second(person("tarih-a", "Tarih A", "1600"), "1630");
    const b = person("tarih-b", "Tarih B", "1660", "1580");
    const get = (id: string) => [a, b].find((p) => p.id === id);
    const r = { ...rel(a.id, b.id, "karsilasma"), date: parseDate("1620") };
    expect(checkChronology(r, get).some((f) => f.verdict === "imkansiz")).toBe(false);
  });
});
