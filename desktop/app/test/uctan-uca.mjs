#!/usr/bin/env node
/**
 * Künye Masaüstü uçtan uca denemesi: derlenmiş uygulama (dist/) gerçek Electron'da açılır,
 * arayüz Playwright ile kullanılır. Dosya pencereleri yerine KUNYE_TEST_YOLLAR ile verilen
 * yollar kullanılır (yalnız KUNYE_TEST=1). Bütün veri yapaydır; kullanıcı verisi yoktur.
 *
 * Kullanım: node desktop/app/test/uctan-uca.mjs [--paket <kurulu uygulama exe yolu>] [--ekran <png>]
 * Denenen: eklenti yedeğinden taşıma ve doğrulama, kaynak oluşturma/düzenleme, koleksiyon,
 * etiket, arama, atıf önizlemesi, DİA/Vefeyât (çevrimdışı), Word dosya paketi eşitlemesi,
 * dış kütüphane RDF dışa aktarımı, tam yedek ve geri yükleme, kapatıp açınca kalıcılık,
 * ağa çıkışın engellendiği.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const require = createRequire(import.meta.url);
const { _electron } = require("playwright");
const APP = resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const packaged = opt("--paket");
const shot = opt("--ekran");

let ok = 0, fail = 0;
const check = (name, cond, info = "") => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? "GEÇTİ " : "KALDI "} ${name}${info ? ` — ${info}` : ""}`);
};

// ---------------------------------------------------------------- yapay dosyalar
const work = mkdtempSync(join(tmpdir(), "kunye-uctan-"));
const userData = join(work, "kullanici");
const item = (key, title, last, extra = {}) => ({
  key, itemType: "book", fields: { title, date: "2001", place: "İstanbul", publisher: "Yapay Yayınları" },
  creators: [{ creatorType: "author", lastName: last, firstName: "Deneme" }], tags: [], collections: [], relations: [], notes: [],
  dateAdded: "2026-01-01T00:00:00Z", dateModified: "2026-01-01T00:00:00Z", source: "manual", ...extra,
});
const addinBackup = {
  derkenar: 1, exported: new Date().toISOString(),
  items: [
    item("ESKI0001", "İhyâü ulûmi'd-dîn", "Gazzâlî", { collections: ["KOL00001"], tags: [{ tag: "tasavvuf" }] }),
    item("ESKI0002", "Mukaddime", "İbn Haldûn"),
    item("ESKI0003", "el-Muvâfakât", "Şâtıbî", { collections: ["KOL00002"] }),
  ],
  collections: [{ key: "KOL00001", name: "Tez" }, { key: "KOL00002", name: "Bölüm 1", parentKey: "KOL00001" }],
  extra: { searches: [{ key: "ARA00001", name: "Tasavvuf", mode: "all", conditions: [{ field: "tag", op: "is", value: "tasavvuf" }] }] },
};
const backupFile = join(work, "eklenti-yedegi.json");
writeFileSync(backupFile, JSON.stringify(addinBackup, null, 1));
// Word'den ikinci alış: Word'de bir kaynağın yeri değişti, bir kaynak eklendi.
const wordBackup = structuredClone(addinBackup);
wordBackup.exported = new Date(Date.now() + 60_000).toISOString();
wordBackup.items[1].fields.place = "Beyrut";
wordBackup.items.push(item("WORD0009", "Word'de eklenen", "Yeni"));
const wordFile = join(work, "word-yedegi.json");
writeFileSync(wordFile, JSON.stringify(wordBackup));
const pdf = join(work, "ek.pdf");
writeFileSync(pdf, "%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");
const out = {
  rdf: join(work, "disa.rdf"), word: join(work, "word-paketi.json"), backupDir: join(work, "tam-yedek"),
};
writeFileSync(join(work, ".keep"), "");
require("node:fs").mkdirSync(out.backupDir);

// ---------------------------------------------------------------- uygulamayı aç
const xvfb = process.platform === "linux" && !process.env.DISPLAY ? spawn("Xvfb", [":97", "-screen", "0", "1440x900x24", "-nolisten", "tcp"], { stdio: "ignore" }) : null;
if (xvfb) await new Promise((r) => setTimeout(r, 800));
const yollar = { import: [backupFile], "word-receive": [wordFile], "word-package": [out.word], export: [out.rdf], backup: [out.backupDir], attach: [pdf] };
const env = { ...process.env, KUNYE_TEST: "1", KUNYE_VERI_KLASORU: userData, KUNYE_TEST_YOLLAR: JSON.stringify(yollar), ...(xvfb ? { DISPLAY: ":97" } : {}) };
const electronExe = packaged ?? require(join(APP, "node_modules", "electron"));
const launch = () => _electron.launch({ executablePath: electronExe, args: [...(packaged ? [] : [APP]), ...(process.platform === "linux" ? ["--no-sandbox"] : [])], env });

const t0 = Date.now();
let app = await launch();
let win = await app.firstWindow();
const requests = [];
win.on("request", (r) => requests.push(r.url()));
await win.waitForSelector(".nav.active");
check("pencere açıldı, boş kütüphane", (await win.locator(".vl-row").count()) === 0, `${Date.now() - t0} ms`);
const sec = await win.evaluate(() => ({ node: typeof (globalThis).require, process: typeof (globalThis).process, bridge: Object.keys((globalThis).kunye ?? {}) }));
check("arayüz kum havuzunda: Node yok, yalnız köprü", sec.node === "undefined" && sec.process === "undefined" && sec.bridge.join(",") === "call,on,ready", JSON.stringify(sec));
const denied = await win.evaluate(() => (globalThis).kunye.call("importText", "x", "y").then(() => "geçti", (e) => e.message));
check("izin listesi dışındaki çağrı reddedilir", /Bilinmeyen/.test(denied), denied);

const toast = async (re) => {
  const loc = win.locator(".toast", { hasText: re });
  await loc.first().waitFor({ timeout: 15000 });
  return (await loc.first().textContent()) ?? "";
};
const rows = () => win.locator(".vl-row").count();

// Taşıma
await win.getByRole("button", { name: "İçe aktar" }).click();
const migr = await toast(/Taşıma doğrulaması/);
check("eklenti yedeğinden taşıma doğrulandı", /3\/3 kaynak birebir/.test(migr), migr.slice(0, 160));
await win.waitForFunction(() => document.querySelectorAll(".vl-row").length === 3);
check("taşınan kaynaklar listede", (await rows()) === 3);
check("koleksiyon ağacı ve kayıtlı arama geldi", (await win.locator(".sidebar", { hasText: "Tez" }).count()) === 1 && (await win.locator(".sidebar .nav", { hasText: "Tasavvuf" }).count()) === 1);

// Koleksiyon (alt koleksiyonlar dahil) ve kayıtlı arama
await win.locator(".sidebar .nav", { hasText: "Tez" }).click();
await win.waitForTimeout(300);
check("koleksiyon görünümü alt koleksiyonu kapsar", (await rows()) === 2, String(await rows()));
await win.locator(".sidebar .nav", { hasText: "Tasavvuf" }).click();
await win.waitForTimeout(300);
check("kayıtlı arama görünümü", (await rows()) === 1);
await win.locator(".sidebar .nav", { hasText: "Bütün kaynaklar" }).click();

// Arama
await win.locator(".toolbar .search").first().fill("gazzali");
await win.waitForFunction(() => document.querySelectorAll(".vl-row").length === 1);
check("Türkçe/Arapça normalleştirmeli arama", (await win.locator(".vl-row").first().textContent())?.includes("İhyâ"));
await win.locator(".vl-row").first().click();
await win.locator(".preview .rich").first().waitFor({ timeout: 10000 });
const pv = (await win.locator(".preview").textContent()) ?? "";
check("atıf ve kaynakça önizlemesi (İSNAD)", /Gazzâlî/.test(pv) && /Yapay Yayınları/.test(pv) && !/a\.g\.e\./i.test(pv), pv.slice(0, 120));
await win.locator(".toolbar .search").first().fill("");
await win.waitForFunction(() => document.querySelectorAll(".vl-row").length === 3);

// Yeni kaynak ve düzenleme
await win.getByRole("button", { name: "+ Yeni kaynak" }).click();
const title = win.locator(".f-title textarea");
await title.waitFor();
await title.fill("Masaüstünde yazılan kaynak");
await title.press("Tab");
await win.waitForFunction(() => [...document.querySelectorAll(".vl-row")].some((r) => r.textContent?.includes("Masaüstünde yazılan")));
check("kaynak oluşturuldu ve düzenlendi", (await rows()) === 4);
const tagIn = win.getByPlaceholder("+ Etiket ekle");
await tagIn.fill("masaüstü");
await tagIn.press("Enter");
await win.locator(".tag", { hasText: "masaüstü" }).waitFor();
check("etiket eklendi, etiket listesinde", true);
await win.getByRole("button", { name: "+ Dosya ekle" }).click();
await win.locator(".att", { hasText: "ek.pdf" }).waitFor();
check("PDF eki eklendi", true);

// Yerleşik katalog (çevrimdışı: DİA) ve Vefeyât
await win.locator(".sidebar .nav", { hasText: "Yerleşik katalog" }).click();
await win.getByPlaceholder(/DİA maddeleri/).fill("gazzali");
await win.locator(".card", { hasText: "DİA" }).first().waitFor({ timeout: 20000 });
check("DİA maddesi bulundu", (await win.locator(".card", { hasText: "DİA" }).count()) > 0);
await win.locator(".card", { hasText: "DİA" }).first().getByRole("button", { name: "Kütüphaneye ekle" }).click();
await toast(/Kütüphaneye eklendi|zaten/);
check("katalogdan kütüphaneye eklendi", true);
await win.getByLabel("Çevrimiçi katalog").uncheck();
await toast(/Çevrimiçi katalog kapalı/);
const ayar = await win.evaluate(() => globalThis.kunye.call("settings"));
const durum = await win.evaluate(() => globalThis.kunye.call("status"));
check("çevrimiçi katalog arayüzden kapatıldı", ayar.onlineCatalog === false && durum.catalogOnline === false);
await win.locator(".sidebar .nav").filter({ hasText: /^\s*Vefeyât\s*$/ }).click();
await win.getByPlaceholder(/Şahıs adı/).fill("Gazzâlî");
await win.locator(".module .card").first().waitFor({ timeout: 15000 });
check("Vefeyât araması", (await win.locator(".module .card").count()) > 0);

// Word eşitlemesi
await win.locator(".sidebar .nav", { hasText: "Word eşitlemesi" }).click();
await win.getByRole("button", { name: "Word yedeğini seç…" }).click();
const recv = await toast(/Word'den/);
// Taşınan kayıtların Word tabanı yok: iki tarafta farklı alan (yer) sessizce seçilmez, sorulur.
check("Word'den alış: yeni kayıt alındı, tabansız fark soruldu", /1 yeni/.test(recv) && /1 çakışma/.test(recv), recv.slice(0, 160));
await win.locator(".conflict", { hasText: "place" }).waitFor();
check("çakışma iki değeriyle gösterildi", /İstanbul/.test((await win.locator(".conflict").textContent()) ?? "") && /Beyrut/.test((await win.locator(".conflict").textContent()) ?? ""));
await win.locator(".conflict").getByRole("button", { name: "Word'deki" }).click();
await win.getByText("Açık çakışma yok.").waitFor();
check("çakışma Word'deki değerle çözüldü", true);
await win.getByRole("button", { name: "Paketi kaydet…" }).click();
const pkg = await toast(/Word'e verilmek/);
const pkgJson = JSON.parse(readFileSync(out.word, "utf8"));
check("Word paketi eklentinin yedek biçiminde", pkgJson.derkenar === 1 && pkgJson.items.some((i) => i.fields.title === "Masaüstünde yazılan kaynak") && !pkgJson.items.some((i) => i.key === "ESKI0002"), pkg.slice(0, 120));

// Dışa aktarma
await win.locator(".tab-btn", { hasText: /Bütün kaynaklar/ }).click();
await win.getByRole("button", { name: "Dışa aktar" }).click();
await win.locator(".modal select").first().selectOption("zotero-rdf");
await win.locator(".modal select").nth(1).selectOption("all");
await win.getByRole("button", { name: "Dışa aktar…" }).click();
await toast(/disa\.rdf yazıldı/);
check("RDF dışa aktarıldı", /Mukaddime/.test(readFileSync(out.rdf, "utf8")));

// Tam yedek
await win.locator(".sidebar .nav", { hasText: "Yedekler" }).click();
await win.getByRole("button", { name: "Tam yedek al…" }).click();
await toast(/Tam yedek/);
const full = readdirSync(out.backupDir).find((f) => f.startsWith("kunye-tam-yedek-"));
check("tam yedek klasörü (veri tabanı + ekler)", !!full && existsSync(join(out.backupDir, full, "kunye.sqlite")) && readdirSync(join(out.backupDir, full, "ekler")).length === 1);

const total = async () => Number(((await win.locator(".sidebar .nav", { hasText: "Bütün kaynaklar" }).locator(".count").textContent()) ?? "0").trim());
const before = await total();
// Yedekten sonra bir kaynak çöpe: geri yükleme onu geri getirmeli.
await win.locator(".tab-btn", { hasText: /Bütün kaynaklar/ }).click();
await win.locator(".vl-row").first().click();
await win.keyboard.press("Delete");
await win.waitForFunction((n) => Number(document.querySelector(".sidebar .nav .count")?.textContent) === n - 1, before);
check("Delete ile çöpe taşındı", (await total()) === before - 1);
if (shot) await win.screenshot({ path: shot });

// Kapat, aç: kalıcılık
await app.close();
app = await launch();
win = await app.firstWindow();
win.on("request", (r) => requests.push(r.url()));
await win.waitForSelector(".nav.active");
await win.waitForTimeout(400);
check("kapatıp açınca kütüphane aynı", (await total()) === before - 1, String(await total()));

// Geri yükleme (KUNYE_TEST_YOLLAR yeni oturumda: tam yedekteki veri tabanı)
await app.close();
yollar.restore = [join(out.backupDir, full, "kunye.sqlite")];
env.KUNYE_TEST_YOLLAR = JSON.stringify(yollar);
app = await launch();
win = await app.firstWindow();
await win.waitForSelector(".nav.active");
await win.locator(".sidebar .nav", { hasText: "Yedekler" }).click();
await win.getByRole("button", { name: "Yedekten geri yükle…" }).click();
const rest = await toast(/Geri yüklendi/);
await win.waitForTimeout(500);
check("tam yedekten geri yükleme (öncesi kopyalandı)", /Önceki hâlin kopyası/.test(rest) && (await total()) === before, `${await total()} / ${before}`);

const external = requests.filter((u) => !/^(kunye|file|devtools|chrome-extension|data):/.test(u));
check("arayüzden ağa istek yok", external.length === 0, external.slice(0, 3).join(" "));
await app.close();
xvfb?.kill();
console.log(`\n${ok} geçti, ${fail} kaldı`);
process.exit(fail ? 1 : 0);
