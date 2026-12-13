import { expect, it } from "vitest";
import { citationUsage, newestWorks, rememberWorks, suggestWorks } from "../src/core/citation-suggestions.js";
import { emptyState } from "../src/core/docstate.js";
import { emptyItem } from "../src/core/zotero.js";

const book = (key: string) => ({ ...emptyItem(), key, dateAdded: "2026-01-01" });

it("bir alanda farklı sayfa ve maddeleri aynı eser için bir kez sayar", () => {
  const d = emptyState();
  d.citations.a = { items: [{ id: "x", madde: "ilim" }, { id: "x", madde: "amel" }, { id: "y" }] };
  d.citations.b = { items: [{ id: "x", locator: "17" }] };
  const order = [{ id: "a" }, { id: "b" }, { id: "missing" }];
  expect([...citationUsage(order, d)]).toEqual([["x", 2], ["y", 1]]);
  expect([...citationUsage(order.slice(1), d)]).toEqual([["x", 1]]);
  expect(citationUsage([], d).size).toBe(0);
});

it("hızlı yazımda aynı alan hem sırada hem beklemede olsa da çift saymaz", () => {
  const d = emptyState();
  d.citations.a = d.citations.b = { items: [{ id: "x" }] };
  d.pending = ["a", "b"];
  expect(citationUsage([{ id: "a" }], d).get("x")).toBe(2);
  expect(d.pending).toEqual(["a", "b"]);
});

it("son iki eser, sıklık ve eşitlikte belge sırası korunur, öneriler yinelenmez", () => {
  const keys = rememberWorks(["b", "a"], [{ id: "b" }, { id: "f" }]);
  expect(keys).toEqual(["f", "b"]);
  const usage = new Map([["a", 2], ["b", 5], ["c", 2], ["d", 3], ["e", 1], ["f", 1]]);
  const list = suggestWorks(usage, keys, book, [book("b"), book("g")]);
  expect(list.map(x => x.item.key)).toEqual(["f", "b", "d", "a", "c", "e", "g"]);
  expect(list.map(x => x.count)).toEqual([1, 5, 3, 2, 2, 1, 0]);
  expect(list[2]?.group).toContain("sık");
});

it("silinen, bulunamayan ve not türündeki kayıtları dışlar", () => {
  const items = [{ ...book("a"), deleted: true }, { ...book("b"), itemType: "note" }, book("c")];
  const usage = new Map([["a", 5], ["b", 4], ["missing", 3]]);
  const list = suggestWorks(usage, ["a", "missing"], k => items.find(i => i.key === k), newestWorks(items));
  expect(list.map(x => x.item.key)).toEqual(["c"]);
});

it("büyük kütüphanede en yeni kayıtları sıralar ve listeyi 40 ile sınırlar", () => {
  const items = Array.from({ length: 100 }, (_, i) => ({ ...book(String(i)), dateAdded: String(2000 + i) }));
  const newest = newestWorks(items);
  expect(newest.map(i => i.key)).toEqual(items.slice(-40).reverse().map(i => i.key));
  const usage = new Map(items.slice(0, 60).map(it => [it.key, 2]));
  const list = suggestWorks(usage, [], book, newest);
  expect(list).toHaveLength(40);
  expect(list.slice(-5).map(x => x.item.key)).toEqual(["99", "98", "97", "96", "95"]);
  expect(items[0]?.key).toBe("0");
});
