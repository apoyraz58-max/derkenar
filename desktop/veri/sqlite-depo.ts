/**
 * Masaüstü yerel veri tabanı (PROTOTİP, ADR-0003): SQLite + FTS5.
 *
 * - Kayıtlar `esitleme.ts` zarfıyla tutulur (uid, kind, key, schema, JSON veri, mezar taşı).
 * - Arama dizini FTS5'tir; metin çekirdeğin `fold` işleviyle normalleştirilir, böylece Türkçe
 *   İ/ı ve Arapça işaretler eklentideki aramayla aynı davranır. FTS5 aday bulur, sıralamayı
 *   çekirdeğin `SearchIndex` puanlaması yapar (iki platformda aynı sonuç sırası).
 * - Şema geçişleri tek işlemde çalışır; öncesinde `VACUUM INTO` ile tam kopya alınır ve geçiş
 *   başarısız olursa veri tabanı dokunulmamış kalır. Geri dönüş: kopyadan geri yükleme.
 *
 * Burada `node:sqlite` kullanılır (Electron ana süreci ve Node). Tauri'de aynı şema Rust
 * tarafında (rusqlite) ya da eklentiyle (tauri-plugin-sql) uygulanır; bkz. ADR-0002.
 */
import { checkAuthority } from "./otorite.js";
import { createRequire } from "node:module";
import { copyFileSync, existsSync, readdirSync, rmSync, statSync } from "node:fs";
import { join } from "node:path";
import type { DatabaseSync as DB } from "node:sqlite";
import { type SearchEntry, type SortKey, compareSortKeys, fold, scoreWords, searchEntry, sortKey } from "../../src/core/search.js";
import { type Item, creatorLine, titleOf, yearOf } from "../../src/core/zotero.js";
import { type Conflict, type Envelope, type Kind, type SyncStore, SCHEMA, newUid, shared, isUid } from "./esitleme.js";

const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as typeof import("node:sqlite");

export type Tokenizer = "unicode61" | "trigram";

export interface Migration {
  to: number;
  name: string;
  up(db: DB): void;
}

