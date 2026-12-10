/**
 * Büyük kütüphane ölçümü (docs/BENCHMARKS.md, "Künye Masaüstü"): yapay N kayıtlık kütüphanede
 * veri işçisinin işlem maliyeti. Arayüz ve Word bu ölçüme girmez.
 *
 * Çalıştırma: node desktop/app/test/olc.mjs [N=100000]
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { LibraryService } from "../../kutuphane/servis.js";
import type { Item } from "../../../src/core/zotero.js";

const N = Number(process.argv[2] ?? 100_000);
const dir = process.env.KUNYE_OLCUM_KLASOR ?? mkdtempSync(join(tmpdir(), "kunye-buyuk-"));
const words = ["ilm", "kelâm", "fıkıh", "usûl", "tefsîr", "hadîs", "tasavvuf", "felsefe", "târih", "dil", "edebiyat", "mantık", "ahlâk", "siyaset", "iktisat"];
const names = ["Gazzâlî", "İbn Sînâ", "Fârâbî", "Mâtürîdî", "Eş'arî", "İbn Teymiyye", "Şâtıbî", "İbn Haldûn", "Râzî", "Cüveynî", "Kuşeyrî", "Yılmaz", "Kaya", "Demir", "Şahin"];
const rnd = (() => { let s = 42; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
const pick = <T>(a: T[]) => a[Math.floor(rnd() * a.length)]!;

function item(i: number): Item {
  const key = `B${i.toString(36).toUpperCase().padStart(7, "0")}`;
  return {
    key, itemType: i % 3 ? "book" : "journalArticle",
    fields: { title: `${pick(words)} ${pick(words)} üzerine ${i}`, date: String(1900 + (i % 125)), publisher: "Yapay", place: "İstanbul", ...(i % 3 ? {} : { publicationTitle: `Yapay Dergi ${i % 40}` }) },
    creators: [{ creatorType: "author", lastName: pick(names), firstName: "Deneme" }],
    tags: i % 5 ? [] : [{ tag: pick(words) }], collections: i % 4 ? [] : [`KOL${String(i % 30).padStart(5, "0")}`], relations: [], notes: [],
    dateAdded: "2026-01-01T00:00:00Z", dateModified: "2026-01-01T00:00:00Z", source: "manual",
  };
}

const ms = (t: number) => Math.round((performance.now() - t) * 10) / 10;
const lib = new LibraryService({ dir });
let t = performance.now();
const BATCH = 5000;
for (let i = 0; i < N; i += BATCH) {
  lib.store.putMany(Array.from({ length: Math.min(BATCH, N - i) }, (_, j) => item(i + j)).map((it) => ({ kind: "item" as const, key: it.key, data: it as unknown as Record<string, unknown> })));
}
for (let c = 0; c < 30; c++) lib.saveCollection({ key: `KOL${String(c).padStart(5, "0")}`, name: `Koleksiyon ${c}` });
const out: Record<string, number | string> = { kayit: N, "yazma (toplu, ms)": ms(t) };
lib.close();

// Soğuk açılış: yeni süreçteki gibi
t = performance.now();
const s = new LibraryService({ dir });
out["açılış (ms)"] = ms(t);
const rss0 = process.memoryUsage().rss;
const time = (name: string, fn: () => unknown, n = 5) => {
  const xs: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = performance.now();
    fn();
    xs.push(performance.now() - a);
  }
  out[`${name} ilk (ms)`] = Math.round(xs[0]! * 10) / 10;
  xs.sort((a, b) => a - b);
  out[`${name} medyan (ms)`] = Math.round(xs[Math.floor(xs.length / 2)]! * 10) / 10;
};
t = performance.now();
s.overview();
out["genel bakış (ms)"] = ms(t);
t = performance.now();
s.list({ view: { kind: "all" }, sort: "title", limit: 200 });
out["ilk sayfa, başlığa göre (ms)"] = ms(t);
time("sonraki sayfa (önbellekli sıra)", () => s.list({ view: { kind: "all" }, sort: "title", offset: Math.floor(N / 2), limit: 200 }));
let k = 0;
time("sıralama değişimi (yazar)", () => s.list({ view: { kind: "all" }, sort: "creator", desc: (k++ % 2) === 1, limit: 200 }), 2);
time("koleksiyon görünümü", () => s.list({ view: { kind: "collection", key: `KOL${String(k++ % 30).padStart(5, "0")}` }, limit: 200 }), 3);
// Her ölçümde farklı sorgu: liste sırası önbelleği devreye girmez.
const two = ["gazzali kelam", "razi tefsir", "ibn sina felsefe", "satibi usul", "kuseyri tasavvuf"];
const one = ["ilm", "kelam", "fikih", "tarih", "mantik"];
let qi = 0, qj = 0;
time("arama iki sözcük (yazar + konu)", () => s.list({ view: { kind: "all" }, query: two[qi++ % two.length]!, limit: 200 }), 5);
time("arama tek sözcük (geniş sonuç)", () => s.list({ view: { kind: "all" }, query: one[qj++ % one.length]!, limit: 200 }), 5);
time("tek kayıt okuma", () => s.get("B0000ABC"), 20);
time("tek kayıt kaydetme", () => { const it = s.get("B0000ABC")!; s.save({ ...it, fields: { ...it.fields, volume: String(k++) } }); }, 10);
t = performance.now();
const dups = s.duplicates().length;
out["mükerrer denetimi, bütün kütüphane (ms)"] = ms(t);
out["mükerrer grubu"] = dups;
out["işçi belleği artışı, ölçüm boyunca (MB)"] = Math.round((process.memoryUsage().rss - rss0) / 1048576);
out["veri tabanı (MB)"] = Math.round(s.store.fileSize() / 1048576);
console.log(JSON.stringify(out, null, 1));
s.close();
