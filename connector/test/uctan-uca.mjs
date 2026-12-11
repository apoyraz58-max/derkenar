#!/usr/bin/env node
/**
 * Künye Connector uçtan uca denemesi (AC-E3.07-9): derlenmiş eklenti gerçek Chromium'a yüklenir,
 * derlenmiş Künye Masaüstü gerçek Electron'da açılır, ikisi eşleştirilir; yerel bir sınama
 * sayfasının künyesi okunur, kaydedilir, ikinci kayıtta mükerrer açılmadığı, PDF isteğinin
 * özel adrese gitmediği ve bağlantı kaldırılınca eklentinin yetkisini yitirdiği denetlenir.
 *
 * Otomasyonun yapamadığı iki kullanıcı adımı vardır ve deneme bunları atlar:
 * - Araç çubuğu simgesine tıklamak (activeTab'ı veren hareket): pencere, etkin sekme sınama
 *   sayfasıyken arka plandaki eklenti sekmesinde yeniden yüklenerek açılır.
 * - 127.0.0.1 izin istemi: deneme paketinin manifestinde bu izin (ve sınama sayfasının durduğu
 *   127.0.0.1 için sayfa okuma izni) baştan verilmiştir. Yayımlanan manifest değişmez.
 *
 * Kullanım: npm run build:connector && (cd desktop/app && node derle.mjs) && node connector/test/uctan-uca.mjs
 * Bütün veri yapaydır ya da herkese açık sayfa üstverisidir; kullanıcı verisi yoktur.
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const ROOT = resolve(import.meta.dirname, "../..");
const APP = join(ROOT, "desktop/app");
// Playwright ve Electron masaüstü uygulamasının bağımlılıklarından (CI'da desktop/app'e kurulur).
const require = createRequire(join(APP, "package.json"));
const { _electron, chromium } = require("playwright");

let ok = 0, fail = 0;
const check = (name, cond, info = "") => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? "GEÇTİ " : "KALDI "} ${name}${info ? ` — ${info}` : ""}`);
};
const olcum = {};

// ---------------------------------------------------------------- sınama sayfaları
const esc = (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
const fixture = JSON.parse(readFileSync(join(ROOT, "test/connector/ornek/dergipark-makale.json"), "utf8"));
let base = "";
const page = () => {
  const metas = fixture.metas.map((m) => {
    const content = m.name === "citation_pdf_url" ? `${base}/ek.pdf` : m.content;
    return `<meta ${m.name ? `name="${esc(m.name)}"` : `property="${esc(m.property)}"`} content="${esc(content)}">`;
  });
  return `<!doctype html><html lang="${esc(fixture.lang ?? "tr")}"><head><meta charset="utf-8"><title>${esc(fixture.title)}</title>${metas.join("")}</head><body><h1>Sınama makalesi</h1></body></html>`;
};
const server = createServer((req, res) => {
  if (req.url === "/makale") return res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end(page());
  if (req.url === "/bos") return res.writeHead(200, { "content-type": "text/html; charset=utf-8" }).end("<!doctype html><title>Boş</title><p>Künyesiz sayfa</p>");
  if (req.url === "/ek.pdf") return res.writeHead(200, { "content-type": "application/pdf" }).end("%PDF-1.4\n%%EOF\n");
  res.writeHead(404).end();
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
base = `http://127.0.0.1:${server.address().port}`;

// ---------------------------------------------------------------- deneme paketi
const work = mkdtempSync(join(tmpdir(), "kunye-connector-"));
const ext = join(work, "eklenti");
cpSync(join(ROOT, "connector/dist/chrome"), ext, { recursive: true });
const manifest = JSON.parse(readFileSync(join(ext, "manifest.json"), "utf8"));
writeFileSync(join(ext, "manifest.json"), JSON.stringify({ ...manifest, host_permissions: ["http://127.0.0.1/*"] }));
// Paketlenmemiş eklentinin kimliği klasör yolunun SHA-256'sından türetilir (a–p alfabesi).
const extId = [...createHash("sha256").update(ext).digest("hex").slice(0, 32)].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join("");

// ---------------------------------------------------------------- masaüstü
const xvfb = process.platform === "linux" && !process.env.DISPLAY ? spawn("Xvfb", [":96", "-screen", "0", "1440x900x24", "-nolisten", "tcp"], { stdio: "ignore" }) : null;
if (xvfb) await new Promise((r) => setTimeout(r, 800));
const display = xvfb ? { DISPLAY: ":96" } : {};
const app = await _electron.launch({
  executablePath: require(join(APP, "node_modules", "electron")),
  args: [APP, ...(process.platform === "linux" ? ["--no-sandbox"] : [])],
  env: { ...process.env, ...display, KUNYE_TEST: "1", KUNYE_VERI_KLASORU: join(work, "kullanici") },
});
const win = await app.firstWindow();
await win.waitForFunction(() => globalThis.kunye !== undefined);
const call = (m, ...a) => win.evaluate(([m, a]) => globalThis.kunye.call(m, ...a), [m, a]);

const kapali = await call("connectorStatus");
check("köprü varsayılan kapalı", kapali.enabled === false && kapali.port === null);
const ayar = await call("settings");
await call("setSettings", { ...ayar, connector: true });
const acik = await call("connectorStatus");
check("ayardan açılınca 127.0.0.1'de dinler", acik.enabled === true && typeof acik.port === "number", `port ${acik.port}`);
const merhaba = await (await fetch(`http://127.0.0.1:${acik.port}/kunye/v1/merhaba`, { method: "POST", headers: { Origin: `chrome-extension://${extId}`, "Content-Type": "application/json" }, body: "{}" })).json();
check("merhaba: Künye Masaüstü, connector açık", merhaba.uygulama === "Künye Masaüstü" && merhaba.connector === true);
const once = (await call("status")).items;

// ---------------------------------------------------------------- tarayıcı
const browser = await chromium.launchPersistentContext(join(work, "tarayici"), {
  headless: false,
  acceptDownloads: true,
  env: { ...process.env, ...display },
  args: [`--disable-extensions-except=${ext}`, `--load-extension=${ext}`, "--no-first-run", "--disable-background-networking", "--disable-component-update", "--disable-sync"],
});
const hatalar = [];
const popup = await browser.newPage();
// Eklenti penceresinin bütün ağ istekleri (Chromium'un kendi hizmetleri bu sayfadan gelmez).
const istekler = [];
popup.on("request", (r) => istekler.push(r.url()));
// Beklenen 4xx yanıtlarını (yanlış kod, kaldırılmış jeton) Chromium konsola "Failed to load
// resource" olarak yazar; bunlar ayrıca denetlenir. Sayılan: betik hataları.
const kaynakYanitlari = [];
popup.on("console", (m) => {
  if (m.type() !== "error") return;
  if (m.text().startsWith("Failed to load resource")) kaynakYanitlari.push(m.text().match(/status of (\d+)/)?.[1]);
  else hatalar.push(m.text());
});
popup.on("pageerror", (e) => hatalar.push(e.message));
await popup.goto(`chrome-extension://${extId}/popup.html`);
// Süreler sayfanın içinde ölçülür: pencere sınamada arka plan sekmesindedir ve Chromium orada
// Playwright'ın bekleme döngüsünü yavaşlatır. Hazır = form ya da uyarı ilk göründüğü an.
await popup.addInitScript(() => {
  new MutationObserver((_, mo) => {
    if (!globalThis.__hazir && document.querySelector("#f-title, #icerik .note")) globalThis.__hazir = performance.now();
    if (document.querySelector("#icerik .note.ok")) { globalThis.__denetim = performance.now(); mo.disconnect(); }
  }).observe(document, { subtree: true, childList: true });
});
/** Düğmeye basıp sonuç notu görünene kadar geçen süre (sayfa içinde, MutationObserver ile). */
const tikla = (id, metin) => popup.evaluate(([id, metin]) => new Promise((res, rej) => {
  const t = performance.now();
  const mo = new MutationObserver(() => {
    const n = [...document.querySelectorAll(".note")].find((x) => x.textContent.includes(metin));
    if (n) { mo.disconnect(); res(performance.now() - t); }
  });
  mo.observe(document.body, { subtree: true, childList: true, characterData: true });
  setTimeout(() => rej(new Error(`zaman aşımı: ${metin}`)), 20_000);
  document.getElementById(id).click();
}), [id, metin]);
const makale = await browser.newPage();
await makale.goto(`${base}/makale`);
const ac = async () => {
  await makale.bringToFront();
  await popup.reload();
  await popup.waitForSelector("#f-title, .note", { timeout: 10_000 });
  return Math.round(await popup.evaluate(() => globalThis.__hazir ?? NaN));
};

