import { describe, expect, it } from "vitest";
import { emptyState } from "../src/core/docstate.js";
import { NO_SECTION, bookmarkSections, buildPusula, previousCitation, pusulaLine, sectionOfNote, sectionsOf, type SectionData } from "../src/core/pusula.js";
import { emptyItem } from "../src/core/zotero.js";

const note = (id: string, noteIndex: number, endnoteIndex?: number) => ({ id, noteIndex, text: "", ...(endnoteIndex ? { endnoteIndex } : {}) });

function fixture() {
  const s = emptyState();
  s.items.x = { ...emptyItem(), key: "x", fields: { title: "et-Tahrîr", date: "1351" }, creators: [{ creatorType: "author", lastName: "İbnü’l-Hümâm" }] };
  s.items.y = { ...emptyItem(), key: "y", fields: { title: "el-Mustasfâ" }, creators: [] };
  s.citations.a = { items: [{ id: "x", volume: "1", locator: "45" }] };
  s.citations.b = { items: [{ id: "x", volume: "2", locator: "10" }, { id: "y", locator: "3" }] };
  s.citations.c = { items: [{ id: "x", volume: "1", locator: "45" }] };
  s.citations.d = { items: [{ id: "x", volume: "1", locator: "45" }, { id: "x", volume: "1", locator: "46" }] };
  s.citations.t = { items: [{ id: "y" }] };
  return s;
}
const order = [note("a", 1), note("b", 2), note("c", 5), note("d", 7), note("t", 0)];

describe("atıf pusulası", () => {
  it("toplam, cilt, yerler, tekrar, ilk ve son atıf", () => {
    const [x, y] = buildPusula(order, fixture());
    expect(x!.key).toBe("x");
    expect(x!.total).toBe(4);
    expect(x!.volumes).toEqual(["1", "2"]);
    expect(x!.places).toEqual(["1/45", "2/10", "1/46"]);
    expect(x!.repeated).toEqual([{ place: "1/45", positions: ["Dipnot 1", "Dipnot 5", "Dipnot 7"] }]);
    expect(x!.first.position).toBe("Dipnot 1");
    expect(x!.last.position).toBe("Dipnot 7");
    expect(x!.uses.map((u) => u.id)).toEqual(["a", "b", "c", "d"]);
    expect(y!.total).toBe(2);
    expect(y!.last.position).toBe("Metin içi 1");
    expect(pusulaLine(x!)).toBe("4 atıf · c. 1, 2 · 3 farklı yer · ilk Dipnot 1 · son Dipnot 7 · 1 yer tekrar");
  });

  it("belge durumunu değiştirmez; kaydı olmayan atıfı atlar", () => {
    const s = fixture();
    const before = JSON.stringify(s);
    const list = buildPusula([...order, note("yok", 9)], s);
    expect(list.reduce((n, w) => n + w.total, 0)).toBe(6);
    expect(JSON.stringify(s)).toBe(before);
  });

  const data: SectionData = {
    headings: [{ text: "Giriş", level: 1 }, { text: "Birinci Bölüm", level: 1 }],
    segments: [
      { heading: -1, footnotes: 0, endnotes: 0, inline: [], bookmarks: ["_KunyeG_on"] },
      { heading: 0, footnotes: 2, endnotes: 1, inline: [], bookmarks: [] },
      { heading: 1, footnotes: 5, endnotes: 0, inline: ["t"], bookmarks: ["_KunyeG_b"] },
    ],
    noteBookmarks: [{ note: 6, names: ["_KunyeG_n"] }],
  };

  it("dipnot ve metin içi atıfın bölümünü bulur", () => {
    expect(sectionOfNote(data, 2)).toBe("Giriş");
    expect(sectionOfNote(data, 3)).toBe("Birinci Bölüm");
    expect(sectionOfNote(data, 8)).toBeUndefined();
    expect(sectionOfNote(data, 1, "endnotes")).toBe("Giriş");
    const map = sectionsOf([...order, note("e", 0, 1)], data);
    expect(Object.fromEntries(map)).toEqual({ a: "Giriş", b: "Giriş", c: "Birinci Bölüm", d: "Birinci Bölüm", t: "Birinci Bölüm", e: "Giriş" });
    const [x] = buildPusula(order, fixture(), map);
    expect(x!.sections).toEqual(["Giriş", "Birinci Bölüm"]);
  });

  it("yer imlerinin bölümünü metinde ve dipnotta bulur", () => {
    expect(Object.fromEntries(bookmarkSections(data))).toEqual({ _KunyeG_on: NO_SECTION, _KunyeG_b: "Birinci Bölüm", _KunyeG_n: "Birinci Bölüm" });
  });

  it("önceki atıf: kaydı olanı geri doğru arar", () => {
    const s = fixture();
    expect(previousCitation(order, s, 3)!.id).toBe("c");
    expect(previousCitation(order, s, 2)!.id).toBe("b");
    expect(previousCitation([note("a", 1), note("yok", 2)], s, 2)!.id).toBe("a");
    expect(previousCitation(order, s, 0)).toBeNull();
  });
});
