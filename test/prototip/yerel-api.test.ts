import { request } from "node:http";
import { afterEach, describe, expect, it } from "vitest";
import { MemoryStore } from "../../desktop/prototip/veri/esitleme.js";
import { Hub, type SpokeStore, syncWithHub } from "../../desktop/prototip/veri/uzak-esitleme.js";
import { LocalClient } from "../../desktop/prototip/yerel-api/istemci.js";
import { LocalApi } from "../../desktop/prototip/yerel-api/sunucu.js";

const ADDIN = "https://kunye.example.org";
const EVIL = "https://kotu.example.com";
let apis: LocalApi[] = [];
afterEach(async () => { for (const a of apis.splice(0)) await a.close(); });

const item = (title: string) => ({ key: "", itemType: "book", fields: { title }, creators: [], tags: [], collections: [], relations: [], notes: [], dateAdded: "x", dateModified: "x", source: "manual" });

async function setup(code = "ABCD2345") {
  const hubStore = new MemoryStore("masaustu");
  let k = 0, s = 0;
  const hub = new Hub(hubStore, () => `Z${++k}`, () => `oturum-${++s}`);
  const api = new LocalApi({ allowedOrigins: [ADDIN], hub, codeSource: () => code, search: (q) => hubStore.live().filter((e) => JSON.stringify(e.data).includes(q)).map((e) => e.data) });
  apis.push(api);
  const port = await api.listen();
  const base = `http://127.0.0.1:${port}/kunye/v1`;
  return { api, hub, hubStore, port, base };
}

/** Tarayıcının yaptığı gibi Origin ekleyen fetch. */
const browserFetch = (origin: string): typeof fetch => (input, init = {}) => fetch(input, { ...init, headers: { ...(init.headers as Record<string, string>), Origin: origin } });

/** Ham HTTP isteği: Host ve Origin başlıkları serbestçe verilir (saldırı denemeleri için). */
function raw(port: number, opts: { method?: string; path: string; headers?: Record<string, string>; body?: string }): Promise<{ status: number; headers: Record<string, string | string[] | undefined>; body: string }> {
  return new Promise((resolve, reject) => {
    const r = request({ host: "127.0.0.1", port, method: opts.method ?? "GET", path: opts.path, headers: opts.headers }, (res) => {
      let b = "";
      res.on("data", (c) => (b += c));
      res.on("end", () => resolve({ status: res.statusCode ?? 0, headers: res.headers, body: b }));
    });
    r.on("error", reject);
    if (opts.body) r.write(opts.body);
    r.end();
  });
}

function spoke(m: MemoryStore): SpokeStore {
  return Object.assign(m, {
    hubCursor: (hub: string) => m.cursor(hub).sent,
    setHubCursor: (hub: string, seq: number) => m.setCursor(hub, { sent: seq, received: 0 }),
  });
}

