import { afterEach, describe, expect, it } from "vitest";
import { LocalApi } from "../../desktop/yerel-api/sunucu.js";

const ADDIN = "https://kunye.example.org";
const EXT = `chrome-extension://${"abcdefghijklmnop".repeat(2)}`;
const OTHER_EXT = `chrome-extension://${"ponmlkjihgfedcba".repeat(2)}`;
const WEB = "https://kotu.example.com";
let apis: LocalApi[] = [];
afterEach(async () => { for (const a of apis.splice(0)) await a.close(); });

async function setup(extensionOrigins = true) {
  const seen: unknown[] = [];
  const api = new LocalApi({
    allowedOrigins: [ADDIN],
    extensionOrigins,
    codeSource: () => "ABCD2345",
    search: () => [{ gizli: "kütüphane kaydı" }],
    connector: {
      check: async (c) => { seen.push(["denetle", c]); return { suggestions: [] }; },
      save: async (b) => { seen.push(["kaydet", b]); return { key: "K1", created: true }; },
    },
  });
  apis.push(api);
  const port = await api.listen();
  return { api, seen, base: `http://127.0.0.1:${port}/kunye/v1` };
}

const call = (origin: string, url: string, init: RequestInit = {}) =>
  fetch(url, { ...init, headers: { ...(init.headers as Record<string, string>), Origin: origin, ...(init.body ? { "Content-Type": "application/json" } : {}) } });

async function pair(api: LocalApi, base: string, origin = EXT) {
  api.beginPairing();
  const r = await call(origin, `${base}/eslesme`, { method: "POST", body: JSON.stringify({ kod: "ABCD2345", nonce: "n".repeat(24), istemciAdi: "Künye Connector", kapsam: ["kutuphane:oku", "esitleme", "connector"] }) });
  return { status: r.status, body: (await r.json()) as { token: string; kapsam: string[]; turler: string[] } };
}

describe("Connector köprüsü (yerel API)", () => {
  it("tarayıcı eklentisi yalnız 'connector' kapsamı alır, istese de kütüphaneyi okuyamaz", async () => {
    const { api, base, seen } = await setup();
    const p = await pair(api, base);
    expect(p.status).toBe(200);
    expect(p.body.kapsam).toEqual(["connector"]);
    expect(p.body.turler).toEqual([]);
    const auth = { Authorization: `Bearer ${p.body.token}` };
    expect((await call(EXT, `${base}/kutuphane/ara?q=x`, { headers: auth })).status).toBe(401);
    expect((await call(EXT, `${base}/esitleme/baslat`, { method: "POST", headers: auth, body: "{}" })).status).toBe(404);
    const r = await call(EXT, `${base}/connector/denetle`, { method: "POST", headers: auth, body: JSON.stringify({ item: { title: "x" } }) });
    expect(r.status).toBe(200);
    expect(seen).toEqual([["denetle", { item: { title: "x" } }]]);
  });

  it("jeton yalnız eşleştirildiği eklentiden geçerli; web sayfası köprüye ulaşamaz", async () => {
    const { api, base } = await setup();
    const p = await pair(api, base);
    const auth = { Authorization: `Bearer ${p.body.token}` };
    expect((await call(OTHER_EXT, `${base}/connector/kaydet`, { method: "POST", headers: auth, body: "{}" })).status).toBe(401);
    const web = await call(WEB, `${base}/connector/kaydet`, { method: "POST", headers: auth, body: "{}" });
    expect(web.status).toBe(403);
    expect(web.headers.get("access-control-allow-origin")).toBeNull();
    expect((await call(WEB, `${base}/merhaba`)).status).toBe(403);
    expect((await call(WEB, `${base}/merhaba`, { method: "POST", body: "{}" })).status).toBe(403);
  });

  it("eklenti masaüstünü POST /merhaba ile bulur (Chromium GET'te Origin göndermez)", async () => {
    const { base } = await setup();
    const r = await call(EXT, `${base}/merhaba`, { method: "POST", body: "{}" });
    expect(r.status).toBe(200);
    expect(r.headers.get("access-control-allow-origin")).toBe(EXT);
    expect(await r.json()).toMatchObject({ uygulama: "Künye Masaüstü", connector: true });
    expect((await fetch(`${base}/merhaba`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status).toBe(403);
  });

  it("Word eklentisi 'connector' kapsamı alamaz", async () => {
    const { api, base } = await setup();
    const p = await pair(api, base, ADDIN);
    expect(p.body.kapsam).toEqual(["kutuphane:oku", "esitleme"]);
    const r = await call(ADDIN, `${base}/connector/kaydet`, { method: "POST", headers: { Authorization: `Bearer ${p.body.token}` }, body: "{}" });
    expect(r.status).toBe(401);
  });

  it("köprü eklentilere kapalıyken eklenti origin'i reddedilir", async () => {
    const { api, base } = await setup(false);
    expect((await pair(api, base)).status).toBe(403);
  });

  it("eşleştirme kodu olmadan jeton yok; form gövdesi reddedilir", async () => {
    const { base } = await setup();
    const r = await call(EXT, `${base}/eslesme`, { method: "POST", body: JSON.stringify({ kod: "ABCD2345", nonce: "n".repeat(24) }) });
    expect(r.status).toBe(409);
    const form = await fetch(`${base}/connector/kaydet`, { method: "POST", headers: { Origin: EXT, "Content-Type": "application/x-www-form-urlencoded" }, body: "a=1" });
    expect(form.status).toBe(415);
  });
});
