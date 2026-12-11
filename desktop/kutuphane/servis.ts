/**
 * Künye Masaüstü kütüphane servisi: veri işçisinde (Electron utilityProcess) çalışır, arayüz
 * yalnız bu sınıfın yöntemlerini IPC üzerinden çağırır. Electron'a bağlı değildir; Node'da
 * doğrudan sınanır (test/masaustu/).
 *
 * - Kayıtlar SQLite'tadır (desktop/veri/sqlite-depo.ts, şema v2): orta bölme listesi JSON
 *   çözülmeden dizinli sorgularla sayfa sayfa gelir; kütüphane hiçbir zaman bütünüyle belleğe
 *   alınmaz. Liste sırası (satır kimlikleri) değişiklik sayacına bağlı olarak önbelleğe alınır.
 * - Kaynak, koleksiyon ve kayıtlı arama eklentinin veri biçimiyle (src/core/zotero.ts,
 *   searchquery.ts) aynıdır; anahtarlar korunur, böylece belgelerdeki `DERKENAR:` atıfları
 *   aynı kayda bağlı kalır.
 * - Ekler (PDF vb.) veri klasöründe `ekler/<ek anahtarı>/` altında tutulur.
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync } from "node:fs";
import { basename, extname, join, resolve, sep } from "node:path";
import { Renderer } from "../../src/core/engine.js";
import { cslMap } from "../../src/core/docstate.js";
import { type BackupExtra, backup, cleanBackupItem, cslJson, formatAs, isBackup, parseBackup } from "../../src/core/exporters.js";
import { mergeReimport, parseFile } from "../../src/core/importers.js";
import { descendants, findDuplicates, mergeItems } from "../../src/core/library.js";
import { type SavedSearch, matches } from "../../src/core/searchquery.js";
import { zoteroCsv, zoteroRdf } from "../../src/core/zoteroexport.js";
import { type Attachment, type Collection, type Item, emptyItem, newKey, now } from "../../src/core/zotero.js";
import { type Envelope, stable } from "../veri/esitleme.js";
import { AuthorityStore } from "../veri/otorite.js";
import { SqliteStore } from "../veri/sqlite-depo.js";
import { DocumentService } from "./belge.js";
import { checkBackup, copyTree, restoreInto } from "./geri-yukle.js";

export type ListView =
  | { kind: "all" }
  | { kind: "unfiled" }
  | { kind: "trash" }
  | { kind: "collection"; key: string; deep?: boolean }
  | { kind: "tag"; tag: string }
  | { kind: "search"; key: string }
  | { kind: "duplicates" }
  | { kind: "keys"; keys: string[] };

export type ListSort = "relevance" | "title" | "creator" | "year" | "added" | "modified";

export interface ListRequest {
  view: ListView;
  query?: string;
  sort?: ListSort;
  desc?: boolean;
  offset?: number;
  limit?: number;
}

/** Orta bölmedeki bir satır: JSON çözülmeden item_meta'dan okunur. */
export interface Row {
  key: string;
  title: string;
  creator: string;
  year: string;
  itemType: string;
  deleted: boolean;
  files: number;
  notes: number;
  added: string;
  modified: string;
}

export interface ListPage {
  total: number;
  offset: number;
  rows: Row[];
  /** Liste sırasının hesaplandığı değişiklik sayacı (arayüz eski sayfaları tanır). */
  seq: number;
}

export interface Overview {
  items: number;
  trash: number;
  unfiled: number;
  collections: (Collection & { count: number })[];
  tags: { tag: string; count: number; automatic: boolean }[];
  searches: SavedSearch[];
  conflicts: number;
  schema: number;
  path: string;
  seq: number;
}

export interface ImportReport {
  format: string;
  added: number;
  updated: number;
  kept: number;
  collections: number;
  searches: number;
  skipped: number;
  settings: string[];
}

export type ExportFormat = "kunye" | "zotero-rdf" | "csl-json" | "ris" | "bibtex" | "biblatex" | "csv";

export interface Preview {
  style: string;
  first: string[];
  subsequent: string[];
  bibliography: string[];
}

export interface ServiceOptions {
  /** Veri klasörü: kunye.sqlite, ekler/, yedekler/. */
  dir: string;
  /** CSL stilleri ve yerel ayar dosyaları (data/styles). */
  stylesDir?: string;
  replicaId?: string;
  /** Otomatik dönen yedek sayısı. */
  keepBackups?: number;
}

/** Bir değişikliği yapılan kayıt: elle düzenleme olarak işaretlenir (eklentideki gibi). */
function touched(it: Item, at = now()): Item {
  return { ...it, dateModified: at, localEdit: at };
}

