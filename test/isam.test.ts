import { describe, expect, it } from "vitest";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isamCards, isamDate, isamFile, isamListUrl, isamFilters, isamRecord, isamTotal, ISAM_THEOLOGY, ISLAMIC_LAW_TITLE } from "../src/catalog/sources/isam.js";
import { isTheologyCode } from "../src/catalog/model.js";

const card = (demirbas: string, statement: string, heading: string, imprint: string, physical: string, isbn: string, sinif: string) => `
<div class='card mb-3 kutu ' data-recordid='1${demirbas}' data-demirbas="${demirbas}" data-eseradi="${statement}" data-birliktelik="">
 <div class='card-body'><div class='d-flex'><div class='gorsel liste mr-2'><a href='#'><img src="x.jpg" alt='${isbn}' class='img-fluid' /></a></div>
 <div class='orta w-100 pl-2' > <h2 class='text-primary mb-0'><a href='#'>${statement}</a></h2>
 <!--<div class=''>${heading}</div>--> <div class=''>${imprint}<br/>${physical}</div> <div class='mb-2'></div></div><!--orta--></div></div>
 <div class='card-footer'><div class='kutuphane'><span><span>Bölüm</span> <b>GENEL</b></span><span><span>Sınıflama yer bilgisi</span> <b>${sinif}</b></span><span><span>Demirbaş</span> <b>${demirbas}</b></span></div></div>
</div>`;

const PAGE = `<html>Bulunan <b>:</b> <span>84.160</span> Adet` +
  card("130526", "Fıkıh usûlü / Mehmet Erdoğan ; haz. Ali Kaya ve Veli Demir", "Erdoğan, Mehmet", "İstanbul : Rağbet Yayınları, 2014", "[22], 486 s. ; 24 cm.", "9786054999999", "297.5 ERD.F 2014") +
  card("000187N", "el-Muvâfakât / Şâtıbî ; çev. Mehmet Erdoğan", "Şâtıbî, İbrâhim b. Mûsâ, 1388", "İstanbul : İz Yayıncılık ; Ankara : TDV Yayınları, [1990]", "618, 10 s. ; 24 cm.", "", "297.51 ŞAT.M 1990") +
  `</html>`;

