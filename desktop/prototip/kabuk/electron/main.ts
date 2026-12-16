/**
 * Electron kabuğu (PROTOTİP). Ölçülen: süreç başlangıcından ortak arayüzün çekirdek iş yükünü
 * bitirip "hazır" bildirmesine kadar geçen süre. Ana süreçte Künye'nin TypeScript kodu (SQLite
 * deposu, yerel API, eşitleme merkezi) değiştirilmeden çalışır.
 */
import { app, BrowserWindow, ipcMain, session } from "electron";
import { join } from "node:path";
import { appendFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { Hub } from "../../../veri/uzak-esitleme.js";
import { SqliteStore } from "../../../veri/sqlite-depo.js";
import { LocalApi } from "../../../yerel-api/sunucu.js";

const t0 = Date.now() - Math.round(process.uptime() * 1000);
const mark = (event: string, extra: Record<string, unknown> = {}) => {
  const line = `KUNYE ${JSON.stringify({ event, ms: Date.now() - t0, ...extra })}\n`;
  process.stdout.write(line);
  // Windows'ta GUI sürecinin standart çıktısı güvenilir değil: ölçüm aracı dosyadan okur.
  if (process.env.KUNYE_OLCUM_DOSYA) appendFileSync(process.env.KUNYE_OLCUM_DOSYA, line);
};

app.whenReady().then(async () => {
  mark("app-ready");
  // Dış kaynağa çıkış yok: yalnız uygulama dosyaları.
  session.defaultSession.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(file|devtools):/.test(d.url) }));
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  // Chromium yazım denetimi sözlüğünü Google sunucusundan indirir: kullanıcı izni olmadan ağ yok.
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setSpellCheckerLanguages([]);

  const dir = process.env.KUNYE_VERI ?? mkdtempSync(join(tmpdir(), "kunye-electron-"));
  const store = new SqliteStore({ path: join(dir, "kunye.sqlite"), replicaId: "masaustu-electron" });
  let k = 0, s = 0;
  const hub = new Hub(store, () => `E${String(++k).padStart(7, "0")}`, () => `oturum-${++s}`);
  const api = new LocalApi({ allowedOrigins: ["https://kunye.example.org"], hub, search: (q, n) => store.search(q, n) });
  const port = await api.listen(0);
  mark("veri-ve-api", { sqlite: store.schemaVersion, port });

  const win = new BrowserWindow({
    width: 900, height: 700, show: true,
    webPreferences: { spellcheck: false, preload: join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true },
  });
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  ipcMain.once("hazir", (_e, rapor) => {
    mark("hazir", { rapor });
    if (process.env.KUNYE_OLCUM) setTimeout(() => { mark("kararli"); if (process.env.KUNYE_KAPAT) app.quit(); }, Number(process.env.KUNYE_BEKLE ?? 3000));
  });
  await win.loadFile(join(__dirname, "..", "..", "..", "ortak", "dist", "index.html"));
  mark("sayfa-yuklendi");
});
app.on("window-all-closed", () => app.quit());
