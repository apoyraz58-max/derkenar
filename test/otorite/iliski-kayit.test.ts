import { describe, expect, it } from "vitest";
import { RELATION_CHOICES, addRelation, draftRelation, otherLabel, otherParty, parseChoice, parseRelations, relationFindings, relationsOf, removeRelation } from "../../src/core/otorite/iliski-kayit.js";
import { deriveId } from "../../src/core/otorite/kimlik.js";
import { type PersonRecord, emptyPerson } from "../../src/core/otorite/sahis.js";
import { parseDate } from "../../src/core/otorite/tarih.js";

const src = { kind: "kitap" as const, title: "Yapay Tabakat", volume: "II", page: "45" };

/** Yapay şahıslar: tarihleri testte verilir, gerçek biyografi iddiası değildir. */
function person(slug: string, name: string, death?: string[], birth?: string): PersonRecord {
  const p = emptyPerson(deriveId("sahis", "dia", slug), "dia", name);
  for (const d of death ?? []) p.death.push({ value: parseDate(d), sources: [src], certainty: death!.length > 1 ? "ihtilafli" : "kuvvetli", origin: "katalog" });
  if (birth) p.birth.push({ value: parseDate(birth), sources: [src], certainty: "kuvvetli", origin: "katalog" });
  return p;
}

const hoca = person("yapay-hoca", "Yapay Hoca", ["478/1085"], "419/1028");
const talebe = person("yapay-talebe", "Yapay Talebe", ["505/1111"], "450/1058");
const sonraki = person("yapay-sonraki", "Yapay Sonraki", ["606/1210"], "544/1149");

