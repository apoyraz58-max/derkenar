import { expect, it, vi } from "vitest";
import { emptyState } from "../src/core/docstate.js";
import { emptyItem } from "../src/core/zotero.js";
import { buildWorkMap, filterWorks, referencePlace, usageLine } from "../src/core/work-map.js";
import { readOrder, selectCitation } from "../src/addin/word.js";

const note = (id: string, noteIndex: number) => ({ id, noteIndex, text: "" });

function fixture() {
  const state = emptyState();
  for (const key of ["x", "y"]) {
    state.items[key] = { ...emptyItem(), key, fields: { title: "Örnek Sözlük" }, creators: [{ creatorType: "author", lastName: "Yılmaz" }] };
  }
  state.citations.a = { items: [
    { id: "x", volume: "1", locator: "45", madde: "ilim" },
    { id: "x", volume: "1", locator: "45", madde: "amel" },
    { id: "y", label: "folio", locator: "12b" },
  ] };
  state.citations.b = { items: [{ id: "x", volume: "2", locator: "10" }] };
  state.citations.old = { items: [{ id: "y", locator: "42" }] };
  return state;
}

it("ayrı baskıları birleştirmez, aynı alanda iki maddeyi gösterir ve silinmiş atfı dışlar", () => {
  const st = fixture();
  const before = JSON.stringify(st);
  const { list } = buildWorkMap([note("b", 1), note("a", 4)], st);
  expect(list.map(w => [w.key, w.occurrences.length])).toEqual([["x", 2], ["y", 1]]);
  expect(list[0]!.occurrences.map(usageLine)).toEqual(["Dipnot 1 — 2/10", "Dipnot 4 — “ilim” · 1/45 • “amel” · 1/45"]);
  expect(usageLine(list[1]!.occurrences[0]!)).toBe("Dipnot 4 — Varak 12b");
  expect(JSON.stringify(st)).toEqual(before);
});

it("yazar, başlık, madde ve konumu aynı alanda süzer", () => {
  const { list } = buildWorkMap([note("a", 1), note("b", 2)], fixture());
  const results = filterWorks(list, "yilmaz sozluk 1/45 ilim");
  expect(results).toHaveLength(1);
  expect(results[0]!.occurrences.map(row => row.id)).toEqual(["a"]);
  expect(filterWorks(list, "ilim 2/10")).toHaveLength(0);
  expect(filterWorks(list, "")[0]!.occurrences).toHaveLength(2);
});

it("sonnot ve metin içi sıra ayrı başlar, eksik kayıtlar sessizce kaybolmaz", () => {
  const state = fixture();
  state.citations.z = { items: [{ id: "missing" }] };
  const { list, missing } = buildWorkMap([note("orphan", 1), { ...note("b", 2), endnoteIndex: 1 }, note("z", 0)], state);
  expect(missing).toBe(1);
  expect(list.map(w => usageLine(w.occurrences[0]!))).toEqual(["Sonnot 1 — 2/10", "Metin içi 1 — Yer belirtilmemiş"]);
  expect(list[1]!.title).toContain("eksik");
});

it("özel atıf konumlarını sayfa gibi göstermez", () => {
  expect(referencePlace({ id: "a", sure: "8", ayet: "2" })).toBe("Sûre 8 · Âyet 2");
  expect(referencePlace({ id: "a", kitab: "İlim", bab: "2", hadisNo: "3" })).toBe("Kitâb İlim · Bâb 2 · Hadis 3");
  expect(referencePlace({ id: "a", label: "chapter", locator: "4" })).toBe("Bölüm 4");
});

it("Word'de sonnotun yerel sırasını okur, kopyalanmış veya silinmiş alanı seçmez", async () => {
  const collection = <T>(items: T[]) => ({ items, load() {} });
  const cc = { id: 1, tag: "DERKENAR:C:x", select: vi.fn() };
  const body = {
    contentControls: collection([cc]),
    footnotes: collection([{ body: { contentControls: collection([]) } }]),
    endnotes: collection([{ body: { contentControls: collection([{ ...cc, id: 2 }]) } }]),
  };
  const ctx = { document: { body }, sync: async () => {} };
  vi.stubGlobal("Word", { run: (fn: (c: typeof ctx) => unknown) => fn(ctx) });
  vi.stubGlobal("Office", { context: { requirements: { isSetSupported: () => true } } });
  try {
    expect((await readOrder())[0]).toMatchObject({ noteIndex: 2, endnoteIndex: 1 });
    expect(await selectCitation("x")).toBe(false);
    expect(await selectCitation("y")).toBe(false);
    expect(cc.select).not.toHaveBeenCalled();
    body.contentControls.items.pop();
    expect(await selectCitation("x")).toBe(true);
    expect(cc.select).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