const SORT_SQL: Record<Exclude<ListSort, "relevance">, string> = {
  title: "m.title_sort {d}, m.rowid",
  creator: "m.creator_sort {d}, m.title_sort, m.rowid",
  year: "m.year_sort {d}, m.title_sort, m.rowid",
  added: "m.added {d}, m.rowid",
  modified: "m.modified {d}, m.rowid",
};

export class LibraryService {
  readonly authority: AuthorityStore;
  readonly store: SqliteStore;
  readonly dir: string;
  readonly fileDir: string;
  readonly backupDir: string;
  private readonly stylesDir: string | undefined;
  private orderCache = new Map<string, { seq: number; ids: number[] }>();
  private setCache = new Map<string, { seq: number; set: Set<number> }>();
  private renderers = new Map<string, Renderer>();
  /** PDF belgeleri, işaretler, fişler ve eserler (belge.ts). */
  readonly docs: DocumentService;

  constructor(readonly opts: ServiceOptions) {
    this.dir = opts.dir;
    this.fileDir = join(opts.dir, "ekler");
    this.backupDir = join(opts.dir, "yedekler");
    for (const d of [this.dir, this.fileDir, this.backupDir]) mkdirSync(d, { recursive: true });
    this.stylesDir = opts.stylesDir;
    this.store = new SqliteStore({ path: join(opts.dir, "kunye.sqlite"), backupDir: this.backupDir, ...(opts.replicaId ? { replicaId: opts.replicaId } : {}) });
    this.docs = new DocumentService(this);
    this.authority = new AuthorityStore(this.store);
  }

  close(): void {
    this.store.close();
  }

  private all<T>(sql: string, ...args: (string | number)[]): T[] {
    return this.store.db.prepare(sql).all(...args) as unknown as T[];
  }
  private one<T>(sql: string, ...args: (string | number)[]): T | undefined {
    return this.store.db.prepare(sql).get(...args) as unknown as T | undefined;
  }

  // ------------------------------------------------------------ okuma

  collections(): Collection[] {
    return this.all<{ data: string }>("SELECT data FROM records WHERE kind='collection' AND data IS NOT NULL").map((r) => JSON.parse(r.data) as Collection);
  }

  searches(): SavedSearch[] {
    return this.all<{ data: string }>("SELECT data FROM records WHERE kind='search' AND data IS NOT NULL").map((r) => JSON.parse(r.data) as SavedSearch);
  }

  overview(): Overview {
    const n = (sql: string) => this.one<{ n: number }>(sql)!.n;
    const counts = new Map(this.all<{ coll: string; n: number }>("SELECT c.coll, count(*) n FROM item_coll c JOIN item_meta m ON m.rowid=c.rowid WHERE m.deleted=0 GROUP BY c.coll").map((r) => [r.coll, r.n]));
    const collections = this.collections()
      .map((c) => ({ ...c, count: counts.get(c.key) ?? 0 }))
      .sort((a, b) => a.name.localeCompare(b.name, "tr"));
    const tags = this.all<{ tag: string; n: number; a: number }>("SELECT t.tag, count(*) n, min(t.automatic) a FROM item_tag t JOIN item_meta m ON m.rowid=t.rowid WHERE m.deleted=0 GROUP BY t.tag")
      .map((r) => ({ tag: r.tag, count: r.n, automatic: r.a === 1 }))
      .sort((a, b) => a.tag.localeCompare(b.tag, "tr"));
    return {
      items: n("SELECT count(*) n FROM item_meta WHERE deleted=0"),
      trash: n("SELECT count(*) n FROM item_meta WHERE deleted=1"),
      unfiled: n("SELECT count(*) n FROM item_meta m WHERE deleted=0 AND NOT EXISTS (SELECT 1 FROM item_coll c WHERE c.rowid=m.rowid)"),
      collections,
      tags,
      searches: this.searches().sort((a, b) => a.name.localeCompare(b.name, "tr")),
      conflicts: this.store.openConflicts().length,
      schema: this.store.schemaVersion,
      path: this.store.opts.path,
      seq: this.store.seq(),
    };
  }

  get(key: string): Item | null {
    const e = this.store.byKey("item", key);
    return e?.data ? (e.data as unknown as Item) : null;
  }

  private getMany(keys: readonly string[]): Item[] {
    return keys.map((k) => this.get(k)).filter((x): x is Item => x !== null);
  }

  /** Bütün kayıtlar akış olarak (kayıtlı arama, mükerrer, dışa aktarma): bellekte tek tek çözülür. */
  *iterateItems(includeDeleted = false): Generator<{ rowid: number; item: Item }> {
    const st = this.store.db.prepare("SELECT rowid, data FROM records WHERE kind='item' AND data IS NOT NULL");
    // node:sqlite iterate (Node 22.13+; @types/node 22.10 henüz tanımıyor).
    for (const r of (st as unknown as { iterate(): Iterable<{ rowid: number; data: string }> }).iterate()) {
      const item = JSON.parse(r.data) as Item;
      if (!includeDeleted && item.deleted) continue;
      yield { rowid: r.rowid, item };
    }
  }