/** Fiziksel şema geçişleri. Yalnız ileri yönlüdür; geri dönüş geçiş öncesi kopyadan yapılır. */
export const MIGRATIONS = (tokenizer: Tokenizer): Migration[] => [
  {
    to: 1,
    name: "ilk şema",
    up(db) {
      db.exec(`
        CREATE TABLE records(
          uid TEXT PRIMARY KEY NOT NULL,
          kind TEXT NOT NULL,
          key TEXT NOT NULL,
          schema INTEGER NOT NULL,
          data TEXT,                 -- JSON; NULL: mezar taşı
          changed_at TEXT NOT NULL,
          changed_by TEXT NOT NULL,
          seq INTEGER NOT NULL
        );
        CREATE UNIQUE INDEX records_key ON records(kind, key) WHERE data IS NOT NULL;
        CREATE INDEX records_seq ON records(seq);
        CREATE TABLE bases(peer TEXT NOT NULL, uid TEXT NOT NULL, env TEXT NOT NULL, PRIMARY KEY(peer, uid)) WITHOUT ROWID;
        CREATE TABLE cursors(peer TEXT PRIMARY KEY NOT NULL, sent INTEGER NOT NULL, received INTEGER NOT NULL);
        CREATE TABLE conflicts(id INTEGER PRIMARY KEY, uid TEXT NOT NULL, kind TEXT NOT NULL, path TEXT NOT NULL,
          local TEXT, remote TEXT, chosen TEXT, at TEXT NOT NULL, resolved INTEGER NOT NULL DEFAULT 0);
        CREATE TABLE key_aliases(kind TEXT NOT NULL, old_key TEXT NOT NULL, uid TEXT NOT NULL, PRIMARY KEY(kind, old_key)) WITHOUT ROWID;
        CREATE TABLE files(key TEXT PRIMARY KEY NOT NULL, content_type TEXT, bytes BLOB NOT NULL);
        -- Çekirdeğin puanlaması için normalleştirilmiş metin (JSON çözmeden sıralama).
        CREATE TABLE search_meta(rowid INTEGER PRIMARY KEY, family TEXT, title TEXT, rest TEXT, year TEXT, hijri TEXT, line TEXT, year_sort TEXT);
        CREATE VIRTUAL TABLE search USING fts5(family, title, rest, content='', contentless_delete=1,
          tokenize='${tokenizer === "trigram" ? "trigram" : "unicode61 remove_diacritics 2"}');
      `);
    },
  },
  {
    to: 2,
    name: "kütüphane dizinleri (sıralama, koleksiyon, etiket)",
    up(db) {
      db.exec(`
        -- Orta bölme listesi: JSON çözmeden süzme, sıralama ve satır özeti.
        CREATE TABLE item_meta(rowid INTEGER PRIMARY KEY, deleted INTEGER NOT NULL, item_type TEXT NOT NULL,
          title TEXT NOT NULL, creator TEXT NOT NULL, year TEXT NOT NULL, added TEXT NOT NULL, modified TEXT NOT NULL,
          title_sort TEXT NOT NULL, creator_sort TEXT NOT NULL, year_sort TEXT NOT NULL, files INTEGER NOT NULL, notes INTEGER NOT NULL);
        CREATE INDEX item_meta_title ON item_meta(deleted, title_sort);
        CREATE INDEX item_meta_creator ON item_meta(deleted, creator_sort, title_sort);
        CREATE INDEX item_meta_year ON item_meta(deleted, year_sort, title_sort);
        CREATE INDEX item_meta_added ON item_meta(deleted, added);
        CREATE INDEX item_meta_modified ON item_meta(deleted, modified);
        CREATE TABLE item_coll(coll TEXT NOT NULL, rowid INTEGER NOT NULL, PRIMARY KEY(coll, rowid)) WITHOUT ROWID;
        CREATE INDEX item_coll_row ON item_coll(rowid);
        CREATE TABLE item_tag(tag TEXT NOT NULL, rowid INTEGER NOT NULL, automatic INTEGER NOT NULL, PRIMARY KEY(tag, rowid)) WITHOUT ROWID;
        CREATE INDEX item_tag_row ON item_tag(rowid);
      `);
      // Var olan kayıtlar (v1 veri tabanı) dizine alınır.
      const rows = db.prepare("SELECT rowid, data FROM records WHERE kind='item' AND data IS NOT NULL").all() as { rowid: number; data: string }[];
      for (const r of rows) indexItem(db, r.rowid, JSON.parse(r.data) as Item);
    },
  },
  {
    to: 3,
    name: "PDF belgeleri, işaretler ve fişler için başvuru dizinleri",
    up(db) {
      // Belge, işaret ve fiş kayıtları ek ve kaynak anahtarıyla bulunur (JSON ifade dizini).
      db.exec(`
        CREATE INDEX records_attachment ON records(kind, json_extract(data, '$.attachmentKey')) WHERE data IS NOT NULL;
        CREATE INDEX records_item ON records(kind, json_extract(data, '$.itemKey')) WHERE data IS NOT NULL;
      `);
    },
  },
];

/** Sıralama anahtarı: eklentinin `sortItems`'ıyla aynı normalleştirme (fold); boş yazar sona. */
const sortText = (s: string) => fold(s);
const yearSort = (item: Item) => (yearOf(item).split("/").pop() ?? "").padStart(4, "0");

