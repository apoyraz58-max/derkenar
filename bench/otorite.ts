/**
 * Otorite ölçümü (Adım 11): DİA kataloğundan otorite kurma, dilimleme, tembel ad araması,
 * bağlamsal teşhis, kimlik türetme. Çalıştırma: npx tsx bench/otorite.ts
 */
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { parseCatalogCsv } from "../vefeyat/src/core/catalog.js";
import { LazyNameIndex, NameIndex, shardRecords } from "../src/core/otorite/dizin.js";
import { deriveId } from "../src/core/otorite/kimlik.js";
import { unify } from "../src/core/otorite/sahis.js";
import { ownPersons, personEntry } from "../src/core/otorite/liste.js";
import { cardBibliography, cardEditions } from "../src/core/otorite/kart.js";
import { candidatesFor, noteContext, resolveMention } from "../src/core/otorite/teshis.js";
import { skeleton } from "../src/core/otorite/ad.js";

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
const time = (f: () => void, n = 1) => { const t = performance.now(); for (let i = 0; i < n; i++) f(); return (performance.now() - t) / n; };

const csv = readFileSync("vefeyat/data/catalog.csv", "utf8");
const rows = parseCatalogCsv(csv);
let seq = 0;
const mint = () => `KP-B${String(++seq).padStart(11, "0")}X`;
const out: Record<string, string> = {};

const unifyMs: number[] = [];
let records = unify({ catalog: rows, mint }).records;
for (let i = 0; i < 5; i++) unifyMs.push(time(() => { records = unify({ catalog: rows, mint }).records; }));
out["DİA kataloğundan otorite (satır)"] = String(rows.length);
out["otorite kurma, ortanca ms"] = median(unifyMs).toFixed(1);
out["yeniden aktarım (değişiklik yok), ms"] = time(() => unify({ existing: records, catalog: rows, mint })).toFixed(1);

const shardMs = time(() => shardRecords(records), 3);
const shards = shardRecords(records);
const sizes = [...shards.values()].map((l) => l.length);
out["dilimleme, ms"] = shardMs.toFixed(1);
out["dilim sayısı / en büyük dilim"] = `${shards.size} / ${Math.max(...sizes)}`;

const json = JSON.stringify(records);
out["otorite JSON boyutu (MB)"] = (json.length / 1e6).toFixed(1);
const biggest = [...shards.entries()].sort((a, b) => b[1].length - a[1].length)[0]!;
out["en büyük dilimin JSON boyutu (KB)"] = (JSON.stringify(biggest[1]).length / 1e3).toFixed(0);

const names = records.slice(0, 2000).map((p) => p.names[0]!.value);
const lazy = new LazyNameIndex(async (s) => shards.get(s) ?? []);
const t0 = performance.now();
await lazy.find("Gazzâlî");
out["tembel dizin: ilk arama (dilim yükleme dahil), ms"] = (performance.now() - t0).toFixed(2);
const lookMs: number[] = [];
for (const n of names.slice(0, 500)) { const t = performance.now(); await lazy.find(n); lookMs.push(performance.now() - t); }
out["tembel dizin: arama ortanca / en kötü, ms"] = `${median(lookMs).toFixed(3)} / ${Math.max(...lookMs).toFixed(2)}`;
out["500 aramada yüklenen dilim"] = String(lazy.loaded);

