/**
 * Adım 3 denetim listesi (İSNAD 2, dipnotlu): ilk ve sonraki atıf, a.mlf.,
 * aynı müellifin farklı eserleri, çok ciltli eserler, bir dipnotta birden
 * fazla kaynak, açıklamalı dipnot, roller, yazma eser ve varak, hicrî/milâdî
 * tarih, eksik künye, kaynakça sıralaması; serbest künyede klasik adlar ve
 * kısa atıflar. Kayıtlar yapaydır; biçimler kılavuzun kalıplarıdır
 * (s. 65-67, 68-111).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { emptyState, planRefresh, putCitation } from "../src/core/docstate.js";
import { Renderer, sortForm } from "../src/core/engine.js";
import { parseReference } from "../src/core/freetext.js";
import { htmlToText } from "../src/core/html.js";
import type { CiteRef } from "../src/core/types.js";
import type { Creator, Item } from "../src/core/zotero.js";

const styles = new URL("../data/styles/", import.meta.url);
const locales = (l: string) => {
  try {
    return readFileSync(new URL(`locales-${l}.xml`, styles), "utf8");
  } catch {
    return undefined;
  }
};
let n = 0;
const mk = (itemType: string, fields: Record<string, string>, creators: Creator[]): Item => ({ key: `CHK${++n}`, itemType, fields, creators, tags: [], collections: [], relations: [], notes: [], dateAdded: "", dateModified: "", source: "manual" });
const A = (lastName: string, firstName: string, creatorType = "author"): Creator => ({ creatorType, lastName, firstName });

/** Each element is one footnote: [work index, citation] pairs. */
function notes(works: Item[], seq: [number, Omit<CiteRef, "id">][][], style = "isnad-dipnotlu.csl") {
  const r = new Renderer(readFileSync(new URL(style, styles), "utf8"), locales);
  const st = emptyState();
  const map = Object.fromEntries(works.map((w) => [w.key, w]));
  seq.forEach((c, i) => putCitation(st, `c${i}`, c.map(([w, x]) => ({ id: works[w]!.key, ...x })), map));
  const plan = planRefresh(st, seq.map((_, i) => ({ id: `c${i}`, noteIndex: i + 1, text: "" })), r);
  return { notes: seq.map((_, i) => htmlToText(plan.updates.get(`c${i}`)!)), bib: (plan.bibliography?.entries ?? []).map((e) => htmlToText(e.html)) };
}

const GAZ = "Ebû Hâmid Muhammed b. Muhammed el-";
const ihya = mk("book", { title: "İhyâʾü ʿulûmi’d-dîn", shortTitle: "İhyâʾ", place: "Beyrut", publisher: "Dârü’l-Maʿrife", date: "ts.", numberOfVolumes: "4" }, [A("Gazzâlî", GAZ)]);
const mustasfa = mk("book", { title: "el-Mustaṣfâ min ʿilmi’l-uṣûl", shortTitle: "el-Mustaṣfâ", place: "Beyrut", publisher: "Dârü’l-Kütübi’l-ʿİlmiyye", date: "1413/1993" }, [A("Gazzâlî", GAZ), A("Abdüşşâfî", "Muhammed Abdüsselâm", "muhakkik")]);
const makale = mk("journalArticle", { title: "Gazzâlî’de Sebeplilik", publicationTitle: "İslâm Araştırmaları Dergisi", volume: "12", issue: "3", date: "2004", pages: "1-20" }, [A("Kaya", "Mahmut")]);

