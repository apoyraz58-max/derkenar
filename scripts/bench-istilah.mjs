// Istılah terim yazımı denetiminin süresi (W3.05): derlenmiş DİA verisiyle (npm run build sonra).
//   node scripts/bench-istilah.mjs
import { build } from "esbuild";
await build({ entryPoints: [new URL("../src/core/istilah.ts", import.meta.url).pathname], outfile: new URL("../dist/istilah-gen.mjs", import.meta.url).pathname, bundle: true, platform: "node", format: "esm", logLevel: "warning" });
const I = await import(new URL("../dist/istilah-gen.mjs", import.meta.url).href);
const { readFileSync } = await import("node:fs");
const d = JSON.parse(readFileSync(new URL("../dist/addin/data/dia.json", import.meta.url), "utf8")).entries;
// Yapay metin: DİA tanımları (yayımlanmış kısa tanımlar) art arda, ≈1.500 sayfa (2.000 karakter/sayfa).
const defs = d.map((e) => e.d ?? "").join(" ");
let text = ""; while (text.length < 3_000_000) text += defs + " ";
const runs = [];
for (let i = 0; i < 5; i++) {
  let t = performance.now(); const idx = I.buildIndex(d); const b = performance.now() - t;
  t = performance.now(); const f = I.termFindings(text, idx); const c = performance.now() - t;
  runs.push([b, c, f.length]);
}
const med = (k) => runs.map((r) => r[k]).sort((a, b) => a - b)[2];
console.log(`metin ${(text.length / 1e6).toFixed(2)} M karakter; sözlük kurma ortanca ${med(0).toFixed(0)} ms; denetim ortanca ${med(1).toFixed(0)} ms; bulgu ${runs[0][2]}`);
