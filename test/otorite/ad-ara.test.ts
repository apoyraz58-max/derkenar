/**
 * 11H: alfabeler arası ad arama. Kamuya açık, yaygın bilinen adlar (DİA madde başlıkları ve EI3
 * yazımları) yalnız yazım örneği olarak kullanılır; kimlik, tarih ya da kaynak bilgisi içermez.
 * Şahıs kayıtları yapaydır.
 */
import { describe, expect, it } from "vitest";
import { bestMatch, findArabicName, foldScript, keysOf, matchLevel, spellingKey } from "../../src/core/otorite/ad-ara.js";
import { fromCatalog, unify } from "../../src/core/otorite/sahis.js";
import { candidatesFor } from "../../src/core/otorite/teshis.js";

const GAZALI = ["Gazzâlî", "Gazali", "Ghazali", "al-Ghazali", "al-Ghazālī", "Abū Ḥāmid al-Ghazālī", "Ebû Hâmid el-Gazzâlî"];

describe("yazım düzeyi (aynı alfabe)", () => {
  it("Gazzâlî yazımlarının hepsi birbirini bulur", () => {
    // Kısa ad her yazımda bulunur; tam ad ("Ebû Hâmid …") yalnız tam adlı yazımlarda.
    const short = GAZALI.filter((x) => !/mid/.test(x)), full = GAZALI.filter((x) => /mid/.test(x));
    for (const q of short) for (const n of GAZALI) expect([q, n, matchLevel(q, n)]).not.toContainEqual(null);
    for (const q of full) for (const n of full) expect([q, n, matchLevel(q, n)]).not.toContainEqual(null);
    for (const q of full) for (const n of short) expect(matchLevel(q, n)).toBeNull();
  });
  it("transkripsiyon farkları tek anahtara iner", () => {
    expect(spellingKey("İbn Teymiyye")).toBe(spellingKey("Ibn Taymiyya"));
    expect(spellingKey("Ibn Rushd")).toBe(spellingKey("İbn Rüşd"));
    expect(spellingKey("İbn Sînâ")).toBe(spellingKey("b. Sina"));
    expect(spellingKey("aş-Şâfiî")).toBe(spellingKey("al-Shāfiʿī"));
    expect(spellingKey("ash-Shafi'i")).toBe(spellingKey("Şâfiî"));
    expect(spellingKey("Ebû Hâmid")).toBe(spellingKey("Abū Ḥāmid"));
  });
  it("tek başına kalan ad harf-i tarif sayılmaz", () => {
    expect(spellingKey("Amr b. el-Âs")).toBe("amr b as");
  });
});

describe("iskelet düzeyi yalnız alfabeler arası", () => {
  it("Arap harfli yazım Latin yazımları aday olarak bulur", () => {
    expect(matchLevel("أبو حامد الغزالي", "Abū Ḥāmid al-Ghazālī")).toBe("iskelet");
    expect(matchLevel("الغزالي", "Ebû Hâmid el-Gazzâlî")).toBe("iskelet");
    expect(matchLevel("Gazzâlî", "أبو حامد الغزالي")).toBe("iskelet");
  });
  it("hareke, hemze, elif maksûre, Farsça harf ve yön işareti farkı tam eşleşmedir", () => {
    expect(matchLevel("الغزالي", "أَبُو حَامِدٍ الْغَزَالِيُّ")).toBe("tam");
    expect(matchLevel("غزالی", "الغزالي")).toBe("tam");
    expect(matchLevel("موسى", "موسي")).toBe("tam");
    expect(foldScript("‏الغزالي‎")).toBe("الغزالي");
    expect(foldScript("کتاب")).toBe(foldScript("كتاب"));
  });
});

