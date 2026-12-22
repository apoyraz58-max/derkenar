/**
 * Hızlı atıf (W2.06): a work of the catalogs, or a reference typed whole, cited without entering
 * the user's library. The document keeps its own copy of the work, as it does for every cited work.
 *
 * Here, without Word and the DOM: which record a catalog result already is (in the library or in
 * the document), so that one work is never cited under two keys and its later notes stay short.
 */
import { builtinSource } from "./builtin.js";
import { searchFold } from "./search.js";
import { catalogSource } from "./shamela.js";
import type { Item } from "./zotero.js";

/** The catalog record an item came from ("Künye kitap kataloğu#KTP1"), or null. */
export function originOf(item: Item): string | null {
  const c = catalogSource(item);
  return builtinSource(item) ?? (c ? `${c.catalog}#${c.id}` : null);
}

/** Works the document cites that the library does not have. */
export function documentOnly(items: Readonly<Record<string, Item>>, inLibrary: (key: string) => boolean): Item[] {
  return Object.entries(items).filter(([k]) => !inLibrary(k)).map(([key, it]) => (it.key === key ? it : { ...it, key }));
}

/**
 * The record already at hand for the same catalog record. The library comes first; a record in
 * its trash does not count. Only the catalog's own number is compared: two editions stay two works.
 */
export function sameOrigin(item: Item, library: readonly Item[], cited: readonly Item[]): Item | null {
  const o = originOf(item);
  if (!o) return null;
  return library.find((i) => !i.deleted && originOf(i) === o) ?? cited.find((i) => !i.deleted && originOf(i) === o) ?? null;
}

/** Letters and spaces only, joined: "Umdetü’l-ḳārî" and "umdetül kari" are the same. */
const joined = (s: string) => searchFold(s).replace(/[^\p{L}\p{N}]/gu, "");

/**
 * How directly the words name the work, for the order across catalogs (0 best): its title is what
 * was typed; begins with it; has it before the subtitle; otherwise. One Enter cites the first row,
 * so a study about a book ("…: Umdetü'l-kârî örneği") must not stand above the book.
 */
export function titleRank(title: string, words: string): 0 | 1 | 2 | 3 {
  const q = joined(words);
  const main = joined(title.split(/[:(]/)[0]!);
  if (!q || !main) return 3;
  return main === q ? 0 : main.startsWith(q) ? 1 : main.includes(q) ? 2 : 3;
}

/** A reference typed or pasted whole: long, with its punctuation. Shorter text is a search. */
export const looksLikeReference = (q: string): boolean => q.trim().length > 35 && /[,.]/.test(q) && /\p{L}{3}/u.test(q);