/** Bir kaydın liste dizini satırları (item_meta, item_coll, item_tag). */
export function indexItem(db: DB, rowid: number, raw: Item) {
  db.prepare("DELETE FROM item_meta WHERE rowid=?").run(rowid);
  db.prepare("DELETE FROM item_coll WHERE rowid=?").run(rowid);
  db.prepare("DELETE FROM item_tag WHERE rowid=?").run(rowid);
  const it: Item = { ...raw, fields: raw.fields ?? {}, creators: raw.creators ?? [], tags: raw.tags ?? [], notes: raw.notes ?? [], collections: raw.collections ?? [] };
  const title = titleOf(it), creator = creatorLine(it);
  db.prepare("INSERT INTO item_meta(rowid,deleted,item_type,title,creator,year,added,modified,title_sort,creator_sort,year_sort,files,notes) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)").run(
    rowid, it.deleted ? 1 : 0, it.itemType ?? "", title, creator, yearOf(it), it.dateAdded ?? "", it.dateModified ?? "",
    sortText(title), sortText(creator) || "\uffff", yearSort(it), (it.attachments ?? []).length, it.notes.length,
  );
  const coll = db.prepare("INSERT OR IGNORE INTO item_coll(coll,rowid) VALUES(?,?)");
  for (const c of new Set(it.collections)) if (typeof c === "string") coll.run(c, rowid);
  const tag = db.prepare("INSERT OR IGNORE INTO item_tag(tag,rowid,automatic) VALUES(?,?,?)");
  for (const t of it.tags) if (t && typeof t.tag === "string" && t.tag) tag.run(t.tag, rowid, t.type === 1 ? 1 : 0);
}

function unindexItem(db: DB, rowid: number) {
  for (const t of ["item_meta", "item_coll", "item_tag"]) db.prepare(`DELETE FROM ${t} WHERE rowid=?`).run(rowid);
}

interface Row {
  rowid: number;
  uid: string;
  kind: string;
  key: string;
  schema: number;
  data: string | null;
  changed_at: string;
  changed_by: string;
  seq: number;
}

const toEnv = (r: Row): Envelope => ({
  uid: r.uid, kind: r.kind as Kind, key: r.key, schema: r.schema,
  data: r.data === null ? null : (JSON.parse(r.data) as Record<string, unknown>), changedAt: r.changed_at, changedBy: r.changed_by,
});

/** Arama dizini: çekirdeğin SearchIndex'iyle aynı metin (searchEntry) ve sıralama anahtarı. */
function searchText(e: Envelope): { entry: SearchEntry; key: SortKey } | null {
  if (e.kind !== "item" || !e.data) return null;
  const it = e.data as unknown as Item;
  const safe: Item = { ...it, fields: it.fields ?? {}, creators: it.creators ?? [], tags: it.tags ?? [], notes: it.notes ?? [] };
  return { entry: searchEntry(safe), key: sortKey(safe) };
}

export interface OpenOptions {
  path: string;
  replicaId?: string;
  tokenizer?: Tokenizer;
  /** Geçiş öncesi kopyaların klasörü. Verilmezse veri tabanının yanında. */
  backupDir?: string;
  /** Deneme için: ek (ya da bozuk) geçişler. */
  migrations?: Migration[];
}

export class SqliteStore implements SyncStore {
  readonly db: DB;
  readonly replicaId: string;
  readonly tokenizer: Tokenizer;
  private counter: number;
  /** Liste dizinleri (şema v2) var mı. */
  readonly indexed: boolean;

  constructor(readonly opts: OpenOptions) {
    this.tokenizer = opts.tokenizer ?? "unicode61";
    this.db = new DatabaseSync(opts.path);
    this.db.exec("PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL; PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS meta(k TEXT PRIMARY KEY NOT NULL, v TEXT NOT NULL);");
    this.migrate(opts.migrations ?? MIGRATIONS(this.tokenizer));
    this.indexed = this.schemaVersion >= 2;
    this.replicaId = this.meta("replica_id") ?? opts.replicaId ?? `masaustu-${newUid()}`;
    this.setMeta("replica_id", this.replicaId);
    this.counter = Number(this.meta("seq") ?? 0);
  }

  close() { this.db.close(); }

  /** Hazırlanmış ifade önbelleği: aynı SQL bir kez derlenir. */
  private stmts = new Map<string, ReturnType<DB["prepare"]>>();
  private st(sql: string) {
    let s = this.stmts.get(sql);
    if (!s) this.stmts.set(sql, (s = this.db.prepare(sql)));
    return s;
  }

  meta(k: string): string | undefined {
    return (this.st("SELECT v FROM meta WHERE k=?").get(k) as { v: string } | undefined)?.v;
  }
  setMeta(k: string, v: string) { this.st("INSERT INTO meta(k,v) VALUES(?,?) ON CONFLICT(k) DO UPDATE SET v=excluded.v").run(k, v); }
  get schemaVersion(): number { return Number(this.meta("schema_version") ?? 0); }

