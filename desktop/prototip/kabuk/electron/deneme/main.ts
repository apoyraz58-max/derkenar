/**
 * Künye Masaüstü KI-066 deneme uygulaması (PROTOTİP; docs/KI-066-DENEME.md).
 *
 * Yerel API'yi sabit portta (41760; doluysa 41761–41763) açar, yalnız eklentinin yayın
 * origin'ine izin verir ve gelen her isteği pencerede gösterir. Böylece Word'deki rapor
 * "ulaşılamadı" dediğinde isteğin makineye hiç gelip gelmediği görülür. Kullanıcı verisi
 * içermez: depo geçici klasördedir ve üç yapay kayıtla başlar; uygulama kapanınca silinir.
 */
import { app, BrowserWindow, clipboard, ipcMain, session } from "electron";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Hub } from "../../../../veri/uzak-esitleme.js";
import { SqliteStore } from "../../../../veri/sqlite-depo.js";
import { PORTS } from "../../../../yerel-api/istemci.js";
import { LocalApi, type RequestRecord } from "../../../../yerel-api/sunucu.js";

/** Eklentinin yayımlandığı origin (GitHub Pages; kararlı ve deneme kanalı aynı origin). */
const ORIGINS = (process.env.KUNYE_IZINLI_ORIGIN ?? "https://apoyraz58-max.github.io").split(",").map((s) => s.trim()).filter(Boolean);

const item = (n: number, title: string, author: string) => ({
  key: "", itemType: "book", fields: { title, date: "2026", extra: `yapay kayıt ${n}` }, creators: [{ creatorType: "author", lastName: author, firstName: "Deneme" }],
  tags: [{ tag: "deneme" }], collections: [], relations: [], notes: [], dateAdded: "2026-12-10T00:00:00Z", dateModified: "2026-12-10T00:00:00Z", source: "manual",
});

async function listen(api: LocalApi): Promise<number> {
  for (const p of PORTS) {
    try {
      return await api.listen(p);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EADDRINUSE") throw err;
    }
  }
  throw new Error(`Portların hepsi dolu: ${PORTS.join(", ")}`);
}

const requests: RequestRecord[] = [];

app.whenReady().then(async () => {
  // Pencere dışarıyla konuşmaz: yalnız uygulama dosyaları. Yazım denetimi sözlüğü indirilmez (KI-068).
  session.defaultSession.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(file|devtools):/.test(d.url) }));
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
  session.defaultSession.setSpellCheckerEnabled(false);
  session.defaultSession.setSpellCheckerLanguages([]);

  const dir = mkdtempSync(join(tmpdir(), "kunye-deneme-"));
  app.on("will-quit", () => rmSync(dir, { recursive: true, force: true }));
  const store = new SqliteStore({ path: join(dir, "kunye.sqlite"), replicaId: "masaustu-deneme" });
  store.putMany([
    { kind: "item", key: "DENEME01", data: item(1, "Deneme kitabı: yerel bağlantı", "Birinci") },
    { kind: "item", key: "DENEME02", data: item(2, "İkinci deneme eseri", "İkinci") },
    { kind: "item", key: "DENEME03", data: item(3, "Üçüncü deneme risalesi", "Üçüncü") },
  ]);
  let k = 0, s = 0;
  const hub = new Hub(store, () => `D${String(++k).padStart(7, "0")}`, () => `oturum-${++s}`);
  const api = new LocalApi({
    allowedOrigins: ORIGINS, hub, search: (q, n) => store.search(q, n),
    onRequest: (r) => { if (requests.push(r) > 500) requests.shift(); },
  });
  let port = 0, hata = "";
  try {
    port = await listen(api);
  } catch (err) {
    hata = (err as Error).message;
  }

  // Pencere bu durumu yarım saniyede bir okur.
  ipcMain.handle("durum", () => ({ port, hata, origins: ORIGINS, surum: process.versions.electron, istekler: requests, olaylar: api.log }));
  ipcMain.handle("kod", () => ({ kod: api.beginPairing(), gecerlilikMs: 120_000 }));
  ipcMain.handle("kopyala", (_e, text: string) => clipboard.writeText(String(text)));

  const win = new BrowserWindow({
    width: 760, height: 720, title: "Künye Masaüstü — bağlantı denemesi",
    webPreferences: { spellcheck: false, preload: join(__dirname, "deneme-preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true },
  });
  win.setMenuBarVisibility(false);
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  await win.loadFile(join(__dirname, "deneme.html"));
});
app.on("window-all-closed", () => app.quit());
