/**
 * Core engine benchmarks (Node, no Word, no browser): what Künye's own
 * JavaScript costs. Word's latency, IndexedDB and drawing the pane are not
 * here; see bench/fakeword.mjs and the real-Word protocol.
 *
 *   npm run bench:core                    standard profile (100 … 5.000 citations)
 *   npm run bench:core -- --full          also 10.000 and 20.000 (one sample each; long)
 *   npm run bench:core -- --only=3000     one size
 *
 * Writes bench/results/core-<date>-<commit>.json and .md.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { commitPlan, documentState, parseState, planRefresh, previewMap, putCitation, type FoundCitation, type PlanTimings } from "../src/core/docstate.js";
import { Renderer } from "../src/core/engine.js";
import { htmlToSegments, htmlToText } from "../src/core/html.js";
import { abbreviationList } from "../src/core/abbreviations.js";
import { checkCitations } from "../src/core/citecheck.js";
import { checkItem } from "../src/core/isnad.js";
import { packLibrary, unpackLibrary } from "../src/core/librarycopy.js";
import { SearchIndex } from "../src/core/search.js";
import type { DocState } from "../src/core/types.js";
import { CITATION_PROFILES, library, rng, thesis } from "./lib/corpus.js";
import { environment } from "./lib/env.js";
import { fmt, summarize, type Summary } from "./lib/stats.js";

const args = new Map(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=") as [string, string?]).map(([k, v]) => [k, v ?? "1"]));
const full = args.has("full");
const only = args.get("only") ? Number(args.get("only")) : null;
// Run from the repository root (scripts/bench.mjs bundles this file into dist/bench/).
const root = pathToFileURL(`${process.cwd()}/`);
const styleDir = new URL("data/styles/", root);
const style = readFileSync(new URL("isnad-dipnotlu.csl", styleDir), "utf8");
const locales = (l: string): string | undefined => {
  try {
    return readFileSync(new URL(`locales-${l}.xml`, styleDir), "utf8");
  } catch {
    return undefined;
  }
};
const gc = (globalThis as { gc?: () => void }).gc ?? (() => undefined);
const heapMb = () => {
  gc();
  return process.memoryUsage().heapUsed / 2 ** 20;
};

interface Row {
  readonly group: string;
  readonly op: string;
  readonly size: number;
  readonly unit: "ms" | "MB" | "KB";
  readonly stats: Summary;
  /** Where the time went (ms, means), for planRefresh rows. */
  readonly breakdown?: Record<string, number>;
  readonly cpuMs?: number;
  readonly note?: string;
}
const rows: Row[] = [];
const log = (r: Row) => {
  rows.push(r);
  const s = r.stats;
  const b = r.breakdown && Object.keys(r.breakdown).length ? "  [" + Object.entries(r.breakdown).map(([k, v]) => `${k} ${fmt(v)}`).join(", ") + "]" : "";
  console.log(`${r.group.padEnd(10)} ${r.op.padEnd(34)} ${String(r.size).padStart(6)}  n=${s.n} ort ${fmt(s.mean)} p50 ${fmt(s.p50)} p95 ${fmt(s.p95)} max ${fmt(s.max)} ${r.unit}${b}`);
};

/** Times fn n times; fn gets a fresh setup each time (setup not timed). */
function time<T>(n: number, setup: () => T, fn: (x: T, t: PlanTimings) => void): { stats: Summary; breakdown: Record<string, number>; cpuMs: number } {
  const samples: number[] = [];
  const sum: Record<string, number> = {};
  let cpu = 0;
  for (let i = 0; i < n; i++) {
    const x = setup();
    const t: PlanTimings = {};
    const c0 = process.cpuUsage();
    const t0 = performance.now();
    fn(x, t);
    samples.push(performance.now() - t0);
    const c = process.cpuUsage(c0);
    cpu += (c.user + c.system) / 1000;
    for (const [k, v] of Object.entries(t)) sum[k] = (sum[k] ?? 0) + (v as number);
  }
  const breakdown = Object.fromEntries(Object.entries(sum).map(([k, v]) => [k, v / n]));
  return { stats: summarize(samples), breakdown, cpuMs: cpu / n };
}

