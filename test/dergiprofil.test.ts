import { describe, expect, it } from "vitest";
import { JOURNALS, journalById } from "../src/core/dergiler.js";
import { type DocInfo, type ParaInfo, countWords, layoutBase, planFor, readParts, sectionOf, withoutEarlier } from "../src/core/dergiprofil.js";
import { BUILTIN_STYLES } from "../src/core/styles.js";

const p = (text: string, more: Partial<ParaInfo> = {}): ParaInfo => ({ text, level: 0, align: "Left", font: "Calibri", size: 11, bold: false, line: 12, before: 0, after: 8, first: 0, left: 0, right: 0, ...more });
const h = (text: string, level = 1) => p(text, { level });
const A4 = { width: 595.3, height: 841.9, top: 70.85, right: 70.85, bottom: 70.85, left: 70.85 };
const doc = (paras: ParaInfo[], more: Partial<DocInfo> = {}): DocInfo => ({ paras, sections: [A4], noteStyle: { font: "Calibri", size: 10, bold: false, align: "Left", line: 12, before: 0, after: 0, first: 0, left: 0 }, noteText: "", notes: [], headingStyles: [], textStyles: null, style: "isnad-dipnotlu", ...more });
const vanid = journalById("vanid")!, samer = journalById("samer")!, milel = journalById("milel")!, cuid = journalById("cuid")!, takrir = journalById("takrir")!;
const texts = (d: DocInfo, j = vanid) => planFor(j, d).findings.map((f) => f.text).join("\n");

// Yalnız birkaç kural yazan dergiler; -1: sayfa biçim kuralı vermiyor.
const FEW: Record<string, number> = { isad: 2, is: 2, nazariyat: 2, auifd: 2, iuislamtd: 2, sufiyye: 2, spiritualpc: 0, emakalat: -1, k7auifd: -1, tasavvur: -1 };

describe("dergi profilleri: veri", () => {
  it("her profil kaynaklı, tarihli ve var olan stile bağlıdır", () => {
    expect(new Set(JOURNALS.map((j) => j.id)).size).toBe(JOURNALS.length);
    for (const j of JOURNALS) {
      expect(j.url).toMatch(/^https:\/\/dergipark\.org\.tr\/tr\/pub\/[a-z0-9]+\/writing-rules$/);
      expect(j.checked).toMatch(/^\d{4}-\d\d-\d\d$/);
      expect(j.sources.length).toBeGreaterThan(0);
      for (const s of j.styles) expect(BUILTIN_STYLES.some((b) => b.id === s)).toBe(true);
      expect(JSON.stringify(j)).not.toMatch(/zotero/i); // arayüzde adı geçmez
    }
  });
  it("derginin istediği stil Künye'de yoksa atıf stiline dokunulmaz", () => {
    const oksident = journalById("oksident")!;
    expect(oksident.styles).toEqual([]);
    expect(JOURNALS.filter((j) => !j.styles.length).map((j) => j.id)).toEqual(["isad", "oksident"]);
    expect(planFor(oksident, doc([p("metin")])).style).toBeNull();
  });
  it("derginin yazmadığı ya da çelişen kural boş kalır", () => {
    expect(samer.abstractWords).toBeUndefined();
    expect(takrir.words).toBeUndefined();
    // Sayfa "6 nk" diyor, önce ve sonra olduğu Türkçe makale şablonunda yazılı.
    expect([takrir.body.before, takrir.body.after]).toEqual([6, 6]);
    expect([takrir.page!.width, takrir.page!.height]).toEqual([16, 24]);
    expect(milel.page!.width).toBeUndefined();
  });
});