  /** Tam kopya (çevrimiçi; WAL içeriği dahil). */
  backup(file: string): string {
    if (existsSync(file)) rmSync(file);
    this.st("VACUUM INTO ?").run(file);
    return file;
  }

  /** Dönen yedekler: en yeni `keep` kopya kalır. */
  rotateBackup(dir: string, keep = 5, now = new Date()): string {
    const file = join(dir, `kunye-yedek-${now.toISOString().replace(/[:.]/g, "-")}.sqlite`);
    this.backup(file);
    const old = readdirSync(dir).filter((f) => /^kunye-yedek-.*\.sqlite$/.test(f)).sort().reverse().slice(keep);
    for (const f of old) rmSync(join(dir, f));
    return file;
  }

  private migrate(migrations: Migration[]) {
    const from = this.schemaVersion;
    const pending = migrations.filter((m) => m.to > from).sort((a, b) => a.to - b.to);
    if (!pending.length) return;
    // Mevcut veri varsa önce kopya: geçiş hatalı çıkarsa geri dönülebilir.
    if (from > 0) {
      const dir = this.opts.backupDir ?? join(this.opts.path, "..");
      const file = join(dir, `kunye-gecis-oncesi-v${from}-${Date.now()}.sqlite`);
      this.backup(file);
      this.setMeta(`gecis_oncesi_v${from}`, file);
    }
    this.db.exec("BEGIN IMMEDIATE");
    try {
      for (const m of pending) {
        m.up(this.db);
        this.setMeta("schema_version", String(m.to));
      }
      this.db.exec("COMMIT");
    } catch (err) {
      this.db.exec("ROLLBACK");
      throw new Error(`Şema geçişi v${from} → v${pending[pending.length - 1]!.to} başarısız; veri tabanı değiştirilmedi: ${(err as Error).message}`);
    }
  }

  /** Geçiş öncesi (ya da başka) bir kopyayı geri yükler: veri tabanı kapatılıp dosya değiştirilir. */
  static restore(backupFile: string, path: string) {
    for (const ext of ["", "-wal", "-shm"]) if (existsSync(path + ext)) rmSync(path + ext);
    copyFileSync(backupFile, path);
  }

  // ---------------------------------------------------------------- kayıtlar

  private tx<T>(fn: () => T): T {
    this.db.exec("BEGIN IMMEDIATE");
    try {
      const r = fn();
      this.setMeta("seq", String(this.counter));
      this.db.exec("COMMIT");
      return r;
    } catch (err) {
      this.db.exec("ROLLBACK");
      this.counter = Number(this.meta("seq") ?? 0);
      throw err;
    }
  }

  authorityUid(kind: "person" | "work", id: string): string | undefined {
    const row = this.st("SELECT uid FROM records WHERE kind=? AND data IS NOT NULL AND json_extract(data, '$.id')=?").get(kind, id) as { uid: string } | undefined;
    return row?.uid;
  }

  /** Toplu aktarımda her satır için bütün JSON kayıtlarını yeniden tarama. */
  authorityOwners(records: readonly Envelope[]) {
    const ids = new Map<string, string>();
    for (const kind of ["person", "work"] as const) {
      if (!records.some((e) => e.kind === kind && e.data?.id)) continue;
      const rows = this.st("SELECT uid, json_extract(data, '$.id') AS id FROM records WHERE kind=? AND data IS NOT NULL").all(kind) as { uid: string; id: string | null }[];
      for (const r of rows) if (r.id) ids.set(r.id, r.uid);
    }
    return ids;
  }

  private writeBatch(records: Envelope[]) {
    const ids = this.authorityOwners(records);
    for (const e of records) this.write(e, ids);
  }