const full = new NameIndex(records);
const resolveMs: number[] = [];
for (const n of names) {
  const c = candidatesFor(n, full.find(n));
  const t = performance.now();
  resolveMention(n, c, { text: `${n} bu meseleyi Hanefî fakihlerden farklı ele alır; fıkıh usulünde 505/1111 tarihinden sonra…`, datesNearby: [{ min: 1100, max: 1120 }] });
  resolveMs.push(performance.now() - t);
}
out["teşhis (adaylar bulunmuş), ortanca / en kötü, ms"] = `${median(resolveMs).toFixed(3)} / ${Math.max(...resolveMs).toFixed(2)}`;
const sample = records.slice(0, 9);
const claims = sample.map((p, i) => ({ person: p.id, title: "Yapay eser " + i, certainty: "kesin", sources: ["Yapay kaynak"] }));
const measured = Array.from({ length: 500 }, (_, i) => time(() => {
  const ctx = noteContext("Yapay", "Yapay (ö. 505/1111)\nYapay eser " + (i % 9) + ", s. " + i, claims);
  resolveMention("Yapay", sample, ctx);
}));
out["9 aday, 9 nispet, bağlam ve puanlama, ortanca ms"] = median(measured).toFixed(3);
out["kimlik türetme (SHA-256), µs"] = (time(() => deriveId("sahis", "dia", "gazzali"), 20000) * 1000).toFixed(1);
out["ad iskeleti, µs"] = (time(() => skeleton("Abū Ḥāmid Muḥammad b. Muḥammad al-Ghazālī"), 20000) * 1000).toFixed(1);
// Şahıslarım listesi (Vefeyât Katalog penceresi): yapay tablo, satırların yarısı DİA adlarıyla, dörtte biri DİA bağlantılı.
for (const n of [1000, 5000]) {
  const table = Array.from({ length: n }, (_, i) => {
    const c = rows[(i * 7) % rows.length]!;
    return i % 2 ? { dia: `Yapay Şahıs ${i}`, death: "1950", ei3: "", group: "Batılı" } : { dia: c.shortName, death: "500/1106", ei3: "", group: "Arap", ...(i % 4 === 0 ? { link: c.source } : {}) };
  });
  const local = Array.from({ length: 50 }, (_, i) => ({ shortName: `Yerel Kişi ${i}`, fullName: "", deathDate: "(ö. 1990)", description: "" }));
  const ms: number[] = [];
  for (let i = 0; i < 5; i++) ms.push(time(() => ownPersons({ catalog: rows, table, local })));
  out[`Şahıslarım: ${n} tablo + 50 yerel satır, ortanca ms`] = median(ms).toFixed(1);
  if (n === 5000) {
    const first = ownPersons({ catalog: rows, table, local });
    const decisions = first.entries.filter((e) => e.candidates.length).slice(0, 500).map((e, i) => ({ a: e.id, b: e.candidates[0]!.id, verdict: (i % 2 ? "ayni" : "farkli") as "ayni" | "farkli", at: "" }));
    out[`Şahıslarım: ${n} satır + ${decisions.length} karar, ms`] = time(() => ownPersons({ catalog: rows, table, local, decisions }), 3).toFixed(1);
    // Şahıs kartı (Word, açılınca): bir kişinin kaydı + 5.000 kayıtlık yapay kütüphanede eserleri.
    const person = rows.find((r) => r.shortName === "Gazzâlî") ?? rows[0]!;
    const library = Array.from({ length: 5000 }, (_, i) => ({
      key: `K${i}`,
      title: i % 50 === 0 ? `${person.shortName} üzerine yapay çalışma ${i}` : `Yapay kitap ${i}`,
      year: "2000",
      itemType: i % 3 ? "book" : "journalArticle",
      creators: [{ family: i % 100 === 0 ? person.shortName : `Yazar${i}`, given: i % 100 === 0 ? "" : "Ad", role: "author" }],
    }));
    const cardMs: number[] = [];
    for (let i = 0; i < 5; i++) cardMs.push(time(() => {
      const e = personEntry({ catalog: rows, table, local }, person);
      if (e) cardEditions(e.id, cardBibliography(e.record, library).authored);
    }));
    out["Şahıs kartı ilk açılış (dizin kurma dahil), ms"] = cardMs[0]!.toFixed(1);
    out[`Şahıs kartı: ${n} tablo satırı + 5.000 kütüphane kaydı, ortanca ms`] = median(cardMs).toFixed(1);
  }
}
out["RSS (MB)"] = (process.memoryUsage().rss / 1e6).toFixed(0);
console.log(JSON.stringify(out, null, 2));
