import { describe, expect, it } from "vitest";
import { type CatalogTitle, type TitleRecord, buildTitles, checkTitles, diaStyle, isWorkEntry, recordTitles, worksInText } from "../src/core/eseradi.js";
import type { DiaEntry } from "../src/core/builtin.js";

const e = (n: number, t: string, d: string): DiaEntry => ({ n, t, d }) as DiaEntry;
const DIA = [
  e(1, "Keşfü’z-Zunûn", "Kâtib Çelebi’nin (ö. 1067/1657) bibliyografik eseri."),
  e(2, "el-Hidâye", "Burhâneddin el-Mergīnânî’nin (ö. 593/1197) Hanefî fıkhına dair eseri."),
  e(3, "el-Burhân", "İmâmü’l-Haremeyn el-Cüveynî’nin (ö. 478/1085) fıkıh usulüne dair eseri. Bu maddenin yazımı güncellenmektedir."),
  e(4, "Bidâyetü’l-Müctehid", "İbn Rüşd’ün (ö. 595/1198) karşılaştırmalı fıkıh alanındaki eseri."),
  e(5, "Mi‘yârü’l-İlm", "Gazzâlî’nin (ö. 505/1111) mantığa dair eseri."),
  e(6, "Gāyetü’l-Merâm", "Seyfeddin el-Âmidî’nin (ö. 631/1233) kelâm ilmine dair eseri."),
  e(7, "Hüsrev Paşa Türbesi", "İstanbul’da yapılmış Mimar Sinan eseri türbe."),
  e(8, "Güdük Minare", "Konya’da XIII. yüzyıla ait bir Selçuklu eseri."),
  e(9, "Kur’an", "İslâm dininin kutsal kitabı."),
  e(10, "Râmiz", "(ö. 1202/1788) Tarih ve tezkire yazarı, şair."),
  e(11, "Zeyil", "Eksiklerini gidermek amacıyla yazılan eser türü."),
  e(12, "Edebiyat Dersleri", "Bir müellifin edebiyata dair eseri."),
];
const rec = (key: string, title: string, cited = true, short?: string): TitleRecord => ({ key, title, cited, ...(short ? { short } : {}) });
const check = (text: string, records: TitleRecord[] = [], kept: string[] = []) => checkTitles(text, buildTitles(DIA, records), kept);
const fixes = (text: string, records: TitleRecord[] = []) => check(text, records).findings.map((f) => [f.from, f.options[0]!.text, f.doubt ?? ""]);