  /** Görünüm, arama ve sıralamaya göre bir sayfa satır. */
  list(req: ListRequest): ListPage {
    const ids = this.order(req);
    const offset = Math.max(0, Math.min(req.offset ?? 0, ids.length));
    const slice = ids.slice(offset, offset + Math.max(1, Math.min(req.limit ?? 100, 1000)));
    return { total: ids.length, offset, rows: this.rows(slice), seq: this.store.seq() };
  }

  private rows(rowids: readonly number[]): Row[] {
    if (!rowids.length) return [];
    type R = { rowid: number; key: string; title: string; creator: string; year: string; item_type: string; deleted: number; files: number; notes: number; added: string; modified: string };
    const got = new Map(
      this.all<R>(`SELECT m.*, r.key FROM item_meta m JOIN records r ON r.rowid=m.rowid WHERE m.rowid IN (${rowids.map(() => "?").join(",")})`, ...rowids).map((r) => [r.rowid, r]),
    );
    return rowids
      .map((id) => got.get(id))
      .filter((r): r is R => !!r)
      .map((r) => ({ key: r.key, title: r.title, creator: r.creator, year: r.year, itemType: r.item_type, deleted: r.deleted === 1, files: r.files, notes: r.notes, added: r.added, modified: r.modified }));
  }

  /** Sıralı satır kimlikleri: yalnız tamsayılar önbellekte tutulur. */
  private order(req: ListRequest): number[] {
    const seq = this.store.seq();
    const query = (req.query ?? "").trim();
    const sort: ListSort = req.sort ?? (query ? "relevance" : "title");
    const cacheKey = stable({ v: req.view, q: query, s: sort, d: !!req.desc });
    const hit = this.orderCache.get(cacheKey);
    if (hit && hit.seq === seq) return hit.ids;

    const where: string[] = [req.view.kind === "trash" ? "m.deleted=1" : "m.deleted=0"];
    const args: (string | number)[] = [];
    let only: Set<number> | null = null;
    const v = req.view;
    switch (v.kind) {
      case "unfiled":
        where.push("NOT EXISTS (SELECT 1 FROM item_coll c WHERE c.rowid=m.rowid)");
        break;
      case "collection": {
        const keys = v.deep ? [v.key, ...descendants(v.key, this.collections())] : [v.key];
        where.push(`m.rowid IN (SELECT rowid FROM item_coll WHERE coll IN (${keys.map(() => "?").join(",")}))`);
        args.push(...keys);
        break;
      }
      case "tag":
        where.push("m.rowid IN (SELECT rowid FROM item_tag WHERE tag=?)");
        args.push(v.tag);
        break;
      case "keys":
        where.push(`m.rowid IN (SELECT rowid FROM records WHERE kind='item' AND key IN (${v.keys.map(() => "?").join(",") || "''"}))`);
        args.push(...v.keys);
        break;
      case "search":
        only = this.savedSearchSet(v.key);
        break;
      case "duplicates":
        only = new Set(this.duplicateGroups().flat());
        break;
    }
    let ids: number[];
    if (query) {
      const ranked = this.store.searchRowids(query, 1_000_000);
      const allowed = new Set(this.all<{ rowid: number }>(`SELECT m.rowid FROM item_meta m WHERE ${where.join(" AND ")}`, ...args).map((r) => r.rowid));
      const hits = ranked.filter((id) => allowed.has(id) && (!only || only.has(id)));
      if (sort === "relevance") ids = req.desc ? hits.reverse() : hits;
      else {
        const pos = new Set(hits);
        ids = this.sorted(where, args, sort, !!req.desc).filter((id) => pos.has(id));
      }
    } else {
      ids = this.sorted(where, args, sort === "relevance" ? "title" : sort, !!req.desc);
      if (only) ids = ids.filter((id) => only.has(id));
    }
    if (v.kind === "duplicates" && !query) {
      // Mükerrerler yan yana: grup sırası korunur.
      const pos = new Map<number, number>();
      this.duplicateGroups().forEach((g, gi) => g.forEach((id) => pos.set(id, gi)));
      ids = [...ids].sort((a, b) => pos.get(a)! - pos.get(b)!);
    }
    this.orderCache.set(cacheKey, { seq, ids });
    if (this.orderCache.size > 50) this.orderCache.delete(this.orderCache.keys().next().value!);
    return ids;
  }

