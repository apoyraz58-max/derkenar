/**
 * Yerleşik veritabanı (DİA maddeleri, Künye makale kataloğunun kesin kayıtları ve Künye kitap kataloğunun
 * denetlenmiş baskıları): eklentiyle aynı
 * adresten, gerektiği kadar indirilir; kullanıcı hiçbir dosya yüklemez. Atıf sekmesinde aranan sözcüklerle
 * eşleşen maddeler ve makaleler kütüphanede yoksa tek tıkla eklenip atıfa konur.
 */
import {
  type ArticleMeta,
  type ArticleRec,
  type BookRec,
  type DiaData,
  type DiaEntry,
  decodePostings,
  initialMatch,
  matchArticle,
  intersect,
  postingsFor,
  queryWords,
  rankArticles,
  rankBooks,
  searchDia,
  shardOf,
} from "../../core/builtin.js";
import type { Item } from "../../core/zotero.js";
import { DATA_BASE } from "../channel.js";
import { measure } from "../perf.js";

declare const __VERSION__: string;

const url = (p: string) => `${DATA_BASE}data/${p}?v=${encodeURIComponent(typeof __VERSION__ === "string" ? __VERSION__ : "0")}`;

async function json<T>(p: string): Promise<T> {
  const r = await fetch(url(p));
  if (!r.ok) throw new Error(`${p}: ${r.status}`);
  return (await r.json()) as T;
}

let dia: Promise<DiaData | null> | null = null;
const loadDia = () => (dia ??= json<DiaData>("dia.json").catch(() => null));

/** Parçalı katalog (makale/, kitap/): meta, dizin parçaları ve kayıt parçaları gerektikçe iner. */
class Sharded<R> {
  private meta: Promise<ArticleMeta | null> | null = null;
  private terms = new Map<string, Promise<Record<string, string>>>();
  private chunks = new Map<number, Promise<R[]>>();
  constructor(private dir: string) {}
  loadMeta() {
    return (this.meta ??= json<ArticleMeta>(`${this.dir}/meta.json`).catch(() => null));
  }
  term(s: string): Promise<Record<string, string>> {
    let p = this.terms.get(s);
    if (!p) {
      p = json<Record<string, string>>(`${this.dir}/t/${s}.json`).catch(() => ({}));
      this.terms.set(s, p);
    }
    return p;
  }
  chunk(n: number): Promise<R[]> {
    let p = this.chunks.get(n);
    if (!p) {
      p = json<R[]>(`${this.dir}/r/${n}.json`).catch(() => {
        this.chunks.delete(n);
        return [];
      });
      this.chunks.set(n, p);
    }
    return p;
  }
}
const articleCatalog = new Sharded<ArticleRec>("makale");
const bookCatalog = new Sharded<BookRec>("kitap");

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

async function shardedSearch<R>(
  cat: Sharded<R>,
  rank: (q: string, recs: readonly R[]) => R[],
  q: string,
  limit: number,
  /** Az sonuçta: bir sözcük çıkarılarak bulunan kayıtlardan hangisi o sözcükle de tutar (ör. baş harfle yazılmış ad). */
  loose?: (r: R, word: string, rest: string[]) => boolean,
): Promise<{ recs: R[]; total: number }> {
  const words = queryWords(q).filter((w) => w.length >= 3);
  if (!words.length) return { recs: [], total: 0 };
  const m = await cat.loadMeta();
  if (!m) return { recs: [], total: 0 };
  const have = new Set(m.shards);
  if (words.some((w) => !have.has(shardOf(w)))) return { recs: [], total: 0 };
  const shards = await Promise.all(words.map((w) => cat.term(shardOf(w))));
  const inter = (lists: number[][]) => {
    const l = [...lists].sort((a, b) => a.length - b.length);
    return l.slice(1).reduce((acc, x) => intersect(acc, x), l[0] ?? []);
  };
  // Önek eşleşmesi ("poy" -> Poyraz, Poyrazoğlu) ve tam eşleşme ("poyraz"): tam tutanlar önce.
  const ids = inter(words.map((w, i) => postingsFor(w, shards[i]!)));
  const exact = inter(words.map((w, i) => (shards[i]![w] ? decodePostings(shards[i]![w]!) : postingsFor(w, shards[i]!))));
  const ex = new Set(exact);
  const ordered = [...exact, ...ids.filter((id) => !ex.has(id))];
  // Sıralama için ilk 40 aday indirilir (aynı parçadakiler tek istekte), tam tutan yazar/başlık öne alınır.
  const top = ordered.slice(0, 40);
  const get = async (id: number) => (await cat.chunk(Math.floor(id / m.per)))[id % m.per]!;
  const recs = (await Promise.all(top.map(get))).filter(Boolean);
  const ranked = rank(q, recs);
  // Az sonuç: yazar adı kaynakta baş harfle yazılmış olabilir ("sabri erturhan" -> "Erturhan, S.").
  // Bir sözcük çıkarılıp aranır; yalnız o sözcükle de tutan (loose) kayıtlar eklenir.
  let extra = 0;
  if (loose && ordered.length < limit && words.length >= 2) {
    const seen = new Set(ordered);
    for (let i = 0; i < words.length; i++) {
      const rest = words.filter((_, j) => j !== i);
      const cand = inter(words.map((w, j) => (j === i ? null : postingsFor(w, shards[j]!))).filter((x): x is number[] => !!x))
        .filter((id) => !seen.has(id))
        .slice(0, 40);
      cand.forEach((id) => seen.add(id));
      for (const r of (await Promise.all(cand.map(get))).filter(Boolean)) {
        if (loose(r, words[i]!, rest)) {
          ranked.push(r);
          extra++;
        }
      }
    }
  }
  return { recs: ranked.slice(0, limit), total: ordered.length + extra };
}

async function searchAll(q: string): Promise<void> {
  const [d, a, b] = await measure(
    "yerleşik katalog araması",
    () =>
      Promise.all([
        loadDia().then((x) => (x ? searchDia(q, x, 5) : [])),
        shardedSearch(articleCatalog, rankArticles, q, 15, initialMatch),
        shardedSearch(bookCatalog, rankBooks, q, 15),
      ]),
    ([dd, aa, bb]) => ({ dia: dd.length, makale: aa.recs.length, kitap: bb.recs.length }),
  );
  if (pending !== q) return; // kullanıcı bu arada başka bir şey yazdı
  last = { q, dia: d, articles: a.recs, total: a.total, books: b.recs, bookTotal: b.total };
  onReady?.();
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
