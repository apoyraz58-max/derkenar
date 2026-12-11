/**
 * Connector'ın PDF indirmesi (E3.07): yalnız kullanıcı istediğinde, yalnız sayfanın bildirdiği
 * http(s) adresinden. Ana süreçte çalışır; tarayıcının çerezleri ve oturumu gönderilmez, yani
 * erişim duvarı aşılmaz. Sayfa kötü niyetliyse PDF adresi yerel ağı gösterebilir (yönlendirici,
 * yazıcı, iç sunucu): her istekten ve her yönlendirmeden önce ad çözülür, özel, yerel ve ayrılmış
 * adreslere gidilmez. İçerik `%PDF-` ile başlamıyorsa ya da sınırı aşarsa diske yazılmaz.
 */
import { createHash } from "node:crypto";
import { lookup as dnsLookup } from "node:dns/promises";
import { isIP } from "node:net";
import { writeFileSync } from "node:fs";

export type Lookup = (host: string) => Promise<{ address: string }[]>;
const defaultLookup: Lookup = (h) => dnsLookup(h, { all: true });

/** Özel, yerel, bağlantı-yerel, CGNAT, çok noktaya yayın ve ayrılmış IPv4/IPv6 adresleri. */
export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) {
    const [a, b] = ip.split(".").map(Number) as [number, number];
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 192 && b === 0) || (a === 198 && (b === 18 || b === 19)) || a >= 224;
  }
  if (isIP(ip) === 6) {
    const x = ip.toLowerCase();
    const mapped = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/.exec(x);
    if (mapped) return isPrivateAddress(mapped[1]!);
    return x === "::" || x === "::1" || /^f[cd]/.test(x) || /^fe[89ab]/.test(x) || /^ff/.test(x) || /^2001:db8:/.test(x) || /^64:ff9b:/.test(x);
  }
  return true;
}

/** Adres dışarıya mı gidiyor: yalnız http(s), kimlik bilgisi yok, bütün çözülen adresler genel. */
export async function publicTarget(raw: string, lookup: Lookup = defaultLookup): Promise<URL> {
  const u = new URL(raw);
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Yalnız web adresinden indirilir.");
  if (u.username || u.password) throw new Error("Adreste kullanıcı bilgisi var; indirilmez.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (/^localhost$|\.localhost$|\.local$|\.internal$/i.test(host)) throw new Error("Yerel ağ adresinden indirilmez.");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host);
  if (!addrs.length || addrs.some((a) => isPrivateAddress(a.address))) throw new Error("Yerel ağ adresinden indirilmez.");
  return u;
}

export interface DownloadOptions {
  fetchFn?: typeof fetch;
  lookup?: Lookup;
  /** Bayt sınırı (varsayılan 200 MB). */
  maxBytes?: number;
  maxRedirects?: number;
  timeoutMs?: number;
}

export interface Downloaded {
  path: string;
  size: number;
  sha256: string;
  finalUrl: string;
}

/** PDF'yi indirip `dest`'e yazar; PDF değilse ya da sınır aşılırsa hiçbir şey yazmaz. */
export async function downloadPdf(url: string, dest: string, o: DownloadOptions = {}): Promise<Downloaded> {
  const f = o.fetchFn ?? fetch;
  const max = o.maxBytes ?? 200 * 1024 * 1024;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), o.timeoutMs ?? 120_000);
  try {
    let target = await publicTarget(url, o.lookup);
    let res: Response | undefined;
    for (let hop = 0; hop <= (o.maxRedirects ?? 5); hop++) {
      res = await f(target, { redirect: "manual", credentials: "omit", signal: ctl.signal, headers: { Accept: "application/pdf,*/*;q=0.5" } });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        target = await publicTarget(new URL(res.headers.get("location")!, target).href, o.lookup);
        res = undefined;
        continue;
      }
      break;
    }
    if (!res) throw new Error("Çok fazla yönlendirme.");
    if (!res.ok) throw new Error(`İndirilemedi: HTTP ${res.status}`);
    const declared = Number(res.headers.get("content-length") ?? 0);
    if (declared > max) throw new Error("Dosya çok büyük.");
    const reader = res.body?.getReader();
    if (!reader) throw new Error("Boş yanıt.");
    const parts: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) {
        await reader.cancel();
        throw new Error("Dosya çok büyük.");
      }
      parts.push(value);
    }
    const bytes = Buffer.concat(parts);
    // Çoğu PDF baştan "%PDF-" ile başlar; belirtim ilk 1024 bayt içinde olmasına izin verir.
    if (!bytes.subarray(0, 1024).includes("%PDF-")) throw new Error("Sayfanın gösterdiği dosya PDF değil (giriş sayfası ya da erişim duvarı olabilir).");
    writeFileSync(dest, bytes);
    return { path: dest, size, sha256: createHash("sha256").update(bytes).digest("hex"), finalUrl: target.href };
  } finally {
    clearTimeout(timer);
  }
}
