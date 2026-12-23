/**
 * Dergi profilleri (W6.02): the writing rules a journal publishes, as data.
 *
 * Rules only: the journals' Word templates are not copied or published. Every value was read from
 * the journal's own page ("sayfa") or from the template that page links to ("şablon"). A rule the
 * journal does not state is left out, never guessed; where page and template disagree the page is
 * taken and the difference is written in `notes`.
 */

import { ESCI } from "./dergi-esci.js";
import { TRDIZIN } from "./dergi-trdizin.js";

/** Lengths in cm, spaces and sizes in points, line spacing as a multiple (1 = tek). */
export interface ParaRule {
  readonly font?: string;
  readonly size?: number;
  readonly bold?: boolean;
  readonly line?: number;
  readonly before?: number;
  readonly after?: number;
  /** First line; negative: hanging. */
  readonly first?: number;
  /** Where the text (not a hanging first line) begins. */
  readonly left?: number;
  readonly justify?: boolean;
}

export interface Range {
  readonly min?: number;
  readonly max?: number;
}

export type SectionName = "oz" | "anahtar" | "abstract" | "keywords" | "giris" | "sonuc" | "beyanname" | "kaynakca" | "extended";

export interface Journal {
  readonly id: string;
  readonly name: string;
  readonly publisher?: string;
  readonly url: string;
  /** The day the rules were read (ISO). */
  readonly checked: string;
  /** "Son güncelleme" on the journal's page, when it gives one. */
  readonly updated?: string;
  /** Where the journal is indexed, as DergiPark and TR Dizin listed it on `checked`. */
  readonly indexes?: readonly ("ESCI" | "TR Dizin")[];
  readonly sources: readonly ("sayfa" | "şablon")[];
  readonly page?: { readonly width?: number; readonly height?: number; readonly top: number; readonly right: number; readonly bottom: number; readonly left: number };
  readonly body: ParaRule;
  readonly abstract?: ParaRule;
  /** The extended abstract, when it does not follow `abstract`. */
  readonly extended?: ParaRule;
  readonly heading?: ParaRule;
  /** Headings that differ from `heading` (Öz, Kaynakça …). */
  readonly headings?: Partial<Readonly<Record<SectionName, ParaRule>>>;
  readonly bibliography?: ParaRule;
  readonly footnote?: ParaRule;
  /** Künye style ids the journal accepts, the usual one first. */
  readonly styles: readonly string[];
  readonly abstractWords?: Range;
  readonly extendedWords?: Range;
  readonly keywords?: Range;
  /** `all`: everything counts; `main`: without abstracts, notes, bibliography and appendices; `noExtended`: all but the extended abstract. */
  readonly words?: { readonly max: number; readonly scope: "all" | "main" | "noExtended" };
  readonly required?: readonly SectionName[];
  /** The journal wants only the Normal style: no heading styles. */
  readonly noHeadingStyles?: boolean;
  /** What Künye does not check or could not decide; shown to the user. */
  readonly notes: readonly string[];
}

const SAMER_HEADING: ParaRule = { font: "Book Antiqua", size: 11, bold: true, line: 1.25, before: 6, after: 6, first: 0, left: 0, justify: true };
const TAKRIR_FRONT: ParaRule = { font: "Cambria", size: 10, bold: true, line: 1, before: 12, after: 6, first: 0, left: 0 };
const CUID_ABSTRACT: ParaRule = { font: "Gentium Plus", size: 9, bold: true, line: 1 };
const A4 = { width: 21, height: 29.7 };
const DERGIPARK = (slug: string) => `https://dergipark.org.tr/tr/pub/${slug}/writing-rules`;
const TOOL_NOTE = "Dergi, atıfların bir atıf programıyla yapılmasını zorunlu tutuyor ve programları adıyla sayıyor; Künye'nin kabul edilip edilmediğini dergiye sorun.";

