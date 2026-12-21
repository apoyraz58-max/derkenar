/**
 * Masaüstü yerleşik kataloglar: DİA maddeleri, Künye makale ve kitap katalogları, Vefeyât.
 *
 * - DİA (dia.json) ve Vefeyât katalogları uygulamayla gelir: çevrimdışı tam çalışır.
 * - Makale (1,2 milyon) ve kitap (217 bin) katalogları parçalıdır (src/core/sharded.ts): yalnız
 *   aranan sözcüklerin dizin parçaları ve gösterilecek kayıtların parçaları okunur. Parçalar önce
 *   yerel klasörde (uygulamayla gelen ya da önbellek) aranır; yoksa ve izin verilmişse eklentinin
 *   yayın adresinden indirilip önbelleğe yazılır. Kataloglar hiçbir zaman bütünüyle belleğe
 *   alınmaz; bellekteki kayıt parçası sayısı sınırlıdır.
 * - Ağdan yalnız katalog parçası istenir (dosya adı sorgu sözcüğünün ilk üç harfidir, eklentideki
 *   gibi); kullanıcı verisi gönderilmez.
 */
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { type ArticleRec, type BookRec, type DiaData, type DiaEntry, articleItem, articleLinks, matchArticle, queryWords, bookItem, diaItem, initialMatch, rankArticles, rankBooks, searchDia } from "../../src/core/builtin.js";
import { ShardedCatalog, shardedSearch } from "../../src/core/sharded.js";
import type { Item } from "../../src/core/zotero.js";
import { Catalog, type Person } from "../../vefeyat/src/core/catalog.js";

export const DEFAULT_REMOTE = "https://apoyraz58-max.github.io/derkenar/data/";

export interface CatalogOptions {
  /** Uygulamayla gelen veri: dia.json, vefeyat/*.csv, isteğe bağlı makale/ ve kitap/. */
  bundledDir: string;
  /** İndirilen parçaların önbelleği. */
  cacheDir: string;
  /** Parçaların indirileceği adres; null: yalnız yerel (çevrimdışı). */
  remote?: string | null;
  fetchFn?: typeof fetch;
  /** Bellekte tutulacak en çok kayıt parçası (katalog başına). */
  maxChunks?: number;
}

export interface CatalogHits {
  q: string;
  dia: { entry: DiaEntry; item: Item }[];
  articles: Item[];
  articleTotal: number;
  books: Item[];
  bookTotal: number;
  /** Ağ kapalıyken ya da parça indirilemediğinde: hangi katalog eksik arandı. */
  offline: string[];
}

export interface VefeyatHit {
  person: Person;
}

/** Katalog yolu güvenli mi: yalnız "makale/t/abc.json" biçimi, klasör dışına çıkmaz. */
const SAFE = /^(makale|kitap)\/(meta\.json|t\/[^/\\]{1,16}\.json|r\/\d{1,7}\.json)$/u;

export class CatalogService {
  private dia: DiaData | null | undefined;
  private vefeyat: Catalog | null = null;
  private readonly articles: ShardedCatalog<ArticleRec>;
  private readonly books: ShardedCatalog<BookRec>;
  private remote: string | null;
  private readonly fetchFn: typeof fetch;
  /** Son aramada ağdan alınamayan parça oldu mu. */
  private missed = new Set<string>();
  downloaded = 0;

  constructor(readonly opts: CatalogOptions) {
    this.remote = opts.remote === undefined ? DEFAULT_REMOTE : opts.remote;
    this.fetchFn = opts.fetchFn ?? fetch;
    const load = <T>(p: string) => this.load<T>(p);
    this.articles = new ShardedCatalog<ArticleRec>("makale", load, opts.maxChunks ?? 64);
    this.books = new ShardedCatalog<BookRec>("kitap", load, opts.maxChunks ?? 64);
  }

  setRemote(on: boolean): void {
    this.remote = on ? (this.opts.remote ?? DEFAULT_REMOTE) : null;
  }

  get online(): boolean {
    return this.remote !== null;
  }

  private async load<T>(p: string): Promise<T> {
    if (!SAFE.test(p)) throw new Error(`geçersiz katalog yolu: ${p}`);
    for (const base of [this.opts.bundledDir, this.opts.cacheDir]) {
      const f = resolve(base, p);
      if (f.startsWith(resolve(base) + sep) && existsSync(f)) return JSON.parse(readFileSync(f, "utf8")) as T;
    }
    if (!this.remote) {
      this.missed.add(p.split("/")[0]!);
      throw new Error("çevrimdışı");
    }
    let r: Response;
    try {
      r = await this.fetchFn(this.remote + p);
    } catch (err) {
      this.missed.add(p.split("/")[0]!);
      throw err;
    }
    if (!r.ok) {
      if (r.status !== 404) this.missed.add(p.split("/")[0]!);
      throw new Error(`${p}: ${r.status}`);
    }
    const text = await r.text();
    const data = JSON.parse(text) as T;
    const f = join(this.opts.cacheDir, p);
    mkdirSync(dirname(f), { recursive: true });
    // Yarım yazılmış dosya önbellekte kalmasın.
    writeFileSync(f + ".tmp", text);
    renameSync(f + ".tmp", f);
    this.downloaded++;
    return data;
  }

