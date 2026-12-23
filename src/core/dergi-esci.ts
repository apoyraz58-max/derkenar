/**
 * Journals of theology and Islamic studies in the Emerging Sources Citation Index (W6.02), as
 * DergiPark listed them on 23.12.2026 (Cumhuriyet İlahiyat is in dergiler.ts). Read from each
 * journal's own page and, where it could be opened, its Word template; what is not stated is left out.
 */
import type { Journal, ParaRule } from "./dergiler.js";
import { type JournalData, footer, header, line, section, title } from "./dergiparca.js";

const A4 = { width: 21, height: 29.7 };
const DERGIPARK = (slug: string) => `https://dergipark.org.tr/tr/pub/${slug}/writing-rules`;
const TOOL = "Dergi bir atıf programı kullanılmasını istiyor ve programları adıyla sayıyor; Künye'nin kabul edilip edilmediğini dergiye sorun.";
const both = { indexes: ["ESCI", "TR Dizin"], checked: "2026-12-23" } as const satisfies Partial<Journal>;
const flat: ParaRule = { before: 0, after: 0, first: 0, left: 0 };

// Dinbilimleri Akademik Araştırma
const D: ParaRule = { ...flat, font: "Times New Roman", size: 12, line: 1, justify: true };
const DH: ParaRule = { font: "Times New Roman", size: 12, bold: true };
// Sakarya
const SA: ParaRule = { font: "Cambria", size: 9, line: 1.08, before: 6, after: 6, first: 0, left: 0, justify: true };
const SI: ParaRule = { ...flat, font: "Cambria", size: 7, line: 1.08 };
// Kocatepe
const K: ParaRule = { ...flat, font: "Cambria", size: 10, line: 1, justify: true };
const KH: ParaRule = { ...K, bold: true };
const KI: ParaRule = { ...K, size: 9 };
const KT: ParaRule = { ...flat, font: "Cambria", size: 12, bold: true, line: 1 };
// Hitit
const H: ParaRule = { font: "Gotham Narrow", size: 9, line: 1, before: 0, after: 6, first: 0, left: 0, justify: true };
const HH: ParaRule = { ...flat, font: "Gotham Narrow", size: 11, bold: true, justify: true };
const HT: ParaRule = { font: "Gotham Narrow", size: 11, bold: true, before: 0, after: 6, first: 0, left: 0 };
// Eskiyeni
const E: ParaRule = { ...flat, font: "Gentium Plus", size: 9.5, line: 0.9, justify: true };
const EH: ParaRule = { font: "Gentium Plus", size: 10, bold: true, line: 0.9, before: 6, after: 0, first: 0, left: 0 };
const EI: ParaRule = { ...flat, font: "Gentium Plus", size: 8, line: 0.9 };
const EB: ParaRule = { ...flat, font: "Gentium Plus", size: 9, line: 0.9, first: -2.5, left: 2.5, justify: true };
// Bilimname
const B: ParaRule = { font: "Cambria", size: 9, line: 1, before: 3, after: 3, justify: true };
const BH: ParaRule = { font: "Cambria", size: 10.5, bold: true, line: 1, before: 3, after: 3 };
// İlahiyat Tetkikleri
const I: ParaRule = { ...flat, font: "Calibri", size: 10, line: 1, justify: true };
const IH: ParaRule = { ...I, bold: true };
const II: ParaRule = { ...flat, font: "Calibri Light", size: 8, line: 1 };
const IE: ParaRule = { font: "Calibri Light", size: 11, line: 1, before: 6, after: 0, first: 0, left: 0 };
// Şırnak
const S: ParaRule = { font: "Palatino Linotype", size: 9, line: 1, justify: true };
const SH: ParaRule = { font: "Palatino Linotype", size: 12, bold: true };
const SK: ParaRule = { font: "Palatino Linotype", size: 8, line: 1.15, before: 0, after: 2 };
const SB: ParaRule = { font: "Palatino Linotype", size: 11, line: 1.5, before: 6, after: 0, first: 0, left: 0, justify: true };
// Nazariyat
const N: ParaRule = { font: "Times New Roman", size: 10, line: 1.5 };