describe("yerel API: bağlantı ve eşleştirme", () => {
  it("masaüstü kapalıyken keşif hızla null döner (eklenti beklemez)", async () => {
    const t = Date.now();
    const found = await new LocalClient(browserFetch(ADDIN), 300).discover("127.0.0.1", [1, 9]);
    expect(found).toBeNull();
    expect(Date.now() - t).toBeLessThan(1500);
  });

  it("keşif, eşleştirme, kanıt doğrulama ve arama", async () => {
    const { api, port, hubStore } = await setup();
    hubStore.put("item", "A1", item("İhyâ"));
    const c = new LocalClient(browserFetch(ADDIN));
    const found = await c.discover("127.0.0.1", [port]);
    expect(found?.hub).toBe("masaustu");
    const code = api.beginPairing();
    const p = await c.pair(found!.base, code.toLowerCase());
    expect(p.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect([...api.clients.values()][0]!.tokenHash).not.toContain(p.token);
    expect(await c.search(p, "İhyâ")).toHaveLength(1);
  });

  it("eşleştirme kodu tek kullanımlıktır, süresi dolar ve 5 yanlış denemede iptal olur", async () => {
    let now = 1_000_000;
    const { hub } = await setup();
    const api = new LocalApi({ allowedOrigins: [ADDIN], hub, codeSource: () => "ABCD2345", now: () => now });
    apis.push(api);
    const port = await api.listen();
    const base = `http://127.0.0.1:${port}/kunye/v1`;
    const c = new LocalClient(browserFetch(ADDIN));
    api.beginPairing();
    for (let i = 0; i < 5; i++) await expect(c.pair(base, "ZZZZ9999")).rejects.toThrow();
    await expect(c.pair(base, "ABCD2345")).rejects.toThrow(/başlatılmadı/);
    api.beginPairing();
    await c.pair(base, "ABCD2345");
    await expect(c.pair(base, "ABCD2345")).rejects.toThrow(/başlatılmadı/);
    api.beginPairing();
    now += 121_000;
    await expect(c.pair(base, "ABCD2345")).rejects.toThrow(/süresi doldu/);
  });

  it("sahte sunucu (kodu bilmeyen) kanıt doğrulamasında yakalanır", async () => {
    const fake: typeof fetch = async () => new Response(JSON.stringify({ token: "x".repeat(43), kanit: "uydurma", istemci: "1" }), { status: 200 });
    await expect(new LocalClient(fake).pair("http://127.0.0.1:1/kunye/v1", "ABCD2345")).rejects.toThrow(/kanıtı tutmadı/);
  });
});

describe("yerel API: yetkisiz erişim engellenir", () => {
  it("izinsiz origin'e CORS izni verilmez, ön denetim ve istek reddedilir", async () => {
    const { port } = await setup();
    const pre = await raw(port, { method: "OPTIONS", path: "/kunye/v1/merhaba", headers: { Host: `127.0.0.1:${port}`, Origin: EVIL, "Access-Control-Request-Method": "GET", "Access-Control-Request-Private-Network": "true" } });
    expect(pre.status).toBe(403);
    expect(pre.headers["access-control-allow-origin"]).toBeUndefined();
    expect(pre.headers["access-control-allow-private-network"]).toBeUndefined();
    const get = await raw(port, { path: "/kunye/v1/merhaba", headers: { Host: `127.0.0.1:${port}`, Origin: EVIL } });
    expect(get.status).toBe(403);
  });

  it("izinli origin'in ön denetimi yerel ağ erişimi başlığını alır", async () => {
    const { port } = await setup();
    const pre = await raw(port, { method: "OPTIONS", path: "/kunye/v1/kutuphane/ara", headers: { Host: `127.0.0.1:${port}`, Origin: ADDIN, "Access-Control-Request-Method": "GET", "Access-Control-Request-Private-Network": "true" } });
    expect(pre.status).toBe(204);
    expect(pre.headers["access-control-allow-origin"]).toBe(ADDIN);
    expect(pre.headers["access-control-allow-private-network"]).toBe("true");
    expect(pre.headers.vary).toBe("Origin");
  });

  it("DNS yeniden bağlama: yabancı Host başlığı reddedilir", async () => {
    const { port } = await setup();
    const r = await raw(port, { path: "/kunye/v1/merhaba", headers: { Host: `kotu.example.com:${port}`, Origin: ADDIN } });
    expect(r.status).toBe(421);
  });

  it("origin'siz istek (tarayıcı dışı araç) ve jetonsuz veri isteği reddedilir", async () => {
    const { port } = await setup();
    expect((await raw(port, { path: "/kunye/v1/merhaba", headers: { Host: `127.0.0.1:${port}` } })).status).toBe(403);
    expect((await raw(port, { path: "/kunye/v1/kutuphane/ara?q=a", headers: { Host: `127.0.0.1:${port}`, Origin: ADDIN } })).status).toBe(401);
  });

  it("form gövdeli basit POST (CSRF) kabul edilmez", async () => {
    const { port, api } = await setup();
    api.beginPairing();
    const r = await raw(port, { method: "POST", path: "/kunye/v1/eslesme", headers: { Host: `127.0.0.1:${port}`, Origin: ADDIN, "Content-Type": "text/plain" }, body: JSON.stringify({ kod: "ABCD2345", nonce: "x".repeat(20) }) });
    expect(r.status).toBe(415);
    expect(api.clients.size).toBe(0);
  });

  it("çalınan jeton başka origin'den kullanılamaz; kapsam dışı işlem ve geri alınmış jeton reddedilir", async () => {
    const { api, port, base } = await setup();
    api.beginPairing();
    const p = await new LocalClient(browserFetch(ADDIN)).pair(base, "ABCD2345");
    const H = { Host: `127.0.0.1:${port}`, Authorization: `Bearer ${p.token}` };
    expect((await raw(port, { path: "/kunye/v1/kutuphane/ara?q=a", headers: { ...H, Origin: ADDIN } })).status).toBe(200);
    expect((await raw(port, { path: "/kunye/v1/kutuphane/ara?q=a", headers: { ...H, Origin: EVIL } })).status).toBe(403);
    // Varsayılan kapsamda yazma yok: "kutuphane:yaz" gerektiren işlem olmasa da kapsam denetimi
    const client = [...api.clients.values()][0]!;
    client.scopes = ["esitleme"];
    expect((await raw(port, { path: "/kunye/v1/kutuphane/ara?q=a", headers: { ...H, Origin: ADDIN } })).status).toBe(401);
    api.revoke(client.id);
    expect((await raw(port, { method: "POST", path: "/kunye/v1/esitleme/baslat", headers: { ...H, Origin: ADDIN, "Content-Type": "application/json" }, body: "{}" })).status).toBe(401);
  });

  it("sunucu yalnız 127.0.0.1'e bağlanır", async () => {
    const { api } = await setup();
    const addr = (api as unknown as { server: { address(): { address: string } } }).server.address();
    expect(addr.address).toBe("127.0.0.1");
  });
});

describe("yerel API üzerinden eşitleme", () => {
  it("eklenti kütüphanesi ile masaüstü HTTP üzerinden iki yönlü eşitlenir; ikinci tur boş", async () => {
    const { api, base, hubStore } = await setup();
    api.beginPairing();
    const c = new LocalClient(browserFetch(ADDIN));
    const p = await c.pair(base, "ABCD2345");
    const word = spoke(new MemoryStore("word-1"));
    (word as unknown as MemoryStore).put("item", "A1", item("Word'de"));
    hubStore.put("item", "B1", item("Masaüstünde"));
    const t = c.transport(p);
    const r1 = await syncWithHub(word, t, "masaustu");
    expect(r1.toClient).toHaveLength(1);
    expect(hubStore.live()).toHaveLength(2);
    expect((word as unknown as MemoryStore).live()).toHaveLength(2);
    const r2 = await syncWithHub(word, t, "masaustu");
    expect(r2.toClient).toEqual([]);
    expect(r2.sent).toBe(0);
  });

  it("onay gelmeden kesilen tur tekrarlandığında veri kaybı ve çift kayıt olmaz", async () => {
    const { api, base, hubStore } = await setup();
    api.beginPairing();
    const c = new LocalClient(browserFetch(ADDIN));
    const p = await c.pair(base, "ABCD2345");
    const m = new MemoryStore("word-1");
    const word = spoke(m);
    const e = m.put("item", "A1", item("İlk"));
    const t = c.transport(p);
    await syncWithHub(word, t, "masaustu");
    m.put("item", "A1", { ...e.data!, fields: { title: "Word düzeltmesi" } });
    hubStore.put("item", "A1", { ...hubStore.get(e.uid)!.data!, fields: { title: "İlk" }, tags: [{ tag: "kelâm" }] }, e.uid);
    const broken = { ...t, ack: async () => { throw new Error("bağlantı koptu"); } };
    await expect(syncWithHub(word, broken, "masaustu")).rejects.toThrow();
    await syncWithHub(word, t, "masaustu");
    const d = hubStore.get(e.uid)!.data!;
    expect(d.fields).toEqual({ title: "Word düzeltmesi" });
    expect(d.tags).toEqual([{ tag: "kelâm" }]);
    expect(m.get(e.uid)!.data).toEqual(d);
    expect(hubStore.live()).toHaveLength(1);
  });

  it("veri kapsamı: istemci izinli olmayan kayıt türünü görmez", async () => {
    const { api, base, hubStore } = await setup();
    api.beginPairing();
    const c = new LocalClient(browserFetch(ADDIN));
    const p = await c.pair(base, "ABCD2345");
    hubStore.put("item", "A1", item("Kaynak"));
    hubStore.put("fis", "F1", { metin: "kişisel araştırma fişi" });
    const m = new MemoryStore("word-1");
    await syncWithHub(spoke(m), c.transport(p), "masaustu");
    expect(m.live().map((e) => e.kind)).toEqual(["item"]);
  });
});
