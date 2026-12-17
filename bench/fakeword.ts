/**
 * Fake-Word benchmarks: the built pane (dist/addin) in Chromium with the
 * fake Office.js (scripts/fakeword.mjs). Measures the whole pane: start-up,
 * IndexedDB, search, preview, insert, edit, delete, move, forced refresh,
 * bibliography, document check, built-in catalog, memory, CPU, long tasks.
 *
 * What it is not: Word. The fake has no layout, no pages and no real
 * latency (a fixed delay per context.sync can be set with --latency=ms).
 * Word's share here is the fake's own work; real Word must be measured in
 * Word (docs/BENCHMARKS.md, "Gerçek Word protokolü").
 *
 *   npm run build && npm run bench:word                  s100 … s700
 *   npm run bench:word -- --profile=s300                 one profile
 *   npm run bench:word -- --full                         also s1000, s1500 (long)
 *   npm run bench:word -- --latency=25                   25 ms per Word round trip
 *   npm run bench:word -- --libraries                    only the large-library runs
 */
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { extname } from "node:path";
import { pathToFileURL } from "node:url";
import { documentState, TAG_CITATION } from "../src/core/docstate.js";
import type { Item } from "../src/core/zotero.js";
import { library, PAGE_PROFILES, paragraph, rng, thesis, WORDS_PER_PAGE, type PageProfile } from "./lib/corpus.js";
import { environment } from "./lib/env.js";
import { fmt, summarize, type Summary } from "./lib/stats.js";
import type { Playwright } from "./lib/playwright.js";
// @ts-expect-error: plain JavaScript module shared with the smoke test
import { FAKE } from "../scripts/fakeword.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright") as Playwright;

