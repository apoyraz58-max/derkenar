/**
 * Künye Masaüstü ana süreci: pencereler, menü, dosya pencereleri, eklerin açılması, güncelleme
 * denetimi ve arayüzden gelen çağrıların izin listesiyle denetlenmesi. Veri işi ayrı süreçtedir
 * (isci.ts); ana süreç kütüphaneyi belleğe almaz.
 *
 * Güvenlik: arayüz kum havuzunda, bağlam yalıtımlı, Node erişimsizdir; yalnız uygulama
 * dosyalarını yükleyebilir (ağ yok), yeni pencere ve gezinme engellidir, izin istekleri
 * reddedilir. Arayüz dosya yolu göndermez ve almaz: yolları ana süreç pencereyle seçer.
 */
import { app, BrowserWindow, dialog, ipcMain, Menu, type MenuItemConstructorOptions, shell, session, utilityProcess, type UtilityProcess } from "electron";
import { appendFileSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { basename, dirname, join } from "node:path";
import { restoreInto } from "../../../kutuphane/geri-yukle.js";
import { isMainMethod, isWorkerMethod, MUTATING, type WorkerResponse } from "../ortak/api.js";
import { compareVersions, type UpdateManifest, verifyDownload, verifyManifest } from "./guncelleme.js";
import { ConnectorHost } from "./kopru.js";

const t0 = Date.now() - Math.round(process.uptime() * 1000);
/** Ölçüm satırı (docs/BENCHMARKS.md): yalnız ölçüm ortam değişkeni varken yazılır. */
const mark = (event: string, extra: Record<string, unknown> = {}) => {
  if (!process.env.KUNYE_OLCUM && !process.env.KUNYE_OLCUM_DOSYA) return;
  const line = `KUNYE ${JSON.stringify({ event, ms: Date.now() - t0, ...extra })}\n`;
  process.stdout.write(line);
  if (process.env.KUNYE_OLCUM_DOSYA) appendFileSync(process.env.KUNYE_OLCUM_DOSYA, line);
};

const VERSION = app.getVersion();
const UPDATE_URL = process.env.KUNYE_GUNCELLEME_ADRESI ?? "https://apoyraz58-max.github.io/derkenar/masaustu/surum.json";

if (process.env.KUNYE_VERI_KLASORU) app.setPath("userData", process.env.KUNYE_VERI_KLASORU);
const DATA_DIR = join(app.getPath("userData"), "kutuphane");
const CACHE_DIR = join(app.getPath("userData"), "katalog-onbellek");
const BUNDLED = join(__dirname, "veri");

// ------------------------------------------------------------------ veri işçisi

class Worker {
  private proc: UtilityProcess | null = null;
  private next = 1;
  private pending = new Map<number, { resolve(v: unknown): void; reject(e: Error): void }>();
  ready: Promise<void> = Promise.resolve();

  start(): Promise<void> {
    mkdirSync(DATA_DIR, { recursive: true });
    mkdirSync(CACHE_DIR, { recursive: true });
    const proc = utilityProcess.fork(join(__dirname, "isci.cjs"), [DATA_DIR, BUNDLED, CACHE_DIR], { serviceName: "Künye veri işçisi", stdio: "inherit" });
    this.proc = proc;
    this.ready = new Promise<void>((resolve, reject) => {
      proc.on("message", (m: WorkerResponse) => {
        if (m.id === 0) return m.ok ? resolve() : reject(new Error(m.error));
        const p = this.pending.get(m.id);
        if (!p) return;
        this.pending.delete(m.id);
        if (m.ok) p.resolve(m.value);
        else p.reject(new Error(m.error));
        if (m.changed) broadcast("degisti");
      });
      proc.on("exit", (code) => {
        if (this.proc !== proc) return;
        this.proc = null;
        for (const p of this.pending.values()) p.reject(new Error(`Veri işçisi kapandı (${code}).`));
        this.pending.clear();
        reject(new Error(`Veri işçisi açılamadı (${code}).`));
      });
    });
    return this.ready;
  }

  async call<T = unknown>(method: string, ...args: unknown[]): Promise<T> {
    await this.ready;
    if (!this.proc) throw new Error("Veri işçisi çalışmıyor.");
    const id = this.next++;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, { resolve: resolve as (v: unknown) => void, reject });
      this.proc!.postMessage({ id, method, args });
    });
  }

  async stop(): Promise<void> {
    if (!this.proc) return;
    await this.call("close").catch(() => undefined);
    const proc = this.proc;
    this.proc = null;
    await new Promise<void>((r) => {
      proc.once("exit", () => r());
      proc.kill();
    });
  }
}