describe("bölümleri tanıma", () => {
  it("başlık biçimleri", () => {
    for (const [t, n] of [["GİRİŞ", "giris"], ["1. Giriş", "giris"], ["INTRODUCTION", "giris"], ["Öz:", "oz"], ["ÖZET", "oz"], ["Extended Abstract", "extended"], ["Extended (Structured) Abstract", "extended"], ["KAYNAKÇA", "kaynakca"], ["Key Words", "keywords"], ["BIBLIOGRAPHY", "kaynakca"]] as const) expect(sectionOf(t)?.name, t).toBe(n);
  });
  it("aynı satırda başlayan öz ve anahtar kelimeler; cümle başlık sayılmaz", () => {
    expect(sectionOf("Öz: Bu makale fıkhı inceler.")).toEqual({ name: "oz", rest: "Bu makale fıkhı inceler." });
    expect(sectionOf("Anahtar Kelimeler: Fıkıh, Usul")?.rest).toBe("Fıkıh, Usul");
    expect(sectionOf("Sonuç: bu görüş zayıftır.")).toBeNull();
    expect(sectionOf("Giriş bölümünde anlatıldı")).toBeNull();
  });
  it("kapak, tablo, blok alıntı, liste, ortalanmış satır ve resim yazısı metin sayılmaz", () => {
    const r = readParts([p("Makale Adı", { bold: true }), h("Öz"), p("öz metni"), p("English Title", { bold: true }), p("Abstract: text"), h("Giriş"), p("metin"), p("hücre", { inTable: true }), p("alıntı", { left: 28, right: 28 }), p("madde", { listItem: true }), p("***", { align: "Centered" }), p("Tablo 1", { caption: true }), p("Kaynakça", { bold: true }), p("Eser."), h("Ekler"), p("ekteki metin")]).roles;
    expect(r).toEqual(["front", "heading", "abstract", "front", "abstract", "heading", "body", "skip", "skip", "skip", "skip", "skip", "heading", "bibliography", "heading", "skip"]);
  });
  it("Giriş yoksa ana metin ilk başlıkla başlar", () => {
    expect(readParts([p("Kapak"), h("Kavramsal Çerçeve"), p("metin")]).roles).toEqual(["front", "heading", "body"]);
  });
  it("hiçbir bölüm tanınmazsa metne dokunulmaz ve bu söylenir", () => {
    const plan = planFor(vanid, doc([p("Düz metin."), p("Bir paragraf daha.")]));
    expect(plan.paras).toEqual([]);
    expect(plan.findings[0]!.text).toContain("metne dokunulmaz");
  });
});

