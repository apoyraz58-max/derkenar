// E1.04: Künye backups — lossless, readable by older versions, damaged files handled.
import { describe, expect, it } from "vitest";
import { backup, cleanBackupItem, isBackup, parseBackup } from "../src/core/exporters.js";
import { emptyItem } from "../src/core/zotero.js";

const work = { ...emptyItem("book"), key: "K1", fields: { title: "Mukaddime" }, creators: [{ creatorType: "author", lastName: "İbn Haldûn" }], notes: [{ key: "N", html: "<p>not</p>" }], tags: [{ tag: "tarih" }] } as never;

describe("Künye backup", () => {
  it("a full backup round-trips records, trash and what lives beside them", () => {
    const trashed = { ...emptyItem("book"), key: "T1", deleted: true };
    const text = backup([work, trashed], [{ key: "C", name: "Tez" }], { searches: [{ key: "S1" }], tagColors: [{ tag: "tarih", color: "#f00" }], persons: [{ name: "x" }], tombstones: { Z: "2024-01-01" }, editionChoices: ["KE-örnek"], personDecisions: [{ a: "KP-A", b: "KP-B", verdict: "farkli", at: "2026-12-11" }], personAdditions: { "KP-A": [{ key: "k", field: "disciplines", value: "kelâm", certainty: "muhtemel", at: "t" }] }, personRelations: [{ key: "r" }] });
    expect(isBackup(text)).toBe(true);
    const b = parseBackup(text);
    expect(b.items.map((i) => i.key)).toEqual(["K1", "T1"]);
    expect(b.items[1]!.deleted).toBe(true);
    expect(b.items[0]!.notes).toHaveLength(1);
    expect(b.extra?.tagColors?.[0]?.color).toBe("#f00");
    expect(b.extra?.tombstones).toEqual({ Z: "2024-01-01" });
    expect(b.extra?.personAdditions).toEqual({ "KP-A": [{ key: "k", field: "disciplines", value: "kelâm", certainty: "muhtemel", at: "t" }] });
    expect(b.extra?.personRelations).toEqual([{ key: "r" }]);
    expect(b.extra?.editionChoices).toEqual(["KE-örnek"]);
    expect(b.extra?.personDecisions).toEqual([{ a: "KP-A", b: "KP-B", verdict: "farkli", at: "2026-12-11" }]);
    expect(b.skipped).toBe(0);
  });

  it("an old backup (no extra) still reads", () => {
    const b = parseBackup(JSON.stringify({ derkenar: 1, exported: "2025-01-01", items: [work], collections: [] }));
    expect(b.items).toHaveLength(1);
    expect(b.extra).toBeUndefined();
  });

  it("never contains credentials", () => {
    const text = backup([work], [], { persons: [] });
    expect(text).not.toMatch(/apiKey|secret|googleBooksKey/i);
  });

  it("refuses a damaged or truncated file with a clear message", () => {
    const text = backup([work], []);
    expect(() => parseBackup(text.slice(0, text.length / 2))).toThrow(/bozuk ya da yarım/);
    expect(() => parseBackup(`{"derkenar": 2, "items": []}`)).toThrow(/biçiminde değil/);
    expect(() => parseBackup(`[]`)).toThrow(/biçiminde değil/);
  });

  it("skips and counts records that cannot be works, repairs missing lists", () => {
    const b = parseBackup(JSON.stringify({ derkenar: 1, items: [work, { title: "anahtarsız" }, null, 5, { key: "K2", itemType: "book", fields: { title: "Kısmî", bad: 7 }, creators: "yok" }], collections: [{ key: "C" }, { key: "D", name: "İyi" }] }));
    expect(b.skipped).toBe(3);
    expect(b.items.map((i) => i.key)).toEqual(["K1", "K2"]);
    const k2 = b.items[1]!;
    expect(k2.fields).toEqual({ title: "Kısmî" });
    expect(k2.creators).toEqual([]);
    expect(k2.tags).toEqual([]);
    expect(k2.notes).toEqual([]);
    expect(b.collections.map((c) => c.key)).toEqual(["D"]);
  });

  it("a __proto__ key in a record does not pollute objects", () => {
    const it = cleanBackupItem(JSON.parse(`{"key":"P","itemType":"book","fields":{},"__proto__":{"polluted":true}}`));
    expect(it).not.toBeNull();
    expect(({} as Record<string, unknown>).polluted).toBeUndefined();
  });
});