const worker = new Worker();
/** Künye Connector köprüsü: yalnız ayar açıkken dinler. */
const connector = new ConnectorHost(worker, () => broadcast("degisti"));

// ------------------------------------------------------------------ pencereler

const windows = new Set<BrowserWindow>();

function broadcast(channel: string, ...args: unknown[]) {
  for (const w of windows) if (!w.isDestroyed()) w.webContents.send(channel, ...args);
}

function createWindow(hash = ""): BrowserWindow {
  const win = new BrowserWindow({
    width: 1360, height: 860, minWidth: 880, minHeight: 560, title: "Künye", show: false, backgroundColor: "#f6f5f2",
    webPreferences: { preload: join(__dirname, "preload.cjs"), contextIsolation: true, sandbox: true, nodeIntegration: false, webSecurity: true, spellcheck: false },
  });
  windows.add(win);
  win.on("closed", () => windows.delete(win));
  win.once("ready-to-show", () => win.show());
  win.webContents.on("will-navigate", (e) => e.preventDefault());
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  void win.loadFile(join(__dirname, "index.html"), hash ? { hash } : {});
  return win;
}

/** Çağrının uygulamanın kendi penceresinden geldiği denetlenir. */
function trusted(e: Electron.IpcMainInvokeEvent): boolean {
  const url = e.senderFrame?.url ?? "";
  return url.startsWith("file://") && decodeURIComponent(new URL(url).pathname).replace(/\\/g, "/").endsWith("/index.html");
}

// ------------------------------------------------------------------ dosya pencereleri (test için yönlendirilebilir)

/** Uçtan uca testlerde dosya pencereleri yerine verilen yollar (yalnız KUNYE_TEST=1). */
const testAnswers: Record<string, string[]> = process.env.KUNYE_TEST === "1" && process.env.KUNYE_TEST_YOLLAR ? JSON.parse(process.env.KUNYE_TEST_YOLLAR) : {};

async function pickOpen(win: BrowserWindow, purpose: string, opts: Electron.OpenDialogOptions): Promise<string[]> {
  if (testAnswers[purpose]) return testAnswers[purpose]!;
  const r = await dialog.showOpenDialog(win, opts);
  return r.canceled ? [] : r.filePaths;
}

async function pickSave(win: BrowserWindow, purpose: string, opts: Electron.SaveDialogOptions): Promise<string | null> {
  if (testAnswers[purpose]) return testAnswers[purpose]![0] ?? null;
  const r = await dialog.showSaveDialog(win, opts);
  return r.canceled || !r.filePath ? null : r.filePath;
}

async function confirm(win: BrowserWindow, message: string, detail: string, ok: string): Promise<boolean> {
  if (process.env.KUNYE_TEST === "1") return true;
  const r = await dialog.showMessageBox(win, { type: "question", buttons: [ok, "Vazgeç"], defaultId: 1, cancelId: 1, message, detail });
  return r.response === 0;
}

const stamp = () => new Date().toISOString().slice(0, 10);

const EXPORTS: Record<string, { name: string; ext: string }> = {
  kunye: { name: "Künye yedeği", ext: "json" },
  "zotero-rdf": { name: "RDF (dış kütüphane)", ext: "rdf" },
  "csl-json": { name: "CSL JSON", ext: "json" },
  ris: { name: "RIS", ext: "ris" },
  bibtex: { name: "BibTeX", ext: "bib" },
  biblatex: { name: "BibLaTeX", ext: "bib" },
  csv: { name: "CSV", ext: "csv" },
};