/** Texts Word would give back for the citations, after a refresh wrote them. */
const asFound = (state: DocState, found: readonly FoundCitation[]): FoundCitation[] => found.map((f) => ({ ...f, text: htmlToText(state.rendered[f.id] ?? "") }));
const clone = (s: DocState): DocState => structuredClone(s);
const renumber = (list: FoundCitation[]) => list.map((f, i) => ({ ...f, noteIndex: i + 1 }));

/** What the pane does after planRefresh on every refresh (document.ts): runs, plain text, Kısaltmalar. */
function paneExtras(state: DocState, found: readonly FoundCitation[], updates: Map<string, string>, bib: { html: string; heading?: boolean }[] | undefined): void {
  for (const html of updates.values()) htmlToSegments(html);
  const text = [...found.map((f) => htmlToText(state.rendered[f.id] ?? "")), ...(bib ?? []).filter((e) => !e.heading).map((e) => htmlToText(e.html))].join("\n");
  abbreviationList(text, [], "tr-TR");
}

function samplesFor(n: number): number {
  return n <= 100 ? 15 : n <= 1000 ? 8 : n <= 3000 ? 4 : n <= 5000 ? 3 : 1;
}

function engineBench(n: number): void {
  const reps = samplesFor(n);
  const big = n > 5000;
  const heap0 = heapMb();
  const th = thesis({ citations: n });
  const label = (op: string) => op;
  console.log(`\n# ${n} atıf: ${th.works.length} eser, ${th.refs} kaynak gösterimi`);

  // Engine creation: parsing the style and locales (every style change, every pane start).
  log({ group: "motor", op: "Renderer oluşturma", size: n, unit: "ms", ...time(n <= 1000 ? 5 : 2, () => null, () => void new Renderer(style, locales)) });

  // First refresh: nothing rendered yet (a document opened for the first time / forced update).
  const first = time(reps, () => ({ s: clone(th.state), r: new Renderer(style, locales) }), ({ s, r }, t) => {
    const plan = planRefresh(s, th.found, r, false, t);
    commitPlan(s, plan);
  });
  log({ group: "yenileme", op: label("ilk güncelleme (hepsi yazılır)"), size: n, unit: "ms", ...first });

  // A rendered state to start the other operations from.
  const renderer = new Renderer(style, locales);
  const base = clone(th.state);
  const plan0 = planRefresh(base, th.found, renderer);
  commitPlan(base, plan0);
  const found = asFound(base, th.found);
  const heapState = heapMb();
  log({ group: "bellek", op: "durum + motor (yığın artışı)", size: n, unit: "MB", stats: summarize([heapState - heap0]) });

  const mid = Math.floor(n / 2);
  const ops: [string, () => { s: DocState; f: FoundCitation[] }, boolean][] = [
    ["değişiklik yok (izleyici)", () => ({ s: clone(base), f: found }), true],
    ["ortaya yeni dipnot", () => {
      const s = clone(base);
      putCitation(s, "new0001", [{ id: th.works[1]!.key, locator: "12" }], { [th.works[1]!.key]: th.works[1]! });
      const f = [...found];
      f.splice(mid, 0, { id: "new0001", noteIndex: 0, text: "" });
      return { s, f: renumber(f) };
    }, true],
    ["ortadan dipnot silme", () => ({ s: clone(base), f: renumber(found.filter((_, i) => i !== mid)) }), !big],
    ["dipnot taşıma (%10 → %90)", () => {
      const f = [...found];
      const [x] = f.splice(Math.floor(n * 0.1), 1);
      f.splice(Math.floor(n * 0.9), 0, x!);
      return { s: clone(base), f: renumber(f) };
    }, !big],
    ["dipnot düzenleme (sayfa)", () => {
      const s = clone(base);
      const id = found[mid]!.id;
      s.citations[id] = { items: s.citations[id]!.items.map((r, i) => (i === 0 ? { ...r, locator: "999" } : r)) };
      delete s.rendered[id];
      return { s, f: found };
    }, !big],
    ["eser düzenleme, yayınevi (en çok atıf yapılan)", () => {
      const s = clone(base);
      const top = th.works[0]!.key;
      s.items[top] = { ...s.items[top]!, fields: { ...s.items[top]!.fields, publisher: "Yeni Yayınevi" } };
      return { s, f: found };
    }, !big],
    ["eser düzenleme (en çok atıf yapılan)", () => {
      const s = clone(base);
      const top = th.works[0]!.key;
      s.items[top] = { ...s.items[top]!, fields: { ...s.items[top]!.fields, title: `${s.items[top]!.fields.title} (yeni)` } };
      return { s, f: found };
    }, !big],
  ];
  // Every repetition starts from the same warm state: citeproc holds the base document
  // (the incremental engine would otherwise see the previous repetition's change as done).
  const reset = () => void planRefresh(clone(base), found, renderer);
  for (const [op, setup, run] of ops) {
    if (!run) continue;
    let updates = 0;
    let modes = new Set<string>();
    const res = time(reps, () => (reset(), setup()), ({ s, f }, t) => {
      const plan = planRefresh(s, f, renderer, false, t);
      updates = plan.updates.size;
      modes.add(renderer.lastRun.mode + (renderer.lastRun.reason ? ` (${renderer.lastRun.reason})` : ""));
      commitPlan(s, plan);
    });
    log({ group: "yenileme", op, size: n, unit: "ms", ...res, note: `yazılacak atıf: ${updates}; motor: ${[...modes].join(", ")}` });
    modes = new Set();
  }

  // Bibliography alone (citeproc state from the last render).
  log({ group: "kaynakça", op: "kaynakça (son çalışmadan sonra yeniden istenince)", size: n, unit: "ms", ...time(big ? 1 : reps, () => null, () => void renderer.bibliography()) });

  // The pane's work around planRefresh on every refresh.
  log({ group: "pencere-js", op: "çalıştırma, düz metin, Kısaltmalar", size: n, unit: "ms", ...time(big ? 1 : reps, () => null, () => paneExtras(base, found, plan0.updates, plan0.bibliography?.entries)) });

  // Preview of a citation being built (Atıf tab; every keystroke in Cilt/Sayfa).
  const r = rng(3);
  log({ group: "önizleme", op: "atıf önizleme (tek kaynak)", size: n, unit: "ms", ...time(50, () => th.works[Math.floor(r() * th.works.length)]!, (w) => void renderer.preview([{ id: w.key, locator: "45" }])) });
  // Include conversion of the basket and any volume/headword context in the document.
  log({ group: "önizleme", op: "sepet hazırlığı ve biçimleme", size: n, unit: "ms", ...time(50, () => th.works[Math.floor(r() * th.works.length)]!, (w) => {
    const refs = [{ id: w.key, locator: "45" }];
    renderer.previewWithItems(previewMap(base, { [w.key]: w }, refs, null, renderer.meta.isnad, renderer.language), refs);
  }) });

  // The document's own data (Office settings): serialise, size, parse.
  let json = "";
  log({ group: "belge-veri", op: "durumu yazma (JSON.stringify)", size: n, unit: "ms", ...time(big ? 2 : 5, () => null, () => void (json = JSON.stringify(documentState(base)))) });
  log({ group: "belge-veri", op: "durum boyutu", size: n, unit: "KB", stats: summarize([Buffer.byteLength(json) / 1024]) });
  log({ group: "belge-veri", op: "durumu okuma (parseState)", size: n, unit: "ms", ...time(big ? 2 : 5, () => null, () => void parseState(json)) });

  // Library copy in CustomXML (optional, off by default): pack and unpack the cited works.
  let xml = "";
  log({ group: "customxml", op: "kütüphane kopyası paketleme", size: n, unit: "ms", ...time(3, () => null, () => void (xml = packLibrary({ items: th.works, collections: [], searches: [], tagColors: [] }))) });
  log({ group: "customxml", op: "kütüphane kopyası boyutu", size: n, unit: "KB", stats: summarize([Buffer.byteLength(xml) / 1024]) });
  log({ group: "customxml", op: "kütüphane kopyası açma", size: n, unit: "ms", ...time(3, () => null, () => void unpackLibrary(xml)) });

  // Belgeyi denetle: citation checks over the order, İSNAD checks over the cited works.
  log({ group: "denetim", op: "atıf denetimi (checkCitations)", size: n, unit: "ms", ...time(big ? 2 : 5, () => null, () => void checkCitations(found, base)) });
  log({ group: "denetim", op: "eser denetimi (checkItem, hepsi)", size: n, unit: "ms", ...time(big ? 2 : 5, () => null, () => void th.works.forEach((w) => checkItem(w))) });
}

