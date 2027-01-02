/**
 * Journals of theology and Islamic studies that DergiPark tagged "TR Dizin" on 23.12.2026 and that
 * are not in dergiler.ts or dergi-esci.ts (W6.02). Read from each journal's own page and, where it
 * could be opened, its Word template; what is not stated is left out, contradictions are in `notes`.
 */
import type { Journal, ParaRule, SectionName } from "./dergiler.js";
import { type FrontMatter, type FrontPart, type JournalData, type Line, type PageLine, footer, header, line, section, title } from "./dergiparca.js";

const A4 = { width: 21, height: 29.7 };
const even = (cm: number) => ({ ...A4, top: cm, right: cm, bottom: cm, left: cm });
const TOOL = "Dergi bir atıf programı kullanılmasını istiyor ve programları adıyla sayıyor; Künye'nin kabul edilip edilmediğini dergiye sorun.";
const EITHER = "Sayfa İSNAD istiyor ama dipnotlu mu metin içi mi olacağını yazmıyor; Künye ikisini de kabul eder.";
const COUNT = "Kelime sınırına nelerin girdiği Künye'nin sayma seçeneklerine tam uymuyor; sınırı en yakın biçimde, öz, dipnot ve kaynakça hariç sayar.";
const NO_LENGTH = "Sayfada makale uzunluğu için sınır yazmıyor.";
const NEW_PAGE = "Kaynakça yeni sayfadan başlar.";
const FIRST_KEY = "İlk anahtar kelime bilim dalı olmalı.";
const ANONYMOUS = "Makalede yazar bilgisi bulunmaz.";
const NOTE = ["isnad-dipnotlu"], ISNAD = ["isnad-dipnotlu", "isnad-metinici"];
const REQUIRED: readonly SectionName[] = ["oz", "anahtar", "abstract", "keywords", "giris", "sonuc", "kaynakca"];

/** Font, size, line spacing, before/after (pt), first line (cm; negative: hanging), both sides aligned. */
const r = (font: string, size: number, line: number, before: number, after: number, first: number, left = first < 0 ? -first : 0): ParaRule => ({ font, size, line, before, after, first, left, justify: true });
const bold = (x: ParaRule, more: ParaRule = {}): ParaRule => ({ ...x, bold: true, ...more });
const words = (x: { readonly min?: number; readonly max?: number } | undefined, unit: string) => (!x ? unit : x.min === undefined ? `en fazla ${x.max} ${unit}` : x.max === undefined ? `en az ${x.min} ${unit}` : x.min === x.max ? `${x.min} ${unit}` : `${x.min}–${x.max} ${unit}`);
const wordsEn = (x: { readonly min?: number; readonly max?: number } | undefined, unit: string) => (!x ? unit : x.min === undefined ? `at most ${x.max} ${unit}` : x.max === undefined ? `at least ${x.min} ${unit}` : x.min === x.max ? `${x.min} ${unit}` : `${x.min}–${x.max} ${unit}`);

interface Usual {
  readonly note: string;
  /** The two titles. */
  readonly title: Partial<Line>;
  readonly titleEn?: Partial<Line>;
  readonly author?: readonly Partial<Line>[];
  /** Author lines only after acceptance. */
  readonly later?: boolean;
  readonly englishFirst?: boolean;
  /** Both titles at the top, before the author. */
  readonly together?: boolean;
  /** "Öz: …" on one line instead of a heading of its own. */
  readonly oneLine?: boolean;
  /** "Anahtar Kelimeler" is a heading of its own. */
  readonly keyHeading?: boolean;
  /** The text of Öz, where the journal's rule for it is not known. */
  readonly text?: ParaRule;
  readonly extended?: "front" | "end";
  readonly extra?: readonly FrontPart[];
  readonly pageLines?: readonly PageLine[];
}

type Own = Omit<Journal, "url" | "indexes" | "checked">;

/** Most journals want the same front page: titles, author, Öz, Anahtar Kelimeler, title, Abstract, Keywords. */
function entry(own: Own, u?: Usual): JournalData {
  const journal: Journal = { ...own, url: `https://dergipark.org.tr/tr/pub/${own.id}/writing-rules`, indexes: ["TR Dizin"], checked: "2026-12-23" };
  if (!u) return { journal };
  const text = own.abstract ?? u.text ?? {};
  const head = (name: SectionName, label: string) => line(own.headings?.[name] ?? own.heading ?? { bold: true }, label, own.noHeadingStyles ? {} : { heading: true });
  const abstract = (name: SectionName, label: string, hint: string) => (u.oneLine ? [line(text, `${label}: ${hint}`)] : [head(name, label), line(text, hint)]);
  const keys = (name: SectionName, label: string, hint: string) => (u.keyHeading ? [head(name, label), line(text, hint)] : [line(text, `${label}: ${hint}`)]);
  const name = title("kapak", "Türkçe başlık", [line({}, "{baslik}", { bold: true, center: true, ...u.title })]);
  const nameEn = title("kapakEn", "İngilizce başlık", [line({}, "{baslikEn}", { bold: true, center: true, ...u.title, ...u.titleEn })]);
  const tr = [section("oz", "Öz", abstract("oz", "Öz", `[Öz: ${words(own.abstractWords, "kelime")}]`)), section("anahtar", "Anahtar Kelimeler", keys("anahtar", "Anahtar Kelimeler", `[${words(own.keywords, "kelime")}]`))];
  const en = [section("abstract", "Abstract", abstract("abstract", "Abstract", `[Abstract: ${wordsEn(own.abstractWords, "words")}]`)), section("keywords", "Keywords", keys("keywords", "Keywords", `[${wordsEn(own.keywords, "keywords")}]`))];
  const author = u.author && { ...title("yazar", u.later ? "Yazar bilgileri (kabulden sonra)" : "Yazar bilgileri", u.author.map((x) => line({}, "{yazar}", x))), ...(u.later ? { later: true } : {}) };
  const first = u.together ? [name, nameEn, ...(author ? [author] : []), ...(u.englishFirst ? [...en, ...tr] : [...tr, ...en])] : u.englishFirst ? [nameEn, ...(author ? [author] : []), ...en, name, ...tr] : [name, ...(author ? [author] : []), ...tr, nameEn, ...en];
  const long = u.extended && { ...section("extended", "İngilizce geniş özet", [head("extended", "Extended Abstract"), line(own.extended ?? text, `[Extended abstract: ${wordsEn(own.extendedWords, "words")}]`)], u.extended) };
  const front: FrontMatter = { note: u.note, parts: [...first, ...(long ? [long] : []), ...(u.extra ?? [])], ...(u.pageLines ? { pageLines: u.pageLines } : {}) };
  return { journal, front };
}

/** Name and institution lines under the title. */
const author = (name: Partial<Line>, info: Partial<Line>): Partial<Line>[] => [name, { ...info, text: "{unvan}, {kurum}, {sehir}, {eposta}, https://orcid.org/{orcid}" }];
const before = (id: string, label: string, lines: Line[]): FrontPart => ({ ...title(id, label, lines), place: "beforeBibliography" });
const pages = (font: string, size: number, more: Partial<Line> = {}, where = footer): PageLine[] => [where({ font, size }, "{sayfa}", "all", more)];
/** "4 • Türkçe başlık" on even, "İngilizce başlık • 5" on odd pages. */
const running = (rule: ParaRule): PageLine[] => [header(rule, "{sayfa} • {baslik}", "even"), header(rule, "{baslikEn} • {sayfa}", "all", { right: true })];

const TR = "Times New Roman", PAL = "Palatino Linotype", GEN = "Gentium Plus", CAM = "Cambria", ISN = "ISNAD Font";

