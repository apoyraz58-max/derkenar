/**
 * İSNAD 2 (v1.6) § 2.8 Kitap-Neşir (s. 74) ve § 2.9 Kitap-Tahkik (s. 75): aynı eserin farklı neşir,
 * tahkik ve tercümeleri birlikte kullanılınca sonraki atıflarda nşr./thk./çev. ve tam ad; aynı
 * neşrin farklı baskıları için basım yılı (kılavuzda açık kural yok; kullanıcı kararı).
 * Yapay kayıtlar.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { emptyState, planRefresh, putCitation } from "../src/core/docstate.js";
import { Renderer } from "../src/core/engine.js";
import { htmlToText } from "../src/core/html.js";
import { type Item, emptyItem } from "../src/core/zotero.js";

const styles = new URL("../data/styles/", import.meta.url);
const locales = (l: string) => {
  try {
    return readFileSync(new URL(`locales-${l}.xml`, styles), "utf8");
  } catch {
    return undefined;
  }
};
const renderer = (style = "isnad-dipnotlu") => new Renderer(readFileSync(new URL(`${style}.csl`, styles), "utf8"), locales);

function book(key: string, role: string | null, who: [string, string] | null, year: string, publisher: string, edition?: string): Item {
  const it = emptyItem("book");
  it.key = key;
  it.fields = { title: "Şerḥu’l-ʿAḳāʾid", place: "Kahire", publisher, date: year, ...(edition ? { edition } : {}) };
  it.creators = [{ creatorType: "author", lastName: "Teftâzânî", firstName: "Sadeddin" }, ...(role && who ? [{ creatorType: role, lastName: who[0], firstName: who[1] }] : [])];
  return it;
}

/** Notes in order; each ref [key, page]. Returns every note's text and the bibliography. */
function notes(items: Item[], refs: [string, string][], r = renderer(), style?: string) {
  const st = emptyState(style);
  const map = Object.fromEntries(items.map((i) => [i.key, i]));
  refs.forEach(([id, page], i) => putCitation(st, `c${i}`, [{ id, locator: page }], map));
  const plan = planRefresh(st, refs.map((_, i) => ({ id: `c${i}`, noteIndex: i + 1, text: "" })), r);
  return { text: refs.map((_, i) => htmlToText(plan.updates.get(`c${i}`)!)), bib: plan.bibliography!.entries.map((e) => htmlToText(e.html)), st, plan };
}

const SEKKA: [string, string] = ["es-Sekkā", "Ahmed Hicâzî"];
const HALEF: [string, string] = ["Halef", "Muhammed"];

