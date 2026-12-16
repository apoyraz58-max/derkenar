/**
 * kunye:// adresi: arayüz ve ek dosyaları tek bir güvenli kökenden sunulur.
 *
 *  - kunye://app/<dosya>         derlenmiş arayüz dosyaları (yalnız izinli klasörler; veri yok)
 *  - kunye://app/ek/<ek anahtarı> kütüphanedeki ek dosyası, Range istekleriyle parça parça.
 *
 * Büyük PDF'ler belleğe alınmaz: okuyucu yalnız istediği bayt aralığını ister (HTTP 206). Ek
 * dosyası salt okunur açılır; Künye özgün dosyayı değiştirmez. Yol, ek anahtarından kurulur ve
 * ekler klasörünün dışına çıkamaz.
 */
import { createReadStream, existsSync, readdirSync, statSync } from "node:fs";
import { extname, join, resolve, sep } from "node:path";
import { Readable } from "node:stream";

export const SCHEME = "kunye";
export const ORIGIN = "kunye://app";

const TYPES: Record<string, string> = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json", ".wasm": "application/wasm", ".png": "image/png", ".svg": "image/svg+xml",
  ".bcmap": "application/octet-stream", ".pfb": "application/octet-stream", ".ttf": "font/ttf", ".gz": "application/gzip", ".pdf": "application/pdf",
};

/** Arayüzün yükleyebileceği klasörler (dist/ altında). `veri/` (katalog, stiller) sunulmaz. */
const PUBLIC_DIRS = new Set(["", "pdfjs", "pdfjs/cmaps", "pdfjs/standard_fonts", "ocr", "ocr/tessdata"]);

const notFound = () => new Response("Bulunamadı", { status: 404 });

/** "bytes=a-b" başlığını çözer; geçersizse null (bütün dosya gönderilir). */
export function parseRange(header: string | null, size: number): { start: number; end: number } | null | "invalid" {
  if (!header) return null;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m || (!m[1] && !m[2])) return "invalid";
  let start: number, end: number;
  if (!m[1]) {
    const n = Number(m[2]);
    start = Math.max(0, size - n);
    end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  }
  if (start > end || start >= size) return "invalid";
  return { start, end };
}

function fileResponse(path: string, request: Request): Response {
  const size = statSync(path).size;
  const type = TYPES[extname(path).toLowerCase()] ?? "application/octet-stream";
  const base = { "Content-Type": type, "Accept-Ranges": "bytes", "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };
  const range = parseRange(request.headers.get("Range"), size);
  if (range === "invalid") return new Response(null, { status: 416, headers: { ...base, "Content-Range": `bytes */${size}` } });
  if (request.method === "HEAD") return new Response(null, { status: 200, headers: { ...base, "Content-Length": String(size) } });
  if (!range) return new Response(Readable.toWeb(createReadStream(path)) as ReadableStream, { status: 200, headers: { ...base, "Content-Length": String(size) } });
  const { start, end } = range;
  return new Response(Readable.toWeb(createReadStream(path, { start, end })) as ReadableStream, {
    status: 206,
    headers: { ...base, "Content-Length": String(end - start + 1), "Content-Range": `bytes ${start}-${end}/${size}` },
  });
}

/** Ek anahtarından dosya yolu: ekler/<anahtar>/<tek dosya>. */
export function attachmentFile(fileDir: string, attKey: string): string | null {
  if (!/^[A-Za-z0-9_-]{1,40}$/.test(attKey)) return null;
  const dir = resolve(fileDir, attKey);
  if (!dir.startsWith(resolve(fileDir) + sep) || !existsSync(dir)) return null;
  const f = readdirSync(dir).find((n) => !n.startsWith("."));
  return f ? join(dir, f) : null;
}

export function handler(distDir: string, fileDir: string) {
  return (request: Request): Response => {
    try {
      const url = new URL(request.url);
      if (url.host !== "app") return notFound();
      if (request.method !== "GET" && request.method !== "HEAD") return new Response(null, { status: 405 });
      const path = decodeURIComponent(url.pathname).replace(/^\/+/, "");
      if (path.startsWith("ek/")) {
        const f = attachmentFile(fileDir, path.slice(3));
        return f ? fileResponse(f, request) : notFound();
      }
      if (path.includes("..") || path.includes("\\")) return notFound();
      const dir = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : "";
      if (!PUBLIC_DIRS.has(dir)) return notFound();
      const full = resolve(distDir, path || "index.html");
      if (!full.startsWith(resolve(distDir) + sep) || !existsSync(full) || !statSync(full).isFile()) return notFound();
      return fileResponse(full, request);
    } catch {
      return new Response("Hata", { status: 500 });
    }
  };
}
