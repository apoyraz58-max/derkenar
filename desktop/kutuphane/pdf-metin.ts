/**
 * PDF'den sayfa sayfa metin çıkarma (Node, pdf.js). Metin işçisinde çalışır; arayüzde ve
 * atıf motorunda (veri işçisi) çalışmaz.
 *
 * Dosya bütünüyle belleğe alınmaz: pdf.js Node'da dosyayı parça parça (Range) okur. Her sayfadan
 * sonra olay döngüsüne dönülür, iş iptal edilebilir. Metni olmayan sayfalar (taranmış) ayrıca
 * bildirilir; OCR isteğe bağlıdır ve ayrı yapılır.
 */
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { pathToFileURL } from "node:url";

type PdfJs = typeof import("pdfjs-dist/legacy/build/pdf.mjs");

export interface ExtractedPage {
  page: number;
  text: string;
}

export interface ExtractInfo {
  pages: number;
  labels: string[] | null;
  /** Metni olmayan (büyük olasılıkla taranmış) sayfalar. */
  empty: number[];
  outline: { title: string; page: number | null; level: number }[];
}

/** Dosyanın SHA-256 özeti, akışla (belleğe almadan). */
export function sha256File(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const h = createHash("sha256");
    createReadStream(path).on("data", (c) => h.update(c)).on("error", reject).on("end", () => resolve(h.digest("hex")));
  });
}

interface TextItemLike {
  str?: string;
  hasEOL?: boolean;
}

/** pdf.js metin öğelerini satırlara dizer; boşlukları sadeleştirir. */
export function joinText(items: readonly TextItemLike[]): string {
  let out = "";
  for (const it of items) {
    if (typeof it.str !== "string") continue;
    out += it.str;
    if (it.hasEOL) out += "\n";
  }
  return out.replace(/[ \t ]+/g, " ").replace(/ *\n */g, "\n").replace(/\n{3,}/g, "\n\n").trim();
}

export async function extractPdf(
  pdfjs: PdfJs,
  path: string,
  onPage: (p: ExtractedPage) => void | Promise<void>,
  opts: { signal?: AbortSignal; standardFontDataUrl?: string; firstPage?: number } = {},
): Promise<ExtractInfo> {
  const task = pdfjs.getDocument({
    url: pathToFileURL(path).href,
    disableAutoFetch: true,
    disableStream: false,
    rangeChunkSize: 65536,
    isEvalSupported: false,
    useSystemFonts: false,
    verbosity: 0,
    ...(opts.standardFontDataUrl ? { standardFontDataUrl: opts.standardFontDataUrl } : {}),
  });
  const doc = await task.promise;
  try {
    const labels = await doc.getPageLabels().catch(() => null);
    const outline = await flattenOutline(doc);
    const empty: number[] = [];
    for (let i = opts.firstPage ?? 1; i <= doc.numPages; i++) {
      if (opts.signal?.aborted) throw new Error("İptal edildi.");
      const page = await doc.getPage(i);
      const tc = await page.getTextContent();
      const text = joinText(tc.items as TextItemLike[]);
      if (!text) empty.push(i);
      await onPage({ page: i, text });
      page.cleanup();
      // Olay döngüsüne dön: iptal ve başka istekler bekletilmesin.
      await new Promise((r) => setImmediate(r));
    }
    return { pages: doc.numPages, labels, empty, outline };
  } finally {
    await doc.destroy();
  }
}

type Doc = Awaited<ReturnType<PdfJs["getDocument"]>["promise"]>;

async function flattenOutline(doc: Doc): Promise<ExtractInfo["outline"]> {
  const out: ExtractInfo["outline"] = [];
  const raw = await doc.getOutline().catch(() => null);
  const walk = async (nodes: typeof raw, level: number) => {
    for (const n of nodes ?? []) {
      if (out.length >= 5000) return;
      let page: number | null = null;
      try {
        const dest = typeof n.dest === "string" ? await doc.getDestination(n.dest) : n.dest;
        if (Array.isArray(dest) && dest[0]) page = (await doc.getPageIndex(dest[0] as never)) + 1;
      } catch {
        page = null;
      }
      out.push({ title: n.title, page, level });
      await walk(n.items as typeof raw, level + 1);
    }
  };
  await walk(raw, 0);
  return out;
}
