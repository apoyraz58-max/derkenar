/**
 * Veri katmanı ölçümü (ADR-0003): SQLite + FTS5 ile çekirdek SearchIndex karşılaştırması ve
 * eşitleme hızı. Çalıştırma: node desktop/prototip/olcum/calistir.mjs veri [--n=10000,50000,200000]
 */
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { library } from "../../../bench/lib/corpus.js";
import { summarize } from "../../../bench/lib/stats.js";
import { SearchIndex } from "../../../src/core/search.js";
import type { Item } from "../../../src/core/zotero.js";
import { MemoryStore, syncPair } from "../../veri/esitleme.js";
import { SqliteStore, type Tokenizer } from "../../veri/sqlite-depo.js";

const arg = process.argv.find((a) => a.startsWith("--n="));
const SIZES = arg ? arg.slice(4).split(",").map(Number) : [10_000, 50_000, 200_000];
/** Önek sorguları ve iki iç-dizgi (infix) sorgusu: "turidi", "tazan". */
const QUERIES = ["maturidi", "ihya", "yilmaz kelam", "tefsir", "mustafa", "nesefi tevhid", "isam yayinlari", "kelam 1982", "semerkandi", "usul", "turidi", "tazan"];
const REPEAT = 15;

const ms = (t0: bigint) => Number(process.hrtime.bigint() - t0) / 1e6;
const asData = (i: Item) => i as unknown as Record<string, unknown>;

function timeQueries(fn: (q: string) => string[]) {
  const samples: number[] = [];
  for (let r = 0; r < REPEAT; r++) for (const q of QUERIES) { const t = process.hrtime.bigint(); fn(q); samples.push(ms(t)); }
  return summarize(samples.sort((a, b) => a - b));
}

const rows: string[] = [];
for (const n of SIZES) {
  const lib = library(n, 11);
  // Çekirdek (eklentinin bugünkü bellek içi araması)
  let t = process.hrtime.bigint();
  const core = new SearchIndex(lib);
  const coreBuild = ms(t);
  const coreQ = timeQueries((q) => core.search(q, 20).map((h) => h.item.key));

  for (const tok of ["unicode61", "trigram"] as Tokenizer[]) {
    const dir = mkdtempSync(join(tmpdir(), "kunye-olcum-"));
    const s = new SqliteStore({ path: join(dir, "k.sqlite"), tokenizer: tok, replicaId: "masaustu" });
    t = process.hrtime.bigint();
    s.putMany(lib.map((i) => ({ kind: "item" as const, key: i.key, data: asData(i) })));
    const insert = ms(t);
    s.db.exec("PRAGMA wal_checkpoint(TRUNCATE)");
    const size = s.fileSize();
    const q = timeQueries((x) => s.search(x, 20).map((i) => i.key));
    // Eşlik: ilk 20 sonuç aynı mı, çekirdeğin bulduğu kayıtların ne kadarını buluyor?
    let same = 0, recallNum = 0, recallDen = 0;
    const misses: string[] = [];
    for (const x of QUERIES) {
      const a = core.search(x, 20).map((h) => h.item.key);
      const b = s.search(x, 20).map((i) => i.key);
      if (a.join() === b.join()) same++; else misses.push(x);
      const all = new Set(core.search(x, 100000).map((h) => h.item.key));
      const got = new Set(s.search(x, 100000).map((i) => i.key));
      recallDen += all.size;
      for (const k of all) if (got.has(k)) recallNum++;
    }
    // Soğuk açılış: dosyayı yeniden açıp ilk sorgu
    s.close();
    t = process.hrtime.bigint();
    const s2 = new SqliteStore({ path: join(dir, "k.sqlite"), tokenizer: tok });
    s2.search("maturidi", 20);
    const cold = ms(t);
    s2.close();
    rmSync(dir, { recursive: true, force: true });
    rows.push(`| ${n.toLocaleString("tr")} | SQLite FTS5 ${tok} | ${insert.toFixed(0)} ms | ${(size / 1048576).toFixed(1)} MB | ${(q.p50 ?? 0).toFixed(2)} / ${(q.p95 ?? 0).toFixed(2)} ms | ${cold.toFixed(0)} ms | ${same}/${QUERIES.length}${misses.length ? " (" + misses.join(", ") + ")" : ""} | ${((100 * recallNum) / Math.max(1, recallDen)).toFixed(1)} % |`);
  }
  rows.push(`| ${n.toLocaleString("tr")} | Çekirdek SearchIndex (bellek) | ${coreBuild.toFixed(0)} ms (dizin) | — | ${(coreQ.p50 ?? 0).toFixed(2)} / ${(coreQ.p95 ?? 0).toFixed(2)} ms | — | taban | taban |`);
}

console.log("\n| Kayıt | Yöntem | Yazma/dizin | Dosya | Arama p50 / p95 | Soğuk açılış + ilk arama | İlk 20 aynı | Çekirdek sonuçlarını bulma |");
console.log("| --- | --- | --- | --- | --- | --- | --- | --- |");
for (const r of rows) console.log(r);

// Eşitleme hızı
const syncRows: string[] = [];
for (const n of [10_000, 50_000]) {
  const lib = library(n, 5);
  const word = new MemoryStore("word-1");
  for (const i of lib) word.put("item", i.key, asData(i));
  const dir = mkdtempSync(join(tmpdir(), "kunye-sync-"));
  const desk = new SqliteStore({ path: join(dir, "k.sqlite"), replicaId: "masaustu" });
  let k = 0;
  let t = process.hrtime.bigint();
  syncPair(word, desk, { freshKey: () => `Z${++k}` });
  const first = ms(t);
  const live = word.live();
  for (let i = 0; i < 100; i++) { const e = live[i * 7]!; word.put("item", e.key, { ...e.data!, fields: { ...(e.data!.fields as object), title: "değişti " + i } }, e.uid); }
  t = process.hrtime.bigint();
  const r = syncPair(word, desk, { freshKey: () => `Z${++k}` });
  const inc = ms(t);
  t = process.hrtime.bigint();
  syncPair(word, desk, { freshKey: () => `Z${++k}` });
  const idle = ms(t);
  desk.close();
  rmSync(dir, { recursive: true, force: true });
  syncRows.push(`| ${n.toLocaleString("tr")} | ${first.toFixed(0)} ms | ${inc.toFixed(1)} ms (${r.sentChanges} değişiklik) | ${idle.toFixed(1)} ms |`);
}
console.log("\n| Kütüphane | İlk eşitleme (hepsi) | 100 değişiklik | Değişiklik yokken |");
console.log("| --- | --- | --- | --- |");
for (const r of syncRows) console.log(r);
