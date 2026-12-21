import { describe, expect, it } from "vitest";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { isTheologyCode } from "../src/catalog/model.js";
import { collectPublisher, labelPairs, notBook, pageCard, publisherRecord, wooCard, PUBLISHER_SITES } from "../src/catalog/sources/publisher.js";

const field = (r: ReturnType<typeof publisherRecord>, name: string) => r.fields.filter(f => f.field === name).map(f => f.value);
const people = (r: ReturnType<typeof publisherRecord>) => r.creators.map(c => `${c.creator.creatorType}:${c.creator.firstName ?? ""} ${c.creator.lastName ?? c.creator.name}`.trim());

describe("yayınevi siteleri (yalnız künye alanları)", () => {
  it("künye bloğundaki etiketleri ayırır, fiyat ve sepet metnini almaz", () => {
    expect(labelPairs("İlk Basım Tarihi: 01.10.2020 Baskı Sayısı:1 Sayfa Sayısı: 448 ISBN: 978-625-7854-27-6 Yayınevi: Ketebe %35 indirimli 311,35 TL Sepete Ekle"))
      .toEqual({ "İlk Basım Tarihi": "01.10.2020", "Baskı Sayısı": "1", "Sayfa Sayısı": "448", ISBN: "978-625-7854-27-6", Yayınevi: "Ketebe" });
  });

  it("Baskı Tarihi etiketini alır, site altbilgisinde durur", () => {
    const l = labelPairs("ISBN: 9789752690745 Sayfa Sayısı: 496 Baskı Tarihi: Nisan - 2005 Kağıt Türü: Book Paper Sosyal Medya İletişim Adresi Esenyurt / İstanbul");
    expect(l["Sayfa Sayısı"]).toBe("496");
    expect(l["Baskı Tarihi"]).toBe("Nisan - 2005");
    expect(l["Kağıt Türü"]).toBe("Book Paper");
  });

  it("yazarı başlık yanındaki bağlantıdan alır, dil değerinin taşmasını keser", () => {
    const html = `<h1>Sünnet ve Bidat</h1><a class="writer" href="/ali-celik"><span>Ali Çelik</span></a>
      <div>Stok Kodu: 9789754731910 Sayfa Sayısı: 176 Basım Yeri: İstanbul Basım Tarihi: 1997 Dili: Türkçe Sünnet ve Bidat Ali Çelik Yorumlar (0) Yorum yaz</div>
      <div class="writer"><a href="/ali-celik">Başka Kitap Yazarı</a></div>`;
    const card = pageCard("www.beyanyayinlari.com", "https://www.beyanyayinlari.com/kitap/x", html);
    expect(card.labels.Yazar).toBe("Ali Çelik");
    expect(field(publisherRecord(card, ""), "language")).toEqual(["Türkçe"]);
  });

  it("Nesil: yazarı sayfa başlığından, KURAMER: yılı ve dili JSON-LD'den alır", () => {
    const nesil = pageCard("www.nesilyayinlari.com", "https://www.nesilyayinlari.com/merakli-yusuf",
      `<meta name="og:title" content="Meraklı Yusuf"><title>Meraklı Yusuf / Halit Ertuğrul - Nesil Yayınları</title>
       <div>ISBN: 9786051832104 Kategori: Hikaye G. Yayın Yönetmeni: Fatih Duman Editör: Şerif Ali Arslan Kapak Tasarım: Ş. Ç. Baskı Tarihi: Eylül 2020</div>`);
    expect(nesil.name).toBe("Meraklı Yusuf");
    expect(nesil.labels.Editör).toBe("Şerif Ali Arslan");
    const n = publisherRecord(nesil, "");
    expect(n.creators.map(c => `${c.creator.creatorType}:${c.creator.lastName}`)).toEqual(["author:Ertuğrul", "editor:Arslan"]);
    expect(field(n, "date")).toEqual(["2020"]);
    const kuramer = pageCard("www.kuramer.org", "https://www.kuramer.org/yayinlar/kitaplar/x",
      `<script type="application/ld+json">{"@type":"Book","name":"Kur’an ve Din","author":{"@type":"Person","name":"Ömer Faruk Harman"},"isbn":"9786059437509","datePublished":"2022-04-21","numberOfPages":252,"inLanguage":"tr"}</script><h1>Kur’an ve Din</h1>`);
    const k = publisherRecord(kuramer, "");
    expect([field(k, "date"), field(k, "language"), field(k, "numPages")]).toEqual([["2022"], ["Türkçe"], ["252"]]);
    // Without ldDate the JSON-LD date is not taken as the printing year.
    expect(field(publisherRecord({ ...kuramer, site: "www.ketebe.com" }, ""), "date")).toEqual([]);
  });

  it("Dergâh: başlık ekini atar, yazarı başlık kutusundan, sonraki baskıyı ve yılını Basım Yılı'ndan alır", () => {
    const card = pageCard("www.dergah.com.tr", "https://www.dergah.com.tr/kitaplar/tekkeler",
      `<meta name="og:title" content="Tekkeler ve Zaviyeler - Kitaplar | DERGAH YAYINLARI"><div class="title">
        Tekkeler ve Zaviyeler
        <span>Mustafa Kara</span></div><ul><li><b>Seri:</b> Tarih</li><li><b>Sayfa Sayısı:</b> 362</li><li><b>ISBN:</b> 978-975-995-440-6</li>
        <li><b>Basım Yılı:</b> Mayıs 1977 8. Baskı - Nisan 2019</li></ul>`);
    expect(card.name).toBe("Tekkeler ve Zaviyeler");
    const r = publisherRecord(card, "");
    expect([field(r, "edition"), field(r, "date"), field(r, "numPages")]).toEqual([["8"], ["2019"], ["362"]]);
    expect(r.creators.map(c => c.creator.lastName)).toEqual(["Kara"]);
  });

  it("WooCommerce ürününden künye çıkarır; açıklama metnini saklamaz", () => {
    const card = wooCard("www.ankaraokulu.com.tr", { name: "Hâkim el-Cüşemî&#8217;nin Kaynakları", permalink: "https://www.ankaraokulu.com.tr/urun/x/",
      short_description: "<p>Uzun tanıtım yazısı…</p>",
      description: "<p>Ürün No : 542<br>ISBN : 9786256746930<br>Baskı : 1. Baskı<br>Basım Yeri ve Yılı : Ankara 2026<br>Sayfa Adedi : 432<br>Dili : Türkçe<br>Yazar : Halil SARI</p>",
      categories: [{ name: "Ankara Okulu Yayınları" }, { name: "Halil SARI" }] }, PUBLISHER_SITES["www.ankaraokulu.com.tr"]!, "2026-12-04");
    expect(JSON.stringify(card)).not.toContain("tanıtım");
    const r = publisherRecord(card, "");
    expect(field(r, "title")).toEqual(["Hâkim el-Cüşemî’nin Kaynakları"]);
    expect(field(r, "ISBN")).toEqual(["9786256746930"]);
    expect(field(r, "publisher")).toEqual(["Ankara Okulu Yayınları"]);
    expect([field(r, "place"), field(r, "date"), field(r, "edition"), field(r, "numPages")]).toEqual([["Ankara"], ["2026"], ["1"], ["432"]]);
    expect(people(r)).toEqual(["author:Halil Sarı"]);
  });

  it("ürün sayfasında JSON-LD ile görünür blok ISBN'i ayrışırsa ikisini de kanıt olarak tutar", () => {
    const html = `<html><head><script type="application/ld+json">{"@type":["Product","Book"],"name":"Amerika Sen Busun","author":{"@type":"Person","name":"İsmail Kılıçarslan"},"isbn":"9786257854474","offers":{"price":"100"}}</script></head>
      <body><h1>Amerika Sen Busun</h1><div>İlk Basım Tarihi: 01.10.2020</div><div>Baskı Sayısı:1</div><div>ISBN: 978-625-7854-59-7</div><div>Yayınevi: Ketebe</div><div>Çevirmen: Maruf Toprak - Serhat Gültaş</div><span>311,35 TL</span></body></html>`;
    const card = pageCard("www.ketebe.com", "https://www.ketebe.com/amerika", html, "2026-12-04");
    expect(card.ld).not.toHaveProperty("offers");
    const r = publisherRecord(card, "");
    expect(field(r, "ISBN")).toEqual(["978-625-7854-59-7", "9786257854474"]);
    expect(field(r, "date")).toEqual(["2020"]);
    expect(people(r)).toEqual(["translator:Maruf Toprak", "translator:Serhat Gültaş", "author:İsmail Kılıçarslan"]);
  });

  it("IRCICA künye bildiriminden yer, yıl ve hazırlayanı alır; önsöz yazarını almaz", () => {
    const card = wooCard("www.ircica.org", { name: "Diya al-Ta&#8217;wil", permalink: "https://www.ircica.org/p/1",
      short_description: "<p>Prepared by Ahmed Mukhtar Adam<br>Foreword by Mahmud Erol Kılıç<br>Istanbul: IRCICA, 2025; 6 volumes<br>ISBN (set) 9789290634652</p>" },
      PUBLISHER_SITES["www.ircica.org"]!, "2026-12-04");
    const r = publisherRecord(card, "");
    expect([field(r, "place"), field(r, "date"), field(r, "publisher")]).toEqual([["Istanbul"], ["2025"], ["IRCICA"]]);
    expect(people(r)).toEqual(["hazirlayan:Ahmed Mukhtar Adam"]);
  });

  it("IRCICA bildiriminde yurt dışı baskıya Türkiye yazmaz, konferans tarihini yer saymaz", () => {
    const card = (statement: string) => ({ v: 1 as const, site: "www.ircica.org", url: "u", fetched: "2026-12-04", name: "K", labels: {}, statement });
    const astana = publisherRecord(card("Dyussenov, B.D. / Edited by A.K. Muminov / Astana: International Scientific Complex “Astana”, 2023, 312 p. / in Arabic"), "");
    expect([field(astana, "place"), field(astana, "date"), field(astana, "numPages"), field(astana, "country")]).toEqual([["Astana"], ["2023"], ["312"], []]);
    const ist = publisherRecord(card("June 2023, Kaduna, Nigeria / Editor: Prof. Dr. Cengiz Tomar / Prepared for publication by Dr. Tayyar Altıkulaç / IRCICA, Istanbul, 2015 / 39, 281, 45 pp."), "");
    expect([field(ist, "place"), field(ist, "date"), field(ist, "numPages"), field(ist, "country")]).toEqual([["Istanbul"], ["2015"], ["39, 281, 45"], ["TR"]]);
    expect(ist.creators.map(c => `${c.creator.creatorType}:${c.creator.lastName}`)).toEqual(["editor:Tomar", "hazirlayan:Altıkulaç"]);
    // "İstanbul" with the dotted capital is read as well; JavaScript's \b does not treat "İ" as a word letter.
    const tr = publisherRecord(card("Editor: Prof. Dr. Cengiz Tomar / IRCICA, İstanbul, 2015"), "");
    expect(field(tr, "place")).toEqual(["İstanbul"]);
  });

  it("site kategorisini konu kanıtı olarak tutar; yalnız ilahiyat başlıkları ilahiyat sayılır", () => {
    const rec = (labels: Record<string, string>, categories?: string[]) =>
      field(publisherRecord({ v: 1, site: "www.nesilyayinlari.com", url: "https://x/y", fetched: "2026-12-05", name: "Kitap", labels, ...categories ? { categories } : {} }, ""), "subject").filter(v => v.startsWith("yayinevi:"));
    expect(rec({ Kategori: "Din ve İlahiyat Seri Adı : İslam Tarihine Damga Vuran Şahsiyetler" })).toEqual(["yayinevi:Din ve İlahiyat"]);
    expect(rec({ "Türü": "Tasavvuf Cilt Bilgisi: Ciltsiz" })).toEqual(["yayinevi:Tasavvuf"]);
    expect(rec({}, ["Ankara Okulu Yayınları", "İslam Klasikleri"])).toEqual(["yayinevi:Ankara Okulu Yayınları", "yayinevi:İslam Klasikleri"]);
    expect(isTheologyCode("yayinevi:Din ve İlahiyat")).toBe(true);
    expect(isTheologyCode("yayinevi:İslam Klasikleri")).toBe(true);
    for (const no of ["Ankara Okulu Yayınları", "Tarih", "Roman", "History of Islamic Civilization", "7 Yaş ve Üzeri Çocuk Kitapları"])
      expect(isTheologyCode(`yayinevi:${no}`)).toBe(false);
  });

  it("KURAMER ve Ankara Okulu'nu (yalnız bu marka) yayınevi olarak ilahiyat sayar; Elis ve Araştırma kartlarını saymaz", () => {
    const houses = (site: string, categories?: string[]) =>
      field(publisherRecord({ v: 1, site, url: "https://x/y", fetched: "2026-12-05", name: "Kitap", labels: {}, ...categories ? { categories } : {} }, ""), "subject")
        .filter(v => v.startsWith("yayinevi-tum:"));
    expect(houses("www.kuramer.org")).toEqual(["yayinevi-tum:KURAMER"]);
    expect(houses("www.ankaraokulu.com.tr", ["Ankara Okulu Yayınları"]).map(isTheologyCode)).toEqual([true]);
    expect(houses("www.ankaraokulu.com.tr", ["Elis Yayınları"])).toEqual(["yayinevi-tum:Elis Yayınları"]);
    expect(isTheologyCode("yayinevi-tum:Elis Yayınları")).toBe(false);
    for (const paid of ["Araştırma Yayınları", "Hikmetevi Yayınları", "Fecr Yayınları", "Sonçağ Yayınları"])
      expect(isTheologyCode(`yayinevi-tum:${paid}`)).toBe(false);
    expect(isTheologyCode("yayinevi-tum:Nesil Yayınları")).toBe(false);
  });

  it("baskı 1 değilse ilk basım tarihini bu baskının yılı saymaz", () => {
    const card = pageCard("www.ketebe.com", "https://www.ketebe.com/y", "<h1>Kitap</h1><div>İlk Basım Tarihi: 01.10.2015</div><div>Baskı Sayısı: 3</div>", "2026-12-04");
    expect(field(publisherRecord(card, ""), "date")).toEqual([]);
    expect(field(publisherRecord(card, ""), "edition")).toEqual(["3"]);
  });

  it("liste sayfalarını son sayfaya kadar gezer, yalnız kitap bağlantılarını toplar", async () => {
    const asked: string[] = [];
    const fake = (async (url: string) => {
      asked.push(url);
      if (url.endsWith("?page=1")) return new Response(`<a href=" /kitaplar/a ">A</a><a href="/blog/x">b</a><a href="https://www.dergah.com.tr/kitaplar?page=2">2</a>`);
      if (url.endsWith("?page=2")) return new Response(`<a href="https://www.dergah.com.tr/kitaplar/b">B</a><a href="/kitaplar/a">A</a>`);
      return new Response(`<div class="title">X<span>Y Z</span></div>ISBN: 9789759954406`);
    }) as typeof fetch;
    const file = join(mkdtempSync(join(tmpdir(), "yayinevi-")), "d.jsonl");
    const result = await collectPublisher("www.dergah.com.tr", file, { delayMs: 0 }, fake);
    expect(result).toMatchObject({ urls: 2, written: 2, failed: 0 });
    expect(asked.filter(u => !u.includes("page="))).toEqual(["https://www.dergah.com.tr/kitaplar/a", "https://www.dergah.com.tr/kitaplar/b"]);
    expect(readFileSync(file, "utf8").trim().split("\n")).toHaveLength(2);
  }, 30_000);

  it("sayfa bağlantısı olmayan listeyi yeni kitap çıkmayana kadar okur", async () => {
    const asked: string[] = [];
    const base = "https://www.ensarnesriyat.com.tr";
    const fake = (async (url: string) => {
      asked.push(url);
      if (url.endsWith("?page=1")) return new Response(`<a href="/urun/a-9786257320603">A</a>`);
      if (url.endsWith("?page=2")) return new Response(`<a href="/urun/b-9786257320604">B</a>`);
      if (url.includes("page=")) return new Response(`<a href="/urun/b-9786257320604">B</a>`);
      return new Response(`<title>K - AHMET YILMAZ - 9786257320603 - KİTAP | www.ensarnesriyat.com.tr</title>ISBN: 9786257320603`);
    }) as typeof fetch;
    const file = join(mkdtempSync(join(tmpdir(), "yayinevi-")), "e.jsonl");
    const result = await collectPublisher("www.ensarnesriyat.com.tr", file, { delayMs: 0 }, fake);
    expect(result).toMatchObject({ urls: 2, written: 2 });
    expect(asked.filter(u => u.includes("page="))).toHaveLength(3);
    const card = JSON.parse(readFileSync(file, "utf8").split("\n")[0]!);
    expect([card.name, card.labels.Yazar]).toEqual(["K", "AHMET YILMAZ"]);
    expect(asked).toContain(`${base}/urun/a-9786257320603`);
  }, 30_000);

  it("ISBN etiketinden yalnız ISBN biçimli parçaları alır (cilt, takım, taşan etiket metni)", () => {
    const card = (ISBN: string) => ({ v: 1 as const, site: "www.dergah.com.tr", url: "u", fetched: "2026-12-05", name: "K", labels: { ISBN } });
    expect(field(publisherRecord(card("978-625-7005-67-8 (1. Cilt) 978-625-7005-68-5 (2. Cilt)"), ""), "ISBN")).toEqual(["978-625-7005-67-8", "978-625-7005-68-5"]);
    expect(field(publisherRecord(card("978-975-2482-18-0 Kapak Bilgisi: Ciltli"), ""), "ISBN")).toEqual(["978-975-2482-18-0"]);
    expect(field(publisherRecord(card("Laklı Sert Kapak"), ""), "ISBN")).toEqual([]);
  });
});