  private write(e: Envelope, ids?: Map<string, string>) {
    const old = this.st("SELECT rowid,kind FROM records WHERE uid=?").get(e.uid) as { rowid: number; kind: Kind } | undefined;
    if (old && old.kind !== e.kind) throw new Error("Zarf türü değiştirilemez.");
    if (e.data && (e.kind === "person" || e.kind === "work")) {
      const before = old && this.get(e.uid)?.data;
      if (e.kind === "work" && !("id" in e.data) && (e.data.key !== e.key ||
          typeof e.data.title !== "string" || !e.data.title.trim() || typeof e.data.dateModified !== "string")) {
        throw new Error("Geçersiz eski eser kaydı.");
      }
      if (before?.id && before.id !== e.data.id) throw new Error("Künye ID değiştirilemez.");
      // Adım 9'un yalın eserleri taşınana kadar kendi biçimlerinde okunabilir.
      if (e.kind === "person" || "id" in e.data || "titles" in e.data) {
        if (!isUid(e.uid)) throw new Error("Otorite zarfı UUIDv7 gerektirir.");
        checkAuthority(e.kind, e.data);
        const id = e.data.id as string;
        const owner = ids ? ids.get(id) : this.authorityUid(e.kind, id);
        ids?.set(id, e.uid);
        if (owner && owner !== e.uid) throw new Error("Aynı Künye ID başka bir zarfta kayıtlı. Kayıtları denetleyin.");
      }
    }
    const seq = ++this.counter;
    const data = e.data === null ? null : JSON.stringify(e.data);
    let rowid: number;
    if (old) {
      this.st("UPDATE records SET kind=?,key=?,schema=?,data=?,changed_at=?,changed_by=?,seq=? WHERE uid=?").run(e.kind, e.key, e.schema, data, e.changedAt, e.changedBy, seq, e.uid);
      rowid = old.rowid;
      this.st("DELETE FROM search WHERE rowid=?").run(rowid);
      this.st("DELETE FROM search_meta WHERE rowid=?").run(rowid);
    } else {
      rowid = Number(this.st("INSERT INTO records(uid,kind,key,schema,data,changed_at,changed_by,seq) VALUES(?,?,?,?,?,?,?,?)").run(e.uid, e.kind, e.key, e.schema, data, e.changedAt, e.changedBy, seq).lastInsertRowid);
    }
    if (this.indexed && e.kind === "item") {
      if (e.data) indexItem(this.db, rowid, e.data as unknown as Item);
      else unindexItem(this.db, rowid);
    }
    const s = searchText(e);
    if (s) {
      const x = s.entry;
      // Yıl sözcükleri de FTS'te bulunsun diye rest sütununa eklenir (puanlama ayrı sütundan).
      this.st("INSERT INTO search(rowid,family,title,rest) VALUES(?,?,?,?)").run(rowid, x.family, x.title, `${x.rest} ${x.year} ${x.hijri}`);
      this.st("INSERT INTO search_meta(rowid,family,title,rest,year,hijri,line,year_sort) VALUES(?,?,?,?,?,?,?,?)").run(rowid, x.family, x.title, x.rest, x.year, x.hijri, s.key.line, s.key.year);
    }
  }

  /** Yerel değişiklik (masaüstü arayüzünden). */
  put(kind: Kind, key: string, data: Record<string, unknown>, uid?: string): Envelope {
    const e: Envelope = { uid: uid ?? this.byKey(kind, key)?.uid ?? newUid(), kind, key, schema: SCHEMA, data, changedAt: new Date().toISOString(), changedBy: this.replicaId };
    this.tx(() => this.write(e));
    return e;
  }

  /** Toplu yerel yazım (içe aktarma, ilk geçiş): tek işlem. */
  putMany(rows: { kind: Kind; key: string; data: Record<string, unknown>; uid?: string }[]): void {
    const at = new Date().toISOString();
    this.tx(() => this.writeBatch(rows.map((r) => ({ ...r, uid: r.uid ?? newUid(), schema: SCHEMA, changedAt: at, changedBy: this.replicaId }))));
  }

  purge(uid: string) {
    const e = this.get(uid);
    if (!e) return;
    this.tx(() => this.write({ ...e, data: null, changedAt: new Date().toISOString(), changedBy: this.replicaId }));
  }

