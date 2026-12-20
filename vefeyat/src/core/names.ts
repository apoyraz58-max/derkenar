/**
 * Name matching, ported from the VBA 0.3.41 functions noted on each export.
 *
 * Scores (`nameMatch`):
 *   4 identical normalized name
 *   3 identical once spaces are removed ("Kıvâmü's-sünne" = "Kıvâmüssünne")
 *   2 every query token appears in the name
 *   1 substring of the compact name, or a near spelling (edit distance 1–2)
 *   0 no match
 */
import { collapseLetters, normalize } from "./normalize.js";
import { vbTrim } from "./text.js";

const TURKISH_ENDINGS: ReadonlySet<string> = new Set([
  "in", "nin", "un", "nun", "a", "e", "ya", "ye", "na", "ne", "i", "u", "yi", "yu",
  "da", "de", "ta", "te", "nda", "nde", "dan", "den", "tan", "ten", "ndan", "nden",
  "la", "le", "yla", "yle", "daki", "deki", "taki", "teki", "ndaki", "ndeki",
  "ca", "ce", "casina", "cesine", "inki", "ninki", "unki", "nunki",
]);

/**
 * `VfNameQuery`: removes a Turkish case ending written after an apostrophe
 * ("Gazzâlî'nin" -> "Gazzâlî"). Transliterated parts such as "Ebu'l-…" or
 * "…'s-sünne" are kept.
 */
export function nameQuery(value: string): string {
  const plain = value.replace(/[’‘ʼ]/g, "'");
  const at = plain.lastIndexOf("'") + 1; // 1-based like InStrRev
  if (at <= 1) return value;
  const ending = plain.slice(at);
  // Circumflex vowels belong to a transliterated name, not a Turkish ending.
  if (/[âîûÂÎÛ]/.test(ending)) return value;
  return TURKISH_ENDINGS.has(normalize(ending)) ? value.slice(0, at - 1) : value;
}

/** `VfnTextName`: "Râzî, Fahreddin" -> "Fahreddin Râzî"; other values unchanged. */
export function textName(value: string): string {
  value = vbTrim(value);
  const comma = value.indexOf(",") + 1;
  if (comma < 2) return value;
  if (value.indexOf(",", comma) >= 0) return value;
  for (const marker of ["(", ")", ":", ";", "/", "\r", "\n"]) {
    if (value.includes(marker)) return value;
  }
  const left = vbTrim(value.slice(0, comma - 1));
  const right = vbTrim(value.slice(comma));
  return left.length > 0 && right.length > 0 ? `${right} ${left}` : value;
}

/** `VfLookupTokens`: drops Arabic article tokens. */
export function lookupTokens(value: string): string {
  return value
    .split(" ")
    .filter((part) => !["", "el", "er", "es", "et", "ez", "en", "ed", "al"].includes(part))
    .join(" ");
}

/** `VfContainsTokens`: every space-separated token of `term` occurs in `name`. */
export function containsTokens(name: string, term: string): boolean {
  if (term.length === 0) return false;
  return term.split(" ").every((token) => name.includes(token));
}

/** `VfSharesBigram`. */
export function sharesBigram(name: string, term: string): boolean {
  for (let i = 0; i < term.length - 1; i++) {
    if (name.includes(term.slice(i, i + 2))) return true;
  }
  return false;
}

/** `VfNearWord`: Levenshtein distance of `word` and `term` is at most `limit`. */
export function nearWord(word: string, term: string, limit: number, from = 0, to = word.length): boolean {
  const length = to - from;
  if (Math.abs(length - term.length) > limit || length === 0) return false;
  // Two rows reused across calls: the lookup runs this for every catalog row.
  if (rowA.length <= term.length) {
    rowA = new Int32Array(term.length + 16);
    rowB = new Int32Array(term.length + 16);
  }
  let previous = rowA;
  let current = rowB;
  for (let j = 0; j <= term.length; j++) previous[j] = j;
  for (let i = 1; i <= length; i++) {
    current[0] = i;
    let best = i;
    const ch = word.charCodeAt(from + i - 1);
    for (let j = 1; j <= term.length; j++) {
      const cost = ch === term.charCodeAt(j - 1) ? 0 : 1;
      let value = (previous[j] as number) + 1;
      if ((current[j - 1] as number) + 1 < value) value = (current[j - 1] as number) + 1;
      if ((previous[j - 1] as number) + cost < value) value = (previous[j - 1] as number) + cost;
      current[j] = value;
      if (value < best) best = value;
    }
    if (best > limit) return false;
    const swap = previous;
    previous = current;
    current = swap;
  }
  return (previous[term.length] as number) <= limit;
}
let rowA = new Int32Array(64);
let rowB = new Int32Array(64);

