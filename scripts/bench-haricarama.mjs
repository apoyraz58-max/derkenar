// Haricî arama (W3.02) gerçek servislerle: süre, sonuç ve süzülen sayısı. Sorgular genel konu
// sözcükleridir; kullanıcı verisi gönderilmez. Kullanım: node scripts/bench-haricarama.mjs
import { build } from "esbuild";
const out = new URL("../dist/haricarama-gen.mjs", import.meta.url);
await build({ entryPoints: [new URL("../src/core/haricarama.ts", import.meta.url).pathname], outfile: out.pathname, bundle: true, platform: "node", format: "esm", logLevel: "warning" });
const H = await import(out.href);
const QUERIES = ["usul fıkıh tarihi", "istihsan", "gazzali kelam", "hadis tenkidi", "tasavvuf tarihi", "kuran tefsir usul", "maturidi", "islam hukuku 2015", "ibn sina metafizik", "osmanlı medrese"];
const rows = [];
for (const q of QUERIES) {
  const t0 = performance.now();
  const r = await H.searchExternal(q, new Set(), { timeoutMs: 20000 });
  const ms = Math.round(performance.now() - t0);
  const by = (s) => r.hits.filter((h) => h.source === s).length;
  rows.push({ q, ms, crossref: by("crossref"), k10plus: by("k10plus"), süzülen: r.dropped, hata: r.failed.map((f) => `${f.source}: ${f.error}`).join("; ") });
  console.log(q, "→", r.hits.slice(0, 3).map((h) => `${h.source}: ${h.item.fields.title} (${h.item.fields.date ?? "?"})`).join(" | "));
}
console.table(rows);
const ms = rows.map((r) => r.ms).sort((a, b) => a - b);
console.log("ortanca ms", ms[Math.floor(ms.length / 2)], "en çok", ms.at(-1));
