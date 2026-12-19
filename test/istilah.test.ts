// Künye Istılah (W3.05): yapay DİA maddeleriyle; kullanıcı verisi yok.
import { describe, expect, it } from "vitest";
import type { DiaEntry } from "../src/core/builtin.js";
import { buildIndex, disciplinesOf, isTermEntry, searchTerms, spellingKey, termFindings, termFromDia, termUsage } from "../src/core/istilah.js";

const e = (n: number, t: string, d: string, extra: Partial<DiaEntry> = {}): DiaEntry => ({ n, t, a: [], d, v: "1", pg: "1-2", y: "2000", ...extra });
const entries: DiaEntry[] = [
  e(1, "Usûl-i Fıkıh", "Fıkhın kaynaklarını ve bunlardan hüküm çıkarma yöntemlerini inceleyen bilim dalı."),
  e(2, "Usul", "Miras hukukunda üst soy hısımları ifade eden fıkıh terimi."),
  e(3, "İstihsan", "Kıyasın gerektirdiği hükümden daha güçlü bir delil sebebiyle vazgeçme anlamında fıkıh usulü terimi."),
  e(4, "Kelâm", "İslâm dininin ana ilkelerini konu edinen ilim."),
  e(5, "Kelâm", "Allah’a nisbet edilen sübûtî sıfatlardan biri."),
  e(6, "Bid‘at", "Şer‘î bir delile dayanmayan inanç ve davranışlar hakkında kullanılan bir terim.", { al: ["İbtidâ‘"] }),
  e(7, "Âlem", "Allah’ın dışındaki varlıkların bütünü anlamında kelâm ve felsefe terimi."),
  e(8, "Alem", "Bayrak, sancak."),
  e(9, "Kelâmî-yi Rûmî", "(ö. 1660) Münşî ve şair."),
  e(10, "Kıyas (Fıkıh)", "Bilinenden hareketle bilinmeyene ulaşmayı ifade eden mantık, fıkıh ve dil bilimi terimi."),
  e(11, "Bidâyetü’l-Müctehid", "İbn Rüşd’ün fıkıh terimlerine dair eseri."),
];
const index = buildIndex(entries);

describe("sözlük DİA'dan", () => {
  it("yalnız DİA'nın terim/ilim dediği maddeler; kişi ve eser değil", () => {
    expect(entries.filter(isTermEntry).map((x) => x.n)).toEqual([1, 2, 3, 4, 6, 7, 10]);
  });

  it("disiplin tanımdan ve başlıktan; fıkıh usulü terimi usûldür", () => {
    expect(termFromDia(entries[2]!).disciplines).toEqual(["usûl"]);
    expect(termFromDia(entries[0]!).disciplines).toContain("usûl");
    expect(termFromDia(entries[6]!).disciplines).toEqual(["kelâm", "felsefe"]);
    expect(disciplinesOf("Optik ilmi.")).toEqual([]);
  });

  it("kaynak ve kimlik DİA maddesinden; Arapça ve İngilizce uydurulmaz", () => {
    const t = termFromDia(entries[9]!);
    expect(t).toMatchObject({ id: 10, title: "Kıyas", qualifier: "Fıkıh", source: { volume: "1", pages: "1-2", year: "2000" } });
    expect(Object.keys(t)).not.toContain("arabic");
    expect(termFromDia(entries[5]!).seeAlso).toEqual(["İbtidâ‘"]);
  });

  it("aynı başlıklı farklı kavramlar ayrı kalır", () => {
    const kelam = searchTerms("kelâm", index);
    expect(kelam.map((t) => t.id)).toEqual([4]); // sıfat maddesi terim değil; ilim maddesi tek
    expect(searchTerms("usul", index).map((t) => t.id).sort()).toEqual([1, 2]);
  });
});

describe("yazım tutarlılığı", () => {
  it("anahtar düzeltme ve ayın işaretini yok sayar, ı/i ayrımını korur", () => {
    expect(spellingKey("Usûl")).toBe(spellingKey("usul"));
    expect(spellingKey("Bid‘at")).toBe("bidat");
    expect(spellingKey("kıyas")).not.toBe(spellingKey("kiyas"));
  });

  it("ekli ve kesme işaretli kullanımlarda kök sayılır", () => {
    const u = termUsage("Kelâm’ın konusu, kelâmcıların ve kelamın görüşü. Usûlün ve usulün.", index);
    expect(Object.fromEntries(u.get("kelam")!)).toEqual({ "kelâm": 2, kelam: 1 });
    expect(Object.fromEntries(u.get("usul")!)).toEqual({ "usûl": 1, usul: 1 });
  });

  it("tek yazılış DİA'da varsa önerilir; DİA aynı anahtarı farklı yazıyorsa önerilmez", () => {
    const f = termFindings("istihsân ve istihsan; Kelâm ile kelam; usûl ve usul; âlem ve alem.", index);
    const by = Object.fromEntries(f.map((x) => [x.key, x]));
    expect(by.istihsan).toMatchObject({ kind: "karisik", suggest: "istihsan", homograph: false });
    expect(by.kelam).toMatchObject({ suggest: "kelâm", homograph: false });
    expect(by.usul!.homograph).toBe(true);
    expect(by.usul!.suggest).toBeUndefined();
    expect(by.alem).toMatchObject({ homograph: true, dia: ["alem", "âlem"] });
    expect(by.alem!.suggest).toBeUndefined();
  });

  it("tek yazılış kullanan belgede bulgu yok; belge sözlüğündeki tercihten sapma bildirilir; yok sayılan atlanır", () => {
    expect(termFindings("kelâm, kelâmın, kelâmcı", index)).toEqual([]);
    const f = termFindings("usul ve usulün", index, { prefer: { usul: "usûl" } });
    expect(f).toMatchObject([{ key: "usul", kind: "tercih-disi", suggest: "usûl" }]);
    expect(termFindings("usûl ve usul", index, { ignore: ["usul"] })).toEqual([]);
  });

  it("sözlükte olmayan kelime ve uzun bileşik sayılmaz", () => {
    expect(termUsage("Kelâmîyatçılarımızdandır kelâmsız", index).get("kelam")).toEqual(new Map([["kelâm", 1]]));
    expect(termUsage("masa sandalye", index).size).toBe(0);
  });
});
