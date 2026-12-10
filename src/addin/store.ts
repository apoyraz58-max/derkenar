/**
 * The library in the add-in's own browser storage (IndexedDB): items,
 * collections and small settings. Loaded into memory at start; every change
 * is written through at once, so nothing waits on storage while searching.
 */
import type { SavedSearch } from "../core/searchquery.js";
import type { Collection, Item } from "../core/zotero.js";
import { IS_TEST } from "./channel.js";

/** The stable library is "derkenar" (kept for compatibility); the test channel never opens it. */
const DB = IS_TEST ? "derkenar-deneme" : "derkenar";
const STORES = ["items", "collections", "meta", "searches", "files"] as const;
type StoreName = (typeof STORES)[number];

let dbPromise: Promise<IDBDatabase> | null = null;
/** Schema version of the library database. Raise it only together with a step in `upgrade`. */
export const DB_VERSION = 2;
/** Where a copy of the library is kept before a schema upgrade (see backupBeforeUpgrade). */
const SAFETY_DB = IS_TEST ? "derkenar-deneme-guvenlik" : "derkenar-guvenlik";

function upgrade(db: IDBDatabase, oldVersion: number): void {
  if (oldVersion < 1) {
    db.createObjectStore("items", { keyPath: "key" });
    db.createObjectStore("collections", { keyPath: "key" });
    db.createObjectStore("meta");
  }
  if (oldVersion < 2) {
    db.createObjectStore("searches", { keyPath: "key" });
    // Attachment files (PDF and others), keyed by attachment key.
    db.createObjectStore("files");
  }
}

const request = <T>(req: IDBRequest<T>): Promise<T> =>
  new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });

/**
 * Before the database is upgraded to a new schema, its records (all stores
 * but attachment files) are copied into a separate database, so a failed or
 * faulty upgrade can be undone (restoreUpgradeBackup). A new install, or a
 * database already at DB_VERSION, needs nothing.
 */
