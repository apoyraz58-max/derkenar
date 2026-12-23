import { describe, expect, it } from "vitest";
import {
  addManuscript, addPassage, draftManuscript, draftPassage, languageCode, manuscriptIdOf, manuscriptLabel, manuscriptsOfWork, parseManuscripts,
  parsePassages, passageLocation, passagesOfWork, sameVolume, versionOf,
} from "../../src/core/otorite/nusha-pasaj.js";
import { workIdOfKey } from "../../src/core/otorite/eser-kayit.js";

// Yapay eserler, kütüphaneler ve demirbaşlar: gerçek nüsha iddiası değildir.
const work = (key: string, title: string) => ({ id: workIdOfKey(key), key, title, author: "Yapayzâde" });
const W = work("kitabu l metin|ypyzd", "Kitâbü'l-Metin");
const W2 = work("risale|ypyzd", "Yapay Risâle");
const src = { kind: "diger" as const, title: "Yapay Kütüphane Kataloğu", volume: "I", page: "12" };

describe("versiyon (KV)", () => {
  it("dil tanınır, tanınmazsa tahmin edilmez", () => {
    expect(languageCode("Türkçe")).toBe("tr");
    expect(languageCode("ara")).toBe("ar");
    expect(languageCode("en-US")).toBe("en");
    expect(languageCode("Klingonca")).toBe("");
    expect(languageCode(undefined)).toBe("");
  });
  it("asıl ve tercüme ayrı; aynı dil ve tür aynı KV", () => {
    const a = versionOf(W, false, "ar"), b = versionOf(W, false, "Arapça"), t = versionOf(W, true, "tr"), u = versionOf(W, false, "");
    expect(a.id).toMatch(/^KV-/);
    expect(a.id).toBe(b.id);
    expect(a.label).toBe("Arapça asıl");
    expect(t.label).toBe("Türkçe tercüme");
    expect(t.id).not.toBe(a.id);
    expect(u.label).toBe("asıl (dil bilinmiyor)");
    expect(versionOf(W2, false, "ar").id).not.toBe(a.id);
  });
});

describe("nüsha (KN)", () => {
  it("kütüphane, demirbaş ve dayanak zorunlu; katalog bilgisi ile inceleme ayrı", () => {
    expect(draftManuscript({ work: W, library: "", shelfmark: "1", inspected: true })).toMatchObject({ ok: false, reason: expect.stringContaining("kütüphane") });
    expect(draftManuscript({ work: W, library: "Yapay", shelfmark: " ", inspected: true })).toMatchObject({ ok: false, reason: expect.stringContaining("demirbaş") });
    expect(draftManuscript({ work: W, library: "Yapay", shelfmark: "1", inspected: false })).toMatchObject({ ok: false, reason: expect.stringContaining("dayanmalı") });
    expect(draftManuscript({ work: W, library: "Yapay", shelfmark: "1", inspected: false, folios: "bir-iki", source: src })).toMatchObject({ ok: false, reason: expect.stringContaining("Varak") });
    expect(draftManuscript({ work: W, library: "Yapay", shelfmark: "1", inspected: false, copied: "eski", source: src })).toMatchObject({ ok: false, reason: expect.stringContaining("İstinsah") });
    const d = draftManuscript({ work: W, library: "Yapay Kütüphane", collection: "Yapay Koleksiyon", shelfmark: "1234", folios: "1b - 85a", copyist: "Yapay Müstensih", copied: "890/1485", source: src, inspected: false });
    expect(d.ok).toBe(true);
    if (!d.ok) return;
    expect(d.manuscript.id).toBe(manuscriptIdOf("yapay kütüphane", "Yapay Koleksiyon", "1234"));
    expect(d.manuscript.folios).toBe("1b-85a");
    expect(d.manuscript.inspected).toBe(false);
    expect(manuscriptLabel(d.manuscript)).toBe("Yapay Kütüphane, Yapay Koleksiyon, 1234");
  });
  it("aynı nüsha aynı eserde güncellenir; mecmuadaki başka eser aynı KN'yi paylaşır", () => {
    const a = draftManuscript({ work: W, library: "Yapay", shelfmark: "7", inspected: true });
    const b = draftManuscript({ work: W, library: "Yapay", shelfmark: "7", inspected: true, folios: "1b-20a" });
    const c = draftManuscript({ work: W2, library: "yapay", shelfmark: "7", inspected: false, source: src, folios: "21b-30a" });
    if (!a.ok || !b.ok || !c.ok) throw new Error("draft");
    let list = addManuscript([], a.manuscript, "t1");
    list = addManuscript(list, b.manuscript, "t2");
    expect(manuscriptsOfWork(list, W.id)).toHaveLength(1);
    expect(list[0]!.folios).toBe("1b-20a");
    list = addManuscript(list, c.manuscript, "t3");
    expect(sameVolume(list, list[0]!).map((m) => m.work.title)).toEqual(["Yapay Risâle"]);
    expect(parseManuscripts(JSON.parse(JSON.stringify(list)))).toEqual(list);
    expect(parseManuscripts([{ ...list[0], inspected: false, source: undefined }, { ...list[0], id: "x" }, null])).toEqual([]);
  });
});

describe("pasaj (KS)", () => {
  const edition = { edition: "ITEM1", label: "Yapay Yayınları 1993" };
  it("baskıda cilt/sayfa, nüshada yüzlü varak", () => {
    const p = draftPassage({ work: W, place: edition, volume: "2", start: "45", end: "47", quote: "Yapay alıntı." });
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.passage.id).toMatch(/^KS-/);
    expect(passageLocation(p.passage.at)).toBe("Yapay Yayınları 1993, 2/45-47");
    const n = draftPassage({ work: W, place: { manuscript: manuscriptIdOf("Yapay", "", "7"), label: "Yapay, 7" }, start: "12A", end: "13b" });
    expect(n.ok && passageLocation(n.passage.at)).toBe("Yapay, 7, vr. 12a-13b");
    expect(draftPassage({ work: W, place: edition, start: "" })).toMatchObject({ ok: false, reason: expect.stringContaining("sayfasını") });
    expect(draftPassage({ work: W, place: { manuscript: "KN-X", label: "x" }, start: "12" })).toMatchObject({ ok: false, reason: expect.stringContaining("yüzüyle") });
    expect(draftPassage({ work: W, place: edition, start: "1", quote: "x".repeat(1001) }).ok).toBe(false);
  });
  it("aynı yer tek fiş; eserlere göre süzülür; depodan okunur", () => {
    const p1 = draftPassage({ work: W, place: edition, start: "45", note: "ilk" });
    const p2 = draftPassage({ work: W, place: edition, start: "45", note: "düzeltilmiş" });
    const p3 = draftPassage({ work: W2, place: edition, start: "45" });
    if (!p1.ok || !p2.ok || !p3.ok) throw new Error("draft");
    let list = addPassage(addPassage([], p1.passage, "t1"), p2.passage, "t2");
    expect(list).toHaveLength(1);
    expect(list[0]!.note).toBe("düzeltilmiş");
    list = addPassage(list, p3.passage, "t3");
    expect(passagesOfWork(list, W.id)).toHaveLength(1);
    expect(parsePassages(JSON.parse(JSON.stringify(list)))).toEqual(list);
    expect(parsePassages([{ ...list[0], at: { manuscript: "KN-1", label: "x", folio: "12" } }, "x"])).toEqual([]);
  });
});