describe("yeni yayınevi siteleri (6 Aralık 2026)", () => {
  const fields = (site: string, url: string, html: string) => {
    const r = publisherRecord(pageCard(site, url, html, "2026-12-06"), "{}");
    return { f: Object.fromEntries(r.fields.filter(x => x.field !== "subject").map(x => [x.field, x.value])), creators: r.creators.map(c => [c.creator.creatorType, c.creator.lastName ?? c.creator.name]) };
  };

  it("Klasik: künye bloğunu, ilk baskı tarihini ve fiyatı ayırır", () => {
    const html = `<title>Tefsire Giriş - Klasik Yayınları</title><div>Yazar: Râgıb el-İsfahânî</div><div>Çevirmen: Celalettin Divlekci</div><div>Özgün Adı: Mukaddime</div>
      <div>Dizi: İslami İlimler</div><div>İlk Baskı Tarihi: 2021 Mart</div><div>Baskı: 1</div><div>ISBN: 9789752484627</div><div>Sayfa: 234</div><div>Ölçü: 16,5 X 24</div><div>Fiyatı: ₺445,00</div>`;
    const { f, creators } = fields("www.klasikyayinlari.com", "https://www.klasikyayinlari.com/Kitap/5199/tefsire_giris", html);
    expect(f).toMatchObject({ title: "Tefsire Giriş", publisher: "Klasik Yayınları", edition: "1", date: "2021", numPages: "234", ISBN: "9789752484627" });
    expect(creators).toEqual([["author", "el-İsfahânî"], ["translator", "Divlekci"]]);
  });

  it("Erkam (Ticimax): gömülü ürün özelliklerini okur, adın sonundaki yazarı başlıktan atar", () => {
    const feat = (v: string, k: string) => `{"id":0,"tanim":"${v}","kod":"${v}","sira":0,"ozellikID":0,"pid":0,"resim":null,"resimYolu":null,"renkKodu":null,"ozellikTanim":"${k}"}`;
    const html = `<script type="application/ld+json">{"@type":"Product","name":"Alimlerimiz - 1 - Y. Selman Tan"}</script><script>var d=[${feat("Y. Selman Tan", "Yazar")},${feat("268", "Sayfa Sayısı")},${feat("9789944831611", "ISBN No")},${feat("2021", "Baskı Tarihi")},${feat("Erkam Yayınları", "Marka")}];</script>`;
    const { f, creators } = fields("erkamyayinlari.com", "https://erkamyayinlari.com/alimlerimiz-1-y.-selman-tan", html);
    expect(f).toMatchObject({ title: "Alimlerimiz - 1", publisher: "Erkam Yayınları", date: "2021", numPages: "268", ISBN: "9789944831611" });
    expect(creators).toEqual([["author", "Tan"]]);
  });

  it("Timaş: kitabın kendi markasını alır; ilk yayın tarihini sonraki baskıya yazmaz", () => {
    const html = `<script type="application/ld+json">{"@graph":[{"@type":"Book","name":"Valide Sultanlar ve Harem","author":{"@type":"Person","name":"Ahmet Şimşirgil"},"publisher":{"@type":"Organization","name":"Timaş Tarih"}}]}</script>
      <h1>Valide Sultanlar ve Harem</h1><div class="tag-list__item"><strong>Yayın Tarihi: </strong> 2014-03-31</div><div class="tag-list__item"><strong>Dizi: </strong> Osmanlı Tarihi</div>
      <div class="tag-list__item"><strong>Kitaplık: </strong> Tarih Kitaplığı</div><div class="tag-list__item"><strong>Sayfa Sayısı: </strong> 240</div>
      <div class="tag-list__item"><strong>Baskı Sayısı: </strong> 9</div><div class="tag-list__item"><strong>Eser Dili: </strong> Türkçe</div><div class="tag-list__item"><strong>ISBN: </strong> 978-605-08-1616-7</div>`;
    const { f } = fields("timas.com.tr", "https://timas.com.tr/valide-sultanlar-ve-harem", html);
    expect(f).toMatchObject({ title: "Valide Sultanlar ve Harem", publisher: "Timaş Tarih", edition: "9", numPages: "240", language: "Türkçe" });
    expect(f.date).toBeUndefined();
    const first = fields("timas.com.tr", "https://timas.com.tr/x", html.replace("> 9<", "> 1<"));
    expect(first.f.date).toBe("2014");
  });

  it("Timaş: 'Editör' yayınevinin iç editörüdür, eserin editörü sayılmaz", () => {
    const card = { v: 1 as const, site: "timas.com.tr", url: "https://timas.com.tr/x", fetched: "2026-12-07", name: "X",
      labels: { "Editör": "Yalçın Yaman", "Çevirmen": "Ali Veli" }, ld: { author: { name: "Ahmet Şimşirgil" } } };
    const roles = publisherRecord(card, "{}").creators.map(c => c.creator.creatorType);
    expect(roles).toEqual(["translator", "author"]);
    const klasik = publisherRecord({ ...card, site: "www.klasikyayinlari.com" }, "{}").creators.map(c => c.creator.creatorType);
    expect(klasik).toContain("editor");
  });
});

