// E1.03: what a Word document carries about the user's library.
import { describe, expect, it } from "vitest";
import { docItem, documentState, emptyState, parseState, putCitation } from "../src/core/docstate.js";
import { copyContent, copyOwner, mergeLibrary, packLibrary, unpackLibrary } from "../src/core/librarycopy.js";
import { emptyItem, type Item } from "../src/core/zotero.js";

function rich(key: string): Item {
  return {
    ...emptyItem("book"),
    key,
    fields: { title: `Eser ${key}`, publisher: "Dergâh", place: "İstanbul", date: "1982", extra: "original-date: 1377" },
    creators: [{ creatorType: "author", lastName: "Yazar", firstName: key }],
    tags: [{ tag: "okunacak" }, { tag: "özel" }],
    collections: ["TEZ"],
    relations: ["OTHER"],
    notes: [{ key: "N1", html: "<p>Danışmanım bu esere güvenmiyor</p>" } as unknown as Item["notes"][number]],
    attachments: [{ key: "A1", kind: "file", title: "tarama.pdf", dateAdded: "2024-01-01" }],
    source: "zotero:users/1234567",
    dirty: true,
    version: 12,
    dateModified: "2024-05-01T00:00:00Z",
  };
}

describe("document state carries no personal data (KI-003)", () => {
  it("docItem keeps what formatting needs and drops notes, tags, collections, relations, attachments, source", () => {
    const d = docItem(rich("A"));
    expect(d.fields).toEqual(rich("A").fields);
    expect(d.creators).toEqual(rich("A").creators);
    expect(d.notes).toEqual([]);
    expect(d.tags).toEqual([]);
    expect(d.collections).toEqual([]);
    expect(d.relations).toEqual([]);
    expect(d.attachments).toBeUndefined();
    expect(d.dirty).toBeUndefined();
    expect(d.version).toBeUndefined();
    expect(d.source).toBe("belge");
    expect(d.dateModified).toBe("2024-05-01T00:00:00Z");
  });

  it("the written state has no note text, tag, account id or file name, even for an old state that had them", () => {
    const s = emptyState();
    putCitation(s, "c1", [{ id: "A" }], { A: rich("A") });
    // An old document: works were stored whole.
    const old = parseState(JSON.stringify({ ...s, items: { A: rich("A"), B: rich("B") } }));
    for (const state of [s, old]) {
      const json = JSON.stringify(documentState(state));
      for (const secret of ["Danışmanım", "okunacak", "özel", "TEZ", "1234567", "tarama.pdf", "OTHER"]) expect(json).not.toContain(secret);
      expect(json).toContain("original-date: 1377");
    }
  });

  it("drops legacy backup opt-in and unrelated records while retaining bibliography-only works", () => {
    const s = emptyState();
    s.keepLibrary = true;
    putCitation(s, "c1", [{ id: "A" }], { A: rich("A") });
    s.items.B = rich("B");
    s.items.C = rich("C");
    s.bibUncited = ["B"];
    const saved = documentState(s);
    expect(Object.keys(saved.items).sort()).toEqual(["A", "B"]);
    expect(saved.keepLibrary).toBeUndefined();
    expect(s.keepLibrary).toBe(true);
    expect(s.items.C).toBeDefined();
  });

  it("documentState does not change the state in memory", () => {
    const s = emptyState();
    putCitation(s, "c1", [{ id: "A" }], { A: rich("A") });
    documentState(s);
    expect(s.items.A!.tags).toHaveLength(2);
  });
});

