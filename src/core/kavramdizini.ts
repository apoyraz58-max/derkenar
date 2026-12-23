/**
 * Kavram dizini (W3.05): metinde geçen DİA terimleri, tamlamalar ve kullanıcının eklediği kavramlar,
 * alfabetik ve sayfa numaralı. Word'den bağımsızdır: yer bulma, önerilen seçim, sıralama ve satırlar.
 * Sayfa numarasını Word verir (`src/addin/kavram-word.ts`).
 */
import { termFixes, isSuffix, phraseHits, phraseKey, spellingKey, termHits, type DocTerms, type Term, type TermCorpus, type TermIndex } from "./istilah.js";

/** Bir paragraf ya da not. */
export interface ConceptSegment {
  text: string;
  /** Gövde paragrafının ya da notun sırası; Word tarafı yerini bununla bulur. */
  at: number;
  part: "main" | "foot" | "end";
}

export interface ConceptPlace {
  segment: number;
  surface: string;
  at: number;
}

export interface Concept {
  key: string;
  title: string;
  places: ConceptPlace[];
  /** Geçtiği paragraf ve not sayısı. */
  segments: number;
  own: boolean;
  /** Kendiliğinden işaretli gelir mi; gelmiyorsa nedeni. */
  suggested: boolean;
  why?: "sik" | "genel" | "gunluk" | "tanim" | "tek";
}

/** Belgede kayıtlı seçimler: eklenen kavramlar ve önerinin tersine işaretlenenler. */
export interface ConceptChoice {
  add?: string[];
  on?: string[];
  off?: string[];
}

/** DİA'nın kendi tanımlarında bu kadar çok geçen kelime ("ilim", "eser") ayırt edici kavram sayılmaz. */
const GENERAL = 60;
/** Günlük Türkçede de çok kullanılan madde başlıkları: bulunur, işaretsiz gelir. */
const EVERYDAY = new Set("hata metin sebep şart derece ihtiyaç hesap saat tercih borç ayak işaret kuvvet vakit meclis tarif ateş post istisna tabiat zayıf kanun delil resim şirket imkan bahis cins tenkit teşhis kadem halka sefer ceza ihtisar".split(" "));
/** Paragrafların bu payından çoğunda geçen kelimenin sayfa listesi bir işe yaramaz. */
const OFTEN = 0.25;

