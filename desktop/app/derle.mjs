/**
 * Künye Masaüstü derlemesi: dist/ altına ana süreç, preload, veri işçisi, arayüz ve uygulamayla
 * gelen veri (CSL stilleri, DİA maddeleri, Vefeyât katalogları).
 *
 * DİA verisi eklenti derlemesinin çıktısından (dist/addin/data/dia.json) alınır: önce kök dizinde
 * `npm run build`. Makale ve kitap katalogları (530 MB) pakete konmaz; gerektikçe parça parça
 * indirilir ve önbellekte kalır (desktop/kutuphane/katalog.ts).
 */
import { copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, rmSync } from "node:fs";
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
await build({ ...node, entryPoints: ["src/preload.ts"], outfile: "dist/preload.cjs" });
await build({ bundle: true, platform: "browser", format: "iife", target: "chrome130", logLevel: "warning", absWorkingDir: here, entryPoints: ["src/arayuz/uygulama.ts"], outfile: "dist/arayuz.js" });
for (const f of ["index.html", "app.css"]) copyFileSync(join(here, "src/arayuz", f), join(dist, f));

// Uygulamayla gelen veri
const veri = join(dist, "veri");
mkdirSync(join(veri, "styles"), { recursive: true });
for (const f of readdirSync(join(root, "data/styles"))) if (/\.(csl|xml)$/.test(f)) copyFileSync(join(root, "data/styles", f), join(veri, "styles", f));
const dia = join(root, "dist/addin/data/dia.json");
if (existsSync(dia)) copyFileSync(dia, join(veri, "dia.json"));
else console.warn("UYARI: dist/addin/data/dia.json yok (önce kök dizinde npm run build); DİA maddeleri pakete girmedi.");
mkdirSync(join(veri, "vefeyat"), { recursive: true });
copyFileSync(join(root, "vefeyat/data/catalog.csv"), join(veri, "vefeyat/catalog.csv"));
cpSync(join(root, "vefeyat/data/wikidata"), join(veri, "vefeyat"), { recursive: true });
console.log("Künye Masaüstü derlendi:", dist);
