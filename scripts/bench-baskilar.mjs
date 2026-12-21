// Künye ID baskılar (W3.04): büyük kütüphanede bir eserin baskılarını bulma ve belgedeki karışık
// baskı denetimi. Yapay kayıtlar; kullanıcı verisi yok. Kullanım: node scripts/bench-baskilar.mjs
import { build } from "esbuild";
const out = new URL("../dist/baskilar-gen.mjs", import.meta.url);
await build({ entryPoints: [new URL("../src/core/baskilar.ts", import.meta.url).pathname], outfile: out.pathname, bundle: true, platform: "node", format: "esm", logLevel: "warning" });
const B = await import(out.href);
const LIB = 10000, REFS = 3000;
const item = (i) => ({ key: `K${i}`, itemType: "book", fields: { title: `Deneme Eseri ${i % 2500}: alt başlık`, publisher: "Yayınevi", place: "İstanbul", date: String(1950 + (i % 70)) }, creators: [{ creatorType: "author", lastName: `Müellifzâde${i % 2500}`, firstName: "Ahmed" }], tags: [], collections: [], relations: [], notes: [], dateAdded: "", dateModified: "", source: "manual" });
const lib = Array.from({ length: LIB }, (_, i) => item(i));
const recs = Array.from({ length: 60 }, (_, i) => [`KTP${String(i).padStart(10, "0")}`, `Müellifzâde7|Ahmed|a`, `Deneme Eseri 7`, "Y", "Ankara", String(1960 + i), "", "", "", "", "", "tr", i % 2 ? "iki" : "tek", "k10plus"]);
const byKey = new Map(lib.map((x) => [x.key, x]));
const refs = Array.from({ length: REFS }, (_, i) => ({ id: `K${(i * 7) % LIB}`, locator: String(i) }));
const med = (f) => { const t = []; let r; for (let k = 0; k < 5; k++) { const s = performance.now(); r = f(); t.push(performance.now() - s); } t.sort((a, b) => a - b); return [t[2], r]; };
const key = B.workKeyOfItem(lib[7]);
const [msE, eds] = med(() => B.editionsFor(key, lib, recs));
const [msM, mixed] = med(() => B.mixedEditions(refs, (k) => byKey.get(k)));
console.log(`baskılar: ${LIB} kayıtlık kütüphane + 60 katalog kaydı → ${eds.length} baskı, ortanca ${msE.toFixed(1)} ms`);
console.log(`karışık baskı denetimi: ${REFS} atıf → ${mixed.length} eser, ortanca ${msM.toFixed(1)} ms`);
// AC-W3.04-8: eser ilişkisinde karşı eser araması (10.000 kayıtlık kütüphane).
const [msW, found] = med(() => B.findLibraryWorks(lib, "deneme eseri 2499", ""));
const [msMiss] = med(() => B.findLibraryWorks(lib, "yokboyle", ""));
console.log(`karşı eser araması: ${found.length} eser, ortanca ${msW.toFixed(1)} ms; sonuçsuz (bütün kütüphane) ${msMiss.toFixed(1)} ms`);
// AC-W3.04-13: pasaj formunda eserin kütüphanedeki baskıları (her panel çiziminde) ve versiyon.
const self = B.workRefOfItem(lib[7]);
const [msEd, same] = med(() => lib.filter((it) => B.workKeyOfItem(it) === self.key));
const [msV] = med(() => eds.map((e) => B.editionVersion(e, self)));
console.log(`pasaj formu: ${LIB} kayıttan eserin ${same.length} baskısı, ortanca ${msEd.toFixed(1)} ms; ${eds.length} baskının versiyonu ${msV.toFixed(2)} ms`);