  private sorted(where: string[], args: (string | number)[], sort: Exclude<ListSort, "relevance">, desc: boolean): number[] {
    const order = SORT_SQL[sort].replace("{d}", desc ? "DESC" : "ASC");
    return this.all<{ rowid: number }>(`SELECT m.rowid FROM item_meta m WHERE ${where.join(" AND ")} ORDER BY ${order}`, ...args).map((r) => r.rowid);
  }

  private savedSearchSet(key: string): Set<number> {
    const seq = this.store.seq();
    const c = this.setCache.get(`s:${key}`);
    if (c && c.seq === seq) return c.set;
    const s = this.searches().find((x) => x.key === key);
    const set = new Set<number>();
    if (s) {
      const colls = this.collections();
      for (const { rowid, item } of this.iterateItems()) if (matches(item, s, colls)) set.add(rowid);
    }
    this.setCache.set(`s:${key}`, { seq, set });
    return set;
  }

  /** Mükerrer grupları (satır kimlikleri). Bütün kayıtlar gerekir: yalnız istenince, işçide hesaplanır. */
  duplicateGroups(): number[][] {
    const seq = this.store.seq();
    const c = this.setCache.get("dup");
    if (c && c.seq === seq) return (c as unknown as { groups: number[][] }).groups;
    const rowOf = new Map<string, number>();
    const items: Item[] = [];
    for (const { rowid, item } of this.iterateItems()) {
      rowOf.set(item.key, rowid);
      items.push(item);
    }
    const groups = findDuplicates(items).map((g) => g.map((it) => rowOf.get(it.key)!));
    this.setCache.set("dup", { seq, set: new Set(groups.flat()), groups } as unknown as { seq: number; set: Set<number> });
    return groups;
  }

  /** Mükerrer grupları anahtarlarıyla. */
  duplicates(): string[][] {
    const keyOf = new Map(this.all<{ rowid: number; key: string }>("SELECT rowid, key FROM records WHERE kind='item' AND data IS NOT NULL").map((r) => [r.rowid, r.key]));
    return this.duplicateGroups().map((g) => g.map((id) => keyOf.get(id)!));
  }

  // ------------------------------------------------------------ yazma

  create(itemType = "book", collection?: string): Item {
    const it = emptyItem(itemType, "manual");
    if (collection) it.collections = [collection];
    return this.save(it);
  }

  /** Kaydı oluşturur ya da günceller. Gelen veri yedek kaydı gibi temizlenir (bozuk alan yazılmaz). */
  save(raw: Item): Item {
    const clean = cleanBackupItem(raw);
    if (!clean) throw new Error("Kayıt geçersiz: anahtar ya da tür yok.");
    const old = this.get(clean.key);
    const it = touched({ ...clean, dateAdded: old?.dateAdded ?? (clean.dateAdded || now()) });
    this.store.put("item", it.key, it as unknown as Record<string, unknown>);
    return it;
  }

  private putItems(items: readonly Item[]): void {
    if (!items.length) return;
    this.store.putMany(items.map((it) => ({ kind: "item" as const, key: it.key, data: it as unknown as Record<string, unknown>, ...(this.store.byKey("item", it.key) ? { uid: this.store.byKey("item", it.key)!.uid } : {}) })));
  }

  /** Çöpe taşır (ya da çöpten geri alır). */
  trash(keys: readonly string[], deleted = true): number {
    const at = now();
    const changed = this.getMany(keys).filter((it) => !!it.deleted !== deleted).map((it) => {
      const out = touched(it, at);
      if (deleted) out.deleted = true;
      else delete out.deleted;
      return out;
    });
    this.putItems(changed);
    return changed.length;
  }

  /** Kalıcı silme: yalnız çöpteki kayıtlar; ekleri de silinir. */
  purge(keys: readonly string[]): number {
    let n = 0;
    for (const it of this.getMany(keys)) {
      if (!it.deleted) continue;
      for (const a of it.attachments ?? []) {
        this.removeFile(a);
        this.docs.forgetAttachment(a.key);
      }
      this.store.purge(this.store.byKey("item", it.key)!.uid);
      n++;
    }
    return n;
  }

  emptyTrash(): number {
    return this.purge(this.all<{ key: string }>("SELECT r.key FROM item_meta m JOIN records r ON r.rowid=m.rowid WHERE m.deleted=1").map((r) => r.key));
  }

  setCollection(keys: readonly string[], coll: string, add: boolean): number {
    const at = now();
    const changed = this.getMany(keys)
      .filter((it) => it.collections.includes(coll) !== add)
      .map((it) => touched({ ...it, collections: add ? [...it.collections, coll] : it.collections.filter((c) => c !== coll) }, at));
    this.putItems(changed);
    return changed.length;
  }

