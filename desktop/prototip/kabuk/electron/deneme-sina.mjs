/**
 * Paketlenmiş KI-066 deneme uygulamasının açılış sınaması (CI ve yerel): uygulamayı başlatır,
 * 127.0.0.1:41760'ta izinli origin'e yanıt verdiğini ve yabancı origin'i reddettiğini denetler.
 *   node deneme-sina.mjs
 */
import { spawn, spawnSync } from "node:child_process";
import { join } from "node:path";

const here = import.meta.dirname;
const OS = process.platform;
const pkg = join(here, "paket", `Kunye-Masaustu-Deneme-${OS === "win32" ? "windows" : OS === "darwin" ? "macos" : "linux"}-${process.arch}`);
const exe = OS === "win32" ? join(pkg, "Kunye-Masaustu-Deneme.exe") : OS === "darwin" ? join(pkg, "Kunye-Masaustu-Deneme.app/Contents/MacOS/Electron") : join(pkg, "kunye-masaustu-deneme");
const env = { ...process.env };
delete env.NODE_OPTIONS;
const child = spawn(exe, OS === "linux" ? ["--no-sandbox"] : [], { env, stdio: "ignore" });
const url = "http://127.0.0.1:41760/kunye/v1/merhaba";
const get = (origin) => fetch(url, { headers: { Origin: origin } });
let code = 1;
try {
  const t0 = Date.now();
  let r;
  while (Date.now() - t0 < 60_000) {
    try { r = await get("https://apoyraz58-max.github.io"); break; } catch { await new Promise((s) => setTimeout(s, 250)); }
  }
  if (!r) throw new Error("60 sn içinde 41760'ta yanıt yok");
  const j = await r.json();
  if (r.status !== 200 || j.uygulama !== "Künye Masaüstü") throw new Error(`beklenmeyen yanıt ${r.status} ${JSON.stringify(j)}`);
  if (r.headers.get("access-control-allow-origin") !== "https://apoyraz58-max.github.io") throw new Error("CORS başlığı yok");
  const evil = await get("https://kotu.example.com");
  if (evil.status !== 403 || evil.headers.get("access-control-allow-origin")) throw new Error(`yabancı origin reddedilmedi: ${evil.status}`);
  console.log(`deneme uygulaması ${Date.now() - t0} ms içinde yanıt verdi; yabancı origin 403`);
  code = 0;
} catch (err) {
  console.error(`HATA: ${err.message}`);
} finally {
  if (OS === "win32") spawnSync("taskkill", ["/PID", String(child.pid), "/T", "/F"]);
  else child.kill("SIGKILL");
}
process.exit(code);
