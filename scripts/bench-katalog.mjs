// Yerleşik katalog aramasının indirme maliyeti: sabit sorgu listesiyle, derlenmiş bir veri
// klasöründe (dist/addin/data) her aramanın istediği dosya sayısı, ham ve gzip bayt, sonuç
// kimlikleri. İki klasör verilirse sonuçların aynı olup olmadığı da karşılaştırılır.
//   node scripts/bench-katalog.mjs dist/addin/data [başka/data] [--json çıktı.json]
// Ölçülen yerel diskten okuma ve sıkıştırma boyutudur; ağ süresi değildir.
import { build } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { pathToFileURL } from "node:url";

const root = new URL("../", import.meta.url);
const args = process.argv.slice(2);
const ji = args.indexOf("--json");
const jsonOut = ji >= 0 ? args.splice(ji, 2)[1] : null;
const dirs = args.length ? args : ["dist/addin/data"];

export const QUERIES = [
  "kur'an tefsir", "türk tarihi", "hadis usulü", "gazali ihya", "ibn teymiyye", "tasavvuf",
  "islam hukuku", "osmanlı medrese", "fıkıh usulü", "kelam", "mutezile", "eş'ari",
  "maturidi te'vilat", "beyzavi", "buhari sahih", "zemahşeri keşşaf", "fahreddin razi",
  "ibn sina", "farabi", "ibn rüşd", "taftazani", "siyer", "kerbela", "din eğitimi",
  "değerler eğitimi", "türkiye", "karar", "sabri erturhan", "umdetul kari", "takrir",
];

const tmp = new URL("dist/bench-katalog-gen.mjs", root);
await build({
  stdin: {
    contents: `export * from "./src/core/sharded.ts"; export { rankArticles, rankBooks, initialMatch } from "./src/core/builtin.ts";`,
    resolveDir: root.pathname, loader: "ts",
  },
  outfile: tmp.pathname, bundle: true, platform: "node", format: "esm", logLevel: "warning",
});
const { ShardedCatalog, shardedSearch, rankArticles, rankBooks, initialMatch } = await import(pathToFileURL(tmp.pathname).href);

async function run(dir) {
  const rows = [];
  for (const q of QUERIES) {
    const files = [];
    const load = async (p) => {
      const buf = readFileSync(new URL(`${dir.replace(/\/?$/, "/")}${p}`, root));
      files.push({ p, raw: buf.length, gz: p.endsWith("meta.json") ? 0 : gzipSync(buf).length });
      return JSON.parse(buf.toString("utf8"));
    };
    // Her sorgu soğuk önbellekle (eklentinin ilk araması gibi); meta sayılmaz (bir kez iner).
    const art = new ShardedCatalog("makale", load);
    const book = new ShardedCatalog("kitap", load);
    const t = performance.now();
    const [a, b] = await Promise.all([
      shardedSearch(art, rankArticles, q, 15, initialMatch),
      shardedSearch(book, rankBooks, q, 15),
    ]);
    const ms = performance.now() - t;
    const data = files.filter((f) => !f.p.endsWith("meta.json"));
    rows.push({
      q, ms,
      req: data.length,
      raw: data.reduce((s, f) => s + f.raw, 0),
      gz: data.reduce((s, f) => s + f.gz, 0),
      ids: [...a.recs.map((r) => r[0]), ...b.recs.map((r) => r[0])],
      total: [a.total, b.total],
    });
  }
  return rows;
}

const kb = (n) => `${(n / 1024).toFixed(0)} KB`;
const med = (xs) => { const s = [...xs].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
const results = [];
for (const dir of dirs) {
  const rows = await run(dir);
  results.push({ dir, rows });
  console.log(`\n${dir}`);
  for (const r of rows) console.log(`  ${r.q.padEnd(20)} ${String(r.req).padStart(3)} istek  ${kb(r.raw).padStart(8)} ham  ${kb(r.gz).padStart(7)} gzip`);
  const sum = (k) => rows.reduce((s, r) => s + r[k], 0);
  console.log(`  TOPLAM ${sum("req")} istek, ${kb(sum("raw"))} ham, ${kb(sum("gz"))} gzip; ortanca ${kb(med(rows.map((r) => r.gz)))} gzip, en çok ${kb(Math.max(...rows.map((r) => r.gz)))} gzip`);
}
if (results.length > 1) {
  const [x, y] = results;
  const diff = x.rows.filter((r, i) => JSON.stringify([r.ids, r.total]) !== JSON.stringify([y.rows[i].ids, y.rows[i].total]));
  console.log(diff.length ? `\nSONUÇ FARKI: ${diff.map((r) => r.q).join(", ")}` : "\nSonuçlar ve toplamlar aynı.");
  if (diff.length) process.exitCode = 1;
}
if (jsonOut) writeFileSync(jsonOut, JSON.stringify(results, null, 1));
