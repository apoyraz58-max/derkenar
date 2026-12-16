/** npx tsx bench/tabakat.ts — yapay metin, PDF dosyası veya ağ gerektirmez. */
import { performance } from "node:perf_hooks";
import { TextIndex } from "../desktop/kutuphane/metin-dizini.js";
import { findBiographies } from "../desktop/kutuphane/tabakat.js";

const index = new TextIndex(":memory:");
try {
  const ids = ["EK000001", "EK000002", "EK000003"];
  const started = performance.now();
  for (const id of ids) {
    index.begin(id, "KITAP001", id);
    for (let i = 1; i <= 1000; i++) {
      const text = (i % 100 ? "Başka bir başlık" : i + ". Yapay Fakih") + "\n" +
        "Nüsha karşılaştırması için hazırlanmış yapay metin. ".repeat(20);
      index.putPage(id, i, text, "metin");
    }
    index.finish(id, 1000, []);
  }
  const indexed = performance.now() - started;
  const samples: number[] = [];
  for (let i = 0; i < 21; i++) {
    const start = performance.now();
    for (const id of ids) {
      const r = findBiographies(index, "KITAP001", id, id, ["Yapay Fakih", "الفقيه التجريبي"]);
      if (r.hits.length !== 10 || r.truncated) throw new Error("Aday sayısı yanlış.");
    }
    samples.push(performance.now() - start);
  }
  const first = samples[0]!;
  samples.sort((a, b) => a - b);
  console.log({ indexed, first, median: samples[10], max: samples[20] });
} finally { index.close(); }