describe("Word'de ilmî ilişki fişleri (W3.03)", () => {
  it("seçenekler yönlüdür; karşı tarafın adı karta göre çevrilir", () => {
    expect(RELATION_CHOICES.map((c) => c.label)).toEqual(expect.arrayContaining(["Hocası", "Talebesi", "Münazara ettiği"]));
    expect(parseChoice("hoca-talebe:to")).toEqual({ type: "hoca-talebe", side: "to" });
    expect(parseChoice("yok:from")).toBeNull();
    // Talebenin kartında hocası seçildi: hoca "from".
    const d = draftRelation({ choice: "hoca-talebe:from", self: talebe, other: hoca, source: src, certainty: "kuvvetli" });
    expect(d.ok).toBe(true);
    if (!d.ok) return;
    expect(d.stored.relation.from).toBe(hoca.id);
    expect(d.stored.relation.to).toBe(talebe.id);
    expect(otherLabel(d.stored.relation, new Set([talebe.id]))).toBe("Hocası");
    expect(otherLabel(d.stored.relation, new Set([hoca.id]))).toBe("Talebesi");
    expect(otherParty(d.stored, new Set([hoca.id]))?.name).toBe("Yapay Talebe");
    expect(d.findings.map((f) => f.verdict)).toEqual(["tutarli"]);
  });

  it("kaynaksız, kendisiyle ve okunan esersiz eser okuma kaydedilmez", () => {
    expect(draftRelation({ choice: "hoca-talebe:from", self: talebe, other: hoca, source: { kind: "diger", title: " " }, certainty: "kuvvetli" })).toMatchObject({ ok: false, reason: expect.stringContaining("kaynaksız") });
    expect(draftRelation({ choice: "munazara:from", self: hoca, other: hoca, source: src, certainty: "kuvvetli" })).toMatchObject({ ok: false, reason: expect.stringContaining("kendisiyle") });
    expect(draftRelation({ choice: "eser-okuma:from", self: talebe, other: hoca, source: src, certainty: "kuvvetli" })).toMatchObject({ ok: false, reason: expect.stringContaining("okunan eser") });
    expect(draftRelation({ choice: "eser-okuma:from", self: talebe, other: hoca, source: src, certainty: "kuvvetli", work: "Yapay Metin" }).ok).toBe(true);
    expect(draftRelation({ choice: "hoca-talebe:from", self: talebe, other: hoca, source: src, certainty: "kuvvetli", date: "bir gün" })).toMatchObject({ ok: false, reason: expect.stringContaining("Tarih anlaşılamadı") });
  });

  it("kronolojik olarak imkânsız ilişki sebebiyle reddedilir; şüpheli olan kaydedilir", () => {
    const bad = draftRelation({ choice: "hoca-talebe:to", self: hoca, other: sonraki, source: src, certainty: "kuvvetli" });
    expect(bad).toMatchObject({ ok: false, reason: expect.stringMatching(/imkânsız.*henüz doğmamıştı/) });
    const cocuk = person("yapay-cocuk", "Yapay Çocuk", ["540/1145"], "475/1082");
    const odd = draftRelation({ choice: "hoca-talebe:to", self: hoca, other: cocuk, source: src, certainty: "zayif" });
    expect(odd.ok && odd.findings.some((f) => f.verdict === "supheli")).toBe(true);
    // Tarihi ölümden sonra olan karşılaşma.
    expect(draftRelation({ choice: "karsilasma:from", self: hoca, other: talebe, source: src, certainty: "kuvvetli", date: "520/1126" })).toMatchObject({ ok: false });
    // Şerhte metnin müellifi ölmüş olabilir: tarih yalnız yazana göre denetlenir.
    expect(draftRelation({ choice: "serh-telifi:from", self: hoca, other: sonraki, source: src, certainty: "kuvvetli", date: "580/1184" }).ok).toBe(true);
  });

  it("ihtilaflı ölüm tarihi tek rivayete dayanarak imkânsız denmez; rivayet reddedilince hüküm değişir", () => {
    const ihtilafli = person("yapay-ihtilafli", "Yapay İhtilaflı", ["440/1048", "470/1077"], "400/1009");
    const genc = person("yapay-genc", "Yapay Genç", ["520/1126"], "445/1053");
    const d = draftRelation({ choice: "hoca-talebe:to", self: ihtilafli, other: genc, source: src, certainty: "muhtemel" });
    expect(d.ok).toBe(true);
    if (!d.ok) return;
    expect(d.findings.some((f) => f.verdict === "supheli")).toBe(true);
    const list = addRelation([], d.stored, "2026-12-19T00:00:00.000Z");
    const rejected = structuredClone(ihtilafli);
    rejected.death[1]!.rejected = true;
    expect(relationFindings(list[0]!, rejected, new Set([ihtilafli.id])).some((f) => f.verdict === "imkansiz")).toBe(true);
    expect(relationFindings(list[0]!, ihtilafli, new Set([ihtilafli.id])).some((f) => f.verdict === "imkansiz")).toBe(false);
  });

  it("birleştirilmiş kimlikler, eklenen ve kaldırılan fişler; aynı kaynaklı fiş tekrarlanmaz", () => {
    const d = draftRelation({ choice: "hoca-talebe:from", self: talebe, other: hoca, source: src, certainty: "kuvvetli" });
    if (!d.ok) throw new Error(d.reason);
    let list = addRelation([], d.stored, "2026-12-19T00:00:00.000Z");
    list = addRelation(list, { ...d.stored, relation: { ...d.stored.relation, certainty: "kesin" } }, "2026-12-19T00:00:01.000Z");
    expect(list).toHaveLength(1);
    expect(list[0]!.relation.certainty).toBe("kesin");
    const other = draftRelation({ choice: "hoca-talebe:from", self: talebe, other: hoca, source: { ...src, page: "46" }, certainty: "kuvvetli" });
    if (!other.ok) throw new Error(other.reason);
    list = addRelation(list, other.stored);
    expect(list).toHaveLength(2);
    expect(relationsOf(list, new Set(["KP-başka", hoca.id]))).toHaveLength(2);
    expect(relationsOf(list, new Set([sonraki.id]))).toHaveLength(0);
    // Kartın şahsı birleştirilmiş eski kimlikle kayıtlıysa yeni kimlikle denetlenir.
    const moved = { ...talebe, id: "KP-YENIKIMLIK00" };
    expect(relationFindings(list[0]!, moved, new Set([moved.id, talebe.id])).map((f) => f.verdict)).toEqual(["tutarli"]);
    expect(removeRelation(list, list[0]!.key)).toHaveLength(1);
  });

  it("depodan okuma bozuk ve kaynaksız fişleri düşürür", () => {
    const d = draftRelation({ choice: "munazara:from", self: hoca, other: talebe, source: src, certainty: "kuvvetli" });
    if (!d.ok) throw new Error(d.reason);
    const good = addRelation([], d.stored)[0]!;
    const unsourced = { ...good, key: "x", relation: { ...good.relation, sources: [] } };
    const noParty = { ...good, key: "y", parties: {} };
    expect(parseRelations([good, unsourced, noParty, null, "x", { key: 1 }])).toEqual([good]);
    expect(parseRelations({})).toEqual([]);
    expect(parseRelations(JSON.parse(JSON.stringify([good])))).toEqual([good]);
  });
});