let ms = await ac();
olcum.pencereEsli = ms;
check("eklenti yüklendi, sayfa künyesi okundu", (await popup.inputValue("#f-title").catch(() => "")).startsWith("An Analysis of the Legal Provisions"), `${ms} ms`);
check("DOI ve dergi alanı dolu", (await popup.inputValue("#f-DOI")) === "10.5152/ilted.2022.2243108" && (await popup.inputValue("#f-publicationTitle")).length > 0);
check("eşleşmeden kaydet düğmesi yok, dosya ve pano var", (await popup.$("#kaydet")) === null && (await popup.$("#dosya")) !== null && (await popup.$("#kopyala")) !== null);
check("eşleşmeden masaüstüne kayıt yok", (await call("status")).items === once);
// Masaüstü yokken künye dosya olarak alınır (Word eklentisi ve masaüstü içe aktarır).
const [indirme] = await Promise.all([popup.waitForEvent("download", { timeout: 10_000 }), popup.click("#dosya")]);
const dosya = JSON.parse(readFileSync(await indirme.path(), "utf8"));
check("'Dosya olarak indir' Künye yedeği verir, künye içinde", dosya.derkenar === 1 && dosya.items?.length === 1 && dosya.items[0].fields.DOI === "10.5152/ilted.2022.2243108", indirme.suggestedFilename());

