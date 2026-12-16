/**
 * Gerçek Chromium'da yerel API'nin origin korumasının sınanması: izinli origin'den yüklenen sayfa
 * masaüstü uygulamasıyla konuşabilir; başka bir origin'den (yabancı web sayfası) yüklenen sayfanın
 * isteğini tarayıcı CORS ile engeller, sunucu da reddeder. Çalıştırma:
 *   node desktop/prototip/olcum/calistir.mjs tarayici
 */
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { MemoryStore } from "../../veri/esitleme.js";
import { Hub } from "../../veri/uzak-esitleme.js";
import { LocalApi } from "../../yerel-api/sunucu.js";

// Playwright ortamda genel olarak kurulu; pakete bağımlılık değildir (bkz. bench/lib/playwright.ts).
declare const require: (m: string) => unknown;
interface Pw { launch(): Promise<{ version(): string; newContext(): Promise<{ newPage(): Promise<{ goto(u: string): Promise<unknown>; evaluate<R>(fn: () => R | Promise<R>): Promise<R>; close(): Promise<void> }> }>; close(): Promise<void> }> }
const { chromium } = require("playwright") as { chromium: Pw };

const page = (api: string) => `<!doctype html><meta charset="utf-8"><script>
window.deneme = async () => {
  const out = {};
  try { const r = await fetch("${api}/merhaba"); out.merhaba = r.status; } catch (e) { out.merhaba = "engellendi: " + e.message; }
  try { const r = await fetch("${api}/eslesme", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kod: "ABCD2345", nonce: "n".repeat(20) }) }); out.eslesme = r.status; } catch (e) { out.eslesme = "engellendi: " + e.message; }
  try { const r = await fetch("${api}/eslesme", { method: "POST", mode: "no-cors", headers: { "Content-Type": "text/plain" }, body: JSON.stringify({ kod: "ABCD2345", nonce: "n".repeat(20) }) }); out.noCors = r.type; } catch (e) { out.noCors = "engellendi: " + e.message; }
  return out;
};
</script>`;

async function site(): Promise<{ origin: string; close(): void; setHtml(h: string): void }> {
  let html = "";
  const s = createServer((_q, r) => { r.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }); r.end(html); });
  await new Promise<void>((r) => s.listen(0, "127.0.0.1", r));
  return { origin: `http://127.0.0.1:${(s.address() as AddressInfo).port}`, close: () => s.close(), setHtml: (h) => (html = h) };
}

const good = await site();
const evil = await site();
// Yabancı site farklı origin: localhost adıyla açılır (127.0.0.1 ile aynı makine, başka origin).
const evilOrigin = evil.origin.replace("127.0.0.1", "localhost");
const hub = new Hub(new MemoryStore("masaustu"), () => "Z", () => "o");
const api = new LocalApi({ allowedOrigins: [good.origin], hub, codeSource: () => "ABCD2345" });
const port = await api.listen();
const base = `http://127.0.0.1:${port}/kunye/v1`;
good.setHtml(page(base));
evil.setHtml(page(base));

const browser = await chromium.launch();
const ctx = await browser.newContext();
const results: Record<string, unknown> = {};
for (const [name, url] of [["izinli", good.origin], ["yabanci", evilOrigin]] as const) {
  api.beginPairing();
  const p = await ctx.newPage();
  await p.goto(url + "/");
  results[name] = await p.evaluate(() => (window as unknown as { deneme(): Promise<unknown> }).deneme());
  await p.close();
}
await browser.close();
await api.close();
good.close();
evil.close();
console.log(JSON.stringify({ chromium: browser.version(), results, eslesenIstemci: api.clients.size, reddedilen: api.log.filter((l) => l.event.startsWith("reddedildi")).length, kayit: api.log.map((l) => `${l.event}${l.origin ? " (" + l.origin + ")" : ""}`) }, null, 2));
const ok = (results.izinli as { merhaba: number; eslesme: number }).merhaba === 200 && (results.izinli as { eslesme: number }).eslesme === 200
  && String((results.yabanci as { merhaba: unknown }).merhaba).startsWith("engellendi") && String((results.yabanci as { eslesme: unknown }).eslesme).startsWith("engellendi")
  && api.clients.size === 1;
console.log(ok ? "SONUÇ: yabancı origin engellendi, izinli origin eşleşti." : "SONUÇ: BEKLENMEYEN DAVRANIŞ");
process.exit(ok ? 0 : 1);
