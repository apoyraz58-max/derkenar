/**
 * Üç katmanlı aramanın üçüncü katmanı (W3.02): kütüphanede ve yerleşik katalogda olmayan kaynak için
 * başlık/yazar sorgusuyla haricî kataloglar. Yalnız kullanıcı istediğinde çalışır; gönderilen tek şey
 * arama kutusundaki sorgudur. Sonuçlar "doğrulanmadı" sayılır: kayıt kütüphaneye kullanıcı seçince,
 * İSNAD düzeltmeleriyle girer.
 *
 * Kaynaklar:
 * - Crossref REST API (`/works?query.bibliographic=`): DOI'li makale, kitap ve kitap bölümü.
 * - K10plus SRU (`pica.all=`): Alman ortak kataloğu; Türkçe, Arapça ve Osmanlıca kitaplar dahil.
 *
 * Crossref sorguya gevşek eşleşme döndürür; burada sorgunun her sözcüğü başlık, yazar, dergi ya da
 * yılda geçmiyorsa sonuç atılır (belirleyici süzgeç).
 */
import { marcRecordToItem, marcRecords, unCaps } from "./isbn.js";
import { type Item, emptyItem } from "./zotero.js";

type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export type ExternalSource = "crossref" | "k10plus";

export const EXTERNAL_LABEL: Record<ExternalSource, string> = { crossref: "Crossref", k10plus: "K10plus" };

export interface ExternalHit {
  source: ExternalSource;
  /** DOI (Crossref) ya da PPN (K10plus). */
  id: string;
  item: Item;
}

export interface ExternalResult {
  query: string;
  hits: ExternalHit[];
  /** Yanıt vermeyen ya da hata döndüren kaynaklar. */
  failed: { source: ExternalSource; error: string }[];
  /** Kaynağın döndürdüğü, süzgeçten geçemeyen sonuç sayısı. */
  dropped: number;
}

export interface ExternalOptions {
  fetchFn?: Fetch;
  sources?: readonly ExternalSource[];
  /** Kaynak başına en çok sonuç. */
  rows?: number;
  /** Kaynak başına bekleme sınırı (ms). */
  timeoutMs?: number;
}