const args = new Map(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=") as [string, string?]).map(([k, v]) => [k, v ?? "1"]));
const latency = Number(args.get("latency") ?? 0);
const root = pathToFileURL(`${process.cwd()}/`);
const dist = new URL("dist/addin/", root);
const profiles: PageProfile[] = args.get("profile")
  ? PAGE_PROFILES.filter((p) => p.id === args.get("profile"))
  : PAGE_PROFILES.filter((p) => (args.has("full") ? p.id !== "s1500-yogun" : p.pages <= 700));

// ---------------------------------------------------------------- server

let flowJson = "{}";
const types: Record<string, string> = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".csl": "application/xml", ".xml": "application/xml", ".gz": "application/gzip", ".wasm": "application/wasm" };
const server = createServer((req, res) => {
  const path = new URL(req.url ?? "/", "http://x").pathname;
  if (path === "/__bench/flow.json") return void res.writeHead(200, { "content-type": "application/json", "cache-control": "no-store" }).end(flowJson);
  if (path === "/__bench/blank.html") return void res.writeHead(200, { "content-type": "text/html" }).end("<!doctype html><title>bench</title>");
  // office.js from this server, not through a Playwright route: routing turns the HTTP cache
  // off, and the warm open is meant to show what the cache saves.
  if (path === "/__bench/office.js") return void res.writeHead(200, { "content-type": "text/javascript", "cache-control": "max-age=600" }).end(FAKE as string);
  try {
    const file = new URL(`.${path}`, dist);
    let body: Buffer | string = readFileSync(file);
    if (path.endsWith(".html")) body = body.toString("utf8").replace("https://appsforoffice.microsoft.com/lib/1/hosted/office.js", "/__bench/office.js");
    // GitHub Pages serves with max-age=600: a reopened pane may use the browser cache.
    res.writeHead(200, { "content-type": types[extname(file.pathname)] ?? "application/octet-stream", "cache-control": "max-age=600" });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise<void>((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${(server.address() as { port: number }).port}/`;

// ---------------------------------------------------------------- results

interface Row {
  readonly group: string;
  readonly op: string;
  readonly profile: string;
  readonly stats: Summary;
  readonly unit: "ms" | "MB" | "KB" | "adet";
  /** Means of the spans' parts: Word (fake) time, round trips, plan … */
  readonly breakdown?: Record<string, number>;
  readonly note?: string;
}
const rows: Row[] = [];
const log = (r: Row) => {
  rows.push(r);
  const b = r.breakdown && Object.keys(r.breakdown).length ? "  [" + Object.entries(r.breakdown).map(([k, v]) => `${k} ${fmt(v)}`).join(", ") + "]" : "";
  console.log(`${r.group.padEnd(11)} ${r.op.padEnd(36)} ${r.profile.padEnd(12)} n=${r.stats.n} ort ${fmt(r.stats.mean)} p50 ${fmt(r.stats.p50)} p95 ${fmt(r.stats.p95)} max ${fmt(r.stats.max)} ${r.unit}${b}${r.note ? `  (${r.note})` : ""}`);
};

interface Span {
  name: string;
  at: number;
  ms: number;
  wordMs: number;
  syncs: number;
  detail?: Record<string, number | string>;
}

/** Row from spans: total ms; breakdown = mean Word ms, round trips and numeric details. */
function fromSpans(group: string, op: string, profile: string, spans: Span[], note?: string): void {
  if (!spans.length) return void log({ group, op, profile, unit: "ms", stats: summarize([]), note: note ?? "ölçülemedi" });
  const sum: Record<string, number> = {};
  for (const s of spans) {
    sum["Word"] = (sum["Word"] ?? 0) + s.wordMs;
    sum["JS"] = (sum["JS"] ?? 0) + (s.ms - s.wordMs);
    sum["gidiş-dönüş"] = (sum["gidiş-dönüş"] ?? 0) + s.syncs;
    for (const [k, v] of Object.entries(s.detail ?? {})) if (typeof v === "number") sum[k] = (sum[k] ?? 0) + v;
  }
  log({ group, op, profile, unit: "ms", stats: summarize(spans.map((s) => s.ms)), breakdown: Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, v / spans.length])), ...(note ? { note } : {}) });
}

// ---------------------------------------------------------------- document

/** The fake document: body text between footnotes, each footnote one citation control. */
function makeFlow(p: PageProfile, extraLibrary = 0): { works: Item[]; settings: Record<string, string> } {
  const th = thesis({ citations: p.citations, seed: 7 });
  const r = rng(13);
  const gap = Math.max(5, Math.round((p.pages * WORDS_PER_PAGE) / p.citations));
  const flow: ({ t: string } | { fn: { tag: string; text: string }[] })[] = [];
  th.found.forEach((f, i) => {
    flow.push({ t: paragraph(r, gap, i % 5 === 0) + " " });
    flow.push({ fn: [{ tag: TAG_CITATION + f.id, text: "" }] });
  });
  flow.push({ t: paragraph(r, 120, true) });
  const state = documentState(th.state);
  flowJson = JSON.stringify({ settings: { derkenar: JSON.stringify(state) }, flow });
  return { works: [...th.works, ...(extraLibrary ? library(extraLibrary, 21) : [])], settings: {} };
}

// ---------------------------------------------------------------- browser helpers

// No network outside the local server (catalog lookups, fonts …): unresolvable hosts.
const browser = await chromium.launch({ args: ["--enable-precise-memory-info", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"] });

const INIT = `
  window.__longtasks = [];
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__longtasks.push(e.duration); }).observe({ type: "longtask", buffered: true }); } catch {}
`;

/** Contexts still open: a failed scenario's is closed by guarded(). */
const open = new Set<{ close(): Promise<void> }>();
async function openContext() {
  const context = await browser.newContext({ viewport: { width: 380, height: 900 } });
  open.add(context);
  // No network beyond the local server: online lookups would add noise.
  await context.addInitScript(INIT);
  await context.addInitScript(`if (${latency}) { const t = setInterval(() => { if (window.__doc) { window.__doc.syncDelay = ${latency}; clearInterval(t); } }, 0); }`);
  const page = await context.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const cdp = await context.newCDPSession(page);
  await cdp.send("Performance.enable");
  return { context, page, cdp, errors };
}
type Ctx = Awaited<ReturnType<typeof openContext>>;

/** Library into IndexedDB (schema of src/addin/store.ts) before the pane opens. */
async function fillLibrary(page: Ctx["page"], items: Item[]): Promise<void> {
  await page.goto(`${base}__bench/blank.html`);
  for (let i = 0; i < items.length; i += 5000) {
    const chunk = items.slice(i, i + 5000);
    await page.evaluate(
      (list) =>
        new Promise<void>((resolve, reject) => {
          const req = indexedDB.open("derkenar", 2);
          req.onupgradeneeded = () => {
            const db = req.result;
            db.createObjectStore("items", { keyPath: "key" });
            db.createObjectStore("collections", { keyPath: "key" });
            db.createObjectStore("meta");
            db.createObjectStore("searches", { keyPath: "key" });
            db.createObjectStore("files");
          };
          req.onsuccess = () => {
            const tx = req.result.transaction("items", "readwrite");
            for (const it of list) tx.objectStore("items").put(it);
            tx.oncomplete = () => (req.result.close(), resolve());
            tx.onerror = () => reject(tx.error);
          };
          req.onerror = () => reject(req.error);
        }),
      chunk,
    );
  }
  await page.evaluate(() => sessionStorage.setItem("__flowUrl", "/__bench/flow.json"));
}

const spans = (page: Ctx["page"]) => page.evaluate(() => ((window as unknown as { __kunyePerf: { spans: Span[] } }).__kunyePerf?.spans ?? []).map((s) => ({ ...s })));
const spanCount = (page: Ctx["page"], name: string) => page.evaluate((n) => ((window as unknown as { __kunyePerf?: { spans: Span[] } }).__kunyePerf?.spans ?? []).filter((s) => s.name === n).length, name);
async function waitSpan(page: Ctx["page"], name: string, after: number, timeout: number): Promise<Span | null> {
  const ok = await page
    .waitForFunction(([n, a]) => ((window as unknown as { __kunyePerf?: { spans: Span[] } }).__kunyePerf?.spans ?? []).filter((s) => s.name === n).length > (a as number), [name, after] as const, { timeout, polling: 50 })
    .then(() => true)
    .catch(() => false);
  if (!ok) return null;
  const all = (await spans(page)).filter((s) => s.name === name);
  return all[all.length - 1] ?? null;
}
const nudge = (page: Ctx["page"]) => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));

async function metrics(cdp: Ctx["cdp"]): Promise<Record<string, number>> {
  const { metrics: m } = (await cdp.send("Performance.getMetrics")) as { metrics: { name: string; value: number }[] };
  return Object.fromEntries(m.map((x) => [x.name, x.value]));
}

/** Runs a phase; afterwards logs its CPU (renderer main thread), heap and long tasks. */
async function phase<T>(c: Ctx, profile: string, name: string, fn: () => Promise<T>, navigates = false): Promise<T> {
  await c.page.evaluate(() => ((window as unknown as { __longtasks: number[] }).__longtasks = []));
  // A navigation starts the renderer's counters afresh: then the reading after is the phase.
  const m0 = navigates ? { TaskDuration: 0, ScriptDuration: 0 } : await metrics(c.cdp);
  const out = await fn();
  const m1 = await metrics(c.cdp);
  const lt = await c.page.evaluate(() => (window as unknown as { __longtasks: number[] }).__longtasks);
  log({ group: "kaynak", op: `${name}: CPU (ana iş parçacığı)`, profile, unit: "ms", stats: summarize([(m1.TaskDuration! - m0.TaskDuration!) * 1000]), breakdown: { yığınMB: m1.JSHeapUsedSize! / 2 ** 20 } });
  log({ group: "donma", op: `${name}: uzun görevler (>50 ms)`, profile, unit: "ms", stats: summarize(lt.length ? lt : [0]), note: `${lt.length} uzun görev` });
  return out;
}

async function openPane(c: Ctx, timeout: number): Promise<{ ready: number; firstRefresh: Span | null; marks: Record<string, number>; nav: { domContentLoaded: number; load: number; transferKB: number; cachedResources: number; resources: number } }> {
  await c.page.goto(`${base}taskpane.html?action=insert`);
  const firstRefresh = await waitSpan(c.page, "güncelleme", 0, timeout);
  const all = await spans(c.page);
  const marks = Object.fromEntries(all.filter((s) => s.ms === 0).map((s) => [s.name, s.at]));
  const nav = await c.page.evaluate(() => {
    const n = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined;
    const res = performance.getEntriesByType("resource") as PerformanceResourceTiming[];
    return { domContentLoaded: n?.domContentLoadedEventEnd ?? 0, load: n?.loadEventEnd ?? 0, transferKB: res.reduce((a, r) => a + r.transferSize, 0) / 1024, cachedResources: res.filter((r) => r.transferSize === 0 && r.decodedBodySize > 0).length, resources: res.length };
  });
  return { ready: marks["pencere hazır"] ?? NaN, firstRefresh, marks, nav };
}

/** The author whose works the thesis cites most often (by number of works in the library). */
function mostCitedAuthor(works: Item[]): { work: Item } {
  const count = new Map<string, { n: number; work: Item }>();
  for (const w of works) {
    const k = w.creators[0]?.lastName;
    if (!k) continue;
    const e = count.get(k) ?? { n: 0, work: w };
    e.n++;
    count.set(k, e);
  }
  const best = [...count.values()].sort((a, b) => b.n - a.n)[0];
  return { work: best?.work ?? works[0]! };
}

// ---------------------------------------------------------------- scenarios

async function documentRun(p: PageProfile): Promise<void> {
  console.log(`\n# ${p.id}: ≈${p.pages} sayfa (tahmin), ${p.citations} atıf`);
  const big = p.citations > 5000;
  const timeout = big ? 900_000 : 300_000;
  const { works } = makeFlow(p);
  log({ group: "belge", op: "sahte belge metni", profile: p.id, unit: "KB", stats: summarize([flowJson.length / 1024]), note: `${p.citations} dipnot, ${works.length} eser` });

  // Cold: a new browser profile (empty HTTP cache), the first open of this document (nothing rendered yet).
  const c = await openContext();
  // Two works nothing in the document cites yet, by the author the thesis cites most:
  // the first citation of a work, and another work of the same author (a.mlf. / ayn. mlf.).
  const author = mostCitedAuthor(works);
  const fresh: Item[] = ["Yenieserbir", "Yeniesereki"].map((word, i) => ({ ...author.work, key: `YENI000${i + 1}`, fields: { ...author.work.fields, title: `${word} Risâlesi`, date: String(1990 + i) } }));
  await fillLibrary(c.page, [...works, ...fresh]);
  const cold = await phase(c, p.id, "açılış (soğuk) + ilk güncelleme", () => openPane(c, timeout), true);
  log({ group: "açılış", op: "soğuk: pencere hazır", profile: p.id, unit: "ms", stats: summarize([cold.ready]), breakdown: { "Office hazır": cold.marks["Office hazır"] ?? NaN, "kütüphane yüklendi": cold.marks["kütüphane yüklendi"] ?? NaN, aktarımKB: cold.nav.transferKB, kaynak: cold.nav.resources } });
  // A long document is rendered in the background first (slices; the pane stays usable), then refreshed.
  const warmups = () => spans(c.page).then((l) => l.filter((s) => s.name === "atıf motoru: arka planda tam hesap"));
  fromSpans("yenileme", "açılış: arka planda tam hesap (dilimli)", p.id, await warmups());
  if (cold.firstRefresh) fromSpans("yenileme", "ilk güncelleme (hepsi yazılır)", p.id, [cold.firstRefresh]);
  fromSpans("veritabanı", "kütüphane yükleme (IndexedDB)", p.id, (await spans(c.page)).filter((s) => s.name.startsWith("kütüphane yükleme")));
  const settingsKB = await c.page.evaluate(() => ((window as unknown as { __doc: { settings: Record<string, string> } }).__doc.settings.derkenar ?? "").length / 1024);
  log({ group: "belge-veri", op: "belge ayarı (atıf durumu) boyutu", profile: p.id, unit: "KB", stats: summarize([settingsKB]) });
  fromSpans("belge-veri", "belge ayarı kaydı", p.id, (await spans(c.page)).filter((s) => s.name === "belge ayarı kaydı"));

  // The document as saved: rendered texts in the controls, state in the settings.
  flowJson = JSON.stringify(await c.page.evaluate(() => (window as unknown as { __dumpFlow: () => unknown }).__dumpFlow()));

  // Warm: the same profile reopens the document (HTTP cache, IndexedDB there, nothing to rewrite).
  const warm: number[] = [];
  const warmRefresh: Span[] = [];
  for (let i = 0; i < (big ? 1 : 3); i++) {
    await c.page.evaluate(() => sessionStorage.setItem("__flowUrl", "/__bench/flow.json"));
    const w = await phase(c, p.id, `açılış (sıcak ${i + 1})`, () => openPane(c, timeout), true);
    warm.push(w.ready);
    if (w.firstRefresh) warmRefresh.push(w.firstRefresh);
    if (i === 0) log({ group: "açılış", op: "sıcak: önbellekten gelen dosya", profile: p.id, unit: "adet", stats: summarize([w.nav.cachedResources]), note: `${w.nav.resources} dosyadan; aktarım ${fmt(w.nav.transferKB)} KB` });
  }
  log({ group: "açılış", op: "sıcak: pencere hazır", profile: p.id, unit: "ms", stats: summarize(warm) });
  fromSpans("yenileme", "açılışta güncelleme (değişiklik yok)", p.id, warmRefresh);
  fromSpans("yenileme", "sıcak açılış: arka planda tam hesap (dilimli)", p.id, await warmups());
  const page = c.page;

  // Watcher: cheap read of the citation order (no text), nothing changed.
  await phase(c, p.id, "izleyici", async () => {
    const before = await spanCount(page, "izleyici okuması");
    for (let i = 0; i < (big ? 5 : 15); i++) {
      await nudge(page);
      await waitSpan(page, "izleyici okuması", before + i, 30_000);
    }
  });
  fromSpans("izleyici", "izleyici okuması (değişiklik yok)", p.id, (await spans(page)).filter((s) => s.name === "izleyici okuması").slice(-(big ? 5 : 15)));

  const notes = () => page.evaluate(() => (window as unknown as { __doc: { flow: { fn?: unknown }[] } }).__doc.flow.map((x, i) => (x.fn ? i : -1)).filter((i) => i >= 0));

  // Search in the personal library (typing a query) and the citation preview.
  await page.click("#tab-atif", { timeout });
  const r = rng(17);
  for (let i = 0; i < 20; i++) {
    const w = works[Math.floor(r() * works.length)]!;
    await page.fill("#q", `${w.creators[0]?.lastName ?? ""} ${(w.fields.title ?? "").split(" ")[0]}`, { timeout });
  }
  fromSpans("arama", "kaynak arama (kütüphane)", p.id, (await spans(page)).filter((s) => s.name === "kaynak arama").slice(-20));

  // New footnote through Künye: query, basket, page, insert in the middle of the thesis.
  await phase(c, p.id, "yeni dipnot", async () => {
    for (let i = 0; i < (big ? 1 : 3); i++) {
      const mid = (await notes())[Math.floor(p.citations / 2)]!;
      await page.evaluate((at) => ((window as unknown as { __doc: { cursor: number; noteCursor: null } }).__doc.cursor = at, (window as unknown as { __doc: { noteCursor: null } }).__doc.noteCursor = null), mid);
      const w = works[i + 2]!;
      const before = await spanCount(page, "atıf ekleme: ardından güncelleme");
      await page.click("#tab-atif", { timeout });
      await page.fill("#q", `${w.creators[0]?.lastName ?? ""} ${(w.fields.title ?? "").split(" ")[0]}`, { timeout });
      await page.press("#q", "Enter", { timeout });
      const previews = await spanCount(page, "atıf önizleme");
      await page.fill('#basket [data-f="locator"]', String(10 + i), { timeout });
      await waitSpan(page, "atıf önizleme", previews, timeout);
      await page.click("#insert", { timeout });
      await waitSpan(page, "atıf ekleme: ardından güncelleme", before, timeout);
    }
  });
  const all = await spans(page);
  fromSpans("önizleme", "atıf önizleme", p.id, all.filter((s) => s.name === "atıf önizleme"));
  fromSpans("ekleme", "yeni dipnot: Word'e yazma", p.id, all.filter((s) => s.name === "atıf ekleme: Word'e yazma"));
  fromSpans("ekleme", "yeni dipnot: ardından güncelleme", p.id, all.filter((s) => s.name === "atıf ekleme: ardından güncelleme"));

  // Placements and kinds of citation (Akıllı güncelleme): S1 = from the click until the citation
  // is in Word and the user can type on; S2 = until every academic update (first/later, a.mlf.,
  // numbering) is written. Both from the pane's own record; Word here is the fake.
  const cite = async (label: string, at: (f: number[]) => number, queries: string[]) => {
    const f = await notes();
    const pos = at(f);
    await page.evaluate((x) => ((window as unknown as { __doc: { cursor: number; noteCursor: null } }).__doc.cursor = x, (window as unknown as { __doc: { noteCursor: null } }).__doc.noteCursor = null), pos);
    const writes = await spanCount(page, "atıf ekleme: Word'e yazma");
    const updates = await spanCount(page, "atıf ekleme: ardından güncelleme");
    await page.click("#tab-atif", { timeout });
    for (const q of queries) {
      await page.fill("#q", q, { timeout });
      await page.press("#q", "Enter", { timeout });
    }
    const previews = await spanCount(page, "atıf önizleme");
    await page.fill('#basket [data-f="locator"] >> nth=0', "12", { timeout });
    await waitSpan(page, "atıf önizleme", previews, timeout);
    const t0 = await page.evaluate(() => performance.now());
    await page.click("#insert", { timeout });
    const w = await waitSpan(page, "atıf ekleme: Word'e yazma", writes, timeout);
    const u = await waitSpan(page, "atıf ekleme: ardından güncelleme", updates, timeout);
    if (!w || !u) return void log({ group: "senaryo", op: label, profile: p.id, unit: "ms", stats: summarize([]), note: "ölçülemedi" });
    const s1 = w.at + w.ms - t0;
    const s2 = u.at + u.ms - t0;
    log({ group: "senaryo", op: `${label}: S1 yazmaya dönüş`, profile: p.id, unit: "ms", stats: summarize([s1]), breakdown: { "Word yazma gidiş-dönüş": w.syncs } });
    log({ group: "senaryo", op: `${label}: S2 güncelleme bitti`, profile: p.id, unit: "ms", stats: summarize([s2]), breakdown: { Word: u.wordMs, "gidiş-dönüş": u.syncs } });
  };
  const q = (w: Item) => `${w.creators[0]?.lastName ?? ""} ${(w.fields.title ?? "").split(" ")[0]}`;
  await phase(c, p.id, "senaryolar", async () => {
    await cite("başa (ilk dipnottan önce, en çok atıf yapılan eser)", (f) => f[0]!, [q(author.work)]);
    await cite("ortaya", (f) => f[Math.floor(f.length / 2)]!, [q(works[7]!)]);
    await cite("sona (son paragrafın sonu)", (f) => f[f.length - 1]! + 2, [q(works[9]!)]);
    await cite("bir esere ilk atıf (ortada)", (f) => f[Math.floor(f.length / 2)]!, ["Yenieserbir"]);
    await cite("aynı müellifin başka eseri (ortada)", (f) => f[Math.floor(f.length / 2)]! , ["Yeniesereki"]);
    await cite("bir dipnotta iki kaynak (ortada)", (f) => f[Math.floor(f.length / 3)]!, [q(works[11]!), q(works[13]!)]);
  });
  // The new works must really have been cited (the search could have picked another record).
  const freshCited = await page.evaluate(() => {
    const st = JSON.parse((window as unknown as { __doc: { settings: Record<string, string> } }).__doc.settings.derkenar ?? "{}") as { citations?: Record<string, { items: { id: string }[] }> };
    return Object.values(st.citations ?? {}).flatMap((c) => c.items.map((i) => i.id)).filter((id) => /YENI000/.test(id)).length;
  });
  log({ group: "senaryo", op: "doğrulama: yeni eserlere yapılan atıf", profile: p.id, unit: "adet", stats: summarize([freshCited]), note: "beklenen 2" });

  // Edit a citation's page from the pane (cursor in the citation, Atıf tab, Güncelle).
  await phase(c, p.id, "dipnot düzenleme", async () => {
    for (let i = 0; i < (big ? 1 : 3); i++) {
      const before = await spanCount(page, "güncelleme");
      await page.evaluate((k) => {
        const w = window as unknown as { __doc: { flow: { fn?: { controls: unknown[] } }[] }; __select: (c: unknown) => void };
        w.__select(w.__doc.flow.filter((x) => x.fn)[k]!.fn!.controls[0]);
      }, Math.floor(p.citations / 3) + i);
      await page.keyboard.press("Alt+1");
      await page.waitForSelector("#edit-bar:not([hidden])", { timeout });
      await page.fill('#basket [data-f="locator"]', String(500 + i), { timeout });
      await page.click("#insert", { timeout });
      await waitSpan(page, "güncelleme", before, timeout);
      await page.evaluate(() => (window as unknown as { __select: (c: unknown) => void }).__select(null));
    }
  });
  fromSpans("düzenleme", "dipnot düzenleme (sayfa)", p.id, (await spans(page)).filter((s) => s.name === "güncelleme").slice(big ? -1 : -3));

  // Delete and move footnotes in Word (the user's edit); the watcher notices and refreshes.
  for (const [op, act] of [
    ["dipnot silme (Word'de)", (f: number[]) => `window.__doc.flow.splice(${f[Math.floor(f.length / 2)]}, 1)`],
    ["ilk dipnotu silme (Word'de)", (f: number[]) => `window.__doc.flow.splice(${f[0]}, 1)`],
    ["dipnot taşıma (Word'de, %10 → %90)", (f: number[]) => `{ const fl = window.__doc.flow; const [x] = fl.splice(${f[Math.floor(f.length * 0.1)]}, 1); fl.splice(${f[Math.floor(f.length * 0.9)]}, 0, x); }`],
  ] as const) {
    await phase(c, p.id, op, async () => {
      for (let i = 0; i < (big ? 1 : 3); i++) {
        const before = await spanCount(page, "güncelleme");
        await page.evaluate(act(await notes()));
        await nudge(page);
        await waitSpan(page, "güncelleme", before, timeout);
      }
    });
    fromSpans("yenileme", op, p.id, (await spans(page)).filter((s) => s.name === "güncelleme").slice(big ? -1 : -3));
  }

  // Forced full update (Belge → Belgeyi güncelle): every citation rewritten.
  await phase(c, p.id, "tam güncelleme", async () => {
    await page.click("#tab-belge", { timeout });
    const before = await spanCount(page, "nihai denetim (tam)");
    await page.click("#refresh", { timeout });
    await waitSpan(page, "nihai denetim (tam)", before, timeout);
  });
  fromSpans("yenileme", "nihai denetim (baştan, hepsi yazılır)", p.id, (await spans(page)).filter((s) => s.name === "nihai denetim (tam)"));

  // Bibliography at the end of the document.
  const bibMs = await phase(c, p.id, "kaynakça", async () => {
    await page.evaluate(() => {
      const d = (window as unknown as { __doc: { cursor: number; flow: unknown[] } }).__doc;
      d.cursor = d.flow.length;
    });
    const t0 = Date.now();
    await page.click("#bibliography", { timeout });
    await page.waitForSelector("#message:has-text('Kaynakça eklendi')", { timeout });
    return Date.now() - t0;
  });
  log({ group: "kaynakça", op: "kaynakça oluşturma (düğmeden mesaja)", profile: p.id, unit: "ms", stats: summarize([bibMs]) });

  // Belgeyi denetle (Denetim tab): İSNAD checks of the cited works and the citations.
  const chkMs = await phase(c, p.id, "belge denetimi", async () => {
    await page.click("#tab-denetim", { timeout });
    const t0 = Date.now();
    await page.click("#chk-run", { timeout });
    await page.waitForSelector("#chk-summary:has-text('kaynak denetlendi')", { timeout });
    return Date.now() - t0;
  });
  log({ group: "denetim", op: "belgeyi denetle (düğmeden sonuca)", profile: p.id, unit: "ms", stats: summarize([chkMs]) });

  // Interrupted update: Hızlı yazım writes a provisional citation, the document is closed before
  // typing pauses (8 s), then reopened; the pane must put it in order on its own.
  await phase(c, p.id, "kesilen güncelleme", async () => {
    await page.click("#tab-belge", { timeout });
    await page.selectOption("#update-mode", "hizli", { timeout });
    await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    const f = await notes();
    await page.evaluate((x) => ((window as unknown as { __doc: { cursor: number } }).__doc.cursor = x), f[Math.floor(f.length / 4)]!);
    const writes = await spanCount(page, "atıf ekleme: Word'e yazma");
    await page.click("#tab-atif", { timeout });
    await page.fill("#q", q(works[15]!), { timeout });
    await page.press("#q", "Enter", { timeout });
    await page.click("#insert", { timeout });
    await waitSpan(page, "atıf ekleme: Word'e yazma", writes, timeout);
    const pendingBefore = await page.evaluate(() => (JSON.parse((window as unknown as { __doc: { settings: Record<string, string> } }).__doc.settings.derkenar ?? "{}") as { pending?: string[] }).pending?.length ?? 0);
    flowJson = JSON.stringify(await page.evaluate(() => (window as unknown as { __dumpFlow: () => unknown }).__dumpFlow()));
    await page.evaluate(() => sessionStorage.setItem("__flowUrl", "/__bench/flow.json"));
    const t0 = Date.now();
    await openPane(c, timeout);
    const settled = await page
      .waitForFunction(() => !(JSON.parse((window as unknown as { __doc: { settings: Record<string, string> } }).__doc.settings.derkenar ?? "{}") as { pending?: string[] }).pending?.length, undefined, { timeout, polling: 100 })
      .then(() => Date.now() - t0, () => NaN);
    log({ group: "senaryo", op: "kesilen güncelleme: yeniden açılışta kesinleşme", profile: p.id, unit: "ms", stats: summarize(Number.isNaN(settled) ? [] : [settled]), note: `kapanırken geçici atıf: ${pendingBefore}; ${Number.isNaN(settled) ? "kesinleşmedi" : "kesinleşti"}` });
    await page.click("#tab-belge", { timeout });
    await page.selectOption("#update-mode", "akilli", { timeout });
  }, true);

  const finalKB = await page.evaluate(() => ((window as unknown as { __doc: { settings: Record<string, string> } }).__doc.settings.derkenar ?? "").length / 1024);
  log({ group: "belge-veri", op: "belge ayarı boyutu (işlemlerden sonra)", profile: p.id, unit: "KB", stats: summarize([finalKB]) });
  const heap = await metrics(c.cdp);
  log({ group: "bellek", op: "JS yığını (işlemlerden sonra)", profile: p.id, unit: "MB", stats: summarize([heap.JSHeapUsedSize! / 2 ** 20]) });
  if (c.errors.length) console.log(`Sayfa hataları: ${c.errors.slice(0, 3).join(" | ")}`);
  await c.context.close();
}

/** Large personal libraries: start-up (IndexedDB), search, built-in catalog; a small document. */
async function libraryRun(n: number): Promise<void> {
  const p: PageProfile = { id: `kütüphane-${n}`, pages: 10, citations: 50 };
  console.log(`\n# ${n} kayıtlık kişisel kütüphane`);
  const { works } = makeFlow(p, n);
  const c = await openContext();
  await fillLibrary(c.page, works);
  const cold = await openPane(c, 300_000);
  log({ group: "açılış", op: "soğuk: pencere hazır", profile: p.id, unit: "ms", stats: summarize([cold.ready]), breakdown: { "kütüphane yüklendi": cold.marks["kütüphane yüklendi"] ?? NaN } });
  fromSpans("veritabanı", "kütüphane yükleme (IndexedDB)", p.id, (await spans(c.page)).filter((s) => s.name.startsWith("kütüphane yükleme")));
  await c.page.click("#tab-atif");
  const r = rng(19);
  for (let i = 0; i < 30; i++) {
    const w = works[Math.floor(r() * works.length)]!;
    await c.page.fill("#q", i % 3 === 2 ? (w.creators[0]?.lastName ?? "").slice(0, 2) : `${w.creators[0]?.lastName ?? ""} ${(w.fields.title ?? "").split(" ")[0]}`);
  }
  fromSpans("arama", "kaynak arama (kütüphane)", p.id, (await spans(c.page)).filter((s) => s.name === "kaynak arama").slice(-30));
  // Built-in catalog (Şamile, OpenITI, DİA, articles): the first query downloads index shards.
  const queries = ["kelam tarihi", "maturidi", "tevhid", "nesefi akaid", "usul fikih", "kelam tarihi"];
  for (const q of queries) {
    const before = await spanCount(c.page, "yerleşik katalog araması");
    await c.page.fill("#q", q);
    await waitSpan(c.page, "yerleşik katalog araması", before, 120_000);
  }
  const cat = (await spans(c.page)).filter((s) => s.name === "yerleşik katalog araması");
  fromSpans("katalog", "yerleşik katalog: ilk sorgu (soğuk)", p.id, cat.slice(0, 1));
  fromSpans("katalog", "yerleşik katalog: sonraki sorgular", p.id, cat.slice(1));
  await c.context.close();
}

// ---------------------------------------------------------------- run

const env = environment();
env.browser = `Chromium ${browser.version()}`;
console.log(`Künye taklit Word benchmark · ${env.commit}${env.dirty ? " (kirli)" : ""} · ${env.browser} · gecikme ${latency} ms/gidiş-dönüş`);
/** Writes what has been measured so far (after every profile: a crash keeps the earlier ones). */
function save(): void {
  const stamp = env.date.slice(0, 16).replace(/[-:T]/g, "");
  const out = new URL("bench/results/", root);
  mkdirSync(out, { recursive: true });
  const name = `word-${stamp}-${env.commit}${latency ? `-g${latency}` : ""}${args.get("profile") ? `-${args.get("profile")}` : args.has("full") ? "-full" : ""}`;
  writeFileSync(new URL(`${name}.json`, out), JSON.stringify({ kind: "fake-word", env, latency, args: Object.fromEntries(args), rows }, null, 1));
  writeFileSync(
    new URL(`${name}.md`, out),
    [
      `# Taklit Word benchmark ${env.date.slice(0, 10)} (${env.commit}${env.dirty ? ", kirli" : ""})`,
      "",
      `Ortam: ${env.browser}, sahte Office.js (düzen ve sayfalama yok), Word gidiş-dönüşü başına ${latency} ms yapay gecikme; Node ${env.node}, ${env.cpu} × ${env.cores}, ${env.memoryGb} GB${env.container ? ", kapsayıcı" : ""}. "Word" sütunu sahte Word'ün süresidir, gerçek Word'ünki değil.`,
      "",
      "| Grup | İşlem | Profil | n | Ort. | P50 | P95 | P99 | En kötü | Birim | Ayrıntı (ortalama) |",
      "| --- | --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |",
      ...rows.map((r) => `| ${r.group} | ${r.op} | ${r.profile} | ${r.stats.n} | ${fmt(r.stats.mean)} | ${fmt(r.stats.p50)} | ${fmt(r.stats.p95)} | ${fmt(r.stats.p99)} | ${fmt(r.stats.max)} | ${r.unit} | ${[r.breakdown ? Object.entries(r.breakdown).map(([k, v]) => `${k} ${fmt(v)}`).join(", ") : "", r.note ?? ""].filter(Boolean).join("; ")} |`),
      "",
    ].join("\n"),
  );
  last = `bench/results/${name}`;
}
let last = "";

/** One scenario; a failure (a timeout in a very large document) is recorded and the run goes on. */
async function guarded(profile: string, fn: () => Promise<void>): Promise<void> {
  try {
    await fn();
  } catch (e) {
    const msg = (e instanceof Error ? e.message : String(e)).split("\n")[0]!.slice(0, 160);
    log({ group: "hata", op: "senaryo yarıda kaldı", profile, unit: "adet", stats: summarize([1]), note: msg });
  }
  for (const c of open) await c.close().catch(() => undefined);
  open.clear();
  save();
}

try {
  if (!args.has("libraries")) for (const p of profiles) await guarded(p.id, () => documentRun(p));
  if (!args.has("profile")) for (const n of [1000, 10000, 50000]) await guarded(`kütüphane-${n}`, () => libraryRun(n));
} finally {
  await browser.close();
  server.close();
}
console.log(`\nSonuç: ${last}.json, .md`);