export const ESCI: readonly JournalData[] = [
  {
    journal: {
      id: "is", name: "Ilahiyat Studies", publisher: "Bursa İlahiyat Vakfı", url: DERGIPARK("is"), ...both, sources: ["sayfa"],
      page: { ...A4, top: 4, right: 4, bottom: 4, left: 4 },
      body: { line: 2 },
      styles: ["isnad-dipnotlu", "isnad-metinici"],
      notes: [
        "Sayfa yalnız A4, çift satır aralığı, en az 4 cm kenar boşluğu ve İSNAD istiyor; İSNAD'ın hangi türünü istediğini, yazı tipini, puntoyu, öz ve makale uzunluğunu yazmıyor.",
        "Tablo, grafik ve şekiller ayrı sayfalarda olmalı.",
        "Kenar boşluğu alt sınırdır; daha geniş boşluk da kurala uyar.",
      ],
    },
  },
  {
    journal: {
      id: "daad", name: "Dinbilimleri Akademik Araştırma Dergisi", url: DERGIPARK("daad"), ...both, updated: "2025-11-19", sources: ["sayfa"],
      page: { ...A4, top: 5.7, right: 5, bottom: 5.7, left: 5 },
      body: { font: "Times New Roman", size: 12, line: 1, first: 1.25, left: 0, justify: true },
      heading: DH,
      bibliography: { font: "Times New Roman", size: 10, first: -1, left: 1, justify: true },
      footnote: { font: "Times New Roman", size: 10, line: 1, first: -0.5, left: 0.5, justify: true },
      styles: ["isnad-dipnotlu"],
      abstractWords: { min: 100, max: 150 }, extendedWords: { min: 450, max: 500 }, keywords: { min: 3, max: 5 }, words: { max: 9000, scope: "all" },
      required: ["oz", "anahtar", "extended", "giris", "sonuc", "kaynakca"],
      notes: [
        "Makalenin üst başlığı tamamen büyük harfle, öteki başlıklar yalnız ilk harfleri büyük yazılır; Giriş ve Sonuç numaralanmaz.",
        "Makalede yazar adı ve makalenin üretildiği tez ya da proje bilgisi bulunmaz; bunlar ayrı Yazar-Makale Bilgi Formu'na yazılır.",
        "Alıntılar çift tırnak içinde italik yazılır. Dipnot numarasından sonra bir boşluk ve bir sekme bulunur. Arapça makalede yazı tipi Traditional Arabic'tir.",
        "Dergi ayrıca bir Word şablonu veriyor; Künye onu okuyamadı, kurallar sayfadan alındı.",
        TOOL,
      ],
    },
    front: {
      note: "Dergi şablonu okunamadığı için yazım kuralları sayfasına göre hazırlandı; geniş özetin yeri sayfada yazmıyor, metnin önüne eklenir. Makalede yazar bilgisi bulunmaz.",
      parts: [
        title("kapak", "Türkçe ve İngilizce başlık", [line(DH, "{baslik}", { center: true }), line(DH, "{baslikEn}", { center: true, after: 12 })]),
        section("oz", "Öz", [line(DH, "Öz", { heading: true }), line(D, "[Öz: 100–150 kelime]")]),
        section("anahtar", "Anahtar Kelimeler", [line(D, "Anahtar Kelimeler: [başlıkta geçmeyen 3–5 kelime]")]),
        section("extended", "İngilizce geniş özet", [line(DH, "Extended Abstract", { heading: true }), line(D, "[Extended abstract: 450–500 words]")]),
      ],
    },
  },
  {
    journal: {
      id: "sakaifd", name: "Sakarya Üniversitesi İlahiyat Fakültesi Dergisi", publisher: "Sakarya Üniversitesi", url: DERGIPARK("sakaifd"), ...both, updated: "2026-07-26", sources: ["sayfa", "şablon"],
      page: { ...A4, top: 2, right: 2, bottom: 2, left: 2 },
      body: { font: "Cambria", size: 11, line: 1.25, before: 0, after: 0, first: 0.5, left: 0, justify: true },
      abstract: SA,
      heading: { font: "Cambria", size: 11, bold: true, line: 1.15, after: 0, first: 0, left: 0 },
      bibliography: { font: "Cambria", size: 10, line: 1.15, before: 0, after: 0, first: -1.25, left: 1.25, justify: true },
      footnote: { font: "Cambria", size: 8, line: 1, before: 0, after: 0, first: -0.5, left: 0.5, justify: true },
      styles: ["isnad-dipnotlu", "isnad-metinici"],
      abstractWords: { min: 200, max: 250 }, keywords: { min: 3, max: 5 }, words: { max: 9000, scope: "all" },
      required: ["oz", "anahtar", "abstract", "keywords", "giris", "sonuc", "kaynakca"],
      notes: [
        "Satır aralığı şablonda tam 15 nk'dır; Künye bunu 1,25 olarak yazar (15 nk'ya eşittir).",
        "Başlık, tablo ve blok alıntıdan sonraki ilk paragraf girintisizdir; Künye bütün paragraflara 0,5 cm girinti verir, bunları elle düzeltin.",
        "Birinci düzey başlıkta önce 6, ikinci düzeyde 4, üçüncüde 0 nk boşluk vardır; Künye başlıktan önceki boşluğu denetlemez.",
        "Kaynakça yeni sayfadan başlar. İlk anahtar kelime bilim dalı olmalı. Arapça metinde Traditional Arabic kullanılır.",
        "İlk gönderimde yazar bilgisi içermeyen şablon istenir; yazar bilgisi ve Makale Bilgi Formu kabulden sonra eklenir.",
        TOOL,
      ],
    },
    front: {
      note: "İlk gönderimde kullanılan yazar bilgisiz şablonun sırası. \"Yazar bilgileri\" ile \"Makale Bilgi Formu\"nu yalnız makaleniz kabul edildikten sonra ekleyin.",
      pageLines: [
        header({ font: "Cambria", size: 9 }, "Sakarya Üniversitesi İlahiyat Fakültesi Dergisi, [cilt/sayı] ([yıl]), [sayfa aralığı]", "even"),
        footer({ font: "Cambria", size: 9 }, "{sayfa}", "all", { center: true }),
        footer({ font: "Cambria", size: 9 }, "{sayfa}", "even", { center: true }),
      ],
      parts: [
        title("kapak", "Türkçe ve İngilizce başlık", [
          line({ ...flat, font: "Cambria", size: 12, line: 1 }, "{baslik}", { bold: true, center: true, before: 6 }),
          line({ ...flat, font: "Cambria", size: 12, line: 1 }, "{baslikEn}", { italic: true, center: true, after: 6 }),
        ]),
        { ...title("yazar", "Yazar bilgileri (kabulden sonra)", [line({ ...SI, size: 10 }, "{yazar}"), line(SI, "{unvan}, {kurum}, {sehir}, {eposta}, https://ror.org/[ROR], https://orcid.org/{orcid}")]), later: true },
        section("oz", "Öz", [line(SA, "Öz: [200–250 kelime]")]),
        section("anahtar", "Anahtar Kelimeler", [line(SA, "Anahtar Kelimeler: [3–5 kelime, ilki bilim dalı]")]),
        section("abstract", "Abstract", [line(SA, "Abstract: [200–250 words]")]),
        section("keywords", "Keywords", [line(SA, "Keywords: [3–5 keywords, the discipline first]")]),
        { ...title("form", "Makale Bilgi Formu (kabulden sonra)", [
          line({ ...flat, font: "Cambria", size: 11, line: 1.15, justify: true }, "Makale Bilgi Formu", { bold: true }),
          ...["Yazar Notları: [Yoksa bu satırı silin]", "Yazar Katkıları: [Birden çok yazar varsa yüzdeler]", "Çıkar Çatışması Beyanı: [Varsa yazın; yoksa belirtin]", "Yapay Zekâ Beyanı: [Kullanıldıysa araç ve aşama; kullanılmadıysa belirtin]", "Destek/Destekleyen Kuruluşlar: [Varsa]", "Etik Kurul Onayı: [Gerekiyorsa kurul, tarih ve sayı]", "İntihal Beyanı: [Derginin istediği metin]"].map((t) => line({ ...flat, font: "Cambria", size: 11, line: 1.15, justify: true }, t)),
        ]), place: "beforeBibliography", later: true },
      ],
    },
  },
  {
    journal: {
      id: "kiid", name: "Kocatepe İslami İlimler Dergisi", publisher: "Afyon Kocatepe Üniversitesi", url: DERGIPARK("kiid"), ...both, updated: "2026-12-04", sources: ["sayfa", "şablon"],
      page: { ...A4, top: 2.5, right: 2.5, bottom: 2.5, left: 2.5 },
      body: { font: "Cambria", size: 10, line: 1, before: 3, after: 3, first: 1, left: 0, justify: true },
      abstract: K,
      heading: { font: "Cambria", size: 10, bold: true, line: 1, before: 3, after: 3, first: 1, left: 0, justify: true },
      headings: { oz: KH, abstract: KH },
      bibliography: { font: "Cambria", size: 10, line: 1, before: 0, after: 0, first: -1, left: 1, justify: true },
      footnote: { font: "Cambria", size: 8, line: 1, before: 0, after: 0, first: -0.5, left: 0.5, justify: true },
      styles: ["isnad-dipnotlu"], noHeadingStyles: true,
      abstractWords: { min: 250, max: 300 }, keywords: { min: 5 }, words: { max: 10000, scope: "all" },
      required: ["oz", "anahtar", "abstract", "keywords", "giris", "kaynakca"],
      notes: [
        "Makale en az 3.000 kelime olmalı. Derginin şablonu kullanılmayan çalışmalar değerlendirmeye alınmıyor.",
        "Başlıklarda yalnız ilk harf büyüktür, ana ve alt başlıklar numaralanır ve başlık stili atanmaz. İlk anahtar kelime bilim dalı olmalı.",
        "Sayfa, Arapça yazı tipini \"Tradational Naskh\" diye veriyor (şablonda Traditional Naskh). Arapça kaynaklarda transkripsiyon kullanılmaz; Arapça makalenin sonunda Latin harfli kaynakça istenir.",
        "Öz'de özel adlar DİA, Abstract'ta EI3 yazımıyla yazılır.",
      ],
    },
    front: {
      note: "Derginin Word şablonundaki sıra: Türkçe giriş sayfası, İngilizce giriş sayfası, metin. Şablondaki yan sütun (tarihler, etik beyan, atıf) tablo olarak eklenir; tarihleri dergi doldurur.",
      pageLines: [
        header({ font: "Cambria", size: 12, bold: true }, "Kocatepe İslami İlimler Dergisi | Journal of Kocatepe Islamic Sciences", "first", { center: true }),
        header({ font: "Cambria", size: 10 }, "{sayfa}", "all", { right: true }),
        header({ font: "Cambria", size: 10 }, "{sayfa}", "even"),
        footer({ font: "Cambria", size: 10 }, "Kocatepe İslami İlimler Dergisi", "all", { center: true }),
        footer({ font: "Cambria", size: 10 }, "Journal of Kocatepe Islamic Sciences", "even", { center: true }),
      ],
      parts: [
        title("kapak", "Türkçe başlık", [line(KT, "{baslik}", { center: true, before: 3, after: 3 })]),
        title("yazar", "Yazar bilgileri", [line(KT, "{yazar}"), line({ ...K, size: 8 }, "{unvan}, {kurum}, {sehir}, {eposta}, https://orcid.org/{orcid}", { after: 6 })]),
        section("oz", "Öz", [line(KH, "Öz"), line(K, "[Öz: 250–300 kelime, tek paragraf]")]),
        section("anahtar", "Anahtar Kelimeler", [line(K, "Anahtar Kelimeler: [en az 5 kelime, ilki bilim dalı; virgülle ayrılır, sonuna nokta konur]")]),
        title("bilgi", "Makale bilgileri tablosu", [
          line(KI, "", { table: [["Araştırma Makalesi", ""], ["Geliş Tarihi", ""], ["Kabul Tarihi", ""], ["Yayın Tarihi", ""], ["Etik Beyan", "[Etik ilkelere uyulduğu; tez ya da bildiriden üretildiyse bunu, etik kurul izni varsa kurul, tarih ve sayıyı yazın]"], ["Finansman", "[Varsa fon; yoksa belirtin]"], ["Çıkar Çatışması", "[Varsa yazın; yoksa belirtin]"], ["Atıf", "[Soyadı, Adı]. “{baslik}”. Kocatepe İslami İlimler Dergisi [cilt/sayı] ([dönem yıl]), [sayfa]."]] }),
          line(K, "", { pageBreak: true }),
        ]),
        section("abstract", "İngilizce başlık, yazar bilgileri ve Abstract", [line(KT, "{baslikEn}", { center: true }), line(KT, "{yazar}"), line({ ...K, size: 8 }, "{kurumEn}, {eposta}, https://orcid.org/{orcid}", { after: 6 }), line(KH, "Abstract"), line(K, "[Abstract: 250–300 words, one paragraph]")]),
        section("keywords", "Keywords", [line(K, "Keywords: [at least 5 keywords, the discipline first, ending with a full stop]")]),
        title("bilgiEn", "Article information tablosu", [
          line(KI, "", { table: [["Research Article", ""], ["Received", ""], ["Accepted", ""], ["Published", ""], ["Ethical Statement", "[State it; add the thesis, paper or ethics committee if there is one]"], ["Funding", "[Funding, or that there was none]"], ["Competing Interests", "[State them, or that there are none]"], ["Cite as", "[Last Name, First Name]. “{baslikEn}”. Journal of Kocatepe Islamic Sciences [volume/issue] ([month year]), [pages]."]] }),
          line(K, "", { pageBreak: true }),
        ]),
      ],
    },
  },
  {
    journal: {
      id: "hid", name: "Hitit İlahiyat Dergisi", publisher: "Hitit Üniversitesi", url: DERGIPARK("hid"), ...both, updated: "2026-01-20", sources: ["sayfa", "şablon"],
      page: { ...A4, top: 3, right: 3, bottom: 3, left: 3 },
      body: { font: "Gotham Narrow", size: 10.5, line: 1.15, before: 0, after: 6, first: 0, left: 0, justify: true },
      abstract: { font: "Gotham Narrow", size: 9, line: 1, first: 0, left: 0, justify: true },
      heading: HH,
      bibliography: { font: "Gotham Narrow", size: 9, line: 1, before: 0, after: 6, first: -1.25, left: 1.25, justify: true },
      footnote: { font: "Gotham Narrow", size: 8, line: 1, before: 0, after: 0, justify: true },
      styles: ["isnad-dipnotlu"],
      abstractWords: { min: 500, max: 750 }, keywords: { min: 5, max: 8 },
      required: ["abstract", "keywords", "oz", "anahtar", "giris", "sonuc", "kaynakca"],
      notes: [
        "Yazı tipi Word'le gelmez; derginin sayfasından indirilip kurulmalı. Sayfa adını \"Gotham Narrow Book\", şablon \"Gotham Narrow\" diye veriyor; şablondaki ad esas alındı.",
        "Öz ve Abstract 750 kelimeyi ya da boşluklu 5.000 karakteri geçmez; Künye karakter sayısını denetlemez. İlk anahtar kelime bilim dalı olmalı.",
        "Arapça kelimeler Times New Roman'la, transkripsiyonlu kelimeler ISNAD Font'la yazılır.",
        "Üst bilgi, alt bilgi ve sayfa numarası eklenmez. Kaynakça yeni sayfadan başlar.",
        "Paragraf başı girintisi sayfada yazmıyor; şablonda girinti yok. Sayfada makale uzunluğu için sınır yazmıyor.",
      ],
    },
    front: {
      note: "Derginin sırası: önce İngilizce, sonra Türkçe bölümler. Dergi makalede yazar bilgisi istemiyor, üst ve alt yazı da eklenmemesini istiyor.",
      parts: [
        section("abstract", "İngilizce başlık ve Abstract", [line(HT, "{baslikEn}", { center: true }), line(HH, "Abstract", { heading: true }), line(H, "[Abstract: 500–750 words]")]),
        section("keywords", "Keywords", [line(H, "Keywords: [5–8 keywords, the discipline first, separated by commas, ending with a full stop]")]),
        section("oz", "Türkçe başlık ve Öz", [line(HT, "{baslik}", { center: true }), line(HH, "Öz", { heading: true }), line(H, "[Öz: 500–750 kelime]")]),
        section("anahtar", "Anahtar Kelimeler", [line(H, "Anahtar Kelimeler: [5–8 kelime, ilki bilim dalı; virgülle ayrılır, sonuna nokta konur]")]),
      ],
    },
  },
  {
    journal: {
      id: "eskiyeni", name: "Eskiyeni", publisher: "Anadolu İlahiyat Akademisi", url: DERGIPARK("eskiyeni"), ...both, sources: ["sayfa", "şablon"],
      page: { width: 16, height: 24, top: 2.2, right: 1.6, bottom: 1, left: 1.6 },
      body: { font: "Gentium Plus", size: 10.5, line: 1.08, before: 0, after: 8, first: 0.5, left: 0, justify: true },
      abstract: { font: "Gentium Plus", size: 9.5, before: 0, after: 0, first: 0, justify: true },
      heading: { font: "Gentium Plus", size: 10.5, bold: true, line: 0.9, before: 6, after: 0, first: 0.5, left: 0 },
      headings: { oz: EH, anahtar: EH, abstract: EH, keywords: EH },
      bibliography: { font: "Gentium Plus", size: 10.5, line: 1.08, before: 0, after: 8, first: -0.5, left: 0.5 },
      footnote: { font: "Gentium Plus", size: 8.5, line: 0.9, before: 0, after: 0, first: -0.4, left: 0.4, justify: true },
      styles: ["isnad-dipnotlu", "isnad-metinici"],
      abstractWords: { min: 250, max: 400 }, keywords: { min: 5 }, words: { max: 10000, scope: "all" },
      required: ["oz", "anahtar", "abstract", "keywords", "giris", "sonuc", "kaynakca"],
      notes: [
        "Öz uzunluğu sayfada çelişkili: bir maddede 250–300, ötekinde 250–400 kelime; şablon 250–400 diyor.",
        "Yazı tipi Gentium Plus ya da ISNAD olabilir. Punto (metin 10,5, dipnot 8,5) sayfadan, öteki ölçüler şablondan okundu.",
        "Öz; Amaç, Yöntem, Bulgular ve Sonuç satırlarından oluşur. En az 5 \"Öne Çıkanlar\" cümlesi istenir (şablonda 4–5). Anahtar kelimeler noktalı virgülle ayrılır, ilki bilim dalıdır.",
        "Psikoloji, sosyoloji ve eğitimde İSNAD metin içi, tarih ve ilahiyatta dipnotlu yaygındır. Kaynakça başlığı \"Kaynakça | References\" biçimindedir ve yeni sayfadan başlar.",
      ],
    },
    front: {
      note: "Derginin Word şablonundaki sıra: Türkçe giriş sayfası, İngilizce giriş sayfası, metin. Uymayan beyan seçeneğini silin. Üst yazıdaki \"Makalenin İlk Hali\" ibaresi derginin kendi işaretidir, eklenmez.",
      pageLines: [footer({ font: "Gentium Plus", size: 8 }, "www.dergipark.org.tr/tr/pub/eskiyeni", "first", { center: true })],
      parts: [
        title("kapak", "Türkçe başlık", [line(EH, "{baslik}", { center: true, before: 12 })]),
        title("yazar", "Yazar bilgileri", [line({ ...EI, font: "Charis SIL", size: 9 }, "{yazar}", { center: true, before: 12 }), ...["{orcid}", "{eposta}", "{kurum}, {sehir}", "ror.org/[ROR]"].map((t) => line(EI, t, { center: true }))]),
        section("oz", "Öz", [line(EH, "Öz", { heading: true }), ...["Amaç: [Problem, amaç ve önem]", "Yöntem: [Kullanılan yöntem]", "Bulgular: [En önemli sonuçlar]", "Sonuç: [Katkı, özgün yön ve öneriler; bütün öz 250–400 kelime]"].map((t) => line(E, t))]),
        section("anahtar", "Anahtar Kelimeler", [line(EH, "Anahtar Kelimeler", { heading: true }), line(E, "[Bilim dalı; en az 4 kavram daha; noktalı virgülle ayrılır]")]),
        title("one", "Öne Çıkanlar", [line(EH, "Öne Çıkanlar"), line(E, "[Araştırmanın temel iddiası]", { left: 1.27 }), ...["[Tespit 1]", "[Tespit 2]", "[Tespit 3]", "[Tespit 4]"].map((t) => line(E, t, { left: 1.27 }))]),
        title("bilgi", "Makale Bilgileri", [
          line(EH, "Makale Bilgileri"),
          ...["Etik Beyan: [Tez ya da bildiriden üretildiyse yazın; değilse etik ilkelere uyulduğunu belirtin]", "Etik Kurul İzni: [Gerekiyorsa kurul, tarih ve sayı]", "Yazar Katkıları: [Birden çok yazar varsa CRediT rolleri ve yüzdeler]", "Çıkar Çatışması: [Varsa yazın; yoksa belirtin]", "Finansman: [Varsa kurum ve numara]", "S. Kalkınma Amaçları: [İlgili amaç ya da \"Desteklemiyor\"]"].map((t) => line(EB, t)),
          line(E, "", { pageBreak: true }),
        ]),
        section("abstract", "İngilizce başlık, yazar bilgileri ve Abstract", [
          line(EH, "{baslikEn}", { center: true, before: 12 }), line({ ...EI, font: "Charis SIL", size: 9 }, "{yazar}", { center: true, before: 12 }), ...["{orcid}", "{eposta}", "{kurumEn}", "ror.org/[ROR]"].map((t) => line(EI, t, { center: true })),
          line(EH, "Abstract", { heading: true }), ...["Purpose: [Problem, aim and significance]", "Method: [Method used]", "Findings: [Main results]", "[Contribution, originality and suggestions; 250–400 words in all]"].map((t) => line(E, t)),
        ]),
        section("keywords", "Keywords", [line(EH, "Keywords", { heading: true }), line(E, "[The discipline; at least 4 more concepts; separated by semicolons]")]),
        title("oneEn", "Highlights ve İngilizce beyanlar", [
          line(EH, "Highlights"), ...["[Main claim of the research]", "[Finding 1]", "[Finding 2]", "[Finding 3]", "[Finding 4]"].map((t) => line(E, t, { left: 1.27 })),
          ...["Ethical Statement: [Thesis or paper it is based on, or that ethical principles were followed]", "Ethics Committee: [Committee, date and number, if needed]", "Author Contributions: [CRediT roles and percentages, if several authors]", "Conflicts of Interest: [State them, or that there are none]", "Grant Support: [Funding and grant number, if any]", "S. Development Goals: [Goal, if any]"].map((t) => line(EB, t)),
          line(E, "", { pageBreak: true }),
        ]),
      ],
    },
  },
  {
    journal: {
      id: "bilimname", name: "Bilimname", publisher: "Erciyes Üniversitesi", url: DERGIPARK("bilimname"), ...both, updated: "2026-10-17", sources: ["sayfa"],
      page: { ...A4, top: 2.5, right: 2.5, bottom: 2.5, left: 2.5 },
      body: { font: "Cambria", size: 10.5, line: 1, before: 3, after: 3, first: 1, left: 0 },
      abstract: { font: "Cambria", size: 9, line: 1, before: 3, after: 3 },
      footnote: { font: "Cambria", size: 9 },
      styles: ["isnad-dipnotlu", "isnad-metinici", "chicago-notes-bibliography", "apa"],
      abstractWords: { min: 200, max: 250 }, extendedWords: { min: 750 }, keywords: { min: 3, max: 5 }, words: { max: 11000, scope: "all" },
      required: ["oz", "anahtar", "abstract", "keywords", "giris", "sonuc", "kaynakca", "extended"],
      notes: [
        "Makale 6.000–11.000 kelime beklenir; neyin sayıldığı yazmıyor, Künye bütün metni sayar. Başlık en çok 14 kelimedir.",
        "Başlıklarda otomatik numara kullanılmaz (A, B, 1, 2, a, b … elle yazılır).",
        "Kaynakçada yazar soyadı büyük harfle istenir; Künye'nin atıf stilleri böyle yazmaz, gönderirken elle düzeltin.",
        "Sayfa numarası, üst bilgi, alt bilgi ve yazar bilgisi eklenmez. İngilizce makalede en az 750 kelimelik Türkçe geniş özet istenir. İlk anahtar kelime bilim dalı olmalı.",
        "Başlık ve kaynakça biçimi sayfada yazmıyor.",
        TOOL,
      ],
    },
    front: {
      note: "Dergi şablon yayımlamıyor; yazım kuralları sayfasına göre hazırlandı. Makaleye yazar bilgisi, üst yazı ve sayfa numarası eklenmez.",
      parts: [
        title("kapak", "Türkçe ve İngilizce başlık", [line(BH, "{baslik}", { center: true }), line(BH, "{baslikEn}", { center: true })]),
        section("oz", "Öz", [line(BH, "Öz", { heading: true }), line(B, "[Öz: 200–250 kelime]")]),
        section("anahtar", "Anahtar Kelimeler", [line(B, "Anahtar Kelimeler: [3–5 kelime, ilki bilim dalı]")]),
        section("abstract", "Abstract", [line(BH, "Abstract", { heading: true }), line(B, "[Abstract: 200–250 words]")]),
        section("keywords", "Keywords", [line(B, "Keywords: [3–5 keywords, the discipline first]")]),
        section("extended", "Extended Abstract (makale sonunda)", [line(BH, "Extended Abstract", { heading: true }), line(B, "[Extended abstract: at least 750 words]")], "end"),
      ],
    },
  },
  {
    journal: {
      id: "ilted", name: "İlahiyat Tetkikleri Dergisi", publisher: "Atatürk Üniversitesi", url: DERGIPARK("ilted"), ...both, sources: ["sayfa", "şablon"],
      body: { font: "Calibri", size: 11, line: 1, before: 6, after: 0, first: 0, left: 0, justify: true },
      abstract: I,
      extended: { ...IE, justify: true },
      heading: { font: "Calibri", size: 11, bold: true, line: 1, justify: true },
      headings: { oz: IH, abstract: IH, extended: { ...IE, bold: true } },
      bibliography: { font: "Calibri", size: 11, line: 1, before: 0, after: 0, first: -0.5, left: 0.5, justify: true },
      footnote: { font: "Calibri", size: 9, line: 1, before: 0, after: 0, first: -0.4, left: 0.4, justify: true },
      styles: ["isnad-dipnotlu", "isnad-metinici"],
      abstractWords: { max: 250 }, extendedWords: { min: 600, max: 750 }, keywords: { min: 5, max: 8 }, words: { max: 9000, scope: "all" },
      required: ["oz", "anahtar", "abstract", "keywords", "giris", "sonuc", "kaynakca", "extended"],
      notes: [
        "Şablonun kâğıdı 21,5 × 28 cm, kenar boşluğu 1 cm (dizgi sayfası); derginin sayfasında kâğıt ve kenar yazmadığı için Künye sayfa düzenine dokunmaz.",
        "Sayfa hem dipnotlu hem parantez içi atıf tarif ediyor; şablonun dipnotları İSNAD 2 dipnotludur.",
        "Yazar bilgileri ayrı Başlık Sayfası dosyasında da istenir (50 karakterlik kısa başlıkla). Ana başlıklar şablonda büyük harfledir; Giriş ve Sonuç numaralanmaz. Başlık en çok 10 kelimedir.",
        "Öz ve geniş özet uzunluğu şablondan okundu. İlk anahtar kelime bilim dalı olmalı.",
      ],
    },
    front: {
      note: "Derginin Word şablonundaki bölümler. Şablondaki yan sütun düz satır olarak eklenir; tarihleri, DOI'yi ve cilt bilgisini dergi doldurur.",
      pageLines: [
        header({ font: "Calibri", size: 9 }, "{sayfa}", "all", { right: true }),
        header({ font: "Calibri", size: 9 }, "{sayfa}", "even"),
        footer({ font: "Calibri", size: 9 }, "İlahiyat Tetkikleri Dergisi", "all", { italic: true, right: true }),
        footer({ font: "Calibri", size: 9 }, "İlahiyat Tetkikleri Dergisi", "even", { italic: true }),
      ],
      parts: [
        title("kapak", "Türkçe ve İngilizce başlık", [line({ ...flat, font: "Calibri", size: 20, bold: true, line: 1 }, "{baslik}"), line({ ...flat, font: "Calibri", size: 16, line: 1 }, "{baslikEn}", { after: 6 })]),
        title("yazar", "Yazar ve makale bilgileri", [
          line({ ...II, size: 10, bold: true }, "{yazar}"), line(II, "{kurum}, {sehir}"), line(II, "Sorumlu Yazar/Corresponding Author: {eposta}, ORCID: {orcid}"), line(II, "[Tezden üretildiyse yazın; değilse bu satırı silin]"),
          line(II, "Geliş Tarihi/Received:"), line(II, "Kabul Tarihi/Accepted:"), line(II, "Yayın Tarihi/Publication Date:"), line(II, "Atıf: [Soyadı, Adı]. “{baslik}”. İlahiyat Tetkikleri Dergisi [cilt/sayı] ([ay yıl]), [sayfa].", { after: 6 }),
        ]),
        section("oz", "Öz", [line(IH, "ÖZ", { heading: true }), line(I, "[Öz: en çok 250 kelime]")]),
        section("anahtar", "Anahtar Kelimeler", [line(I, "Anahtar Kelimeler: [5–8 kelime, ilki bilim dalı]")]),
        section("abstract", "Abstract", [line(IH, "ABSTRACT", { heading: true }), line(I, "[Abstract: at most 250 words]")]),
        section("keywords", "Keywords", [line(I, "Keywords: [5–8 keywords, the discipline first]")]),
        { ...title("beyan", "Beyanlar (kaynakçadan önce)", ["Etik Komite Onayı: [Kurul, tarih ve sayı; gerekmiyorsa belirtin]", "Katılımcı Onamı: [Gerekiyorsa]", "Yazar Katkıları: [Tek yazarlıysa bu satırı silin]", "Hakem Değerlendirmesi: Dış bağımsız.", "Çıkar Çatışması: [Varsa yazın; yoksa belirtin]", "Finansal Destek: [Varsa yazın; yoksa belirtin]", "Yapay Zekâ Kullanımı: [Kullanıldıysa araç ve aşama; kullanılmadıysa belirtin]"].map((t) => line({ ...II, size: 9, justify: true }, t, { italic: true }))), place: "beforeBibliography" },
        { ...section("extended", "Extended Summary (kaynakçadan sonra)", [line(IE, "EXTENDED SUMMARY", { bold: true, heading: true }), line({ ...IE, justify: true }, "[Extended summary: 600–750 words]")], "end"), ownLayout: true },
      ],
    },
  },
  {
    journal: {
      id: "sirnakifd", name: "Şırnak Üniversitesi İlahiyat Fakültesi Dergisi", publisher: "Şırnak Üniversitesi", url: DERGIPARK("sirnakifd"), ...both, updated: "2026-12-14", sources: ["sayfa", "şablon"],
      page: { ...A4, top: 2, right: 2, bottom: 2, left: 2 },
      body: SB,
      abstract: S,
      extended: SB,
      heading: { font: "Palatino Linotype", size: 12, bold: true },
      bibliography: { font: "Palatino Linotype", size: 11, line: 1, before: 4, after: 0, first: -1, left: 1, justify: true },
      footnote: { font: "Palatino Linotype", size: 9, line: 1 },
      styles: ["isnad-dipnotlu"],
      abstractWords: { min: 200, max: 250 }, extendedWords: { min: 600, max: 800 }, keywords: { min: 5 }, words: { max: 8000, scope: "main" },
      required: ["oz", "anahtar", "abstract", "keywords", "extended", "giris", "sonuc", "kaynakca"],
      notes: [
        "Kelime sınırı başvuru içindir; yayında 10.000. İngilizce makalede başvuruda 10.000, yayında 12.000; geniş özet istenmez ve Abstract, Öz'den önce gelir.",
        "Paragraftan önceki 6 nk ve kaynakçadaki 4 nk boşluk şablondan okundu. Kaynakça yeni sayfadan başlar.",
        "Yazar bilgisi çelişkili: yazım kuralları ilk başvuruda metinde bulunmasını istiyor, şablon o alanın boş bırakılmasını söylüyor; dergiye sorun.",
        "Arapça metinde Sakkal Majalla (metin 12, başlık 14, dipnot 10 punto) kullanılır. İlk anahtar kelime bilim dalı olmalı.",
      ],
    },
    front: {
      note: "Derginin Word şablonundaki bölümler; kapaktaki logo ve sayı bilgisi eklenmez. Extended Abstract şablonda metnin önündedir.",
      parts: [
        title("kapak", "Türkçe ve İngilizce başlık", [line({ ...SH, line: 1.15, before: 0, after: 6 }, "{baslik}"), line({ font: "Palatino Linotype", size: 10, line: 1.15, before: 0, after: 6 }, "{baslikEn}", { italic: true })]),
        title("yazar", "Yazar bilgileri", [line({ ...SK, size: 9, bold: true }, "{yazar}"), line(SK, "{unvan}, {kurum}, {sehir}"), line(SK, "{kurumEn}", { italic: true }), line(SK, "{eposta}"), line(SK, "ORCID: {orcid}", { after: 10 })]),
        section("oz", "Öz", [line(SH, "ÖZ", { heading: true, center: true }), line(S, "[Öz: 200–250 kelime]")]),
        section("anahtar", "Anahtar Kelimeler", [line(S, "Anahtar Kelimeler: [en az 5 kelime, ilki bilim dalı]")]),
        section("abstract", "Abstract", [line(SH, "ABSTRACT", { heading: true, center: true }), line(S, "[Abstract: 200–250 words]")]),
        section("keywords", "Keywords", [line(S, "Keywords: [at least 5 keywords, the discipline first]", { pageBreak: true })]),
        { ...section("extended", "Extended Abstract", [line(SH, "EXTENDED ABSTRACT", { heading: true }), line(SB, "[Extended abstract: 600–800 words]")]), ownLayout: true },
        { ...title("beyan", "Katkı, destek ve çatışma beyanı (kaynakçadan önce)", ["Yazar Katkı Oranı: [Birden çok yazar varsa yüzdeler]", "Destek ve Teşekkür: [Varsa]", "Çıkar Çatışması: [Varsa yazın; yoksa belirtin]"].map((t) => line(SB, t))), place: "beforeBibliography" },
      ],
    },
  },
  {
    journal: {
      id: "nazariyat", name: "Nazariyat İslam Felsefe ve Bilim Tarihi Araştırmaları Dergisi", publisher: "İstanbul Medeniyet Üniversitesi", url: DERGIPARK("nazariyat"), indexes: ["ESCI"], checked: "2026-12-23", sources: ["sayfa"],
      body: N,
      styles: ["chicago-notes-bibliography"],
      abstractWords: { min: 150, max: 200 }, keywords: { min: 5, max: 8 }, words: { max: 8000, scope: "all" },
      required: ["oz", "anahtar", "abstract", "keywords"],
      notes: [
        "Makale 5.000–8.000 kelime olmalı; neyin sayıldığı yazmıyor, Künye bütün metni sayar.",
        "Metin sola dayalı istenir (iki yana yaslı değil); Künye yalnız iki yana yaslamayı denetler, hizayı elle ayarlayın. Kenar boşluğu \"normal\" denmiş, ölçü verilmemiş; Künye kenarlara dokunmaz.",
        "Yazarın adı, kurumu ve e-postası yıldızlı (*) ilk dipnotta verilir; Künye bu dipnotu eklemez.",
        "Dergi makaleleri Türkçe ve İngilizce olarak ayrı ayrı yayımlar; İngilizce metin yazarın sorumluluğundadır. Arapça ifadelerde DİA imlası kullanılır.",
        "Dipnot, başlık ve kaynakça biçimi sayfada yazmıyor.",
      ],
    },
    front: {
      note: "Dergi şablon yayımlamıyor; yazım kuralları sayfasına göre hazırlandı. Yazar bilgisi yıldızlı ilk dipnota ve ayrı bir sayfaya yazılır; Künye bunları eklemez.",
      parts: [
        section("oz", "Türkçe başlık ve Öz", [line(N, "{baslik}", { bold: true }), line(N, "Öz", { bold: true, heading: true }), line(N, "[Öz: 150–200 kelime]")]),
        section("anahtar", "Anahtar Kelimeler", [line(N, "Anahtar Kelimeler: [5–8 kelime]")]),
        section("abstract", "İngilizce başlık ve Abstract", [line(N, "{baslikEn}", { bold: true }), line(N, "Abstract", { bold: true, heading: true }), line(N, "[Abstract: 150–200 words]")]),
        section("keywords", "Keywords", [line(N, "Keywords: [5–8 keywords]")]),
      ],
    },
  },
];