  setTag(keys: readonly string[], tag: string, add: boolean): number {
    const t = tag.trim();
    if (!t) return 0;
    const at = now();
    const changed = this.getMany(keys)
      .filter((it) => it.tags.some((x) => x.tag === t) !== add)
      .map((it) => touched({ ...it, tags: add ? [...it.tags, { tag: t }] : it.tags.filter((x) => x.tag !== t) }, at));
    this.putItems(changed);
    return changed.length;
  }

  /** Etiketi bütün kayıtlarda yeniden adlandırır (ya da `to` boşsa kaldırır). */
  renameTag(from: string, to: string): number {
    const target = to.trim();
    const rows = this.all<{ rowid: number }>("SELECT rowid FROM item_tag WHERE tag=?", from).map((r) => r.rowid);
    const keys = rows.length ? this.all<{ key: string }>(`SELECT key FROM records WHERE rowid IN (${rows.map(() => "?").join(",")})`, ...rows).map((r) => r.key) : [];
    const at = now();
    const changed = this.getMany(keys).map((it) => {
      const tags = it.tags.filter((x) => x.tag !== from);
      if (target && !tags.some((x) => x.tag === target)) tags.push({ tag: target });
      return touched({ ...it, tags }, at);
    });
    this.putItems(changed);
    return changed.length;
  }

  saveCollection(c: { key?: string; name: string; parentKey?: string }): Collection {
    const name = c.name.trim();
    if (!name) throw new Error("Koleksiyon adı boş olamaz.");
    const colls = this.collections();
    const key = c.key || newKey();
    if (c.parentKey) {
      if (c.parentKey === key || descendants(key, colls).has(c.parentKey)) throw new Error("Koleksiyon kendi alt koleksiyonuna taşınamaz.");
      if (!colls.some((x) => x.key === c.parentKey)) throw new Error("Üst koleksiyon bulunamadı.");
    }
    const out: Collection = { key, name, ...(c.parentKey ? { parentKey: c.parentKey } : {}) };
    this.store.put("collection", key, out as unknown as Record<string, unknown>);
    return out;
  }

  /** Koleksiyonu ve alt koleksiyonlarını siler; kaynaklar silinmez, yalnız üyelikleri kalkar. */
  deleteCollection(key: string): number {
    const colls = this.collections();
    const gone = new Set([key, ...descendants(key, colls)]);
    let n = 0;
    for (const k of gone) {
      const items = this.all<{ key: string }>("SELECT r.key FROM item_coll c JOIN records r ON r.rowid=c.rowid WHERE c.coll=?", k).map((r) => r.key);
      n += this.setCollection(items, k, false);
      const e = this.store.byKey("collection", k);
      if (e) this.store.purge(e.uid);
    }
    return n;
  }

  saveSearch(s: SavedSearch): SavedSearch {
    if (!s.name?.trim()) throw new Error("Kayıtlı aramanın adı boş olamaz.");
    if (!Array.isArray(s.conditions)) throw new Error("Kayıtlı aramanın koşulları yok.");
    const out: SavedSearch = { ...s, key: s.key || newKey(), name: s.name.trim() };
    this.store.put("search", out.key, out as unknown as Record<string, unknown>);
    return out;
  }

  deleteSearch(key: string): void {
    const e = this.store.byKey("search", key);
    if (e) this.store.purge(e.uid);
  }

  /** Mükerrerleri birleştirir: ana kayıt kalır (bütün bilgi eklenir), ötekiler çöpe gider. */
  merge(masterKey: string, otherKeys: readonly string[]): Item {
    const master = this.get(masterKey);
    if (!master) throw new Error("Ana kayıt bulunamadı.");
    const others = this.getMany(otherKeys.filter((k) => k !== masterKey));
    const merged = touched(mergeItems(master, others));
    this.putItems([merged]);
    this.trash(others.map((o) => o.key));
    return merged;
  }

  // ------------------------------------------------------------ içe / dışa aktarma