  seq() { return this.counter; }
  get(uid: string) { const r = this.st("SELECT rowid,* FROM records WHERE uid=?").get(uid) as Row | undefined; return r && toEnv(r); }
  byKey(kind: Kind, key: string) { const r = this.st("SELECT rowid,* FROM records WHERE kind=? AND key=? AND data IS NOT NULL").get(kind, key) as Row | undefined; return r && toEnv(r); }
  changedSince(since: number) { return (this.st("SELECT rowid,* FROM records WHERE seq>? ORDER BY seq").all(since) as unknown as Row[]).map(toEnv); }
  count(kind: Kind = "item") { return (this.st("SELECT count(*) n FROM records WHERE kind=? AND data IS NOT NULL").get(kind) as { n: number }).n; }
  /** Bir ek ya da kaynağa bağlı kayıtlar (şema 3 ifade dizini). */
  byRef(kind: Kind, field: "attachmentKey" | "itemKey", value: string): Envelope[] {
    return (this.st(`SELECT rowid,* FROM records WHERE kind=? AND json_extract(data, '$.${field}')=? AND data IS NOT NULL ORDER BY rowid`).all(kind, value) as unknown as Row[]).map(toEnv);
  }
  ofKind(kind: Kind): Envelope[] {
    return (this.st("SELECT rowid,* FROM records WHERE kind=? AND data IS NOT NULL ORDER BY rowid").all(kind) as unknown as Row[]).map(toEnv);
  }
  items(): Item[] { return (this.st("SELECT data FROM records WHERE kind='item' AND data IS NOT NULL").all() as { data: string }[]).map((r) => JSON.parse(r.data) as Item); }

  applyMerged(records: Envelope[], conflicts: Conflict[] = []) {
    this.tx(() => {
      this.writeBatch(records);
      this.addConflicts(conflicts);
    });
  }
  base(peer: string, uid: string) { const r = this.st("SELECT env FROM bases WHERE peer=? AND uid=?").get(peer, uid) as { env: string } | undefined; return r && (JSON.parse(r.env) as Envelope); }
  setBase(peer: string, records: Envelope[]) {
    this.tx(() => { const st = this.st("INSERT INTO bases(peer,uid,env) VALUES(?,?,?) ON CONFLICT(peer,uid) DO UPDATE SET env=excluded.env"); for (const e of records) st.run(peer, e.uid, JSON.stringify({ ...e, data: shared(e.data) })); });
  }
  cursor(peer: string) { return (this.st("SELECT sent,received FROM cursors WHERE peer=?").get(peer) as { sent: number; received: number } | undefined) ?? { sent: 0, received: 0 }; }
  setCursor(peer: string, c: { sent: number; received: number }) { this.st("INSERT INTO cursors(peer,sent,received) VALUES(?,?,?) ON CONFLICT(peer) DO UPDATE SET sent=excluded.sent, received=excluded.received").run(peer, c.sent, c.received); }
  addConflicts(cs: Conflict[]) {
    const at = new Date().toISOString();
    const st = this.st("INSERT INTO conflicts(uid,kind,path,local,remote,chosen,at) VALUES(?,?,?,?,?,?,?)");
    for (const c of cs) st.run(c.uid, c.kind, c.path, JSON.stringify(c.local ?? null), JSON.stringify(c.remote ?? null), JSON.stringify(c.chosen ?? null), at);
  }
  openConflicts(): Conflict[] {
    return (this.st("SELECT * FROM conflicts WHERE resolved=0 ORDER BY id").all() as { uid: string; kind: string; path: string; local: string; remote: string; chosen: string }[])
      .map((r) => ({ uid: r.uid, kind: r.kind as Conflict["kind"], path: r.path, local: JSON.parse(r.local), remote: JSON.parse(r.remote), chosen: JSON.parse(r.chosen) }));
  }
  /** Açık çakışmalar kimlikleriyle (çakışma çözme arayüzü için). */
  conflictRows(): (Conflict & { id: number; at: string })[] {
    return (this.st("SELECT * FROM conflicts WHERE resolved=0 ORDER BY id").all() as { id: number; at: string; uid: string; kind: string; path: string; local: string; remote: string; chosen: string }[])
      .map((r) => ({ id: r.id, at: r.at, uid: r.uid, kind: r.kind as Conflict["kind"], path: r.path, local: JSON.parse(r.local), remote: JSON.parse(r.remote), chosen: JSON.parse(r.chosen) }));
  }
  resolveConflict(id: number) { this.st("UPDATE conflicts SET resolved=1 WHERE id=?").run(id); }
  addKeyAlias(kind: Kind, oldKey: string, uid: string) { this.st("INSERT OR REPLACE INTO key_aliases(kind,old_key,uid) VALUES(?,?,?)").run(kind, oldKey, uid); }
  resolveKey(kind: Kind, key: string): Envelope | undefined {
    const live = this.byKey(kind, key);
    if (live) return live;
    const a = this.st("SELECT uid FROM key_aliases WHERE kind=? AND old_key=?").get(kind, key) as { uid: string } | undefined;
    return a && this.get(a.uid);
  }