const FIRST_FIVE: readonly Journal[] = [
  {
    id: "samer", name: "Akademik Siyer Dergisi", indexes: ["TR Dizin"], url: DERGIPARK("samer"), checked: "2026-12-22", sources: ["sayfa"],
    page: { ...A4, top: 2, right: 2, bottom: 2, left: 2 },
    body: { font: "Book Antiqua", size: 11, line: 1.25, before: 6, after: 6, first: 0.7, left: 0, justify: true },
    abstract: { font: "Book Antiqua", size: 10, line: 1, before: 6, after: 6, first: 0, left: 0, justify: true },
    heading: { font: "Book Antiqua", size: 12, bold: true, line: 1.25, before: 6, after: 6, first: 0.7, left: 0, justify: true },
    headings: { oz: SAMER_HEADING, abstract: SAMER_HEADING, kaynakca: { ...SAMER_HEADING, size: 12 } },
    bibliography: { font: "Book Antiqua", size: 11, line: 1.25, before: 6, after: 6, first: -0.7, left: 0.7, justify: true },
    footnote: { font: "Book Antiqua", size: 10, line: 1, before: 0, after: 0, first: -0.3, left: 0, justify: true },
    styles: ["isnad-dipnotlu"],
    noHeadingStyles: true,
    notes: [
      "Birinci düzey başlıklar ile Giriş, Sonuç ve Kaynakça tamamen büyük harfle yazılır; Giriş, Sonuç ve Kaynakça dışındaki başlıklar numaralanır (1., 1.1.).",
      "Kaynakça ayrı sayfada başlar. Üstbilgi, altbilgi, sayfa numarası ve yazar bilgisi eklenmez.",
      "Türkçe metinde Ḥ, Ṣ, Ṭ gibi noktalı harfler kullanılmaz (İngilizce başlık, Abstract ve İngilizce kaynak hariç).",
      "Sayfada öz, anahtar kelime ve makale uzunluğu için sınır yazmıyor.",
    ],
  },
  {
    id: "cuid", name: "Cumhuriyet İlahiyat Dergisi", indexes: ["ESCI", "TR Dizin"], url: DERGIPARK("cuid"), checked: "2026-12-22", updated: "2026-12-15", sources: ["sayfa", "şablon"],
    page: { ...A4, top: 2.5, right: 2, bottom: 1.5, left: 2 },
    body: { font: "Gentium Plus", size: 9, line: 1, before: 3, after: 3, first: 1, left: 0, justify: true },
    abstract: { font: "Gentium Plus", size: 9 },
    heading: { font: "Gentium Plus", size: 10, bold: true, line: 1 },
    headings: { oz: CUID_ABSTRACT, abstract: CUID_ABSTRACT },
    bibliography: { font: "Gentium Plus", size: 9, line: 1, before: 3, after: 3, first: -1, left: 1, justify: true },
    footnote: { font: "Gentium Plus", size: 8, line: 1, before: 0, after: 0, first: -0.5, left: 0.5, justify: true },
    styles: ["isnad-dipnotlu"],
    abstractWords: { min: 200, max: 250 },
    extendedWords: { min: 750, max: 1000 },
    words: { max: 10000, scope: "all" },
    required: ["oz", "abstract", "giris", "sonuc", "kaynakca", "extended"],
    notes: [
      "Kelime sınırı başvuru içindir; yayında 11.000. İngilizce makalede başvuruda 12.000, yayında 13.000; geniş özet istenmez.",
      "İngilizce makalede APA 7 ve Chicago 18 de kabul edilir; Türkçe makalede yalnız İSNAD 2.",
      "Geniş özet kaynakçadan sonra gelir. Makalede yazar kimliğini belli eden bilgi bulunmaz.",
      TOOL_NOTE,
    ],
  },
  {
    id: "milel", name: "Milel ve Nihal", indexes: ["TR Dizin"], url: DERGIPARK("milel"), checked: "2026-12-22", updated: "2026-07-03", sources: ["sayfa", "şablon"],
    page: { top: 2.5, right: 2.5, bottom: 2.5, left: 2.5 },
    body: { font: "Times New Roman", size: 10, line: 1.2, before: 6, after: 6, first: 0.5, left: 0, justify: true },
    abstract: { font: "Times New Roman", size: 9, line: 1, before: 6, after: 0, first: 0.5, left: 0, justify: true },
    heading: { font: "Times New Roman", bold: true },
    bibliography: { font: "Times New Roman", size: 8, line: 1, before: 0, after: 0, first: -1, left: 1, justify: true },
    footnote: { font: "Times New Roman", size: 8, line: 1 },
    styles: ["isnad-dipnotlu"],
    abstractWords: { max: 200 },
    keywords: { min: 3, max: 5 },
    words: { max: 7500, scope: "main" },
    required: ["oz", "anahtar", "abstract", "keywords", "kaynakca"],
    notes: [
      "Kâğıt boyutu çelişkili: sayfa A4 diyor, şablon 17 × 25 cm. Künye kâğıt boyutunu değiştirmez; dergiye sorun.",
      "Şablonda satır aralığı tam 14 nk; sayfadaki 1,2 esas alındı.",
      "Başlıkların puntosu sayfada yazmıyor.",
    ],
  },
  {
    id: "takrir", name: "Takrir", publisher: "Muş Alparslan Üniversitesi İlahiyat Fakültesi", url: DERGIPARK("takrir"), checked: "2026-12-22", updated: "2026-08-24", sources: ["sayfa", "şablon"],
    page: { width: 16, height: 24, top: 2, right: 2, bottom: 2, left: 2 },
    body: { font: "Cambria", size: 10, line: 1, before: 6, after: 6, first: 0.75, left: 0, justify: true },
    abstract: { font: "Cambria", size: 10, line: 1, first: 0, left: 0, justify: true },
    heading: { font: "Cambria", size: 10, bold: true, line: 1, before: 9, after: 6, first: 0.75, left: 0, justify: true },
    headings: { oz: TAKRIR_FRONT, anahtar: TAKRIR_FRONT, abstract: TAKRIR_FRONT, keywords: TAKRIR_FRONT },
    bibliography: { font: "Cambria", size: 10, line: 1, before: 3, after: 3, first: -1, left: 1, justify: true },
    footnote: { font: "Cambria", size: 8, line: 1, before: 0, after: 2, first: -0.3, left: 0.3, justify: true },
    styles: ["isnad-dipnotlu", "isnad-metinici"],
    abstractWords: { min: 250, max: 350 },
    keywords: { min: 5, max: 5 },
    required: ["oz", "anahtar", "abstract", "keywords", "giris", "sonuc", "kaynakca"],
    notes: [
      "Öz için sayfa 250–350, Türkçe makale şablonu 250–300 kelime istiyor; Künye sayfadaki sınırı denetler.",
      "Paragraf aralıkları, kâğıt boyutu (16×24 cm) ve dipnot girintisi Türkçe makale şablonundan okundu. İngilizce ve Arapça şablonlar incelenmedi.",
      "Giriş, Sonuç, Kaynakça ve ana başlık dışındaki başlıklar numaralanır. Giriş ve Kaynakça yeni sayfadan başlar. İlk anahtar kelime bilim dalı olmalı.",
      "Türkçe metinde Arapça kelime ve adlar transkripsiyonsuz yazılır; yazımda DİA esastır.",
      "Sayfada makale uzunluğu için sınır yazmıyor.",
    ],
  },
  {
    id: "vanid", name: "Van İlahiyat Dergisi", indexes: ["TR Dizin"], publisher: "Van Yüzüncü Yıl Üniversitesi İlahiyat Fakültesi", url: DERGIPARK("vanid"), checked: "2026-12-22", sources: ["sayfa", "şablon"],
    page: { ...A4, top: 2.5, right: 2.5, bottom: 2.5, left: 2.5 },
    body: { font: "Cambria", size: 10, line: 1.25, before: 0, after: 0, first: 1, left: 0, justify: true },
    abstract: { font: "Cambria", size: 9, line: 1.25, first: 0, left: 0, justify: true },
    heading: { font: "Cambria", size: 11, bold: true, line: 1.25, before: 6, after: 3, first: 0, left: 0, justify: true },
    bibliography: { font: "Cambria", size: 9, line: 1.25, before: 0, after: 0, first: -1, left: 1, justify: true },
    footnote: { font: "Cambria", size: 8, line: 1, first: -0.2, left: 0.2 },
    styles: ["isnad-dipnotlu"],
    abstractWords: { min: 250, max: 500 },
    extendedWords: { min: 250, max: 500 },
    keywords: { min: 5 },
    words: { max: 9000, scope: "noExtended" },
    required: ["oz", "anahtar", "abstract", "keywords", "extended", "giris", "sonuc", "beyanname", "kaynakca"],
    notes: [
      "Anahtar kelime sayısı çelişkili: sayfa en az 5, şablon 4–5 diyor; 5 ikisine de uyar.",
      "Giriş, Sonuç, Beyanname ve Kaynakça dışındaki başlıklar numaralanır (1., 1.1.).",
      "Yazar bilgisi yalnız başlık sayfasında bulunur; üstbilgi, altbilgi ve sayfa numarası eklenmez.",
      TOOL_NOTE,
    ],
  },
];

/** In Turkish alphabetical order. */
export const JOURNALS: readonly Journal[] = [...FIRST_FIVE, ...[...ESCI, ...TRDIZIN].map((x) => x.journal)].sort((a, b) => a.name.localeCompare(b.name, "tr", { sensitivity: "base" }));

export const journalById = (id: string | undefined): Journal | undefined => JOURNALS.find((j) => j.id === id);
