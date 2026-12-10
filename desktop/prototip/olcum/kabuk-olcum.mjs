#!/usr/bin/env node
/**
 * Electron ve Tauri prototiplerinin aynı makinede, aynı koşulda ölçümü (ADR-0002).
 *   node desktop/prototip/olcum/kabuk-olcum.mjs [--tekrar=10] [--bekle=3000]
 * Linux, Windows ve macOS'ta çalışır (Linux'ta ekran için Xvfb açar).
 *
 * Her çalıştırmada:
 *  - hazır: süreç başlatılmasından, ortak arayüzün çekirdek iş yükünü (300 atıf + kaynakça,
 *    10.000 kayıtlık arama dizini) bitirip kabuğa bildirmesine kadar duvar saati. İşaretler
 *    KUNYE_OLCUM_DOSYA dosyasından 10 ms aralıkla okunur (Windows'ta GUI sürecinin konsolu yok).
 *  - kabuk maliyeti: hazır − sayfanın kendi saati (performance.now).
 *  - bellek: hazır'dan `bekle` ms sonra süreç ağacının toplamı. Linux: PSS ve RSS (/proc);
 *    Windows: özel bellek ve çalışma kümesi (Win32_Process); macOS: RSS toplamı (ps). macOS'ta
 *    WKWebView süreçleri (com.apple.WebKit.*) uygulamanın alt süreci değildir (launchd başlatır);
 *    başlatmadan önce var olmayan WebKit süreçleri ağaca eklenir.
 * Sonra süreç ağacını ölçüm aracı kapatır.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, lstatSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { gzipSync } from "node:zlib";

const ROOT = resolve(import.meta.dirname, "..", "..", "..");
const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=")));
const REPEAT = Number(args.tekrar ?? 10);
const WAIT = Number(args.bekle ?? 3000);
const OS = process.platform;
const DISPLAY = ":97";

const E = join(ROOT, "desktop/prototip/kabuk/electron");
const T = join(ROOT, "desktop/prototip/kabuk/tauri/src-tauri/target/release");
const electronBin = OS === "win32" ? join(E, "node_modules/electron/dist/electron.exe")
  : OS === "darwin" ? join(E, "node_modules/electron/dist/Electron.app/Contents/MacOS/Electron")
  : join(E, "node_modules/electron/dist/electron");
const tauriBin = join(T, OS === "win32" ? "kunye-masaustu-tauri-prototip.exe" : "kunye-masaustu-tauri-prototip");

const SHELLS = {
  electron: {
    cmd: electronBin,
    args: [...(OS === "linux" ? ["--no-sandbox"] : []), E],
    // Kurulumda dağıtılacak dosyalar: Electron çalışma zamanı + uygulama kodu + ortak arayüz.
    files: [join(E, "node_modules/electron/dist"), join(E, "dist"), join(ROOT, "desktop/prototip/ortak/dist")],
  },
  tauri: {
    cmd: tauriBin,
    args: [],
    // Ortak arayüz ikili dosyanın içine gömülür. Web görünümü işletim sisteminindir (sayılmaz).
    files: [tauriBin],
  },
};

// ---------------------------------------------------------------- süreç ağacı ve bellek

function processTable() {
  if (OS === "linux") {
    const rows = [];
    for (const d of readdirSync("/proc")) {
      if (!/^\d+$/.test(d)) continue;
      try {
        const stat = readFileSync(`/proc/${d}/stat`, "utf8");
        rows.push({ pid: Number(d), ppid: Number(stat.slice(stat.lastIndexOf(")") + 2).split(" ")[1]) });
      } catch { /* süreç bitti */ }
    }
    return rows;
  }
  if (OS === "win32") {
    const ps = spawnSync("powershell", ["-NoProfile", "-Command", "Get-CimInstance Win32_Process | Select-Object ProcessId,ParentProcessId,Name,WorkingSetSize,PrivatePageCount | ConvertTo-Json -Compress"], { encoding: "utf8", maxBuffer: 64 << 20 });
    return JSON.parse(ps.stdout).map((p) => ({ pid: p.ProcessId, ppid: p.ParentProcessId, name: p.Name, ws: Number(p.WorkingSetSize), priv: Number(p.PrivatePageCount) }));
  }
  const ps = spawnSync("ps", ["-axo", "pid=,ppid=,rss=,comm="], { encoding: "utf8" });
  return ps.stdout.trim().split("\n").map((l) => { const [pid, ppid, rss, ...c] = l.trim().split(/\s+/); return { pid: Number(pid), ppid: Number(ppid), rss: Number(rss), name: c.join(" ") }; });
}

function tree(root, table = processTable()) {
  const kids = new Map();
  for (const r of table) { if (!kids.has(r.ppid)) kids.set(r.ppid, []); kids.get(r.ppid).push(r); }
  const out = [];
  // Windows süreç kimliklerini yeniden kullanır: üst kimlik başka bir sürece işaret edip döngü
  // kurabilir. Her süreç bir kez gezilir.
  const seen = new Set();
  const walk = (pid) => {
    if (seen.has(pid)) return;
    seen.add(pid);
    const me = table.find((r) => r.pid === pid);
    if (me) out.push(me);
    for (const c of kids.get(pid) ?? []) walk(c.pid);
  };
  walk(root);
  return out;
}