// Eşleştirme: masaüstü kodu gösterir, kullanıcı eklentiye yazar.
const { code } = await call("connectorPair");
const yanlis = await (async () => {
  await popup.fill("#kod", "AAAAAAAA");
  await popup.click("#esles");
  await popup.waitForFunction(() => document.querySelector("#alt span")?.textContent?.length > 0, null, { timeout: 5000 });
  return popup.textContent("#alt span");
})();
check("yanlış kodla eşleşmez", (await popup.$("#kod")) !== null && yanlis.includes("kod yanlış"), yanlis.trim());
await popup.fill("#kod", code);
await Promise.all([popup.waitForEvent("load"), popup.click("#esles")]);
await popup.waitForSelector("#kaydet", { timeout: 10_000 });
check("doğru kodla eşleşti", (await popup.textContent("#durum")) === "Masaüstüne bağlı");
const durum = await call("connectorStatus");
check("masaüstü eşleşen eklentiyi listeler", durum.clients.length === 1, durum.clients[0]?.name);

// Kullanıcı başlığı düzeltip kaydeder.
await popup.fill("#f-title", "An Analysis of the Legal Provisions of Entering the Mosque for Menstruated Women");
olcum.kaydet = Math.round(await tikla("kaydet", "Kaydedildi"));
check("kaydedildi", (await popup.textContent(".note.ok")).startsWith("Kaydedildi"), `${olcum.kaydet} ms`);
check("masaüstünde tek yeni kayıt", (await call("status")).items === once + 1);
const liste = await call("list", { view: { kind: "all" }, query: "Menstruated" });
const kayit = liste.rows[0];
const tam = kayit ? await call("get", kayit.key) : null;
check("kayıt DOI ve dergiyle geldi", tam?.fields?.DOI === "10.5152/ilted.2022.2243108" && !!tam?.fields?.publicationTitle, tam?.fields?.publicationTitle);

