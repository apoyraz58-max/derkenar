/**
 * Yerleşik veritabanı (DİA maddeleri, Künye makale kataloğunun kesin kayıtları ve Künye kitap kataloğunun
 * denetlenmiş baskıları): eklentiyle aynı
 * adresten, gerektiği kadar indirilir; kullanıcı hiçbir dosya yüklemez. Atıf sekmesinde aranan sözcüklerle
 * eşleşen maddeler ve makaleler kütüphanede yoksa tek tıkla eklenip atıfa konur.
 */
import {
  type ArticleRec,
  type BookRec,
  type DiaData,
  type DiaEntry,
  initialMatch,
  matchArticle,
  queryWords,
  rankArticles,
  rankBooks,
  searchDia,
} from "../../core/builtin.js";
import { ShardedCatalog, shardedSearch } from "../../core/sharded.js";
import type { Item } from "../../core/zotero.js";
import { DATA_BASE } from "../channel.js";
import { measure } from "../perf.js";

declare const __VERSION__: string;

const url = (p: string) => `${DATA_BASE}data/${p}?v=${encodeURIComponent(typeof __VERSION__ === "string" ? __VERSION__ : "0")}`;

/** İndirilemeyen parça sayısı: katalog araması eksik parçayı boş sayar, eksik olduğunu bu sayı söyler. */
let failures = 0;

async function json<T>(p: string): Promise<T> {
  try {
    const r = await fetch(url(p));
    if (!r.ok) throw new Error(`${p}: ${r.status}`);
    return (await r.json()) as T;
  } catch (e) {
    failures++;
    throw e;
  }
}

let dia: Promise<DiaData | null> | null = null;
const loadDia = () => (dia ??= json<DiaData>("dia.json").catch(() => null));
/** DİA maddeleri (Istılah sözlüğü bunlardan türer; dosya bir kez iner). */
export const diaEntries = async (): Promise<DiaEntry[]> => (await loadDia())?.entries ?? [];

const articleCatalog = new ShardedCatalog<ArticleRec>("makale", json);
const bookCatalog = new ShardedCatalog<BookRec>("kitap", json);

export interface BuiltinHits {
  q: string;
  dia: DiaEntry[];
  articles: ArticleRec[];
  /** Sorguyla eşleşen bütün makalelerin sayısı (gösterilenlerden fazla olabilir). */
  total: number;
  books: BookRec[];
  /** Sorguyla eşleşen bütün kitapların sayısı. */
  bookTotal: number;
}

const empty = (q: string): BuiltinHits => ({ q, dia: [], articles: [], total: 0, books: [], bookTotal: 0 });
let last: BuiltinHits = empty("");
let pending = "";
let onReady: (() => void) | null = null;

/** Sonuçlar indikçe Atıf listesini yeniden çizmek için. */
export function onBuiltinReady(fn: () => void): void {
  onReady = fn;
}

async function searchAll(q: string): Promise<void> {
  const [d, a, b] = await measure(
    "yerleşik katalog araması",
    () =>
      Promise.all([
        loadDia().then((x) => (x ? searchDia(q, x, 5) : [])),
        // Sıralanmış aday kümesinin hepsi (indirme aynı): ilgi sırasında ilk 15'i, başka sıralamada hepsi gösterilir.
        shardedSearch(articleCatalog, rankArticles, q, CANDIDATES, initialMatch),
        shardedSearch(bookCatalog, rankBooks, q, CANDIDATES),
      ]),
    ([dd, aa, bb]) => ({ dia: dd.length, makale: aa.recs.length, kitap: bb.recs.length }),
  );
  if (pending !== q) return; // kullanıcı bu arada başka bir şey yazdı
  last = { q, dia: d, articles: a.recs, total: a.total, books: b.recs, bookTotal: b.total };
  onReady?.();
}

/** Kaynak doğrulama için: sorgunun yerleşik veritabanı adayları, beklemeden ve Atıf listesine dokunmadan. */
export async function builtinCandidates(q: string, limit = 20): Promise<{ dia: DiaEntry[]; articles: ArticleRec[]; books: BookRec[]; incomplete: boolean }> {
  if (q.trim().length < 3) return { dia: [], articles: [], books: [], incomplete: false };
  const before = failures;
  const [dia, a, b] = await Promise.all([
    loadDia().then((x) => (x ? searchDia(q, x, 5) : [])),
    shardedSearch(articleCatalog, rankArticles, q, limit, initialMatch),
    shardedSearch(bookCatalog, rankBooks, q, limit),
  ]);
  return { dia, articles: a.recs, books: b.recs, incomplete: failures > before };
}

/** Bu sorgunun yerleşik veritabanı sonuçları; henüz inmediyse boş döner ve inince onBuiltinReady çağrılır. */
export function builtinHits(q: string): BuiltinHits {
  const query = q.trim();
  if (query.length < 3) return empty(query);
  if (last.q === query) return last;
  if (pending !== query) {
    pending = query;
    // Yazarken her harfte değil, yazmaya ara verilince aranır (her arama birkaç parça indirir).
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(() => {
      if (pending === query) void searchAll(query).catch(() => undefined);
    }, SEARCH_DELAY);
  }
  return empty(query);
}

const SEARCH_DELAY = 220;
/** shardedSearch'ün indirip sıraladığı aday sayısı (sharded.ts'deki ilk 40). */
const CANDIDATES = 40;
let searchTimer = 0;

/** Kütüphane listesindeki bağlantı aramaları sırayla, en çok ikisi aynı anda yapılır. */
const LOOKUPS_AT_ONCE = 2;
let lookupsRunning = 0;
const lookupQueue: (() => void)[] = [];
function limited<T>(task: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const start = () => {
      lookupsRunning++;
      task().then(resolve, reject).finally(() => {
        lookupsRunning--;
        lookupQueue.shift()?.();
      });
    };
    if (lookupsRunning < LOOKUPS_AT_ONCE) start();
    else lookupQueue.push(start);
  });
}

const linkLookups = new Map<string, Promise<ArticleRec | null>>();

/**
 * Kütüphanedeki bir makalenin yerleşik katalogdaki karşılığı (bağlantılarını getirmek için).
 * Başlığın en ayırt edici sözcükleriyle aranır; aynı kayıt bir oturumda bir kez sorulur.
 */
export function builtinArticleFor(item: Item): Promise<ArticleRec | null> {
  let p = linkLookups.get(item.key);
  if (!p) {
    const words = [...new Set(queryWords(item.fields.title ?? "").filter((w) => w.length >= 4))].sort((a, b) => b.length - a.length).slice(0, 4);
    p = words.length < 2
      ? Promise.resolve(null)
      : limited(() => shardedSearch(articleCatalog, rankArticles, words.join(" "), 40)).then((x) => matchArticle(item, x.recs)).catch(() => null);
    linkLookups.set(item.key, p);
  }
  return p;
}