describe("ilk ve sonraki atıf, a.mlf., aynı müellifin farklı eserleri (s. 65-66)", () => {
  const out = notes([ihya, mustasfa, makale], [
    [[0, { volume: "2", locator: "45" }]],
    [[1, { locator: "1/12" }]],
    [[0, { volume: "3", locator: "12" }], [1, { locator: "13" }]],
    [[2, { locator: "5" }], [0, { locator: "2/46" }]],
    [[2, { locator: "6", prefix: "bk. " }]],
  ]);
  it("ilk atıf tam künye, çok ciltli eserde cilt/sayfa; hicrî/milâdî tarih; ts.", () => {
    expect(out.notes[0]).toBe("Ebû Hâmid Muhammed b. Muhammed el-Gazzâlî, İhyâʾü ʿulûmi’d-dîn (Beyrut: Dârü’l-Maʿrife, ts.), 2/45.");
    expect(out.notes[1]).toBe("Ebû Hâmid Muhammed b. Muhammed el-Gazzâlî, el-Mustaṣfâ min ʿilmi’l-uṣûl, thk. Muhammed Abdüsselâm Abdüşşâfî (Beyrut: Dârü’l-Kütübi’l-ʿİlmiyye, 1413/1993), 1/12.");
  });
  it("aynı dipnotta aynı müellifin ikinci eseri a.mlf.; sonraki atıfta harf-i tarifsiz soyadı ve kısa başlık", () => {
    expect(out.notes[2]).toBe("Gazzâlî, İhyâʾ, 3/12; a.mlf., el-Mustaṣfâ, 13.");
  });
  it("bir dipnotta farklı müelliflerin eserleri noktalı virgülle; a.mlf. yok", () => {
    expect(out.notes[3]).toBe("Mahmut Kaya, “Gazzâlî’de Sebeplilik”, İslâm Araştırmaları Dergisi 12/3 (2004), 5; Gazzâlî, İhyâʾ, 2/46.");
  });
  it("açıklamalı dipnotta ön ek dipnot başında büyük harfle", () => {
    expect(out.notes[4]).toBe("Bk. Kaya, “Gazzâlî’de Sebeplilik”, 6.");
  });
  it("kaynakçada cilt sayısı; aynı müellifin eserleri harf-i tarif sayılmadan sıralı (İhyâʾ, el-Mustaṣfâ)", () => {
    expect(out.bib).toEqual([
      "Gazzâlî, Ebû Hâmid Muhammed b. Muhammed. İhyâʾü ʿulûmi’d-dîn. 4 Cilt. Beyrut: Dârü’l-Maʿrife, ts.",
      "Gazzâlî, Ebû Hâmid Muhammed b. Muhammed. el-Mustaṣfâ min ʿilmi’l-uṣûl. thk. Muhammed Abdüsselâm Abdüşşâfî. Beyrut: Dârü’l-Kütübi’l-ʿİlmiyye, 1413/1993.",
      "Kaya, Mahmut. “Gazzâlî’de Sebeplilik”. İslâm Araştırmaları Dergisi 12/3 (2004), 1-20.",
    ]);
  });
});