// İkinci açılış: mükerrer uyarısı, ikinci kayıt yeni kayıt açmaz.
ms = await ac();
await popup.waitForSelector(".note.ok", { timeout: 10_000 });
olcum.pencereDenetimli = ms;
olcum.mukerrerUyarisi = Math.round(await popup.evaluate(() => globalThis.__denetim ?? NaN));
check("ikinci açılışta 'zaten var' uyarısı", (await popup.textContent(".note.ok")).includes("zaten var"), `${ms} ms`);
olcum.kaydetMukerrer = Math.round(await tikla("kaydet", "zaten vardı"));
check("ikinci kayıtta mükerrer açılmadı", (await call("status")).items === once + 1);

// PDF isteği: sınama sayfası 127.0.0.1'de olduğundan güvenli indirme reddetmeli; künye kalır.
await ac();
await popup.waitForSelector("#kaydet");
const pdfKutusu = await popup.$("label.choice input[type=checkbox]");
check("PDF seçeneği gösterildi, varsayılan seçili değil", !!pdfKutusu && !(await pdfKutusu.isChecked()));
await pdfKutusu.check();
await popup.click("#kaydet");
await popup.waitForSelector(".note.warn", { timeout: 15_000 });
const pdfNot = await popup.textContent(".note.warn");
check("özel adresteki PDF indirilmedi", pdfNot.startsWith("PDF kaydedilmedi"), pdfNot);
check("PDF reddi kaydı çoğaltmadı", (await call("status")).items === once + 1);

// Künyesiz sayfa: hiçbir şey uydurulmaz.
const bos = await browser.newPage();
await bos.goto(`${base}/bos`);
await bos.bringToFront();
await popup.reload();
await popup.waitForSelector(".note", { timeout: 10_000 });
check("künyesiz sayfada uyarı, form yok", (await popup.$("#f-title")) === null && (await popup.textContent(".note")).includes("bulunamadı"));
await bos.close();

// Bağlantıyı kaldırma: eklenti yetkisini yitirir.
await call("connectorRevoke", durum.clients[0].id);
await ac();
await popup.waitForSelector("#kod", { timeout: 10_000 });
check("bağlantı kaldırılınca eklenti eşleşmeyi unutur", (await popup.textContent("#durum")) === "Masaüstüne bağlı değil");

// Köprü kapatılınca port kapanır.
await call("setSettings", { ...(await call("settings")), connector: false });
const kapandi = await fetch(`http://127.0.0.1:${acik.port}/kunye/v1/merhaba`).then(() => false, () => true);
check("ayar kapatılınca port kapanır", kapandi);
const dis = istekler.filter((u) => !u.startsWith(`chrome-extension://${extId}/`) && !/^http:\/\/127\.0\.0\.1:4176[0-3]\/kunye\/v1\//.test(u) && !u.startsWith("blob:"));
check("eklenti yalnız kendi dosyalarına ve 127.0.0.1 köprüsüne istek attı", istekler.length > 0 && dis.length === 0, dis.slice(0, 3).join(" "));
check("eklenti konsolunda betik hatası yok", hatalar.length === 0, hatalar.join(" | "));
check("konsoldaki ağ yanıtları yalnız beklenen 403 (yanlış kod) ve 401 (kaldırılan jeton)", kaynakYanitlari.every((k) => k === "403" || k === "401"), kaynakYanitlari.join(","));

console.log(`\nÖlçüm (ms): ${JSON.stringify(olcum)}`);
console.log(`${ok} geçti, ${fail} kaldı`);
await browser.close();
await app.close();
server.close();
xvfb?.kill();
process.exit(fail ? 1 : 0);