const capital = (s: string): boolean => s.charAt(0) !== s.charAt(0).toLocaleLowerCase("tr");
const sameWriting = (a: string, b: string): boolean => a.toLocaleLowerCase("tr").replace(/[‘’'ʿʾ`´]/g, "") === b.replace(/[‘’'ʿʾ`´]/g, "");
const upperFirst = (s: string): string => s.charAt(0).toLocaleUpperCase("tr") + s.slice(1);

/** Künye'nin yazdığı metni (atıf, kaynakça) aynı uzunlukta boşlukla örter: eser adındaki kelime kavram değildir. */
export function ownTextMask(own: readonly string[]): (text: string) => string {
  const HEAD = 10;
  const byHead = new Map<string, string[]>();
  for (const o of new Set(own.flatMap((x) => x.split(/[\r\n]+/)).map((x) => x.trim()))) {
    if (o.length < HEAD) continue;
    const k = o.slice(0, HEAD);
    byHead.set(k, [...(byHead.get(k) ?? []), o].sort((a, b) => b.length - a.length));
  }
  if (!byHead.size) return (t) => t;
  return (text) => {
    let out = "";
    let from = 0;
    for (let i = 0; i + HEAD <= text.length; i++) {
      const hit = byHead.get(text.slice(i, i + HEAD))?.find((o) => text.startsWith(o, i));
      if (!hit) continue;
      out += text.slice(from, i) + " ".repeat(hit.length);
      from = i + hit.length;
      i = from - 1;
    }
    return out + text.slice(from);
  };
}

function ownIndex(words: readonly string[]): TermIndex {
  const phrases = new Map<string, Term>();
  for (const w of words) {
    const title = w.trim().replace(/\s+/g, " ");
    // Eksi kimlik: DİA maddesi değil, kullanıcının kavramı (tek kelime de olabilir).
    if (phraseKey(title).length >= 2) phrases.set(phraseKey(title), { id: -1, title, definition: "", disciplines: [], seeAlso: [], source: {}, basis: "terim" });
  }
  return { terms: new Map(), titles: new Map(), dropped: new Map(), spellings: new Map(), phrases };
}

export function findConcepts(segments: readonly ConceptSegment[], index: TermIndex, corpus: TermCorpus, terms: DocTerms = {}, choice: ConceptChoice = {}): Concept[] {
  const found = new Map<string, Concept & { spelled: Map<string, number>; fixed: boolean; basis: Term["basis"] }>();
  const own = ownIndex(choice.add ?? []);
  // Yazılışı başlığa uymayan kelime ancak denetimin de o terimin yanlış yazımı saydığı yerde kavramdır:
  // "dahil" (Dahîl), "araya" (Arâyâ) başka kelimelerdir.
  const misspelt = new Set(termFixes(segments.map((s) => s.text).join("\n"), index, corpus).filter((f) => f.doubt !== "kelime").map((f) => f.from));
  const kept = new Set([...(terms.ignore ?? []), ...Object.keys(terms.prefer ?? {})]);
  const add = (key: string, title: string, fixed: boolean, isOwn: boolean, basis: Term["basis"], spelling: string, place: ConceptPlace) => {
    const c = found.get(key) ?? found.set(key, { key, title, fixed, own: isOwn, basis, places: [], segments: 0, suggested: true, spelled: new Map() }).get(key)!;
    if (c.places.at(-1)?.segment !== place.segment) c.segments++;
    c.places.push(place);
    c.spelled.set(spelling, (c.spelled.get(spelling) ?? 0) + 1);
  };
  segments.forEach((s, segment) => {
    const taken: [number, number][] = [];
    const free = (a: number, b: number) => taken.every(([x, y]) => b <= x || a >= y);
    for (const [idx, isOwn] of [[own, true], [index, false]] as const) {
      for (const p of phraseHits(s.text, idx)) {
        if (!free(p.at, p.end)) continue;
        taken.push([p.at, p.end]);
        add((isOwn ? "+" : "") + p.key, p.term.title, true, isOwn, "terim", "", { segment, surface: p.surface, at: p.at });
      }
    }
    for (const h of termHits(s.text, index)) {
      if (!free(h.at, h.at + h.token.length)) continue;
      // Yalnız kendi maddesi olan kelime; ek olmayan kalıntı ve kişi adı olabilecek yer alınmaz.
      const exact = (index.terms.get(h.key) ?? []).filter((t) => spellingKey(t.title) === h.key);
      if (!exact.length || !isSuffix(h.token.slice(h.stem.length))) continue;
      if (capital(h.token) && corpus.names.has(h.key)) continue;
      if (!kept.has(h.key) && !misspelt.has(h.token) && !exact.some((t) => sameWriting(t.title, h.spelling))) continue;
      const titles = new Set(exact.map((t) => t.title));
      const basis = exact.some((t) => t.basis === "terim") ? "terim" : "tanim";
      add(h.key, terms.prefer?.[h.key] ? upperFirst(terms.prefer[h.key]!) : exact[0]!.title, titles.size === 1 || Boolean(terms.prefer?.[h.key]), false, basis, h.spelling, { segment, surface: h.stem, at: h.at });
    }
  });
  const on = new Set(choice.on ?? []);
  const off = new Set(choice.off ?? []);
  return [...found.values()].map(({ spelled, fixed, basis, ...c }) => {
    // DİA'da iki ayrı yazılışla başlık varsa (usul, usûl) belgede en çok kullanılanı.
    const title = fixed ? c.title : upperFirst([...spelled].sort((a, b) => b[1] - a[1])[0]![0]);
    const general = [...(corpus.stems.get(c.key)?.values() ?? [])].reduce((a, b) => a + b, 0) > GENERAL;
    const why = c.own ? undefined
      : segments.length >= 20 && c.segments > segments.length * OFTEN ? "sik" as const
      : general ? "genel" as const
      : EVERYDAY.has(c.key) ? "gunluk" as const
      : basis === "tanim" ? "tanim" as const
      : c.key.length < 4 ? "tek" as const : undefined;
    return { ...c, title, suggested: off.has(c.key) ? false : on.has(c.key) || !why, ...(why ? { why } : {}) };
  }).sort((a, b) => compareEntries(a.title, b.title));
}

const sortKey = (s: string): string => spellingKey(s).replace(/^(el|er|es|et|ez|en|ed|eş|ez|eż)[-‐]/, "");
const compareEntries = (a: string, b: string): number => sortKey(a).localeCompare(sortKey(b), "tr") || a.localeCompare(b, "tr");

function roman(value: number): string {
  let rest = value;
  let out = "";
  for (const [n, s] of [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]] as const) {
    for (; rest >= n; rest -= n) out += s;
  }
  return out;
}

/** "3, 7-9, 12": üç ve daha çok ardışık sayfa aralık olur; 1 numaralı sayfadan öncekiler Romen. */
export function pageList(pages: Iterable<number>, firstArabic = 1): string {
  const sorted = [...new Set(pages)].sort((a, b) => a - b);
  const label = (p: number) => (p >= firstArabic ? String(p - firstArabic + 1) : roman(p));
  const out: string[] = [];
  for (let i = 0; i < sorted.length; ) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j]! + 1 && (sorted[j]! >= firstArabic) === (sorted[j + 1]! >= firstArabic)) j++;
    if (j - i >= 2) out.push(`${label(sorted[i]!)}-${label(sorted[j]!)}`);
    else for (let k = i; k <= j; k++) out.push(label(sorted[k]!));
    i = j + 1;
  }
  return out.join(", ");
}

export interface ConceptLine {
  kind: "letter" | "entry";
  text: string;
}

export function conceptLines(entries: readonly { title: string; pages: Iterable<number> }[], firstArabic = 1): ConceptLine[] {
  const out: ConceptLine[] = [];
  let letter = "";
  for (const e of [...entries].sort((a, b) => compareEntries(a.title, b.title))) {
    const pages = pageList(e.pages, firstArabic);
    if (!pages) continue;
    const first = sortKey(e.title).charAt(0).toLocaleUpperCase("tr");
    if (first !== letter) out.push({ kind: "letter", text: (letter = first) });
    out.push({ kind: "entry", text: `${upperFirst(e.title)}, ${pages}` });
  }
  return out;
}
