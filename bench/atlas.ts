/** npx tsx bench/atlas.ts — yapay kaynaklar, yerel hesaplama, ekran ve IPC hariç. */
import { performance } from "node:perf_hooks";
import { atlas, inventory, lineage, type Snapshot } from "../desktop/kutuphane/atlas.js";
import { fromCatalog } from "../src/core/otorite/sahis.js";

const rows = Array.from({ length: 1001 }, (_, i) => ({
  shortName: "Yapay " + i, fullName: "", originalName: "", description: "", deathDate: "",
  source: "https://islamansiklopedisi.org.tr/yapay-" + i,
}));
const ids = rows.map((r) => fromCatalog(r)!.id);
const data: Snapshot = { people: [], works: [], slips: rows.slice(1).map((second, i) => ({
  id: String(i), first: rows[i]!, second, findings: [],
  relation: { type: "hoca-talebe", from: ids[i]!, to: ids[i + 1]!, certainty: "muhtemel", sources: [{ kind: "kitap", title: "Yapay" }] },
})) };
const tsv = ["Sıra\tYer\tBölüm\tMetindeki yazım\tŞahıs (katalog)\tKatalogdaki tarih\tMetindeki tarih\tDurum\tKimlik kaynağı\tBağlantı",
  ...Array.from({ length: 10000 }, (_, i) => [i + 1, "", "", "", "Yapay", "", "", "Uyumlu", "", rows[i % 1000]!.source].join("\t"))].join("\n");
function measure(fn: () => void) {
  const times = Array.from({ length: 11 }, () => { const t = performance.now(); fn(); return performance.now() - t; });
  return times.sort((a, b) => a - b)[5]!.toFixed(2);
}
const graph = atlas(data);
if (lineage(graph.edges, ids[0]!, false).length !== 1000 || inventory(tsv).rows.length !== 1000) throw Error("Ölçüm girdisi bozuk");
console.log("Ortanca ms", { atlas: measure(() => atlas(data)), silsile: measure(() => lineage(graph.edges, ids[0]!, false)), dokum: measure(() => inventory(tsv)) });