/** `VfSpellingMatch`. `term` is the compact (space-free) query. */
export function spellingMatch(
  name: string,
  compactName: string,
  term: string,
  foldedName = "",
  foldedTerm = "",
): boolean {
  if (term.length < 5 || term.length > 80) return false;
  if (foldedTerm.length === 0) foldedTerm = collapseLetters(term);
  if (foldedName.length === 0) foldedName = collapseLetters(compactName);
  if (foldedName.includes(foldedTerm)) return true;
  // At lengths >= 5 (distance 1) or >= 9 (distance 2) a possible edit match
  // must retain a bigram; this only rules out impossible matches.
  if (!sharesBigram(compactName, term)) return false;
  const limit = term.length >= 9 ? 2 : 1;
  if (nearWord(compactName, term, limit)) return true;
  // Each word of the name, without splitting it into new strings.
  let start = 0;
  for (let k = 0; k <= name.length; k++) {
    if (k === name.length || name.charCodeAt(k) === 32) {
      if (k > start && nearWord(name, term, limit, start, k)) return true;
      start = k + 1;
    }
  }
  return false;
}

/** `VfNameMatch` on already normalized values. */
export function nameMatch(
  name: string,
  compactName: string,
  term: string,
  compactTerm: string,
  foldedName = "",
  foldedTerm = "",
  termTokens: readonly string[] = term.split(" "),
): number {
  if (term.length === 0 || name.length === 0 || compactTerm.length === 0) return 0;
  if (name === term) return 4;
  if (compactName === compactTerm) return 3;
  if (termTokens.every((token) => name.includes(token))) return 2;
  if (compactName.includes(compactTerm)) return 1;
  if (spellingMatch(name, compactName, compactTerm, foldedName, foldedTerm)) return 1;
  return 0;
}

/** `VfLooseNameMatch`: multi-word queries whose words appear in any order. */
/**
 * Joins a one-letter article to its words in normalized text: "fahru l islam"
 * → "fahrulislam", as the joined spelling "Fahrülislâm" normalizes. "b" (bin) stays.
 */
export function fuseNormalizedLinks(value: string): string {
  let fused = value;
  for (let previous = ""; previous !== fused; ) {
    previous = fused;
    fused = fused.replace(/(\S+) ([lsdtzrn]) (\S+)/, "$1$2$3");
  }
  return fused;
}

export function looseNameMatch(name: string, query: string): number {
  query = fuseNormalizedLinks(lookupTokens(query));
  name = fuseNormalizedLinks(name);
  if (!query.includes(" ")) return 0;
  if (containsTokens(name, query)) return 2;
  const wanted = query.split(" ");
  const words = lookupTokens(name).split(" ");
  if (wanted.length > words.length) return 0;
  const used = new Array<boolean>(words.length).fill(false);
  const matched = new Array<boolean>(wanted.length).fill(false);
  wanted.forEach((want, i) => {
    const j = words.findIndex((word, k) => !used[k] && word === want);
    if (j >= 0) {
      used[j] = true;
      matched[i] = true;
    }
  });
  let approximate = false;
  for (let i = 0; i < wanted.length; i++) {
    if (matched[i]) continue;
    const want = wanted[i] as string;
    if (want.length < 5) return 0;
    const limit = want.length >= 9 ? 2 : 1;
    const j = words.findIndex((word, k) => !used[k] && nearWord(word, want, limit));
    if (j < 0) return 0;
    used[j] = true;
    approximate = true;
  }
  return approximate ? 1 : 2;
}