describe("kitap adları", () => {
  it("DİA'da yalnız eser maddeleri kitap adıdır", () => {
    expect(DIA.filter(isWorkEntry).map((x) => x.n)).toEqual([1, 2, 3, 4, 5, 6, 12]);
  });
  it("yanlış yazılışı bulur, eki korur", () => {
    expect(fixes("Müellif Keşfüz-zunun adlı eserinde, sonra Keşfü'z-Zunun'da ve Bidayetül Müçtehid’in başında söyler.")).toEqual([
      ["Keşfüz-zunun", "Keşfü’z-zunûn", ""],
      ["Keşfü'z-Zunun'da", "Keşfü'z-Zunûn'da", ""],
      ["Bidayetül Müçtehid’in", "Bidâyetü’l-Müctehid’in", ""],
    ]);
  });
  it("doğru yazılmış ada, büyük-küçük harfe, kesme biçimine ve ā/â farkına dokunmaz", () => {
    expect(fixes("Keşfü’z-zunûn, Keşfü'z-Zunûn, Mi'yârü'l-ilm, Gâyetü’l-merâm, el-Hidâye, KEŞFÜ’Z-ZUNÛN.")).toEqual([]);
  });
  it("çeviri yazılı ada dokunmaz", () => {
    expect(fixes("Keşfü’ẓ-ẓunūn ve Miʿyârü’l-ʿilm.").map((x) => x[0])).not.toContain("Keşfü’ẓ-ẓunūn");
  });
  it("harf-i tarifli ve tarifsiz yazım", () => {
    expect(fixes("Burada el-Hidaye’de geçer. Mergīnânî’nin Hidaye’sinde de geçer.")).toEqual([
      ["el-Hidaye’de", "el-Hidâye’de", ""],
      ["Hidaye’sinde", "Hidâye’sinde", "soz"],
    ]);
  });
  it("kişi adı ve sıradan kelime kitap sayılmaz", () => {
    expect(fixes("Burhan geldi. Doktor Burhan ile hidaye konuşuldu; allahın hidayeti.")).toEqual([]);
    expect(fixes("Ahmed el-Burhan bunu söyledi.")).toEqual([["el-Burhan", "el-Burhân", "ad"]]);
  });
  it("nisbe, iki ayrı kelime ve en üstünlük sözü kitap adı değildir", () => {
    const r = [rec("K1", "el-Vasît"), rec("K2", "eş-Şâmil"), rec("K3", "el-İ‘tibâr")];
    expect(fixes("Ebû Bekir el-Vâsıtî bunu Şam ile Kahire’nin en itibarlı âlimine söyledi.", r)).toEqual([]);
    expect(fixes("Bunu el Vasit’te söyledi.", r).map((x) => x[1])).toEqual(["el-Vasît’te"]);
  });
  it("yalnız kitap adı seçilip sorulunca tek kelime ve küçük harf de tanınır", () => {
    const ask = (t: string) => checkTitles(t, buildTitles(DIA, []), [], "dia", true);
    expect(ask("hidaye ").findings.map((f) => [f.from, f.options[0]!.text, f.doubt])).toEqual([["hidaye", "Hidâye", undefined]]);
    expect(ask("Hidâye").forms.map((f) => f.surface)).toEqual(["Hidâye"]);
    expect(ask("bu hidaye bahsi").findings).toEqual([]);
  });
  it("daha uzun bir adın parçası alınmaz", () => {
    expect(fixes("Şerhu’l-Hidaye okundu; el-Hidaye-i kebir de.")).toEqual([]);
  });
  it("Türkçe söz öbeği ancak kitap olduğu belliyse kesindir", () => {
    const r = [rec("K1", "Fıkıh Dersleri Kılavuzu")];
    expect(fixes("fıkıh dersleri kilavuzu gerekir.", r)).toEqual([]);
    expect(fixes("Eski Fıkıh Dersleri Kilavuzu okundu.", r)).toEqual([["Fıkıh Dersleri Kilavuzu", "Fıkıh Dersleri Kılavuzu", "soz"]]);
    expect(fixes("Yazarın Fıkıh Dersleri Kilavuzu adlı kitabı.", r)[0]![2]).toBe("");
  });
  it("DİA'nın yazılışı kayıttan önce gelir; ikisi de seçenektir", () => {
    const r = [rec("K1", "Keşfü’z-zünûn: An esâmi’l-kütüb")];
    const f = check("Bu bilgi Keşfüz zunun’da var.", r).findings[0]!;
    expect(f.options.map((o) => [o.text, o.source])).toEqual([["Keşfü’z-zunûn’da", "dia"], ["Keşfü’z-zünûn’da", "atif"]]);
    // Kayda uyan ama DİA'dan farklı ad: işaretsiz bildirilir. DİA'ya uyan ad bildirilmez.
    expect(fixes("Bu bilgi Keşfü’z-Zünûn’da var.", r)).toEqual([["Keşfü’z-Zünûn’da", "Keşfü’z-Zunûn’da", "kaynakca"]]);
    expect(fixes("Bu bilgi Keşfü’z-Zunûn’da var.", r)).toEqual([]);
    expect(recordTitles(r, buildTitles(DIA, r))).toEqual([{ key: "K1", title: "Keşfü’z-zünûn", dia: "Keşfü’z-Zunûn" }]);
  });
  it("çeviri yazılı ad DİA usulüne çevrilir", () => {
    expect(["Keşfü’ẓ-ẓunûn", "Câmiʿu’l-beyân", "eş-Şeḳāʾiḳu’n-nuʿmâniyye", "Ġâyetü’l-merâm", "Ṭabaḳâtü’l-ʿulemâʾ", "el-Muvaṭṭaʾ", "el-Lümaʿ", "Kitâbü’s̱-S̱iḳāt", "Muʿcemü’l-üdebâʾ", "el-Mesʾele"].map(diaStyle))
      .toEqual(["Keşfü’z-zunûn", "Câmiu’l-beyân", "eş-Şekāiku’n-nu‘mâniyye", "Gāyetü’l-merâm", "Tabakātü’l-ulemâ", "el-Muvatta’", "el-Lüma‘", "Kitâbü’s-Sikāt", "Mu‘cemü’l-üdebâ", "el-Mes’ele"]);
  });
  it("şahıs maddesinin tanımındaki eserler", () => {
    expect(worksInText("Ebû Amr Halîfe b. Hayyât (ö. 240/854-55) Ṭabaḳātü’r-ruvât ve et-Târîḫ adlı eserleriyle tanınan hadis hâfızı.")).toEqual(["Ṭabaḳātü’r-ruvât", "et-Târîḫ"]);
    expect(worksInText("Ebû Muhammed Abdullāh b. Muhammed b. Umeyr el-Medînî el-Belevî Sîretü Aḥmed b. Ṭolûn adlı eseriyle tanınan tarihçi.")).toEqual(["Sîretü Aḥmed b. Ṭolûn"]);
    expect(worksInText("Zemahşerî’nin Muḳaddimetü’l-edeb adlı eserinin tercümesi.")).toEqual(["Muḳaddimetü’l-edeb"]);
    expect(worksInText("(ö. 310/923) Câmiʿu’l-beyân ve Târîḫu’l-ümem ve’l-mülûk adlı eserleriyle tanınan müfessir.")).toEqual(["Câmiʿu’l-beyân", "Târîḫu’l-ümem ve’l-mülûk"]);
    expect(worksInText("Dört temel hadis kitabının birincisi olan el-Kâfî’nin müellifi.")).toEqual(["el-Kâfî"]);
    expect(worksInText("Yemen’de Bi’riberehût adlı ünlü mağaranın bulunduğu vadi. Ahmed ve Hasan adlı üç oğlu.")).toEqual([]);
  });
  describe("Şamile kataloğu", () => {
    const CAT: CatalogTitle[] = [
      ["Keşfü’ẓ-ẓunûn ʿan esâmi’l-kütüb ve’l-fünûn", "Kâtib Çelebi", 0, 1],
      ["Fetḥu’l-bârî bi-şerḥi’l-Buḫârî (yazma)", "İbn Hacer el-Askalânî", 0, 1],
      ["Tefsîrü’ṭ-Ṭaberî: Câmiʿu’l-beyân", "Taberî, Muhammed b. Cerîr", 0, 1],
      ["el-Hidâye fî şerḥi Bidâyeti’l-mübtedî", "Mergīnânî, Burhâneddin", 0, 1],
      ["el-Hidâye ilâ evhâmi’l-Kifâye", "İsnevî", 0, 1],
    ];
    const cat = (text: string, prefer: "dia" | "samile" = "dia") => checkTitles(text, buildTitles(DIA, [], CAT), [], prefer).findings.map((f) => [f.from, ...f.options.map((o) => `${o.text}${o.full ? "*" : ""}`), f.doubt ?? ""]);
    it("DİA'da olmayan ad DİA usulüyle önerilir, uzun adın başı da tanınır", () => {
      expect(cat("İbn Hacer Fethul-bari’de anlatır; Camiul-Beyan’da da vardır.")).toEqual([
        ["Fethul-bari’de", "Fethu’l-bârî’de", "Fethu’l-bârî bi-şerhi’l-Buhârî’de*", ""],
        ["Camiul-Beyan’da", "Câmiu’l-Beyân’da", ""],
      ]);
    });
    it("DİA'nın adı ilk, Şamile'nin tam adı ikinci seçenektir; başka müellifin aynı adlı eseri karışmaz", () => {
      expect(cat("Bunu Keşfüz-zunun’da yazar.")).toEqual([["Keşfüz-zunun’da", "Keşfü’z-zunûn’da", "Keşfü’z-zunûn an esâmi’l-kütüb ve’l-fünûn’da*", ""]]);
      expect(cat("Bunu el-Hidaye’de yazar.")).toEqual([["el-Hidaye’de", "el-Hidâye’de", "el-Hidâye fî şerhi Bidâyeti’l-mübtedî’de*", ""]]);
    });
    it("Şamile esas alınırsa tam ad önce gelir, doğru yazılmış kısa ad da işaretsiz sunulur", () => {
      expect(cat("Bunu Keşfü’z-zunûn’da yazar.", "samile")).toEqual([["Keşfü’z-zunûn’da", "Keşfü’z-zunûn an esâmi’l-kütüb ve’l-fünûn’da*", "kisa"]]);
      expect(cat("Bunu Keşfü’z-zunûn an esâmi’l-kütüb ve’l-fünûn’da yazar.", "samile")).toEqual([]);
    });
  });
  it("kısa başlık da aranır", () => {
    expect(fixes("Orada el-Muhezzeb’e bakılır.", [rec("K1", "el-Mühezzeb fî fıkhi’l-İmâm", true, "el-Mühezzeb")])).toEqual([["el-Muhezzeb’e", "el-Mühezzeb’e", ""]]);
  });
  it("alıntı içindeki ad işaretsizdir; yalnız adı saran tırnak alıntı değildir", () => {
    expect(fixes("Şöyle der: “Bunu Keşfüz-zunun içinde gördüm ve yazdım.”")[0]![2]).toBe("tirnak");
    expect(fixes("Eserin adı “Keşfüz-zunun” idi.")[0]![2]).toBe("");
  });
  it("büyük harfli başlıkta büyük harf korunur; ayrıntılı yazım işaretsizdir", () => {
    expect(fixes("KEŞFÜ’Z-ZUNUN")[0]![1]).toBe("KEŞFÜ’Z-ZUNÛN");
    expect(fixes("Orada Bidâyetü’l-Müc‘tehid var.")[0]![2]).toBe("ayrinti");
  });
  it("italik aranacak biçimler: ek ayrı, süren ad ve tek kelime dışarıda; bırakılan ad hiç sayılmaz", () => {
    const t = "Bk. el-Hidâye’de ve el-Hidâye’de; el-Burhân fî Ulûmi’l-Kur’ân; Mergīnânî’nin Hidâye’si; Keşfü’z-zunûn.";
    expect(check(t).forms.map((f) => [f.full, f.surface, f.count])).toEqual([["el-Hidâye’de", "el-Hidâye", 2], ["Keşfü’z-zunûn", "Keşfü’z-zunûn", 1]]);
    const kept = check(t).forms[0]!.key;
    expect(check(t, [], [kept]).forms.map((f) => f.full)).toEqual(["Keşfü’z-zunûn"]);
  });
});
