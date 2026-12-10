/**
 * Representative, deterministic test data for the performance laboratory.
 *
 * Everything is generated from a seed: the same profile gives the same
 * library, citations and text on every machine, so measurements can be
 * repeated and compared. Names and titles are synthetic combinations of
 * common parts (no user data, no real bibliographic claims).
 *
 * A thesis is modelled as: works (books, multi-volume works, articles, DİA
 * entries, manuscripts, chapters, theses) cited from footnotes; a footnote
 * holds one to three sources; works are cited with a Zipf-like frequency, so
 * "first" and "later" citations and ibid. sequences occur as in real theses.
 *
 * Pages are an estimate (words per page). Real pagination depends on Word,
 * fonts and layout and must be checked in Word (docs/BENCHMARKS.md).
 */
import type { CiteRef, DocState } from "../../src/core/types.js";
import { emptyState, putCitation, type FoundCitation } from "../../src/core/docstate.js";
import type { Creator, Item } from "../../src/core/zotero.js";

/** mulberry32: small, fast, seedable. */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

type R = () => number;
const pick = <T>(r: R, list: readonly T[]): T => list[Math.floor(r() * list.length)]!;
const int = (r: R, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));

const KUNYE = ["Ebû Hâmid", "Ebû Bekir", "Ebü'l-Hasan", "Ebû Abdillâh", "Ebû Mansûr", "Ebü'l-Muîn", "Ebû Hafs", "Ebü'l-Fazl"];
const ISM = ["Muhammed", "Ahmed", "Ali", "Ömer", "Hasan", "Mahmûd", "Abdullah", "İbrâhim", "Yûsuf", "Mûsâ"];
const NISBE = ["Semerkandî", "Buhârî", "Nesefî", "Râzî", "Teftâzânî", "Cürcânî", "Pezdevî", "Sâbûnî", "Mâtürîdî", "Îcî", "Kâsânî", "Serahsî", "Bâkıllânî", "Cüveynî", "İsfahânî", "Halebî"];
const MODERN_FIRST = ["Ahmet", "Mehmet", "Ayşe", "Fatma", "Hüseyin", "Zeynep", "Mustafa", "Emine", "Osman", "Halil", "Şükrü", "Gülşen"];
const MODERN_LAST = ["Yılmaz", "Kaya", "Demir", "Çelik", "Şahin", "Öztürk", "Aydın", "Arslan", "Doğan", "Koç", "Kılıç", "Aslan", "Erdoğan", "Güneş"];
const TITLE_AR = ["Kitâbü't-tevhîd", "Tebṣıratü'l-edille", "Şerḥu'l-ʿaḳāʾid", "el-Muṣtaṣfâ min ʿilmi'l-uṣûl", "Uṣûlü'd-dîn", "el-Mevâḳıf fî ʿilmi'l-kelâm", "Keşfü'l-esrâr", "el-Mebsûṭ", "Bedâʾiʿu'ṣ-ṣanâʾiʿ", "Telḫîṣü'l-edille", "el-ʿAḳîdetü'ṭ-Ṭaḥâviyye", "İḥyâʾü ʿulûmi'd-dîn", "el-Milel ve'n-niḥal", "Teʾvîlâtü'l-Ḳurʾân"];
const TITLE_TR = ["Kelâm İlminin Tarihî Gelişimi", "Osmanlı Medreselerinde Usûl Tartışmaları", "Mâtürîdî Düşüncesinde Bilgi Teorisi", "Fıkıh Usulünde İstihsan Meselesi", "Tefsir Tarihinde Dirayet Yöntemi", "Hadis Rivayetinde Senet Tenkidi", "İslâm Felsefesinde Varlık Problemi", "Tasavvufta Fenâ ve Bekā", "Klasik Dönemde Ehl-i Sünnet Akaidi", "Mezhepler Tarihi Kaynakları"];
const PUBLISHER = ["İSAM Yayınları", "Dâru'l-Kütübi'l-İlmiyye", "Dârü'l-Meşrık", "TDV Yayınları", "Kitabevi Yayınları", "Dâru Sâdır", "Mektebetü'l-Ḫâncî", "Ensar Neşriyat", "Klasik Yayınları"];
const PLACE = ["İstanbul", "Beyrut", "Kahire", "Ankara", "Dımaşk", "Bursa", "Konya", "Leiden"];
const JOURNAL = ["İslâm Araştırmaları Dergisi", "Kelâm Araştırmaları", "Dîvân: Disiplinlerarası Çalışmalar Dergisi", "Ankara Üniversitesi İlahiyat Fakültesi Dergisi", "Marmara Üniversitesi İlahiyat Fakültesi Dergisi", "Tahkik İslami İlimler Araştırma ve Neşir Dergisi"];
const LIBRARY = ["Süleymaniye Kütüphanesi", "Millet Kütüphanesi", "Beyazıt Devlet Kütüphanesi", "Râgıb Paşa Kütüphanesi", "Köprülü Kütüphanesi"];
const COLLECTION = ["Ayasofya", "Fâtih", "Şehid Ali Paşa", "Carullah", "Laleli", "Hamidiye"];
const DIA_MADDE = ["Ehl-i Sünnet", "İstihsan", "Kelâm", "Nesefî", "Mâtürîdiyye", "Tevhid", "Şerh", "Usûl-i Fıkıh", "Hadis", "Tefsir", "Akaid", "Medrese"];