const fold = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLocaleLowerCase("tr")
    .replace(/ı/g, "i")
    .replace(/[‘’'ʿʾ`]/g, "");

/** Sorgunun anlamlı sözcükleri: harfli sözcükler (en az 2 harf) ve dört haneli yıllar. */
export function queryWords(q: string): { words: string[]; years: string[] } {
  const tokens = fold(q).match(/[\p{L}\p{N}]+/gu) ?? [];
  const years = tokens.filter((t) => /^\d{4}$/.test(t));
  const words = tokens.filter((t) => /\p{L}/u.test(t) && t.length >= 2);
  return { words, years };
}

/** Haricî arama sorgusu olarak yeterli mi: en az iki sözcük ya da 5 harfli bir sözcük. */
export function externalQueryOk(q: string): boolean {
  const { words } = queryWords(q);
  return words.length >= 2 || words.some((w) => w.length >= 5);
}

/** Sonuç, sorgunun bütün sözcüklerini (önek olarak) ve yılı içeriyor mu. */
export function matchesQuery(item: Item, q: string): boolean {
  const { words, years } = queryWords(q);
  const f = item.fields;
  const hay = fold(
    [f.title, f.shortTitle, f.publicationTitle, f.bookTitle, f.publisher, ...item.creators.map((c) => [c.lastName, c.firstName, c.name].filter(Boolean).join(" "))]
      .filter(Boolean)
      .join(" "),
  );
  const tokens = new Set(hay.match(/[\p{L}\p{N}]+/gu) ?? []);
  const has = (w: string) => tokens.has(w) || [...tokens].some((t) => t.startsWith(w));
  if (!words.every(has)) return false;
  const y = /\d{4}/.exec(f.date ?? "")?.[0];
  return years.every((x) => x === y);
}

// ---------------------------------------------------------------- Crossref

interface CrossrefWork {
  DOI?: string;
  type?: string;
  title?: string[];
  subtitle?: string[];
  author?: { family?: string; given?: string; name?: string }[];
  editor?: { family?: string; given?: string; name?: string }[];
  "container-title"?: string[];
  publisher?: string;
  "publisher-location"?: string;
  issued?: { "date-parts"?: (number | null)[][] };
  published?: { "date-parts"?: (number | null)[][] };
  volume?: string;
  issue?: string;
  page?: string;
  ISSN?: string[];
  ISBN?: string[];
  language?: string;
}

const CROSSREF_TYPE: Record<string, string> = {
  "journal-article": "journalArticle",
  book: "book",
  monograph: "book",
  "edited-book": "book",
  "reference-book": "book",
  "book-chapter": "bookSection",
  "book-section": "bookSection",
  "book-part": "bookSection",
  "proceedings-article": "conferencePaper",
  dissertation: "thesis",
};

const CROSSREF_FIELDS = "DOI,type,title,subtitle,author,editor,container-title,publisher,publisher-location,issued,published,volume,issue,page,ISSN,ISBN";

/** HTML etiketlerini (<i>, <sub>) ve fazla boşluğu atar. */
const plain = (s: string | undefined) => (s ?? "").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim();

const person = (creatorType: string) => (a: { family?: string; given?: string; name?: string }) =>
  a.family ? { creatorType, lastName: unCaps(plain(a.family)), firstName: unCaps(plain(a.given)) } : { creatorType, name: plain(a.name) };

/** Crossref kaydı → Künye kaydı; desteklenmeyen tür ya da başlıksız kayıt null. */
export function crossrefWorkToItem(w: CrossrefWork): Item | null {
  const type = CROSSREF_TYPE[w.type ?? ""];
  const title = plain(w.title?.[0]);
  if (!type || !title || !w.DOI) return null;
  const item = emptyItem(type, "crossref");
  const sub = plain(w.subtitle?.[0]);
  item.fields.title = sub && !title.toLocaleLowerCase("tr").includes(sub.toLocaleLowerCase("tr")) ? `${title}: ${sub}` : title;
  // Derlemede bölüm yazarları kitabın değil, editörlerin kitabıdır (isbn.ts ile aynı kural).
  const bookByEditors = type === "book" && (w.type === "edited-book" || ((w.editor?.length ?? 0) > 0 && (w.author?.length ?? 0) >= 3));
  item.creators = [...(bookByEditors ? [] : (w.author ?? [])).map(person("author")), ...(w.editor ?? []).map(person("editor"))].filter((c) => c.lastName || c.name);
  const container = plain(w["container-title"]?.[0]);
  if (container) {
    if (type === "journalArticle") item.fields.publicationTitle = container;
    else if (type === "bookSection") item.fields.bookTitle = container;
    else if (type === "conferencePaper") item.fields.proceedingsTitle = container;
  }
  const y = (w.issued ?? w.published)?.["date-parts"]?.[0]?.[0];
  if (y) item.fields.date = String(y);
  if (type !== "journalArticle" && w.publisher) item.fields.publisher = plain(w.publisher);
  if (type !== "journalArticle" && w["publisher-location"]) item.fields.place = plain(w["publisher-location"]);
  if (w.volume) item.fields.volume = plain(w.volume);
  if (w.issue) item.fields.issue = plain(w.issue);
  if (w.page) item.fields.pages = plain(w.page).replace(/-/g, "–");
  if (type === "journalArticle" && w.ISSN?.[0]) item.fields.ISSN = w.ISSN[0];
  if (type === "book" && w.ISBN?.[0]) item.fields.ISBN = w.ISBN[0].replace(/[^\dXx]/g, "");
  if (w.language) item.fields.language = w.language;
  item.fields.DOI = w.DOI.toLowerCase();
  return item;
}

async function crossref(q: string, rows: number, f: Fetch): Promise<ExternalHit[]> {
  const url = `https://api.crossref.org/works?query.bibliographic=${encodeURIComponent(q)}&rows=${rows}&select=${CROSSREF_FIELDS}`;
  const r = await f(url);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const items = ((await r.json()) as { message?: { items?: CrossrefWork[] } }).message?.items ?? [];
  return items.flatMap((w) => {
    const item = crossrefWorkToItem(w);
    return item ? [{ source: "crossref" as const, id: item.fields.DOI!, item }] : [];
  });
}

// ---------------------------------------------------------------- K10plus

/**
 * CQL: her sözcük başlıkta ya da şahıs adında (`pica.tit`, `pica.per`), dört haneli sayı yayım
 * yılında (`pica.jah`), "and" bağlı. `pica.all` konu başlıklarını da tarar ve aranan eser yerine
 * konuyla ilgili kitapları getirir. Tırnak ve CQL işleçleri atılır.
 */
export function k10plusQuery(q: string): string {
  const tokens = q.match(/[\p{L}\p{N}]+/gu) ?? [];
  return tokens
    .filter((t) => !/^(and|or|not|prox)$/i.test(t))
    .map((t) => (/^\d{4}$/.test(t) ? `pica.jah=${t}` : /^\d+$/.test(t) ? `pica.all=${t}` : `(pica.tit=${t} or pica.per=${t})`))
    .join(" and ");
}

function controlField(record: Element, tag: string): string {
  for (const n of Array.from(record.childNodes)) if (/(^|:)controlfield$/.test(n.nodeName) && (n as Element).getAttribute("tag") === tag) return (n.textContent ?? "").trim();
  return "";
}

function firstIsbn(record: Element): string {
  for (const n of Array.from(record.childNodes)) {
    if (!/(^|:)datafield$/.test(n.nodeName) || (n as Element).getAttribute("tag") !== "020") continue;
    for (const s of Array.from(n.childNodes)) if (/(^|:)subfield$/.test(s.nodeName) && (s as Element).getAttribute("code") === "a") return /[\dXx-]{10,17}/.exec(s.textContent ?? "")?.[0]?.replace(/-/g, "") ?? "";
  }
  return "";
}

/** SRU MARCXML yanıtı → kitap sonuçları. */
export function k10plusHits(xml: string): ExternalHit[] {
  return marcRecords(xml).flatMap((rec) => {
    const item = marcRecordToItem(rec);
    if (!item) return [];
    item.source = "k10plus";
    const isbn = firstIsbn(rec);
    if (isbn) item.fields.ISBN = isbn;
    const ppn = controlField(rec, "001");
    return [{ source: "k10plus" as const, id: ppn || item.fields.title!, item }];
  });
}

async function k10plus(q: string, rows: number, f: Fetch): Promise<ExternalHit[]> {
  const cql = k10plusQuery(q);
  if (!cql) return [];
  const r = await f(`https://sru.k10plus.de/opac-de-627?version=1.1&operation=searchRetrieve&query=${encodeURIComponent(cql)}&maximumRecords=${rows}&recordSchema=marcxml`);
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return k10plusHits(await r.text());
}

// ---------------------------------------------------------------- birleşik

const SEARCHERS: Record<ExternalSource, (q: string, rows: number, f: Fetch) => Promise<ExternalHit[]>> = { crossref, k10plus };

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("zaman aşımı")), ms);
    p.then(
      (v) => (clearTimeout(t), resolve(v)),
      (e) => (clearTimeout(t), reject(e)),
    );
  });
}