describe("türler, roller, yazma eser, eksik künye", () => {
  const tez = mk("thesis", { title: "Mâtürîdî’de Bilgi", university: "Marmara Üniversitesi", thesisType: "Doktora Tezi", place: "İstanbul", date: "2010" }, [A("Yılmaz", "Ali")]);
  const bolum = mk("bookSection", { title: "Kelâm İlminin Doğuşu", bookTitle: "Kelâm Tarihi", place: "Ankara", publisher: "TDV", date: "2015", pages: "11-40" }, [A("Çelebi", "İlyas"), A("Kutlu", "Sönmez", "editor")]);
  const bildiri = mk("conferencePaper", { title: "Nesefî’nin Usûlü", proceedingsTitle: "Uluslararası Ebü’l-Muîn en-Nesefî Sempozyumu", place: "Kayseri", publisher: "Erciyes Ü.", date: "2014", pages: "100-120" }, [A("Demir", "Osman")]);
  const dia = mk("encyclopediaArticle", { title: "Gazzâlî", encyclopediaTitle: "Türkiye Diyanet Vakfı İslâm Ansiklopedisi", place: "Ankara", publisher: "TDV Yayınları", date: "1996", volume: "13", pages: "489-505" }, [A("Çağrıcı", "Mustafa")]);
  const yazma = mk("manuscript", { title: "Şerḥu’l-Fıkhi’l-ekber", archive: "Süleymaniye Kütüphanesi", archiveLocation: "Ayasofya", callNumber: "1234", place: "İstanbul" }, [A("Kārî", "Ali el-")]);
  const ceviri = mk("book", { title: "Dinler Tarihi", place: "İstanbul", publisher: "İz", date: "2001" }, [A("Eliade", "Mircea"), A("Kızılçeçen", "Ali", "translator")]);
  const hazirlayan = mk("book", { title: "Dîvân", place: "Ankara", publisher: "AKM", date: "1990" }, [{ creatorType: "author", name: "Fuzûlî" }, A("Tarlan", "Ali Nihad", "hazirlayan")]);
  const nesir = mk("book", { title: "Tefsîr", place: "Kahire", publisher: "y.y.", date: "1374/1955" }, [A("Taberî", "Muhammed b. Cerîr et-"), A("Şâkir", "Mahmûd Muhammed", "nasir")]);
  const eksik = mk("book", { title: "Risâle fi’t-Tasavvuf" }, [A("Kuşeyrî", "Abdülkerîm el-")]);
  const out = notes([tez, bolum, bildiri, dia, yazma, ceviri, hazirlayan, nesir, eksik], [
    [[0, { locator: "45" }]], [[1, { locator: "15" }]], [[2, { locator: "105" }]], [[3, { volume: "13", locator: "490" }]],
    [[4, { locator: "12b" }]], [[4, { locator: "13a-14b" }]], [[5, { locator: "7" }]], [[6, { locator: "8" }]], [[7, { locator: "2/3" }]], [[8, { locator: "4" }]],
    [[3, { locator: "491" }]],
  ]);
  it("tez, kitap bölümü (ed.), bildiri", () => {
    expect(out.notes[0]).toBe("Ali Yılmaz, Mâtürîdî’de Bilgi (İstanbul: Marmara Üniversitesi, Doktora Tezi, 2010), 45.");
    expect(out.notes[1]).toBe("İlyas Çelebi, “Kelâm İlminin Doğuşu”, Kelâm Tarihi, ed. Sönmez Kutlu (Ankara: TDV, 2015), 15.");
    expect(out.notes[2]).toBe("Osman Demir, “Nesefî’nin Usûlü”, Uluslararası Ebü’l-Muîn en-Nesefî Sempozyumu (Kayseri: Erciyes Ü., 2014), 105.");
  });
  it("ansiklopedi maddesinde kayıttaki cilt atıfta yeniden yazılsa da bir kez basılır (13/13/490 değil)", () => {
    expect(out.notes[3]).toBe("Mustafa Çağrıcı, “Gazzâlî”, Türkiye Diyanet Vakfı İslâm Ansiklopedisi (Ankara: TDV Yayınları, 1996), 13/490.");
    expect(out.notes[10]).toBe("Çağrıcı, “Gazzâlî”, 13/491.");
  });
  it("yazma eser: varak vr.’siz; sonraki atıfta koleksiyon ve numara", () => {
    expect(out.notes[4]).toBe("Ali el-Kārî, Şerḥu’l-Fıkhi’l-ekber (İstanbul: Süleymaniye Kütüphanesi, Ayasofya, 1234), 12b.");
    expect(out.notes[5]).toBe("Kārî, Şerḥu’l-Fıkhi’l-ekber (Ayasofya, 1234), 13a-14b.");
  });
  it("mütercim (çev.), hazırlayan (haz.), nâşir (nşr.), muhakkik (thk.)", () => {
    expect(out.notes[6]).toBe("Mircea Eliade, Dinler Tarihi, çev. Ali Kızılçeçen (İstanbul: İz, 2001), 7.");
    expect(out.notes[7]).toBe("Fuzûlî, Dîvân, haz. Ali Nihad Tarlan (Ankara: AKM, 1990), 8.");
    expect(out.notes[8]).toBe("Muhammed b. Cerîr et-Taberî, Tefsîr, nşr. Mahmûd Muhammed Şâkir (Kahire: y.y., 1374/1955), 2/3.");
  });
  it("eksik künye: b.y., y.y., ts. (uydurulmaz, kısaltmayla gösterilir)", () => {
    expect(out.notes[9]).toBe("Abdülkerîm el-Kuşeyrî, Risâle fi’t-Tasavvuf (b.y.: y.y., ts.), 4.");
    expect(out.bib).toContain("Kuşeyrî, Abdülkerîm. Risâle fi’t-Tasavvuf. b.y.: y.y., ts.");
  });
});