describe("library copy: owner, tombstones, no silent merge (KI-022, KI-032)", () => {
  const mine = [rich("A")];
  const theirs = { items: [rich("A"), rich("X"), rich("Y")], collections: [{ key: "C2", name: "Onların" }], searches: [], tagColors: [] };

  it("a copy names its library; another library's copy (or an old one without owner) is foreign", () => {
    const copy = unpackLibrary(packLibrary({ ...theirs, owner: "lib-B", deleted: [] }))!;
    expect(copyOwner(copy, "lib-B")).toBe("own");
    expect(copyOwner(copy, "lib-A")).toBe("foreign");
    expect(copyOwner(copy, undefined)).toBe("foreign");
    const old = unpackLibrary(packLibrary(theirs))!;
    expect(copyOwner(old, "lib-A")).toBe("foreign");
  });

  it("records deleted for good never come back from a copy", () => {
    const copy = unpackLibrary(packLibrary({ ...theirs, owner: "lib-A" }))!;
    const m = mergeLibrary({ items: mine, collections: [], searches: [] }, copy, { X: "2024-06-01T00:00:00Z", C2: "2024-06-01T00:00:00Z" });
    expect(m.items.map((i) => i.key).sort()).toEqual(["A", "Y"]);
    expect(m.collections).toEqual([]);
  });

  it("keys the copy lists as deleted are not taken", () => {
    const copy = unpackLibrary(packLibrary({ ...theirs, owner: "lib-A", deleted: ["Y"] }))!;
    const m = mergeLibrary({ items: mine, collections: [], searches: [] }, copy);
    expect(m.items.map((i) => i.key).sort()).toEqual(["A", "X"]);
  });

  it("taking only the chosen records adds exactly those", () => {
    const copy = unpackLibrary(packLibrary(theirs))!;
    const m = mergeLibrary({ items: mine, collections: [], searches: [] }, { ...copy, collections: [] }, {}, new Set(["Y"]));
    expect(m.items.map((i) => i.key).sort()).toEqual(["A", "Y"]);
    expect(m.added).toBe(1);
    expect(m.collections).toEqual([]);
  });

  it("copy content ignores the write time: an unchanged library is not written again", () => {
    const data = { ...theirs, owner: "lib-A", deleted: [] };
    const a = unpackLibrary(packLibrary(data))!;
    expect(copyContent({ items: a.items, collections: a.collections, searches: a.searches, tagColors: a.tagColors, owner: a.owner, deleted: a.deleted ?? [] })).toBe(copyContent(data));
    expect(copyContent({ ...data, items: [...data.items, rich("Z")] })).not.toBe(copyContent(data));
  });

  it("a copy written before 0.3 (no owner, no deleted list) still reads", () => {
    const xml = packLibrary(theirs);
    const copy = unpackLibrary(xml)!;
    expect(copy.items).toHaveLength(3);
    expect(copy.owner).toBeUndefined();
    const m = mergeLibrary({ items: [], collections: [], searches: [] }, copy);
    expect(m.added).toBe(3);
  });
});

describe("copy content", () => {
  it("does not depend on record order", () => {
    const a = { items: [rich("A"), rich("B")], collections: [], searches: [], tagColors: [], owner: "x", deleted: ["Q", "P"] };
    expect(copyContent(a)).toBe(copyContent({ ...a, items: [rich("B"), rich("A")], deleted: ["P", "Q"] }));
  });
});

describe("hostile library copy (zararlı belge)", () => {
  it("a copy inflating past the limit is refused, not unpacked", async () => {
    const { gzipSync } = await import("fflate");
    const { gunzipLimited } = await import("../src/core/librarycopy.js");
    const big = gzipSync(new Uint8Array(5 * 1024 * 1024), { level: 9 });
    expect(big.length).toBeLessThan(20000);
    expect(gunzipLimited(big, 1024 * 1024)).toBeNull();
    expect(gunzipLimited(big, 6 * 1024 * 1024)?.length).toBe(5 * 1024 * 1024);
  });
  it("garbage and truncated copies read as no copy", () => {
    expect(unpackLibrary('<derkenar xmlns="x">AAAA</derkenar>')).toBeNull();
    const xml = packLibrary({ items: [rich("A")], collections: [], searches: [], tagColors: [] });
    expect(unpackLibrary(xml.slice(0, xml.length - 40) + "</derkenar>")).toBeNull();
  });
});

describe("large libraries (20.000 records)", () => {
  it("pack, unpack, merge and the no-change check stay usable; numbers go to BENCHMARKS", () => {
    const many = Array.from({ length: 20000 }, (_, i) => ({ ...rich(`K${i}`), fields: { ...rich("x").fields, title: `Eser ${i} ${"uzun başlık ".repeat(4)}` } }));
    const data = { items: many, collections: [], searches: [], tagColors: [], owner: "lib", deleted: [] };
    let t = performance.now();
    const xml = packLibrary(data);
    const pack = performance.now() - t;
    t = performance.now();
    const copy = unpackLibrary(xml)!;
    const unpack = performance.now() - t;
    t = performance.now();
    const content = copyContent(data);
    const check = performance.now() - t;
    t = performance.now();
    const m = mergeLibrary({ items: many.slice(0, 10000), collections: [], searches: [] }, copy, { K15000: "x" });
    const merge = performance.now() - t;
    const s = emptyState();
    for (const it of many.slice(0, 5000)) s.items[it.key] = it;
    t = performance.now();
    s.bibUncited = Object.keys(s.items);
    const stateJson = JSON.stringify(documentState(s));
    const state = performance.now() - t;
    console.log(`20k: xml ${(xml.length / 1048576).toFixed(1)} MB, pack ${pack.toFixed(0)} ms, unpack ${unpack.toFixed(0)} ms, no-change check ${check.toFixed(0)} ms, merge ${merge.toFixed(0)} ms; 5k docState ${(stateJson.length / 1048576).toFixed(2)} MB in ${state.toFixed(0)} ms`);
    expect(copy.items).toHaveLength(20000);
    expect(m.added).toBe(9999);
    expect(content.length).toBeGreaterThan(0);
  }, 60000);
});
