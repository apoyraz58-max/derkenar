// Derlenmiş arayüz + veri işçisi, Chromium ve Node. Electron'un IPC kanalı taklit edilir.
// Önce desktop/app altında npm run derle, ardından node test/otorite-smoke.mjs.
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const dir = mkdtempSync(join(tmpdir(), "kunye-otorite-smoke-"));
const dist = join(import.meta.dirname, "../dist");
const pending = new Map();
let send, seq = 0;
process.parentPort = {
  on(_name, handler) { send = handler; },
  postMessage({ id, ok, value, error }) {
    if (id === 0) return assert.ok(ok, error);
    const req = pending.get(id);
    pending.delete(id);
    if (ok) req.resolve(value);
    else req.reject(new Error(error));
  },
};
process.argv = [process.execPath, "isci.cjs", dir, join(dist, "veri"), join(dir, "cache")];
require(join(dist, "isci.cjs"));
const opened = [];
let searches = 0;
function call(method, ...args) {
  if (method === "openLink") { opened.push(args[0]); return; }
  if (method === "articlePdf") searches++;
  if (method === "appInfo") return { version: "deneme", platform: process.platform };
  if (method === "connectorStatus") return { enabled: false, clients: [] };
  if (method === "cardExport") args = [join(dir, "kart.json")];
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    send({ data: { id, method, args } });
  });
}

const db = new DatabaseSync(join(dir, "kunye.sqlite"));
const browser = await chromium.launch();
try {
  const legacy = { key: "ESKI0001", title: "Yapay eser", dateModified: "2026-12-11" };
  const uid = "019ba001-0000-7000-8000-000000000011";
  db.prepare("INSERT INTO records VALUES (?, 'work', ?, 1, ?, ?, 'test', 0)").run(uid, legacy.key, JSON.stringify(legacy), legacy.dateModified);
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(8000);
  await page.exposeFunction("invoke", call);
  await page.addInitScript(() => { window.kunye = { call: window.invoke, ready() {}, on() {} }; });
  const url = "http://127.0.0.1/index.html";
  await page.route("**/*", (route) => {
    const file = new URL(route.request().url()).pathname.slice(1);
    return ["index.html", "app.css", "arayuz.js", "kunye-mark.svg"].includes(file)
      ? route.fulfill({ path: join(dist, file) }) : route.abort();
  });
  await page.goto(url + "#sekme=yedek");
  const button = page.getByRole("button", { name: "Eski eserleri taşı…" });
  page.once("dialog", (d) => d.dismiss());
  await button.click();
  assert.equal(await call("legacyWorkCount"), 1);
  assert.equal((await call("backups")).length, 0);
  page.once("dialog", (d) => d.accept());
  await button.click();
  await page.getByText(/1 eser taşındı/).waitFor();
  assert.equal(await call("legacyWorkCount"), 0);
  assert.equal((await call("backups")).length, 1);
  const [local] = await call("works");
  assert.match(local.id, /^KE-/);
  const remote = { ...local, title: "Diğer başlık", titles: [{ type: "meshur", value: "Diğer başlık" }] };
  db.prepare("INSERT INTO conflicts(uid, kind, path, local, remote, chosen, at) VALUES (?, 'alan', '', ?, ?, ?, ?)").run(
    uid, JSON.stringify(local), JSON.stringify(remote), JSON.stringify(local), legacy.dateModified);
  await page.goto(url + "?2#sekme=esitleme");
  await page.getByText("Diğer kopya", { exact: true }).click();
  await page.getByText(/Diğer başlık/).waitFor();
  await page.getByRole("button", { name: "Diğer kopya sürümünü kullan" }).click();
  await page.getByText("Açık çakışma yok.").waitFor();
  assert.deepEqual(await call("works"), [remote]);
  await page.getByRole("button", { name: "Şahıs kartı dosyasını kaydet…" }).click();
  await page.getByText(/0 fiş ve 0 nispet kaydedildi/).waitFor();
  assert.deepEqual(JSON.parse(readFileSync(join(dir, "kart.json"), "utf8")), { format: "kunye-sahis-karti", version: 1, claims: [], slips: [] });
  // Yalnız yapay ve çevrimdışı katalog. Sistemde tarayıcı açmak yerine hedefi kaydet.
  await call("setSettings", { onlineCatalog: false });
  const cache = join(dir, "cache", "makale");
  for (const d of ["r", "t"]) mkdirSync(join(cache, d), { recursive: true });
  const fixture = (path, data) => writeFileSync(join(cache, path + ".json"), JSON.stringify(data));
  fixture("meta", { name: "yapay", source: "test", count: 1, per: 2, shards: ["yap", "mak"] });
  fixture("t/yap", { yapay: "0" });
  fixture("t/mak", { makale: "0" });
  fixture("r/0", [["M0", "Örnek|Ali", "Yapay makale", "Deneme", 2020, null, "", "", "", "", "", "10.1234/test", "", "tr", "y", "p:12345"]]);
  await page.goto(url + "?3#sekme=katalog");
  await page.getByLabel("Katalogda ara").fill("Yapay makale");
  await page.locator(".card").filter({ hasText: "Yapay makale" }).getByText("PDF aç").click();
  const pdf = "https://dergipark.org.tr/tr/download/article-file/12345";
  assert.deepEqual(opened, [pdf]);
  assert.equal((await call("overview")).items, 0);
  const old = await call("create", "journalArticle");
  await call("save", { ...old, fields: { title: "Yapay makale", date: "2020", DOI: "10.1234/test" } });
  await page.goto(url + "?4#kayit=" + old.key);
  const access = page.locator(".pdf-access");
  await access.getByText("Kaynağı aç").click();
  assert.equal(opened[1], "https://doi.org/10.1234/test");
  assert.equal(searches, 0);
  await access.getByText("PDF bul").click();
  await access.getByText("PDF aç").click();
  assert.equal(searches, 1);
  assert.equal(opened[2], pdf);
  assert.equal((await call("get", old.key)).attachments?.length ?? 0, 0);
  const book = await call("create", "book");
  await call("save", { ...book, fields: { title: "Yapay kitap", extra: "Kaynak: Künye kitap kataloğu, kayıt no. KTPDENEME0001" } });
  await page.goto(url + "?5#kayit=" + book.key);
  await page.locator(".ed-access code").filter({ hasText: /^KB-.{13}$/ }).waitFor();
  await page.goto(url + "?6#sekme=vefeyat");
  await page.getByLabel("Vefeyât'ta ara").fill("Gazzâlî");
  await page.locator(".card code").filter({ hasText: /^KP-.{13}$/ }).first().waitFor();
  assert.equal(db.prepare("SELECT count(*) AS n FROM records WHERE kind='person'").get().n, 0);
  assert.deepEqual(errors, []);
  console.log("Geçti: iptal, onaylı taşıma, çakışmada diğer sürümü seçme ve şahıs kartı aktarımı. Katalogdan ve eski makaleden PDF erişimi.");
} finally {
  await browser.close();
  db.close();
  await call("close");
}
