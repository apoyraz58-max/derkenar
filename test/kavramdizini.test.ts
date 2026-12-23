import { describe, expect, it } from "vitest";
import { buildCorpus, buildIndex, mixedSpellings } from "../src/core/istilah.js";
import type { DiaEntry } from "../src/core/builtin.js";
import { conceptLines, findConcepts, ownTextMask, pageList, type ConceptSegment } from "../src/core/kavramdizini.js";

const e = (n: number, t: string, d: string): DiaEntry => ({ n, t, d }) as DiaEntry;
const E = [
  e(1, "İstihsan", "Bir delil anlamında fıkıh terimi."), e(2, "Umûmü’l-Belvâ", "Kaçınılması güç durumları ifade eden fıkıh terimi."),
  e(3, "Dahîl", "Kafiye harfi anlamında edebiyat terimi. Olaylar dahil."), e(4, "Hata", "Kasıtsız fiil anlamında fıkıh terimi."),
  e(5, "Sâlih", "İyi kimse anlamında terim."), e(6, "Sâlih b. Abdullah", "(ö. 200/815) Muhaddis."),
  e(7, "Usul", "Mûsiki terimi."), e(8, "Usûl", "Fıkıh usulü anlamında terim."), e(9, "Çeşm", "Göz anlamında tasavvuf terimi."),
];
const idx = buildIndex(E);
const corpus = buildCorpus(E, idx);
const segs = (...t: string[]): ConceptSegment[] => t.map((text, at) => ({ text, at, part: "main" }));

describe("kavram dizini", () => {
  it("terimi ekiyle, tamlamayı bütün olarak bulur; yer metnin kendi yeridir", () => {
    const s = segs("İstihsanın delili ve istihsan.", "Umumül belva sebebiyle istihsan.");
    const f = findConcepts(s, idx, corpus);
    expect(f.map((c) => [c.title, c.places.length, c.segments, c.suggested])).toEqual([["İstihsan", 3, 2, true], ["Umûmü’l-Belvâ", 1, 1, true]]);
    for (const c of f) for (const p of c.places) expect(s[p.segment]!.text.slice(p.at, p.at + p.surface.length)).toBe(p.surface);
  });

  it("başka kelime ve kişi adı kavram sayılmaz; günlük kelime işaretsiz gelir", () => {
    const f = findConcepts(segs("Olaylar dahil Salih Bey geldi, hata etti."), idx, corpus);
    expect(f.map((c) => [c.title, c.suggested, c.why])).toEqual([["Hata", false, "gunluk"]]);
  });

  it("iki yazılışlı başlıkta belgedeki, tercih varsa tercih edilen yazılış alınır", () => {
    expect(findConcepts(segs("usûl ve usûl, usul"), idx, corpus)[0]!.title).toBe("Usûl");
    expect(findConcepts(segs("usûl ve usûl"), idx, corpus, { prefer: { usul: "usul" } })[0]!.title).toBe("Usul");
  });

  it("kullanıcının kavramı ve seçimi", () => {
    const f = findConcepts(segs("Hermenötiğin, hermenötik yöntem; makâsıd düşüncesi. Hata."), idx, corpus, {}, { add: ["Hermenötik", "makâsıd düşüncesi"], on: ["hata"] });
    expect(f.map((c) => [c.title, c.own, c.suggested])).toEqual([["Hata", false, true], ["Hermenötik", true, true], ["makâsıd düşüncesi", true, true]]);
    expect(findConcepts(segs("istihsan"), idx, corpus, {}, { off: ["istihsan"] })[0]!.suggested).toBe(false);
  });

  it("atıf ve kaynakça metni aynı uzunlukta örtülür", () => {
    const text = "Bk. Şâfiî, İbtâlü’l-istihsan, 12. İstihsan.";
    const masked = ownTextMask(["Şâfiî, İbtâlü’l-istihsan, 12."])(text);
    expect(masked).toHaveLength(text.length);
    expect(findConcepts(segs(masked), idx, corpus)[0]!.places).toHaveLength(1);
  });

  it("sayfalar: tekil, sıralı, üç ardışık sayfa aralık; ön sayfalar Romen", () => {
    expect(pageList([9, 3, 3, 7, 8, 12, 13])).toBe("3, 7-9, 12, 13");
    expect(pageList([2, 3, 4, 5, 6, 7], 5)).toBe("ii-iv, 1-3");
  });

  it("Türkçe alfabetik sıra, harf başlıkları; harf-i tarif sıralamada yok sayılır", () => {
    const l = conceptLines([{ title: "Şart", pages: [1] }, { title: "el-Âm", pages: [4] }, { title: "Sünnet", pages: [2] }, { title: "Çeşm", pages: [3] }, { title: "Cedel", pages: [] }]);
    expect(l.map((x) => x.text)).toEqual(["A", "El-Âm, 4", "Ç", "Çeşm, 3", "S", "Sünnet, 2", "Ş", "Şart, 1"]);
  });
});

describe("DİA'da olmayan kelimede belge içi tutarsızlık", () => {
  const mix = (t: string, own = "") => mixedSpellings(t, idx, {}, own).map((f) => `${f.from}→${f.to} ${f.count}`);
  it("çoğunluktaki yazılış önerilir; eşitlik, -i eki, ad ve DİA terimi bildirilmez", () => {
    expect(mix("umûmî umûmî umumi, Umumi")).toEqual([]);
    expect(mix("umûmî umûmî umûmî umumi, Umumi")).toEqual(["umumi→umûmî 1", "Umumi→Umûmî 1"]);
    expect(mix("müteahhir müteahhirî müteahhiri müteahhiri")).toEqual([]);
    expect(mix("Süleyman Süleyman Süleymân")).toEqual([]);
    expect(mix("istihsân istihsan istihsan")).toEqual([]);
    expect(mix("umûmî umûmî umumi", "umumi")).toEqual([]);
  });
});
