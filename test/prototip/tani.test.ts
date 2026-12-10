import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, describe, expect, it } from "vitest";
import { MemoryStore } from "../../desktop/prototip/veri/esitleme.js";
import { Hub } from "../../desktop/prototip/veri/uzak-esitleme.js";
import { type RequestRecord, LocalApi } from "../../desktop/prototip/yerel-api/sunucu.js";
import { bulunan, type DenemeSonucu, eslestirVeDene, rapor, sonuc, yokla } from "../../desktop/prototip/yerel-api/tani.js";

const ADDIN = "https://kunye.example.org";
const closers: (() => Promise<void>)[] = [];
afterEach(async () => { for (const c of closers.splice(0)) await c(); });

const item = (title: string) => ({ key: "", itemType: "book", fields: { title }, creators: [], tags: [], collections: [], relations: [], notes: [], dateAdded: "x", dateModified: "x", source: "manual" });
const browserFetch = (origin: string): typeof fetch => (input, init = {}) => fetch(input, { ...init, headers: { ...(init.headers as Record<string, string>), Origin: origin } });

async function desktop(code = "ABCD2345") {
  const store = new MemoryStore("masaustu-deneme");
  for (const [k, t] of [["D1", "Deneme bir"], ["D2", "Deneme iki"], ["D3", "Deneme üç"]] as const) store.put("item", k, item(t));
  let k = 0, s = 0;
  const hub = new Hub(store, () => `Z${++k}`, () => `oturum-${++s}`);
  const records: RequestRecord[] = [];
  const api = new LocalApi({
    allowedOrigins: [ADDIN], hub, codeSource: () => code, onRequest: (r) => records.push(r),
    search: (q) => store.live().filter((e) => JSON.stringify(e.data).toLowerCase().includes(q)).map((e) => e.data),
  });
  const port = await api.listen();
  closers.push(() => api.close());
  return { api, port, records };
}

async function server(handler: Parameters<typeof createServer>[1]): Promise<number> {
  const srv: Server = createServer(handler);
  await new Promise<void>((r) => srv.listen(0, "127.0.0.1", r));
  closers.push(() => new Promise((r) => { srv.closeAllConnections(); srv.close(() => r()); }));
  return (srv.address() as AddressInfo).port;
}

const ortam = { origin: ADDIN, guvenliBaglam: true, tarayici: "test", zaman: "2026-12-10T00:00:00Z" };

describe("KI-066 tanı: yoklama", () => {
  it("masaüstü yanıtı, kapalı port, başka uygulama, HTTP hatası ve zaman aşımı ayrılır", async () => {
    const { port } = await desktop();
    const other = await server((_q, res) => { res.writeHead(200, { "Content-Type": "application/json" }); res.end(JSON.stringify({ uygulama: "başka" })); });
    const err = await server((_q, res) => { res.writeHead(500); res.end("x"); });
    const hang = await server(() => { /* hiç yanıt vermez */ });
    const closed = await server((_q, res) => res.end());
    await closers.pop()!(); // kapat: bağlantı reddi

    const y = await yokla(browserFetch(ADDIN), { hosts: ["127.0.0.1"], ports: [port, other, err, hang, closed], timeoutMs: 400 });
    expect(y.map((x) => x.durum)).toEqual(["yanit", "baska-uygulama", "http-500", "zaman-asimi", "ag-hatasi"]);
    expect(y[0]!.hub).toBe("masaustu-deneme");
    expect(bulunan(y)).toBe(`http://127.0.0.1:${port}/kunye/v1`);
  });

  it("CSP'nin engellediği adres ayrı sınıflanır", async () => {
    const y = await yokla(() => Promise.reject(new TypeError("Failed to fetch")), { hosts: ["127.0.0.1"], ports: [41760], cspBlocked: (u) => u.startsWith("http://127.0.0.1:41760") });
    expect(y[0]!.durum).toBe("csp");
  });

  it("izinsiz origin yanıt alamaz; yoklama bunu HTTP 403 görür ve masaüstü kaydeder", async () => {
    const { port, records } = await desktop();
    const y = await yokla(browserFetch("https://kotu.example.com"), { hosts: ["127.0.0.1"], ports: [port] });
    expect(y[0]!.durum).toBe("http-403");
    expect(bulunan(y)).toBeUndefined();
    expect(records.at(-1)).toMatchObject({ method: "GET", path: "/kunye/v1/merhaba", origin: "https://kotu.example.com", status: 403 });
  });
});

describe("KI-066 tanı: eşleştirme ve sonrası", () => {
  it("doğru kodla eşleşir, arar, yanlış jetonu reddettirir ve tam eşitleme turu yapar", async () => {
    const { api, port } = await desktop();
    api.beginPairing();
    const base = `http://127.0.0.1:${port}/kunye/v1`;
    const r = await eslestirVeDene(browserFetch(ADDIN), base, " abcd2345 ");
    expect(r.eslesme).toMatchObject({ durum: "tamam" });
    expect(r.arama?.ayrinti).toContain("3 kayıt");
    expect(r.yetkisiz).toMatchObject({ durum: "tamam" });
    expect(r.esitleme?.ayrinti).toContain("3 kayıt geldi");
    const s: DenemeSonucu = { ortam, yoklamalar: [{ host: "127.0.0.1", port, durum: "yanit", ms: 1 }], cspIhlalleri: [], ...r };
    expect(sonuc(s)).toMatch(/^BAŞARILI/);
    expect(rapor(s)).toContain("Eşitleme: TAMAM");
  });

  it("yanlış kodda eşleşmez ve sonraki adımları denemez", async () => {
    const { api, port } = await desktop();
    api.beginPairing();
    const r = await eslestirVeDene(browserFetch(ADDIN), `http://127.0.0.1:${port}/kunye/v1`, "ZZZZ9999");
    expect(r.eslesme).toMatchObject({ durum: "hata" });
    expect(r.eslesme!.ayrinti).toContain("kod yanlış");
    expect(r.arama).toBeUndefined();
    expect(sonuc({ ortam, yoklamalar: [{ host: "127.0.0.1", port, durum: "yanit", ms: 1 }], cspIhlalleri: [], ...r })).toMatch(/^KISMEN: ulaşıldı ama eşleşilemedi/);
  });

  it("kod üretilmeden eşleşme istenirse açıklayıcı hata", async () => {
    const { port } = await desktop();
    const r = await eslestirVeDene(browserFetch(ADDIN), `http://127.0.0.1:${port}/kunye/v1`, "ABCD2345");
    expect(r.eslesme!.ayrinti).toContain("eşleştirme başlatılmadı");
  });
});

describe("KI-066 tanı: rapor", () => {
  it("ulaşılamayınca izin reddini ayrıca söyler ve kullanıcı verisi içermez", () => {
    const s: DenemeSonucu = {
      ortam: { ...ortam, office: { host: "Word", platform: "PC", version: "16.0.1" }, yerelAgIzni: { "local-network-access": "denied" } },
      yoklamalar: [{ host: "127.0.0.1", port: 41760, durum: "ag-hatasi", ms: 3, ayrinti: "TypeError: Failed to fetch" }],
      cspIhlalleri: [],
    };
    const t = rapor(s);
    expect(t).toContain("Office: Word / PC / 16.0.1");
    expect(t).toContain("local-network-access=denied");
    expect(sonuc(s)).toContain("yerel ağ iznini reddediyor");
    expect(t).not.toMatch(/token|jeton:|Bearer/i);
  });
});