describe("tarih yazımı", () => {
  it("kaynakta önek varsa tekrarlanmaz", async () => {
    const { datedText } = await import("../../src/core/otorite/iliski-kayit.js");
    expect(datedText("ö. 482/1089", "ö.")).toBe("ö. 482/1089");
    expect(datedText("482/1089", "ö.")).toBe("ö. 482/1089");
    expect(datedText("1858-1917", "ö.")).toBe("1858-1917");
    expect(datedText("544/1149", "d.")).toBe("d. 544/1149");
  });
});

describe("karşı tarafı katalogdan seçme", () => {
  const row = (shortName: string, deathDate: string, source: string) => ({ shortName, fullName: "", originalName: "", deathDate, description: "", source });
  const catalog = [
    row("Yapay Âlim", "(ö. 505/1111)", "https://islamansiklopedisi.org.tr/yapay-alim"),
    row("Yapay Âlim", "(ö. 505/1111)", "https://www.wikidata.org/wiki/Q900001"),
    row("Yapay Âlim, Küçük", "(ö. 540/1145)", "https://islamansiklopedisi.org.tr/yapay-alim-kucuk"),
    row("Başka Biri", "(1858-1917)", "https://www.wikidata.org/wiki/Q900002"),
  ];
  it("bütün sözcükler aranır, harf işaretleri gözetilmez", async () => {
    const { findPersons } = await import("../../src/core/otorite/iliski-kayit.js");
    expect(findPersons(catalog, "yapay alim").map((p) => p.source)).toHaveLength(3);
    expect(findPersons(catalog, "küçük âlim")).toHaveLength(1);
    expect(findPersons(catalog, "a")).toEqual([]);
  });
  it("aynı ad ve tarihli kayıtlar kaynaklarıyla ayrılır, birleştirilmez", async () => {
    const { findPersons, offeredLabels } = await import("../../src/core/otorite/iliski-kayit.js");
    const labels = offeredLabels(findPersons(catalog, "yapay"));
    expect([...labels.keys()]).toEqual(["Yapay Âlim (ö. 505/1111) · DİA", "Yapay Âlim (ö. 505/1111) · Wikidata Q900001", "Yapay Âlim, Küçük (ö. 540/1145)"]);
    expect([...labels.values()].every((rows) => rows.length === 1)).toBe(true);
  });
});

describe("harf-i tarif bitişik yazılınca", () => {
  it("\"ebul usr\" Ebü’l-Usr'u bulur", async () => {
    const { findPersons } = await import("../../src/core/otorite/iliski-kayit.js");
    const row = { shortName: "Yapay, Ebü’l-Usr", fullName: "", originalName: "", deathDate: "", description: "", source: "x" };
    expect(findPersons([row], "ebul usr")).toHaveLength(1);
  });
});
