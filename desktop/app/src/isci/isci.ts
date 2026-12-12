import { atlasSnapshot, relations, saveRelation, deleteRelation, type RelationDraft } from "../../../kutuphane/iliskiler.js";
import { localEditions } from "../../../kutuphane/tabakat.js";
/**
 * Veri işçisi (Electron utilityProcess): SQLite, içe/dışa aktarma, katalog araması, yedek ve
 * Word eşitlemesi burada çalışır; arayüz ve ana süreç ağır işte donmaz. Pencere ve dosya
 * pencereleri yoktur; ana süreçten gelen istekleri sırayla yanıtlar.
 *
 * Başlatma: argv[2] veri klasörü, argv[3] uygulamayla gelen veri (stiller, DİA, Vefeyât),
 * argv[4] katalog önbelleği.
 */
import { exportCardData } from "../../../kutuphane/kart-verisi.js";
import { MAX_CARD_BYTES } from "../../../../src/core/otorite/kart-verisi.js";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { checkCandidate, saveCandidate } from "../../../kutuphane/connector.js";
import { CatalogService } from "../../../kutuphane/katalog.js";
import { type ListRequest, LibraryService } from "../../../kutuphane/servis.js";
import { conflictList, packageForWord, receiveFromWord, resolveConflict } from "../../../kutuphane/word-esitleme.js";
import type { SavedSearch } from "../../../../src/core/searchquery.js";
import type { Item } from "../../../../src/core/zotero.js";
import { type AppSettings, DEFAULT_SETTINGS, MUTATING, type WorkerRequest, type WorkerResponse } from "../ortak/api.js";

interface ParentPort {
  on(event: "message", fn: (e: { data: WorkerRequest }) => void): void;
  postMessage(msg: unknown): void;
}
const port = (process as unknown as { parentPort: ParentPort }).parentPort;

const [dataDir, bundledDir, cacheDir] = process.argv.slice(2) as [string, string, string];

let lib: LibraryService;
let cat: CatalogService;
let settings: AppSettings = DEFAULT_SETTINGS;

function open(): void {
  lib = new LibraryService({ dir: dataDir, stylesDir: join(bundledDir, "styles") });
  settings = { ...DEFAULT_SETTINGS, ...(lib.setting<Partial<AppSettings>>("desktopSettings") ?? {}) };
  cat = new CatalogService({ bundledDir, cacheDir, ...(settings.onlineCatalog ? {} : { remote: null }) });
  // Açılışta günlük dönen yedek: son yedek bir günden eskiyse.
  const last = lib.backups().find((b) => /kunye-yedek-/.test(b.file));
  if (lib.store.count("item") > 0 && (!last || Date.now() - Date.parse(last.at) > 86_400_000)) lib.autoBackup();
}

const str = (v: unknown, name: string): string => {
  if (typeof v !== "string") throw new Error(`${name} metin olmalı.`);
  return v;
};
const strs = (v: unknown, name: string): string[] => {
  if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) throw new Error(`${name} metin listesi olmalı.`);
  return v as string[];
};
const obj = <T>(v: unknown, name: string): T => {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw new Error(`${name} nesne olmalı.`);
  return v as T;
};