const key = (prefix: string, i: number) => `${prefix}${String(i).padStart(6, "0")}`;

function classical(r: R): Creator {
  return { creatorType: "author", lastName: pick(r, NISBE), firstName: `${pick(r, KUNYE)} ${pick(r, ISM)} b. ${pick(r, ISM)} ${r() < 0.5 ? "el-" : "es-"}` };
}
function modern(r: R, type = "author"): Creator {
  return { creatorType: type, lastName: pick(r, MODERN_LAST), firstName: pick(r, MODERN_FIRST) };
}

function base(k: string, itemType: string): Item {
  return { key: k, itemType, fields: {}, creators: [], tags: [], collections: [], relations: [], notes: [], dateAdded: "2024-01-01T00:00:00Z", dateModified: "2024-01-01T00:00:00Z", source: "bench" };
}

/** Kinds of work, with their share in a theology thesis's sources. */
export type WorkKind = "book" | "multivolume" | "article" | "dia" | "manuscript" | "chapter" | "thesis";
const KINDS: readonly (readonly [WorkKind, number])[] = [["book", 0.32], ["multivolume", 0.16], ["article", 0.2], ["dia", 0.12], ["manuscript", 0.08], ["chapter", 0.07], ["thesis", 0.05]];

function kindOf(r: R): WorkKind {
  let x = r();
  for (const [k, w] of KINDS) if ((x -= w) < 0) return k;
  return "book";
}

