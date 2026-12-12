#!/usr/bin/env node
/**
 * Windows kurulum, güncelleme, kaldırma ve yeniden kurma denemesi (CI: windows-latest).
 *
 *   node desktop/app/test/kurulum-sina.mjs <eski-kurulum.exe> <yeni-kurulum.exe> <yeni sürüm> [eski sürüm]
 *
 * 1. Eski sürüm sessiz kurulur (/S), kısayol ve program dosyası denetlenir.
 * 2. Kurulu uygulama açılır; varsayılan kullanıcı klasöründe (%APPDATA%\Künye) yapay bir Künye
 *    yedeği taşınır (3 kaynak).
 * 3. Yeni sürüm aynı yere sessiz kurulur (güncelleme): sürüm yenilenmiş, kütüphane aynı olmalı.
 * 4. Kaldırılır (/S): program dosyaları gitmeli, kütüphane (kullanıcı verisi) kalmalı.
 * 5. Yeniden kurulur: kütüphane yerinde açılmalı.
 * Sonuç desktop/app/paket/kurulum-sonucu.json'a da yazılır. Bütün veri yapaydır.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir, tmpdir } from "node:os";
import { join, resolve } from "node:path";

const require = createRequire(import.meta.url);
const { _electron } = require("playwright");
const [oldInstaller, newInstaller, newVersion, oldVersion] = process.argv.slice(2);
if (!oldInstaller || !newInstaller || !newVersion) throw new Error("kullanım: kurulum-sina.mjs <eski.exe> <yeni.exe> <yeni sürüm> [eski sürüm]");
if (process.platform !== "win32") throw new Error("Bu deneme yalnız Windows'ta çalışır.");

const results = [];
let failed = 0;
const check = (name, cond, info = "") => {
  results.push({ name, ok: !!cond, info });
  if (!cond) failed++;
  console.log(`${cond ? "GEÇTİ " : "KALDI "} ${name}${info ? ` — ${info}` : ""}`);
};
const timed = (fn) => {
  const t = Date.now();
  const r = fn();
  return { r, ms: Date.now() - t };
};

const installDir = join(process.env.LOCALAPPDATA ?? join(homedir(), "AppData", "Local"), "Programs", "Kunye-Deneme");
const exe = join(installDir, "Kunye.exe");
const userData = join(process.env.APPDATA ?? join(homedir(), "AppData", "Roaming"), "Künye");
const db = join(userData, "kutuphane", "kunye.sqlite");
const work = mkdtempSync(join(tmpdir(), "kunye-kurulum-"));

const install = (installer) => spawnSync(installer, ["/S", `/D=${installDir}`], { stdio: "inherit", windowsVerbatimArguments: true });
/** electron-builder kaldırıcıyı "Uninstall <ürün dosya adı>.exe" olarak yazar; ad klasörden bulunur. */
const uninstaller = () => {
  const f = existsSync(installDir) ? readdirSync(installDir).find((n) => /^Uninstall .+\.exe$/i.test(n)) : undefined;
  return f ? join(installDir, f) : undefined;
};
const uninstall = () => {
  const u = uninstaller();
  if (!u) return { status: -1 };
  const r = spawnSync(u, ["/S"], { stdio: "inherit" });
  // NSIS kaldırıcısı kendini geçici klasöre kopyalayıp hemen döner: program dosyası gidene dek beklenir.
  const until = Date.now() + 120_000;
  while (existsSync(exe) && Date.now() < until) spawnSync(process.execPath, ["-e", "setTimeout(()=>{},500)"]);
  return r;
};

const backup = {
  derkenar: 1, exported: new Date().toISOString(),
  items: ["Bir", "İki", "Üç"].map((t, i) => ({
    key: `KURULUM${i}`, itemType: "book", fields: { title: `Kurulum denemesi ${t}`, date: "2020" }, creators: [{ creatorType: "author", lastName: "Yapay", firstName: "Deneme" }],
    tags: [], collections: [], relations: [], notes: [], dateAdded: "2026-01-01T00:00:00Z", dateModified: "2026-01-01T00:00:00Z", source: "manual",
  })),
  collections: [],
};
const backupFile = join(work, "yedek.json");
writeFileSync(backupFile, JSON.stringify(backup));

/** Kurulu uygulamayı açar; isteğe bağlı olarak yedek alır; sürümü ve kaynak sayısını döndürür. */
async function session(importBackup) {
  const env = { ...process.env, KUNYE_TEST: "1", KUNYE_TEST_YOLLAR: JSON.stringify({ import: [backupFile] }) };
  delete env.KUNYE_VERI_KLASORU; // varsayılan kullanıcı klasörü
  const t = Date.now();
  const app = await _electron.launch({ executablePath: exe, env });
  const win = await app.firstWindow();
  await win.waitForSelector(".nav.active", { timeout: 60_000 });
  const ready = Date.now() - t;
  if (importBackup) {
    await win.getByRole("button", { name: "İçe aktar" }).click();
    await win.locator(".toast", { hasText: /Taşıma doğrulaması/ }).first().waitFor({ timeout: 30_000 });
  }
  const info = await win.evaluate(() => globalThis.kunye.call("appInfo"));
  const ov = await win.evaluate(() => globalThis.kunye.call("overview"));
  await app.close();
  return { version: info.version, items: ov.items, ready };
}

// 1. Kurulum
let r = timed(() => install(oldInstaller));
check("eski sürüm sessiz kuruldu", r.r.status === 0 && existsSync(exe), `${r.ms} ms`);
const desktopLnk = join(homedir(), "Desktop", "Künye.lnk");
check("masaüstü kısayolu", existsSync(desktopLnk) || existsSync(join(process.env.PUBLIC ?? "C:\\Users\\Public", "Desktop", "Künye.lnk")));
check("kaldırıcı kuruldu", !!uninstaller(), uninstaller() ?? `klasörde: ${existsSync(installDir) ? readdirSync(installDir).join(", ") : "yok"}`);

// 2. İlk açılış ve taşıma
const s1 = await session(true);
if (oldVersion) check("önceki sürüm doğrulandı", s1.version === oldVersion, s1.version);
check("kurulu uygulama açıldı ve kütüphane taşındı", s1.items === 3 && existsSync(db), `sürüm ${s1.version}, ${s1.items} kaynak, açılış ${s1.ready} ms`);

// 3. Güncelleme
r = timed(() => install(newInstaller));
const s2 = await session(false);
check("güncelleme kuruldu, sürüm yenilendi", r.r.status === 0 && s2.version === newVersion, `${s1.version} → ${s2.version}, ${r.ms} ms`);
check("güncellemede kütüphane korundu", s2.items === 3, `${s2.items} kaynak`);

// 4. Kaldırma
r = timed(() => uninstall());
check("kaldırma: program dosyaları silindi", !existsSync(exe), `${r.ms} ms`);
check("kaldırma: kullanıcının kütüphanesi silinmedi", existsSync(db));

// 5. Yeniden kurma
install(newInstaller);
const s3 = await session(false);
check("yeniden kurulumda kütüphane yerinde", s3.items === 3 && s3.version === newVersion, `${s3.items} kaynak`);
uninstall();

const out = resolve(import.meta.dirname, "..", "paket");
mkdirSync(out, { recursive: true });
writeFileSync(join(out, "kurulum-sonucu.json"), JSON.stringify({ platform: `${process.platform}-${process.arch}`, at: new Date().toISOString(), results }, null, 1));
console.log(`\n${results.length - failed} geçti, ${failed} kaldı`);
process.exit(failed ? 1 : 0);
