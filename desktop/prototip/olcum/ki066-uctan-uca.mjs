/**
 * KI-066 uçtan uca deneme, Chromium'da (gerçek Word DEĞİL): eklentinin deneme kanalı yapısı +
 * paketlenmiş Künye Masaüstü deneme uygulaması (Electron).
 *
 * Eklenti sayfası yayın adresinden (https://apoyraz58-max.github.io/derkenar/deneme/) açılmış
 * gibi sunulur; böylece origin ve "genel ağdan yerel adrese" istek durumu gerçek yayınla aynıdır.
 * Yabancı bir origin'den aynı istek de denenir: masaüstü onu reddetmelidir.
 *
 *   CHANNEL=deneme SHARED_DATA=../ npm run build           # dist/addin: deneme yapısı
 *   (cd desktop/prototip/kabuk/electron && node derle.mjs && node paketle-deneme.mjs)
 *   node desktop/prototip/olcum/ki066-uctan-uca.mjs [yapı klasörü]
 */
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createRequire } from "node:module";
import { extname, join, resolve } from "node:path";
import { FAKE } from "../../../scripts/fakeword.mjs";

const require = createRequire(import.meta.url);
const { chromium, _electron } = require("playwright");
const ROOT = resolve(import.meta.dirname, "../../..");
const dir = resolve(process.argv[2] ?? join(ROOT, "dist/addin"));
const OS = process.platform;
const pkg = join(ROOT, "desktop/prototip/kabuk/electron/paket", `Kunye-Masaustu-Deneme-${OS === "win32" ? "windows" : OS === "darwin" ? "macos" : "linux"}-${process.arch}`);
const exe = OS === "win32" ? join(pkg, "Kunye-Masaustu-Deneme.exe") : OS === "darwin" ? join(pkg, "Kunye-Masaustu-Deneme.app/Contents/MacOS/Electron") : join(pkg, "kunye-masaustu-deneme");
if (!existsSync(exe)) throw new Error(`Paket yok: ${exe}`);
const SITE = "https://apoyraz58-max.github.io/derkenar/deneme/";
const EVIL = "https://kotu.example.com/";
const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".csl": "application/xml", ".xml": "application/xml", ".wasm": "application/wasm", ".mjs": "text/javascript" };

let failed = false;
const check = (ok, msg) => { console.log(`${ok ? "GEÇTİ" : "KALDI"}  ${msg}`); if (!ok) failed = true; };

const xvfb = OS === "linux" && !process.env.DISPLAY ? spawn("Xvfb", [":98", "-screen", "0", "1280x800x24", "-nolisten", "tcp"], { stdio: "ignore" }) : null;
if (xvfb) await new Promise((r) => setTimeout(r, 800));
const env = { ...process.env, ...(xvfb ? { DISPLAY: ":98" } : {}) };
delete env.NODE_OPTIONS;