/** One work of the given kind; `i` makes titles distinct. */
export function work(r: R, i: number, kind: WorkKind = kindOf(r)): Item {
  const k = key("W", i);
  const year = String(int(r, 1950, 2024));
  const hijri = int(r, 1300, 1445);
  switch (kind) {
    case "book":
    case "multivolume": {
      const it = base(k, "book");
      const ar = r() < 0.6;
      it.creators = [ar ? classical(r) : modern(r)];
      if (ar && r() < 0.7) it.creators.push(modern(r, "editor"));
      it.fields = { title: `${pick(r, ar ? TITLE_AR : TITLE_TR)} ${i}`, publisher: pick(r, PUBLISHER), place: pick(r, PLACE), date: ar ? `${hijri}/${hijri + 579}` : year };
      if (kind === "multivolume") it.fields.numberOfVolumes = String(int(r, 2, 13));
      if (r() < 0.25) it.fields.edition = String(int(r, 2, 5));
      return it;
    }
    case "article": {
      const it = base(k, "journalArticle");
      it.creators = [modern(r)];
      if (r() < 0.2) it.creators.push(modern(r));
      const p = int(r, 1, 300);
      it.fields = { title: `${pick(r, TITLE_TR)}: Bir İnceleme ${i}`, publicationTitle: pick(r, JOURNAL), volume: String(int(r, 1, 40)), issue: String(int(r, 1, 4)), pages: `${p}-${p + int(r, 10, 40)}`, date: year };
      if (r() < 0.4) it.fields.DOI = `10.${int(r, 1000, 9999)}/bench.${i}`;
      return it;
    }
    case "dia": {
      const it = base(k, "encyclopediaArticle");
      it.creators = [modern(r)];
      const p = int(r, 1, 560);
      it.fields = { title: `${pick(r, DIA_MADDE)} ${i}`, encyclopediaTitle: "Türkiye Diyanet Vakfı İslâm Ansiklopedisi", publisher: "TDV Yayınları", place: "İstanbul", volume: String(int(r, 1, 44)), pages: `${p}-${p + int(r, 2, 12)}`, date: String(int(r, 1988, 2013)) };
      return it;
    }
    case "manuscript": {
      const it = base(k, "manuscript");
      it.creators = [classical(r)];
      it.fields = { title: `${pick(r, TITLE_AR)} ${i}`, archive: pick(r, LIBRARY), archiveLocation: pick(r, COLLECTION), callNumber: String(int(r, 100, 4999)) };
      return it;
    }
    case "chapter": {
      const it = base(k, "bookSection");
      it.creators = [modern(r), modern(r, "editor")];
      const p = int(r, 1, 400);
      it.fields = { title: `${pick(r, TITLE_TR)} Bağlamında ${i}`, bookTitle: `${pick(r, TITLE_TR)} (Derleme)`, publisher: pick(r, PUBLISHER), place: pick(r, PLACE), pages: `${p}-${p + int(r, 15, 40)}`, date: year };
      return it;
    }
    default: {
      const it = base(k, "thesis");
      it.creators = [modern(r)];
      it.fields = { title: `${pick(r, TITLE_TR)} (Tez ${i})`, university: `${pick(r, PLACE)} Üniversitesi, Sosyal Bilimler Enstitüsü`, place: pick(r, PLACE), thesisType: r() < 0.5 ? "Doktora Tezi" : "Yüksek Lisans Tezi", date: year };
      return it;
    }
  }
}

/** A personal library of n works (deterministic for a seed). */
export function library(n: number, seed = 1): Item[] {
  const r = rng(seed);
  return Array.from({ length: n }, (_, i) => work(r, i));
}

/** The locator a citation of this work carries: page, cilt/page, or varak. */
function ref(r: R, w: Item): CiteRef {
  if (w.itemType === "manuscript") return { id: w.key, locator: `${int(r, 1, 300)}${r() < 0.5 ? "a" : "b"}`, label: "folio" };
  if (w.itemType === "encyclopediaArticle") return { id: w.key, locator: String(int(r, 1, 560)) };
  const vols = Number(w.fields.numberOfVolumes ?? 0);
  if (vols > 1) return { id: w.key, volume: String(int(r, 1, vols)), locator: String(int(r, 1, 600)) };
  return { id: w.key, locator: String(int(r, 1, 600)) };
}

export interface ThesisProfile {
  readonly citations: number;
  /** Distinct works; default: a fifth of the citations, at most 3.000. */
  readonly works?: number;
  /** Share of footnotes with more than one source. */
  readonly multiSource?: number;
  readonly seed?: number;
}

export interface Thesis {
  readonly state: DocState;
  /** The citation controls in document order, as the Word layer would find them. */
  readonly found: FoundCitation[];
  readonly works: Item[];
  /** Total source references (a footnote with three sources counts three). */
  readonly refs: number;
}

/**
 * A thesis as Künye's document state: n citation controls in footnotes, each
 * with 1–3 sources (multiSource share), works chosen with a Zipf-like
 * frequency, a third of citations repeating the previous work (ibid.).
 */