  /**
   * Dosya içe aktarma: Künye yedeği (eklentiden taşıma), dış kütüphane RDF'i, CSL JSON, BibTeX,
   * RIS. Eklentideki kurallarla aynı: anahtarı olan kayıt güncellenir, ama burada daha yeni bir
   * elle düzenleme varsa o korunur; koleksiyon üyelikleri birleştirilir; hiçbir kayıt silinmez.
   */
  async importText(text: string, fileName: string): Promise<ImportReport> {
    const report: ImportReport = { format: "", added: 0, updated: 0, kept: 0, collections: 0, searches: 0, skipped: 0, settings: [] };
    let items: Item[];
    let collections: Collection[];
    let lossy = false;
    let extra: BackupExtra | undefined;
    if (isBackup(text)) {
      const b = parseBackup(text);
      report.format = "kunye";
      items = b.items;
      collections = b.collections;
      report.skipped = b.skipped;
      extra = b.extra;
    } else {
      const r = await parseFile(text, fileName).catch(() => ({ format: "unknown" as const, items: [], collections: [] }));
      if (r.format === "unknown") throw new Error("Dosya biçimi tanınmadı (Künye yedeği, RDF, CSL JSON, BibTeX ya da RIS bekleniyor).");
      report.format = r.format;
      items = r.items;
      collections = r.collections;
      lossy = r.format !== "zotero-rdf";
    }
    const t = now();
    const out: Item[] = [];
    for (const i of items) {
      const old = this.get(i.key);
      if (!old) {
        report.added++;
        out.push(i);
        continue;
      }
      if (old.localEdit && (!i.dateModified || old.localEdit > i.dateModified)) {
        report.kept++;
        continue;
      }
      report.updated++;
      out.push({ ...mergeReimport(i, old, lossy), dateAdded: old.dateAdded, dateModified: t, collections: [...new Set([...old.collections, ...i.collections])] });
    }
    const have = new Set(this.collections().map((c) => c.key));
    const newColls = collections.filter((c) => c && typeof c.key === "string" && typeof c.name === "string");
    report.collections = newColls.filter((c) => !have.has(c.key)).length;
    this.store.putMany([
      ...newColls.map((c) => ({ kind: "collection" as const, key: c.key, data: c as unknown as Record<string, unknown>, ...this.uidOf("collection", c.key) })),
      ...out.map((it) => ({ kind: "item" as const, key: it.key, data: it as unknown as Record<string, unknown>, ...this.uidOf("item", it.key) })),
    ]);
    if (extra) this.restoreExtra(extra, report);
    return report;
  }

  private uidOf(kind: "item" | "collection" | "search" | "setting", key: string): { uid?: string } {
    const e = this.store.byKey(kind, key);
    return e ? { uid: e.uid } : {};
  }

  /** Yedeğin kayıt dışı içeriği: yalnız burada olmayan alınır (eklentideki gibi). */
  private restoreExtra(extra: BackupExtra, report: ImportReport): void {
    if (Array.isArray(extra.searches)) {
      const have = new Set(this.searches().map((s) => s.key));
      const add = (extra.searches as SavedSearch[]).filter((s) => s && typeof s.key === "string" && typeof s.name === "string" && Array.isArray(s.conditions) && !have.has(s.key));
      for (const s of add) this.store.put("search", s.key, s as unknown as Record<string, unknown>);
      report.searches = add.length;
    }
    // Şahıslar tablosu, etiket renkleri, atıf şablonları, yüklenen stiller: yerel ayar kaydı.
    for (const [key, label] of [["tagColors", "etiket renkleri"], ["persons", "Şahıslar tablosu"], ["citeTemplates", "atıf şablonları"], ["customStyles", "yüklenen stiller"]] as const) {
      const v = extra[key];
      if (v === undefined || v === null || (Array.isArray(v) && !v.length)) continue;
      if (this.store.byKey("setting", key)) continue;
      this.store.put("setting", key, { value: v as unknown });
      report.settings.push(label);
    }
  }

  setting<T>(key: string): T | undefined {
    const e = this.store.byKey("setting", key);
    return e?.data ? ((e.data as { value: T }).value) : undefined;
  }

  /**
   * Taşıma doğrulaması: yedekteki her kaynak burada aynı anahtarla ve aynı bibliyografik
   * içerikle (alanlar, yazarlar, etiketler, notlar, koleksiyonlar, ekler) var mı.
   */
  verifyBackup(text: string): { total: number; same: number; missing: string[]; different: string[] } {
    const b = parseBackup(text);
    const sig = (it: Item) => stable({ t: it.itemType, f: it.fields, c: it.creators, g: [...it.tags].map((x) => x.tag).sort(), n: it.notes.map((x) => x.note), k: [...it.collections].sort(), r: [...it.relations].sort(), a: (it.attachments ?? []).map((x) => x.key).sort(), d: !!it.deleted });
    const missing: string[] = [];
    const different: string[] = [];
    let same = 0;
    for (const it of b.items) {
      const here = this.get(it.key);
      if (!here) missing.push(it.key);
      else if (sig(here) !== sig(it)) different.push(it.key);
      else same++;
    }
    return { total: b.items.length, same, missing, different };
  }

