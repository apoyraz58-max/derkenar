/**
 * Görünmez OCR penceresi (Adım 9A): PDF sayfasını pdf.js ile çizer, tesseract.js ile tanır,
 * metni sayfa sayfa ana sürece bildirir. Bütün bileşenler ve dil verisi (tur, ara, eng)
 * uygulamayla gelir; ağ kullanılmaz. PDF parça parça (Range) okunur. Sonuç yalnız tam metin
 * dizinine girer; PDF dosyasına yazılmaz, atıf motoruna dokunmaz.
 */
import type { PDFDocumentProxy } from "pdfjs-dist";

type PdfJs = typeof import("pdfjs-dist");
interface Job { id: number; url: string; pages: number[]; lang: string }
interface TWorker {
  recognize(img: HTMLCanvasElement): Promise<{ data: { text: string; confidence: number } }>;
  setParameters(p: Record<string, string>): Promise<unknown>;
  terminate(): Promise<unknown>;
}
declare global {
  interface Window {
    kunyeOcr: { onJob(fn: (j: Job) => void): void; send(m: unknown): void };
    Tesseract?: { createWorker(langs: string[], oem: number, opts: object): Promise<TWorker> };
  }
}

const base = new URL("./", location.href).href;
const send = (m: Record<string, unknown>) => window.kunyeOcr.send(m);

function loadScript(src: string): Promise<void> {
  return new Promise((ok, fail) => {
    const s = document.createElement("script");
    s.src = src;
    s.onload = () => ok();
    s.onerror = () => fail(new Error("Metin tanıma bileşeni yüklenemedi."));
    document.head.append(s);
  });
}

async function openPdf(m: PdfJs, url: string): Promise<PDFDocumentProxy> {
  const head = await fetch(url, { method: "HEAD" });
  const size = Number(head.headers.get("content-length") ?? 0);
  const first = new Uint8Array(await (await fetch(url, { headers: { Range: `bytes=0-${Math.min(size, 65536) - 1}` } })).arrayBuffer());
  const t = new m.PDFDataRangeTransport(size, first);
  t.requestDataRange = (b: number, e: number) => {
    void fetch(url, { headers: { Range: `bytes=${b}-${e - 1}` } }).then((r) => r.arrayBuffer()).then((x) => t.onDataRange(b, new Uint8Array(x)));
  };
  const pj = new URL("../pdfjs/", base).href;
  return m.getDocument({ range: t, length: size, rangeChunkSize: 65536, disableAutoFetch: true, disableStream: true, isEvalSupported: false, cMapUrl: pj + "cmaps/", cMapPacked: true, standardFontDataUrl: pj + "standard_fonts/" }).promise;
}

async function run(job: Job): Promise<void> {
  const t0 = performance.now();
  const m = (await import(new URL("../pdfjs/pdf.min.mjs", base).href)) as PdfJs;
  m.GlobalWorkerOptions.workerSrc = new URL("../pdfjs/pdf.worker.min.mjs", base).href;
  if (!window.Tesseract) await loadScript(base + "tesseract.min.js");
  const langs = job.lang.split("+");
  const w = await window.Tesseract!.createWorker(langs, 1, {
    workerPath: base + "worker.min.js", corePath: base, langPath: base + "tessdata", gzip: true, workerBlobURL: false, cacheMethod: "none",
  });
  await w.setParameters({ tessedit_pageseg_mode: "3", preserve_interword_spaces: "1" });
  const pdf = await openPdf(m, job.url);
  let done = 0;
  try {
    for (const n of job.pages) {
      if (n < 1 || n > pdf.numPages) continue;
      const page = await pdf.getPage(n);
      const v1 = page.getViewport({ scale: 1 });
      // ~300 dpi, en uzun kenar 3000 piksel; gri tonlama tanımayı kolaylaştırır.
      const scale = Math.min(300 / 72, 3000 / Math.max(v1.width, v1.height));
      const vp = page.getViewport({ scale });
      const c = document.createElement("canvas");
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      const g = c.getContext("2d", { willReadFrequently: true })!;
      await page.render({ canvasContext: g, viewport: vp }).promise;
      page.cleanup();
      const { data } = await w.recognize(c);
      c.width = 0;
      c.height = 0;
      done++;
      send({ id: job.id, type: "sayfa", page: n, text: data.text.trim(), confidence: Math.round(data.confidence), done, total: job.pages.length });
    }
  } finally {
    await w.terminate().catch(() => undefined);
    await pdf.destroy().catch(() => undefined);
  }
  send({ id: job.id, type: "bitti", pages: done, ms: Math.round(performance.now() - t0) });
}

window.kunyeOcr.onJob((job) => {
  void run(job).catch((e: Error) => send({ id: job.id, type: "hata", error: e.message }));
});
send({ type: "hazir" });