function treeMemory(root, before) {
  const table = processTable();
  const procs = tree(root, table);
  if (OS === "darwin") {
    const mine = new Set(procs.map((p) => p.pid));
    for (const r of table) if (!before.has(r.pid) && !mine.has(r.pid) && /com\.apple\.WebKit\./.test(r.name)) procs.push(r);
    const rss = procs.reduce((a, p) => a + p.rss, 0) / 1024;
    return { a: rss, b: rss, labels: ["RSS toplamı (WebKit dahil)", "RSS toplamı (WebKit dahil)"], processes: procs.length, per: procs.map((p) => `${p.name.split("/").pop()} ${Math.round(p.rss / 1024)}`) };
  }
  if (OS === "linux") {
    let pss = 0, rss = 0;
    const per = [];
    for (const p of procs) {
      try {
        const s = readFileSync(`/proc/${p.pid}/smaps_rollup`, "utf8");
        const ps = Number(/^Pss:\s+(\d+)/m.exec(s)?.[1] ?? 0);
        pss += ps;
        rss += Number(/^Rss:\s+(\d+)/m.exec(s)?.[1] ?? 0);
        per.push(`${readFileSync(`/proc/${p.pid}/comm`, "utf8").trim()} ${Math.round(ps / 1024)}`);
      } catch { /* süreç bitti */ }
    }
    return { a: pss / 1024, b: rss / 1024, labels: ["PSS", "RSS toplamı"], processes: procs.length, per };
  }
  if (OS === "win32") {
    const priv = procs.reduce((s, p) => s + p.priv, 0) / 1048576;
    const ws = procs.reduce((s, p) => s + p.ws, 0) / 1048576;
    return { a: priv, b: ws, labels: ["özel bellek", "çalışma kümesi toplamı"], processes: procs.length, per: procs.map((p) => `${p.name} ${Math.round(p.priv / 1048576)}`) };
  }
  return { a: NaN, b: NaN, labels: ["ölçülmedi", "ölçülmedi"], processes: procs.length, per: [] };
}

function killTree(root) {
  if (OS === "win32") { spawnSync("taskkill", ["/PID", String(root), "/T", "/F"]); return; }
  for (const p of tree(root).reverse()) { try { process.kill(p.pid, "SIGKILL"); } catch { /* bitti */ } }
}

// ---------------------------------------------------------------- bir çalıştırma

function runOnce(name) {
  const s = SHELLS[name];
  const markFile = join(mkdtempSync(join(tmpdir(), "kunye-olcum-")), "isaret.txt");
  return new Promise((resolveRun, reject) => {
    const env = { ...process.env, KUNYE_OLCUM: "1", KUNYE_BEKLE: String(WAIT), KUNYE_OLCUM_DOSYA: markFile, WEBKIT_DISABLE_COMPOSITING_MODE: "1" };
    if (OS === "linux") env.DISPLAY = DISPLAY;
    delete env.NODE_OPTIONS;
    const before = new Set(OS === "darwin" ? processTable().map((r) => r.pid) : []);
    const t0 = process.hrtime.bigint();
    const child = spawn(s.cmd, s.args, { env, stdio: "ignore" });
    let ready = null;
    let done = false;
    const finish = (err, val) => { if (done) return; done = true; clearInterval(poll); clearTimeout(timer); killTree(child.pid); err ? reject(err) : resolveRun(val); };
    const timer = setTimeout(() => finish(new Error(`${name}: zaman aşımı`)), 90_000);
    const poll = setInterval(() => {
      if (!existsSync(markFile)) return;
      const wall = Number(process.hrtime.bigint() - t0) / 1e6;
      for (const line of readFileSync(markFile, "utf8").split("\n")) {
        if (!line.startsWith("KUNYE ")) continue;
        const ev = JSON.parse(line.slice(6));
        if (ev.event === "hazir" && !ready) {
          const rapor = typeof ev.rapor === "string" ? JSON.parse(ev.rapor) : ev.rapor;
          ready = { wall, rapor };
        }
        if (ev.event === "kararli" && ready) {
          const memory = treeMemory(child.pid, before);
          return finish(null, { ready: ready.wall, window: ready.wall - ready.rapor.sayfaMs, workload: ready.rapor.sureMs, hash: ready.rapor.ozet, memory });
        }
      }
    }, 10);
    child.on("exit", () => setTimeout(() => finish(new Error(`${name}: ölçüm tamamlanmadan kapandı`)), 200));
  });
}

// ---------------------------------------------------------------- boyut

