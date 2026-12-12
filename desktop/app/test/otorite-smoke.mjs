// Derlenmiş arayüz + veri işçisi, Chromium ve Node. Electron'un IPC kanalı taklit edilir.
// Önce desktop/app altında npm run derle, ardından node test/otorite-smoke.mjs.
import { yapayPdf } from "../../../test/masaustu/yapay-pdf.ts";
import assert from "node:assert/strict";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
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
const bundled = join(dir, "veri");
mkdirSync(join(bundled, "vefeyat"), { recursive: true });
for (const name of ["styles", "dia.json"]) cpSync(join(dist, "veri", name), join(bundled, name), { recursive: true });
writeFileSync(join(bundled, "vefeyat/catalog.csv"), [
  readFileSync(join(dist, "veri", "vefeyat", "catalog.csv"), "utf8").trimEnd(),
  "Yapay Fakih;---;---;(1840-1900);---;https://islamansiklopedisi.org.tr/yapay-fakih",
  "Yapay Talebe;---;---;(1870-1930);---;https://islamansiklopedisi.org.tr/yapay-talebe",
].join("\r\n"));
process.argv = [process.execPath, "isci.cjs", dir, bundled, join(dir, "cache")];
require(join(dist, "isci.cjs"));
let textSend;
process.parentPort = {
  on(_name, handler) { textSend = handler; },
  postMessage({ id, ok, value, error }) {
    if (id < 1) return;
    const req = pending.get(id);
    pending.delete(id);
    if (ok) req.resolve(value);
    else req.reject(new Error(error));
  },
};
process.argv = [process.execPath, "metin.cjs", join(dir, "metin"), join(dist, "pdfjs-node")];
require(join(dist, "metin.cjs"));
function textCall(method, ...args) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject });
    textSend({ data: { id, method, args } });
  });
}
async function tabakatSearch(item, att, names) {
  const doc = await call("pdfDocument", item, att);
  const path = await call("attachmentPath", item, att);
  return { doc, ...await textCall("tabakat", item, att, path, names) };
}
async function tabakatCheck(key) {
  const { doc, slip } = await call("tabakatSlip", key);
  return textCall("tabakatCheck", await call("attachmentPath", doc.itemKey, doc.attachmentKey), doc, slip);
}
const opened = [];
let searches = 0;
function call(method, ...args) {
  if (method === "tabakatSearch") return tabakatSearch(...args);
  if (method === "tabakatCheck") return tabakatCheck(...args);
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
  for (const n of [1, 2]) {
    const path = join(dir, "Nusha-" + n + ".pdf");
    writeFileSync(path, yapayPdf({ pages: [{ lines: ["Onsoz"] }, { lines: ["12. Yapay Fakih", "Pasaj " + n] }] }));
    const att = await call("addFile", book.key, path);
    await textCall("index", att.key, book.key, await call("attachmentPath", book.key, att.key));
    await call("pdfSaveDocument", book.key, att.key, { volume: String(n), pageMap: { source: "user", segments: [{ from: 2, style: "arabic", start: n + 10 }] } });
  }
  await page.getByLabel("Vefeyât'ta ara").fill("Yapay");
  const relations = (name) => page.locator(".card").filter({ hasText: name }).getByText("İlmî ilişkiler", { exact: true });
  await relations("Yapay Fakih").click();
  await page.getByLabel("İkinci şahsı ara").fill("Talebe");
  await page.getByText("Şahıs ara", { exact: true }).click();
  await page.getByLabel("İkinci şahıs", { exact: true }).selectOption({ index: 1 });
  const saveRelation = page.getByText("İlişkiyi kaydet");
  await saveRelation.click();
  await page.getByText(/kaynaksız kaydedilemez/).waitFor();
  await page.getByLabel("Kaynak adı").fill("Yapay kaynak");
  await page.getByLabel("Sayfa", { exact: true }).fill("25");
  await page.getByPlaceholder("H. 505 veya M. 1111").fill("M. 1920");
  await saveRelation.click();
  await page.getByText(/ölümünden sonra/).waitFor();
  await page.getByLabel("Kurum", { exact: true }).fill("Yapay medrese");
  await page.getByLabel("Yer", { exact: true }).fill("Yapay şehir");
  await page.getByLabel("Eser (eser okumada zorunlu)").selectOption(local.id);
  await page.getByPlaceholder("H. 505 veya M. 1111").fill("M. 1890?");
  await saveRelation.click();
  await page.getByText("İlişki kaydedildi.").waitFor();
  await relations("Yapay Talebe").click();
  await page.getByText("Yapay kaynak, s. 25").waitFor();
  const openAtlas = () => page.locator(".nav").getByText("Vefeyât Atlası", { exact: true }).click();
  await openAtlas();
  const atlasPane = page.locator(".atlas");
  const view = (name) => atlasPane.getByRole("button", { name, exact: true }).click();
  await atlasPane.getByText(/2 şahıs · 1 kaynaklı ilişki/).waitFor();
  await view("İlişki ağı");
  await atlasPane.locator(".atlas-link").getByText("Yapay Talebe").click();
  await atlasPane.locator(".atlas-link").getByText("Yapay Fakih").waitFor();
  await view("Silsile");
  await atlasPane.getByText("1. basamak").waitFor();
  await atlasPane.getByText("Yapay kaynak, 25").waitFor();
  await view("Kronoloji");
  await atlasPane.getByText(/≈ 1890/).waitFor();
  await view("Yer ve kurum");
  await view("Yapay medrese");
  await atlasPane.getByLabel("Kurum", { exact: true }).evaluate((el) => { if (el.value !== "Yapay medrese") throw Error("Kurum"); });
  await view("Eserler");
  await atlasPane.getByText(/Diğer başlık/).waitFor();
  await view("Belge");
  const tsv = [
    "Sıra|Yer|Bölüm|Metindeki yazım|Şahıs (katalog)|Katalogdaki tarih|Metindeki tarih|Durum|Kimlik kaynağı|Bağlantı",
    "1||||Yapay Fakih|||Uyumlu · Künye atıfında: tarih eklenmez||https://islamansiklopedisi.org.tr/yapay-fakih",
    "2||||Yapay Talebe|||Uyumlu||https://islamansiklopedisi.org.tr/yapay-talebe",
    "3||||İki aday|||Belirsiz||",
  ].join("\n").replaceAll("|", "\t");
  await atlasPane.getByLabel("Şahıs dökümü").fill(tsv);
  await view("Dökümü göster");
  await atlasPane.getByText("Atıf alanında · 1").waitFor();
  await atlasPane.getByText("Yalnız anılan · 1").waitFor();
  await atlasPane.getByText(/kimliği eşleşmeyen 1/).waitFor();
  await page.locator(".tab.active [title=Kapat]").click();
  await openAtlas();
  await atlasPane.getByText(/2 şahıs · 1 kaynaklı ilişki/).waitFor();
  assert.equal(await atlasPane.getByText("Dökümü kaldır").count(), 0);
  await page.locator(".nav").getByText("Vefeyât", { exact: true }).click();
  console.log("Geçti: Atlas silsilesi, yaklaşık tarih, kurum, eser, atıf ve geçici döküm.");
  const count = () => db.prepare("SELECT count(*) AS n FROM meta WHERE k GLOB 'relation:v1:*'").get().n;
  assert.equal(count(), 1);
  page.once("dialog", (d) => d.dismiss());
  await page.getByText("İlişkiyi sil").click();
  assert.equal(count(), 1);
  page.once("dialog", (d) => d.accept());
  await page.getByText("İlişkiyi sil").click();
  await page.getByText("Kayıtlar (0)", { exact: true }).waitFor();
  assert.equal(count(), 0);
  console.log("Geçti: kaynak ve tarih denetimi, iki yönden okuma, silmeyi iptal ve onay.");
  await page.locator(".card").filter({ hasText: "Yapay Fakih" }).getByText("Tabakat").click();
  const choices = page.locator(".tabakat-sources button");
  await choices.nth(0).click();
  await choices.nth(1).click();
  await page.getByText("Başlıkları karşılaştır").click();
  const candidates = page.locator(".tabakat-columns article");
  await candidates.nth(1).waitFor();
  assert.equal(await candidates.count(), 2);
  const candidate = candidates.filter({ hasText: "Pasaj 1" });
  assert.equal(await candidate.getByLabel("Basılı sayfa").inputValue(), "11");
  assert.equal(await candidate.getByLabel("Cilt").inputValue(), "1");
  const confirm = candidate.getByText("Doğrula ve fişe aktar");
  assert.equal(await confirm.isDisabled(), true);
  assert.equal((await call("fisler")).length, 0);
  await candidate.getByRole("checkbox").check();
  await confirm.click();
  await candidate.getByText(/Doğrulandı ve/).waitFor();
  const slips = await call("fisler");
  assert.equal(slips.length, 1);
  assert.equal(slips[0].page, "11");
  assert.equal(slips[0].physicalPage, 2);
  assert.match(slips[0].tags[0], /^KP-/);
  await page.goto(url + "?7#sekme=fisler");
  await page.getByText("Tahkik · pasajı denetle").click();
  await page.getByText(/Pasaj bu PDF sayfasında bulundu.*Basılı sayfa eşlemeyle uyumlu/).waitFor();
  console.log("Geçti: iki yapay PDF, basılı sayfa ve cilt, onay öncesi sıfır fiş, KP ile aktarım ve pasaj tahkiki.");
  assert.deepEqual(errors, []);
  console.log("Geçti: iptal, onaylı taşıma, çakışmada diğer sürümü seçme ve şahıs kartı aktarımı. Katalogdan ve eski makaleden PDF erişimi.");
} finally {
  await browser.close();
  db.close();
  await textCall("close");
  await call("close");
}
