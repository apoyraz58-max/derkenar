/**
 * Künye Masaüstü derlemesi: dist/ altına ana süreç, preload, veri işçisi, arayüz ve uygulamayla
 * gelen veri (CSL stilleri, DİA maddeleri, Vefeyât katalogları).
 *
 * DİA verisi data/builtin/dia.rdf.gz'den eklentiyle aynı dönüşümle üretilir. Makale ve kitap katalogları (530 MB) pakete konmaz; gerektikçe parça parça
 * indirilir ve önbellekte kalır (desktop/kutuphane/katalog.ts).
 */
import { copyFileSync, cpSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { gunzipSync } from "node:zlib";
import { join } from "node:path";
import { build } from "esbuild";

const here = import.meta.dirname;
const root = join(here, "..", "..");
const dist = join(here, "dist");
rmSync(dist, { recursive: true, force: true });
mkdirSync(dist, { recursive: true });

const node = { bundle: true, platform: "node", format: "cjs", target: "node22", external: ["electron"], logLevel: "warning", absWorkingDir: here, loader: { ".csl": "text", ".xml": "text" } };
// node:sqlite modülü import.meta.url ile yüklenir: CommonJS çıktısında karşılığı.
const meta = { define: { "import.meta.url": "__kunyeMetaUrl" }, banner: { js: "const __kunyeMetaUrl = require(\"node:url\").pathToFileURL(__filename).href;" } };
await build({ ...node, ...meta, entryPoints: ["src/ana/main.ts"], outfile: "dist/main.cjs" });
await build({ ...node, ...meta, entryPoints: ["src/isci/isci.ts"], outfile: "dist/isci.cjs" });
await build({ ...node, ...meta, entryPoints: ["src/metin/metin.ts"], outfile: "dist/metin.cjs" });
await build({ ...node, entryPoints: ["src/preload.ts"], outfile: "dist/preload.cjs" });
await build({ bundle: true, platform: "browser", format: "iife", target: "chrome130", logLevel: "warning", absWorkingDir: here, entryPoints: ["src/arayuz/uygulama.ts"], outfile: "dist/arayuz.js" });
for (const f of ["index.html", "app.css"]) copyFileSync(join(here, "src/arayuz", f), join(dist, f));

// pdf.js: arayüz için modern derleme (Chromium), metin işçisi için Node uyumlu derleme. Yazı tipi
// ve karakter eşlem dosyaları (cmaps) ağ yerine uygulamadan okunur.
const pdfjsRoot = join(root, "node_modules/pdfjs-dist");
mkdirSync(join(dist, "pdfjs"), { recursive: true });
for (const f of ["pdf.min.mjs", "pdf.worker.min.mjs"]) copyFileSync(join(pdfjsRoot, "build", f), join(dist, "pdfjs", f));
cpSync(join(pdfjsRoot, "cmaps"), join(dist, "pdfjs/cmaps"), { recursive: true });
cpSync(join(pdfjsRoot, "standard_fonts"), join(dist, "pdfjs/standard_fonts"), { recursive: true });
mkdirSync(join(dist, "pdfjs-node"), { recursive: true });
for (const f of ["pdf.mjs", "pdf.worker.mjs"]) copyFileSync(join(pdfjsRoot, "legacy/build", f), join(dist, "pdfjs-node", f));
cpSync(join(pdfjsRoot, "standard_fonts"), join(dist, "pdfjs-node/standard_fonts"), { recursive: true });
copyFileSync(join(pdfjsRoot, "LICENSE"), join(dist, "pdfjs/LICENSE"));

// Uygulamayla gelen veri
const veri = join(dist, "veri");
mkdirSync(join(veri, "styles"), { recursive: true });
for (const f of readdirSync(join(root, "data/styles"))) if (/\.(csl|xml)$/.test(f)) copyFileSync(join(root, "data/styles", f), join(veri, "styles", f));
// DİA maddeleri: eklenti derlemesiyle aynı dönüşüm (scripts/builtin.ts diaFromRdf; yalnız okunur).
{
  const gen = join(dist, "dia-gen.mjs");
  await build({ entryPoints: [join(root, "scripts/builtin.ts")], outfile: gen, bundle: true, platform: "node", format: "esm", logLevel: "warning" });
  const { diaFromRdf } = await import(pathToFileURL(gen).href);
  const dia = diaFromRdf(gunzipSync(readFileSync(join(root, "data/builtin/dia.rdf.gz"))).toString("utf8"));
  writeFileSync(join(veri, "dia.json"), JSON.stringify(dia));
  rmSync(gen);
}
mkdirSync(join(veri, "vefeyat"), { recursive: true });
copyFileSync(join(root, "vefeyat/data/catalog.csv"), join(veri, "vefeyat/catalog.csv"));
cpSync(join(root, "vefeyat/data/wikidata"), join(veri, "vefeyat"), { recursive: true });
console.log("Künye Masaüstü derlendi:", dist);
