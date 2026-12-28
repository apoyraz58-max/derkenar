// Aynı dipnottaki kaynakların arası: nokta mı, noktalı virgül mü (yapay kayıtlar).
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { joiners, writeJoiners, SENTENCE } from "../src/core/ayirac.js";
import { emptyState, planRefresh, putCitation, withSameAuthor } from "../src/core/docstate.js";
import { Renderer } from "../src/core/engine.js";
import { htmlToText } from "../src/core/html.js";
import type { CiteRef } from "../src/core/types.js";
import { type Item, emptyItem } from "../src/core/zotero.js";

const refs = (...p: (string | [string, CiteRef["before"]])[]): CiteRef[] =>
  p.map((x, i) => (typeof x === "string" ? { id: `W${i}`, ...(x ? { prefix: x, before: "auto" as const } : {}) } : { id: `W${i}`, prefix: x[0], before: x[1] }));
const second = (prefix: string, first = "") => joiners(refs(first, prefix))[1];

describe("işaret seçimi", () => {
  it.each(["bk.", "krş.", "ayrıca bk.", "Ayrıca bk.", "geniş bilgi için bk.", "bu görüşün eleştirisi için bk.", "farklı bir değerlendirme için", "eleştirisi:", "see", "see also", "for more information see"])("düz kaynaktan sonra yeni cümle: %s", (p) => expect(second(p)).toBe("."));
  it.each(["nakleden", "nakleden:", "akt.", "İbn Hacer’den naklen", "ve", "ayrıca", "benzer şekilde", "quoted in"])("önceki kaynağı sürdürür: %s", (p) => expect(second(p)).toBe(";"));
  it("“Bk. A” ile başlayan cümle sürer; başlı başına bir cümle olan ön ek sürmez", () => {
    expect(second("ayrıca bk.", "bk.")).toBe(";");
    expect(second("krş.", "bk.")).toBe(";");
    expect(second("geniş bilgi için bk.", "bk.")).toBe(".");
    expect(joiners(refs("", "bk.", "", "krş."))).toEqual([";", ".", ";", ";"]);
  });
  it("kullanıcının seçimi önce gelir; eski atıflar noktalı virgüllü kalır; ön eksiz kaynakta hep noktalı virgül", () => {
    expect(joiners(refs("", ["bk.", ";"]))[1]).toBe(";");
    expect(joiners(refs("", ["nakleden", "."]))[1]).toBe(".");
    expect(joiners(refs("", ["bk.", undefined]))[1]).toBe(";");
    expect(joiners([{ id: "a" }, { id: "b", before: "." }])[1]).toBe(";");
  });
  it("nokta iki kez konmaz, im çıktıda kalmaz", () => {
    expect(writeJoiners(`A, 45 vd.; ${SENTENCE}Bk. B.`)).toBe("A, 45 vd. Bk. B.");
    expect(writeJoiners(`<i>A</i>; ${SENTENCE}Bk. B.`)).toBe("<i>A</i>. Bk. B.");
    expect(writeJoiners(`“Nedir?”; ${SENTENCE}Bk. B.`)).toBe("“Nedir?”. Bk. B.");
    expect(writeJoiners(`${SENTENCE}Bk. B.`)).toBe("Bk. B.");
  });
});

