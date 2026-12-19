import { describe, expect, it } from "vitest";
import { clearPreferred, editionQuery, editionsFor, mixedEditions, preferredOther, setPreferred, workKeyOfItem, workKeyOfRec } from "../src/core/baskilar.js";
import { type BookRec, bookItem } from "../src/core/builtin.js";
import { manifestationIdOf } from "../src/core/otorite/katalog.js";
import type { CiteRef } from "../src/core/types.js";
import { type Item, emptyItem } from "../src/core/zotero.js";

// Yapay kayıtlar: gerçek baskılara ait değildir.
const rec = (id: string, creators: string, title: string, publisher: string, place: string, year: string, how: string, edition = ""): BookRec =>
  [id, creators, title, publisher, place, year, edition, "", "", "", "", "tr", how, "k10plus"];

const R1 = rec("KTP0000000001", "Örnekzâde|Ahmed|a", "Kitâbü'l-Deneme", "Birinci Yayınları", "İstanbul", "1990", "iki");
const R2 = rec("KTP0000000002", "Örnekzâde|Ahmed|a;Muhakkikoğlu|Ali|e", "Kitâbü'l-Deneme: tahkikli neşir", "İkinci Yayınları", "Beyrut", "2005", "kutuphane", "2");
const R3 = rec("KTP0000000003", "Örnekzade|Ahmed|a;Mütercimoğlu|Ayşe|t", "Kitabü'l-deneme", "Üçüncü Yayınları", "Ankara", "2015", "tek");
// Aynı başlık, başka müellif: ayrı eser.
const R4 = rec("KTP0000000004", "Başkası|Mehmed|a", "Kitâbü'l-Deneme", "Dördüncü Yayınları", "Kahire", "1950", "iki");

function book(key: string, title: string, author: string, extra = ""): Item {
  const it = emptyItem("book");
  it.key = key;
  it.fields.title = title;
  if (extra) it.fields.extra = extra;
  const [last, first] = author.split(",");
  it.creators = [{ creatorType: "author", lastName: last!.trim(), firstName: first?.trim() }];
  return it;
}

describe("Künye ID baskılar (W3.04)", () => {
  it("eser anahtarı yazım farkını tolere eder, müellif farkını ayırır", () => {
    expect(workKeyOfRec(R1)).toBe(workKeyOfRec(R2));
    expect(workKeyOfRec(R1)).toBe(workKeyOfRec(R3));
    expect(workKeyOfRec(R1)).not.toBe(workKeyOfRec(R4));
    expect(workKeyOfItem(book("A", "Kitâbü'l-Deneme", "Örnekzâde, Ahmed"))).toBe(workKeyOfRec(R1));
    const noAuthor = emptyItem("book");
    noAuthor.fields.title = "Kitâbü'l-Deneme";
    expect(workKeyOfItem(noAuthor)).toBeNull();
    const article = book("B", "Kitâbü'l-Deneme", "Örnekzâde, Ahmed");
    article.itemType = "journalArticle";
    expect(workKeyOfItem(article)).toBeNull();
  });

  it("müellif soyadı iskeletiyle: harf-i tarif ve uzun ünlü farkı tolere edilir", () => {
    const g1 = book("G1", "el-Müstasfâ", "Gazzâlî, Ebû Hâmid");
    const g2 = book("G2", "el-Müstasfa: İslam Hukukunda Deliller", "el-Gazzali, Hüccetü'l-İslâm Ebû Hâmid Muhammed");
    expect(workKeyOfItem(g1)).toBe(workKeyOfItem(g2));
    expect(workKeyOfItem(book("H", "el-Müstasfâ", "Hamîdî, Ali"))).not.toBe(workKeyOfItem(g1));
  });

  it("baskılar: kütüphanedekiler önce, katalogdakiler doğrulanmışlık ve yıla göre; tür ve kimlik", () => {
    const own = { ...bookItem(R2), key: "LIB2" };
    const lib = [own, book("X", "Başka Kitap", "Örnekzâde, Ahmed")];
    const key = workKeyOfRec(R1)!;
    const list = editionsFor(key, lib, [R3, R1, R2, R4, R1]);
    expect(list.map((e) => e.id)).toEqual(["LIB2", "KTP0000000001", "KTP0000000003"]);
    expect(list[0]).toMatchObject({ catalogId: "KTP0000000002", editionId: manifestationIdOf("KTP0000000002"), how: "kutuphane", verified: true, kind: "tahkik" });
    expect(list[0]!.imprint).toBe("Beyrut: İkinci Yayınları, 2005, 2. bs.");
    expect(list[0]!.contributors).toBe("ed. Ali Muhakkikoğlu");
    expect(list[1]).toMatchObject({ verified: true, kind: "baski", imprint: "İstanbul: Birinci Yayınları, 1990" });
    expect(list[2]).toMatchObject({ verified: false, kind: "tercume", contributors: "trc. Ayşe Mütercimoğlu" });
  });

  it("katalog sorgusu başlığın alt başlıksız sözcükleri", () => {
    expect(editionQuery(book("A", "Kitâbü'l-Deneme: tahkikli neşir", "Örnekzâde, Ahmed"))).toBe("Kitâbü Deneme");
  });

  it("belgeye özgü tercih: yalnız aynı eserin başka baskısı için öneri; kaldırılabilir", () => {
    const a = { ...bookItem(R1), key: "LIB1" };
    const b = { ...bookItem(R2), key: "LIB2" };
    const other = book("LIB9", "Başka Kitap", "Örnekzâde, Ahmed");
    const ed = setPreferred(undefined, b, "2026-12-19T00:00:00Z");
    expect(Object.values(ed)[0]).toMatchObject({ item: "LIB2", at: "2026-12-19T00:00:00Z" });
    expect(Object.values(ed)[0]!.label).toContain("Beyrut: İkinci Yayınları, 2005");
    expect(preferredOther(ed, a)).toMatchObject({ item: "LIB2" });
    expect(preferredOther(ed, b)).toBeNull();
    expect(preferredOther(ed, other)).toBeNull();
    expect(clearPreferred(ed, workKeyOfItem(a)!)).toEqual({});
  });

  it("karışık baskı denetimi atıfları değiştirmez; tercih dışı tek baskıyı da bildirir", () => {
    const a = { ...bookItem(R1), key: "LIB1" };
    const b = { ...bookItem(R2), key: "LIB2" };
    const lib = new Map([a, b].map((i) => [i.key, i]));
    const refs: CiteRef[] = [{ id: "LIB1", locator: "12" }, { id: "LIB2", locator: "40" }, { id: "LIB1", volume: "2", locator: "7" }];
    const before = JSON.stringify(refs);
    const m = mixedEditions(refs, (k) => lib.get(k));
    expect(m).toHaveLength(1);
    expect(m[0]!.uses.map((u) => [u.item.key, u.count])).toEqual([["LIB1", 2], ["LIB2", 1]]);
    expect(JSON.stringify(refs)).toBe(before);
    expect(mixedEditions([{ id: "LIB1" }], (k) => lib.get(k))).toEqual([]);
    const pref = setPreferred(undefined, b);
    expect(mixedEditions([{ id: "LIB1" }], (k) => lib.get(k), pref)[0]!.uses).toEqual([{ item: a, count: 1, preferred: false }]);
    expect(mixedEditions([{ id: "LIB2" }], (k) => lib.get(k), pref)).toEqual([]);
  });
});
