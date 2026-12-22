import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { compareBibliography, differences, printed, sameLook, segmentsToHtml } from "../src/core/foreigncopy.js";
import { commitPlan, emptyState, planRefresh, putCitation, releaseChanged } from "../src/core/docstate.js";
import { Renderer } from "../src/core/engine.js";
import { htmlToSegments, htmlToText } from "../src/core/html.js";
import type { CslItem } from "../src/core/types.js";
import { emptyItem } from "../src/core/zotero.js";
import { parseZoteroField } from "../src/core/zoterodoc.js";

const read = (f: string) => readFileSync(new URL(`../data/styles/${f}`, import.meta.url), "utf8");
const renderer = () => new Renderer(read("isnad-dipnotlu.csl"), (l) => { try { return read(`locales-${l}.xml`); } catch { return undefined; } });

describe("tez taşıma: metin aynen", () => {
  it("biçimli metin HTML'e ve geri kayıpsız gider", () => {
    const segs = [{ text: "Ali & <Veli>, " }, { text: "İḥyâʾ", italic: true, bold: true }, { text: " 2", superscript: true }, { text: "ʿulûm", smallCaps: true, underline: true }, { text: "x", subscript: true }];
    expect(htmlToSegments(segmentsToHtml(segs))).toEqual(segs);
  });
  it("aynı görünüş: italik farkı fark sayılır, boşluk ve noktalama biçimi sayılmaz", () => {
    expect(sameLook([{ text: "Ad, " }, { text: "Kitap", italic: true }], [{ text: "Ad," }, { text: " Kitap", italic: true }])).toBe(true);
    expect(sameLook([{ text: "Ad, Kitap" }], [{ text: "Ad, " }, { text: "Kitap", italic: true }])).toBe(false);
    expect(sameLook([{ text: "s. 45" }], [{ text: "45" }])).toBe(false);
  });

  const book = { ...emptyItem("book", "m"), key: "BOOK0001", fields: { title: "Yapay Kitap", place: "Ankara", publisher: "Beta", date: "2001" }, creators: [{ creatorType: "author", lastName: "Akın", firstName: "Ali" }] };
  const keptState = () => {
    const st = emptyState();
    putCitation(st, "a", [{ id: book.key, locator: "4" }], { [book.key]: book });
    st.citations.a!.override = "A. Akın, <i>Yapay Kitap</i>, s. 4";
    st.rendered.a = st.citations.a!.override;
    return st;
  };
  const inWord = "A. Akın, Yapay Kitap, s. 4";

  it("korunan metin nihai denetimde de yeniden yazılmaz; sonraki atıf kısa olur", () => {
    const st = keptState();
    putCitation(st, "b", [{ id: book.key, locator: "9" }], {});
    const plan = planRefresh(st, [{ id: "a", noteIndex: 1, text: inWord }, { id: "b", noteIndex: 2, text: "" }], renderer(), true);
    expect(plan.updates.has("a")).toBe(false);
    expect(htmlToText(plan.updates.get("b")!)).toBe("Akın, Yapay Kitap, 9.");
    expect(plan.bibliography!.entries).toHaveLength(1);
  });
  it("Word'ün bölünmez tiresi değişiklik sayılmaz", () => {
    const st = keptState();
    st.citations.a!.override = st.rendered.a = "Akın 3\u20114";
    const plan = planRefresh(st, [{ id: "a", noteIndex: 1, text: "Akın 3\u001e4" }], renderer());
    expect(plan.edited.size + plan.updates.size).toBe(0);
  });
  it("korunan metin Word'de sonradan değiştirilirse nihai denetim onu ezmez", () => {
    const st = keptState();
    const plan = planRefresh(st, [{ id: "a", noteIndex: 1, text: inWord + ", kendi ekim" }], renderer(), true);
    expect(plan.updates.has("a")).toBe(false);
    expect(plan.edited.get("a")).toBe(inWord + ", kendi ekim");
  });
  it("silinmiş metin italiğiyle geri yazılır", () => {
    const plan = planRefresh(keptState(), [{ id: "a", noteIndex: 1, text: "" }], renderer());
    expect(htmlToSegments(plan.updates.get("a")!).some((s) => s.italic && s.text === "Yapay Kitap")).toBe(true);
  });
  it("sayfa Künye'de değişirse eski metin bırakılır, değişmezse korunur", () => {
    const st = keptState();
    expect(releaseChanged(st, "a", [{ id: book.key, locator: "4", label: "page" }])).toBe(false);
    expect(st.citations.a!.override).toBeDefined();
    expect(releaseChanged(st, "a", [{ id: book.key, locator: "5" }])).toBe(true);
    putCitation(st, "a", [{ id: book.key, locator: "5" }], {});
    const plan = planRefresh(st, [{ id: "a", noteIndex: 1, text: inWord }], renderer());
    expect(htmlToText(plan.updates.get("a")!)).toContain("5.");
    commitPlan(st, plan);
    expect(st.edited).toEqual({});
  });
});

describe("tez taşıma: künye ve kaynakça", () => {
  const data: CslItem = { id: 1, type: "book", title: "Kitap", author: [{ family: "Akın", given: "Ali" }], publisher: "Beta", issued: { "date-parts": [["2001"]] } } as unknown as CslItem;
  it("özet ve erişim tarihi farkı çelişki değildir; yayınevi farkı adıyla söylenir", () => {
    expect(printed({ ...data, abstract: "Uzun özet", accessed: { "date-parts": [[2020]] } } as CslItem)).toEqual(printed(data));
    expect(differences(printed(data), printed({ ...data, publisher: "Gama" } as CslItem))).toEqual(["yayınevi: Beta → Gama"]);
  });
  it("eski kaynakçada karşılığı bulunmayan satır ve yeni giren eser", () => {
    const r = compareBibliography(
      ["AKIN Ali, Yapay Kitâp: Bir Deneme, 2001.", "BULUT Can, Makaleler, 2002.", "KAYIP, Unutulmuş Eser.", ""],
      [{ title: "Yapay kitap", author: "Akın" }, { title: "Makaleler", author: "Bulut" }, { title: "Yeni Eser", author: "Can" }],
    );
    expect(r.lost).toEqual(["KAYIP, Unutulmuş Eser."]);
    expect(r.added.map((w) => w.title)).toEqual(["Yeni Eser"]);
  });
  it("aynı başlıklı iki eserden biri eksikse söylenir", () => {
    expect(compareBibliography(["AKIN, Makaleler.", "BULUT, Makaleler."], [{ title: "Makaleler", author: "Akın" }]).lost).toEqual(["BULUT, Makaleler."]);
  });
  it("kaynakçaya atıfsız eklenen ve çıkarılan eserler okunur; elle yazılmış girdi yine durdurur", () => {
    const u = "http://zotero.org/users/1/items/ABCD1234";
    expect(parseZoteroField(`ADDIN ZOTERO_BIBL {"uncited":[["${u}"]],"omitted":[["${u}"]],"custom":[]} CSL_BIBLIOGRAPHY`)).toEqual({ kind: "bibliography", uncited: [u], omitted: [u] });
    expect(parseZoteroField(`ADDIN ZOTERO_BIBL {"uncited":[],"omitted":[],"custom":[[["${u}"],"elle"]]} CSL_BIBLIOGRAPHY`)).toBeNull();
  });
});