describe("farklar ve uygulanacak değerler", () => {
  it("ana metin: puan cinsinden değerler ve sayım", () => {
    const plan = planFor(vanid, doc([h("Giriş"), p("bir"), p("iki", { size: 12 })]));
    expect(plan.paras.find((x) => x.index === 1)!.patch).toEqual({ font: "Cambria", size: 10, line: 15, after: 0, first: 28.35, align: "Justified" });
    expect(plan.differences).toContainEqual({ group: "metin", label: "Punto", now: "11, 12", want: "10", count: 2 });
  });
  it("uygulanan plan ikinci denetimde fark bırakmaz (her dergi)", () => {
    for (const j of JOURNALS) {
      const d = doc([p("Kapak"), h("Öz"), p("öz"), p("Anahtar Kelimeler: a, b"), h("Giriş"), p("metin"), p("Alt Başlık", { bold: true }), p("metin"), h("Kaynakça"), p("Eser.")], { sections: [{ ...A4, top: 100 }] });
      const plan = planFor(j, d);
      const paras = d.paras.map((x, i) => ({ ...x, ...plan.paras.find((y) => y.index === i)?.patch })) as ParaInfo[];
      const sections = d.sections!.map((s, i) => ({ ...s, ...plan.sections.find((y) => y.index === i)?.patch }));
      const again = planFor(j, { ...d, style: plan.style ?? d.style, paras, sections, noteStyle: { ...d.noteStyle!, ...plan.note } as DocInfo["noteStyle"] });
      expect(plan.differences.length, j.id).toBeGreaterThan(FEW[j.id] ?? 5);
      expect(again.differences, j.id).toEqual([]);
    }
  });
  it("karışık yazı tipi: Arapça ibare korunur, öteki kelimeler tek tek yazılır", () => {
    const plan = planFor(vanid, doc([h("Giriş"), p("metin قال", { font: null }), p("yalnız Latin", { size: null })]));
    const [, a, b] = plan.paras;
    expect(a!.patch.font).toBeUndefined();
    expect(a!.words).toEqual({ font: "Cambria" });
    expect(b!.words).toEqual({ size: 10 });
    expect(plan.mixed).toBe(1);
    expect(plan.differences.find((x) => x.group === "metin" && x.label === "Punto")!.now).toBe("11, karışık");
  });
  it("elle biçimlenmiş dipnot da değişir (stil zaten uygun olsa bile)", () => {
    const ok = { font: "Gentium Plus", size: 8, bold: false, align: "Justified", line: 12, before: 0, after: 0, first: -14.15, left: 14.15 };
    const plan = planFor(cuid, doc([h("Giriş")], { noteStyle: ok, notes: [p("Eski dipnot.", { size: 10, font: "Times New Roman" }), p("Uygun.", ok), p("")] }));
    expect(plan.note).toBeNull();
    expect(plan.notes.map((x) => x.index)).toEqual([0]);
    expect(plan.notes[0]!.patch).toMatchObject({ font: "Gentium Plus", size: 8 });
    expect(plan.differences).toContainEqual({ group: "dipnot", label: "Punto", now: "10", want: "8", count: 1 });
  });
  it("Başlık 1–3 stilleri de derginin biçimine göre; uygun ve siyah olan stile dokunulmaz", () => {
    const ok = { font: "Cambria", size: 11, bold: true, align: "Justified", line: 15, before: 6, after: 3, first: 0, left: 0, color: "#000000" };
    const plan = planFor(vanid, doc([h("Giriş")], { headingStyles: [{ ...ok, level: 1, size: 16, color: "#2F5496" }, { ...ok, level: 2 }, { ...ok, level: 3, color: "#1F3763" }] }));
    expect(plan.headingStyles).toEqual([{ level: 1, patch: { size: 11 }, black: true }, { level: 3, patch: {}, black: true }]);
    expect(plan.differences).toContainEqual({ group: "baslik", label: "Punto (Başlık 1 stili)", now: "16", want: "11" });
    expect(plan.differences).toContainEqual({ group: "baslik", label: "Renk (Başlık 1, 3 stili)", now: "renkli", want: "siyah" });
  });
  it("iki dilli kaynakça başlığı tanınır (Takrir)", () => {
    expect(sectionOf("Kaynakça | References")?.name).toBe("kaynakca");
    expect(sectionOf("Giriş / Sonuç")).toBeNull();
  });
  it("ana metin, öz, abstract ve kaynakça kendi stiline bağlanır; Arapça paragraf ve kapak bağlanmaz", () => {
    const paras = [p("Ad"), h("Öz"), p("Özün metni."), h("Abstract"), p("The text."), h("Giriş"), p("metin"), p("هذا نص عربي كامل", { font: "Traditional Arabic", size: 14 }), h("Kaynakça"), p("Eser.")];
    const plan = planFor(vanid, doc(paras, { textStyles: [] }));
    expect(plan.styled.map((x) => [x.index, x.key])).toEqual([[2, "oz"], [4, "abstract"], [6, "metin"], [9, "kaynakca"]]);
    expect(plan.textStyles.map((x) => x.key).sort()).toEqual(["abstract", "kaynakca", "metin", "oz"]);
    expect(plan.textStyles.find((x) => x.key === "metin")!.patch).toMatchObject({ font: "Cambria", size: 10, line: 15 });
    expect(plan.differences).toContainEqual({ group: "kaynakca", label: "Stil", now: "—", want: "Künye Kaynakça", count: 1 });
    expect(plan.paras.find((x) => x.index === 7)!.patch.font).toBeUndefined();
    expect(plan.paras.find((x) => x.index === 7)!.patch.size).toBeUndefined();
    // Stilleri okuyamayan Word'de ve yalnız Normal isteyen dergide stil yok; biçim yine uydurulur.
    expect(planFor(vanid, doc(paras, { textStyles: null })).styled).toEqual([]);
    const s = planFor(samer, doc(paras, { textStyles: [] }));
    expect([s.styled, s.textStyles]).toEqual([[], []]);
    expect(s.paras.length).toBeGreaterThan(0);
  });
  it("dergi değişince Künye'nin stili de değişir", () => {
    const old = { key: "metin" as const, font: "Gentium Plus", size: 9, bold: false, align: "Justified", line: 12, before: 3, after: 3, first: 28.35, left: 0 };
    const plan = planFor(vanid, doc([h("Giriş"), p("metin", { style: "Künye Ana Metin" })], { textStyles: [old] }));
    expect(plan.styled).toEqual([]);
    expect(plan.textStyles[0]!.patch).toEqual({ font: "Cambria", size: 10, line: 15, before: 0, after: 0 });
  });
  it("başlık stili istemeyen dergide stiller değişmez", () => {
    const style = { level: 1, font: "Calibri", size: 16, bold: false, align: "Left", line: 12, before: 12, after: 0, first: 0, left: 0, color: "#2F5496" };
    expect(planFor(samer, doc([h("Giriş")], { headingStyles: [style] })).headingStyles).toEqual([]);
  });
  it("Öz ve Kaynakça başlığının kendi biçimi", () => {
    const plan = planFor(samer, doc([h("Öz"), h("Giriş"), h("Kaynakça")]));
    expect(plan.paras.map((x) => [x.patch.size ?? 11, x.patch.first ?? 0])).toEqual([[11, 0], [12, 19.85], [12, 0]]);
  });
  it("asılı dipnot: metin girintisi ve negatif ilk satır", () => {
    expect(planFor(samer, doc([h("Giriş")])).note).toMatchObject({ font: "Book Antiqua", first: -8.5, align: "Justified" });
  });
  it("yatay sayfa kendi düzeninde kalır; Milel'de kâğıt boyutuna dokunulmaz", () => {
    const land = { ...A4, width: 841.9, height: 595.3 };
    expect(planFor(samer, doc([h("Giriş")], { sections: [A4, land] })).sections.map((s) => s.index)).toEqual([0]);
    expect(planFor(milel, doc([h("Giriş")], { sections: [{ ...A4, width: 482, height: 709 }] })).sections).toEqual([]);
  });
  it("atıf stili: yalnız dergi kabul etmiyorsa", () => {
    expect(planFor(vanid, doc([], { style: "apa" })).style).toBe("isnad-dipnotlu");
    expect(planFor(vanid, doc([])).style).toBeNull();
  });
  it("Word'ün okuyamadığı fark sayılmaz, elle yapılacak yazılır", () => {
    const d = doc([h("Giriş")], { sections: null, noteStyle: null, notes: null, headingStyles: null, textStyles: null });
    const plan = planFor(samer, d);
    expect(plan.differences.some((x) => x.group === "sayfa" || x.group === "dipnot")).toBe(false);
    expect(texts(d, samer)).toMatch(/üst 2, alt 2, sol 2, sağ 2 cm[\s\S]*Book Antiqua 10 punto/);
  });
});