  private loadDia(): DiaData | null {
    if (this.dia === undefined) {
      const f = join(this.opts.bundledDir, "dia.json");
      this.dia = existsSync(f) ? (JSON.parse(readFileSync(f, "utf8")) as DiaData) : null;
    }
    return this.dia;
  }

  /** Eski makalede PDF bulma yalnız açık istekle çalışır, kaydı değiştirmez. */
  async articlePdf(item: Item) {
    if (item.itemType !== "journalArticle" || item.deleted) return null;
    const words = [...new Set(queryWords(item.fields.title ?? "").filter((w) => w.length >= 4))]
      .sort((a, b) => b.length - a.length).slice(0, 4);
    if (words.length < 2) return null;
    const { recs } = await shardedSearch(this.articles, rankArticles, words.join(" "), 40);
    const match = matchArticle(item, recs);
    if (!match) return null;
    return articleLinks(match).find((l) => l.pdf) ?? null;
  }

  async search(q: string, limit = 20): Promise<CatalogHits> {
    const query = q.trim();
    this.missed.clear();
    const out: CatalogHits = { q: query, dia: [], articles: [], articleTotal: 0, books: [], bookTotal: 0, offline: [] };
    if (query.length < 3) return out;
    const d = this.loadDia();
    out.dia = d ? searchDia(query, d, Math.min(limit, 10)).map((entry) => ({ entry, item: diaItem(entry) })) : [];
    const [a, b] = await Promise.all([
      shardedSearch(this.articles, rankArticles, query, limit, initialMatch),
      shardedSearch(this.books, rankBooks, query, limit),
    ]);
    out.articles = a.recs.map(articleItem);
    out.articleTotal = a.total;
    out.books = b.recs.map(bookItem);
    out.bookTotal = b.total;
    out.offline = [...this.missed];
    return out;
  }

  /**
   * DİA madde adresinin yerleşik katalogdaki kayıtları ("gazzali#4-tasavvufi-gorusleri" tam
   * eşleşme; yalnız "gazzali" ise o maddenin bütün bölümleri). Ağ gerektirmez.
   */
  diaByWeb(path: string): { entry: DiaEntry; item: Item }[] {
    const d = this.loadDia();
    if (!d) return [];
    const [slug] = path.split("#");
    const exact = path.includes("#") ? d.entries.filter((e) => e.web === path) : [];
    const hits = exact.length ? exact : d.entries.filter((e) => e.web === slug || e.web?.startsWith(`${slug}#`));
    return hits.slice(0, 20).map((entry) => ({ entry, item: diaItem(entry) }));
  }

  /** Bellekte tutulan kayıt parçaları (bellek sınırının denetimi için). */
  held(): { makale: number; kitap: number } {
    return { makale: this.articles.heldChunks, kitap: this.books.heldChunks };
  }

  private loadVefeyat(): Catalog {
    if (!this.vefeyat) {
      const dir = join(this.opts.bundledDir, "vefeyat");
      const parts: Catalog[] = [];
      const main = join(dir, "catalog.csv");
      if (existsSync(main)) parts.push(Catalog.fromCsv(readFileSync(main, "utf8")));
      const idx = join(dir, "index.json");
      if (existsSync(idx)) {
        for (const c of JSON.parse(readFileSync(idx, "utf8")) as { file: string }[]) {
          const f = resolve(dir, c.file.replace(/^catalogs\//, ""));
          if (f.startsWith(resolve(dir) + sep) && existsSync(f)) parts.push(Catalog.fromCsv(readFileSync(f, "utf8")));
        }
      }
      this.vefeyat = Catalog.combine(parts);
    }
    return this.vefeyat;
  }

  vefeyatSearch(q: string, limit = 30): Person[] {
    if (q.trim().length < 2) return [];
    return this.loadVefeyat().find(q).slice(0, limit);
  }

  personBySource(source: string): Person | undefined {
    return this.loadVefeyat().people.find((p) => p.source === source);
  }

  vefeyatSize(): number {
    return this.loadVefeyat().people.length;
  }
}