function searchBench(n: number): void {
  const items = library(n, 11);
  const heap0 = heapMb();
  let index = new SearchIndex();
  log({ group: "arama", op: "dizin kurma (kütüphane yükleme)", size: n, unit: "ms", ...time(3, () => null, () => void (index = new SearchIndex(items))) });
  log({ group: "bellek", op: "arama dizini (yığın artışı)", size: n, unit: "MB", stats: summarize([heapMb() - heap0]) });
  const r = rng(5);
  const queries = Array.from({ length: 200 }, () => {
    const w = items[Math.floor(r() * items.length)]!;
    const who = (w.creators[0]?.lastName ?? "").toLocaleLowerCase("tr");
    const title = (w.fields.title ?? "").split(/\s+/);
    const kind = r();
    // Author + a title word; a title fragment; a two-letter prefix (typing has just begun).
    return kind < 0.5 ? `${who} ${title[0] ?? ""}` : kind < 0.85 ? title.slice(0, 2).join(" ") : who.slice(0, 2);
  });
  let q = 0;
  log({ group: "arama", op: "kütüphanede arama (200 sorgu)", size: n, unit: "ms", ...time(queries.length, () => queries[q++ % queries.length]!, (s) => void index.search(s)) });
}

const env = environment();
console.log(`Künye çekirdek benchmark · ${env.commit}${env.dirty ? " (kirli)" : ""} · Node ${env.node} · ${env.cpu} × ${env.cores} · ${env.memoryGb} GB`);
if (!(globalThis as { gc?: unknown }).gc) console.log("Uyarı: --expose-gc yok; bellek ölçümleri gürültülü.");
const sizes = only ? [only] : CITATION_PROFILES.filter((n) => full || n <= 5000);
for (const n of [1000, 10000, 50000].filter((x) => !only || x === only)) searchBench(n);
for (const n of sizes) engineBench(n);

