import { describe, expect, it } from "vitest";
import { JOURNALS } from "../src/core/dergiler.js";
import { FRONT, type Insertion, fieldsOf, fillLine, fillPageLines, frontStatus, ownWords, planInsertions, samePageLine } from "../src/core/dergigiris.js";
import { type ParaInfo, planFor, readParts, target } from "../src/core/dergiprofil.js";

const p = (text: string, more: Partial<ParaInfo> = {}): ParaInfo => ({ text, level: 0, align: "Left", font: "Calibri", size: 11, bold: false, line: 12, before: 0, after: 8, first: 0, left: 0, right: 0, ...more });
const h = (text: string) => p(text, { level: 1 });
const written = (ins: readonly Insertion[], paras: readonly ParaInfo[]): ParaInfo[] => {
  const out: ParaInfo[] = [];
  for (let i = 0; i <= paras.length; i++) {
    for (const x of ins.filter((y) => y.before === i)) for (const l of x.lines) out.push(p(l.text, { bold: false, before: 0, after: 0, ...target({ ...l, justify: false }), align: l.center ? "Centered" : l.justify ? "Justified" : "Left" } as Partial<ParaInfo>));
    if (paras[i]) out.push(paras[i]!);
  }
  return out;
};
const all = (id: string) => new Set(FRONT[id]!.parts.map((x) => x.id));

describe("derginin giriş sayfası", () => {
  it("her dergi için var; gönderdiği bölümler tanınır ve derginin kendi kurallarıyla çelişmez", () => {
    for (const j of JOURNALS) {
      const f = FRONT[j.id];
      if (!f) {
        // Ilahiyat Studies: sayfası giriş bölümlerini anlatmıyor; Spiritual Psychology: İngilizce, başlık sayfası ayrı dosya.
        expect(["is", "spiritualpc"], j.id).toContain(j.id);
        continue;
      }
      const base = [h("Giriş"), p("metin"), h("Sonuç"), p("metin"), h("Kaynakça"), p("Eser.")];
      const paras = written(planInsertions(f, base, all(j.id), {}), base);
      const parts = readParts(paras);
      for (const part of f.parts) if (part.section) expect(parts.found.has(part.section), `${j.id} ${part.section}`).toBe(true);
      expect((j.required ?? []).filter((s) => !parts.found.has(s)), j.id).toEqual([]);
      const plan = planFor(j, { paras, sections: null, noteStyle: null, noteText: null, notes: null, headingStyles: null, textStyles: null, style: "isnad-dipnotlu" });
      expect(plan.differences.filter((d) => d.group === "oz"), j.id).toEqual([]);
      const heads = plan.paras.filter((x) => x.group === "baslik" && !base.includes(paras[x.index]!)).map((x) => paras[x.index]!.text);
      expect(heads, j.id).toEqual([]);
      expect(frontStatus(f, paras).filter((s) => s.part.section && !s.present)).toEqual([]);
    }
  });
  it("yazar bilgisi istemeyen dergide yazar alanı yoktur", () => {
    expect(fieldsOf(FRONT.cuid!)).toEqual(["baslik", "baslikEn"]);
    expect(fieldsOf(FRONT.samer!)).toEqual(["baslik", "baslikEn"]);
    expect(fieldsOf(FRONT.vanid!)).toContain("orcid");
  });
  it("iki başlığı üstte isteyen dergide başlıklar yazardan önce gelir; önce İngilizce öz isteyende sıra odur", () => {
    const ids = (id: string) => FRONT[id]!.parts.map((x) => x.id);
    expect(ids("beuifd").slice(0, 5)).toEqual(["kapak", "kapakEn", "yazar", "oz", "anahtar"]);
    expect(ids("amailad")).toEqual(["kapak", "kapakEn", "yazar", "abstract", "keywords", "oz", "anahtar"]);
    expect(ids("hadith").slice(0, 4)).toEqual(["kapakEn", "abstract", "keywords", "kapak"]);
    expect(FRONT.firatilahiyat!.parts.find((x) => x.id === "yazar")!.later).toBe(true);
  });
  it("sayfa numarası istemeyen dergide üst yazıya numara konmaz", () => {
    for (const id of ["yaduitmed", "ydoguilaf"]) expect(JSON.stringify(FRONT[id]!.pageLines), id).not.toContain("{sayfa}");
  });
  it("boş alan köşeli parantezle kalır", () => {
    expect(fillLine("{yazar} | {orcid}", { yazar: " Ali Veli " })).toBe("Ali Veli | [ORCID]");
    expect(fillLine("https://orcid.org/{orcid}", { orcid: "https://orcid.org/0000-0000-0000-0000" })).toBe("https://orcid.org/0000-0000-0000-0000");
    expect(fillLine("{baslik}", { baslik: "$& denemesi" })).toBe("$& denemesi");
  });
  it("var olan bölümler korunur, eksikler aralarına derginin sırasıyla girer", () => {
    const paras = [p("Makalemin Adı", { bold: true }), h("Öz"), p("öz metni"), h("Giriş"), p("metin"), h("Kaynakça"), p("Eser.")];
    const f = FRONT.vanid!;
    const status = frontStatus(f, paras);
    expect(status.filter((s) => s.present).map((s) => s.part.id)).toEqual(["oz"]);
    const chosen = new Set(status.filter((s) => !s.present && s.part.id !== "yazar").map((s) => s.part.id));
    const texts = written(planInsertions(f, paras, chosen, {}), paras).map((x) => x.text);
    expect(texts.slice(0, 5)).toEqual(["Makalemin Adı", "Öz", "öz metni", "Anahtar Kelimeler: [ilki bilim dalı olmak üzere 5 kelime]", "[Makale başlığı (İngilizce)]"]);
    expect(texts.indexOf("Beyanname")).toBeLessThan(texts.indexOf("Kaynakça"));
    expect(texts.indexOf("Beyanname")).toBeGreaterThan(texts.indexOf("metin"));
    expect(texts.at(-2)).toBe("Extended Abstract");
    for (const x of paras) expect(texts).toContain(x.text);
  });
  it("öz ve abstract metni kendi stilinde; başlık ve makale adı değil", () => {
    const lines = planInsertions(FRONT.cuid!, [h("Giriş")], new Set(["abstract", "oz"]), {}).flatMap((x) => x.lines);
    expect(lines.map((l) => l.style ?? "")).toEqual(["", "", "abstract", "", "", "oz"]);
  });
  it("bölümü tanınmayan belgede hepsi en başa eklenir", () => {
    const ins = planInsertions(FRONT.cuid!, [p("düz metin")], new Set(["kapak", "abstract", "oz"]), {});
    expect(ins.map((x) => x.before)).toEqual([0]);
  });
});

