/**
 * Connector'ın PDF indirmesi (E3.07): yalnız kullanıcı istediğinde, yalnız sayfanın bildirdiği
 * http(s) adresinden. Ana süreçte çalışır; tarayıcının çerezleri ve oturumu gönderilmez, yani
 * erişim duvarı aşılmaz. Sayfa kötü niyetliyse PDF adresi yerel ağı gösterebilir (yönlendirici,
 * yazıcı, iç sunucu): her istekten ve her yönlendirmeden önce ad çözülür, özel, yerel ve ayrılmış
 * adreslere gidilmez; bağlantı denetlenen IP'ye açılır (ad ikinci kez çözülmez). İçerik `%PDF-`
 * ile başlamıyorsa ya da sınırı aşarsa diske yazılmaz.
 */
import { createHash } from "node:crypto";
import { lookup as dnsLookup } from "node:dns/promises";
import { writeFileSync } from "node:fs";
import { request as httpRequest } from "node:http";
import { request as httpsRequest } from "node:https";
import { isIP, type LookupFunction } from "node:net";
import { Readable } from "node:stream";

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

/** Denetlenmiş hedef: adres ve bağlanılacak (genel olduğu doğrulanmış) IP. */
export interface Target {
  url: URL;
  address: string;
}

async function resolveTarget(raw: string, lookup: Lookup): Promise<Target> {
  const u = new URL(raw);
  if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Yalnız web adresinden indirilir.");
  if (u.username || u.password) throw new Error("Adreste kullanıcı bilgisi var; indirilmez.");
  const host = u.hostname.replace(/^\[|\]$/g, "");
  if (/^localhost$|\.localhost$|\.local$|\.internal$/i.test(host)) throw new Error("Yerel ağ adresinden indirilmez.");
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host);
  if (!addrs.length || addrs.some((a) => isPrivateAddress(a.address))) throw new Error("Yerel ağ adresinden indirilmez.");
  return { url: u, address: addrs[0]!.address };
}

/** Adres dışarıya mı gidiyor: yalnız http(s), kimlik bilgisi yok, bütün çözülen adresler genel. */
export async function publicTarget(raw: string, lookup: Lookup = defaultLookup): Promise<URL> {
  return (await resolveTarget(raw, lookup)).url;
}

/**
 * Bağlantıyı yalnız denetlenmiş IP'ye açar (ad yeniden çözülmez: DNS yeniden bağlama ile denetim
 * atlatılamaz). TLS'te sunucu adı ve sertifika denetimi özgün ada göre yapılır.
 */
export function pinnedFetch(t: Target, init: { signal: AbortSignal; headers: Record<string, string> }): Promise<Response> {
  const family = isIP(t.address) === 6 ? 6 : 4;
  const req = t.url.protocol === "https:" ? httpsRequest : httpRequest;
  return new Promise((resolve, reject) => {
    const r = req(t.url, {
      method: "GET", headers: init.headers, signal: init.signal, agent: false,
      lookup: ((_h: string, opts: { all?: boolean }, cb: (err: Error | null, a: unknown, f?: number) => void) =>
        opts?.all ? cb(null, [{ address: t.address, family }]) : cb(null, t.address, family)) as unknown as LookupFunction,
    }, (res) => {
      const headers = new Headers();
      for (const [k, v] of Object.entries(res.headers)) if (v !== undefined) headers.set(k, Array.isArray(v) ? v.join(", ") : v);
      const status = res.statusCode ?? 0;
      const body = status === 204 || status === 304 ? null : (Readable.toWeb(res) as ReadableStream<Uint8Array>);
      resolve(new Response(body, { status: status < 200 || status > 599 ? 502 : status, headers }));
    });
    r.on("error", reject);
    r.end();
  });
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
  const lookup = o.lookup ?? defaultLookup;
  // Sınamalarda fetchFn verilir; gerçekte bağlantı denetlenen IP'ye sabitlenir.
  const get = (t: Target, signal: AbortSignal, headers: Record<string, string>) =>
    o.fetchFn ? o.fetchFn(t.url, { redirect: "manual", credentials: "omit", signal, headers }) : pinnedFetch(t, { signal, headers });
  const max = o.maxBytes ?? 200 * 1024 * 1024;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), o.timeoutMs ?? 120_000);
  try {
    let target = await resolveTarget(url, lookup);
    let res: Response | undefined;
    for (let hop = 0; hop <= (o.maxRedirects ?? 5); hop++) {
      res = await get(target, ctl.signal, { Accept: "application/pdf,*/*;q=0.5" });
      if (res.status >= 300 && res.status < 400 && res.headers.get("location")) {
        target = await resolveTarget(new URL(res.headers.get("location")!, target.url).href, lookup);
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
    return { path: dest, size, sha256: createHash("sha256").update(bytes).digest("hex"), finalUrl: target.url.href };
  } finally {
    clearTimeout(timer);
  }
}