const stamp = env.date.slice(0, 16).replace(/[-:T]/g, "");
const out = new URL("bench/results/", root);
mkdirSync(out, { recursive: true });
const name = `core-${stamp}-${env.commit}${only ? `-${only}` : full ? "-full" : ""}`;
writeFileSync(new URL(`${name}.json`, out), JSON.stringify({ kind: "core", env, args: Object.fromEntries(args), rows }, null, 1));
const md = [
  `# Çekirdek benchmark ${env.date.slice(0, 10)} (${env.commit}${env.dirty ? ", kirli" : ""})`,
  "",
  `Ortam: Node ${env.node}, ${env.platform}, ${env.cpu} × ${env.cores}, ${env.memoryGb} GB${env.container ? ", kapsayıcı" : ""}. Word yok, tarayıcı yok.`,
  "",
  "| Grup | İşlem | Boyut | n | Ort. | P50 | P95 | P99 | En kötü | Birim | Ayrıntı |",
  "| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |",
  ...rows.map((r) => `| ${r.group} | ${r.op} | ${r.size.toLocaleString("tr-TR")} | ${r.stats.n} | ${fmt(r.stats.mean)} | ${fmt(r.stats.p50)} | ${fmt(r.stats.p95)} | ${fmt(r.stats.p99)} | ${fmt(r.stats.max)} | ${r.unit} | ${[r.breakdown && Object.keys(r.breakdown).length ? Object.entries(r.breakdown).map(([k, v]) => `${k} ${fmt(v)}`).join(", ") : "", r.note ?? ""].filter(Boolean).join("; ")} |`),
  "",
];
writeFileSync(new URL(`${name}.md`, out), md.join("\n"));
console.log(`\nSonuç: bench/results/${name}.json, .md`);
