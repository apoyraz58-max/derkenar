import { describe, expect, it } from "vitest";
import { aliasOf, emptyHafiza, frequentWorks, lastPlace, readHafiza, recentWorks, remember, removeAlias, setAlias, validAlias, workOfAlias } from "../src/core/hafiza.js";
import { suggestWorks } from "../src/core/citation-suggestions.js";
import { emptyItem, type Item } from "../src/core/zotero.js";

describe("dipnot hafızası", () => {
  it("son yeri yalnız sade sayfa/varak için saklar", () => {
    let h = remember(emptyHafiza(), [{ id: "a", volume: "1", locator: "45" }], 10);
    expect(lastPlace(h, "a")).toBe("1/45");
    h = remember(h, [{ id: "a", locator: "12b", label: "folio" }], 20);
    expect(lastPlace(h, "a")).toBe("12b");
    expect(h.works.a!.label).toBe("folio");
    h = remember(h, [{ id: "a", madde: "ilim", volume: "3", locator: "7" }], 30);
    expect(lastPlace(h, "a")).toBeNull();
    expect(h.works.a!.n).toBe(3);
  });

  it("aynı atıftaki eseri bir kez sayar; en yeni ve en sık listeler", () => {
    let h = remember(emptyHafiza(), [{ id: "a", locator: "1" }, { id: "a", locator: "2" }, { id: "b" }], 1);
    expect(h.works.a!.n).toBe(1);
    h = remember(h, [{ id: "b" }], 2);
    h = remember(h, [{ id: "b" }], 3);
    expect(recentWorks(h)).toEqual(["b", "a"]);
    expect(frequentWorks(h)).toEqual(["b"]);
    expect(frequentWorks(h, 8, 1)).toEqual(["b", "a"]);
  });

  it("en çok 500 eser tutar, en eskisini atar", () => {
    let h = emptyHafiza();
    for (let i = 0; i < 505; i++) h = remember(h, [{ id: `w${i}` }], i);
    expect(Object.keys(h.works)).toHaveLength(500);
    expect(h.works.w0).toBeUndefined();
    expect(h.works.w504).toBeDefined();
  });

  it("bozuk kaydı boş hafıza olarak okur", () => {
    expect(readHafiza(null)).toEqual(emptyHafiza());
    expect(readHafiza({ v: 2 })).toEqual(emptyHafiza());
    expect(readHafiza({ v: 1, works: { a: { n: "x" }, b: { n: 1, last: 2, locator: 5 } }, aliases: { "Ç C": "a", th: "b" } })).toEqual({ v: 1, works: { b: { n: 1, last: 2 } }, aliases: { th: "b" } });
  });

  it("eser kısayolu: katlanır, eser başına bir tane, geçersizi reddeder", () => {
    let h = setAlias(emptyHafiza(), "TH", "tahrir");
    expect(workOfAlias(h, "th")).toBe("tahrir");
    h = setAlias(h, "tah", "tahrir");
    expect(workOfAlias(h, "th")).toBeNull();
    expect(aliasOf(h, "tahrir")).toBe("tah");
    expect(validAlias("")).toBeTruthy();
    expect(validAlias("1abc")).toBeTruthy();
    expect(validAlias("çok uzun")).toBeTruthy();
    expect(validAlias("abcdefghijklm")).toBeTruthy();
    expect(validAlias("Şrh2")).toBeNull();
    expect(() => setAlias(h, "a b", "x")).toThrow();
    expect(aliasOf(removeAlias(h, "tahrir"), "tahrir")).toBeNull();
  });
});

describe("öneri grupları", () => {
  const items = new Map<string, Item>(["f", "r", "m", "n"].map((k) => [k, { ...emptyItem(), key: k, fields: { title: k } }]));
  it("belgenin favorileri en başta, önceki çalışmalar yeni eklenenlerden önce", () => {
    const rows = suggestWorks(new Map([["r", 1]]), ["r"], (k) => items.get(k), [items.get("n")!], { favorites: ["f"], memory: ["m", "r"] });
    expect(rows.map((r) => [r.item.key, r.group])).toEqual([
      ["f", "Belgenin favorileri"],
      ["r", "Son kullanılanlar"],
      ["m", "Önceki çalışmalarda sık kullanılanlar"],
      ["n", "Yeni eklenenler"],
    ]);
  });
});