const app = await _electron.launch({ executablePath: exe, args: OS === "linux" ? ["--no-sandbox"] : [], env });
const browser = await chromium.launch();
try {
  const win = await app.firstWindow();
  await win.waitForSelector("#adres.iyi", { timeout: 15000 });
  check((await win.textContent("#adres")) === "http://127.0.0.1:41760", `masaüstü 127.0.0.1:41760'ta dinliyor (${await win.textContent("#adres")})`);

  const open = async (grant) => {
    const ctx = await browser.newContext();
    // Chromium genel bir sayfadan 127.0.0.1'e isteği "yerel ağ erişimi" izni olmadan göndermez.
    if (grant) await ctx.grantPermissions(["local-network-access"], { origin: new URL(SITE).origin }), await ctx.grantPermissions(["local-network-access"], { origin: new URL(EVIL).origin });
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("https://appsforoffice.microsoft.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: FAKE }));
    await page.route(`${SITE}**`, async (r) => {
      const path = join(dir, new URL(r.request().url()).pathname.slice("/derkenar/deneme/".length));
      try {
        r.fulfill({ body: await readFile(path), contentType: types[extname(path)] ?? "application/octet-stream" });
      } catch {
        r.fulfill({ status: 404, body: "" });
      }
    });
    await page.goto(`${SITE}taskpane.html`);
    await page.click("#tab-aktar");
    // Yönlendirme açıkken Playwright CORS ön denetimlerini kendisi yanıtlar: kapatılır ki
    // 127.0.0.1 istekleri (ön denetim dahil) gerçekten masaüstüne gitsin.
    await page.unrouteAll({ behavior: "wait" });
    return { ctx, page, errors };
  };
  const probe = async (page) => {
    await page.click("#desk-probe");
    await page.waitForSelector("#desk-report:visible", { timeout: 15000 });
    return page.inputValue("#desk-report");
  };
  const requests = async () => (await win.waitForTimeout(700), (await win.textContent("#sayi")).trim());

  // A. İzin yok: istek gönderilmemeli, rapor izni göstermeli.
  const a = await open(false);
  check(await a.page.isVisible("#desk-test"), "deneme bölümü deneme kanalında görünüyor");
  const ra = await probe(a.page);
  check(/127\.0\.0\.1:41760\s+AĞ HATASI/.test(ra) && ra.includes("Sonuç: ULAŞILAMADI"), "izin yokken ulaşılamadı");
  check(/local-network-access=(prompt|denied)/.test(ra), `rapor izin durumunu yazıyor (${/Yerel ağ izni: .*/.exec(ra)?.[0]})`);
  check((await requests()) === "0", "izin yokken masaüstüne hiç istek gelmedi");
  console.log(`\n--- eklenti raporu (izin yok) ---\n${ra}\n`);

  // B. İzin var: bul, eşleş, ara, eşitle.
  const b = await open(true);
  let report = await probe(b.page);
  check(/127\.0\.0\.1:41760\s+YANIT/.test(report), "izinle eklenti masaüstünü buldu");
  if (await b.page.isVisible("#desk-pair")) {
    await win.click("#kod-uret");
    const kod = (await win.textContent("#kod")).trim();
    await b.page.fill("#desk-code", kod);
    await b.page.click("#desk-pair-go");
    await b.page.waitForFunction(() => /Eşitleme:|Eşleştirme: HATA/.test(document.querySelector("#desk-report").value), null, { timeout: 15000 });
    report = await b.page.inputValue("#desk-report");
    check(report.includes("Sonuç: BAŞARILI"), "eşleştirme, arama, yanlış jeton reddi ve eşitleme turu");
    check(/Arama: TAMAM .*3 kayıt/.test(report), "arama üç yapay kaydı döndürdü");
    check(/Eşitleme: TAMAM .*3 kayıt geldi/.test(report), "eşitleme turunda üç yapay kayıt geldi");
    await requests();
    check(/OPTIONS\s+\/kunye\/v1\/eslesme\s+204/.test(await win.textContent("#istekler")), "CORS ön denetimi masaüstüne ulaştı ve kabul edildi");
  }
  console.log(`--- eklenti raporu (izin var) ---\n${report}\n`);

  // C. Yabancı origin, tarayıcı izni olsa bile: masaüstü reddetmeli, yanıt okunamamalı.
  const ev = await b.ctx.newPage();
  await ev.route(`${EVIL}**`, (r) => r.fulfill({ contentType: "text/html", body: "<!doctype html><title>x</title>" }));
  await ev.goto(EVIL);
  await ev.unrouteAll({ behavior: "wait" });
  const evil = await ev.evaluate(async () => {
    const out = {};
    try { out.merhaba = (await fetch("http://127.0.0.1:41760/kunye/v1/merhaba")).status; } catch (e) { out.merhaba = String(e); }
    try { out.eslesme = (await fetch("http://127.0.0.1:41760/kunye/v1/eslesme", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status; } catch (e) { out.eslesme = String(e); }
    return out;
  });
  check(typeof evil.merhaba === "string" && typeof evil.eslesme === "string", `yabancı sayfa yanıt okuyamadı (${JSON.stringify(evil)})`);
  await requests();
  const log = await win.textContent("#istekler");
  check(/403\s+origin: https:\/\/kotu\.example\.com/.test(log), "masaüstü yabancı origin'i 403 ile reddetti");
  check(!/eşleştirildi\s+https:\/\/kotu/.test(await win.textContent("#olaylar")), "yabancı origin eşleşemedi");
  console.log(`--- masaüstü istek kaydı ---\n${log}\n`);
  const errors = [...a.errors, ...b.errors];
  check(errors.length === 0, `sayfa hatası yok${errors.length ? `: ${errors.join("; ")}` : ""}`);
} finally {
  await browser.close();
  await app.close();
  xvfb?.kill();
}
process.exit(failed ? 1 : 0);