type Handler = (...args: unknown[]) => unknown;
const handlers: Record<string, Handler> = {
  // Arayüzün çağırabildikleri (ortak/api.ts WORKER_METHODS)
  overview: () => lib.overview(),
  list: (r) => lib.list(obj<ListRequest>(r, "istek")),
  get: (k) => lib.get(str(k, "anahtar")),
  save: (it) => lib.save(obj<Item>(it, "kayıt")),
  create: (type, coll) => lib.create(type === undefined ? "book" : str(type, "tür"), coll === undefined || coll === null ? undefined : str(coll, "koleksiyon")),
  trash: (keys, deleted) => lib.trash(strs(keys, "anahtarlar"), deleted !== false),
  purge: (keys) => lib.purge(strs(keys, "anahtarlar")),
  emptyTrash: () => lib.emptyTrash(),
  setCollection: (keys, coll, add) => lib.setCollection(strs(keys, "anahtarlar"), str(coll, "koleksiyon"), add !== false),
  setTag: (keys, tag, add) => lib.setTag(strs(keys, "anahtarlar"), str(tag, "etiket"), add !== false),
  renameTag: (from, to) => lib.renameTag(str(from, "etiket"), str(to, "etiket")),
  saveCollection: (c) => lib.saveCollection(obj<{ key?: string; name: string; parentKey?: string }>(c, "koleksiyon")),
  deleteCollection: (k) => lib.deleteCollection(str(k, "koleksiyon")),
  saveSearch: (s) => lib.saveSearch(obj<SavedSearch>(s, "arama")),
  deleteSearch: (k) => lib.deleteSearch(str(k, "arama")),
  duplicates: () => lib.duplicates(),
  merge: (master, others) => lib.merge(str(master, "ana kayıt"), strs(others, "kayıtlar")),
  preview: (keys) => lib.preview(strs(keys, "anahtarlar"), settings.style, settings.locale),
  addLink: (k, url, title) => lib.addLink(str(k, "anahtar"), str(url, "bağlantı"), title === undefined ? undefined : str(title, "başlık")),
  removeAttachment: (k, a) => lib.removeAttachment(str(k, "anahtar"), str(a, "ek")),
  articlePdf: (key) => {
    const item = lib.get(str(key, "anahtar"));
    return item ? cat.articlePdf(item) : null;
  },
  catalogSearch: (q) => cat.search(str(q, "sorgu")),
  catalogAdd: (it, coll) => {
    const item = obj<Item>(it, "kayıt");
    const have = lib.get(item.key);
    if (have) return { item: have, existed: true };
    const out = lib.save({ ...item, collections: typeof coll === "string" && coll ? [coll] : [] });
    return { item: out, existed: false };
  },
  vefeyatSearch: (q) => cat.vefeyatSearch(str(q, "sorgu")),
  atlasSnapshot: () => atlasSnapshot(lib),
  relationList: (id) => relations(lib, str(id, "şahıs")),
  relationSave: (d) => saveRelation(lib, cat, obj<RelationDraft>(d, "ilişki")),
  relationDelete: (id) => deleteRelation(lib, str(id, "ilişki")),
  tabakatSources: (q) => localEditions(lib, str(q, "süzgeç").slice(0, 160)),
  conflicts: () => conflictList(lib),
  resolveConflict: (id, take) => {
    if (typeof id !== "number" || !["local", "remote", "chosen"].includes(String(take))) throw new Error("Geçersiz çakışma çözümü.");
    resolveConflict(lib, id, take as "local" | "remote" | "chosen");
  },
  backups: () => lib.backups(),
  autoBackup: () => lib.autoBackup(),
  settings: () => settings,
  setSettings: (s) => {
    const v = obj<Partial<AppSettings>>(s, "ayarlar");
    settings = {
      onlineCatalog: typeof v.onlineCatalog === "boolean" ? v.onlineCatalog : settings.onlineCatalog,
      style: typeof v.style === "string" && /^[a-z0-9-]+$/.test(v.style) ? v.style : settings.style,
      locale: v.locale === "en-US" || v.locale === "tr-TR" ? v.locale : settings.locale,
      connector: typeof v.connector === "boolean" ? v.connector : settings.connector,
    };
    lib.store.put("setting", "desktopSettings", { value: settings });
    cat.setRemote(settings.onlineCatalog);
    return settings;
  },
  // PDF araştırma (belge.ts)
  pdfDocument: (k, a) => lib.docs.document(str(k, "anahtar"), str(a, "ek")),
  pdfSaveDocument: (k, a, patch) => lib.docs.saveDocument(str(k, "anahtar"), str(a, "ek"), obj(patch, "belge")),
  pdfVolumes: (k) => lib.docs.volumes(str(k, "anahtar")),
  annotations: (a) => lib.docs.annotations(str(a, "ek")),
  saveAnnotation: (a) => lib.docs.saveAnnotation(obj(a, "işaret")),
  deleteAnnotation: (k) => lib.docs.deleteAnnotation(str(k, "işaret")),
  fisler: (f) => lib.docs.fisler(f === undefined ? {} : obj(f, "süzgeç")),
  saveFis: (f) => lib.docs.saveFis(obj(f, "fiş")),
  deleteFis: (k) => lib.docs.deleteFis(str(k, "fiş")),
  fisCitation: (k) => lib.docs.fisCitation(str(k, "fiş"), settings.style, settings.locale),
  legacyWorkCount: () => lib.authority.legacyCount(),
  migrateWorks: (n) => {
    if (typeof n !== "number" || !Number.isSafeInteger(n) || n <= 0) throw new Error("Eser sayısı geçersiz.");
    return lib.authority.migrateWorks(n);
  },
  works: () => lib.docs.works(),
  saveWork: (w) => lib.docs.saveWork(obj(w, "eser")),
  workDocuments: (k) => lib.docs.workDocuments(str(k, "eser")),
  cite: (k, ref) => lib.cite(str(k, "anahtar"), ref === undefined ? {} : obj(ref, "konum"), settings.style, settings.locale),
  summaries: (keys) => lib.summaries(strs(keys, "anahtarlar")),
  status: () => ({ dataDir, schema: lib.store.schemaVersion, items: lib.store.count("item"), size: lib.store.fileSize(), catalogOnline: cat.online, downloaded: cat.downloaded, wordReceivedAt: lib.store.meta("word_received_at") ?? null }),

  // Yalnız ana sürecin çağırdıkları (yollar ana süreçte seçilir)
  connectorCheck: (c) => {
    const v = obj<{ item?: unknown; doi?: unknown; isbn?: unknown }>(c, "aday");
    const item = obj<Item>(v.item, "künye");
    return checkCandidate(lib, cat, { item, ...(typeof v.doi === "string" ? { doi: v.doi } : {}) });
  },
  connectorSave: (it, coll) => saveCandidate(lib, obj<Item>(it, "künye"), typeof coll === "string" && coll ? coll : undefined),
  connectorClients: () => lib.setting<unknown[]>("connectorClients") ?? [],
  setConnectorClients: (list) => {
    if (!Array.isArray(list)) throw new Error("İstemci listesi geçersiz.");
    lib.store.put("setting", "connectorClients", { value: list });
  },
  importFile: async (path) => {
    const p = str(path, "yol");
    const text = readFileSync(p, "utf8");
    const report = await lib.importText(text, p);
    return { ...report, verify: report.format === "kunye" ? lib.verifyBackup(text) : null };
  },
  exportFile: async (format, keys, path) => {
    const text = await lib.exportAs(str(format, "biçim") as Parameters<LibraryService["exportAs"]>[0], keys ? strs(keys, "anahtarlar") : undefined);
    writeFileSync(str(path, "yol"), text);
    return { bytes: Buffer.byteLength(text) };
  },
  fullBackup: (dir) => lib.fullBackup(str(dir, "klasör")),
  addFile: (k, path) => lib.addFile(str(k, "anahtar"), str(path, "yol")),
  attachmentPath: (k, a) => lib.attachmentPath(str(k, "anahtar"), str(a, "ek")),
  wordReceive: (path) => receiveFromWord(lib, readFileSync(str(path, "yol"), "utf8")),
  cardExport: (path) => {
    const data = exportCardData(lib);
    const json = JSON.stringify(data);
    if (Buffer.byteLength(json) > MAX_CARD_BYTES) throw new Error("Kart verisi 8 MB sınırını aşıyor.");
    writeFileSync(str(path, "yol"), json);
    return { slips: data.slips.length, claims: data.claims.length };
  },
  wordPackage: (path) => {
    const r = packageForWord(lib);
    writeFileSync(str(path, "yol"), r.text);
    return { items: r.items, collections: r.collections };
  },
  tabakatSlip: (key) => {
    const slip = lib.store.byKey("fis", str(key, "fiş"))?.data;
    if (!slip || !Array.isArray(slip.tags) || !slip.tags.includes("Tabakat")) throw new Error("Tabakat fişi bulunamadı.");
    return { slip, doc: lib.docs.document(str(slip.itemKey, "kaynak"), str(slip.attachmentKey, "ek")) };
  },
  pdfAttachments: () => lib.pdfAttachments(),
  exportAnnotations: (k, a) => lib.docs.exportAnnotations(str(k, "anahtar"), str(a, "ek")),
  importAnnotations: (k, a, data, force) => lib.docs.importAnnotations(str(k, "anahtar"), str(a, "ek"), data, force === true),
  checkBackup: (path) => LibraryService.checkBackup(existsSync(join(str(path, "yol"), "kunye.sqlite")) ? join(path as string, "kunye.sqlite") : (path as string)),
  close: () => {
    lib.close();
    return true;
  },
};

// İstekler sırayla işlenir: SQLite yazımları ve önbellek tutarlı kalır.
let queue: Promise<void> = Promise.resolve();
port.on("message", (e) => {
  const req = e.data;
  queue = queue.then(async () => {
    const res: WorkerResponse = { id: req.id, ok: true };
    try {
      const h = handlers[req.method];
      if (!h) throw new Error(`Bilinmeyen işlem: ${req.method}`);
      res.value = await h(...(Array.isArray(req.args) ? req.args : []));
      if (MUTATING.has(req.method) || req.method === "importFile" || req.method === "setSettings") res.changed = true;
      // İşaret ve fiş değişiklikleri kütüphane listesini etkilemez: pencereler ayrı haber alır.
      if (["saveAnnotation", "deleteAnnotation", "saveFis", "deleteFis", "pdfSaveDocument"].includes(req.method)) res.changed = false;
    } catch (err) {
      res.ok = false;
      res.error = (err as Error).message;
    }
    port.postMessage(res);
  });
});

try {
  open();
  port.postMessage({ id: 0, ok: true, value: "hazir" });
} catch (err) {
  port.postMessage({ id: 0, ok: false, error: (err as Error).message });
}
