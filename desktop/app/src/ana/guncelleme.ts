/**
 * Güncelleme bildirimi: yayın adresindeki küçük bir JSON (surum.json) okunur. Hiçbir şey kendi
 * kendine indirilmez ya da kurulmaz; kullanıcı onaylarsa kurulum dosyası indirilir, SHA-512 özeti
 * ve boyutu bildirimdekiyle karşılaştırılır, tutmazsa kurulmaz. Kod imzası (Authenticode) ayrıca
 * işletim sistemince denetlenir; bkz. docs/MASAUSTU-DAGITIM.md.
 */
import { createHash } from "node:crypto";

export interface UpdateFile {
  url: string;
  /** base64 SHA-512 (electron-builder'ın latest.yml biçimiyle aynı). */
  sha512: string;
  size: number;
}

export interface UpdateManifest {
  version: string;
  notes?: string;
  /** "win32-x64" gibi platform anahtarı. */
  files: Record<string, UpdateFile>;
}

/** "0.1.0" < "0.1.1" < "0.2.0-rc.1" < "0.2.0". */
export function compareVersions(a: string, b: string): number {
  const parse = (v: string) => {
    const [core, pre] = v.replace(/^v/, "").split("-", 2) as [string, string | undefined];
    return { nums: core.split(".").map((n) => Number.parseInt(n, 10) || 0), pre };
  };
  const x = parse(a), y = parse(b);
  for (let i = 0; i < 3; i++) {
    const d = (x.nums[i] ?? 0) - (y.nums[i] ?? 0);
    if (d) return Math.sign(d);
  }
  if (x.pre === y.pre) return 0;
  if (!x.pre) return 1;
  if (!y.pre) return -1;
  return x.pre.localeCompare(y.pre, "en", { numeric: true });
}

/** Bildirim doğrulanır: yalnız https adresli, özeti ve boyutu olan paketler. */
export function verifyManifest(raw: unknown): UpdateManifest {
  const m = raw as Partial<UpdateManifest>;
  if (!m || typeof m.version !== "string" || !/^\d+\.\d+\.\d+(-[\w.]+)?$/.test(m.version)) throw new Error("Güncelleme bildirimi geçersiz: sürüm yok.");
  const files: Record<string, UpdateFile> = {};
  for (const [k, f] of Object.entries(m.files ?? {})) {
    if (!/^(win32|darwin|linux)-(x64|arm64)$/.test(k)) continue;
    if (!f || typeof f.url !== "string" || !f.url.startsWith("https://") || typeof f.sha512 !== "string" || !/^[A-Za-z0-9+/]{86}==$/.test(f.sha512) || typeof f.size !== "number" || f.size <= 0) continue;
    files[k] = { url: f.url, sha512: f.sha512, size: f.size };
  }
  return { version: m.version, ...(typeof m.notes === "string" ? { notes: m.notes.slice(0, 2000) } : {}), files };
}

/** İndirilen dosya bildirimdeki boyut ve SHA-512 özetiyle birebir tutmalı; tutmazsa hata. */
export function verifyDownload(bytes: Uint8Array, pkg: UpdateFile): void {
  const sha = createHash("sha512").update(bytes).digest("base64");
  if (bytes.length !== pkg.size || sha !== pkg.sha512) throw new Error("İndirilen kurulum dosyası doğrulanamadı (özet ya da boyut tutmuyor); kurulmadı.");
}
