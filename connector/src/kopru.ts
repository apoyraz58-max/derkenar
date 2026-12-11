/**
 * Masaüstü köprüsü istemcisi. Yalnız 127.0.0.1'deki Künye Masaüstü'yle konuşur; başka hiçbir
 * sunucuya istek yoktur. Jeton yalnız bu eklentinin deposunda (chrome.storage.local) durur.
 */
export const PORTS = [41760, 41761, 41762, 41763];
const PREFIX = "/kunye/v1";

export interface Link {
  base: string;
  token: string;
}

async function timed(url: string, init: RequestInit = {}, ms = 800): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: ctl.signal, credentials: "omit", cache: "no-store" });
  } finally {
    clearTimeout(t);
  }
}

/** Açık Künye Masaüstü'nü bulur (köprü açık olmalı). */
export async function discover(): Promise<string | null> {
  for (const p of PORTS) {
    const base = `http://127.0.0.1:${p}${PREFIX}`;
    try {
      // POST: Chromium eklentinin GET isteğine Origin eklemez, köprü de origin'siz isteği reddeder.
      const r = await timed(`${base}/merhaba`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" }, 500);
      if (!r.ok) continue;
      const j = (await r.json()) as { uygulama?: string; connector?: boolean };
      if (j.uygulama === "Künye Masaüstü" && j.connector) return base;
    } catch {
      // kapalı port
    }
  }
  return null;
}

function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function hmac(key: string, msg: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg))));
}

/** Masaüstünün gösterdiği kodla eşleşir; masaüstünün kodu bildiğini (sahte sunucu olmadığını) doğrular. */
export async function pair(base: string, code: string): Promise<Link> {
  const nonce = b64url(crypto.getRandomValues(new Uint8Array(24)));
  const r = await timed(`${base}/eslesme`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kod: code.trim().toUpperCase(), nonce, istemciAdi: "Künye Connector", kapsam: ["connector"] }) }, 5000);
  const j = (await r.json()) as { token?: string; kanit?: string; hata?: string };
  if (!r.ok || !j.token || !j.kanit) throw new Error(j.hata ?? `Eşleştirme başarısız (${r.status}).`);
  if ((await hmac(code.trim().toUpperCase(), `${nonce}|${j.token}`)) !== j.kanit) throw new Error("Bağlanılan uygulama Künye Masaüstü olarak doğrulanamadı.");
  return { base, token: j.token };
}

export async function post<T>(link: Link, path: string, body: unknown, ms = 30_000): Promise<T> {
  const r = await timed(`${link.base}${path}`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${link.token}` }, body: JSON.stringify(body) }, ms);
  const j = (await r.json()) as T & { hata?: string };
  if (r.status === 401) throw Object.assign(new Error("Masaüstü bu eklentiyi tanımıyor: yeniden eşleştirin."), { unpaired: true });
  if (!r.ok) throw new Error(j.hata ?? `Masaüstü hata verdi (${r.status}).`);
  return j;
}
