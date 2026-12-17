/**
 * In-memory search over the library. The haystack of each item is folded once
 * (Turkish dotless/dotted i, circumflex and transliteration marks, case), so a
 * query is a handful of substring checks per item: 10 000 items in a few ms.
 */
import { type Item, creatorLine, noteText, yearOf } from "./zotero.js";

const MARKS = /[̀-ͯʼʾʿ‘’‛ʹʻ'`´]/g;

/** Arabic: vowel signs and tatweel dropped, hamza forms of alif, alif maqsura and ta marbuta made plain ("الغَزَالِيّ" ~ "الغزالي"). */
export function arabicFold(s: string): string {
  return s.replace(/[\u064B-\u065F\u0670\u0640]/g, "").replace(/[إأآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ة/g, "ه");
}

/** "İhyâü ‘Ulûmi’d-Dîn" → "ihyau ulumid-din". */
export function fold(text: string): string {
  return text
    .replace(/[İIı]/g, "i")
    .normalize("NFD")
    .replace(MARKS, "")
    .toLocaleLowerCase("en-US")
    .replace(/[^\p{L}\p{N}\s.-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export { creatorLine as authorLine } from "./zotero.js";
/** Normalleştirilmiş arama metinleri: eklentide bellekte, masaüstünde veri tabanında tutulur. */
export interface SearchEntry {
  readonly family: string;
  readonly title: string;
  readonly rest: string;
  readonly year: string;
  readonly hijri: string;
}
interface Entry extends SearchEntry {
  readonly item: Item;
}

export interface SearchHit {
  readonly item: Item;
  readonly score: number;
}

export class SearchIndex {
  private entries: Entry[] = [];

  constructor(items: Iterable<Item> = []) {
    this.reset(items);
  }

  reset(items: Iterable<Item>): void {
    this.entries = [];
    for (const item of items) this.entries.push(SearchIndex.entry(item));
  }

  get size(): number {
    return this.entries.length;
  }

  private static entry(item: Item): Entry {
    return { item, ...searchEntry(item) };
  }

  /**
   * Every word of the query must match somewhere. A word matching the start of
   * an author's family name or a year scores highest, so "gazzali 1982" or
   * "yılmaz kelam" put the intended work on top.
   */
  search(query: string, limit = 50, filter?: (item: Item) => boolean): SearchHit[] {
    const words = searchFold(query).split(" ").filter(Boolean);
    const hits: SearchHit[] = [];
    for (const e of this.entries) {
      if (filter && !filter(e.item)) continue;
      const score = scoreWords(e, words);
      if (score !== null) hits.push({ item: e.item, score });
    }
    hits.sort((a, b) => b.score - a.score || compareItems(a.item, b.item));
    return hits.slice(0, limit);
  }

  /**
   * A looser second try for a query that found nothing: doubled letters count once on both
   * sides ("gazali" finds "Gazzâlî", "ibn hacer" finds "İbn Haccer"). Künye Komut uses it.
   */
  searchLoose(query: string, limit = 50): SearchHit[] {
    const words = loosen(searchFold(query)).split(" ").filter(Boolean);
    const hits: SearchHit[] = [];
    for (const e of this.entries) {
      const l = { family: loosen(e.family), title: loosen(e.title), rest: loosen(e.rest), year: e.year, hijri: e.hijri };
      const score = scoreWords(l, words);
      if (score !== null) hits.push({ item: e.item, score });
    }
    hits.sort((a, b) => b.score - a.score || compareItems(a.item, b.item));
    return hits.slice(0, limit);
  }
}

/**
 * Folding for the library search only: fold plus the Arabic letter forms. fold itself keeps
 * ة, أ … because the İSNAD type rules match Arabic titles on them (isnadmodes.ts).
 */
export const searchFold = (text: string): string => fold(arabicFold(text));

/** Doubled letters as one: "gazzali" → "gazali". */
export const loosen = (s: string): string => s.replace(/(\p{L})\1+/gu, "$1");

/** Bir kaydın arama metinleri (SearchIndex ve masaüstü dizini aynı metni kullanır). */
export function searchEntry(item: Item): SearchEntry {
  const people = item.creators;
  const title = item.fields.title ?? "";
  const rest: string[] = [];
  for (const [k, v] of Object.entries(item.fields)) if (k !== "title" && k !== "date") rest.push(v);
  return {
    family: searchFold(people.map((c) => c.lastName ?? c.name ?? "").join(" ")),
    title: searchFold([title, item.fields.shortTitle].filter(Boolean).join(" ")),
    rest: searchFold([people.map((c) => c.firstName ?? "").join(" "), ...rest, item.tags.map((t) => t.tag).join(" "), item.notes.map((n) => noteText(n.note)).join(" "), item.key].join(" ")),
    year: yearOf(item).split("/").pop() ?? "",
    hijri: yearOf(item).split("/")[0] ?? "",
  };
}

/**
 * Every word of the query must match somewhere (null: no match). A word matching the start of
 * an author's family name or a year scores highest.
 */
export function scoreWords(e: SearchEntry, words: readonly string[]): number | null {
  let score = 0;
  for (const w of words) {
    if (/^\d{3,4}$/.test(w) && (e.year === w || e.hijri === w)) score += 6;
    else if (startsWord(e.family, w)) score += 5;
    else if (e.family.includes(w)) score += 3;
    else if (startsWord(e.title, w)) score += 3;
    else if (e.title.includes(w)) score += 2;
    else if (e.rest.includes(w)) score += 1;
    else return null;
  }
  return score;
}

function startsWord(haystack: string, word: string): boolean {
  if (haystack.startsWith(word)) return true;
  let i = haystack.indexOf(` ${word}`);
  if (i >= 0) return true;
  i = haystack.indexOf(`-${word}`);
  return i >= 0;
}

/** Eşit puanlı sonuçların sırası: yazar satırı, sonra yıl. */
export interface SortKey {
  readonly line: string;
  readonly year: string;
}
export const sortKey = (item: Item): SortKey => ({ line: creatorLine(item), year: yearOf(item) });
export const compareSortKeys = (a: SortKey, b: SortKey): number => a.line.localeCompare(b.line, "tr") || a.year.localeCompare(b.year);

export function compareItems(a: Item, b: Item): number {
  return compareSortKeys(sortKey(a), sortKey(b));
}

/**
 * Quick format, as in Zotero's citation bar: "gazzali 1/45", "gazzali s. 45",
 * "kemalpaşazade vr. 12b" → search words + cilt/sayfa. A lone four-digit number
 * stays a year ("gazzali 1982").
 */
export function parseQuick(q: string): { words: string; volume?: string; locator?: string; label?: string } {
  const m = /^(.*?)[\s,]+(?:(s\.|ss\.|sayfa|vr\.|varak)\s*)?(\d+\/\d+[ab]?(?:-\d+[ab]?)?|\d{1,3}[ab]?(?:-\d+[ab]?)?|\d{4}[ab]?-\d+[ab]?)$/i.exec(q.trim());
  const prefixed = /^(.*?)[\s,]+(s\.|ss\.|sayfa|vr\.|varak)\s*(\d+[ab]?(?:-\d+[ab]?)?)$/i.exec(q.trim());
  // "md. 35/4": an article of a law (İSNAD writes "md. 35/4"; the slash is not a volume here).
  const article = /^(.*?)[\s,]+(md\.|madde)\s*(\d+(?:\/\d+)*(?:-\d+)?)$/i.exec(q.trim());
  if (article && article[1]!.trim()) return { words: article[1]!, locator: article[3]!, label: "sub verbo" };
  const hit = prefixed ?? m;
  if (!hit || !hit[1]!.trim()) return { words: q };
  // İSNAD writes varak numbers without "vr." (77b): the prefix is only a typing aid.
  const label = undefined as string | undefined;
  const loc = hit[3]!;
  const slash = /^(\d+)\/(.+)$/.exec(loc);
  return { words: hit[1]!, ...(slash ? { volume: slash[1], locator: slash[2] } : { locator: loc }), ...(label ? { label } : {}) };
}