describe("dipnotta", () => {
  const styles = new URL("../data/styles/", import.meta.url);
  // One renderer per style: reading a style file is what takes the time.
  const made = new Map<string, Renderer>();
  const make = (style: string): Renderer => {
    const r = made.get(style) ?? new Renderer(readFileSync(new URL(`${style}.csl`, styles), "utf8"), (l: string) => readFileSync(new URL(`locales-${/^en/.test(l) ? "en-US" : "tr-TR"}.xml`, styles), "utf8"));
    made.set(style, r);
    return r;
  };
  const book = (key: string, last: string, title: string): Item => Object.assign(emptyItem(), { key, itemType: "book", fields: { title, place: "Ankara", publisher: "Örnek Yayınları", date: "2001" }, creators: [{ creatorType: "author", lastName: last, firstName: "Ali" }] }) as Item;
  const works = { AAAA0001: book("AAAA0001", "Birinci", "İlk Eser"), AAAA0002: book("AAAA0002", "İkinci", "Öbür Eser"), AAAA0003: book("AAAA0003", "Birinci", "Üçüncü Eser") };
  const write = (style: string, more: Partial<CiteRef>, preview = true) => {
    const r = make(style);
    const st = emptyState();
    const items: CiteRef[] = [{ id: "AAAA0001", locator: "45" }, { id: "AAAA0002", locator: "9", ...more }];
    putCitation(st, "x", items, works);
    const out = htmlToText(planRefresh(st, [{ id: "x", noteIndex: 1, text: "" }], r).updates.get("x")!);
    if (preview) expect(htmlToText(r.preview(items))).toBe(out);
    return out;
  };

  it("İSNAD: nokta ve büyük harf; seçilirse noktalı virgül ve küçük harf", () => {
    expect(write("isnad-dipnotlu", { prefix: "ayrıca bk.", before: "auto" })).toBe("Ali Birinci, İlk Eser (Ankara: Örnek Yayınları, 2001), 45. Ayrıca bk. Ali İkinci, Öbür Eser (Ankara: Örnek Yayınları, 2001), 9.");
    expect(write("isnad-dipnotlu", { prefix: "ayrıca bk.", before: ";" })).toContain(", 45; ayrıca bk. Ali İkinci");
    expect(write("isnad-dipnotlu", { prefix: "nakleden", before: "auto" })).toContain(", 45; nakleden Ali İkinci");
    expect(write("isnad-dipnotlu", { prefix: "ayrıca bk." })).toContain(", 45; ayrıca bk. Ali İkinci");
  });

  // The same author's other work in one note (guide s. 65), with a prefix before "a.mlf.".
  const amlf = (more: Partial<CiteRef>, id = "AAAA0003") => {
    const r = make("isnad-dipnotlu");
    const st = emptyState();
    const items: CiteRef[] = [{ id: "AAAA0001", locator: "45" }, { id, locator: "9", ...more }];
    putCitation(st, "x", items, works);
    const out = htmlToText(planRefresh(st, [{ id: "x", noteIndex: 1, text: "" }], r).updates.get("x")!);
    // The preview and the first writing of a citation say the same.
    expect(htmlToText(r.preview(withSameAuthor(items, works)))).toBe(out);
    return out.replace(/^.*?\), 45/, "").replace(/ \(Ankara.*?\)/, "");
  };
  it.each([
    [{}, "; a.mlf., Üçüncü Eser, 9."],
    [{ prefix: "ayrıca bk.", before: "auto" }, ". Ayrıca bk. a.mlf., Üçüncü Eser, 9."],
    [{ prefix: "bk." }, "; bk. a.mlf., Üçüncü Eser, 9."],
    [{ prefix: "nakleden", before: "auto" }, "; nakleden a.mlf., Üçüncü Eser, 9."],
    [{ prefix: "a.mlf.,", before: "auto" }, "; a.mlf., Üçüncü Eser, 9."],
    [{ prefix: "a. mlf." }, "; a.mlf., Üçüncü Eser, 9."],
    [{ prefix: "bk. a.mlf.,", before: "auto" }, ". Bk. a.mlf., Üçüncü Eser, 9."],
  ] as [Partial<CiteRef>, string][])("a.mlf. ön ekle birlikte: %j", (more, want) => expect(amlf(more)).toBe(want));
  it("ön ekte başka bir ad geçiyorsa, müellif başkaysa ya da eser aynıysa a.mlf. yazılmaz", () => {
    expect(amlf({ prefix: "Veli Örnek’in eleştirisi için bk.", before: "auto" })).toBe(". Veli Örnek’in eleştirisi için bk. Ali Birinci, Üçüncü Eser, 9.");
    expect(amlf({ prefix: "bk.", before: "auto" }, "AAAA0002")).toBe(". Bk. Ali İkinci, Öbür Eser, 9.");
    expect(amlf({ prefix: "krş.", before: "auto" }, "AAAA0001")).toBe(". Krş. Birinci, İlk Eser, 9.");
  });

  it("Chicago dipnotunda da", () => {
    expect(write("chicago-notes-bibliography", { prefix: "bk.", before: "auto" }, false)).toMatch(/45\. Bk\. Ali İkinci/);
  });

  // Apart from the one above: the preview's own processor reads the long Chicago style again.
  it("Chicago önizlemesi yazılanla aynıdır", () => {
    write("chicago-notes-bibliography", { prefix: "bk.", before: "auto" });
  });

  it("metin içi parantezde hep noktalı virgül", () => {
    expect(write("isnad-metinici", { prefix: "bk.", before: "auto" })).toMatch(/45; bk\. İkinci/);
  });
});
