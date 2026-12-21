/**
 * Connector ölçümü (docs/BENCHMARKS.md, "Künye Connector"): sayfadan künye çıkarma süresi ve
 * masaüstü tarafında denetim/kaydetme maliyeti (yapay N kayıtlık kütüphane). Tarayıcı ve ağ
 * bu ölçüme girmez; uçtan uca süreler connector/test/uctan-uca.mjs'tedir.
 *
 * Çalıştırma: node connector/test/olc.mjs [N=100000]
 */
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { checkCandidate, saveCandidate } from "../../desktop/kutuphane/connector.js";
import { CatalogService } from "../../desktop/kutuphane/katalog.js";
import { LibraryService } from "../../desktop/kutuphane/servis.js";
import { extractCandidates, type PageSnapshot } from "../../src/core/sayfa-kunye.js";
import type { Item } from "../../src/core/zotero.js";

const N = Number(process.argv[2] ?? 100_000);
const root = process.env.KUNYE_KOK!;
const out: Record<string, number | string> = { kayit: N };
const stat = (name: string, xs: number[]) => {
  xs.sort((a, b) => a - b);
  out[`${name} medyan (ms)`] = Math.round(xs[Math.floor(xs.length / 2)]! * 100) / 100;
  out[`${name} en kötü (ms)`] = Math.round(xs[xs.length - 1]! * 100) / 100;
};
const time = (fn: () => unknown, n: number) => Array.from({ length: n }, () => { const a = performance.now(); fn(); return performance.now() - a; });
const timeA = async (fn: () => Promise<unknown>, n: number) => { const xs: number[] = []; for (let i = 0; i < n; i++) { const a = performance.now(); await fn(); xs.push(performance.now() - a); } return xs; };

// 1. Çıkarma: gerçek DergiPark sayfası ve sınırı dolduran yapay sayfa (500 meta, 20 JSON-LD, 100 COinS).
const dp = JSON.parse(readFileSync(join(root, "test/connector/ornek/dergipark-makale.json"), "utf8")) as PageSnapshot;
stat("çıkarma, DergiPark makalesi", time(() => extractCandidates(dp), 200));
const big: PageSnapshot = {
  url: "https://ornek.invalid/x", title: "Yapay", lang: "tr",
  metas: Array.from({ length: 500 }, (_, i) => ({ name: i % 2 ? "citation_author" : "citation_keywords", content: `Yazar ${i}, Deneme` })).concat([{ name: "citation_title", content: "Yapay büyük sayfa" }]),
  jsonld: Array.from({ length: 20 }, (_, i) => JSON.stringify({ "@type": "ScholarlyArticle", name: `Makale ${i}`, author: [{ name: `Yazar ${i}` }], isPartOf: { "@type": "PublicationIssue", isPartOf: { "@type": "Periodical", name: "Dergi" } } })),
  coins: Array.from({ length: 100 }, (_, i) => `ctx_ver=Z39.88-2004&rft_val_fmt=info%3Aofi%2Ffmt%3Akev%3Amtx%3Abook&rft.btitle=Kitap+${i}&rft.au=Yazar+${i}&rft.date=2001`),
};
stat("çıkarma, sınırı dolduran sayfa", time(() => extractCandidates(big), 50));

// 2. Masaüstü: N kayıtlık kütüphanede denetim ve kaydetme.
void (async () => {
const dir = mkdtempSync(join(tmpdir(), "kunye-connector-olc-"));
const lib = new LibraryService({ dir });
const item = (i: number): Item => ({
  key: `B${i.toString(36).toUpperCase().padStart(7, "0")}`, itemType: i % 3 ? "book" : "journalArticle",
  fields: { title: `Yapay eser ${i} üzerine`, date: String(1900 + (i % 125)), publisher: "Yapay", ...(i % 3 ? {} : { publicationTitle: `Yapay Dergi ${i % 40}`, DOI: `10.9999/yapay.${i}` }) },
  creators: [{ creatorType: "author", lastName: `Yazar${i % 997}`, firstName: "Deneme" }], tags: [], collections: [], relations: [], notes: [],
  dateAdded: "2026-01-01T00:00:00Z", dateModified: "2026-01-01T00:00:00Z", source: "manual",
});
for (let i = 0; i < N; i += 5000) lib.store.putMany(Array.from({ length: Math.min(5000, N - i) }, (_, j) => item(i + j)).map((it) => ({ kind: "item" as const, key: it.key, data: it as unknown as Record<string, unknown> })));
const cat = new CatalogService({ bundledDir: join(dir, "yok"), cacheDir: join(dir, "onbellek"), remote: null });
const cand = extractCandidates(dp)[0]!;
let k = 0;
const fresh = () => ({ ...cand.item, fields: { ...cand.item.fields, title: `${cand.item.fields.title} ${k++}`, DOI: `10.9999/yeni.${k}` } });
global.gc?.();
const rss0 = process.memoryUsage().rss;
let t0 = performance.now();
await checkCandidate(lib, cat, { item: fresh() });
out["ilk denetim, dizin kurulumu dahil (ms)"] = Math.round(performance.now() - t0);
global.gc?.();
out["dizin kurulumunun bellek farkı, RSS (MB)"] = Math.round((process.memoryUsage().rss - rss0) / 1048576);
stat("denetim, yeni aday", await timeA(() => checkCandidate(lib, cat, { item: fresh() }), 10));
const dupe = item(Math.floor(N / 2) - (Math.floor(N / 2) % 3));
stat("denetim, kütüphanede olan (DOI)", await timeA(() => checkCandidate(lib, cat, { item: { ...dupe, key: "XXXXXXXX" }, doi: dupe.fields.DOI! }), 10));
stat("kaydetme, yeni", time(() => saveCandidate(lib, fresh()), 10));
stat("kaydetme, mükerrer (yeni kayıt açılmaz)", time(() => saveCandidate(lib, { ...dupe, key: "XXXXXXXX" }), 10));
lib.close();
console.log(JSON.stringify(out, null, 1));
})();