describe("ISAM Kütüphanesi (Yordam liste sayfası)", () => {
  it("liste kartlarını künye alanlarına ayırır", () => {
    expect(isamTotal(PAGE)).toBe(84160);
    const cards = isamCards(PAGE, "q", 3);
    expect(cards.map(c => [c.demirbas, c.heading, c.imprint, c.physical, c.isbn, c.classification])).toEqual([
      ["130526", "Erdoğan, Mehmet", "İstanbul : Rağbet Yayınları, 2014", "[22], 486 s. ; 24 cm.", "9786054999999", "297.5 ERD.F 2014"],
      ["000187N", "Şâtıbî, İbrâhim b. Mûsâ, 1388", "İstanbul : İz Yayıncılık ; Ankara : TDV Yayınları, [1990]", "618, 10 s. ; 24 cm.", "", "297.51 ŞAT.M 1990"],
    ]);
  });

  it("kaydı kanıt yollarıyla RecordInput'a çevirir; rolleri yalnız sorumluluk bildiriminden alır", () => {
    const [a, b] = isamCards(PAGE, "q", 3).map(c => isamRecord(c, "{}"));
    const f = (r: typeof a) => Object.fromEntries(r!.fields.map(x => [x.field, x.value]));
    expect(f(a)).toMatchObject({ title: "Fıkıh usûlü", place: "İstanbul", publisher: "Rağbet Yayınları", date: "2014", numPages: "486", ISBN: "9786054999999", subject: "isam:297.5 ERD.F 2014" });
    expect(a!.creators.map(c => [c.creator.creatorType, c.creator.lastName, c.creator.firstName])).toEqual([
      ["author", "Erdoğan", "Mehmet"], ["hazirlayan", "Kaya", "Ali"], ["hazirlayan", "Demir", "Veli"]]);
    expect(f(b)).toMatchObject({ place: "İstanbul", publisher: "İz Yayıncılık ; TDV Yayınları", otherPlaces: "Ankara", date: "[1990]", numPages: "618" });
    expect(b!.creators.map(c => [c.creator.creatorType, c.creator.lastName, c.creator.firstName])).toEqual([
      ["author", "Şâtıbî", "İbrâhim b. Mûsâ"], ["translator", "Erdoğan", "Mehmet"]]);
    expect(b!.url).toBe("https://katalog.isam.org.tr/?p=1&dil=0&alan=kunyeDemirbasKN_txt&q=000187N");
    expect(isTheologyCode("isam:297.51 ŞAT.M 1990")).toBe(true);
    expect(isTheologyCode("isam:301.36 ASL.B 2004")).toBe(false);
  });

  it("'yay. haz.:' rolünü hazırlayan sayar, '[ve öte.]' gibi notları ad saymaz", () => {
    const [c] = isamCards(card("088572", "10. Milli Mevlana Kongresi / yay. haz.: Haşim Karpuz... [ve öte.]", "", "Konya : Selçuk Üniversitesi, 2003", "2. c. (IX, 185, [15] s.) ; 24 cm.", "9754481644", "297.7 MİL.M 2003"), "q", 1);
    const r = isamRecord(c!, "{}");
    expect(r.creators.map(x => [x.creator.creatorType, x.creator.lastName, x.creator.firstName])).toEqual([["hazirlayan", "Karpuz", "Haşim"]]);
    expect(r.fields.find(f => f.field === "numPages")?.value).toBe("185");
  });

  it("nesebiyle yazılmış uzun klasik adı (b. ...) atmaz, beşten uzun başka ifadeyi ad saymaz", () => {
    const creators = (statement: string) => isamRecord(isamCards(card("10", statement, "", "Riyad : Dâru'l-Hicre, 1990", "300 s.", "", "297.15 DİH.T 1990"), "q", 1)[0]!, "{}")
      .creators.map(x => [x.creator.creatorType, x.creator.lastName, x.creator.firstName]);
    expect(creators("Târîhu ehli'l-hadîs / Ahmed b. Muhammed ed-Dihlevi; thk.: Ali b. Hasen b. Ali b. Abdilhamid el-Halebi el-Eseri"))
      .toContainEqual(["muhakkik", "el-Eseri", "Ali b. Hasen b. Ali b. Abdilhamid el-Halebi"]);
    expect(creators("Bir kitap / Ali Kaya; thk.: Türkiye Diyanet Vakfı İslam Araştırmaları Merkezi Heyeti").map(c => c[0])).not.toContain("muhakkik");
  });

  it("ana girişte soyadı olarak yazılan nisbe ad kısmının sonunda tekrarlanırsa düşer", () => {
    const creators = (heading: string) => isamRecord(isamCards(card("9", "Şemail-i şerif / Ebû Îsâ Muhammed b. Îsâ b. Sevre et-Tirmizî Tirmizî", heading,
      "İstanbul : İz, 2001", "200 s.", "", "297.12 TİR.Ş 2001"), "q", 1)[0]!, "{}").creators.map(x => [x.creator.lastName, x.creator.firstName]);
    expect(creators("Tirmizî, Ebû Îsâ Muhammed b. Îsâ b. Sevre et-Tirmizî, 279/892")).toEqual([["Tirmizî", "Ebû Îsâ Muhammed b. Îsâ b. Sevre"]]);
    // Another nisba at the end is part of the name and stays.
    expect(creators("Tirmizî, Ebû Îsâ Muhammed b. Îsâ b. Sevre es-Sülemî, 279/892")).toEqual([["Tirmizî", "Ebû Îsâ Muhammed b. Îsâ b. Sevre es-Sülemî"]]);
  });

  it("'trc.:' mütercimi ve 'yay.haz.:' hazırlayanı rolleriyle alır", () => {
    const [c] = isamCards(card("1", "Ayet ve hadislerle İslami hayat / İzzeddin Belik; trc.: İbrahim Cücük, Vecdi Akyüz; yay.haz.: Mehmet Erdoğan", "", "İstanbul : Ensar, 2010", "500 s. ; 24 cm.", "", "297 BEL.A 2010"), "q", 1);
    const r = isamRecord(c!, "{}");
    expect(r.creators.map(x => [x.creator.creatorType, x.creator.lastName])).toEqual([["translator", "Cücük"], ["translator", "Akyüz"], ["hazirlayan", "Erdoğan"]]);
  });

  it("'tahkîk', 'terceme', 'bask. haz.', 'yayıma hazırlayan', 'çeviri', 'mütercimi', 'edit.', 'haz.lar' yazımlarını tanır; 'terceme ve şerheden' tahmin edilmez", () => {
    const roles = (statement: string) => isamRecord(isamCards(card("8", statement, "", "İstanbul : İz, 2001", "200 s.", "", "297 X"), "q", 1)[0]!, "{}")
      .creators.map(x => [x.creator.creatorType, x.creator.lastName]);
    expect(roles("Kitab / Ebû Bekir; tahkîk: Mehmet Taha Boyalık")).toEqual([["muhakkik", "Boyalık"]]);
    expect(roles("Kitab / Ebû Bekir; terceme: Ali Kaya; bask. haz.: Veysel Karaköse")).toEqual([["translator", "Kaya"], ["hazirlayan", "Karaköse"]]);
    expect(roles("Kitab / Ebû Bekir; yayıma hazırlayan: Turhan Yörükan")).toEqual([["hazirlayan", "Yörükan"]]);
    expect(roles("Kitab / Ebû Bekir; terceme ve şerheden: Haydar Hatipoğlu")).toEqual([]);
    expect(roles("Kitab / Ebû Bekir; çeviri: Ali Kaya; mütercimi: Veli Can; edit.: Ayşe Ak; haz.lar: Ömer Er")).toEqual([["translator", "Kaya"], ["translator", "Can"], ["editor", "Ak"], ["hazirlayan", "Er"]]);
  });

  it("yabancı dildeki editör ve çevirmen yazımlarını tanır; dizi editörünü ve çift rolü tahmin etmez", () => {
    const roles = (statement: string) => isamRecord(isamCards(card("8", statement, "", "Leiden : Brill, 2001", "200 s.", "", "297 X"), "q", 1)[0]!, "{}")
      .creators.map(x => [x.creator.creatorType, x.creator.lastName]);
    expect(roles("Kitab / herausgegeben von: Fritz Meier")).toEqual([["editor", "Meier"]]);
    expect(roles("Kitab / editors: John Smith and Ann Lee")).toEqual([["editor", "Smith"], ["editor", "Lee"]]);
    expect(roles("Kitab / general editor: Ali Kaya")).toEqual([["editor", "Kaya"]]);
    expect(roles("Kitab / traduit par: Jean Dupont; ta'rib: Ahmed Emin")).toEqual([["translator", "Dupont"], ["translator", "Emin"]]);
    expect(roles("Kitab / Hans Küng, übersetzt von: Karl Weber")).toEqual([["translator", "Weber"]]);
    expect(roles("Kitab / series editors: John Smith")).toEqual([]);
    expect(roles("Kitab / translated and annotated by: John Smith")).toEqual([]);
    expect(roles("Kitab / dirâse ve tahkîk: Abdülmuhsin Yûnus")).toEqual([["muhakkik", "Yûnus"]]);
    expect(roles("Kitab / dirase ve tahkik: Seyyid Bağçivan")).toEqual([["muhakkik", "Bağçivan"]]);
    expect(roles("Kitab / hakkakahu ve alleka aleyh: Ahmed İnâye")).toEqual([["muhakkik", "İnâye"]]);
    expect(roles("Kitab / tashih ve tahkik: Muhammed Fıki")).toEqual([["muhakkik", "Fıki"]]);
    expect(roles("Kitab / işrâf: Halit Eren; i'dâd li'n-neşr: Sadık Ünay")).toEqual([["hazirlayan", "Ünay"]]);
    expect(roles("Kitab / i'dad: Tayyar Altıkulaç")).toEqual([["hazirlayan", "Altıkulaç"]]);
    expect(roles("Kitab / prepared by: Douglas Charing")).toEqual([["hazirlayan", "Charing"]]);
    expect(roles("Kitab / compiled by: Nazar Mohammad")).toEqual([["editor", "Mohammad"]]);
    expect(roles("Kitab / tertib: Muhammed Sindî; tashih: Ali Bihbehani; cem': Yüsrî Muhammed")).toEqual([]);
  });

  it("virgülle bağlı rol cümlelerini ayırır, ortak yazarı yalnız ana girişle birlikte alır, belirsiz rolü tahmin etmez", () => {
    const rec = (statement: string, heading: string) =>
      isamRecord(isamCards(card("9", statement, heading, "İstanbul : İz, 2001", "200 s.", "", "297 X"), "q", 1)[0]!, "{}")
        .creators.map(x => [x.creator.creatorType, x.creator.lastName]);
    expect(rec("İslam'da insan hakları / Marcel A. Boisard, Fransızcadan çeviren: D. Ahsen Batur", "Boisard, Marcel A."))
      .toEqual([["author", "Boisard"], ["translator", "Batur"]]);
    expect(rec("Din eğitimi / Ahmet Kurucan, Zühtü Mercan", "Kurucan, Ahmet")).toEqual([["author", "Kurucan"], ["author", "Mercan"]]);
    expect(rec("Risale / Kâsım Turhan, Eseri neşreden: Mehmet Kılıç; Türkçesi: Ali Can", "Turhan, Kâsım"))
      .toEqual([["author", "Turhan"], ["nasir", "Kılıç"], ["translator", "Can"]]);
    expect(rec("Dinler / der. ve çev.: Ömer Mahir Alper; red. Hakkı Ak", "")).toEqual([]);
    expect(rec("Kitab / Bahaullah", "")).toEqual([]);
    expect(rec("Camiü'd-düvel / Ahmed Dede Müneccimbaşı, metin, notlar ve çev.: Ahmed Ağırakça", "Müneccimbaşı, Ahmed Dede")).toEqual([["author", "Müneccimbaşı"]]);
    expect(rec("el-Hulâsa / İbn Hacer ; neşr.: Abdülmu'ti Emin Kal'aci", "İbn Hacer")).toEqual([["author", "Hacer"], ["nasir", "Kal'aci"]]);
  });

  it("kesme işaretli başlığı kesmez, ana girişteki hicrî/miladî tarihi ve 'sdl.' rolünü tanır", () => {
    const [c] = isamCards(card("045110", "Atatürk'ün hazırlattığı hutbeler / İsmail Hakkı İzmirli; sdl.: Fahri Unan", "İzmirli, İsmail Hakkı, 1366/1946", "Ankara : Türkiye Diyanet Vakfı, 1995", "XLIX, 293 s.", "975389189X", "291 İZM.C 1995"), "q", 1);
    expect(c!.v).toBe(2);
    const r = isamRecord(c!, "{}");
    expect(r.fields.find(f => f.field === "title")?.value).toBe("Atatürk'ün hazırlattığı hutbeler");
    expect(r.creators.map(x => [x.creator.creatorType, x.creator.lastName, x.creator.firstName]))
      .toEqual([["author", "İzmirli", "İsmail Hakkı"], ["sadelestiren", "Unan", "Fahri"]]);
  });

  it("aynı demirbaşın yeni sürüm kartını eski (kesik) karta tercih eder", async () => {
    const file = join(mkdtempSync(join(tmpdir(), "isam-")), "din.jsonl");
    const base = { query: "q", page: 1, recordId: "1", demirbas: "025266", heading: "Üçok, Bahriye", imprint: "İstanbul : Cem, 1993", physical: "270 s.", isbn: "", classification: "297" };
    writeFileSync(file, [{ ...base, statement: "Atatürk" }, { ...base, v: 2, statement: "Atatürk'ün dini / Bahriye Üçok" }].map(c => JSON.stringify(c)).join("\n") + "\n");
    const out = [];
    for await (const r of isamFile(file)) out.push(r.fields.find(f => f.field === "title")?.value);
    expect(out).toEqual(["Atatürk'ün dini"]);
  });

  it("kartta kalan çift kodlanmış HTML karakterlerini çözer", () => {
    const stored = { ...isamCards(card("8", "x / y", "", "İstanbul : Fecr Yayınevi, 1995", "200 s.", "", "297 X"), "q", 1)[0]!,
      statement: "&ldquo;İslam gerçeği&rdquo; kitabı üzerine : Ren&eacute; Gu&eacute;non&lrm; / Ali Can", imprint: "Paris : &Eacute;ditions, 1995" };
    const fields = isamRecord(stored, "{}").fields;
    expect(fields.find(f => f.field === "title")?.value).toBe("“İslam gerçeği” kitabı üzerine: René Guénon");
    expect(fields.find(f => f.field === "place")?.value).toBe("Paris");
    expect(fields.find(f => f.field === "publisher")?.value).toBe("Éditions");
  });

  it("hukuk sınıfındaki İslam hukuku kitabını başlığıyla ilahiyat sayar; genel hukuk kitabını saymaz", () => {
    const subjects = (statement: string, cls: string) => isamRecord(isamCards(card("7", statement, "", "İstanbul : Rağbet Yayınları, 2008", "200 s.", "", cls), "q", 1)[0]!, "{}")
      .fields.filter(f => f.field === "subject").map(f => f.value);
    const theology = (statement: string, cls: string) => subjects(statement, cls).some(isTheologyCode);
    expect(subjects("İslam ceza hukuku etrafındaki tartışmalar / Sabri Erturhan", "347.22 ERT.İ 2008"))
      .toEqual(["isam:347.22 ERT.İ 2008", "isam-islam-hukuku:347.22 ERT.İ 2008", "isam-islam-sinif:347.22 ERT.İ 2008"]);
    expect(theology("İslâm hukukunda içtima / Sabri Erturhan", "347.22 ERT.İ 2003")).toBe(true);
    expect(theology("Mecelle-i Ahkâm-ı Adliyye / haz. Ali Can", "346.01 MEC")).toBe(true);
    expect(theology("Türk ceza hukuku genel hükümler / Ali Can", "345.01 CAN.T")).toBe(false);
    expect(theology("Şerif Mardin'in hukuk anlayışı / Ali Can", "340.1 CAN.Ş")).toBe(false);
    expect(theology("Edebü'l-kadı / Hassâf", "347.22 HAS.E 2010")).toBe(true);
    expect(theology("Faizsiz finans / Ali Can", "332.8297 CAN.F 2015")).toBe(true);
    expect(theology("Siyaset ve devlet / Ali Can", "320.297 CAN.S 2001")).toBe(true);
    expect(theology("Medeni usul / Ali Can", "347.21 CAN.M 2001")).toBe(false);
    expect(theology("Kamu maliyesi / Ali Can", "336.2971 CAN.K")).toBe(false);
    // Religious sciences outside 2xx (user decision, 12 December 2026): İslam felsefesi and din eğitimi.
    expect(theology("Aklın hazzı / Ali Can", "181.2 CAN.A 2004")).toBe(true);
    expect(theology("Din eğitimi / Ali Can", "377.8 CAN.D 2014")).toBe(true);
    expect(theology("İmam-Hatip liseleri / Ali Can", "377.8956 CAN.İ 1995")).toBe(true);
    expect(theology("Mantık / Ali Can", "160 CAN.M 2001")).toBe(false);
    expect(theology("Yunan felsefesi / Ali Can", "182 CAN.Y 2001")).toBe(false);
    expect(theology("Meslek eğitimi / Ali Can", "377.6 CAN.M 2001")).toBe(false);
    expect(ISLAMIC_LAW_TITLE.test("Fıkıh usulü")).toBe(true);
    expect(ISLAMIC_LAW_TITLE.test("Fıkra kitabı")).toBe(false);
    expect(isamFilters(undefined, "3")).toEqual(['kunyeAnaTurKN_str:"0100"', 'kunyeSiniflamaHarf_str:"3"']);
    expect(isamListUrl(isamFilters(undefined, "3"), 2, 50, "islam hukuku")).toContain("q=islam%20hukuku&fq[]=");
  });

  it("din sınıfındaki kitap listesini 50'şer kayıtla ister", () => {
    expect(isamListUrl(isamFilters("tur"), 1)).toContain("&fq[]=qDil_strs%3A%22tur%22&gorunum=liste");
    expect(() => isamFilters("tur\" OR x")).toThrow();
    expect(isamFilters("-tur,-ota")).toEqual([...ISAM_THEOLOGY, '-qDil_strs:"tur"', '-qDil_strs:"ota"']);
    expect(() => isamFilters("ara,-tur")).toThrow();
    expect(isamListUrl(ISAM_THEOLOGY, 7)).toBe("https://katalog.isam.org.tr/?p=1&dil=0&q=*&fq[]=kunyeAnaTurKN_str%3A%220100%22&fq[]=kunyeSiniflamaHarf_str%3A%222%22&gorunum=liste&adet=50&sno=7");
  });

  it("köşeli parantezli toplantı adını başlıktan ayırır", () => {
    const base = { query: "q", page: 1, recordId: "1", demirbas: "1", heading: "", imprint: "Ankara : Fecr Yayınları, 2009", physical: "520 s.", isbn: "", classification: "297.1" };
    const r = isamRecord({ ...base, v: 2, statement: "XI. Kur'an Sempozyumu [Kur'an Sempozyumu (XI : 2008 : Samsun)] / yay. haz.: Ali Kaya" }, "");
    const f = (n: string) => r.fields.filter(x => x.field === n).map(x => x.value);
    expect(f("title")).toEqual(["XI. Kur'an Sempozyumu"]);
    expect(f("meetingName")).toEqual(["Kur'an Sempozyumu (XI : 2008 : Samsun)"]);
    const s = isamRecord({ ...base, v: 2, statement: "Eserleri [Bekir Karlığa bütün eserleri ; 14] / Bekir Karlığa" }, "");
    expect(s.fields.find(x => x.field === "title")?.value).toBe("Eserleri [Bekir Karlığa bütün eserleri ; 14]");
    expect(s.fields.some(x => x.field === "meetingName")).toBe(false);
  });

  it("ciltli setin cilt numarasını alır, sayfa sayısına karıştırmaz", () => {
    const base = { query: "q", page: 1, recordId: "1", demirbas: "1", heading: "", imprint: "Ankara : TDV, 2009", isbn: "", classification: "297.1", v: 2, statement: "Tefsir" };
    const f = (physical: string, n: string) => isamRecord({ ...base, physical }, "").fields.find(x => x.field === n)?.value;
    expect(f("2. c. (IX, 185, [15] s.) ; 24 cm.", "volume")).toBe("2");
    expect(f("2. c. (IX, 185, [15] s.) ; 24 cm.", "numPages")).toBe("185");
    expect(f("16. c. (12 s.) ; 24 cm.", "numPages")).toBe("12");
    expect(f("[1. c.] (547 s.) ; 20 cm.", "volume")).toBe("1");
    expect(f("1-3. c. (1104 s.) ; 24 cm.", "volume")).toBe("1-3");
    expect(f("3. c’de 5. c. (416 s.) ; 24 cm.", "volume")).toBeUndefined();
    expect(f("2. c. 2. kısım (435-888 s.) ; 24 cm.", "volume")).toBeUndefined();
    expect(f("240 s. ; 24 cm.", "volume")).toBeUndefined();
  });

  it("ana girişteki tarih eklerini ve parantezli lakapları addan ayıklar", () => {
    const base = { query: "q", page: 1, recordId: "1", demirbas: "1", imprint: "İstanbul : İz, 2000", physical: "200 s.", isbn: "", classification: "297.7", v: 2, statement: "Kitap" };
    const head = (heading: string) => isamRecord({ ...base, heading }, "").creators[0]?.creator;
    expect(head("Ahmed Bican, 870/1466'dan sonra")).toMatchObject({ lastName: "Ahmed Bican", firstName: "" });
    expect(head("Nesimi, 820/1417 ?")).toMatchObject({ lastName: "Nesimi", firstName: "" });
    expect(head("Ali, Ebü'l-Hasan Ali b. Ebî Talib, 40/661")).toMatchObject({ lastName: "Ali", firstName: "Ebü'l-Hasan Ali b. Ebî Talib" });
    expect(head("Mustafa Kabuli Efendi, (Rifai), 1828")).toMatchObject({ lastName: "Mustafa Kabuli Efendi", firstName: "" });
    expect(head("Sayılır, Şakir, (Hacı)")).toMatchObject({ lastName: "Sayılır", firstName: "Şakir" });
    expect(head("Akyavaş, Ahmet Ragıp, 1890-1969, (Akyavaş, A. Ragıp)")).toMatchObject({ lastName: "Akyavaş", firstName: "Ahmet Ragıp" });
    expect(head("Ebu Mihnef, Lut b. Yahya, 157/773-74")).toMatchObject({ lastName: "Ebu Mihnef", firstName: "Lut b. Yahya" });
    expect(head("İbn İsa, İlyas b. İsa, 902/1496-967/1560")).toMatchObject({ firstName: "İlyas b. İsa" });
    expect(head("Öğütçü, Abdülkadir Kemali, 1889–1949")).toMatchObject({ firstName: "Abdülkadir Kemali" });
    expect(head("Ratzinger, Joseph, (Pope Benedict XVI (Papa XVI. Benedikt))")).toMatchObject({ lastName: "Ratzinger", firstName: "Joseph" });
    expect(head("Köksal, M. Asım, 1913-1998")).toMatchObject({ lastName: "Köksal", firstName: "M. Asım" });
  });

  it("'[t.y.]' tarih yok işaretini yayınevinden ayırır", () => {
    const base = { query: "q", page: 1, recordId: "1", demirbas: "1", heading: "", physical: "200 s.", isbn: "", classification: "297.7", v: 2, statement: "Kitap" };
    const r = isamRecord({ ...base, imprint: "İstanbul : Hikmet Neşriyat, [t.y.]" }, "");
    expect(r.fields.find(f => f.field === "publisher")?.value).toBe("Hikmet Neşriyat");
    expect(r.fields.some(f => f.field === "date")).toBe(false);
  });
});

describe("ISAM künye tarihi", () => {
  it("boşlukla ayrılmış miladi/hicrî çifti eğik çizgiyle yazar, ISBN'i tarih saymaz", () => {
    expect(isamDate("2022 1443")).toBe("2022/1443");
    expect(isamDate("1343 1925")).toBe("1343/1925");
    expect(isamDate("1995 1416")).toBe("1995/1416");
    expect(isamDate("1993 1996")).toBe("1993 1996");
    expect(isamDate("1339 1341")).toBe("1339 1341");
    expect(isamDate("2018/1439/1397")).toBe("2018/1439/1397");
    expect(isamDate("[1982]")).toBe("[1982]");
    expect(isamDate("2004")).toBe("2004");
    expect(isamDate("2021/ 1442")).toBe("2021/1442");
    expect(isamDate("1964 - 1965")).toBe("1964-1965");
    expect(isamDate("978-625-6123-52-6")).toBe("");
    expect(isamDate("")).toBe("");
  });
});
