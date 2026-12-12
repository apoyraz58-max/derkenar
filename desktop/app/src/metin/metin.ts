import { checkSlip, findBiographies } from "../../../kutuphane/tabakat.js";
/**
 * Metin işçisi (Electron utilityProcess): PDF'den metin çıkarma, tam metin dizini ve OCR
 * sonuçlarının dizine yazılması burada yapılır. Atıf motoru ve kütüphane (veri işçisi) ayrı
 * süreçtedir; uzun bir dizinleme ne arayüzü ne de atıf işlerini bekletir.
 *
 * Başlatma: argv[2] dizin klasörü (metin.sqlite), argv[3] pdf.js'in Node modüllerinin klasörü.
 * İstekler: index, cancel, search, state, putOcr, forget, prune, stats. Dizinleme kuyrukta
 * sırayla, sayfa sayfa yapılır; arama ve durum istekleri dizinleme sürerken hemen yanıtlanır.
 */
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { TextIndex } from "../../../kutuphane/metin-dizini.js";
import { extractPdf, sha256File } from "../../../kutuphane/pdf-metin.js";
import type { WorkerRequest, WorkerResponse } from "../ortak/api.js";

interface ParentPort {
  on(event: "message", fn: (e: { data: WorkerRequest }) => void): void;
  postMessage(msg: unknown): void;
}
const port = (process as unknown as { parentPort: ParentPort }).parentPort;
const [indexDir, pdfjsDir] = process.argv.slice(2) as [string, string];

type PdfJs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
let pdfjs: PdfJs | null = null;
async function loadPdfJs(): Promise<PdfJs> {
  if (pdfjs) return pdfjs;
  // pdf.js, Electron'un `process.type` değeri "browser" dışında olunca kendini tarayıcıda sanır
  // (utilityProcess'te "utility"): dosya yolunu URL diye çözmeye, DOM fabrikalarını kullanmaya
  // kalkar. Algılama modül yüklenirken bir kez yapılır; yükleme süresince değer gizlenir ve
  // sonra geri konur. İşçi modülü de aynı anda yüklenip `pdfjsWorker` olarak verilir, böylece
  // pdf.js sahte işçiyi sonradan (gizleme bittikten sonra) yüklemez.
  const proc = process as unknown as Record<string, unknown>;
  const saved = Object.getOwnPropertyDescriptor(proc, "type");
  Object.defineProperty(proc, "type", { value: undefined, configurable: true, writable: true });
  try {
    const mod = (await import(pathToFileURL(join(pdfjsDir, "pdf.mjs")).href)) as PdfJs;
    const workerUrl = pathToFileURL(join(pdfjsDir, "pdf.worker.mjs")).href;
    (globalThis as Record<string, unknown>).pdfjsWorker = await import(workerUrl);
    mod.GlobalWorkerOptions.workerSrc = workerUrl;
    pdfjs = mod;
    return mod;
  } finally {
    if (saved) Object.defineProperty(proc, "type", saved);
    else delete proc.type;
  }
}

mkdirSync(indexDir, { recursive: true });
const index = new TextIndex(join(indexDir, "metin.sqlite"));

interface Job {
  attachmentKey: string;
  itemKey: string;
  path: string;
  force?: boolean;
  done: (v: unknown) => void;
  fail: (e: Error) => void;
}
const queue: Job[] = [];
let current: { job: Job; abort: AbortController } | null = null;

/** Ana sürece olay (yanıt değil): dizinleme ilerlemesi ve bitişi. */
const event = (name: string, data: Record<string, unknown>) => port.postMessage({ id: -1, event: name, ...data });