describe("kaynakça sıralaması", () => {
  it("Türk alfabesi; ayn/hemze işareti ve harf-i tarif sayılmaz", () => {
    const names = ["Zeki", "Çelik", "Cevdet", "Şahin", "Sevim", "İnan", "Işık", "Öz", "Oral", "Ünal", "Uysal", "ʿAbduh", "el-Ahmed"];
    const works = names.map((l) => mk("book", { title: `Eser ${l}`, place: "İstanbul", publisher: "Y", date: "2000" }, [A(l, "Ad")]));
    const { bib } = notes(works, works.map((_, i) => [[i, {}]]));
    expect(bib.map((b) => b.split(",")[0])).toEqual(["ʿAbduh", "Ahmed", "Cevdet", "Çelik", "Işık", "İnan", "Oral", "Öz", "Sevim", "Şahin", "Uysal", "Ünal", "Zeki"]);
  });
  it("sortForm", () => {
    expect(sortForm("ʿAbduh")).toBe("Abduh");
    expect(sortForm("el-Mustaṣfâ")).toBe("Mustaṣfâ");
    expect(sortForm("Kur’ân")).toBe("Kurân");
    expect(sortForm("Elçi")).toBe("Elçi");
  });
});

describe("serbest künye: klasik adlar, kısa atıflar, yazma (KI-012, KI-037)", () => {
  it("nesep ile biten ad: soyadı babanın adı değil, ilk “b.”den önceki isim; kullanıcıya sorulur", () => {
    const r = parseReference("Ebü'l-Hüseyn Müslim b. el-Haccâc, el-Câmiʿu’ṣ-ṣaḥîḥ, nşr. Muhammed Fuâd Abdülbâkī (Kahire: y.y., 1374-75/1955-56), 1/45.")!;
    expect(r.item.creators[0]).toEqual({ creatorType: "author", lastName: "Müslim", firstName: "Ebü'l-Hüseyn Müslim b. el-Haccâc" });
    expect(r.unsure.some((u) => u.includes("Müslim"))).toBe(true);
    const ali = parseReference("Ali b. Muhammed b. Ali, Kitâbü’l-Fevâid (Kahire: y.y., 1990), 5.")!;
    expect(ali.item.creators[0]).toMatchObject({ lastName: "Ali", firstName: "Ali b. Muhammed b. Ali" });
  });
  it("yalnız künye: Ebû Dâvûd tek ad", () => {
    const r = parseReference("Ebû Dâvûd, es-Sünen, nşr. Muhammed Muhyiddîn Abdülhamîd (Beyrut: el-Mektebetü’l-Asriyye, ts.), 2/45.")!;
    expect(r.item.creators[0]).toEqual({ creatorType: "author", name: "Ebû Dâvûd" });
  });
  it("nisbede harf-i tarif adın sonuna, lakaplı ad bütün", () => {
    expect(parseReference("Sa‘deddîn et-Teftâzânî, Şerḥu’l-ʿAḳāʾidi’n-Nesefiyye (Kahire: Mektebetü’l-Külliyyâti’l-Ezheriyye, 1408/1988), 43.")!.item.creators[0]).toEqual({ creatorType: "author", lastName: "Teftâzânî", firstName: "Sa‘deddîn et-" });
    expect(parseReference("Taşköprizâde Ahmed Efendi, Miftâḥu’s-saʿâde (Kahire: Dâru’l-Kütübi’l-Hadîse, 1968), 2/142.")!.item.creators[0]).toEqual({ creatorType: "author", name: "Taşköprizâde Ahmed Efendi" });
  });
  it("kısa (sonraki) atıf ve hadis kitâb atfı kayıt sayılmaz: makale uydurulmaz", () => {
    for (const s of ["Buhârî, “Îmân”, 2.", "Müslim, “Îmân”, 12 (no. 34).", "Ebû Dâvûd, “Salât”, 25.", "Kara, “Kelâm ve Felsefe”, 45."]) expect(parseReference(s), s).toBeNull();
  });
  it("müellifli yazma eser atfının sonundaki varak eserin değil, yerin bilgisidir", () => {
    const r = parseReference("Ali el-Kārî, Şerḥu’l-Fıkhi’l-ekber (İstanbul: Süleymaniye Kütüphanesi, Ayasofya, 1234), 12b.")!;
    expect(r.item.itemType).toBe("manuscript");
    expect(r.item.fields).toMatchObject({ title: "Şerḥu’l-Fıkhi’l-ekber", place: "İstanbul", archive: "Süleymaniye Kütüphanesi" });
    expect(r.item.fields.date).toBeUndefined();
  });
});