describe("zor olumsuz örnekler", () => {
  it("Latin yazımlar arasında iskelet eşleşmesi kullanılmaz (Ahmed ≠ Hamîd)", () => {
    expect(matchLevel("Ahmed", "Hamîd")).toBeNull();
    expect(matchLevel("Mehmed", "Muhammed")).toBeNull();
  });
  it("kardeşler ayrılır: tam ad sorgusu yalnız doğru şahsı bulur", () => {
    expect(matchLevel("Abū Ḥāmid al-Ghazālī", "Ahmed el-Gazzâlî")).toBeNull();
    expect(matchLevel("Abū Ḥāmid al-Ghazālī", "Ebû Hâmid el-Gazzâlî")).toBe("yazim");
  });
  it("aynı nisbeli farklı şahıslar: Ebû Bekir er-Râzî sorgusu Fahreddin er-Râzî'yi bulmaz", () => {
    expect(matchLevel("Abū Bakr al-Rāzī", "Fahreddin er-Râzî")).toBeNull();
    expect(matchLevel("Abū Bakr al-Rāzī", "Ebû Bekir er-Râzî")).toBe("yazim");
  });
  it("çok kısa sorgu iskelet ya da yazım eşleşmesi üretmez", () => {
    expect(matchLevel("غز", "Gazzâlî")).toBeNull();
    expect(matchLevel("Ga", "Ghazali")).toBeNull();
  });
  it("eşleşme hiçbir zaman kayıt birleştirmez ya da aday kümesini genişletmez", () => {
    const row = (slug: string, name: string) => ({ shortName: name, fullName: "", originalName: "", deathDate: "", description: "", source: `https://islamansiklopedisi.org.tr/yapay-${slug}` });
    const a = row("a", "Ebû Hâmid el-Gazzâlî"), b = row("b", "Ahmed el-Gazzâlî"), c = row("c", "Abū Ḥāmid al-Ghazālī");
    const r = unify({ catalog: [a, b, c] });
    // Üç ayrı DİA adresi: yazımı benzese de üç ayrı kayıt kalır.
    expect(r.records.filter((p) => !p.mergedInto)).toHaveLength(3);
    // Teşhis adayları yazım anahtarıyla değil, ad anahtarının tam eşleşmesiyle bulunur.
    expect(candidatesFor("Ghazali", r.records)).toEqual([]);
    expect(bestMatch("Gazali", [fromCatalog(a)!.names[0]!.value])?.level).toBe("yazim");
  });
});

describe("Arap harfli metinde ad bulma (11H.3 pilotu)", () => {
  it("harekeli, tatvilli ve yön işaretli metinde özgün konumu verir", () => {
    const text = "قال ‏أَبُو حَامِدٍ الْغَزَالِـيُّ‏ في الإحياء، وقال غيره.";
    const [hit] = findArabicName(text, "أبو حامد الغزالي");
    expect(hit).toBeDefined();
    expect(text.slice(hit!.start, hit!.end)).toBe("أَبُو حَامِدٍ الْغَزَالِـيُّ");
  });
  it("noktalama, Latin metin ve bitişik و ekiyle çalışır; sözcük içinde bulmaz", () => {
    const text = "Bkz. «الغزالي»، والغزالي وكذلك المغزالي.";
    const hits = findArabicName(text, "الغزالي").map((h) => text.slice(h.start, h.end));
    expect(hits).toEqual(["الغزالي", "الغزالي"]);
  });
  it("Türkçe paragraf içindeki Arapça adın aralığı Word'e verilecek biçimde doğru", () => {
    const text = "Gazzâlî (‫الغزالي‬) bu konuda…";
    const [hit] = findArabicName(text, "الغزالى");
    expect(text.slice(hit!.start, hit!.end)).toBe("الغزالي");
  });
  it("metni değiştirmez ve bulunmayan adda boş döner", () => {
    const text = "ابن سينا";
    expect(findArabicName(text, "الغزالي")).toEqual([]);
    expect(text).toBe("ابن سينا");
  });
});

it("anahtarlar önceden hesaplanabilir; özgün yazım korunur", () => {
  const k = keysOf("Ebû Hâmid el-Gazzâlî");
  expect(k.value).toBe("Ebû Hâmid el-Gazzâlî");
  expect(matchLevel(keysOf("ghazali"), k)).toBe("yazim");
});

describe("yazım listesi (kart)", () => {
  it("her yazım standardı ve kaynağıyla; kaynaksız yazım kaynak almaz; tekrarlar düşer", async () => {
    const { variantsOf } = await import("../../src/core/otorite/liste.js");
    const p = fromCatalog({ shortName: "Yapay Gazzâlî", fullName: "Ebû Hâmid Yapay", originalName: "أبو حامد اليابي", deathDate: "", description: "", source: "https://islamansiklopedisi.org.tr/yapay-g" })!;
    p.names.push({ type: "en", value: "Abū Ḥāmid al-Yāpay", lang: "en", standard: "EI3" }, { type: "en", value: "Abū Ḥāmid al-Yāpay", lang: "en", standard: "EI3" });
    const v = variantsOf(p);
    expect(v.map((x) => [x.value, x.standard ?? "", x.lang ?? "", !!x.source])).toEqual([
      ["Yapay Gazzâlî", "DİA", "", true],
      ["Ebû Hâmid Yapay", "DİA", "tr", true],
      ["أبو حامد اليابي", "", "ar", true],
      ["Abū Ḥāmid al-Yāpay", "EI3", "en", false],
    ]);
  });
});