async function backupBeforeUpgrade(): Promise<void> {
  const current = await new Promise<IDBDatabase | null>((resolve) => {
    const req = indexedDB.open(DB);
    // No database yet: do not create an empty one here.
    req.onupgradeneeded = () => req.transaction?.abort();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
  if (!current) return;
  const from = current.version;
  try {
    if (from >= DB_VERSION) return;
    const names = [...current.objectStoreNames].filter((n) => n !== "files");
    const data: Record<string, unknown[]> = {};
    const keys: Record<string, IDBValidKey[]> = {};
    if (names.length) {
      const tx = current.transaction(names);
      for (const n of names) {
        data[n] = await request(tx.objectStore(n).getAll());
        keys[n] = await request(tx.objectStore(n).getAllKeys());
      }
    }
    const safety = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(SAFETY_DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore("upgrades", { autoIncrement: true });
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const tx = safety.transaction("upgrades", "readwrite");
    tx.objectStore("upgrades").add({ from, to: DB_VERSION, saved: new Date().toISOString(), data, keys });
    await done(tx);
    safety.close();
  } finally {
    current.close();
  }
}

/** Copies kept before schema upgrades (newest last). */
export async function upgradeBackups(): Promise<{ id: IDBValidKey; from: number; to: number; saved: string; count: number }[]> {
  const safety = await new Promise<IDBDatabase | null>((resolve) => {
    const req = indexedDB.open(SAFETY_DB);
    req.onupgradeneeded = () => req.transaction?.abort();
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
  if (!safety) return [];
  try {
    if (!safety.objectStoreNames.contains("upgrades")) return [];
    const tx = safety.transaction("upgrades");
    const [rows, ids] = await Promise.all([request(tx.objectStore("upgrades").getAll()), request(tx.objectStore("upgrades").getAllKeys())]);
    return (rows as { from: number; to: number; saved: string; data: Record<string, unknown[]> }[]).map((r, i) => ({ id: ids[i]!, from: r.from, to: r.to, saved: r.saved, count: r.data.items?.length ?? 0 }));
  } finally {
    safety.close();
  }
}

/** Puts the records kept before a schema upgrade back (in one transaction; attachment files untouched). */
export async function restoreUpgradeBackup(id: IDBValidKey): Promise<void> {
  const safety = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(SAFETY_DB);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  const row = (await request(safety.transaction("upgrades").objectStore("upgrades").get(id))) as { data: Record<string, unknown[]>; keys: Record<string, IDBValidKey[]> } | undefined;
  safety.close();
  if (!row) throw new Error("Şema yedeği bulunamadı.");
  const db = await open();
  const names = Object.keys(row.data).filter((n) => db.objectStoreNames.contains(n));
  const tx = db.transaction(names, "readwrite");
  for (const n of names) {
    const st = tx.objectStore(n);
    st.clear();
    row.data[n]!.forEach((v, i) => (st.keyPath ? st.put(v) : st.put(v, row.keys[n]![i])));
  }
  await done(tx);
}

function open(): Promise<IDBDatabase> {
  dbPromise ??= backupBeforeUpgrade()
    .catch((e) => {
      // No safety copy, no upgrade: the old data stays as it is.
      throw new StorageError("şema yedeği", e);
    })
    .then(
      () =>
        new Promise<IDBDatabase>((resolve, reject) => {
          const req = indexedDB.open(DB, DB_VERSION);
          req.onupgradeneeded = (e) => upgrade(req.result, e.oldVersion);
          req.onsuccess = () => {
            const db = req.result;
            // Another window opened a newer version: let it upgrade, reopen later.
            db.onversionchange = () => {
              db.close();
              dbPromise = null;
            };
            db.onclose = () => {
              dbPromise = null;
            };
            resolve(db);
          };
          req.onblocked = () => console.warn("Depo yükseltmesi başka bir Künye penceresini bekliyor.");
          req.onerror = () => {
            dbPromise = null;
            reject(req.error ?? new Error("Tarayıcı deposu (IndexedDB) kullanılamıyor."));
          };
        }),
    );
  dbPromise.catch(() => (dbPromise = null));
  return dbPromise;
}

function done(tx: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error("Depo hatası"));
    tx.onabort = () => reject(tx.error ?? new Error("Depo işlemi durdu"));
  });
}

/** Raised when the library cannot be read: never shown as an empty library (KI-023). */
export class StorageError extends Error {
  constructor(what: string, cause: unknown) {
    super(`Künye deposu okunamadı (${what}): ${cause instanceof Error ? cause.message : String(cause)}. Kütüphaneniz silinmiş değildir; Word'ü kapatıp açın. Sürerse Veri sekmesinden yedek alın ya da yedekten geri yükleyin.`);
    this.name = "StorageError";
  }
}

async function all<T>(store: StoreName): Promise<T[]> {
  try {
    const db = await open();
    return await new Promise<T[]>((resolve, reject) => {
      const req = db.transaction(store).objectStore(store).getAll();
      req.onsuccess = () => resolve(req.result as T[]);
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    throw new StorageError(store, e);
  }
}

export const loadItems = () => all<Item>("items");
export const loadCollections = () => all<Collection>("collections");
export const loadSearches = () => all<SavedSearch>("searches");

/** Puts and deletes in one transaction. */
export async function write(store: "items" | "collections" | "searches", put: readonly (Item | Collection | SavedSearch)[], remove: readonly string[] = []): Promise<void> {
  const db = await open();
  const tx = db.transaction(store, "readwrite");
  const s = tx.objectStore(store);
  for (const x of put) s.put(x);
  for (const k of remove) s.delete(k);
  await done(tx);
}

/**
 * A small setting. A read error is raised, not turned into "no value": a
 * caller that then wrote a fresh value (restore points, tombstones, sync
 * version) would overwrite what could not be read.
 */
/**
 * Several stores changed in one transaction: all of it is written or none of
 * it (a restore or a merge interrupted half way leaves the library as it was).
 */
export async function writeAll(ops: readonly { store: "items" | "collections" | "searches"; put?: readonly (Item | Collection | SavedSearch)[]; remove?: readonly string[] }[]): Promise<void> {
  const db = await open();
  const tx = db.transaction([...new Set(ops.map((o) => o.store))], "readwrite");
  try {
    for (const o of ops) {
      const st = tx.objectStore(o.store);
      for (const x of o.put ?? []) st.put(x);
      for (const k of o.remove ?? []) st.delete(k);
    }
  } catch (e) {
    tx.abort();
    await done(tx).catch(() => undefined);
    throw e;
  }
  await done(tx);
}

export async function getMeta<T>(key: string): Promise<T | undefined> {
  try {
    const db = await open();
    return await new Promise<T | undefined>((resolve, reject) => {
      const req = db.transaction("meta").objectStore("meta").get(key);
      req.onsuccess = () => resolve(req.result as T | undefined);
      req.onerror = () => reject(req.error);
    });
  } catch (e) {
    throw new StorageError(key, e);
  }
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  const db = await open();
  const tx = db.transaction("meta", "readwrite");
  if (value === undefined) tx.objectStore("meta").delete(key);
  else tx.objectStore("meta").put(value, key);
  await done(tx);
}

export async function putFile(key: string, blob: Blob): Promise<void> {
  const db = await open();
  const tx = db.transaction("files", "readwrite");
  tx.objectStore("files").put(blob, key);
  await done(tx);
}

export async function getFile(key: string): Promise<Blob | undefined> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const req = db.transaction("files").objectStore("files").get(key);
    req.onsuccess = () => resolve(req.result as Blob | undefined);
    req.onerror = () => reject(req.error);
  });
}

export async function deleteFiles(keys: readonly string[]): Promise<void> {
  if (!keys.length) return;
  const db = await open();
  const tx = db.transaction("files", "readwrite");
  for (const k of keys) tx.objectStore("files").delete(k);
  await done(tx);
}
