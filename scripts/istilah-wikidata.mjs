// Istılah (W3.05): sözlükteki DİA terimlerinin Arapça ve İngilizce adları Wikidata'dan (CC0).
// Eşleşme yalnız Wikidata'nın "TDV İslâm Ansiklopedisi ID" (P7314) değeri DİA maddesinin web
// adresiyle bire bir aynıysa; bölüm adresleri ("kiyas#1") belirsiz olduğundan alınmaz.
// Wikidata etiketleri topluluk eseridir, EI3 yazımıyla denetlenmemiştir; arayüz bunu yazar.
//   npm run build && node scripts/istilah-wikidata.mjs  →  data/istilah/wikidata.json
import { build } from "esbuild";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";

const root = new URL("../", import.meta.url);
const gen = new URL("dist/istilah-gen.mjs", root).pathname;
await build({ entryPoints: [new URL("src/core/istilah.ts", root).pathname], outfile: gen, bundle: true, platform: "node", format: "esm", logLevel: "warning" });
const I = await import(gen);
const dia = JSON.parse(readFileSync(new URL("dist/addin/data/dia.json", root), "utf8")).entries;
const terms = dia.filter(I.isTermEntry).filter((e) => e.web && !e.web.includes("#"));
const bySlug = new Map(terms.map((e) => [e.web, e.n]));
const slugs = [...bySlug.keys()];
const out = {};
const q = (values) => `SELECT ?id ?item ?ar ?en (GROUP_CONCAT(DISTINCT ?arAlt; separator="|") AS ?arAlts) (GROUP_CONCAT(DISTINCT ?enAlt; separator="|") AS ?enAlts) WHERE {
  VALUES ?id { ${values.map((v) => JSON.stringify(v)).join(" ")} }
  ?item wdt:P7314 ?id .
  OPTIONAL { ?item rdfs:label ?ar FILTER(LANG(?ar) = "ar") }
  OPTIONAL { ?item rdfs:label ?en FILTER(LANG(?en) = "en") }
  OPTIONAL { ?item skos:altLabel ?arAlt FILTER(LANG(?arAlt) = "ar") }
  OPTIONAL { ?item skos:altLabel ?enAlt FILTER(LANG(?enAlt) = "en") }
} GROUP BY ?id ?item ?ar ?en`;
for (let i = 0; i < slugs.length; i += 150) {
  const body = new URLSearchParams({ query: q(slugs.slice(i, i + 150)) });
  let res;
  for (let attempt = 0; attempt < 4; attempt++) {
    res = await fetch("https://query.wikidata.org/sparql", { method: "POST", body, headers: { Accept: "application/sparql-results+json", "User-Agent": "KunyeTermDictionary/0.1 (offline academic add-in)" } });
    if (res.ok) break;
    await new Promise((r) => setTimeout(r, 2000 * (attempt + 1)));
  }
  if (!res.ok) throw new Error(`Wikidata ${res.status}`);
  const rows = (await res.json()).results.bindings;
  // Bir DİA adresine birden çok Wikidata öğesi bağlıysa belirsiz: alınmaz.
  const count = new Map();
  for (const r of rows) count.set(r.id.value, (count.get(r.id.value) ?? 0) + 1);
  for (const r of rows) {
    if (count.get(r.id.value) !== 1) continue;
    const e = { q: r.item.value.replace(/^.*\//, "") };
    if (r.ar?.value) e.ar = r.ar.value;
    if (r.en?.value) e.en = r.en.value;
    const arAlt = (r.arAlts?.value ?? "").split("|").filter((x) => x && x !== e.ar);
    const enAlt = (r.enAlts?.value ?? "").split("|").filter((x) => x && x !== e.en);
    if (arAlt.length) e.arAlt = arAlt.slice(0, 5);
    if (enAlt.length) e.enAlt = enAlt.slice(0, 5);
    if (e.ar || e.en) out[bySlug.get(r.id.value)] = e;
  }
  await new Promise((r) => setTimeout(r, 1000));
}
mkdirSync(new URL("data/istilah/", root), { recursive: true });
const file = { source: "Wikidata (CC0 1.0), P7314 TDV İslâm Ansiklopedisi ID", retrieved: new Date().toISOString().slice(0, 10), note: "Topluluk etiketleri; EI3 yazımıyla denetlenmemiştir.", entries: out };
writeFileSync(new URL("data/istilah/wikidata.json", root), JSON.stringify(file, null, 0) + "\n");
console.log(`${terms.length} terim adresi soruldu; ${Object.keys(out).length} terimde Arapça ya da İngilizce ad.`);