/** Aynı kaynağı ayırt eden anahtarlar: DOI, ISBN, başlık+yıl. */
export function itemKeys(item: Item): string[] {
  const f = item.fields;
  const keys: string[] = [];
  if (f.DOI) keys.push(`doi:${f.DOI.toLowerCase()}`);
  if (f.ISBN) for (const x of f.ISBN.split(/[\s,;]+/)) if (x) keys.push(`isbn:${x.replace(/[^\dXx]/g, "").toUpperCase()}`);
  const t = fold(f.title ?? "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  if (t) keys.push(`t:${t}|${/\d{4}/.exec(f.date ?? "")?.[0] ?? ""}`);
  return keys;
}

/**
 * Haricî kaynaklarda arar. Bir kaynağın hatası ötekileri durdurmaz. `known` anahtarlarından biri
 * (kütüphane, yerleşik katalog) tutan sonuç ve aynı kaynağın iki kez gelen kaydı atılır.
 */
export async function searchExternal(query: string, known: ReadonlySet<string> = new Set(), opts: ExternalOptions = {}): Promise<ExternalResult> {
  const f = opts.fetchFn ?? fetch;
  const rows = opts.rows ?? 10;
  const sources = opts.sources ?? (["crossref", "k10plus"] as const);
  const q = query.trim();
  const settled = await Promise.all(
    sources.map(async (source) => {
      try {
        return { source, hits: await withTimeout(SEARCHERS[source](q, rows, f), opts.timeoutMs ?? 15000) };
      } catch (e) {
        return { source, error: e instanceof Error ? e.message : String(e) };
      }
    }),
  );
  const seen = new Set(known);
  const hits: ExternalHit[] = [];
  let dropped = 0;
  for (const s of settled) {
    for (const hit of s.hits ?? []) {
      const keys = itemKeys(hit.item);
      if (!matchesQuery(hit.item, q)) {
        dropped++;
        continue;
      }
      if (keys.some((k) => seen.has(k))) continue;
      for (const k of keys) seen.add(k);
      hits.push(hit);
    }
  }
  return { query: q, hits, failed: settled.flatMap((s) => ("error" in s && s.error ? [{ source: s.source, error: s.error }] : [])), dropped };
}
