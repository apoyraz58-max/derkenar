import { describe, expect, it } from "vitest";
import { findLibraryWorks, workRefOfItem } from "../../src/core/baskilar.js";
import {
  addAttribution, addWorkRelation, attributionStatus, draftAttribution, draftWorkRelation, otherWork, parseAttributions, parseWorkRelations,
  relationsOfWork, removeByKey, setRejected, viewLabel, workIdOfKey,
} from "../../src/core/otorite/eser-kayit.js";
import { type Item, emptyItem } from "../../src/core/zotero.js";

// Yapay eserler ve kaynaklar: gerçek bir ilişki ya da nispet iddiası değildir.
function book(key: string, title: string, family: string, type = "book"): Item {
  const it = emptyItem(type);
  it.key = key;
  it.fields.title = title;
  it.creators = [{ creatorType: "author", lastName: family, firstName: "Yapay" }];
  return it;
}
const metin = book("M1", "Kitâbü'l-Metin: asıl", "Metinzâde");
const metin2 = book("M2", "Kitabü'l-metin", "Metinzade");
const serh = book("S1", "Şerhu Kitâbi'l-Metin", "Şârihoğlu");
const src = { kind: "diger" as const, title: "Yapay Keşfü'z-zunûn", volume: "II", page: "1450" };

describe("Word'de eser kimliği", () => {
  it("aynı eserin baskıları aynı KE'yi alır; kimlik belirlenimci", () => {
    const a = workRefOfItem(metin)!, b = workRefOfItem(metin2)!;
    expect(a.id).toMatch(/^KE-/);
    expect(a.id).toBe(b.id);
    expect(a.id).toBe(workIdOfKey(a.key));
    expect(a.title).toBe("Kitâbü'l-Metin");
    expect(workRefOfItem(serh)!.id).not.toBe(a.id);
    expect(workRefOfItem(book("X", "Makale", "Yazar", "journalArticle"))).toBeNull();
  });
  it("kütüphaneden karşı eser: bütün sözcükler, baskılar tek satır, açık eser hariç", () => {
    const lib = [metin, metin2, serh];
    expect(findLibraryWorks(lib, "kitabul metin", "").map((w) => w.title)).toEqual(["Kitâbü'l-Metin"]);
    expect(findLibraryWorks(lib, "metin", workRefOfItem(metin)!.id).map((w) => w.title)).toEqual(["Şerhu Kitâbi'l-Metin"]);
    expect(findLibraryWorks(lib, "x", "")).toEqual([]);
  });
});

describe("eser ilişkileri", () => {
  const M = workRefOfItem(metin)!, S = workRefOfItem(serh)!;
  it("yön açık esere göre; iki eserin kartında doğru ad", () => {
    const d = draftWorkRelation({ choice: "serh:from", self: S, other: M, source: src, certainty: "kuvvetli" }, []);
    expect(d.ok).toBe(true);
    if (!d.ok) return;
    expect(d.relation.from.id).toBe(S.id);
    const list = addWorkRelation([], d.relation, "2026-12-19T00:00:00.000Z");
    expect(viewLabel(list[0]!, S.id)).toBe("Şerh ettiği eser");
    expect(viewLabel(list[0]!, M.id)).toBe("Şerhi");
    expect(otherWork(list[0]!, M.id).title).toBe("Şerhu Kitâbi'l-Metin");
    expect(relationsOfWork(list, M.id)).toHaveLength(1);
    // Aynı fiş tekrarlanmaz; ters yön (döngü) reddedilir.
    expect(addWorkRelation(list, d.relation)).toHaveLength(1);
    expect(draftWorkRelation({ choice: "serh:to", self: S, other: M, source: src, certainty: "kuvvetli" }, list)).toMatchObject({ ok: false, reason: expect.stringContaining("Ters yönde") });
    expect(removeByKey(list, list[0]!.key)).toEqual([]);
  });
  it("kaynaksız, kendisiyle ve türsüz ilişki kaydedilmez", () => {
    expect(draftWorkRelation({ choice: "serh:from", self: S, other: M, source: { kind: "diger", title: "  " }, certainty: "kuvvetli" }, [])).toMatchObject({ ok: false, reason: expect.stringContaining("kaynaksız") });
    expect(draftWorkRelation({ choice: "hasiye:from", self: M, other: workRefOfItem(metin2)!, source: src, certainty: "kuvvetli" }, [])).toMatchObject({ ok: false, reason: expect.stringContaining("kendisiyle") });
    expect(draftWorkRelation({ choice: "yok:from", self: S, other: M, source: src, certainty: "kuvvetli" }, []).ok).toBe(false);
  });
  it("depodan okuma bozuk ve kaynaksız fişleri düşürür", () => {
    const d = draftWorkRelation({ choice: "tercume:to", self: M, other: S, source: src, certainty: "muhtemel" }, []);
    if (!d.ok) throw new Error(d.reason);
    const good = addWorkRelation([], d.relation)[0]!;
    expect(parseWorkRelations([good, { ...good, sources: [] }, { ...good, to: good.from }, null])).toEqual([good]);
    expect(parseWorkRelations("x")).toEqual([]);
  });
});

describe("nispet rivayetleri", () => {
  const M = workRefOfItem(metin)!;
  it("birden çok şahsa giden geçerli nispet ihtilaflıdır; reddetmek silmez, geri alınır", () => {
    const a1 = draftAttribution({ work: M, person: "Yapay Birinci", source: src, certainty: "kuvvetli" });
    const a2 = draftAttribution({ work: M, person: "Yapay İkinci", source: { ...src, title: "Yapay Hediyye" }, certainty: "zayif" });
    const a3 = draftAttribution({ work: M, person: "yapay birinci", source: { ...src, page: "9" }, certainty: "muhtemel" });
    if (!a1.ok || !a2.ok || !a3.ok) throw new Error("draft");
    let list = addAttribution(addAttribution(addAttribution([], a1.attribution, "t1"), a2.attribution, "t2"), a3.attribution, "t3");
    let st = attributionStatus(list, M.id);
    expect(st.claims).toHaveLength(3);
    expect(st.persons).toEqual(["Yapay Birinci", "Yapay İkinci"]);
    expect(st.disputed).toBe(true);
    const second = list.find((a) => a.person === "Yapay İkinci")!;
    list = setRejected(list, second.key, true);
    st = attributionStatus(list, M.id);
    expect(st.disputed).toBe(false);
    expect(st.claims).toHaveLength(3);
    list = setRejected(list, second.key, false);
    expect(list.find((a) => a.key === second.key)!.rejected).toBeUndefined();
    expect(attributionStatus(list, M.id).disputed).toBe(true);
    expect(parseAttributions(JSON.parse(JSON.stringify(list)))).toEqual(list);
  });
  it("adsız ve kaynaksız nispet kaydedilmez", () => {
    expect(draftAttribution({ work: M, person: " ", source: src, certainty: "kuvvetli" }).ok).toBe(false);
    expect(draftAttribution({ work: M, person: "Yapay", source: { kind: "diger", title: "" }, certainty: "kuvvetli" })).toMatchObject({ ok: false, reason: expect.stringContaining("kaynaksız") });
  });
});