describe("aynı eserin farklı neşirleri, tahkikleri, tercümeleri ve baskıları (İSNAD § 2.8-2.9)", () => {
  it("tek neşir: kısa atıfta ayırt edici unsur yok", () => {
    const r = notes([book("A", "nasir", SEKKA, "1988", "Mektebe")], [["A", "73"], ["A", "74"]]);
    expect(r.text[1]).toBe("Teftâzânî, Şerḥu’l-ʿAḳāʾid, 74.");
  });

  it("farklı neşirler: sonraki atıflarda nşr. ve neşredenin adı (s. 74)", () => {
    const r = notes([book("A", "nasir", SEKKA, "1988", "Mektebe"), book("B", "nasir", HALEF, "2005", "Dâr")], [["A", "73"], ["B", "80"], ["A", "74"], ["B", "81"]]);
    expect(r.text[0]).toBe("Sadeddin Teftâzânî, Şerḥu’l-ʿAḳāʾid, nşr. Ahmed Hicâzî es-Sekkā (Kahire: Mektebe, 1988), 73.");
    expect(r.text[2]).toBe("Teftâzânî, Şerḥu’l-ʿAḳāʾid, nşr. Ahmed Hicâzî es-Sekkā, 74.");
    expect(r.text[3]).toBe("Teftâzânî, Şerḥu’l-ʿAḳāʾid, nşr. Muhammed Halef, 81.");
    // Her neşir kaynakçada ayrı kayıt; kaynakça işaretten etkilenmez.
    expect(r.bib).toHaveLength(2);
    expect(r.bib.every((b) => b.startsWith("Teftâzânî, Sadeddin. Şerḥu’l-ʿAḳāʾid. nşr. "))).toBe(true);
  });

  it("farklı tahkikler: thk. ve muhakkikin adı (s. 75)", () => {
    const r = notes([book("A", "muhakkik", SEKKA, "1988", "Mektebe"), book("B", "muhakkik", HALEF, "2005", "Dâr")], [["A", "73"], ["B", "80"], ["A", "74"], ["B", "81"]]);
    expect(r.text[2]).toBe("Teftâzânî, Şerḥu’l-ʿAḳāʾid, thk. Ahmed Hicâzî es-Sekkā, 74.");
    expect(r.text[3]).toBe("Teftâzânî, Şerḥu’l-ʿAḳāʾid, thk. Muhammed Halef, 81.");
  });

  it("farklı tercümeler: çev. ve mütercimin adı", () => {
    const r = notes([book("A", "translator", SEKKA, "1988", "Mektebe"), book("B", "translator", HALEF, "2005", "Dâr")], [["A", "73"], ["B", "80"], ["A", "74"], ["B", "81"]]);
    expect(r.text[2]).toBe("Teftâzânî, Şerḥu’l-ʿAḳāʾid, çev. Ahmed Hicâzî es-Sekkā, 74.");
    expect(r.text[3]).toBe("Teftâzânî, Şerḥu’l-ʿAḳāʾid, çev. Muhammed Halef, 81.");
  });

  it("aynı tahkikin farklı baskıları: basım yılı parantez içinde; yıl da aynıysa basım numarası", () => {
    const r = notes([book("A", "muhakkik", SEKKA, "1993", "Mektebe"), book("B", "muhakkik", SEKKA, "2008", "Dâr")], [["A", "125"], ["B", "142"], ["A", "126"], ["B", "143"]]);
    expect(r.text[2]).toBe("Teftâzânî, Şerḥu’l-ʿAḳāʾid (1993), 126.");
    expect(r.text[3]).toBe("Teftâzânî, Şerḥu’l-ʿAḳāʾid (2008), 143.");
    const s = notes([book("A", "muhakkik", SEKKA, "1993", "Mektebe", "2"), book("B", "muhakkik", SEKKA, "1993", "Mektebe", "3")], [["A", "1"], ["B", "2"], ["A", "3"], ["B", "4"]]);
    expect(s.text[2]).toBe("Teftâzânî, Şerḥu’l-ʿAḳāʾid (1993, 2. Basım), 3.");
    expect(s.text[3]).toBe("Teftâzânî, Şerḥu’l-ʿAḳāʾid (1993, 3. Basım), 4.");
  });

  it("karışık: iki baskısı olan muhakkik yılla, tek baskılı öteki muhakkik adla", () => {
    const r = notes(
      [book("A", "muhakkik", SEKKA, "1993", "Mektebe"), book("B", "muhakkik", SEKKA, "2008", "Dâr"), book("C", "muhakkik", HALEF, "2005", "Dâr")],
      [["A", "1"], ["B", "2"], ["C", "3"], ["A", "4"], ["B", "5"], ["C", "6"]],
    );
    expect(r.text.slice(3)).toEqual(["Teftâzânî, Şerḥu’l-ʿAḳāʾid (1993), 4.", "Teftâzânî, Şerḥu’l-ʿAḳāʾid (2008), 5.", "Teftâzânî, Şerḥu’l-ʿAḳāʾid, thk. Muhammed Halef, 6."]);
  });

  it("ikinci neşir sonradan eklenince öncekinin kısa atıfları da güncellenir; silinince geri döner", () => {
    const r = renderer();
    const A = book("A", "nasir", SEKKA, "1988", "Mektebe");
    const B = book("B", "nasir", HALEF, "2005", "Dâr");
    const st = emptyState();
    putCitation(st, "c0", [{ id: "A", locator: "73" }], { A });
    putCitation(st, "c1", [{ id: "A", locator: "74" }], { A });
    let plan = planRefresh(st, [{ id: "c0", noteIndex: 1, text: "" }, { id: "c1", noteIndex: 2, text: "" }], r);
    expect(htmlToText(plan.updates.get("c1")!)).toBe("Teftâzânî, Şerḥu’l-ʿAḳāʾid, 74.");
    putCitation(st, "c2", [{ id: "B", locator: "80" }], { B });
    const found = [{ id: "c0", noteIndex: 1, text: "" }, { id: "c1", noteIndex: 2, text: "" }, { id: "c2", noteIndex: 3, text: "" }];
    plan = planRefresh(st, found, r);
    expect(htmlToText(plan.updates.get("c1")!)).toBe("Teftâzânî, Şerḥu’l-ʿAḳāʾid, nşr. Ahmed Hicâzî es-Sekkā, 74.");
    delete st.citations.c2;
    plan = planRefresh(st, found.slice(0, 2), r);
    expect(htmlToText(plan.updates.get("c1")!)).toBe("Teftâzânî, Şerḥu’l-ʿAḳāʾid, 74.");
  });

  it("başka eser ya da başka müellif işaret almaz; kayıt değişmez", () => {
    const other = book("X", "nasir", HALEF, "2005", "Dâr");
    other.fields.title = "Şerḥu’l-Maḳāṣıd";
    const A = book("A", "nasir", SEKKA, "1988", "Mektebe");
    const before = JSON.stringify(A);
    const r = notes([A, other], [["A", "1"], ["X", "2"], ["A", "3"], ["X", "4"]]);
    expect(r.text[2]).toBe("Teftâzânî, Şerḥu’l-ʿAḳāʾid, 3.");
    expect(r.text[3]).toBe("Teftâzânî, Şerḥu’l-Maḳāṣıd, 4.");
    expect(JSON.stringify(A)).toBe(before);
  });
});
