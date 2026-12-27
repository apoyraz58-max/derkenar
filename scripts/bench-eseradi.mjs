// Kitap adları denetiminin süresi (W3.07): derlenmiş DİA verisiyle (npm run build sonra).
//   node scripts/bench-eseradi.mjs
import { build } from "esbuild";
await build({ entryPoints: [new URL("../src/core/eseradi.ts", import.meta.url).pathname], outfile: new URL("../dist/eseradi-gen.mjs", import.meta.url).pathname, bundle: true, platform: "node", format: "esm", logLevel: "warning" });
const E = await import(new URL("../dist/eseradi-gen.mjs", import.meta.url).href);
const { readFileSync } = await import("node:fs");
const d = JSON.parse(readFileSync(new URL("../dist/addin/data/dia.json", import.meta.url), "utf8")).entries;
// ≈1.500 sayfa: DİA'nın yayımlanmış kısa tanımları; kütüphane: 5.000 yapay kayıt.
const defs = d.map((e) => e.d ?? "").join(" ");
let text = ""; while (text.length < 3_000_000) text += defs + " ";
const words = [...new Set(defs.match(/\p{Lu}\p{Ll}{4,}/gu))];
const records = Array.from({ length: 5000 }, (_, i) => ({ key: `K${i}`, cited: i % 10 === 0, title: [0, 7, 13].map((k) => words[(i * 31 + k * 101) % words.length]).join(" ") }));
const catalog = JSON.parse(readFileSync(new URL("../dist/addin/istilah/eserler.json", import.meta.url), "utf8")).entries;
const runs = [];
let r, t;
for (let i = 0; i < 3; i++) {
  let s = performance.now(); t = E.buildTitles(d, records, catalog); const a = performance.now() - s;
  s = performance.now(); r = E.checkTitles(text, t); runs.push([a, performance.now() - s]);
}
// DİA usulüne çevirinin denetimi: aynı eserin DİA madde başlığıyla harf harf (büyük-küçük harf dışında) uyuşma.
{
  const low = (x) => x.toLocaleLowerCase("tr").replace(/[-‐]/g, "-");
  let same = 0; const off = [];
  for (const w of E.buildTitles(d, [], catalog).works.values()) {
    const dia = w.filter((x) => x.source === "dia" && x.about?.includes(" ") && !x.about.includes("adlı")).map((x) => low(x.title));
    const cat = w.filter((x) => x.source !== "dia" && x.source !== "atif").map((x) => low(x.title));
    if (!dia.length || !cat.length) continue;
    if (cat.some((c) => dia.includes(c))) same++; else off.push(`${dia[0]} ≠ ${cat[0]}`);
  }
  console.log(`DİA başlığıyla aynı eser: ${same} uyuşan, ${off.length} farklı`); if (process.argv[2]) console.log(off.join("\n"));
}
const med = (k) => runs.map((x) => x[k]).sort((a, b) => a - b)[1];
console.log(`DİA eser maddesi ${d.filter(E.isWorkEntry).length}; tanımlarda ${new Set(d.flatMap((e) => E.worksInText(e.d ?? ""))).size} eser; katalog ${catalog.length}; aranan ayrı ad ${E.buildTitles(d, [], catalog).works.size}; metin ${(text.length / 1e6).toFixed(2)} M karakter; dizin ortanca ${med(0).toFixed(0)} ms; denetim ortanca ${med(1).toFixed(0)} ms; ${r.places} yer`);
if (process.argv[2]) for (const f of E.checkTitles(defs, E.buildTitles(d, [], catalog)).findings) console.log(f.from, "→", f.options.map((o) => o.text).join(" / "), f.count, f.doubt ?? "KESİN");
