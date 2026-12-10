/**
 * Eklenti tarafı yerel API istemcisi (PROTOTİP, ADR-0005). Yalnız `fetch` ve WebCrypto kullanır:
 * Word eklentisinde (WebView2, WKWebView, tarayıcı) ve testte aynı kod çalışır.
 *
 * Masaüstü uygulaması kurulu ya da açık değilse `discover` null döner ve eklenti hiçbir şey
 * beklemeden kendi IndexedDB kütüphanesiyle çalışmayı sürdürür.
 */
import type { FinishRequest, FinishResponse, HubTransport, StartRequest, StartResponse } from "../veri/uzak-esitleme.js";

export const PORTS = [41760, 41761, 41762, 41763];
const PREFIX = "/kunye/v1";

export interface Pairing {
  base: string;
  token: string;
  client: string;
  scopes: string[];
}

async function hmac(key: string, msg: string): Promise<string> {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(msg)));
  let bin = "";
  for (const b of sig) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

const nonce = () => {
  const r = crypto.getRandomValues(new Uint8Array(24));
  let s = "";
  for (const b of r) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};

export class LocalClient {
  constructor(private f: typeof fetch = fetch, private timeoutMs = 400) {}

  private async req(url: string, init: RequestInit = {}): Promise<Response> {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), this.timeoutMs);
    try {
      return await this.f(url, { ...init, signal: ctl.signal });
    } finally {
      clearTimeout(t);
    }
  }

  /** Masaüstü uygulamasını bilinen portlarda arar; bulamazsa null (kısa zaman aşımıyla). */
  async discover(host = "127.0.0.1", ports = PORTS): Promise<{ base: string; hub: string } | null> {
    const tries = ports.map(async (p) => {
      const base = `http://${host}:${p}${PREFIX}`;
      const r = await this.req(`${base}/merhaba`);
      if (!r.ok) throw new Error(String(r.status));
      const j = (await r.json()) as { uygulama?: string; hub?: string };
      if (j.uygulama !== "Künye Masaüstü" || !j.hub) throw new Error("başka uygulama");
      return { base, hub: j.hub };
    });
    // İlk başarılı yanıt (Promise.any'nin ES2020 karşılığı).
    return new Promise((resolve) => {
      let left = tries.length;
      if (!left) resolve(null);
      for (const t of tries) t.then(resolve, () => { if (--left === 0) resolve(null); });
    });
  }

  /** Kullanıcının masaüstünde gördüğü kodla eşleşir; sunucunun kodu bildiğini doğrular. */
  async pair(base: string, code: string, name = "Word"): Promise<Pairing> {
    const n = nonce();
    const r = await this.req(`${base}/eslesme`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kod: code, istemciAdi: name, nonce: n }) });
    const j = (await r.json()) as { token?: string; kanit?: string; istemci?: string; kapsam?: string[]; hata?: string };
    if (!r.ok || !j.token || !j.kanit) throw new Error(j.hata ?? `eşleştirme başarısız (${r.status})`);
    const expected = await hmac(code.toUpperCase(), n + "|" + j.token);
    if (expected !== j.kanit) throw new Error("Sunucu kanıtı tutmadı: bağlanılan uygulama Künye Masaüstü olmayabilir.");
    return { base, token: j.token, client: j.istemci!, scopes: j.kapsam ?? [] };
  }

  transport(p: Pairing): HubTransport {
    const post = async <T>(path: string, body: unknown): Promise<T> => {
      const r = await this.f(`${p.base}${path}`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${p.token}` }, body: JSON.stringify(body) });
      const j = (await r.json()) as T & { hata?: string };
      if (!r.ok) throw new Error(j.hata ?? String(r.status));
      return j;
    };
    return {
      start: (req: StartRequest) => post<StartResponse>("/esitleme/baslat", req),
      finish: (req: FinishRequest) => post<FinishResponse>("/esitleme/tamamla", req),
      ack: async (session: string, skipped: readonly string[]) => { await post("/esitleme/onay", { session, skipped }); },
    };
  }

  async search(p: Pairing, q: string): Promise<unknown[]> {
    const r = await this.f(`${p.base}/kutuphane/ara?q=${encodeURIComponent(q)}`, { headers: { Authorization: `Bearer ${p.token}` } });
    if (!r.ok) throw new Error(String(r.status));
    return ((await r.json()) as { sonuc: unknown[] }).sonuc;
  }
}
