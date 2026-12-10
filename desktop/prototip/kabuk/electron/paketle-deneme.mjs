/**
 * KI-066 deneme uygulamasını kurulumsuz çalışan bir klasöre paketler (docs/KI-066-DENEME.md).
 * Electron'un hazır çalışma zamanı kopyalanır, uygulama `resources/app` klasörüne konur; Electron
 * bu klasörü kendiliğinden açar. Ek bağımlılık yok. Önce: npm install, npx install-electron,
 * node derle.mjs.
 *
 *   node paketle-deneme.mjs      → paket/Kunye-Masaustu-Deneme-<os>-<arch>/
 *
 * macOS'ta paket, uygulama klasörü eklendiği için yerel olarak (ad hoc) yeniden imzalanır ve
 * sembolik bağlar korunarak zip'lenir (ditto).
 */
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const here = import.meta.dirname;
const OS = process.platform;
const name = `Kunye-Masaustu-Deneme-${OS === "win32" ? "windows" : OS === "darwin" ? "macos" : "linux"}-${process.arch}`;
const src = join(here, "node_modules/electron/dist");
const out = join(here, "paket", name);
if (!existsSync(src)) throw new Error("Electron çalışma zamanı yok: önce `npx install-electron`.");
if (!existsSync(join(here, "dist/deneme-main.cjs"))) throw new Error("Önce `node derle.mjs`.");

rmSync(join(here, "paket"), { recursive: true, force: true });
mkdirSync(out, { recursive: true });

let appDir;
let launch;
if (OS === "darwin") {
  cpSync(join(src, "Electron.app"), join(out, "Kunye-Masaustu-Deneme.app"), { recursive: true, verbatimSymlinks: true });
  appDir = join(out, "Kunye-Masaustu-Deneme.app/Contents/Resources/app");
  launch = "Kunye-Masaustu-Deneme.app";
} else {
  cpSync(src, out, { recursive: true, verbatimSymlinks: true });
  const exe = OS === "win32" ? "electron.exe" : "electron";
  launch = OS === "win32" ? "Kunye-Masaustu-Deneme.exe" : "kunye-masaustu-deneme";
  renameSync(join(out, exe), join(out, launch));
  appDir = join(out, "resources/app");
}
mkdirSync(appDir, { recursive: true });
for (const f of ["deneme-main.cjs", "deneme-preload.cjs", "deneme-pencere.js", "deneme.html", "deneme.css"]) cpSync(join(here, "dist", f), join(appDir, f));
writeFileSync(join(appDir, "package.json"), JSON.stringify({ name: "kunye-masaustu-deneme", productName: "Künye Masaüstü deneme", version: "0.0.1", main: "deneme-main.cjs", private: true }, null, 2));

writeFileSync(join(out, "OKU-BENI.txt"), [
  "Künye Masaüstü — bağlantı denemesi (KI-066)",
  "",
  "Geçici deneme uygulamasıdır. Kurulmaz, kütüphanenize dokunmaz, internete bağlanmaz.",
  "Yalnız bu bilgisayarda 127.0.0.1:41760 adresini açar ve yalnız Künye eklentisinin",
  "isteklerini kabul eder. İçindeki üç kayıt yapaydır; uygulama kapanınca silinir.",
  "",
  `Açmak: ${launch}`,
  OS === "win32" ? "Windows \"bilgisayarınız korundu\" derse: Ek bilgi → Yine de çalıştır." : "",
  OS === "darwin" ? "macOS açmazsa: uygulamaya sağ tıklayın → Aç; ya da Terminal'de xattr -cr Kunye-Masaustu-Deneme.app" : "",
  "",
  "Adımlar: docs/KI-066-DENEME.md",
].filter((l, i, a) => l || a[i - 1]).join("\r\n"));

if (OS === "darwin") {
  const sign = spawnSync("codesign", ["--force", "--deep", "--sign", "-", join(out, "Kunye-Masaustu-Deneme.app")], { stdio: "inherit" });
  if (sign.status !== 0) throw new Error("codesign başarısız");
  const zip = spawnSync("ditto", ["-c", "-k", "--keepParent", out, `${out}.zip`], { stdio: "inherit" });
  if (zip.status !== 0) throw new Error("ditto başarısız");
}
console.log(`paket: ${out}`);
