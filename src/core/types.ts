/** CSL-JSON item (https://citeproc-js.readthedocs.io/en/latest/csl-json/markup.html). */
export interface CslName {
  family?: string;
  given?: string;
  literal?: string;
  "non-dropping-particle"?: string;
  "dropping-particle"?: string;
  suffix?: string;
}

export interface CslDate {
  "date-parts"?: (number | string)[][];
  literal?: string;
  raw?: string;
}

export interface CslItem {
  id: string;
  type: string;
  title?: string;
  author?: CslName[];
  editor?: CslName[];
  translator?: CslName[];
  issued?: CslDate;
  "container-title"?: string;
  publisher?: string;
  "publisher-place"?: string;
  volume?: string | number;
  issue?: string | number;
  page?: string;
  DOI?: string;
  ISBN?: string;
  URL?: string;
  [field: string]: unknown;
}

/** One cited work inside a citation, as stored in the document. */
export interface CiteRef {
  id: string;
  /** Cilt of a multi-volume work; with a page it becomes "1/45" (İSNAD). */
  volume?: string;
  locator?: string;
  /** CSL locator label: page, chapter, volume, folio, … (default page). */
  label?: string;
  prefix?: string;
  /**
   * What stands before a prefixed work that is not the first of its note: a full stop, a semicolon, or
   * Künye's own choice (ayirac.ts). Absent in citations made before this: semicolon, as they were written.
   */
  before?: "auto" | "." | ";";
  suffix?: string;
  "suppress-author"?: boolean;
  /** Hadith: kitâb name ("Menâḳıb"), bâb or hadith number, hadith no in parentheses, free text in parentheses. */
  kitab?: string;
  bab?: string;
  hadisNo?: string;
  paren?: string;
  /** Explicit dictionary use for a book whose title is inconclusive. */
  dictionary?: boolean;
  /** Dictionary: madde ("delîl"). */
  madde?: string;
  /** Kur’ân: sûre number and âyet ("8", "2" → el-Enfâl 8/2). */
  sure?: string;
  ayet?: string;
  /** Kitâb-ı Mukaddes: book abbreviation, bab in `bab`, cümle ("Yar.", "1", "12" → Yar.1:12). */
  kitap?: string;
  cumle?: string;
  "author-only"?: boolean;
}

export interface StoredCitation {
  items: CiteRef[];
  /** Text written by hand over the generated text; kept on refresh when set. */
  override?: string;
}

/** Everything the document keeps, so it renders without the library. */
export interface DocState {
  v: 1;
  style: string;
  locale: string;
  /** Cited works (Künye/Zotero item data), so the document renders without the library. */
  items: Record<string, import("./zotero.js").Item>;
  citations: Record<string, StoredCitation>;
  /** Last rendered HTML per citation; only changed citations are rewritten. */
  rendered: Record<string, string>;
  bibliographyHtml?: string;
  /** "footnote" (default) or "endnote" for note styles. */
  notes?: "footnote" | "endnote";
  /** Re-render automatically when citations move, appear or disappear. For this session only: not saved, every opening starts on. */
  auto?: boolean;
  /** Legacy setting. Ignored on read and dropped when saving. */
  keepLibrary?: boolean;
  /** Heading put above a new bibliography ("Kaynakça"); empty string: no heading. */
  bibTitle?: string;
  /** Citations changed by hand in Word (id → their text), found by the last refresh. */
  edited?: Record<string, string>;
  /** A style loaded from a .csl file (style id "custom:…"): kept in the document so it renders anywhere. */
  customStyle?: { id: string; title: string; xml: string };
  /** Kaynakçayı düzenle: works listed though not cited, and cited works left out. */
  bibUncited?: string[];
  bibExcluded?: string[];
  /** Kısaltmalar listesi: abbreviations found in the document's own text at the last scan, and the list last written. */
  abbrDoc?: string[];
  abbrSig?: string;
  /** Bibliography divided by kind (Yazma Eserler, Kitaplar, Makaleler …). */
  bibSections?: boolean;
  /** Kitap adları transkripsiyonsuz: "Câmiʿu’s-sahîh" for "Câmiʿu’ṣ-ṣaḥîḥ" (the records keep the transcription). */
  plainTitles?: boolean;
  /**
   * Güncelleme kipi: "akilli" (default) puts a new citation in order at once, rewriting only
   * the citations it affects; "hizli" writes it with a provisional text and puts the
   * document in order once typing pauses (Adım 5).
   */
  updateMode?: "akilli" | "hizli";
  /** Citations written with a provisional text, not yet put in order (kept when the document is closed). */
  pending?: string[];
  /** Dipnot hafızası: the document's favorite works (keys), first in the empty search. */
  favorites?: string[];
  /** Kaynaklandırma görevleri (W2.05), anchored by hidden bookmarks. */
  tasks?: import("./gorev.js").Gorev[];
  /** Istılah (W3.05) belge sözlüğü: terim anahtarı → bu belgede tercih edilen yazılış; yok sayılan terimler. */
  terms?: import("./istilah.js").DocTerms;
  /** Kavram dizini (W3.05): eklenen kavramlar ve önerinin tersine işaretlenenler. */
  concepts?: import("./kavramdizini.js").ConceptChoice;
  /** Kitap adları: bu belgede olduğu gibi kalması istenen adların anahtarları. */
  titlesKept?: string[];
  /** The journal chosen for this document (W6.02, src/core/dergiler.ts). */
  journal?: string;
  /** The front matter Künye wrote into this document, so that another journal's can replace it. */
  front?: import("./dergigiris.js").FrontRecord;
  /** The text's own measures before a journal's layout, to go back to where the next journal says nothing. */
  layout?: import("./dergiprofil.js").LayoutRecord;
  /** Künye ID (W3.04): eser anahtarı → bu belgede tercih edilen baskı. Var olan atıfları değiştirmez. */
  editions?: import("./baskilar.js").DocEditions;
}

/** Formatted run of text produced from citeproc HTML. */
export interface Segment {
  text: string;
  italic?: boolean;
  bold?: boolean;
  smallCaps?: boolean;
  superscript?: boolean;
  subscript?: boolean;
  underline?: boolean;
}