/** `VefeyatNameMatch`: score of a raw catalog name against a raw query. */
const ARTICLES = new Set(["el", "er", "es", "et", "ez", "en", "ed"]);
export const dropArticles = (value: string): string => value.split(" ").filter((w) => w && !ARTICLES.has(w)).join(" ");

export function nameScore(name: string, query: string): number {
  const term = normalize(nameQuery(query));
  const normalizedName = normalize(name);
  let score = nameMatch(normalizedName, normalizedName.split(" ").join(""), term, term.split(" ").join(""));
  // The Arabic article is spelling, not identity: "Ebû Bekir er-Râzî" is "Ebû Bekir Râzî".
  const bareName = dropArticles(normalizedName);
  const bareTerm = dropArticles(term);
  if (bareTerm && (bareName !== normalizedName || bareTerm !== term)) {
    score = Math.max(score, nameMatch(bareName, bareName.split(" ").join(""), bareTerm, bareTerm.split(" ").join("")));
  }
  return score === 0 ? looseNameMatch(normalizedName, term) : score;
}

/**
 * `VfProminence`: well-known bearers of a short name rank first
 * ("Râzî" -> Fahreddin er-Râzî). `query` is the compact normalized query.
 */
export function prominence(shortName: string, query: string): number {
  const short = normalize(shortName);
  const preferred: Record<string, string> = {
    razi: "fahreddin er razi",
    gazali: "gazzali",
    buhari: "buhari muhammed b ismail",
    muslim: "muslim b haccac",
    taberi: "taberi muhammed b cerir",
    // English spellings ("Al-Ghazālī").
    ghazali: "gazzali",
    alghazali: "gazzali",
    alrazi: "fahreddin er razi",
    arrazi: "fahreddin er razi",
  };
  let value = 0;
  const wanted = preferred[collapseLetters(query)];
  if (wanted !== undefined && short === wanted) value = 5000;
  if (short === query) value += 100;
  return value;
}

/**
 * "Fahrü’l-İslâm" → "Fahrülİslâm": the joined spelling of a compound with an
 * article ("’l-", "’d-", "’ş-" …), as many texts write it ("Fahrülislâm",
 * "Şemsüleimme", "Sadrüşşerîa").
 */
