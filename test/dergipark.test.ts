import { describe, expect, it } from "vitest";
import { dergiparkRecord, reviewCards, reviewCitation, type ReviewCard } from "../src/catalog/sources/dergipark.js";
import { isTheologyCode, mayBeTurkish } from "../src/catalog/model.js";

const pick = (t: string) => {
  const c = reviewCitation(t);
  return c && [c.authors, c.title, c.publisher ?? null, c.place ?? null, c.date ?? null, c.edition ?? null, c.numPages ?? null, c.roles.map(r => `${r.role}:${r.name}`)];
};

describe("DergiPark kitap tanıtımları", () => {
  it("virgüllü künye başlığını okur", () => {
    expect(pick("Sabri Erturhan, Fıkhî Açıdan Zina ve Cezası, Hikmetevi Yayınları, 1. Baskı, İstanbul 2021, 222 s."))
      .toEqual([["Sabri Erturhan"], "Fıkhî Açıdan Zina ve Cezası", "Hikmetevi Yayınları", "İstanbul", "2021", "1", "222", []]);
    expect(pick("Mahmut SAMAR, İslamî Finans Ürünlerinde Akitlerin Birleştirilmesi, Hikmetevi Yayınları İstanbul 2019, 366 s."))
      .toEqual([["Mahmut SAMAR"], "İslamî Finans Ürünlerinde Akitlerin Birleştirilmesi", "Hikmetevi Yayınları", "İstanbul", "2019", null, "366", []]);
    expect(pick("Hacı Yunus Apaydın, Fıkhın Kaynakları (Nass ve İctihad), 1. Baskı, Ay Yayıncılık, 2017 Ankara, 168 sayfa."))
      .toEqual([["Hacı Yunus Apaydın"], "Fıkhın Kaynakları (Nass ve İctihad)", "Ay Yayıncılık", "Ankara", "2017", "1", "168", []]);
  });

  it("yer: yayınevi, yıl biçimini ve rolleri okur", () => {
    expect(pick("Ahmed HASSAN, İslam Hukukunun Doğuşu ve Gelişimi, çev. Ali Hakan Çavuşoğlu, Hüseyin Esen, İstanbul: İz Yayıncılık, 1999, 248 s."))
      .toEqual([["Ahmed HASSAN"], "İslam Hukukunun Doğuşu ve Gelişimi", "İz Yayıncılık", "İstanbul", "1999", null, "248", ["translator:Ali Hakan Çavuşoğlu", "translator:Hüseyin Esen"]]);
    expect(pick("Beroje, Sahip. Sünnet İnkârcılığı Bizi Nereye Götürür? İstanbul: Ensar Neşriyat, 2020. 199 Sayfa, ISBN: 9786257320016"))
      .toEqual([["Sahip Beroje"], "Sünnet İnkârcılığı Bizi Nereye Götürür?", "Ensar Neşriyat", "İstanbul", "2020", null, "199", []]);
    expect(reviewCitation("Beroje, Sahip. Sünnet İnkârcılığı Bizi Nereye Götürür? İstanbul: Ensar Neşriyat, 2020. 199 Sayfa, ISBN: 9786257320016")?.isbn).toEqual(["9786257320016"]);
    expect(pick("Afîfüddin Tilimsânî’nin İlâhî İsimler Nazariyesi, Orkhan Musakhanov (İstanbul: Litera Yayıncılık, 2018) s. 349. ISBN: 978-605-2023-33-4"))
      .toEqual([["Orkhan Musakhanov"], "Afîfüddin Tilimsânî’nin İlâhî İsimler Nazariyesi", "Litera Yayıncılık", "İstanbul", "2018", null, "349", []]);
    expect(pick("el-Cevâhirü’l-Mükellele fi’l-Ahbâri’l-Müselsele, Yazar: Şemseddin Es-Sehâvî, Tahkik: Dr. Kemal Abdü’l-Fettâh Fettûh (Katar: Dâru’l-Fethi’d-Dirâsâti ve’n-Neşr, 2011)"))
      .toEqual([["Şemseddin Es-Sehâvî"], "el-Cevâhirü’l-Mükellele fi’l-Ahbâri’l-Müselsele", "Dâru’l-Fethi’d-Dirâsâti ve’n-Neşr", "Katar", "2011", null, null, ["muhakkik:Kemal Abdü’l-Fettâh Fettûh"]]);
  });

  it("büyük harfli ve noktalı başlıkları okur", () => {
    expect(pick("JOHN R. SEARLE, ZİHİN: KISA BİR GİRİŞ (ÇEV. DENİZ SARAÇ), ALBARAKA YAYINLARI, İSTANBUL 2021, 292 SAYFA."))
      .toEqual([["JOHN R. SEARLE"], "ZİHİN: KISA BİR GİRİŞ", "ALBARAKA YAYINLARI", "İSTANBUL", "2021", null, "292", ["translator:DENİZ SARAÇ"]]);
    expect(pick("AMİNE VEDÛD MUHSİN. KUR'ÂN ve KADIN. Çev. NAZİFE ŞİŞMAN. İSTANBUL: İZ YAYINCILIK, 2000, 167 SAYFA."))
      .toEqual([["AMİNE VEDÛD MUHSİN"], "KUR'ÂN ve KADIN", "İZ YAYINCILIK", "İSTANBUL", "2000", null, "167", ["translator:NAZİFE ŞİŞMAN"]]);
    expect(pick("SÜLEYMAN SIDAL, NEDEN FELSEFE YAPARIZ, ANTALYA: OTORİTE YAYINLARI, 2021, 3. BASKI, 304 SAYFA.")?.[5]).toBe("3");
  });

  it("künye olmayan ya da yerleştirilemeyen başlığı almaz", () => {
    expect(reviewCitation("P. Wilhelm Schmidt (1868-1954) üzerine biyografik bir deneme")).toBeNull();
    expect(reviewCitation("Abdurrahman Haçkalı, İslam Hukuk Tarihinde Gayeci İçtihat Metodunun Gelişimii Etüt Yayınları, İstanbul 2004,172 s.")).toBeNull();
    // Unlabelled names after the title are not taken as part of it.
    expect(pick("Fazlurrahman, İslam, Prof. Dr. Mehmet Dağ, Prof. Dr. Mehmet Aydın, Ankara Okulu Yayınları, Ankara 2014, 368 s.")?.[1]).toBe("İslam");
    expect(pick("Wael B. Hallaq, İmkânsız Devlet, Babil Kitap, Çevirmen: Aziz Hikmet, 1. Baskı, 2019, 316 s.")?.[3]).not.toBe("Çevirmen");
  });

  it("OAI kaydından tanıtımı seçer ve ilahiyat kanıtlı kayıt kurar", () => {
    const record = (title: string, keywords: string) => `<record><header><identifier>oai:dergipark.org.tr:article/1150893</identifier></header><metadata><oai_dc:dc>
      <dc:title xml:lang="tr-TR"><![CDATA[${title}]]></dc:title><dc:creator><![CDATA[Çiftci, Adem]]></dc:creator>
      <dc:subject><![CDATA[${keywords}]]></dc:subject><dc:description><![CDATA[Tanıtım metni saklanmaz.]]></dc:description><dc:date>2021-05-01</dc:date>
      <dc:identifier>https://dergipark.org.tr/en/pub/ihad/article/1150893</dc:identifier><dc:source><![CDATA[İslam Hukuku Araştırmaları Dergisi No. 38 ]]></dc:source>
      <dc:language>tr</dc:language></oai_dc:dc></metadata></record>`;
    const xml = record("Sabri Erturhan, Fıkhî Açıdan Zina ve Cezası, Hikmetevi Yayınları, 1. Baskı, İstanbul 2021, 222 s.", "İslam Hukuku,Kitap İncelemesi,Sabri Erturhan")
      + record("Osmanlı Mahkemesinde Fetvanın Etkisi", "Fetva,Mahkeme");
    const cards = reviewCards(xml, "ihad");
    expect(cards).toHaveLength(1);
    expect(JSON.stringify(cards[0])).not.toContain("Tanıtım metni");
    const r = dergiparkRecord(cards[0] as ReviewCard, "{}")!;
    const value = (f: string) => r.fields.filter(x => x.field === f).map(x => x.value);
    expect(value("title")).toEqual(["Fıkhî Açıdan Zina ve Cezası"]);
    expect(value("publisher")).toEqual(["Hikmetevi Yayınları"]);
    expect(value("subject").some(isTheologyCode)).toBe(true);
    expect(value("note")[0]).toContain("Çiftci, Adem, İslam Hukuku Araştırmaları Dergisi No. 38 (2021), https://dergipark.org.tr/en/pub/ihad/article/1150893");
    expect(r.creators.map(c => [c.creator.creatorType, c.creator.lastName])).toEqual([["author", "Erturhan"]]);
    expect(mayBeTurkish(r)).toBe(true);
  });
});

describe("elle doğrulanmış tanıtım künyeleri", () => {
  it("her alan tanıtımı gösterir ve ilahiyat kanıtı taşır", async () => {
    const { reviewed } = await import("../src/catalog/sources/files.js");
    const out = [];
    for await (const r of reviewed("data/catalog/tanitim/elle.jsonl")) out.push(r);
    expect(out.length).toBeGreaterThan(0);
    for (const r of out) {
      expect(r.fields.every(f => f.path)).toBe(true);
      expect(r.fields.some(f => f.field === "subject" && isTheologyCode(f.value))).toBe(true);
    }
    expect(out[0]!.fields.find(f => f.field === "title")?.value).toBe("Temel Fıkıh Bilgileri");
  });
});