async function restore(win: BrowserWindow): Promise<unknown> {
  const [p] = await pickOpen(win, "restore", { title: "Geri yüklenecek yedek", properties: ["openFile"], filters: [{ name: "Künye veri tabanı", extensions: ["sqlite"] }] });
  if (!p) return null;
  const info = await worker.call<{ items: number; schema: number }>("checkBackup", p);
  if (!(await confirm(win, "Kütüphane bu yedekle değiştirilsin mi?", `Yedekte ${info.items} kaynak var. Şimdiki kütüphanenin kopyası önce yedekler klasörüne alınır; istenirse ona geri dönülebilir.`, "Geri yükle"))) return null;
  await worker.stop();
  // Tam yedek klasöründen seçilen veri tabanı: yanındaki ekler de gelir.
  const source = basename(p) === "kunye.sqlite" && existsSync(join(dirname(p), "ekler")) ? dirname(p) : p;
  try {
    return { ...restoreInto(DATA_DIR, source), items: info.items };
  } finally {
    await worker.start();
    broadcast("degisti");
  }
}

async function checkUpdate(win: BrowserWindow, interactive: boolean): Promise<unknown> {
  let manifest: UpdateManifest;
  try {
    const r = await fetch(UPDATE_URL, { cache: "no-store" });
    if (r.status === 404) return { status: "yayin-yok", current: VERSION };
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    manifest = verifyManifest(await r.json());
  } catch (err) {
    return { status: "ulasilamadi", current: VERSION, error: (err as Error).message };
  }
  if (compareVersions(manifest.version, VERSION) <= 0) return { status: "guncel", current: VERSION, latest: manifest.version };
  const pkg = manifest.files[`${process.platform}-${process.arch}`];
  if (!pkg) return { status: "paket-yok", current: VERSION, latest: manifest.version };
  if (!interactive) return { status: "var", current: VERSION, latest: manifest.version, notes: manifest.notes };
  if (!(await confirm(win, `Künye ${manifest.version} hazır`, `${manifest.notes ?? ""}\n\nKurulum dosyası indirilip doğrulanacak (SHA-512); kurulum siz onaylayınca başlar. Kütüphaneniz kurulumdan etkilenmez.`, "İndir"))) return { status: "vazgecildi" };
  const r = await fetch(pkg.url);
  if (!r.ok) throw new Error(`İndirilemedi: HTTP ${r.status}`);
  const bytes = Buffer.from(await r.arrayBuffer());
  verifyDownload(bytes, pkg);
  const file = join(app.getPath("temp"), basename(new URL(pkg.url).pathname));
  writeFileSync(file, bytes);
  if (!(await confirm(win, "Kurulum doğrulandı", "Künye kapanıp kurulum başlatılsın mı?", "Kur"))) return { status: "indirildi", file };
  await shell.openPath(file);
  app.quit();
  return { status: "kuruluyor" };
}