export const TRDIZIN: readonly JournalData[] = [
  entry({
    id: "akif", name: "Akif", publisher: "Necmettin Erbakan Üniversitesi", updated: "2026-08-16", sources: ["sayfa", "şablon"],
    page: { ...A4, top: 2.5, right: 2, bottom: 2, left: 2 },
    body: r(CAM, 12, 1, 0, 6, 1), abstract: r(CAM, 9, 1, 4, 4, 0),
    heading: { font: CAM, size: 12, bold: true, before: 12, after: 6, first: 1, left: 0 },
    footnote: { font: CAM, size: 10, line: 1, justify: true },
    styles: ISNAD, abstractWords: { min: 150, max: 200 }, keywords: { min: 5, max: 5 }, words: { max: 9000, scope: "all" }, required: REQUIRED,
    notes: ["Başlık numaraları elle yazılır; üçüncü düzey başlık 11 puntodur (Künye bütün başlıkları 12 punto yapar).", "Blok alıntı 11 punto ve soldan 1 cm içeridedir. " + ANONYMOUS, EITHER, TOOL],
  }, {
    note: "Derginin şablonundaki sıra. Şablonda öz, makale bilgileriyle birlikte bir tablodadır; Künye özü paragraf, makale bilgilerini ayrı bir tablo olarak ekler. Yazar bilgisi istenmiyor.",
    title: { font: CAM, size: 14, line: 1, before: 6, after: 6 }, titleEn: { size: 12, before: 2, after: 2 },
    extra: [title("bilgi", "Makale bilgileri tablosu", [line({ font: CAM, size: 9 }, "", { table: [["Geliş Tarihi", ""], ["Kabul Tarihi", ""], ["Yayın Tarihi", ""]] })])],
    pageLines: [
      header({ font: CAM, size: 10 }, "{baslik}", "even", { center: true, italic: true }),
      footer({ font: CAM, size: 10 }, "Akif [cilt/sayı] ([yıl]), [sayfa aralığı]", "all", { center: true, italic: true }), footer({ font: CAM, size: 10 }, "{sayfa}", "all", { right: true }),
      footer({ font: CAM, size: 10 }, "Akif [cilt/sayı] ([yıl]), [sayfa aralığı]", "even", { center: true, italic: true }), footer({ font: CAM, size: 10 }, "{sayfa}", "even", { right: true }),
      header({ font: CAM, size: 10 }, "e-ISSN: 2149-0015", "first", { right: true }),
    ],
  }),
  entry({
    id: "amailad", name: "Amasya İlahiyat Dergisi", publisher: "Amasya Üniversitesi", updated: "2026-07-23", sources: ["sayfa", "şablon"],
    page: { ...A4, top: 3, right: 2.5, bottom: 3, left: 2.5 },
    body: r(PAL, 11, 1.33, 6, 6, 1), abstract: r(PAL, 10, 1.33, 0, 0, 0),
    heading: { font: PAL, size: 11, bold: true, before: 6, after: 6, first: 1, left: 0 },
    headings: { oz: { font: PAL, size: 11, bold: true, before: 6, after: 6, first: 0, left: 0 }, abstract: { font: PAL, size: 11, bold: true, before: 6, after: 6, first: 0, left: 0 } },
    bibliography: r(PAL, 11, 1, 6, 6, -1), footnote: r(PAL, 9, 1.17, 0.3, 0, -0.5),
    styles: NOTE, abstractWords: { min: 300, max: 500 }, keywords: { min: 5, max: 8 }, words: { max: 10000, scope: "all" }, required: REQUIRED,
    notes: ["Satır aralığı tam 16 nk (dipnotta 14 nk) isteniyor; Künye bunu 1,33 ve 1,17 olarak yazar.", `${FIRST_KEY} ${NEW_PAGE}`, "Arapça metin Traditional Arabic, 14 punto yazılır."],
  }, {
    together: true, note: "Şablondaki sıra: önce İngilizce, sonra Türkçe öz. Sayfa numarası ve üst yazı kuralı bulunamadı.", englishFirst: true,
    title: { font: PAL, size: 11, before: 6, after: 6 }, author: author({ font: PAL, size: 11, center: true }, { font: PAL, size: 9, center: true }),
  }),
  entry({
    id: "artukluakademi", name: "Artuklu Akademi", publisher: "Mardin Artuklu Üniversitesi", updated: "2026-12-13", sources: ["sayfa", "şablon"],
    page: { ...A4, top: 3, right: 2, bottom: 2, left: 2 },
    body: r("Book Antiqua", 11, 1.15, 0, 0, 1), abstract: r("Book Antiqua", 9, 1.15, 0, 0, 0, 1),
    heading: { font: "Book Antiqua", size: 12, bold: true, before: 12, after: 0, first: 1, left: 0 },
    headings: Object.fromEntries((["oz", "anahtar", "abstract", "keywords"] as const).map((x) => [x, { font: "Book Antiqua", size: 9, bold: true, before: 12, after: 0, first: 0, left: 1 }])),
    bibliography: r("Book Antiqua", 11, 1, 0, 6, -1.5), footnote: { font: "Book Antiqua", size: 8, line: 1, first: -0.4, left: 0.4, justify: true },
    styles: NOTE, abstractWords: { min: 250, max: 300 }, keywords: { min: 5, max: 5 }, words: { max: 8000, scope: "main" }, required: REQUIRED,
    notes: ["Makale kaynakça hariç 5.000–8.000 kelime olmalı. " + COUNT, "En az 5 maddelik \"Öne Çıkanlar\" isteniyor (şablon 4 satır gösteriyor). Temmuz 2025'ten beri geniş özet istenmiyor.", ANONYMOUS],
  }, {
    keyHeading: true, note: "Derginin şablonundaki sıra. Yazar bilgisi istenmiyor.",
    title: { font: "Book Antiqua", size: 12, before: 18, after: 12 },
    extra: [title("one", "Öne Çıkanlar", [line({ font: "Book Antiqua", size: 9, before: 12, after: 0, first: 0, left: 1 }, "Öne Çıkanlar", { bold: true }), ...Array.from({ length: 5 }, () => line({ font: "Book Antiqua", size: 9, line: 1.15, before: 0, after: 0, first: 0, left: 1 }, "• [Öne çıkan bulgu]"))])],
    pageLines: pages("Book Antiqua", 8, {}, header),
  }),
  entry({
    id: "atebe", name: "ATEBE", publisher: "Ankara Sosyal Bilimler Üniversitesi", updated: "2025-12-14", sources: ["sayfa", "şablon"],
    page: { ...A4, top: 4, right: 3.5, bottom: 4, left: 3.5 },
    body: r(ISN, 10, 1.15, 6, 6, 1), abstract: r(ISN, 9, 1.15, 0, 0, 0), heading: { font: ISN, size: 10, bold: true, first: 1, left: 0 },
    bibliography: r(ISN, 10, 1, 6, 6, -1), footnote: r(ISN, 9, 1, 0, 0, -0.5),
    styles: ISNAD, noHeadingStyles: true, abstractWords: { min: 350, max: 400 }, keywords: { min: 5, max: 8 }, words: { max: 10000, scope: "main" }, required: REQUIRED,
    notes: ["Kenar boşluğunda sayfa ile şablon farklı: sayfa üst-alt 4, yan 3,5 cm; şablon 2,5 ve 3 cm. Sayfadaki esas alındı.", "Makale öz, kaynakça ve ekler hariç 3.000–10.000 kelime olmalı. Otomatik başlık, üst ve alt bilgi, sayfa numarası istenmiyor.", "Yazı tipi Word'le gelmez; İSNAD'ın sitesinden indirilip kurulmalı."],
  }, {
    note: "Derginin sırası. Yazar adı ilk sayfada bulunur; üst ve alt yazı istenmiyor.",
    title: { font: ISN, size: 10.5 }, author: author({ font: ISN, size: 10, center: true }, { font: ISN, size: 9, center: true }),
  }),
  entry({
    id: "auifd", name: "Ankara Üniversitesi İlahiyat Fakültesi Dergisi", publisher: "Ankara Üniversitesi", updated: "2026-11-18", sources: ["sayfa"],
    body: { font: CAM, size: 11, line: 1.5 },
    styles: ["chicago-notes-bibliography"], noHeadingStyles: true, abstractWords: { min: 200, max: 250 }, keywords: { min: 5, max: 7 }, words: { max: 11000, scope: "all" }, required: ["oz", "anahtar", "abstract", "keywords", "kaynakca"],
    notes: ["Dergi Chicago'nun 18. baskısını kendi rehberindeki değişikliklerle kullanıyor; Künye genel Chicago (dipnotlu) biçimini yazar, sonucu rehberle karşılaştırın.", "Makale 5.000–11.000 kelime olmalı. Bütün metin normal stilde yazılır; transkripsiyonda IJMES esastır. " + ANONYMOUS, "Derginin PDF rehberindeki ek kurallar okunamadı."],
  }, { note: "Öz bölümlerinin biçimi sayfada yazmıyor; sıra ve biçim en yalın hâliyle hazırlandı.", title: { font: CAM, size: 11 }, text: { font: CAM, size: 11, line: 1.5 } }),
  entry({
    id: "beuifd", name: "BEÜ İlahiyat Fakültesi Dergisi", publisher: "Zonguldak Bülent Ecevit Üniversitesi", updated: "2026-06-08", sources: ["sayfa", "şablon"],
    page: even(2.5), body: r(GEN, 10.5, 1, 0, 6, 0.5), abstract: r(GEN, 9.5, 1, 0, 6, 0, 1.5),
    heading: { font: GEN, size: 10.5, bold: true, before: 0, after: 6, first: 0, left: 0 },
    bibliography: { font: GEN, size: 10.5, before: 0, after: 6, first: -0.5, left: 0.5 }, footnote: { font: GEN, size: 8.5, first: -0.5, left: 0.5 },
    styles: ISNAD, abstractWords: { min: 450, max: 600 }, keywords: { min: 5 }, words: { max: 10000, scope: "all" }, required: REQUIRED,
    notes: ["Makale 6.000–10.000 kelime olmalı.", `${FIRST_KEY} ${NEW_PAGE}`, "Öz metni şablonda italiktir.", EITHER + " Şablonda dipnot kullanılıyor."],
  }, {
    together: true, oneLine: true, note: "Derginin şablonundaki sıra.",
    title: { font: GEN, size: 12 }, author: author({ font: GEN, size: 9.5, center: true }, { font: GEN, size: 9, center: true }),
  }),
  entry({
    id: "bozifder", name: "Bozok Üniversitesi İlahiyat Fakültesi Dergisi", publisher: "Yozgat Bozok Üniversitesi", updated: "2026-11-17", sources: ["sayfa", "şablon"],
    page: even(2.5), body: r(TR, 12, 1.15, 0, 6, 1), abstract: r(TR, 10, 1, 0, 6, 0),
    heading: { font: TR, size: 12, bold: true, before: 12, after: 6, first: 1, left: 0 },
    headings: { oz: { font: TR, size: 10, bold: true, before: 12, after: 6, first: 0, left: 0 }, abstract: { font: TR, size: 10, bold: true, before: 12, after: 6, first: 0, left: 0 } },
    bibliography: { font: TR, size: 12, before: 0, after: 6, first: -1.25, left: 1.25, justify: true }, footnote: { font: TR, size: 10, line: 1 },
    styles: ISNAD, abstractWords: { min: 250, max: 500 }, keywords: { min: 5 }, words: { max: 9000, scope: "all" }, required: REQUIRED,
    notes: ["Makale 4.000–9.000 kelime olmalı.", "Yazı tipi, punto ve aralıklar şablondan okundu.", EITHER],
  }, { note: "Derginin şablonundaki sıra.", title: { font: TR, size: 14, center: false, before: 24, after: 6 }, titleEn: { size: 13, italic: true, before: 6, after: 12 } }),
  entry({
    id: "buifd", name: "Bingöl Üniversitesi İlahiyat Fakültesi Dergisi", publisher: "Bingöl Üniversitesi", updated: "2026-07-19", sources: ["sayfa"],
    page: { top: 3.5, right: 2.5, bottom: 3.5, left: 2.5 },
    body: r(PAL, 11, 1.15, 6, 6, 1.25), abstract: r(PAL, 9, 1, 6, 6, 0), heading: { font: PAL, size: 11, bold: true, line: 1.5, before: 6, after: 6, first: 1.25, left: 0 },
    bibliography: r(PAL, 11, 1.15, 0, 0, -1.25), footnote: { font: PAL, size: 9, line: 1, before: 4, after: 4, justify: true },
    styles: NOTE, abstractWords: { min: 200, max: 300 }, keywords: { min: 5, max: 8 }, words: { max: 10000, scope: "all" }, required: REQUIRED,
    notes: ["Dergi kendi şablonunun kullanılmasını zorunlu tutuyor ama sayfada şablonun bağlantısı bulunamadı; şablonu dergiden isteyin.", NEW_PAGE],
  }, { note: "Şablon bulunamadığı için yazım kuralları sayfasına göre hazırlandı.", title: { font: PAL, size: 11, before: 12, after: 18 } }),
  entry({
    id: "cuilah", name: "Çukurova Üniversitesi İlahiyat Fakültesi Dergisi", publisher: "Çukurova Üniversitesi", updated: "2026-07-24", sources: ["sayfa", "şablon"],
    page: even(2.5), body: r(CAM, 11, 1, 0, 6, 1.25), abstract: r(CAM, 11, 1, 0, 6, 1.25), heading: { font: CAM, size: 11, bold: true, line: 1, before: 0, after: 6, first: 1.25, left: 0 },
    footnote: { font: CAM, size: 9, line: 1 },
    styles: ["isnad-dipnotlu", "isnad-metinici", "apa", "chicago-notes-bibliography"], abstractWords: { min: 120, max: 150 }, extendedWords: { min: 500, max: 750 }, keywords: { min: 3, max: 5 }, words: { max: 9000, scope: "all" }, required: [...REQUIRED, "extended"],
    notes: ["Makale 25 sayfayı da geçmemeli.", "Dergi APA, Chicago ve İSNAD'dan birini seçtiriyor; belge bunlardan birindeyse Künye atıf stiline dokunmaz.", ANONYMOUS],
  }, {
    note: "Derginin sırası; yapılandırılmış İngilizce özet makalenin sonuna eklenir. Yazar bilgisi istenmiyor.", extended: "end",
    title: { font: CAM, size: 11 }, titleEn: { bold: false, italic: true },
    pageLines: [header({ font: CAM, size: 10 }, "ÇÜİFD [cilt/sayı] ([yıl]), [sayfa aralığı].")],
  }),
  entry({
    id: "da", name: "Dini Araştırmalar", publisher: "Motif Yayıncılık", updated: "2026-08-03", sources: ["sayfa", "şablon"],
    page: even(2.5), body: r(PAL, 12, 1.5, 6, 6, 1.25), abstract: { font: PAL, size: 12, justify: true }, heading: { font: PAL, size: 12, bold: true },
    bibliography: r(PAL, 12, 1, 0, 0, -1.25),
    styles: ["chicago-notes-bibliography"], abstractWords: { min: 350, max: 500 }, keywords: { min: 5, max: 8 }, words: { max: 9000, scope: "all" }, required: REQUIRED,
    notes: ["Sayfa yalnız \"Chicago 18\" diyor; Künye dipnotlu Chicago biçimini kullanır.", "Başlık büyük harfle ve en çok 10–12 kelimedir. Kaynakçanın başlığı şablonda \"Kaynaklar | References\"tır. " + NEW_PAGE],
  }, {
    keyHeading: true, note: "Derginin şablonundaki sıra ve üst yazılar.",
    title: { font: PAL, size: 12 }, author: author({ font: PAL, size: 12, center: true }, { font: PAL, size: 10, center: true }),
    pageLines: [...running({ font: PAL, size: 10 }), footer({ font: PAL, size: 10 }, "https://dergipark.org.tr/tr/pub/da", "even"), footer({ font: PAL, size: 10 }, "Dini Araştırmalar | ISSN: 1301-966-X", "all")],
  }),
  entry({
    id: "darulfunun", name: "darulfunun ilahiyat", publisher: "İstanbul Üniversitesi", updated: "2026-03-05", sources: ["sayfa"],
    page: even(2.5), body: { font: TR, size: 10, line: 1.5, first: 0, left: 0, justify: true },
    styles: ["chicago-notes-bibliography"], abstractWords: { min: 150, max: 200 }, extendedWords: { min: 1000, max: 1500 }, keywords: { min: 5, max: 8 }, words: { max: 8000, scope: "main" }, required: ["oz", "anahtar", "abstract", "keywords", "extended", "kaynakca"],
    notes: ["Makale kaynakça hariç 5.000–8.000 kelime olmalı. " + COUNT, "Sayfa paragraf aralığını \"0,6 nk\" diye yazıyor; ne kastedildiği anlaşılmadığından Künye aralığı denetlemez.", "Sayfa Chicago'nun 17. baskısını istiyor; Künye dipnotlu Chicago biçimini kullanır."],
  }, { note: "Yazım kuralları sayfasına göre hazırlandı; geniş özetin yeri sayfada yazmıyor, metnin önüne eklenir.", extended: "front", title: { font: TR, size: 10 }, text: { font: TR, size: 10, line: 1.5, first: 0, left: 0, justify: true } }),
  entry({
    id: "ded", name: "Değerler Eğitimi Dergisi", publisher: "Ensar Neşriyat", updated: "2025-09-08", sources: ["sayfa", "şablon"],
    page: even(2.5), body: r(TR, 12, 1.5, 6, 6, 0.5), abstract: { font: TR, size: 10 }, heading: { font: TR, size: 12, bold: true },
    styles: ["apa"], abstractWords: { max: 200 }, keywords: { min: 3, max: 5 }, words: { max: 8000, scope: "main" }, required: ["oz", "anahtar", "abstract", "keywords", "kaynakca"],
    notes: ["Sayfa ile şablon farklı: sayfa Times New Roman, 1,5 satır, 6/6 nk; şablon Cambria, tek satır, 3/3 nk. Sayfadaki esas alındı.", "Makale kaynakça ve öz hariç en çok 8.000 kelime. " + COUNT, "Birinci düzey başlık ortalı, ikincisi sola yaslı, üçüncüsü girintilidir; başlıklar numaralanmaz. Künye başlıkların hizasını değiştirmez.", "Ayrıca 1.500 kelimelik İngilizce geniş özet isteniyor; Künye onun uzunluğunu denetlemez."],
  }, { note: "Derginin sayfasına göre hazırlandı.", title: { font: TR, size: 12 }, extra: [section("extended", "İngilizce geniş özet", [line({ font: TR, size: 12, bold: true }, "Extended Abstract", { heading: true }), line({ font: TR, size: 10 }, "[Extended abstract: 1500 words]")], "end")] }),
  entry({
    id: "dergiabant", name: "Dergiabant", publisher: "Bolu Abant İzzet Baysal Üniversitesi", updated: "2026-05-31", sources: ["sayfa", "şablon"],
    page: { ...A4, top: 1.25, right: 2.25, bottom: 3, left: 2.25 },
    body: r(PAL, 10, 1, 6, 6, 0), abstract: r(PAL, 9.5, 1.15, 3, 3, 0), heading: { font: PAL, size: 12, bold: true, line: 1, before: 6, after: 6, first: 0, left: 0 },
    bibliography: r(PAL, 10, 1, 6, 6, -1), footnote: { font: PAL, size: 8, line: 1, before: 0, after: 0 },
    styles: NOTE, abstractWords: { max: 150 }, keywords: { max: 5 }, words: { max: 10000, scope: "all" }, required: REQUIRED,
    notes: ["Makale 6.000–10.000 kelime olmalı. " + FIRST_KEY, "Giriş ve Sonuç da numaralanır, Kaynaklar numaralanmaz. Sonuç bir sayfayı aşmaz. Kaynakçanın başlığı \"Kaynaklar\"dır ve yeni sayfaya alınmaz.", "Blok alıntı 9 punto, iki yandan 1 cm içeridedir. Arapça Traditional Arabic'tir (metin 14, dipnot 10). " + ANONYMOUS],
  }, { together: true, note: "Derginin rehberindeki sıra. Yazar bilgisi ayrı bir forma yazılır.", title: { font: PAL, size: 10, line: 1.15, before: 0, after: 10 }, titleEn: { bold: false } }),
  entry({
    id: "deuifd", name: "Dokuz Eylül Üniversitesi İlahiyat Fakültesi Dergisi", publisher: "Dokuz Eylül Üniversitesi", updated: "2026-10-29", sources: ["sayfa", "şablon"],
    page: { ...A4, top: 1.2, right: 1.8, bottom: 1.2, left: 1.8 },
    body: r("Garamond", 12, 1, 0, 6, 1), abstract: { font: "Garamond", size: 11, justify: true }, heading: { font: "Garamond", size: 12, bold: true, before: 0, after: 6, first: 1, left: 0 },
    bibliography: { font: "Garamond", size: 12, before: 0, after: 6, first: -1, left: 1, justify: true }, footnote: r("Garamond", 10, 1, 3, 3, -0.6),
    styles: ISNAD, abstractWords: { max: 150 }, keywords: { min: 5, max: 5 }, words: { max: 9000, scope: "all" }, required: REQUIRED,
    notes: ["Üst kenar boşluğu sayfada 1,2, şablonda 2,5 cm; sayfadaki esas alındı.", EITHER],
  }, {
    note: "Derginin şablonundaki sıra.",
    title: { font: "Garamond", size: 12 }, author: author({ font: "Garamond", size: 12, bold: true, right: true }, { font: "Garamond", size: 10, right: true }),
    pageLines: [header({ font: "Garamond", size: 8 }, "• {sayfa}", "all", { right: true })],
  }),
  entry({
    id: "did", name: "Diyanet İlmî Dergi", publisher: "Diyanet İşleri Başkanlığı", updated: "2026-05-15", sources: ["sayfa", "şablon"],
    page: even(2.5), body: { font: TR, size: 12, line: 1.15 }, heading: { font: TR, size: 12, bold: true }, footnote: { font: TR, size: 9, line: 1 },
    styles: ISNAD, keywords: { min: 5, max: 8 }, required: ["oz", "anahtar", "abstract", "keywords", "kaynakca"],
    notes: ["Türkçe öz 200, İngilizce Abstract 250, geniş özet (Summary) 800 kelimedir; geniş özet Giriş'ten önce gelir. Künye bu üç uzunluğu denetlemez, kendiniz sayın.", EITHER, NO_LENGTH],
  }, {
    note: "Derginin sırası. Geniş özet Giriş'ten önce gelir.",
    title: { font: TR, size: 12 }, author: author({ font: TR, size: 12, center: true }, { font: TR, size: 9, center: true }), text: { font: TR, size: 12, line: 1.15 },
    extra: [section("extended", "Summary (geniş özet)", [line({ font: TR, size: 12, bold: true }, "Extended Summary", { heading: true }), line({ font: TR, size: 12, line: 1.15 }, "[Summary: 800 words]")])],
  }),
  entry({
    id: "duid", name: "Düzce İlahiyat Dergisi", publisher: "Düzce Üniversitesi", sources: ["sayfa", "şablon"],
    page: { ...A4, top: 2.29, right: 1.5, bottom: 2.12, left: 1.5 },
    body: r(CAM, 10, 1, 0, 6, 0.5), abstract: { font: CAM, size: 9, line: 1, after: 6, justify: true }, heading: { font: CAM, size: 10, bold: true, before: 12, after: 6 },
    bibliography: { font: CAM, size: 10, before: 0, after: 0, first: -1, left: 1, justify: true }, footnote: { font: CAM, size: 8 },
    styles: ISNAD, abstractWords: { min: 150, max: 250 }, keywords: { min: 5 }, words: { max: 9000, scope: "main" }, required: REQUIRED,
    notes: ["Makale öz ve kaynakça hariç en çok 9.000 kelime. " + COUNT, "İlahiyat ve tarihte dipnotlu, psikoloji, sosyoloji ve eğitimde metin içi İSNAD yaygındır.", "Kenar boşlukları, yazı tipi ve punto şablondan okundu. Kaynakçanın başlığı \"Kaynakça | References\"tır.", TOOL],
  }, {
    together: true, note: "Derginin şablonundaki sıra. Beyanlar Kaynakça'dan önce gelir.", title: { font: CAM, size: 12 },
    extra: [before("beyan", "Beyanlar", [line({ font: CAM, size: 10, bold: true, before: 12, after: 6 }, "Beyanlar"), ...["Etik Beyan: [Derginin istediği metin]", "Çıkar Çatışması: [Varsa yazın; yoksa belirtin]", "Finansman: [Varsa fon; yoksa belirtin]"].map((t) => line({ font: CAM, size: 9 }, t))])],
    pageLines: pages(CAM, 10, { center: true }),
  }),
  entry({
    id: "emakalat", name: "e-Makâlât Mezhep Araştırmaları Dergisi", updated: "2026-10-23", sources: ["sayfa"],
    body: {}, styles: NOTE, abstractWords: { min: 100, max: 200 }, keywords: { min: 5, max: 5 }, required: ["oz", "anahtar", "abstract", "keywords", "kaynakca"],
    notes: ["Sayfa yazı tipi, punto, aralık ve kenar boşluğu vermiyor, yazardan özel biçimlendirme yapmamasını istiyor; Künye metnin biçimine dokunmaz.", "Başlık numaraları elle yazılır. Kaynakça tek liste hâlinde verilir, türlere bölünmez.", NO_LENGTH],
  }, { note: "Sayfa yalnız hangi bölümlerin isteneceğini yazıyor; sıra en yaygın biçimiyle hazırlandı.", title: {} }),
  entry({
    id: "esoguifd", name: "Eskişehir Osmangazi Üniversitesi İlahiyat Fakültesi Dergisi", publisher: "Eskişehir Osmangazi Üniversitesi", updated: "2026-10-10", sources: ["sayfa", "şablon"],
    page: { width: 16, height: 24, top: 2.5, right: 1.8, bottom: 1.2, left: 1.8 },
    body: r(GEN, 9, 1, 0, 6, 0.5), abstract: r(GEN, 8, 1, 0, 0, 0), heading: { font: GEN, size: 10, bold: true, before: 6, after: 6, first: 0, left: 0.5 },
    headings: Object.fromEntries((["oz", "anahtar", "abstract", "keywords"] as const).map((x) => [x, { font: GEN, size: 8, bold: true, before: 12, after: 6 }])),
    bibliography: { font: GEN, size: 8, before: 0, after: 2, first: -1, left: 1.5, justify: true }, footnote: { font: GEN, size: 7, first: -0.25, left: 0.25 },
    styles: ISNAD, abstractWords: { min: 450, max: 600 }, keywords: { min: 5, max: 7 }, words: { max: 9000, scope: "all" }, required: REQUIRED,
    notes: ["Dipnotlu ya da metin içi İSNAD'dan biri seçilir."],
  }, {
    keyHeading: true, note: "Derginin şablonundaki sıra ve üst yazılar.",
    title: { font: GEN, size: 12, before: 12, after: 12 }, author: author({ font: GEN, size: 10, center: true }, { font: GEN, size: 7, center: true }),
    pageLines: [
      ...running({ font: GEN, size: 8 }), header({ font: GEN, size: 8 }, "Eskişehir Osmangazi Üniversitesi İlahiyat Fakültesi Dergisi [cilt/sayı] ([ay yıl]) | [makale türü]", "first", { italic: true }),
      footer({ font: GEN, size: 7 }, "https://dergipark.org.tr/tr/pub/esoguifd", "even", { italic: true, center: true }),
      ...(["all", "first"] as const).map((p) => footer({ font: GEN, size: 7 }, "Eskişehir Osmangazi Üniversitesi İlahiyat Fakültesi Dergisi | ISSN: 2147-8171 | e-ISSN: 2980-1109", p, { italic: true, center: true })),
    ],
  }),
  entry({
    id: "firatilahiyat", name: "Fırat Üniversitesi İlahiyat Fakültesi Dergisi", publisher: "Fırat Üniversitesi", updated: "2026-12-13", sources: ["sayfa", "şablon"],
    page: even(3), body: r(GEN, 10, 1.17, 0.3, 0, 0.5), abstract: r(GEN, 10, 1.17, 0.3, 0, 0), heading: { font: GEN, size: 10, bold: true, before: 0.3, after: 0, first: 0.5, left: 0 },
    bibliography: { font: GEN, size: 10, line: 1.17, first: -0.5, left: 0.5, justify: true }, footnote: { font: GEN, size: 8, line: 0.83, before: 0.3, after: 0 },
    styles: ISNAD, abstractWords: { min: 550, max: 600 }, keywords: { min: 5 }, words: { max: 9000, scope: "all" }, required: REQUIRED,
    notes: ["Satır aralığı tam 14 nk (dipnotta 10 nk) isteniyor; Künye bunu 1,17 ve 0,83 olarak yazar.", "Yazar bilgisi çelişkili: sayfa ilk sayfada istiyor, şablon yasaklıyor. Dergiye sorun.", NEW_PAGE, EITHER],
  }, {
    oneLine: true, note: "Şablondaki sıra: önce İngilizce, sonra Türkçe öz. Yazar bilgisi sayfada isteniyor, şablonda yasak; bu yüzden işaretsiz gelir.", englishFirst: true,
    title: { font: GEN, size: 10 }, author: author({ font: GEN, size: 10, center: true }, { font: GEN, size: 8, center: true }), later: true,
    extra: [before("beyan", "Katkı, destek ve çıkar çatışması tablosu", [line({ font: GEN, size: 8 }, "", { table: [["Yazar Katkıları", "[Birden çok yazar varsa yüzdeler]"], ["Finansman", "[Varsa fon; yoksa belirtin]"], ["Çıkar Çatışması", "[Varsa yazın; yoksa belirtin]"]] })])],
    pageLines: pages(GEN, 10, { center: true }),
  }),
  entry({
    id: "gifad", name: "Gümüşhane Üniversitesi İlahiyat Fakültesi Dergisi", publisher: "Gümüşhane Üniversitesi", updated: "2026-09-04", sources: ["sayfa", "şablon"],
    page: even(2.5), body: r(PAL, 10, 1, 6, 0, 1), abstract: { font: PAL, size: 8, line: 1, before: 6, after: 0, justify: true }, heading: { font: PAL, size: 10, bold: true, before: 6, after: 0 },
    bibliography: r(PAL, 10, 1, 6, 0, -1),
    styles: ["isnad-metinici"], abstractWords: { min: 250, max: 350 }, keywords: { min: 5, max: 8 }, words: { max: 8000, scope: "main" }, required: REQUIRED,
    notes: ["Öz ve kaynakça hariç gönderimde en çok 7.000, yayında 8.000 kelime; Künye 8.000'i denetler. " + COUNT, NEW_PAGE, "Arapça Traditional Arabic'tir (metin 12, dipnot 10)."],
  }, {
    note: "Derginin şablonundaki sıra ve üst yazılar.",
    title: { font: PAL, size: 12 }, titleEn: { size: 8 }, author: author({ font: PAL, size: 10, center: true }, { font: PAL, size: 8, center: true }),
    pageLines: [header({ font: PAL, size: 8 }, "[Yazar soyadı] / Gümüşhane Üniversitesi İlahiyat Fakültesi Dergisi, [cilt] ([sayı]) [yıl]"), ...pages(PAL, 10)],
  }),
  entry({
    id: "hadith", name: "HADITH", updated: "2026-12-08", sources: ["sayfa", "şablon"],
    page: { ...A4, top: 2.54, right: 3.17, bottom: 2.54, left: 3.17 },
    body: r(GEN, 11, 1.15, 3, 3, 1), abstract: r(GEN, 10, 1, 0, 2, 0), heading: { font: GEN, size: 11, bold: true, line: 1, before: 12, after: 0, first: 1, left: 0 },
    headings: { oz: { font: GEN, size: 10, bold: true, line: 1, before: 12, after: 0, first: 0, left: 0 }, abstract: { font: GEN, size: 10, bold: true, line: 1, before: 12, after: 0, first: 0, left: 0 }, kaynakca: { font: GEN, size: 11, bold: true, line: 1, before: 12, after: 0, first: 0, left: 0 } },
    bibliography: r(GEN, 10, 1, 0, 6, -1), footnote: r(GEN, 9, 1, 0, 2, -0.4),
    styles: NOTE, abstractWords: { min: 150, max: 200 }, keywords: { min: 5, max: 5 }, words: { max: 9000, scope: "all" }, required: ["oz", "anahtar", "abstract", "keywords", "giris", "kaynakca"],
    notes: ["Sayfa düzeni, yazı tipi ve aralıklar derginin şablonundan okundu. Öz metni şablonda italiktir.", NEW_PAGE, "Dipnotları elle yazılmış makaleler iade ediliyor. " + TOOL],
  }, { note: "Şablondaki sıra: önce İngilizce, sonra Türkçe başlık ve öz.", englishFirst: true, title: { font: GEN, size: 10, before: 3, after: 3 }, pageLines: pages(GEN, 10, { center: true }, header) }),
  entry({
    id: "hij", name: "Harran İlahiyat Dergisi", publisher: "Harran Üniversitesi", updated: "2026-07-01", sources: ["sayfa"],
    page: { top: 3.3, right: 3.3, bottom: 3.3, left: 3.3 }, body: { font: CAM, size: 11, line: 1.15, before: 0, after: 6, first: 1 }, abstract: { font: CAM, size: 10.5, before: 0, after: 6, first: 0, left: 1 },
    bibliography: { font: CAM, size: 10.5, first: -1, left: 1 }, footnote: { font: CAM, size: 9, first: -0.35, left: 0.35 },
    styles: ISNAD, abstractWords: { min: 350, max: 500 }, words: { max: 10000, scope: "all" }, required: ["oz", "anahtar", "abstract", "keywords", "kaynakca"],
    notes: ["Gönderimde en çok 9.000, yayında 10.000 kelime; Künye 10.000'i denetler.", "Öz sağdan da 1 cm içeridedir. Otomatik numaralandırma kullanılmaz.", EITHER],
  }, { note: "Yazım kuralları sayfasına göre hazırlandı.", title: { font: CAM, size: 11 } }),
  entry({
    id: "ihad", name: "İslam Hukuku Araştırmaları Dergisi", publisher: "Gençleri Evlendirme ve Mehir Vakfı", updated: "2026-08-22", sources: ["sayfa", "şablon"],
    page: even(3), body: r(ISN, 10, 1, 6, 6, 1), abstract: r(ISN, 10, 1, 0, 0, 0), heading: { font: ISN, size: 10, bold: true, before: 6, after: 6, first: 1, left: 0 },
    bibliography: r(ISN, 10, 1, 0, 0, -1), footnote: r(ISN, 8, 1, 0, 0, -0.5),
    styles: ISNAD, abstractWords: { min: 250, max: 300 }, keywords: { min: 5 }, required: REQUIRED,
    notes: ["Üst bilgi, alt bilgi ve sayfa numarası istenmiyor.", "Yazı tipi Word'le gelmez; İSNAD'ın sitesinden indirilip kurulmalı.", EITHER, NO_LENGTH],
  }, { note: "Derginin şablonundaki sıra. Üst ve alt yazı istenmiyor.", title: { font: ISN, size: 10 }, author: author({ font: ISN, size: 10, center: true }, { font: ISN, size: 8, center: true }) }),
  entry({
    id: "ihya", name: "İhya Uluslararası İslam Araştırmaları Dergisi", updated: "2026-07-26", sources: ["sayfa", "şablon"],
    page: even(2.5), body: r(TR, 12, 1.15, 6, 6, 0), abstract: r(TR, 10, 1.15, 6, 6, 0, 1), extended: r(TR, 10, 1.15, 6, 6, 0), heading: { font: TR, size: 12, bold: true },
    headings: { abstract: { font: TR, size: 10, bold: true } },
    bibliography: { font: GEN, size: 11, line: 1, before: 0, after: 0, first: -1, left: 1, justify: true }, footnote: { font: TR, size: 9, line: 1.15, before: 6, after: 6 },
    styles: NOTE, abstractWords: { min: 300 }, extendedWords: { min: 750 }, keywords: { min: 5 }, required: [...REQUIRED, "extended"],
    notes: ["Yazı tipi, punto ve aralıklar şablondan okundu; şablonda kaynakça Gentium Plus, metin Times New Roman'dır.", `${FIRST_KEY} Anahtar kelimeler şablonda 9 punto italiktir.`, NO_LENGTH],
  }, { note: "Derginin şablonundaki sıra; geniş özet Giriş'ten önce gelir.", extended: "front", title: { font: TR, size: 14, line: 1.15, before: 12, after: 6 } }),
  entry({
    id: "ijisef", name: "Uluslararası İslam Ekonomisi ve Finansı Araştırmaları Dergisi", publisher: "Politik Ekonomik ve Sosyal Araştırmalar Merkezi", updated: "2025-04-30", sources: ["sayfa"],
    page: even(2.5), body: { font: PAL, size: 11, line: 1.15, before: 6, after: 6, justify: true }, abstract: { font: PAL, size: 10 }, heading: { font: PAL, bold: true },
    styles: ["apa"], abstractWords: { max: 200 }, extendedWords: { min: 700, max: 1000 }, keywords: { min: 3, max: 6 }, words: { max: 9000, scope: "all" }, required: ["oz", "anahtar", "abstract", "keywords", "extended", "kaynakca"],
    notes: ["Sayfa APA'nın 6. baskısını istiyor; Künye APA'nın güncel biçimini yazar, farkı dergiye sorun.", "En az bir JEL kodu gerekir. Başlıklar sola yaslı ve numaralıdır. Üst bilgi, alt bilgi ve sayfa numarası istenmiyor.", "Geniş özet yalnız Türkçe makalelerde istenir."],
  }, {
    note: "Yazım kuralları sayfasına göre hazırlandı. Yazar bilgisi kapak sayfasında dipnot olarak istenir; Künye onu başlığın altına yazar, dipnota siz taşıyın. Geniş özetin yeri sayfada yazmıyor, sona eklenir.", extended: "end",
    title: { font: PAL, size: 14 }, author: author({ font: PAL, size: 11, center: true }, { font: PAL, size: 10 }),
    extra: [title("jel", "JEL kodu", [line({ font: PAL, size: 10 }, "JEL Kodu: [en az bir kod]")])],
  }),
  entry({
    id: "ilak", name: "İlahiyat Akademi", publisher: "Gaziantep Üniversitesi", sources: ["sayfa", "şablon"],
    page: { width: 17.6, height: 25, top: 2.5, right: 2, bottom: 1.8, left: 2.5 },
    body: r(PAL, 10, 1, 6, 6, 1), abstract: r(PAL, 9, 1, 6, 6, 1), heading: { font: PAL, size: 10, bold: true, before: 0, after: 6, first: 1, left: 0 },
    bibliography: { font: PAL, size: 10, justify: true }, footnote: { font: PAL, size: 8, before: 0, after: 0 },
    styles: ISNAD, abstractWords: { min: 150, max: 250 }, keywords: { min: 5, max: 8 }, words: { max: 9000, scope: "main" }, required: REQUIRED,
    notes: ["Öz uzunluğu farklı: sayfa 150–250, şablon 400–550 kelime. Sayfadaki esas alındı.", "Makale dipnotlar hariç, kaynakça dahil 4.000–9.000 kelime. " + COUNT, "Kaynakçada sayfa ilk satır girintisi, şablon asılı girinti gösteriyor; Künye kaynakçanın girintisine dokunmaz. " + ANONYMOUS, EITHER],
  }, {
    note: "Derginin şablonundaki sıra. Yapay zekâ beyanı ve etik beyan tablosu Kaynakça'dan önce gelir. Yazar bilgisi istenmiyor.", title: { font: PAL, size: 14 },
    extra: [before("beyan", "Yapay zekâ ve etik beyanı", [line({ font: PAL, size: 9 }, "Yapay Zekâ Beyanı: [Kullanıldıysa araç ve aşama; kullanılmadıysa belirtin]"), line({ font: PAL, size: 9 }, "", { table: [["Etik Beyan", "[Etik ilkelere uyulduğu]"], ["Etik Kurul İzni", "[Gerekiyorsa kurul, tarih ve sayı]"], ["Çıkar Çatışması", "[Varsa yazın; yoksa belirtin]"], ["Finansman", "[Varsa fon; yoksa belirtin]"]] })])],
    pageLines: [header({ font: PAL, size: 10 }, "İlahiyat Akademi Dergisi {sayfa}")],
  }),
  entry({
    id: "ilmiyat", name: "Tokat İlmiyat Dergisi", publisher: "Tokat Gaziosmanpaşa Üniversitesi", updated: "2025-03-26", sources: ["sayfa"],
    page: { top: 2.5, right: 2.5, bottom: 2.5, left: 2.5 }, body: r(ISN, 10, 1, 6, 6, 1), heading: { font: ISN, size: 10, bold: true }, footnote: { font: ISN, size: 8, first: -0.5, left: 0.5 },
    styles: ISNAD, abstractWords: { min: 200, max: 300 }, keywords: { min: 5 }, words: { max: 9000, scope: "all" }, required: ["oz", "anahtar", "abstract", "keywords", "kaynakca"],
    notes: ["Yazı tipi Word'le gelmez; İSNAD'ın sitesinden indirilip kurulmalı.", ANONYMOUS, EITHER],
  }, { note: "Yazım kuralları sayfasına göre hazırlandı. Yazar bilgisi istenmiyor.", title: { font: ISN, size: 10 }, text: { font: ISN, size: 10 } }),
  entry({
    id: "imad", name: "İslam Medeniyeti Araştırmaları Dergisi", publisher: "Kütahya Dumlupınar Üniversitesi", updated: "2026-12-21", sources: ["sayfa", "şablon"],
    page: { ...A4, top: 1.5, right: 2.5, bottom: 1.5, left: 2.5 },
    body: r(GEN, 11, 1, 0, 6, 1), abstract: { font: GEN, size: 9, line: 1, before: 0, after: 6, justify: true }, heading: { font: GEN, size: 11, bold: true, before: 6, after: 0, first: 1, left: 0 },
    headings: { oz: { font: GEN, size: 11, bold: true }, abstract: { font: GEN, size: 11, bold: true } },
    bibliography: { font: GEN, size: 10, before: 0, after: 3, first: -1, left: 1, justify: true }, footnote: { font: GEN, size: 9, first: -0.6, left: 0.6 },
    styles: ISNAD, abstractWords: { max: 150 }, keywords: { min: 5, max: 8 }, words: { max: 9000, scope: "all" }, required: REQUIRED,
    notes: ["Sayfa ile şablon farklı: kenar boşluğu sayfada 1,5/2,5, şablonda 2,62/2,42 cm; öz ve dipnot sayfada 9, şablonda 10 punto. Sayfadaki esas alındı.", EITHER],
  }, {
    together: true, note: "Derginin şablonundaki sıra. İlk gönderimde yazar bilgisi istenmiyor; üst yazıyı dergi kendisi basıyor.",
    title: { font: GEN, size: 14, center: false }, titleEn: { size: 12, bold: false, italic: true }, author: author({ font: GEN, size: 11 }, { font: GEN, size: 9 }), later: true,
    extra: [before("beyan", "Yazarlık katkısı, yapay zekâ ve etik beyan", ["Yazarlık Katkısı: [Birden çok yazar varsa yüzdeler]", "Yapay Zekâ Beyanı: [Kullanıldıysa araç ve aşama; kullanılmadıysa belirtin]", "Etik Beyan: [Etik ilkelere uyulduğu]"].map((t) => line({ font: GEN, size: 10 }, t)))],
  }),
  entry({
    id: "isad", name: "İslam Araştırmaları Dergisi", publisher: "TDV İslam Araştırmaları Merkezi (İSAM)", sources: ["sayfa"],
    page: { top: 2.5, right: 2.5, bottom: 2.5, left: 2.5 }, body: { font: TR, size: 12, line: 1.5 },
    styles: [], abstractWords: { min: 150, max: 200 }, extendedWords: { min: 750, max: 900 }, words: { max: 8000, scope: "all" }, required: ["oz", "extended", "kaynakca"],
    notes: ["Dergi İSAM'ın kendi atıf ve kaynakça usulünü istiyor; Künye'de bu stil yok. Künye yalnız biçimi uydurur, atıflarınızın stiline dokunmaz.", "Makale 5.000–8.000 kelime olmalı; neyin sayıldığı yazmıyor, Künye bütün metni sayar. Kenar boşluğu \"en az 2,5 cm\"dir.", "Yazarın unvanı, kurumu, ORCID'i ve e-postası yazar adına bağlı yıldızlı dipnotta istenir. Transliterasyonda IJMES esastır.", "Kurallar derginin kendi sitesinden okundu (isad.isam.org.tr)."],
  }, {
    note: "Derginin yazım kılavuzuna göre hazırlandı; İngilizce geniş özet sona eklenir. Anahtar kelime, kısa Abstract ve başlık biçimi kılavuzda yazmıyor, son sayılara bakın. Yazar bilgisini yıldızlı dipnota siz taşıyın.", extended: "end",
    title: { font: TR, size: 12 }, author: author({ font: TR, size: 12, center: true }, { font: TR, size: 10 }), text: { font: TR, size: 12, line: 1.5 },
  }),
  entry({
    id: "islamiilimler", name: "İslami İlimler Dergisi", publisher: "Çorum Çağrı Eğitim Vakfı", updated: "2026-12-05", sources: ["sayfa", "şablon"],
    page: { ...A4, top: 2.5, right: 2.5, bottom: 2, left: 2.5 },
    body: r(PAL, 11, 1.5, 0, 0, 1.25), heading: { font: PAL, size: 11, bold: true, before: 6, after: 6, first: 1.25, left: 0 }, bibliography: { font: PAL, size: 11, line: 1, first: -1.25, left: 1.25, justify: true },
    styles: NOTE, abstractWords: { min: 250, max: 300 }, keywords: { min: 5 }, words: { max: 10000, scope: "all" }, required: REQUIRED,
    notes: ["Öz sayfada 250, şablonda 250–300 kelime. Makale sayfada 6.000–10.000, şablonda en çok 8.000 kelime; sayfadaki sınır denetlenir.", "Sayfa düzeni ve aralıklar şablondan okundu. " + NEW_PAGE],
  }, { together: true, note: "Derginin şablonundaki sıra.", title: { font: PAL, size: 11 }, text: { font: PAL, size: 11 } }),
  entry({
    id: "iuislamtd", name: "İslam Tetkikleri Dergisi", publisher: "İstanbul Üniversitesi", updated: "2025-10-20", sources: ["sayfa"],
    body: { font: TR, size: 12, line: 1.5 }, styles: NOTE, abstractWords: { min: 150, max: 250 }, extendedWords: { min: 600, max: 800 }, keywords: { min: 5, max: 8 }, words: { max: 9000, scope: "main" }, required: ["oz", "anahtar", "abstract", "keywords", "extended", "kaynakca"],
    notes: ["Yazı tipi, punto ve satır aralığı sayfada \"tercih edilebilir\" diye geçiyor; zorunlu değil.", "Eser adları tam transkripsiyonla yazılmaz. Yazar ve kurum bilgileri ayrı bir kapak sayfasındadır."],
  }, { note: "Yazım kuralları sayfasına göre hazırlandı; geniş özetin yeri sayfada yazmıyor, metnin önüne eklenir. Yazar bilgisi ayrı kapak dosyasındadır.", extended: "front", title: { font: TR, size: 12 }, text: { font: TR, size: 12, line: 1.5 } }),
  entry({
    id: "k7auifd", name: "Kilis 7 Aralık Üniversitesi İlahiyat Fakültesi Dergisi", publisher: "Kilis 7 Aralık Üniversitesi", updated: "2026-03-02", sources: ["sayfa"],
    body: {}, styles: NOTE, abstractWords: { min: 450, max: 550 }, keywords: { min: 5 }, words: { max: 10000, scope: "all" }, required: REQUIRED,
    notes: ["Sayfa yazı tipi, punto ve aralık yazmıyor, bunlar için derginin makale şablonunu gösteriyor; Künye şablona ulaşamadı ve metnin biçimine dokunmaz.", FIRST_KEY],
  }, { note: "Yazım kuralları sayfasına göre hazırlandı; biçimi derginin şablonundan denetleyin.", title: {}, author: [{ text: "{yazar}, {unvan}, {kurum}, {sehir}, {eposta}, https://orcid.org/{orcid}" }, { text: "{yazar}, {kurumEn}, {eposta}, https://orcid.org/{orcid}" }] }),
  entry({
    id: "kaderdergi", name: "Kader", updated: "2026-11-28", sources: ["sayfa", "şablon"],
    page: even(3.5), body: r(ISN, 10, 1, 0, 6, 0), abstract: { font: ISN, size: 8, before: 0, after: 0, justify: true }, heading: { font: ISN, size: 12, bold: true, before: 0, after: 6 },
    headings: { oz: { font: ISN, size: 10, bold: true }, abstract: { font: ISN, size: 10, bold: true } },
    bibliography: { font: ISN, size: 10, before: 0, after: 6, justify: true }, footnote: { font: ISN, size: 8, first: -0.75, left: 0.75 },
    styles: ISNAD, abstractWords: { min: 350, max: 400 }, keywords: { min: 5, max: 7 }, words: { max: 10000, scope: "main" }, required: REQUIRED,
    notes: ["Satır aralığı sayfada \"en az 12 nk\"dır; Künye tek satır yazar.", "Alt başlıklar 10 puntodur; Künye bütün başlıkları 12 punto yapar.", "Yazı tipi Word'le gelmez; İSNAD'ın sitesinden indirilip kurulmalı.", EITHER],
  }, { together: true, note: "Derginin şablonundaki sıra.", title: { font: ISN, size: 14 }, titleEn: { size: 12 }, author: author({ font: ISN, size: 8, center: true }, { font: ISN, size: 8, center: true }) }),
  entry({
    id: "ksuifd", name: "Kahramanmaraş Sütçü İmam Üniversitesi İlahiyat Fakültesi Dergisi", publisher: "Kahramanmaraş Sütçü İmam Üniversitesi", updated: "2026-06-26", sources: ["sayfa", "şablon"],
    page: even(2.5), body: r(CAM, 11, 1.15, 0, 6, 1.25), abstract: r(CAM, 10, 1.15, 0, 6, 0), heading: { font: CAM, size: 11, bold: true, line: 1.15, before: 0, after: 6, first: 1.25, left: 0 },
    headings: { oz: { font: CAM, size: 11, bold: true, first: 0, left: 0 }, abstract: { font: CAM, size: 11, bold: true, first: 0, left: 0 } },
    bibliography: r(CAM, 11, 1.15, 0, 6, -1.25), footnote: { font: CAM, size: 9, line: 1, first: -0.5, left: 0.5 },
    styles: NOTE, abstractWords: { min: 350, max: 500 }, keywords: { min: 5, max: 7 }, words: { max: 10000, scope: "main" }, required: REQUIRED,
    notes: ["Makale dipnot ve kaynakça hariç en çok 10.000 kelimedir; Künye özü de saymaz.", "Türkçe başlık büyük harfle yazılır. " + ANONYMOUS + " Yazar bilgisi ayrı bir formdadır. Yapay zekâ taahhütnamesi ek dosya olarak yüklenir."],
  }, { together: true, note: "Derginin şablonundaki sıra. Yazar bilgisi ayrı forma yazılır.", title: { font: CAM, size: 12 }, titleEn: { size: 11 } }),
  entry({
    id: "marife", name: "Marife Dini Araştırmalar Dergisi", publisher: "Yediveren Kitap", updated: "2026-07-20", sources: ["sayfa", "şablon"],
    page: { width: 16.5, height: 24, top: 2.25, right: 2, bottom: 1.5, left: 2 },
    body: r(CAM, 10, 1.04, 0, 2, 1), abstract: { font: CAM, size: 8, line: 0.83, left: 0.5, justify: true }, heading: { font: CAM, size: 12, before: 12, after: 3, first: 0, left: 0 },
    footnote: { font: CAM, size: 8, line: 1, first: -0.3, left: 0.3 },
    styles: ISNAD, abstractWords: { min: 500, max: 600 }, keywords: { min: 5, max: 5 }, words: { max: 9000, scope: "all" }, required: REQUIRED,
    notes: ["Makale 3.000–9.000 kelime ve en çok 25 sayfadır.", "Üçüncü düzey başlık 11, dördüncüsü 10 puntodur (Künye hepsini 12 yapar); öz metni italiktir. Satır aralığı tam 12,5 nk'dır, Künye 1,04 yazar.", ANONYMOUS, EITHER, TOOL],
  }, {
    note: "Derginin şablonundaki sıra. Şablondaki üst yazıda yazar adı da var; makale yazar bilgisi olmadan istendiği için eklenmez.", title: { font: CAM, size: 12 },
    pageLines: [header({ font: CAM, size: 8 }, "{sayfa}", "even"), header({ font: CAM, size: 8 }, "{baslik} {sayfa}", "all", { right: true }), footer({ font: CAM, size: 8 }, "Marife [cilt/sayı] ([yıl])"), footer({ font: CAM, size: 8 }, "Marife [cilt/sayı] ([yıl])", "even")],
  }),
  entry({
    id: "marifetname", name: "Marifetname", publisher: "Siirt Üniversitesi", updated: "2026-12-10", sources: ["sayfa", "şablon"],
    page: even(2.5), body: r(TR, 11, 1.15, 0, 8, 1.25), abstract: { font: TR, size: 10, line: 1.15, justify: true }, heading: { font: TR, size: 11, bold: true, before: 0, after: 8, first: 0, left: 0 },
    bibliography: r(TR, 11, 1.15, 0, 0, -1), footnote: { font: TR, size: 9, line: 1 },
    styles: ISNAD, abstractWords: { min: 150, max: 300 }, keywords: { min: 5 }, words: { max: 8000, scope: "main" }, required: REQUIRED,
    notes: ["Makale öz ve kaynakça hariç en çok 8.000 kelime. " + COUNT, "Dipnotlu ya da metin içi İSNAD'dan biri seçilir. " + NEW_PAGE],
  }, {
    note: "Derginin şablonundaki sıra ve üst yazı.", title: { font: TR, size: 11 }, author: author({ font: TR, size: 8, center: true }, { font: TR, size: 8, center: true }),
    pageLines: [header({ font: TR, size: 10 }, "Marifetname [cilt/sayı] ([ay yıl]) | [makale türü]", "all", { right: true, italic: true })],
  }),
  entry({
    id: "maruifd", name: "Marmara Üniversitesi İlahiyat Fakültesi Dergisi", publisher: "Marmara Üniversitesi", updated: "2026-12-18", sources: ["sayfa", "şablon"],
    page: { ...A4, top: 2.5, right: 2, bottom: 1.5, left: 2 },
    body: { font: TR, size: 11, line: 1.5, after: 6, first: 1.25, left: 0, justify: true }, abstract: { font: TR, size: 10, line: 1, first: 0, left: 0, justify: true }, heading: { bold: true },
    bibliography: r(TR, 11, 1, 0, 6, -1.25), footnote: { font: TR, size: 9 },
    styles: ["chicago-notes-bibliography"], keywords: { min: 5, max: 8 }, words: { max: 9000, scope: "main" }, required: REQUIRED,
    notes: ["Türkçe makalede öz 250–350, Abstract 600–750 kelimedir; iki sınır farklı olduğundan Künye bunları denetlemez.", "Dergi Chicago'nun 17. baskısını kendi rehberindeki değişikliklerle kullanıyor; Künye'nin genel Chicago çıktısını rehberle karşılaştırın.", "Makale öz, Abstract ve kaynakça hariç en çok 9.000 kelime. " + COUNT],
  }, { note: "Derginin sayfasındaki sıra. Öz 250–350, Abstract 600–750 kelimedir.", title: { font: TR, size: 11 } }),
  entry({
    id: "mediad", name: "Medya ve Din Araştırmaları Dergisi", updated: "2026-09-25", sources: ["sayfa", "şablon"],
    page: { ...A4, top: 5, right: 4.5, bottom: 5, left: 4.5 },
    body: r("Candara", 11, 1.15, 0, 6, 1), abstract: { font: "Candara", size: 9 }, heading: { font: "Candara", size: 11, bold: true, before: 0, after: 8, first: 1, left: 0 },
    headings: { oz: { font: "Candara", bold: true }, abstract: { font: "Candara", bold: true } },
    bibliography: { font: "Candara", before: 0, after: 6, first: -1, left: 1 }, footnote: { font: "Candara", size: 9 },
    styles: ["apa"], abstractWords: { min: 150, max: 200 }, extendedWords: { min: 1000, max: 1250 }, keywords: { max: 5 }, words: { max: 12000, scope: "all" }, required: [...REQUIRED, "extended"],
    notes: ["Makale 4.000–12.000 kelime, başlık en çok 15 kelime ve büyük harfledir.", "Öz için şablon Türkçe ve İngilizce birlikte 300–400 kelime diyor; bu, sayfadaki 150–200 ile uyumludur.", NEW_PAGE, TOOL],
  }, { note: "Derginin sırası; İngilizce geniş özet sona eklenir.", extended: "end", title: { font: "Candara", size: 14 } }),
  entry({
    id: "mizan", name: "Mîzânü'l-Hak: İslami İlimler Dergisi", publisher: "İzmir Katip Çelebi Üniversitesi", updated: "2026-12-18", sources: ["sayfa", "şablon"],
    page: { width: 16, height: 23.5, top: 1.3, right: 2.5, bottom: 1.3, left: 2.5 },
    body: r("Calibri", 10, 1, 0, 6, 0), abstract: { font: "Calibri", size: 6.5, line: 1.1, before: 6, after: 6, justify: true }, heading: { font: "Calibri", size: 11, bold: true, before: 24, after: 6 },
    headings: { oz: { font: "Calibri", bold: true }, abstract: { font: "Calibri", bold: true } },
    bibliography: r("Calibri", 9, 1, 0, 3, -1), footnote: r("Calibri", 8, 1, 1, 1, -0.5),
    styles: NOTE, abstractWords: { min: 150, max: 200 }, keywords: { min: 5, max: 5 }, required: REQUIRED,
    notes: ["Kâğıt sayfada A4, şablonda 16×23,5 cm; şablondaki esas alındı.", "Arapça XB Zar'la yazılır (metin 11, dipnot 8). Dipnot numarasından sonra bir sekme konur.", NO_LENGTH, TOOL],
  }, {
    note: "Derginin şablonundaki sıra ve üst yazılar. Yazar adı şablonun üst yazısında geçer; Künye onu yazmaz.", title: { font: "Calibri", size: 20, center: false },
    pageLines: [header({ font: "Calibri", size: 7 }, "{baslik}", "all", { center: true }), ...pages("Calibri", 9, { center: true })],
  }),
  entry({
    id: "mutefekkir", name: "Mütefekkir", publisher: "Aksaray Üniversitesi", updated: "2026-07-14", sources: ["sayfa", "şablon"],
    page: even(2.5), body: r(PAL, 10, 1, 3, 3, 1), abstract: r(PAL, 10, 1, 3, 3, 0), heading: { font: PAL, size: 10, bold: true, before: 3, after: 3, first: 0, left: 1 },
    headings: { oz: { font: PAL, size: 10, bold: true }, abstract: { font: PAL, size: 10, bold: true } },
    bibliography: r(PAL, 10, 1, 0, 0, -1),
    styles: ISNAD, abstractWords: { min: 150, max: 200 }, keywords: { min: 5, max: 5 }, words: { max: 10000, scope: "all" }, required: REQUIRED,
    notes: ["Makale 3.000–10.000 kelime olmalı. " + NEW_PAGE, "Yazar bilgisi çelişkili: sayfanın bir maddesi yazının hiçbir yerinde istemiyor, şablonda yazar satırı var. Künye eklemez.", EITHER],
  }, {
    note: "Derginin şablonundaki sıra ve üst yazılar. Yazar bilgisi eklenmez.", title: { font: PAL, size: 12 },
    pageLines: [header({ font: PAL, size: 9 }, "|{sayfa}| {baslik}", "even"), header({ font: PAL, size: 9 }, "|{sayfa}|", "all", { right: true }), ...(["all", "even"] as const).map((p) => footer({ font: PAL, size: 9 }, "mütefekkir / Aksaray Üniversitesi İlahiyat Fakültesi Dergisi [cilt/sayı] ([yıl])", p, { italic: true, center: true }))],
  }),
  entry({
    id: "oksident", name: "Oksident", publisher: "Bursa Uludağ Üniversitesi", updated: "2026-03-12", sources: ["sayfa", "şablon"],
    page: { width: 18.2, height: 25.7, top: 2, right: 2, bottom: 1.5, left: 2 },
    body: r("Minion Pro", 10, 1.08, 0, 0, 0.6), abstract: { font: "Minion Pro", size: 9, line: 0.92, before: 6, after: 0, first: 0, left: 0 }, heading: { font: "Minion Pro", size: 12, bold: true, line: 1.25, before: 12, after: 6 },
    headings: { oz: { font: "Minion Pro", size: 10, bold: true, before: 6, after: 0 }, abstract: { font: "Minion Pro", size: 10, bold: true, before: 6, after: 0 }, kaynakca: { font: "Minion Pro", size: 11, bold: true, line: 1.25, before: 24, after: 6 } },
    bibliography: r("Minion Pro", 9.5, 1, 0, 0, -1),
    styles: [], abstractWords: { min: 350, max: 400 }, words: { max: 6000, scope: "main" }, required: REQUIRED,
    notes: ["Dergi Mecra Atıf Sistemi'ni istiyor; Künye'de bu stil yok. Künye yalnız biçimi uydurur, atıflarınızın stiline dokunmaz.", "Yazı tipi Word'le gelmez. İkinci düzey başlık 11 puntodur; Künye hepsini 12 yapar. Tam satır aralıkları (13, 11 ve 15 nk) katsayı olarak yazılır.", "Öz için şablondaki yazı 9 punto der, örneği 8,5'tir; yazılan esas alındı."],
  }, { together: true, note: "Derginin şablonundaki sıra. Atıf stili Künye'de bulunmuyor.", title: { font: "Minion Pro", size: 14, bold: false, line: 1.5, before: 24, after: 0 }, titleEn: { line: 1.25, before: 12, after: 12 } }),
  entry({
    id: "omuifd", name: "Ondokuz Mayıs Üniversitesi İlahiyat Fakültesi Dergisi", publisher: "Ondokuz Mayıs Üniversitesi", updated: "2026-05-20", sources: ["sayfa"],
    page: even(2.5), body: { font: TR, size: 12, line: 1.15, before: 0, after: 6, justify: true }, abstract: { font: TR, size: 10, line: 1, first: 0, left: 0, justify: true }, heading: { font: TR, size: 12, bold: true, before: 0, after: 0, first: 0, left: 0, justify: true },
    bibliography: r(TR, 11, 1, 0, 6, -1.25), footnote: { font: TR, size: 8, line: 1, before: 0, after: 0, justify: true },
    styles: ISNAD, abstractWords: { min: 200, max: 250 }, keywords: { min: 5, max: 8 }, words: { max: 10000, scope: "all" }, required: REQUIRED,
    notes: ["Gönderimde en çok 9.000, yayında 10.000 kelime; Künye 10.000'i denetler.", "Üst bilgi, alt bilgi ve sayfa numarası istenmiyor. Paragraf alıntı 10 puntodur. " + NEW_PAGE, FIRST_KEY + " Dipnotlu ya da metin içi İSNAD kullanılabilir."],
  }, { note: "Yazım kuralları sayfasına göre hazırlandı. Üst ve alt yazı istenmiyor.", title: { font: TR, size: 12, before: 0, after: 6 } }),
  entry({
    id: "paudiv", name: "Pamukkale Divinity", publisher: "Pamukkale Üniversitesi", updated: "2026-12-21", sources: ["sayfa", "şablon"],
    page: even(2.5), body: r(CAM, 10, 1, 6, 6, 0), abstract: r(CAM, 8, 1, 0, 0, 0), heading: { font: CAM, size: 10, bold: true, before: 6, after: 6, first: 0, left: 0 },
    headings: { oz: { font: CAM, size: 10, bold: true, before: 0, after: 0 }, abstract: { font: CAM, size: 10, bold: true, before: 0, after: 0 } },
    bibliography: r(CAM, 10, 1, 0, 0, -1), footnote: r(CAM, 8, 1, 0, 0, -1),
    styles: NOTE, noHeadingStyles: true, keywords: { min: 5 }, words: { max: 8000, scope: "all" }, required: REQUIRED,
    notes: ["Öz 150–180, Abstract 250–300 kelimedir; iki sınır farklı olduğundan Künye bunları denetlemez.", "Makale dipnotlar dahil 3.000–8.000 kelime olmalı. Blok alıntı 9 punto, soldan 1 cm içeridedir."],
  }, {
    together: true, note: "Derginin şablonundaki sıra. Şablondaki yan sütunu dergi mizanpajda doldurur; yazar bilgisini de o aşamada ekleyin.", title: { font: CAM, size: 12 }, titleEn: { size: 10, bold: false },
    author: author({ font: CAM, size: 10, bold: true }, { font: CAM, size: 8 }), later: true,
    pageLines: [header({ font: CAM, size: 8 }, "{sayfa} Pamukkale Divinity, [sayı, yıl, sayfa]", "even"), header({ font: CAM, size: 8 }, "{sayfa}", "all"), header({ font: CAM, size: 8 }, "e-ISSN: 3149-9163", "first", { right: true })],
  }),
  entry({
    id: "rid", name: "Rize İlahiyat Dergisi", publisher: "Recep Tayyip Erdoğan Üniversitesi", updated: "2026-10-27", sources: ["sayfa", "şablon"],
    page: { ...A4, top: 2.5, right: 1.8, bottom: 1.2, left: 1.8 },
    body: r(GEN, 9.5, 1, 4, 4, 0), abstract: r(GEN, 7.5, 0.9, 0, 0, 0), heading: { font: GEN, size: 9.5, bold: true, before: 12, after: 6, first: 0, left: 0 },
    headings: { oz: { font: GEN, size: 8, bold: true, before: 6, after: 0 }, anahtar: { font: GEN, size: 8, bold: true, before: 6, after: 0 }, abstract: { font: GEN, size: 8, bold: true, before: 6, after: 0 }, keywords: { font: GEN, size: 8, bold: true, before: 6, after: 0 }, giris: { font: GEN, size: 10.5, bold: true, before: 12, after: 6 }, sonuc: { font: GEN, size: 10.5, bold: true, before: 12, after: 6 }, kaynakca: { font: GEN, size: 10.5, bold: true, before: 24, after: 24 } },
    bibliography: r(GEN, 9, 1, 2, 2, -1), footnote: r(GEN, 8, 1, 1, 1, -0.5),
    styles: ISNAD, abstractWords: { min: 400, max: 550 }, words: { max: 9000, scope: "all" }, required: REQUIRED,
    notes: ["Punto ve aralıklar şablondan okundu; şablonda dipnot Gentium Book Plus'tır, sayfa bütün yazı için Gentium Plus diyor.", "Arapça XB Zar'la yazılır. " + ANONYMOUS, EITHER],
  }, { note: "Derginin şablonundaki sıra. Yazar bilgisi istenmiyor.", keyHeading: true, title: { font: "Chaparral Pro", size: 20, bold: false, before: 12, after: 12 }, pageLines: [header({ font: GEN, size: 8 }, "• {sayfa}", "all", { right: true })] }),
  entry({
    id: "sarkiat", name: "Şarkiyat", publisher: "Şarkiyat Araştırmaları Derneği", updated: "2025-05-02", sources: ["sayfa", "şablon"],
    page: { top: 3, right: 3, bottom: 3, left: 3 }, body: r(TR, 12, 1, 6, 6, 0), abstract: r(TR, 12, 1, 6, 6, 0), heading: { font: TR, size: 12, bold: true, before: 6, after: 6 }, footnote: { font: TR, size: 10, line: 1, justify: true },
    styles: ISNAD, abstractWords: { min: 150, max: 200 }, keywords: { min: 5, max: 6 }, required: REQUIRED,
    notes: ["Yazım ayrıntıları derginin mizanpaj rehberinden okundu; hazır şablonun kenar boşluğu (üst 1,52, sol 4 cm) ondan farklıdır, sayfadaki 3 cm esas alındı.", "Türkçe ve İngilizce başlık ile Giriş, Sonuç ve Kaynakça büyük harfle yazılır; Giriş ve Sonuç numaralanmaz.", "2,5 satırdan uzun alıntı iki yandan 1,5 cm içeridedir. Makale kaynakça hariç 30 sayfayı geçmez.", "Kabulden sonra 750–1.000 kelimelik İngilizce geniş özet istenir.", EITHER],
  }, {
    note: "Derginin mizanpaj rehberindeki sıra. Yazar adı ilk gönderimde kesinlikle yazılmaz, kabulden sonra eklenir; kurum, e-posta ve ORCID yıldızlı dipnotta istenir, Künye onları adın altına yazar.",
    title: { font: TR, size: 12, line: 1, before: 6, after: 6, center: false }, author: author({ font: TR, size: 12, bold: true, before: 6, after: 6, right: true }, { font: TR, size: 10, right: true }), later: true,
    pageLines: [
      header({ font: TR, size: 10 }, "e-Şarkiyat İlmi Araştırmalar Dergisi / Journal of Oriental Scientific Research (JOSR)", "first", { center: true, italic: true }), header({ font: TR, size: 10 }, "ISSN: 1308-9633", "first", { center: true, italic: true }),
      header({ font: TR, size: 9 }, "{baslik}", "all", { center: true, italic: true }), ...(["all", "even", "first"] as const).map((p) => footer({ font: TR, size: 10 }, "{sayfa}", p)),
    ],
  }),
  entry({
    id: "spiritualpc", name: "Spiritual Psychology and Counseling", sources: ["sayfa"],
    body: {}, styles: ["apa"], abstractWords: { min: 150, max: 200 }, keywords: { min: 5, max: 8 }, words: { max: 10000, scope: "all" }, required: ["abstract", "keywords", "kaynakca"],
    notes: ["Dergi İngilizce yayımlanıyor ve sayfa düzeni istemiyor; Künye metnin biçimine dokunmaz.", "Başlık sayfası (yazar bilgileri, kelime sayıları, etik ve fon beyanları) ayrı dosyadır. " + ANONYMOUS],
  }),
  entry({
    id: "sufiyye", name: "Sufiyye", publisher: "Kalem Eğitim Kültür Akademi Derneği", updated: "2025-11-13", sources: ["sayfa"],
    body: { font: TR, size: 12, line: 1.5 }, footnote: { font: TR, size: 10 },
    styles: ISNAD, abstractWords: { min: 150, max: 350 }, keywords: { min: 5, max: 8 }, words: { max: 10000, scope: "all" }, required: ["oz", "anahtar", "abstract", "keywords"],
    notes: ["Makale 5.000–10.000 kelime olmalı.", "Dört satırdan uzun alıntı 11 punto, 1,15 satır aralığıyla içeriden yazılır. " + ANONYMOUS, EITHER],
  }, { note: "Yazım kuralları sayfasına göre hazırlandı. Yazar bilgisi istenmiyor.", title: { font: TR, size: 12 }, text: { font: TR, size: 12, line: 1.5 } }),
  entry({
    id: "tader", name: "Tefsir Araştırmaları Dergisi", updated: "2026-11-19", sources: ["sayfa", "şablon"],
    page: { ...A4, top: 3, right: 2.5, bottom: 3, left: 2.5 },
    body: r("Georgia", 11, 1.15, 0, 6, 1.25), abstract: { font: "Georgia", size: 10, line: 1, first: 0, left: 0, justify: true }, heading: { font: "Georgia", size: 11, bold: true, after: 6, first: 1.25, left: 0 },
    headings: { oz: { font: "Georgia", size: 10, bold: true, first: 0, left: 0 }, abstract: { font: "Georgia", size: 10, bold: true, first: 0, left: 0 }, kaynakca: { font: "Georgia", size: 11, bold: true, first: 0, left: 0 } },
    bibliography: r("Georgia", 11, 1.15, 0, 0, -1.25), footnote: { font: "Georgia", size: 9, line: 1, first: -0.5, left: 0.5, justify: true },
    styles: ISNAD, abstractWords: { min: 200, max: 350 }, keywords: { min: 5, max: 7 }, words: { max: 10000, scope: "all" }, required: REQUIRED,
    notes: ["Öz Türkçe, İngilizce ve Arapça istenir; Arapça başlık ve özü siz ekleyin.", `${FIRST_KEY} ${NEW_PAGE} Blok alıntı 10 punto, soldan 1,25 cm içeridedir.`, "Üst ve alt kenar boşluğu şablonda 2,75 ve 2,5 cm; sayfadaki 3 cm esas alındı.", EITHER],
  }, {
    together: true, note: "Derginin şablonundaki sıra. Yazar bilgisi yalnız kapakta bulunur. Kapaktaki tarih ve lisans kutusunu dergi doldurur; Arapça başlık ve öz eklenmez.",
    title: { font: "Georgia", size: 11, line: 1 }, titleEn: { bold: false, italic: true }, author: author({ font: "Georgia", size: 11, bold: true, center: true }, { font: "Georgia", size: 11, center: true }),
    pageLines: [header({ font: "Georgia", size: 11 }, "{sayfa}", "even", { right: true }), header({ font: "Georgia", size: 11 }, "{baslik} | {sayfa}", "all", { right: true }), footer({ font: "Georgia", size: 11 }, "www.dergipark.org.tr/tader", "even", { center: true }), footer({ font: "Georgia", size: 11 }, "TADER [cilt] / [sayı] ([ay yıl])", "all", { center: true })],
  }),
  entry({
    id: "tasavvur", name: "Tasavvur / Tekirdağ İlahiyat Dergisi", publisher: "Tekirdağ Namık Kemal Üniversitesi", updated: "2026-12-07", sources: ["sayfa", "şablon"],
    body: {}, styles: ISNAD, abstractWords: { min: 150, max: 400 }, keywords: { min: 5, max: 5 }, words: { max: 9000, scope: "main" }, required: ["oz", "anahtar", "abstract", "keywords", "kaynakca"],
    notes: ["Makale öz, kaynakça ve ekler hariç 3.000–9.000 kelime olmalı.", "Sayfa metnin yazı tipini ve aralıklarını yazmıyor; okunabilen tek şablon kapak sayfasıdır. Künye metnin biçimine dokunmaz.", "Alanınızda hangisi yaygınsa dipnotlu ya da metin içi İSNAD kullanılır.", TOOL],
  }, { together: true, note: "Başlık ve yazar satırları derginin kapak şablonuna göredir (Adobe Garamond Pro, Word'le gelmez).", title: { font: "Adobe Garamond Pro", size: 12 }, titleEn: { bold: false, italic: true }, author: author({ font: "Adobe Garamond Pro", size: 12, bold: true, center: true }, { font: "Adobe Garamond Pro", size: 12, center: true }) }),
  entry({
    id: "tetkik", name: "Tetkik", publisher: "Oku Okut Derneği", updated: "2026-05-12", sources: ["sayfa", "şablon"],
    page: { width: 16, height: 24, top: 2.2, right: 1.6, bottom: 1, left: 1.6 },
    body: r(GEN, 10.5, 1.08, 0, 8, 0.5), abstract: r(GEN, 9.5, 0.93, 0, 0, 0), heading: { font: "Calibri", size: 10.5, bold: true, before: 24, after: 8 },
    headings: { oz: { font: "Calibri", size: 16, bold: true, before: 24, after: 8 }, anahtar: { font: "Calibri", size: 16, bold: true, before: 24, after: 8 }, abstract: { font: "Calibri", size: 16, bold: true, before: 24, after: 8 }, keywords: { font: "Calibri", size: 16, bold: true, before: 24, after: 8 }, giris: { font: "Calibri", size: 16, bold: true, before: 24, after: 8 } },
    bibliography: { font: GEN, size: 10.5, line: 1.08, before: 0, after: 8, first: -1, left: 1 },
    styles: ISNAD, abstractWords: { min: 250, max: 400 }, keywords: { min: 5 }, required: REQUIRED,
    notes: ["Punto ve aralıklar şablondan okundu; şablonda Öz ve Giriş başlıkları 16, metindeki başlıklar 10,5 puntodur.", "Alanınızda hangisi yaygınsa dipnotlu ya da metin içi İSNAD kullanılır. " + FIRST_KEY, "En az 4–5 maddelik \"Öne Çıkanlar\" isteniyor.", NO_LENGTH],
  }, {
    note: "Derginin şablonundaki sıra.", keyHeading: true, title: { font: "Calibri", size: 16, before: 12, after: 8 }, author: author({ font: "Charis SIL", size: 9, center: true, before: 12, after: 0 }, { font: GEN, size: 8, center: true, before: 0, after: 0 }),
    extra: [
      title("one", "Öne Çıkanlar", [line({ font: "Calibri", size: 16, before: 24, after: 8 }, "Öne Çıkanlar", { bold: true }), ...Array.from({ length: 5 }, () => line({ font: GEN, size: 9.5, left: 1.27, before: 0, after: 0 }, "• [Öne çıkan bulgu]"))]),
      title("bilgi", "Makale bilgileri", [line({ font: "Calibri", size: 16, before: 24, after: 8 }, "Makale Bilgileri", { bold: true }), line({ font: GEN, size: 8 }, "", { table: [["Etik Beyan", "[Etik ilkelere uyulduğu; tez ya da bildiriden üretildiyse bunu yazın]"], ["Etik Kurul İzni", "[Gerekiyorsa kurul, tarih ve sayı]"], ["Yazar Katkıları", "[Birden çok yazar varsa yüzdeler]"], ["Çıkar Çatışması", "[Varsa yazın; yoksa belirtin]"], ["Finansman", "[Varsa kurum ve numara; yoksa belirtin]"]] })]),
    ],
    pageLines: [header({ font: GEN, size: 9 }, "Makalenin İlk Hâli", "first", { right: true, italic: true }), footer({ font: GEN, size: 8 }, "Tetkik eISSN: 2980-3543", "first", { center: true, italic: true })],
  }),
  entry({
    id: "tiad", name: "Türkiye İlahiyat Araştırmaları Dergisi", updated: "2026-10-24", sources: ["sayfa"],
    page: { ...A4, top: 4, right: 4, bottom: 4, left: 5 }, body: { font: PAL, size: 9, line: 1, justify: true }, footnote: { font: PAL, size: 7, line: 1, before: 0, after: 2, first: -0.5, left: 0.5, justify: true },
    styles: NOTE, abstractWords: { min: 100, max: 150 }, keywords: { min: 5, max: 7 }, words: { max: 9000, scope: "all" }, required: ["oz", "anahtar", "abstract", "keywords", "kaynakca"],
    notes: ["Makale en az 5.000, en çok 9.000 kelime (35 sayfa), başlık en çok 10–12 kelimedir.", "Satır aralığı \"en az 12 nk\"dır; Künye tek satır yazar.", "Üç satırdan uzun alıntı 7 punto, iki yandan 1,5 cm içeridedir. " + ANONYMOUS],
  }, { note: "Yazım kuralları sayfasına göre hazırlandı. Yazar bilgisi kabulden sonra eklenir.", title: { font: PAL, size: 10 }, text: { font: PAL, size: 9 } }),
  entry({
    id: "tid", name: "Trabzon İlahiyat Dergisi", publisher: "Trabzon Üniversitesi", updated: "2026-10-20", sources: ["sayfa", "şablon"],
    page: { width: 16, height: 24, top: 2.5, right: 1.8, bottom: 1.2, left: 1.8 },
    body: r(GEN, 9.5, 1, 0, 6, 0.5), abstract: r(GEN, 9.5, 1, 0, 0, 0), heading: { font: GEN, size: 10, bold: true },
    bibliography: r(GEN, 9.5, 1, 0, 0, -1), footnote: { font: GEN, size: 8, line: 1, first: -0.5, left: 0.5 },
    styles: NOTE, abstractWords: { min: 250, max: 300 }, keywords: { min: 5, max: 5 }, words: { max: 9000, scope: "all" }, required: REQUIRED,
    notes: ["Makale 5.000–9.000 kelime olmalı. " + FIRST_KEY, "Metin aralığı sayfada yalnız \"6 nk\"dır; önce 0, sonra 6 olduğu şablondan okundu.", "Türkçe metinde transkripsiyon kullanılmaz; İngilizce bölümlerde EI3 yazımı istenir. Blok alıntı 8 punto, soldan 1,25 cm içeridedir."],
  }, {
    note: "Derginin şablonundaki sıra. Şablonun üst yazısı başka bir derginin örnek metnini taşıdığından yalnız başlık ve sayfa numarası eklenir.", keyHeading: true, title: { font: GEN, size: 12, before: 12, after: 12 },
    pageLines: running({ font: GEN, size: 8 }),
  }),
  entry({
    id: "tudear", name: "Türkiye Din Eğitimi Araştırmaları Dergisi", updated: "2026-12-15", sources: ["sayfa", "şablon"],
    page: { width: 16.5, height: 24, top: 1.89, right: 2.2, bottom: 2, left: 2.2 },
    body: r("Calibri", 9.5, 1.15, 6, 6, 0), abstract: r("Calibri", 8, 1, 6, 0, 0), extended: { font: "Calibri", size: 9.5 }, heading: { font: "Calibri", size: 9.5, bold: true, before: 6, after: 6 },
    headings: { oz: { font: "Calibri", size: 8, bold: true, before: 6, after: 0 }, abstract: { font: "Calibri", size: 8, bold: true, before: 6, after: 0 } },
    bibliography: r("Calibri", 9.5, 1.15, 6, 6, -1),
    styles: ["apa"], abstractWords: { min: 150, max: 200 }, extendedWords: { min: 750, max: 1000 }, keywords: { min: 5, max: 8 }, words: { max: 12000, scope: "all" }, required: REQUIRED,
    notes: ["Makale 5.000–12.000 kelime olmalı. " + NEW_PAGE, "Kâğıt ve kenar boşluğu şablondan okundu (sayfa \"normal kenar aralıkları\" diyor).", "Türkçe makalede geniş İngilizce özet istenir; kabulden sonra da gönderilebilir."],
  }, {
    note: "Derginin şablonundaki sıra. Şablonda bunlar iki tablonun içindedir; Künye paragraf olarak ekler. Tarihleri dergi doldurur.", extended: "end",
    title: { font: "Calibri", size: 11, line: 1.15, before: 6, after: 6 }, author: author({ font: "Calibri", size: 7.5, bold: true, center: true }, { font: "Calibri", size: 6.5 }),
    pageLines: [header({ font: "Calibri", size: 5.5 }, "TUDEAR [sayı] - [ay yıl], [sayfa aralığı] | Türkiye Din Eğitimi Araştırmaları Dergisi", "first"), footer({ font: "Calibri", size: 8 }, "https://dergipark.org.tr/tr/pub/tudear", "first", { center: true })],
  }),
  entry({
    id: "uluid", name: "Uludağ İlahiyat Dergisi", publisher: "Bursa Uludağ Üniversitesi", sources: ["sayfa", "şablon"],
    page: { width: 19, height: 25, top: 2.5, right: 2.5, bottom: 2.5, left: 2.5 },
    body: r(GEN, 12, 1, 6, 6, 0.5), abstract: r(GEN, 10, 1, 0, 0, 0), heading: { font: GEN, size: 12, bold: true, before: 12, after: 12, first: 0.5, left: 0 },
    bibliography: r(GEN, 12, 1, 6, 6, -0.5), footnote: r(GEN, 10, 1, 0, 0, -0.5),
    styles: NOTE, keywords: { min: 5, max: 8 }, words: { max: 9000, scope: "all" }, required: REQUIRED,
    notes: ["Derginin iki şablonu ayrılıyor: Türkçe makale şablonunda öz 10 punto, başlık 12; biçim tablosunda öz 11, başlık 14 punto. Türkçe makale şablonu esas alındı.", "Metin ISNAD Font'la da yazılabilir. Üst bilgi, alt bilgi ve sayfa numarası istenmiyor. " + NEW_PAGE, "Sayfadaki 150–250 kelimelik öz sınırı çeviriler için yazılmış; telif makalede sınır belirtilmiyor."],
  }, { note: "Türkçe makale şablonundaki sıra. Üst ve alt yazı istenmiyor.", oneLine: true, title: { font: GEN, size: 12, center: false, before: 18, after: 12 } }),
  entry({
    id: "umde", name: "UMDE Dini Tetkikler Dergisi", publisher: "Nevşehir Hacı Bektaş Veli Üniversitesi", sources: ["sayfa"],
    page: { ...A4, top: 2, right: 2, bottom: 2, left: 2.5 },
    body: r("Garamond", 11, 1, 6, 6, 0), abstract: { font: "Garamond", size: 10, line: 1 }, heading: { font: "Garamond", size: 11, bold: true, before: 6, after: 6, first: 0, left: 0 }, footnote: r("Garamond", 9, 1, 0, 0, -0.5),
    styles: ISNAD, abstractWords: { min: 150, max: 200 }, extendedWords: { min: 750, max: 800 }, keywords: { min: 5, max: 6 }, words: { max: 8000, scope: "all" }, required: ["oz", "anahtar", "abstract", "keywords", "extended", "kaynakca"],
    notes: ["8.000 kelimeyi aşan makale doğrudan reddediliyor. " + FIRST_KEY, "Anahtar kelimeler 9 puntodur. Kaynakça'nın biçimi okunamadı; derginin asıl şablonuna ulaşılamadı, yalnız etik beyan formu açıldı.", EITHER],
  }, {
    note: "Yazım kuralları sayfasına göre hazırlandı. Yazar bilgisi ilk sayfada istenir; geniş özet sona eklenir.", extended: "end", title: { font: "Garamond", size: 11 }, author: author({ font: "Garamond", size: 11, center: true }, { font: "Garamond", size: 9, center: true }),
  }),
  entry({
    id: "usul", name: "Usul İslam Araştırmaları", publisher: "İstanbul Sabahattin Zaim Üniversitesi", updated: "2025-06-18", sources: ["sayfa", "şablon"],
    page: { width: 16, height: 23.5, top: 2.5, right: 2, bottom: 2, left: 2 },
    body: r(TR, 10.5, 1.25, 6, 6, 1), abstract: r(TR, 9, 1, 0, 0, 0, 1), heading: { font: TR, size: 11, bold: true, before: 12, after: 6, first: 0, left: 1 },
    headings: { oz: { font: TR, size: 9, bold: true }, abstract: { font: TR, size: 9, bold: true } },
    bibliography: r(TR, 9, 1, 6, 6, -1), footnote: r(TR, 8, 1, 0, 0, -0.5),
    styles: ISNAD, abstractWords: { min: 150, max: 250 }, required: REQUIRED,
    notes: ["Kâğıt sayfada A4, şablonda 16×23,5 cm; şablondaki esas alındı.", "Öz Türkçe, İngilizce ve Arapça istenir; Arapça başlık ve öz (Traditional Arabic) şablon dosyasıyla gelir; şablonsuz uydurmada siz ekleyin. Öz sağdan da 1 cm içeridedir.", "Blok alıntı 9 punto, soldan 1,25 cm içeridedir.", EITHER, NO_LENGTH],
  }, {
    note: "Derginin sırası. Unvan, kurum, e-posta ve ORCID yazar adına bağlı * dipnotunda istenir; Künye onu adın altına yazar, dipnota siz taşıyın.",
    title: { font: TR, size: 13, line: 1.5, before: 12, after: 12 }, author: author({ font: TR, size: 12, line: 1.5, before: 12, after: 12, right: true }, { font: TR, size: 8 }),
  }),
  ...([["yaduitmed", "Yakın Doğu Üniversitesi İslam Tetkikleri Merkezi Dergisi", "2687-4148"], ["ydoguilaf", "Yakın Doğu Üniversitesi İlahiyat Fakültesi Dergisi", "2687-4121"]] as const).map(([id, name, issn]) => entry({
    id, name, publisher: "Yakın Doğu Üniversitesi", sources: ["sayfa", "şablon"],
    page: { width: 16, height: 24, top: 2.5, right: 1.8, bottom: 1.2, left: 1.8 },
    body: r(GEN, 9.5, 1, 0, 6, 0.5), abstract: r(GEN, 9.5, 1, 0, 0, 0), heading: { font: GEN, size: 10.5, bold: true, line: 1, before: 6, after: 6, first: 0, left: 0.5 },
    headings: { oz: { font: GEN, size: 10.5, bold: true, before: 6, after: 6 }, anahtar: { font: GEN, size: 10.5, bold: true, before: 6, after: 6 }, abstract: { font: GEN, size: 10.5, bold: true, before: 6, after: 6 }, keywords: { font: GEN, size: 10.5, bold: true, before: 6, after: 6 } },
    bibliography: r(GEN, 9.5, 1, 0, 0, -1), footnote: { font: GEN, size: 8.5 },
    styles: NOTE, keywords: { min: 4, max: 7 }, words: { max: 10000, scope: "all" }, required: [...REQUIRED, "beyanname"],
    notes: ["Araştırma makalesi 5.000–10.000 kelime olmalı. " + NEW_PAGE, "Öz'ün kelime sınırı okunan kurallarda görülmedi.", "Sayfa numarası eklenmesi istenmiyor; şablondaki üst yazılarda ise sayfa numarası var. Künye numarasız ekler."],
  }, {
    note: "Derginin şablonundaki sıra. Beyanname Kaynakça'dan önce gelir. Dergi sayfa numarası eklenmesini istemediği için üst yazıya numara konmaz.", keyHeading: true,
    title: { font: GEN, size: 12, before: 6, after: 12 }, author: author({ font: GEN, size: 9 }, { font: GEN, size: 9 }),
    extra: [section("beyanname", "Beyanname", [line({ font: GEN, size: 10.5, bold: true, line: 1, before: 6, after: 6, first: 0, left: 0.5 }, "Beyanname", { heading: true }), line(r(GEN, 9.5, 1, 0, 6, 0.5), "[Etik beyan, yazar katkıları, finansman ve çıkar çatışması]")], "beforeBibliography")],
    pageLines: [header({ font: GEN, size: 8 }, "{baslik}", "even"), header({ font: GEN, size: 8 }, "{baslikEn}", "all", { right: true }), footer({ font: GEN, size: 8 }, `https://dergipark.org.tr/tr/pub/${id}`, "even"), footer({ font: GEN, size: 8 }, `${name} | e-ISSN: ${issn}`, "all"), footer({ font: GEN, size: 8 }, `${name} | e-ISSN: ${issn}`, "first")],
  })),
];
