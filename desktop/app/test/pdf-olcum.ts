/**
 * Adım 9A ölçümü (Node, Electron'suz): metin çıkarma ve dizinleme hızı, bellek, tam metin arama
 * gecikmesi ve büyük PDF açılışında okunan bayt. PDF'ler yapaydır. Kullanım:
 *   node desktop/app/test/pdf-olcum.mjs [--json <dosya>]
 * Ölçüm bu makinededir; başka donanımda ayrıca ölçülmelidir.
 */
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { TextIndex } from "../../kutuphane/metin-dizini.js";
import { extractPdf } from "../../kutuphane/pdf-metin.js";
import { yapayKitap } from "../../../test/masaustu/yapay-pdf.js";

type PdfJs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");
const pct = (xs: number[], p: number) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.floor(s.length * p))]!; };
const mb = (b: number) => Math.round((b / 1048576) * 10) / 10;

export async function olc(pdfjs: PdfJs): Promise<Record<string, unknown>> {
  const dir = mkdtempSync(join(tmpdir(), "kunye-olcum-"));
  const out: Record<string, unknown> = { node: process.version, platform: `${process.platform}-${process.arch}` };
  try {
    const idx = new TextIndex(join(dir, "metin.sqlite"));
    const runs: unknown[] = [];
    for (const [i, n] of [300, 1000, 3000].entries()) {
      const path = join(dir, `k${n}.pdf`);
      writeFileSync(path, yapayKitap(n, 40));
      global.gc?.();
      const rss0 = process.memoryUsage().rss;
      let peak = rss0;
      const t = performance.now();
      idx.begin(`ATT${i}`, `ITEM${i}`, String(i).padStart(64, "0"));
      const info = await extractPdf(pdfjs, path, (p) => {
        idx.putPage(`ATT${i}`, p.page, p.text, "metin");
        if (p.page % 50 === 0) peak = Math.max(peak, process.memoryUsage().rss);
      });
      idx.finish(`ATT${i}`, info.pages, info.empty);
      const ms = performance.now() - t;
      runs.push({ sayfa: n, dosyaMB: mb(statSync(path).size), ms: Math.round(ms), sayfaSn: Math.round(n / (ms / 1000)), rssArtisMB: mb(peak - rss0) });
    }
    out.dizinleme = runs;
    out.dizinBoyutuMB = mb(statSync(join(dir, "metin.sqlite")).size);
    const queries = ["ihlâs", "ilim amel", "kelime512", "deneme cümlesi", "fiziksel sayfa 2999", "Satır 33", "kelime9 ilim", "amel üzerine", "yokboylesozcuk", "ihlas"];
    for (const q of queries) idx.search(q, { limit: 300 }); // ısınma
    const lat: number[] = [];
    for (let r = 0; r < 20; r++) for (const q of queries) { const t = performance.now(); idx.search(q, { limit: 300 }); lat.push(performance.now() - t); }
    const one: number[] = [];
    for (let r = 0; r < 20; r++) for (const q of queries) { const t = performance.now(); idx.search(q, { attachmentKey: "ATT2", limit: 500 }); one.push(performance.now() - t); }
    const perQuery: Record<string, number> = {};
    for (const q of queries) { const xs: number[] = []; for (let r = 0; r < 5; r++) { const t = performance.now(); idx.search(q, { limit: 300 }); xs.push(performance.now() - t); } perQuery[q] = +pct(xs, 0.5).toFixed(1); }
    out.sorguBasina = perQuery;
    out.arama = { korpusSayfa: 4300, sorgu: lat.length, p50ms: +pct(lat, 0.5).toFixed(2), p95ms: +pct(lat, 0.95).toFixed(2), tekPdfP50ms: +pct(one, 0.5).toFixed(2), tekPdfP95ms: +pct(one, 0.95).toFixed(2) };

    // Büyük PDF açılışı: parça parça okuma
    const data = yapayKitap(3000, 40);
    let bytes = 0;
    const t0 = performance.now();
    const init = data.slice(0, 65536);
    bytes += init.length;
    const tr = new pdfjs.PDFDataRangeTransport(data.length, init);
    tr.requestDataRange = (b: number, e: number) => { bytes += e - b; setTimeout(() => tr.onDataRange(b, data.slice(b, e)), 0); };
    const pdf = await pdfjs.getDocument({ range: tr, length: data.length, rangeChunkSize: 65536, disableAutoFetch: true, disableStream: true, isEvalSupported: false }).promise;
    await pdf.getPage(1);
    const openMs = performance.now() - t0;
    const afterOpen = bytes;
    await (await pdf.getPage(1500)).getTextContent();
    await (await pdf.getPage(3000)).getTextContent();
    out.parcaliOkuma = { sayfa: 3000, dosyaMB: mb(data.length), acilisMs: Math.round(openMs), acilistaOkunanKB: Math.round(afterOpen / 1024), ucSayfaSonrasiKB: Math.round(bytes / 1024), oran: +(bytes / data.length).toFixed(3) };
    await pdf.destroy();
    idx.close?.();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  return out;
}