type MainHandler = (win: BrowserWindow, ...args: unknown[]) => Promise<unknown> | unknown;
const mainHandlers: Record<string, MainHandler> = {
  async importFiles(win) {
    const files = await pickOpen(win, "import", {
      title: "İçe aktar", properties: ["openFile", "multiSelections"],
      filters: [{ name: "Kütüphane dosyaları", extensions: ["json", "rdf", "xml", "bib", "ris", "txt"] }, { name: "Bütün dosyalar", extensions: ["*"] }],
    });
    const out = [];
    for (const f of files) {
      try {
        out.push({ file: basename(f), ...(await worker.call<object>("importFile", f)) });
      } catch (err) {
        out.push({ file: basename(f), error: (err as Error).message });
      }
    }
    broadcast("degisti");
    return out;
  },
  async exportFile(win, format, keys) {
    const f = EXPORTS[String(format)];
    if (!f) throw new Error("Geçersiz biçim.");
    const path = await pickSave(win, "export", { title: `Dışa aktar: ${f.name}`, defaultPath: `kunye-${stamp()}.${f.ext}`, filters: [{ name: f.name, extensions: [f.ext] }] });
    if (!path) return null;
    return { file: basename(path), ...(await worker.call<object>("exportFile", format, Array.isArray(keys) && keys.length ? keys : null, path)) };
  },
  async fullBackup(win) {
    const [dir] = await pickOpen(win, "backup", { title: "Tam yedeğin yazılacağı klasör", properties: ["openDirectory", "createDirectory"] });
    if (!dir) return null;
    return { dir: await worker.call<string>("fullBackup", dir) };
  },
  restore: (win) => restore(win),
  async addFile(win, key) {
    const files = await pickOpen(win, "attach", { title: "Ek dosya", properties: ["openFile", "multiSelections"] });
    const out = [];
    for (const f of files) out.push(await worker.call("addFile", key, f));
    if (files.length) broadcast("degisti");
    return out;
  },
  async openAttachment(_win, key, att, mode) {
    const p = await worker.call<string | null>("attachmentPath", key, att);
    if (!p) throw new Error("Ek dosyası bulunamadı.");
    if (mode === "ic" && /\.pdf$/i.test(p)) {
      // Chromium'un PDF görüntüleyicisi, ayrı ve kum havuzlu bir pencerede; betik ve ağ yok.
      const v = new BrowserWindow({ width: 1000, height: 900, title: basename(p), webPreferences: { sandbox: true, contextIsolation: true, nodeIntegration: false, plugins: true, spellcheck: false } });
      v.webContents.on("will-navigate", (e) => e.preventDefault());
      v.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
      v.setMenuBarVisibility(false);
      await v.loadFile(p);
      return { opened: "ic" };
    }
    const err = await shell.openPath(p);
    if (err) throw new Error(err);
    return { opened: "sistem" };
  },
  async openLink(_win, url) {
    const u = new URL(String(url));
    if (u.protocol !== "https:" && u.protocol !== "http:") throw new Error("Yalnız web bağlantıları açılır.");
    await shell.openExternal(u.toString());
  },
  async wordReceive(win) {
    const [p] = await pickOpen(win, "word-receive", { title: "Word'deki Künye'den alınan tam yedek", properties: ["openFile"], filters: [{ name: "Künye yedeği", extensions: ["json"] }] });
    if (!p) return null;
    return worker.call("wordReceive", p);
  },
  async wordPackage(win) {
    const path = await pickSave(win, "word-package", { title: "Word'e verilecek paket", defaultPath: `kunye-masaustu-word-${stamp()}.json`, filters: [{ name: "Künye yedeği", extensions: ["json"] }] });
    if (!path) return null;
    return { file: basename(path), ...(await worker.call<object>("wordPackage", path)) };
  },
  newWindow(_win, hash) {
    createWindow(typeof hash === "string" ? hash.replace(/[^\w/=&.-]/g, "") : "");
  },
  checkUpdate: (win) => checkUpdate(win, true),
  connectorStatus: () => connector.status(),
  connectorPair: () => ({ code: connector.pair(), validSeconds: 120 }),
  connectorRevoke: (_win, id) => connector.revoke(String(id)),
  appInfo: () => ({ version: VERSION, electron: process.versions.electron, platform: `${process.platform}-${process.arch}`, dataDir: DATA_DIR }),
};

ipcMain.handle("kunye", async (e, method: unknown, args: unknown) => {
  if (!trusted(e)) throw new Error("İzinsiz çağrı.");
  const list = Array.isArray(args) ? args : [];
  if (isWorkerMethod(method)) {
    const v = await worker.call(method, ...list);
    if (method === "setSettings") await connector.apply((v as { connector?: boolean }).connector === true);
    return v;
  }
  if (isMainMethod(method)) {
    const win = BrowserWindow.fromWebContents(e.sender);
    if (!win) throw new Error("Pencere yok.");
    const v = await mainHandlers[method]!(win, ...list);
    if (MUTATING.has(method)) broadcast("degisti");
    return v;
  }
  throw new Error("Bilinmeyen işlem.");
});
ipcMain.on("hazir", (_e, rapor: unknown) => {
  mark("hazir", { rapor });
  if (process.env.KUNYE_KAPAT) setTimeout(() => app.quit(), Number(process.env.KUNYE_BEKLE ?? 500));
});

// ------------------------------------------------------------------ menü