async function runQueue(): Promise<void> {
  if (current) return;
  const job = queue.shift();
  if (!job) return;
  const abort = new AbortController();
  current = { job, abort };
  const t0 = Date.now();
  try {
    if (!existsSync(job.path)) throw new Error("PDF dosyası bulunamadı.");
    const sha = await sha256File(job.path);
    if (!job.force && !index.begin(job.attachmentKey, job.itemKey, sha)) {
      job.done({ ...index.state(job.attachmentKey), skipped: true, sha256: sha });
      return;
    }
    if (job.force) {
      index.forget(job.attachmentKey);
      index.begin(job.attachmentKey, job.itemKey, sha);
    }
    const lib = await loadPdfJs();
    let pages = 0;
    const info = await extractPdf(lib, job.path, (p) => {
      index.putPage(job.attachmentKey, p.page, p.text, "metin");
      pages = p.page;
      if (p.page % 10 === 0) event("ilerleme", { attachmentKey: job.attachmentKey, page: p.page });
    }, { signal: abort.signal, standardFontDataUrl: pathToFileURL(join(pdfjsDir, "standard_fonts")).href + "/" });
    index.finish(job.attachmentKey, info.pages, info.empty);
    const ms = Date.now() - t0;
    event("bitti", { attachmentKey: job.attachmentKey, pages, ms });
    job.done({ ...index.state(job.attachmentKey), labels: info.labels, outline: info.outline, sha256: sha, ms });
  } catch (err) {
    const msg = (err as Error).message;
    if (index.state(job.attachmentKey)) index.finish(job.attachmentKey, index.state(job.attachmentKey)!.indexedPages, index.state(job.attachmentKey)!.empty, msg);
    event("hata", { attachmentKey: job.attachmentKey, error: msg });
    job.fail(new Error(msg));
  } finally {
    current = null;
    void runQueue();
  }
}

const str = (v: unknown, name: string): string => {
  if (typeof v !== "string") throw new Error(`${name} metin olmalı.`);
  return v;
};

type Handler = (...args: unknown[]) => unknown;
const handlers: Record<string, Handler> = {
  index: (att, item, path, force) =>
    new Promise((done, fail) => {
      const attachmentKey = str(att, "ek");
      if (current?.job.attachmentKey === attachmentKey && !force) return done({ ...index.state(attachmentKey), running: true });
      const dup = queue.find((j) => j.attachmentKey === attachmentKey);
      if (dup) return done({ queued: true });
      queue.push({ attachmentKey, itemKey: str(item, "kaynak"), path: str(path, "yol"), force: force === true, done, fail });
      void runQueue();
    }),
  cancel: (att) => {
    const a = str(att, "ek");
    for (let i = queue.length - 1; i >= 0; i--) if (queue[i]!.attachmentKey === a) queue.splice(i, 1)[0]!.fail(new Error("İptal edildi."));
    if (current?.job.attachmentKey === a) current.abort.abort();
    return true;
  },
  tabakatCheck: async (path, doc, slip) => checkSlip(index, await sha256File(str(path, "dosya")),
    doc as import("../../../kutuphane/belge.js").DocumentInfo, slip as import("../../../kutuphane/belge.js").Fis),
  tabakat: async (item, att, path, names) => {
    if (!Array.isArray(names)) throw new Error("Adlar eksik.");
    const sha = await sha256File(str(path, "dosya"));
    return findBiographies(index, str(item, "kaynak"), str(att, "ek"), sha, names.slice(0, 4).map((n) => str(n, "ad")));
  },
  search: (q, opts) => index.search(str(q, "sorgu"), (opts ?? {}) as { attachmentKey?: string; limit?: number }),
  state: (att) => ({ ...(index.state(str(att, "ek")) ?? {}), running: current?.job.attachmentKey === att, queued: queue.some((j) => j.attachmentKey === att) }),
  queue: () => ({ running: current?.job.attachmentKey ?? null, waiting: queue.length }),
  putOcr: (att, page, text) => {
    if (typeof page !== "number" || page < 1) throw new Error("Geçersiz sayfa.");
    index.putPage(str(att, "ek"), Math.floor(page), str(text, "metin").slice(0, 200_000), "ocr");
    return index.state(att as string);
  },
  pageText: (att, page) => index.pageText(str(att, "ek"), Number(page)),
  forget: (att) => {
    index.forget(str(att, "ek"));
    return true;
  },
  /** Kütüphanede artık olmayan eklerin metnini siler. */
  prune: (keep) => {
    const set = new Set(Array.isArray(keep) ? (keep as string[]) : []);
    let n = 0;
    for (const a of index.attachments()) if (!set.has(a)) {
      index.forget(a);
      n++;
    }
    return n;
  },
  stats: () => index.stats(),
  close: () => {
    current?.abort.abort();
    index.close();
    return true;
  },
};

port.on("message", (e) => {
  const req = e.data;
  void (async () => {
    const res: WorkerResponse = { id: req.id, ok: true };
    try {
      const h = handlers[req.method];
      if (!h) throw new Error(`Bilinmeyen işlem: ${req.method}`);
      res.value = await h(...(Array.isArray(req.args) ? req.args : []));
    } catch (err) {
      res.ok = false;
      res.error = (err as Error).message;
    }
    port.postMessage(res);
  })();
});

port.postMessage({ id: 0, ok: true, value: "hazir" });