function filesOf(p) {
  if (!existsSync(p)) return [];
  // Sembolik bağlar izlenmez: macOS framework'lerinde (Versions/Current) dosyalar çift sayılıyordu.
  const st = lstatSync(p);
  if (st.isSymbolicLink()) return [];
  if (!st.isDirectory()) return [p];
  return readdirSync(p).flatMap((f) => filesOf(join(p, f)));
}
const sizeMb = (paths) => paths.flatMap(filesOf).reduce((a, f) => a + statSync(f).size, 0) / 1048576;
/** Dosya başına gzip -9: zip kurulum paketine yakın (NSIS/DMG'nin LZMA'sı biraz daha küçük çıkar). */
const gzMb = (paths) => paths.flatMap(filesOf).reduce((a, f) => a + gzipSync(readFileSync(f), { level: 9 }).length, 0) / 1048576;

const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.floor(s.length / 2)]; };
const p95 = (xs) => { const s = [...xs].sort((a, b) => a - b); return s[Math.min(s.length - 1, Math.ceil(s.length * 0.95) - 1)]; };

// ---------------------------------------------------------------- ana akış

const xvfb = OS === "linux" ? spawn("Xvfb", [DISPLAY, "-screen", "0", "1280x800x24", "-nolisten", "tcp"], { stdio: "ignore" }) : null;
if (xvfb) await new Promise((r) => setTimeout(r, 800));
const results = {};
try {
  for (const name of Object.keys(SHELLS)) {
    if (!existsSync(SHELLS[name].cmd)) {
      console.error(`${name}: derlenmemiş (${SHELLS[name].cmd})`);
      // CI'da eksik kabuk sessizce atlanmaz: karşılaştırma yarım kalır.
      if (process.env.CI) process.exitCode = 1;
      continue;
    }
    const first = await runOnce(name).catch((e) => ({ error: String(e) })); // ilk (soğuğa yakın) çalıştırma
    const runs = [];
    for (let i = 0; i < REPEAT; i++) runs.push(await runOnce(name));
    results[name] = {
      first, runs,
      readyMedian: median(runs.map((r) => r.ready)), readyP95: p95(runs.map((r) => r.ready)),
      windowMedian: median(runs.map((r) => r.window)),
      workloadMedian: median(runs.map((r) => r.workload.motor + r.workload.atiflar + r.workload.aramaDizini + r.workload.arama)),
      citeMedian: median(runs.map((r) => r.workload.atiflar)),
      memA: median(runs.map((r) => r.memory.a)), memB: median(runs.map((r) => r.memory.b)), memLabels: runs[0].memory.labels,
      processes: runs[0].memory.processes, per: runs[0].memory.per,
      hashes: [...new Set(runs.map((r) => r.hash))],
      sizeMb: sizeMb(SHELLS[name].files), gzMb: gzMb(SHELLS[name].files),
    };
  }
} finally {
  xvfb?.kill();
}

const f = (x, d = 0) => (Number.isFinite(x) ? x.toFixed(d) : "—");
const names = Object.keys(results);
const any = results[names[0]];
const lines = [];
lines.push(`\nPlatform: ${OS} ${process.arch}; tekrar ${REPEAT} (+1 ilk çalıştırma); bekleme ${WAIT} ms${OS === "linux" ? "; Xvfb, yazılım çizimi" : ""}\n`);
lines.push("| Ölçüt | " + names.join(" | ") + " |");
lines.push("| --- |" + names.map(() => " --- |").join(""));
const row = (label, fn) => lines.push(`| ${label} | ${names.map((n) => fn(results[n])).join(" | ")} |`);
row("İlk çalıştırma: hazır", (r) => (r.first.error ? r.first.error : `${f(r.first.ready)} ms`));
row("Hazır (medyan / p95)", (r) => `${f(r.readyMedian)} / ${f(r.readyP95)} ms`);
row("Kabuk maliyeti: web görünümü sayfayı çalıştırana kadar (medyan)", (r) => `${f(r.windowMedian)} ms`);
row("Çekirdek iş yükü sayfada (medyan)", (r) => `${f(r.workloadMedian)} ms`);
row("  bunun 300 atıf + kaynakça kısmı", (r) => `${f(r.citeMedian)} ms`);
if (any) {
  row(`Bellek: ${any.memLabels[0]}, süreç ağacı (medyan)`, (r) => `${f(r.memA)} MB`);
  row(`Bellek: ${any.memLabels[1]} (medyan)`, (r) => `${f(r.memB)} MB`);
}
row("Süreçler (ilk ölçüm)", (r) => `${r.processes}: ${r.per.join("; ")}`);
row("Dağıtılan dosyalar (açılmış)", (r) => `${f(r.sizeMb, 1)} MB`);
row("Dosya başına gzip -9 (zip kurulum paketine yakın)", (r) => `${f(r.gzMb, 1)} MB`);
row("Çıktı özeti (Node başvurusu: d26fcc4c)", (r) => r.hashes.join(", "));
const text = lines.join("\n");
console.log(text);
writeFileSync(join(ROOT, `desktop/prototip/olcum/sonuc/kabuk-olcum-${OS}.json`), JSON.stringify(results, null, 2));
writeFileSync(join(ROOT, `desktop/prototip/olcum/sonuc/kabuk-olcum-${OS}.md`), text + "\n");