  /** Mezar taşı temizliği: bütün bilinen eşlerin gördüğü ve `olderThanDays`'ten eski mezar taşları. */
  pruneTombstones(olderThanDays: number, now = new Date()): number {
    const limit = new Date(now.getTime() - olderThanDays * 86_400_000).toISOString();
    const minSent = (this.st("SELECT min(sent) m FROM cursors").get() as { m: number | null }).m;
    if (minSent === null) return 0; // hiç eş yoksa mezar taşı hemen silinebilir ama prototip tutar
    return Number(this.st("DELETE FROM records WHERE data IS NULL AND seq<=? AND changed_at<?").run(minSent, limit).changes);
  }

  // ---------------------------------------------------------------- arama

  /** FTS5 sorgusu: her sözcük için önek (unicode61) ya da alt dizgi (trigram) eşleşmesi. */
  private matchQuery(words: string[]): string | null {
    const parts: string[] = [];
    for (const w of words) {
      const clean = w.replace(/"/g, "");
      if (!clean) continue;
      if (this.tokenizer === "trigram") {
        if ([...clean].length < 3) return null; // trigram 3 harften kısa sözcüğü dizinden bulamaz
        parts.push(`"${clean}"`);
      } else parts.push(`"${clean}"*`);
    }
    return parts.length ? parts.join(" AND ") : null;
  }

  /**
   * Aday kümesini FTS5 bulur; puanlama ve sıralama çekirdeğin `scoreWords` / `compareSortKeys`
   * işlevleriyle, JSON çözülmeden normalleştirilmiş sütunlar üzerinde yapılır. Yalnız ilk `limit`
   * kaydın verisi okunur. FTS5 aday kümesi çekirdeğin eşleşmelerini kapsadığı sürece (trigram
   * ve 3+ harfli sözcükler) sonuç çekirdekle birebir aynıdır.
   */
  search(query: string, limit = 50): Item[] {
    const get = this.st("SELECT data FROM records WHERE rowid=?");
    return this.searchRowids(query, limit).map((rowid) => JSON.parse((get.get(rowid) as { data: string }).data) as Item);
  }

  /** Aramayla eşleşen kayıtların satır kimlikleri, puan sırasıyla (JSON çözülmez). */
  searchRowids(query: string, limit = 50): number[] {
    const words = fold(query).split(" ").filter(Boolean);
    if (!words.length) return [];
    const q = this.matchQuery(words);
    type M = SearchEntry & { rowid: number; line: string; year_sort: string };
    const rows = (q
      ? this.st("SELECT m.* FROM search s JOIN search_meta m ON m.rowid=s.rowid WHERE search MATCH ?").all(q)
      : this.st("SELECT * FROM search_meta").all()) as unknown as M[];
    const hits: { r: M; score: number }[] = [];
    for (const r of rows) {
      const score = scoreWords(r, words);
      if (score !== null) hits.push({ r, score });
    }
    hits.sort((a, b) => b.score - a.score || compareSortKeys({ line: a.r.line, year: a.r.year_sort }, { line: b.r.line, year: b.r.year_sort }));
    return hits.slice(0, limit).map((h) => h.r.rowid);
  }

  fileSize(): number {
    let n = 0;
    for (const ext of ["", "-wal"]) if (existsSync(this.opts.path + ext)) n += statSync(this.opts.path + ext).size;
    return n;
  }
}