function menu(): void {
  const send = (cmd: string) => () => BrowserWindow.getFocusedWindow()?.webContents.send("komut", cmd);
  const template: MenuItemConstructorOptions[] = [
    {
      label: "Dosya",
      submenu: [
        { label: "Yeni kaynak", accelerator: "CmdOrCtrl+N", click: send("yeni") },
        { label: "Yeni pencere", accelerator: "CmdOrCtrl+Shift+N", click: () => createWindow() },
        { type: "separator" },
        { label: "İçe aktar…", accelerator: "CmdOrCtrl+I", click: send("ice-aktar") },
        { label: "Dışa aktar…", accelerator: "CmdOrCtrl+E", click: send("disa-aktar") },
        { type: "separator" },
        { label: "Word ile eşitle…", click: send("word") },
        { label: "Tam yedek al…", click: send("tam-yedek") },
        { label: "Yedekten geri yükle…", click: send("geri-yukle") },
        { type: "separator" },
        { role: "quit", label: "Çık" },
      ],
    },
    { label: "Düzen", submenu: [{ role: "undo", label: "Geri al" }, { role: "redo", label: "Yinele" }, { type: "separator" }, { role: "cut", label: "Kes" }, { role: "copy", label: "Kopyala" }, { role: "paste", label: "Yapıştır" }, { role: "selectAll", label: "Tümünü seç" }, { type: "separator" }, { label: "Ara", accelerator: "CmdOrCtrl+F", click: send("ara") }] },
    { label: "Görünüm", submenu: [{ role: "zoomIn", label: "Büyüt" }, { role: "zoomOut", label: "Küçült" }, { role: "resetZoom", label: "Gerçek boyut" }, { type: "separator" }, { role: "togglefullscreen", label: "Tam ekran" }, ...(app.isPackaged ? [] : [{ role: "toggleDevTools" as const, label: "Geliştirici araçları" }])] },
    { label: "Yardım", submenu: [{ label: "Güncellemeleri denetle…", click: send("guncelleme") }, { label: "Künye hakkında", click: send("hakkinda") }] },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

// ------------------------------------------------------------------ başlangıç

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on("second-instance", () => {
    const w = [...windows][0];
    if (w) {
      if (w.isMinimized()) w.restore();
      w.focus();
    } else createWindow();
  });
  app.whenReady().then(async () => {
    mark("app-ready");
    // Pencereler dışarıyla konuşmaz: yalnız uygulama dosyaları (ve PDF görüntüleyicisinin iç kaynakları).
    session.defaultSession.webRequest.onBeforeRequest((d, cb) => cb({ cancel: !/^(file|devtools|chrome-extension|chrome):/.test(d.url) }));
    session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(false));
    session.defaultSession.setPermissionCheckHandler(() => false);
    // Yazım denetimi sözlüğü Google sunucusundan indirilir (KI-068): kullanıcı izni olmadan ağ yok.
    session.defaultSession.setSpellCheckerEnabled(false);
    session.defaultSession.setSpellCheckerLanguages([]);
    menu();
    try {
      await worker.start();
    } catch (err) {
      dialog.showErrorBox("Künye kütüphanesi açılamadı", `${(err as Error).message}\n\nVeri klasörü: ${DATA_DIR}\nKütüphane değiştirilmedi; yedekler klasöründeki kopyalardan geri yüklenebilir.`);
      app.quit();
      return;
    }
    mark("isci-hazir");
    const s = await worker.call<{ connector?: boolean }>("settings").catch(() => ({ connector: false }));
    if (s.connector) await connector.apply(true).catch((e: Error) => dialog.showErrorBox("Künye Connector", e.message));
    createWindow();
    if (app.isPackaged && process.env.KUNYE_TEST !== "1") {
      // Arka planda sessiz denetim: yalnız haber verilir, kullanıcı onaylamadan hiçbir şey indirilmez.
      setTimeout(() => {
        const w = [...windows][0];
        if (w) void checkUpdate(w, false).then((r) => broadcast("guncelleme", r)).catch(() => undefined);
      }, 10_000);
    }
  });
  app.on("window-all-closed", () => app.quit());
  app.on("will-quit", () => {
    void connector.close();
    void worker.stop();
  });
}
