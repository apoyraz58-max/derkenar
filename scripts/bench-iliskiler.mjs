// Şahıs kartında ilmî ilişkiler (W3.03): yerleşik DİA kataloğunda karşı tarafı arama ve 500 fişlik
// listeden kartın fişlerini kronolojisiyle çıkarma. Yapay fişler; kullanıcı verisi yok.
// Kullanım: node scripts/bench-iliskiler.mjs
import { build } from "esbuild";
import { readFile } from "node:fs/promises";
const out = new URL("../dist/iliskiler-gen.mjs", import.meta.url);
const entry = new URL("../dist/iliskiler-entry.ts", import.meta.url);
await import("node:fs/promises").then((fs) => fs.writeFile(entry, `export * from "../src/core/otorite/iliski-kayit.js";\nexport { parseCatalogCsv } from "../vefeyat/src/core/catalog.js";\nexport { fromCatalog } from "../src/core/otorite/sahis.js";\n`));
await build({ entryPoints: [entry.pathname], outfile: out.pathname, bundle: true, platform: "node", format: "esm", logLevel: "warning" });
const R = await import(out.href);
const catalog = R.parseCatalogCsv(await readFile(new URL("../vefeyat/data/catalog.csv", import.meta.url), "utf8"));
const time = (f) => { const s = performance.now(); const r = f(); return [performance.now() - s, r]; };
const med = (f) => { const t = []; let r; for (let k = 0; k < 7; k++) { const s = performance.now(); r = f(); t.push(performance.now() - s); } t.sort((a, b) => a - b); return [t[3], r]; };
const [first] = time(() => R.findPersons(catalog, "gazzali"));
const [msQ, hits] = med(() => R.findPersons(catalog, "ebu bekir razi"));
const [msMiss] = med(() => R.findPersons(catalog, "yokboyle bir ad"));
console.log(`katalog: ${catalog.length} şahıs; ilk arama (anahtarlar kurulur) ${first.toFixed(1)} ms`);
console.log(`sonraki arama: ${hits.length} sonuç, ortanca ${msQ.toFixed(1)} ms; sonuçsuz (bütün katalog taranır) ${msMiss.toFixed(1)} ms`);
const people = catalog.slice(0, 600).map(R.fromCatalog).filter(Boolean);
const self = people[0];
const src = { kind: "diger", title: "Yapay Tabakat", page: "1" };
let list = [];
for (let i = 1; i <= 500; i++) {
  const d = R.draftRelation({ choice: i % 3 ? "munazara:from" : "reddiye:to", self: i % 5 ? people[i] : self, other: people[i + 50] ?? people[i - 1], source: { ...src, page: String(i) }, certainty: "kuvvetli" });
  if (d.ok) list = R.addRelation(list, d.stored);
}
const ids = new Set([self.id]);
const [msCard, n] = med(() => { const mine = R.relationsOf(list, ids); for (const s of mine) R.relationFindings(s, self, ids); return mine.length; });
const [msParse] = med(() => R.parseRelations(JSON.parse(JSON.stringify(list))));
console.log(`fişler: ${list.length} kayıtlı, kartın şahsına ${n}; süzme + kronoloji ortanca ${msCard.toFixed(2)} ms; depodan okuma ${msParse.toFixed(1)} ms`);