describe("uzunluk ve bölümler", () => {
  const w = (n: number) => Array.from({ length: n }, (_, i) => `k${i}`).join(" ");
  it("öz ve anahtar kelime sınırları", () => {
    expect(texts(doc([p(`Öz: ${w(200)}`), p("Anahtar Kelimeler: a, b, c, d")]))).toMatch(/Öz: 200 kelime; dergi 250–500[\s\S]*Anahtar Kelimeler: 4 tane; dergi en az 5/);
    expect(texts(doc([p(`Öz: ${w(250)}`), p("Anahtar Kelimeler: a, b, c, d, e")]))).not.toMatch(/Öz: |Kelimeler: \d/);
  });
  it("sayım derginin kapsamına göre: hepsi, geniş özetsiz, yalnız metin", () => {
    const d = doc([p(`Öz: ${w(100)}`), h("Giriş"), p(w(1000)), h("Kaynakça"), p(w(50)), h("Extended Abstract"), p(w(300))], { noteText: w(400) });
    expect(texts(d, cuid)).toContain("Uzunluk: 1.855 kelime"); // Öz: + Giriş + Kaynakça + Extended Abstract sözcükleri
    expect(texts(d, vanid)).toContain("Uzunluk: 1.553 kelime");
    expect(texts(d, milel)).toContain("Uzunluk: 1.001 kelime");
  });
  it("eksik bölüm ve başlık stili bildirilir", () => {
    expect(texts(doc([h("Giriş"), p("x")]))).toContain("Bulunamayan bölüm: Öz, Anahtar Kelimeler, Abstract, Keywords, Extended Abstract (geniş özet), Sonuç, Beyanname, Kaynakça.");
    expect(texts(doc([h("Giriş")]), samer)).toContain("başlık stilli 1 paragraf");
  });
  it("noktalama kelime sayılmaz", () => expect(countWords("bir – iki / « üç »")).toBe(3));
  it("10.000 paragraf bir saniyenin altında", () => {
    const paras = [h("Giriş"), ...Array.from({ length: 10000 }, () => p(w(80)))];
    const t = performance.now();
    planFor(cuid, doc(paras));
    const ms = performance.now() - t;
    console.log(`planFor 10.000 paragraf: ${ms.toFixed(0)} ms`);
    expect(ms).toBeLessThan(1000);
  });
});

