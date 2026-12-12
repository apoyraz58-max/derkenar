/**
 * Arayüz ile ana süreç arasındaki çağrı sözleşmesi. Arayüz yalnız buradaki adları çağırabilir;
 * ana süreç her çağrıyı izin listesine göre denetler (bilinmeyen ad reddedilir).
 *
 * - WORKER: veri işçisinde LibraryService / CatalogService / Word eşitlemesi yöntemleri.
 * - MAIN: dosya seçme/kaydetme pencereleri, eki açma, dış bağlantı, pencere ve güncelleme gibi
 *   yalnız ana sürecin yapabildiği işler (dosya yolları arayüze verilmez, arayüzden alınmaz).
 */
export const WORKER_METHODS = [
  "overview",
  "list",
  "get",
  "save",
  "create",
  "trash",
  "purge",
  "emptyTrash",
  "setCollection",
  "setTag",
  "renameTag",
  "saveCollection",
  "deleteCollection",
  "saveSearch",
  "deleteSearch",
  "duplicates",
  "merge",
  "preview",
  "addLink",
  "removeAttachment",
  "catalogSearch",
  "articlePdf",
  "catalogAdd",
  "vefeyatSearch",
  "atlasSnapshot", "relationList", "relationSave", "relationDelete",
  "conflicts",
  "resolveConflict",
  "backups",
  "autoBackup",
  "settings",
  "setSettings",
  "status",
  // PDF araştırma (Adım 9A)
  "pdfDocument",
  "pdfSaveDocument",
  "pdfVolumes",
  "annotations",
  "saveAnnotation",
  "deleteAnnotation",
  "fisler",
  "saveFis",
  "deleteFis",
  "fisCitation",
  "legacyWorkCount",
  "migrateWorks",
  "works",
  "saveWork",
  "workDocuments",
  "cite",
  "summaries",
  "tabakatSources",
] as const;

export const MAIN_METHODS = [
  "importFiles",
  "exportFile",
  "fullBackup",
  "restore",
  "addFile",
  "openAttachment",
  "openLink",
  "wordReceive",
  "wordPackage",
  "cardExport",
  "newWindow",
  "checkUpdate",
  "appInfo",
  // PDF araştırma (Adım 9A): metin işçisi ve OCR penceresi ana süreçten yönetilir
  "pdfOpen",
  "textSearch",
  "tabakatSearch",
  "tabakatCheck",
  "textIndex",
  "textIndexAll",
  "textState",
  "ocrPages",
  "ocrCancel",
  "exportAnnotations",
  "importAnnotations",
  "connectorStatus",
  "connectorPair",
  "connectorRevoke",
] as const;

export type WorkerMethod = (typeof WORKER_METHODS)[number];
export type MainMethod = (typeof MAIN_METHODS)[number];
export type Method = WorkerMethod | MainMethod;

export const isWorkerMethod = (m: unknown): m is WorkerMethod => typeof m === "string" && (WORKER_METHODS as readonly string[]).includes(m);
export const isMainMethod = (m: unknown): m is MainMethod => typeof m === "string" && (MAIN_METHODS as readonly string[]).includes(m);

/** İşçiye giden ve gelen iletiler. */
export interface WorkerRequest {
  id: number;
  method: string;
  args: unknown[];
}
export interface WorkerResponse {
  id: number;
  ok: boolean;
  value?: unknown;
  error?: string;
  /** Veri değişti: açık pencereler yenilenir. */
  changed?: boolean;
}

/** Kütüphaneyi değiştiren yöntemler: yanıttan sonra pencerelere "değişti" yayılır. */
export const MUTATING = new Set<string>([
  "save", "create", "trash", "purge", "emptyTrash", "setCollection", "setTag", "renameTag", "saveCollection", "deleteCollection",
  "saveSearch", "deleteSearch", "merge", "addLink", "removeAttachment", "catalogAdd", "resolveConflict",
  "importText", "addFile", "wordReceive", "restore",
  "pdfSaveDocument", "saveAnnotation", "deleteAnnotation", "saveFis", "deleteFis", "saveWork", "migrateWorks", "importAnnotations",
]);

export interface AppSettings {
  /** Yerleşik katalog parçaları ağdan indirilebilir mi (çevrimdışı: yalnız önbellek ve uygulamayla gelen). */
  onlineCatalog: boolean;
  /** Atıf önizlemesinin stili ve dili. */
  style: string;
  locale: string;
  /** Künye Connector köprüsü (127.0.0.1); varsayılan kapalı. */
  connector: boolean;
}

export const DEFAULT_SETTINGS: AppSettings = { onlineCatalog: true, style: "isnad-dipnotlu", locale: "tr-TR", connector: false };