describe("üst yazı ve eklenen girişin geri alınması", () => {
  it("alanlar dolar, sayfa numarasının yeri kalır", () => {
    const lines = fillPageLines(FRONT.takrir!, { baslik: "Kıyas" });
    expect(lines.find((l) => l.pages === "all")!.text).toBe("Kıyas • {sayfa}");
    expect(lines.find((l) => l.pages === "even")!.text).toBe("{sayfa} • [Makale başlığı (İngilizce)]");
    expect(fillPageLines(FRONT.cuid!, {})).toEqual([]);
  });
  it("üst yazı eklenmesin diyen dergide üst yazı yoktur", () => {
    for (const id of ["vanid", "hid", "bilimname", "atebe", "ihad", "ijisef", "uluid", "omuifd"]) expect(FRONT[id]!.pageLines ?? [], id).toEqual([]);
  });
  it("kullanıcının yazdığı ya da değiştirdiği paragraf ayrılır; boş ve aynı kalan Künye'nindir", () => {
    const block = { texts: ["Öz", "[Öz: 250 kelime]", "Etik Beyan"] };
    expect(ownWords(["Öz", "[Öz: 250  kelime]\r", "", "\f", "Bu makale kısadır.", "Etik Beyan\u0007"], block)).toEqual([false, false, false, false, true, false]);
  });
  it("değiştirilmemiş üst yazı tanınır", () => {
    expect(samePageLine("Kıyas • 12", "Kıyas • {sayfa}")).toBe(true);
    expect(samePageLine("12 • Kıyas", "{sayfa} • Kıyas")).toBe(true);
    expect(samePageLine("7", "{sayfa}")).toBe(true);
    expect(samePageLine("Kıyas ve İstihsan • 12", "Kıyas • {sayfa}")).toBe(false);
    expect(samePageLine("Benim yazım", "Eskiyeni")).toBe(false);
  });
  it("dergiler Türk alfabesine göre sıralı", () => {
    const names = JOURNALS.map((j) => j.name);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "tr", { sensitivity: "base" })));
  });
});
