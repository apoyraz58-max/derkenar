// Ortak arayüz paketini derler: desktop/prototip/ortak/dist/ (iki kabuk da buradan yükler).
import { build } from "esbuild";
import { copyFileSync, mkdirSync } from "node:fs";

const out = "desktop/prototip/ortak/dist";
mkdirSync(out, { recursive: true });
const r = await build({
  entryPoints: ["desktop/prototip/ortak/uygulama.ts"], outfile: `${out}/uygulama.js`, bundle: true, minify: true,
  format: "iife", target: ["chrome120", "safari16"], loader: { ".csl": "text", ".xml": "text" }, metafile: true, logLevel: "warning",
});
copyFileSync("desktop/prototip/ortak/index.html", `${out}/index.html`);
const bytes = Object.values(r.metafile.outputs).reduce((a, o) => a + o.bytes, 0);
console.log(`ortak paket: ${(bytes / 1024).toFixed(0)} KB`);