  /** Seçili kayıtlar (ya da `keys` boşsa çöp dışındaki bütün kütüphane) istenen biçimde. */
  async exportAs(format: ExportFormat, keys?: readonly string[]): Promise<string> {
    const items = keys?.length ? this.getMany(keys) : [...this.iterateItems()].map((x) => x.item);
    const colls = this.collections();
    switch (format) {
      case "kunye": {
        const extra: BackupExtra = { searches: this.searches() };
        for (const k of ["tagColors", "persons", "citeTemplates", "customStyles"] as const) {
          const v = this.setting<unknown>(k);
          if (v !== undefined) (extra as Record<string, unknown>)[k] = v;
        }
        return backup(keys?.length ? items : [...this.iterateItems(true)].map((x) => x.item), colls, extra);
      }
      case "zotero-rdf":
        return zoteroRdf(items, colls);
      case "csl-json":
        return cslJson(items);
      case "csv":
        return zoteroCsv(items);
      case "ris":
      case "bibtex":
      case "biblatex":
        return formatAs(items, format);
    }
  }

  // ------------------------------------------------------------ yedek / geri yükleme

  /** Dönen otomatik yedek (yalnız veri tabanı). */
  autoBackup(keep = this.opts.keepBackups ?? 10): string {
    return this.store.rotateBackup(this.backupDir, keep);
  }

  backups(): { file: string; size: number; at: string }[] {
    return readdirSync(this.backupDir)
      .filter((f) => /\.sqlite$/.test(f))
      .map((f) => ({ file: join(this.backupDir, f), size: statSync(join(this.backupDir, f)).size, at: statSync(join(this.backupDir, f)).mtime.toISOString() }))
      .sort((a, b) => b.at.localeCompare(a.at));
  }

  /** Tam yedek klasörü: veri tabanı + ekler. Kullanıcının seçtiği yere yazılır. */
  fullBackup(target: string): string {
    const dir = join(target, `kunye-tam-yedek-${new Date().toISOString().replace(/[:.]/g, "-")}`);
    mkdirSync(dir, { recursive: true });
    this.store.backup(join(dir, "kunye.sqlite"));
    copyTree(this.fileDir, join(dir, "ekler"));
    return dir;
  }

  /** Bkz. geri-yukle.ts (ana süreç kütüphane servisini yüklemeden kullanır). */
  static checkBackup = checkBackup;
  static restoreInto = restoreInto;

  // ------------------------------------------------------------ ekler