describe("dergi değişince önceki derginin ölçüsü kalmaz", () => {
  const a = { ...vanid, id: "a", body: { font: "Cambria", size: 12, line: 1.5, before: 6, after: 6, first: 1.25, justify: true }, bibliography: { font: "Cambria", size: 11, after: 12 } } as typeof vanid;
  const b = { ...vanid, id: "b", body: { font: "Times New Roman", size: 11 }, bibliography: undefined } as typeof vanid;
  const before = doc([h("Giriş"), p("bir"), p("iki"), p("üç", { after: 0 }), h("Kaynakça"), p("Eser.", { after: 4 })]);
  const base = layoutBase(before);
  it("ilk hâli bölüm bölüm, en yaygın değerle okunur", () => {
    expect(base.body).toMatchObject({ font: "Calibri", size: 11, line: 1, before: 0, after: 8, first: 0 });
    expect(base.bibliography).toMatchObject({ after: 4 });
    // Kaydı olmayan, Künye stilleri takılı belge: okunan ölçü önceki derginindir, ilk hâl sayılmaz.
    expect(layoutBase(doc([h("Giriş"), p("bir", { style: "Künye Ana Metin" })]))).toEqual({});
  });
  it("yeni derginin söylemediği, eskisinin yazdığı ölçü ilk hâline döner; hiçbirinin yazmadığına dokunulmaz", () => {
    const r = withoutEarlier(b, () => a, base);
    expect(r.body).toEqual({ line: 1, before: 0, after: 8, first: 0, justify: false, font: "Times New Roman", size: 11 });
    expect(r.bibliography).toEqual({ font: "Calibri", size: 11, after: 4 });
    const now = doc([h("Giriş"), p("bir", { font: "Cambria", size: 12, line: 18, before: 6, after: 6, first: 35.45, left: 3, align: "Justified" })]);
    expect(planFor(r, now).paras.find((x) => x.index === 1)!.patch).toEqual({ font: "Times New Roman", size: 11, line: 12, before: 0, after: 8, first: 0, align: "Left" });
  });
  it("aynı dergi, bilinmeyen dergi ya da kaydı olmayan belgede kural değişmez", () => {
    expect(withoutEarlier(b, () => undefined, base)).toBe(b);
    expect(withoutEarlier(b, () => b, base)).toBe(b);
    expect(withoutEarlier(b, () => a, undefined)).toBe(b);
  });
  it("yalnız Normal isteyen dergide Künye stilli paragraf Normal'e döner", () => {
    const only = JOURNALS.find((j) => j.noHeadingStyles)!;
    const d = doc([h("Giriş"), p("metin", { style: "Künye Ana Metin" }), p("öbür", { style: "Normal" })], { textStyles: [] });
    expect(planFor(only, d).unstyled).toEqual([{ index: 1, group: "metin" }]);
    expect(planFor(vanid, d).unstyled).toEqual([]);
  });
});