export function fuseLinks(value: string): string {
  return value.replace(/(\p{L})[’'‘ʼ](\p{Ll}{1,2})[-‐](\p{L})/gu, "$1$2$3");
}

/** A lakap: a joined compound ("Hüccetü’l-İslâm", "Şemsüleimme") or a "-ddin" name ("Fahreddin", "Takıyyüddîn"). */
const HONORIFIC = /^\p{Lu}\p{L}*([’'‘ʼ]\p{Ll}{1,2}[-‐]\p{L}+|(ed|üd|ud|id|ed)d[iî]n|ülislâm|ülislam|üleimme|üşşerîa)$/u;

/**
 * Lakap + nisba short forms of a full name: every lakap before the first
 * "b." with each of the first three nisbas ("el-Pezdevî", "et-Tûsî").
 */
export function honorificAliases(fullName: string): string[] {
  const words = fullName.trim().split(/\s+/);
  const firstB = words.findIndex((w) => w === "b." || w === "bin" || w === "bint");
  const head = words.slice(0, firstB < 0 ? Math.min(words.length, 4) : firstB);
  const isKunya = (w: string): boolean => /^(Eb[ûüu]|Ebi|Ümm[üu]?)([’'‘]|$|-)/i.test(w);
  const honorifics = head.filter((w) => HONORIFIC.test(w) && !isKunya(w));
  const nisbas = words.filter((w) => /^(el|er|es|et|ez|en|ed|eş)[-‐]\p{Lu}/iu.test(w)).slice(0, 3);
  // The künye that follows a lakap ("Fahrü’l-İslâm Ebü’l-Usr … el-Pezdevî"); a joined one is one word.
  const kunyas = head.flatMap((w, k) => (isKunya(w) ? [/[’'‘-]/.test(w) ? w : `${w} ${head[k + 1] ?? ""}`.trim()] : []));
  return honorifics.flatMap((h) => nisbas.flatMap((n) => [`${h} ${n}`, ...kunyas.map((c) => `${h} ${c} ${n}`)]));
}

/** Eponyms of a school whose catalog short name is longer than the school word: "Eş‘arî" alone is Ebü’l-Hasan. */
export const EPONYMS: Readonly<Record<string, string>> = { esari: "Eş‘arî, Ebü’l-Hasan" };

/** Words before a name that are no part of it: "Molla", "Şeyh" … */
const HEAD_TITLES = new Set(["molla", "seyh", "imam", "hz", "hazret", "hazreti", "kadi", "kadı", "mevlana", "seyyid", "hace", "baba", "dede", "sultan", "emir"]);

/**
 * Short-name word + nisba from the full name, the way a text often writes a
 * person: "Ahund Molla" / "Muhammed Kâzım-ı Horasânî" → "Ahund Horasânî"
 * (in text also "Ahund el-Horasânî"). The head is the first word of the short
 * name that is not a title; the nisbas are the full name's last two words
 * ending in -î, article and izafet left out.
 */
export function headNisbaAliases(shortName: string, fullName: string): string[] {
  if (!fullName || fullName === "---") return [];
  const head = shortName
    .split(",")[0]!
    .trim()
    .split(/\s+/)
    .find((w) => w.length >= 3 && !HEAD_TITLES.has(normalize(w).replace(/\s/g, "")));
  if (!head) return [];
  const nisbas = fullName
    .split(/\s+/)
    .map((w) => w.replace(/^(el|er|es|et|ez|en|ed|eş)[-‐]/i, "").replace(/[,;)]+$/, ""))
    .filter((w) => /^\p{Lu}\p{L}{2,}î$/u.test(w))
    .slice(-2);
  const own = normalize(head);
  return nisbas.filter((n) => normalize(n) !== own).map((n) => `${head} ${n}`);
}

/**
 * "İbn Hacer el-Askalânî" → "İbn Hacer": the way texts mostly write it. Several persons may share
 * it (el-Heytemî is an İbn Hacer too), so it only finds the mention; the identity is not settled by it.
 */
export function ibnAlias(shortName: string): string {
  return /^(İbn\s\p{Lu}[\p{L}‘’'ʿʾ]+)\s(?:el|er|es|et|ez|en|ed|eş)[-‐]\p{Lu}[\p{L}‘’'ʿʾ]+$/u.exec(shortName.trim())?.[1] ?? "";
}

/**
 * A Western name used by its surname, as social sciences do: "Émile Durkheim" →
 * "Durkheim", "Ferdinand de Saussure" → "Saussure", "de Saussure". For entries
 * from Wikidata only (DİA names follow other rules).
 */
export function surnameAliases(shortName: string, source: string): string[] {
  if (!source.startsWith("https://www.wikidata.org/") || shortName.includes(",")) return [];
  const words = shortName.replace(/\s*\(.*\)\s*$/, "").trim().split(/\s+/);
  if (words.length < 2) return [];
  const last = words[words.length - 1] as string;
  if (last.length < 3 || /^(I|II|III|IV|V|VI|VII|VIII|IX|X|Jr\.?|Sr\.?)$/.test(last)) return [];
  const particle = words[words.length - 2] as string;
  const out = [last];
  if (/^(de|da|di|du|van|von|der|den|le|la|del|della|ibn|bin)$/i.test(particle)) out.push(`${particle} ${last}`);
  return out;
}

/** Other spellings kept in the full-name column, separated by " | " (Wikidata catalogs): each is a name. */
export function spellingVariants(fullName: string): string[] {
  if (!fullName.includes(" | ")) return [];
  // Not abbreviations ("Tert.") or inverted forms ("Addams,Jane"); at least three letters.
  return fullName
    .split(" | ")
    .map((v) => v.trim())
    .filter((v) => (v.match(/\p{L}/gu) ?? []).length >= 3 && !v.includes(",") && !/\.$/.test(v));
}