  /** Dosya eki: kaynak dosya veri klasörüne kopyalanır (asıl dosyaya dokunulmaz). */
  addFile(itemKey: string, sourcePath: string, title?: string): Attachment {
    const it = this.get(itemKey);
    if (!it) throw new Error("Kayıt bulunamadı.");
    const st = statSync(sourcePath);
    if (!st.isFile()) throw new Error("Seçilen yol bir dosya değil.");
    const key = newKey();
    const fileName = basename(sourcePath).replace(/[\\/:*?"<>|]/g, "_") || "ek";
    mkdirSync(join(this.fileDir, key), { recursive: true });
    copyFileSync(sourcePath, join(this.fileDir, key, fileName));
    const ext = extname(fileName).toLowerCase();
    const a: Attachment = { key, kind: "file", title: title || fileName, fileName, contentType: CONTENT_TYPES[ext] ?? "application/octet-stream", size: st.size, dateAdded: now() };
    this.putItems([touched({ ...it, attachments: [...(it.attachments ?? []), a] })]);
    return a;
  }

  addLink(itemKey: string, url: string, title?: string): Attachment {
    const it = this.get(itemKey);
    if (!it) throw new Error("Kayıt bulunamadı.");
    if (!/^https?:\/\//i.test(url)) throw new Error("Bağlantı http:// ya da https:// ile başlamalı.");
    const a: Attachment = { key: newKey(), kind: "link", title: title || url, url, dateAdded: now() };
    this.putItems([touched({ ...it, attachments: [...(it.attachments ?? []), a] })]);
    return a;
  }

  removeAttachment(itemKey: string, attKey: string): void {
    const it = this.get(itemKey);
    const a = it?.attachments?.find((x) => x.key === attKey);
    if (!it || !a) return;
    this.removeFile(a);
    this.docs.forgetAttachment(a.key);
    this.putItems([touched({ ...it, attachments: (it.attachments ?? []).filter((x) => x.key !== attKey) })]);
  }

  private removeFile(a: Attachment) {
    if (a.kind !== "file" || !/^[A-Za-z0-9_-]+$/.test(a.key)) return;
    const d = join(this.fileDir, a.key);
    if (existsSync(d)) rmSync(d, { recursive: true, force: true });
  }

  /** Ekin diskteki yolu; yalnız ekler klasörünün içinde kalan yollar döner. */
  attachmentPath(itemKey: string, attKey: string): string | null {
    const a = this.get(itemKey)?.attachments?.find((x) => x.key === attKey);
    if (!a || a.kind !== "file" || !a.fileName) return null;
    const p = resolve(this.fileDir, a.key, a.fileName);
    if (!p.startsWith(resolve(this.fileDir) + sep) || !existsSync(p)) return null;
    return p;
  }

  // ------------------------------------------------------------ atıf önizlemesi

  private renderer(style: string, locale: string): Renderer {
    const id = `${style}|${locale}`;
    let r = this.renderers.get(id);
    if (!r) {
      if (!this.stylesDir) throw new Error("Stil klasörü yok.");
      if (!/^[a-z0-9-]+$/.test(style)) throw new Error("Geçersiz stil.");
      const read = (f: string) => {
        const p = join(this.stylesDir!, f);
        return existsSync(p) ? readFileText(p) : undefined;
      };
      const xml = read(`${style}.csl`);
      if (!xml) throw new Error(`Stil bulunamadı: ${style}`);
      r = new Renderer(xml, (l) => read(`locales-${l}.xml`), locale);
      this.renderers.set(id, r);
    }
    return r;
  }

  /** İlk atıf, sonraki atıf ve kaynakça girdisi (belge değiştirilmez). */
  preview(keys: readonly string[], style = "isnad-dipnotlu", locale = "tr-TR"): Preview {
    const items = this.getMany(keys);
    const map = Object.fromEntries(items.map((it) => [it.key, it]));
    const r = this.renderer(style, locale);
    r.setItems(cslMap(map, new Set(), r.meta.isnad, r.language));
    const cites = items.flatMap((it, i) => [
      { id: `ilk-${i}`, items: [{ id: it.key }], noteIndex: 2 * i + 1 },
      { id: `sonraki-${i}`, items: [{ id: it.key }], noteIndex: 2 * i + 2 },
    ]);
    const out = r.renderCitations(cites, [], true);
    const bib = r.bibliography();
    return {
      style: r.meta.title,
      first: items.map((_, i) => out.get(`ilk-${i}`) ?? ""),
      subsequent: items.map((_, i) => out.get(`sonraki-${i}`) ?? ""),
      bibliography: bib ? bib.entries.filter((e) => !e.heading).map((e) => e.html) : [],
    };
  }

  /** Kısa özetler (tam metin sonuçlarında başlık göstermek için): JSON çözülmeden. */
  summaries(keys: readonly string[]): Record<string, { title: string; creator: string; year: string }> {
    const out: Record<string, { title: string; creator: string; year: string }> = {};
    const st = this.store.db.prepare("SELECT m.title, m.creator, m.year FROM records r JOIN item_meta m ON m.rowid=r.rowid WHERE r.kind='item' AND r.key=? AND r.data IS NOT NULL");
    for (const k of keys.slice(0, 1000)) {
      const r = st.get(k) as { title: string; creator: string; year: string } | undefined;
      if (r) out[k] = r;
    }
    return out;
  }

  /** Bütün PDF ekleri (tam metin dizinine almak için); çöptekiler hariç. */
  pdfAttachments(): { itemKey: string; attachmentKey: string }[] {
    const out: { itemKey: string; attachmentKey: string }[] = [];
    const rows = this.all<{ data: string }>("SELECT r.data FROM item_meta m JOIN records r ON r.rowid=m.rowid WHERE m.deleted=0 AND m.files>0");
    for (const r of rows) {
      const it = JSON.parse(r.data) as Item;
      for (const a of it.attachments ?? []) if (a.kind === "file" && /\.pdf$/i.test(a.fileName ?? "")) out.push({ itemKey: it.key, attachmentKey: a.key });
    }
    return out;
  }

  /** Tek atıf (konumla): fiş ve PDF'den atıf önizlemesi için; belgeye yazılmaz. */
  cite(itemKey: string, ref: { locator?: string; volume?: string; label?: string } = {}, style = "isnad-dipnotlu", locale = "tr-TR"): string {
    const it = this.get(itemKey);
    if (!it) throw new Error("Kayıt bulunamadı.");
    const r = this.renderer(style, locale);
    r.setItems(cslMap({ [it.key]: it }, new Set(), r.meta.isnad, r.language));
    return r.preview([{ id: it.key, ...ref }]);
  }

  /** Eşitleme için tek kayıt zarfı. */
  envelope(key: string): Envelope | undefined {
    return this.store.byKey("item", key);
  }
}

const readFileText = (p: string) => readFileSync(p, "utf8");

const CONTENT_TYPES: Record<string, string> = {
  ".pdf": "application/pdf",
  ".epub": "application/epub+zip",
  ".djvu": "image/vnd.djvu",
  ".txt": "text/plain",
  ".html": "text/html",
  ".htm": "text/html",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};