describe("ansiklopedi-web (s. 97)", () => {
  it("ilk atıfta editör yok, kaynakçada var; matbu ansiklopedide ilk atıfta var", () => {
    const web = mk("encyclopediaArticle", { title: "Isrāʾīliyyāt", encyclopediaTitle: "Encyclopaedia of Islam", edition: "3. Edisyon", url: "https://example.org/ei3", accessDate: "2019-07-13" }, [A("Lowin", "Shari L."), A("Fleet", "Kate", "editor"), A("Krämer", "Gudrun", "editor"), A("Matringe", "Denis", "editor")]);
    const matbu = mk("encyclopediaArticle", { title: "Selīm I", encyclopediaTitle: "The Encyclopaedia of Islam", place: "Leiden", publisher: "Brill", date: "1997", volume: "9", pages: "127-131" }, [A("İnalcık", "Halil"), A("Bosworth", "C. E.", "editor"), A("Donzel", "E. van", "editor"), A("Heinrichs", "W. P.", "editor")]);
    const out = notes([web, matbu], [[[0, {}]], [[1, { locator: "127" }]]]);
    expect(out.notes[0]).toBe("Shari L. Lowin, “Isrāʾīliyyāt”, Encyclopaedia of Islam (Erişim 13 Temmuz 2019).");
    expect(out.notes[1]).toContain("The Encyclopaedia of Islam, ed. C. E. Bosworth vd. (Leiden: Brill, 1997), 9/127.");
    expect(out.bib.find((b) => b.startsWith("Lowin"))).toContain("ed. Kate Fleet vd.");
  });
});

describe("metin içi (s. 139-)", () => {
  it("tarihsiz eserde ts.; günü ayı belli istatistik ve videoda tam tarih; kitap ve makalede yıl", () => {
    const sozluk = mk("dictionaryEntry", { title: "ʿabd", dictionaryTitle: "Lisânü’l-ʿArab", place: "Kahire", publisher: "Dârü’l-Maʿârif" }, [A("İbn Manzûr", "Muhammed b. Mükerrem")]);
    const istatistik = mk("report", { title: "Aylık Bankacılık Sektörü Verileri", date: "Haziran 2019", institution: "Bankacılık Düzenleme ve Denetleme Kurumu" }, [{ creatorType: "author", lastName: "BDDK", firstName: "Bankacılık Düzenleme ve Denetleme Kurumu" }]);
    const video = mk("videoRecording", { title: "Kitap Bölümüne Atıf", date: "2018-03-31", place: "YouTube", url: "https://example.org/v" }, [A("Tarakçı", "Muhammet")]);
    const kitap = mk("book", { title: "Kelâm", place: "Ankara", publisher: "TDV", date: "2018-05-02" }, [A("Yavuz", "Yusuf Şevki")]);
    const out = notes([sozluk, istatistik, video, kitap], [[[0, {}]], [[1, {}]], [[2, {}]], [[3, { locator: "4" }]]], "isnad-metinici.csl");
    expect(out.notes).toEqual(["(İbn Manzûr, ts.)", "(BDDK, Haziran 2019)", "(Tarakçı, 31 Mart 2018)", "(Yavuz, 2018, 4)"]);
  });
  it("kaynakçada e-posta bilgisi parantezsiz (s. 136)", () => {
    const eposta = mk("email", { subject: "Taslak hk.", date: "2019-09-02" }, [A("Demir", "Abdullah"), A("Kaya", "Emrah", "recipient")]);
    const { bib } = notes([eposta], [[[0, {}]]], "isnad-metinici.csl");
    expect(bib[0]).not.toContain("(");
    expect(bib[0]).toContain("Alıcı Emrah Kaya");
  });
});