it("dizi editörü dizi adına karışmaz; 'İslami İlimler' dizisi ilahiyat sayılır", () => {
  const card = { v: 1 as const, site: "www.klasikyayinlari.com", url: "https://www.klasikyayinlari.com/Kitap/1/x", fetched: "2026-12-06", name: "X",
    labels: { Dizi: "İslam Felsefesi Dizi Editörü: M. Cüneyt Kaya" } };
  const subjects = publisherRecord(card, "{}").fields.filter(f => f.field === "subject").map(f => f.value);
  expect(subjects).toContain("yayinevi:İslam Felsefesi");
  expect(isTheologyCode("yayinevi:İslami İlimler")).toBe(true);
  expect(labelPairs("Dizi: İslam Felsefesi Dizi Editörü: M. Cüneyt Kaya").Dizi).toBe("İslam Felsefesi");
});

it("ISBN'siz mağaza ürünleri (kitap seti, çanta, defter, dergi sayısı) baskı sayılmaz; mağaza barkodu ISBN değildir", () => {
  const card = (name: string, labels: Record<string, string> = {}, ld: Record<string, unknown> = {}) =>
    ({ v: 1 as const, site: "timas.com.tr", url: "https://timas.com.tr/x", fetched: "2026-12-08", name, labels, ld: { name, ...ld } });
  expect(notBook(card("Osmanlı Padişahları Seti (8 Kitap)", { ISBN: "3" }, { gtin13: "1520501986614" }))).toBe(true);
  expect(notBook(card("Antikacı Bez Çanta"))).toBe(true);
  expect(notBook(card("Franz Kafka Büyük Defter"))).toBe(true);
  expect(notBook(card("Keşkül Dergisi 14. Sayı", { ISBN: "ISSN" }))).toBe(true);
  expect(notBook(card("Mesnevi Seti (6 Cilt)", { ISBN: "978-605-08-1616-7" }))).toBe(false);
  expect(notBook(card("Hatıra Defteri"))).toBe(false);
  const r = publisherRecord(card("Bin Damla Gözyaşı", {}, { gtin13: "1520501873716" }), "{}");
  expect(r.fields.some(f => f.field === "ISBN")).toBe(false);
});
