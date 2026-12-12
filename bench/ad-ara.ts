/**
 * 11H alfabeler arası ad araması ölçümü: DİA kataloğunun ilk 5.000 şahsı (Latin ve Arap
 * harfli adlarıyla), Şahıslarım'daki gibi kayıt başına önceden hesaplanan anahtarlar.
 * Çalıştırma: npx tsx bench/ad-ara.ts
 */
import { readFileSync } from "node:fs";
import { performance } from "node:perf_hooks";
import { parseCatalogCsv } from "../vefeyat/src/core/catalog.js";
import { bestMatch, findArabicName, keysOf } from "../src/core/otorite/ad-ara.js";

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)]!;
const rows = parseCatalogCsv(readFileSync("vefeyat/data/catalog.csv", "utf8")).slice(0, 5000);
const names = rows.map((r) => [r.shortName, r.fullName, r.originalName].filter(Boolean));

let t = performance.now();
const keys = names.map((list) => list.map(keysOf));
const keyMs = performance.now() - t;

const queries = ["Gazali", "Ghazali", "al-Ghazālī", "الغزالي", "Ibn Taymiyya", "ابن تيمية", "Razi", "Ebu Hanife", "Abū Ḥanīfa", "xyzq"];
const searchMs: number[] = [];
const hits: Record<string, number> = {};
for (let round = 0; round < 11; round++) {
  for (const q of queries) {
    t = performance.now();
    const qk = keysOf(q);
    let n = 0;
    for (const k of keys) if (bestMatch(qk, k)) n++;
    searchMs.push(performance.now() - t);
    hits[q] = n;
  }
}

const text = ("قال أَبُو حَامِدٍ الْغَزَالِيُّ في كتابه، ثم قال ابن رشد. ").repeat(500);
const findMs: number[] = [];
for (let i = 0; i < 11; i++) { t = performance.now(); findArabicName(text, "أبو حامد الغزالي"); findMs.push(performance.now() - t); }

console.log(JSON.stringify({
  "şahıs": rows.length,
  "anahtar hazırlama (5.000 şahıs), ms": keyMs.toFixed(1),
  "bir arama (5.000 şahıs), ortanca / en kötü ms": `${median(searchMs).toFixed(2)} / ${Math.max(...searchMs).toFixed(2)}`,
  "Arap harfli metinde ad bulma (≈30.000 karakter), ortanca ms": median(findMs).toFixed(2),
  "eşleşen şahıs sayısı": hits,
}, null, 2));