export function thesis(p: ThesisProfile): Thesis {
  const r = rng(p.seed ?? 7);
  const nWorks = p.works ?? Math.max(5, Math.min(3000, Math.round(p.citations / 5)));
  const works = Array.from({ length: nWorks }, (_, i) => work(r, i));
  const byKey = Object.fromEntries(works.map((w) => [w.key, w]));
  const zipf = () => works[Math.min(nWorks - 1, Math.floor(nWorks * Math.pow(r(), 2.2)))]!;
  const state = emptyState();
  const found: FoundCitation[] = [];
  let refs = 0;
  let last: Item | null = null;
  for (let i = 0; i < p.citations; i++) {
    const many = r() < (p.multiSource ?? 0.15) ? int(r, 2, 3) : 1;
    const list: CiteRef[] = [];
    for (let j = 0; j < many; j++) {
      const w: Item = j === 0 && last && r() < 0.3 ? last : zipf();
      if (list.some((x) => x.id === w.key)) continue;
      list.push(ref(r, w));
      last = w;
    }
    refs += list.length;
    const id = `c${String(i).padStart(6, "0")}`;
    putCitation(state, id, list, byKey);
    found.push({ id, noteIndex: i + 1, text: "" });
  }
  return { state, found, works, refs };
}

// ---------------------------------------------------------------- text

const WORDS_TR = ["kelâm", "ilminin", "temel", "meselelerinden", "biri", "olan", "bu", "konu", "müellif", "tarafından", "farklı", "açılardan", "ele", "alınmış", "ve", "delillerle", "desteklenmiştir", "ancak", "sonraki", "dönem", "âlimleri", "görüşü", "eleştirmiş", "özellikle", "usûl", "bakımından", "tartışma", "devam", "etmiştir", "nitekim", "şerhlerde", "haşiyelerde", "aynı", "mesele", "yeniden", "yorumlanmıştır", "Mâtürîdî", "Eş'arî", "ekolü", "arasındaki", "ihtilaf", "lafzî", "değil", "hakikidir"];
const WORDS_AR = ["الحمد", "لله", "رب", "العالمين", "والصلاة", "على", "رسوله", "قال", "الشيخ", "الإمام", "في", "كتاب", "التوحيد", "إن", "العلم", "بالله", "واجب", "بالعقل", "وهو", "مذهب", "أهل", "السنة"];

/** A paragraph of dense Turkish academic prose; with arabic, one Arabic quotation in it. */
export function paragraph(r: R, words: number, arabic: boolean): string {
  const out: string[] = [];
  for (let i = 0; i < words; i++) out.push(pick(r, WORDS_TR));
  if (arabic) {
    const at = int(r, 0, out.length);
    const quote = Array.from({ length: int(r, 6, 14) }, () => pick(r, WORDS_AR)).join(" ");
    out.splice(at, 0, `“${quote}”`);
  }
  const s = out.join(" ");
  return s.charAt(0).toLocaleUpperCase("tr") + s.slice(1) + ".";
}

/** Words per estimated page of body text (A4, 12 pt, 1,5 spacing, with footnotes). */
export const WORDS_PER_PAGE = 260;

export interface PageProfile {
  readonly id: string;
  readonly pages: number;
  readonly citations: number;
}

/** Document profiles: estimated pages with a typical density of seven footnotes a page. */
export const PAGE_PROFILES: readonly PageProfile[] = [
  { id: "s100", pages: 100, citations: 700 },
  { id: "s300", pages: 300, citations: 2100 },
  { id: "s500", pages: 500, citations: 3500 },
  { id: "s700", pages: 700, citations: 4900 },
  { id: "s1000", pages: 1000, citations: 7000 },
  { id: "s1500", pages: 1500, citations: 10500 },
  { id: "s1500-yogun", pages: 1500, citations: 20000 },
];

/** Citation-count profiles for the engine benchmarks. */
export const CITATION_PROFILES = [100, 1000, 3000, 5000, 10000, 20000] as const;
