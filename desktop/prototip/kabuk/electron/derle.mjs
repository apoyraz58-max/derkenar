import { copyFileSync } from "node:fs";
import { build } from "esbuild";
const common = { bundle: true, platform: "node", format: "cjs", target: "node22", external: ["electron"], logLevel: "warning", absWorkingDir: import.meta.dirname };
// Ana süreç: node:sqlite için import.meta.url karşılığı.
await build({ ...common, entryPoints: ["main.ts"], outfile: "dist/main.cjs", define: { "import.meta.url": "__kunyeMetaUrl" }, banner: { js: "const __kunyeMetaUrl = require(\"node:url\").pathToFileURL(__filename).href;" } });
// Preload kum havuzunda çalışır: yalnız electron modülü.
await build({ ...common, entryPoints: ["preload.ts"], outfile: "dist/preload.cjs" });
// KI-066 deneme uygulaması (docs/KI-066-DENEME.md): ana süreç, preload, pencere betiği.
await build({ ...common, entryPoints: ["deneme/main.ts"], outfile: "dist/deneme-main.cjs", define: { "import.meta.url": "__kunyeMetaUrl" }, banner: { js: "const __kunyeMetaUrl = require(\"node:url\").pathToFileURL(__filename).href;" } });
await build({ ...common, entryPoints: ["deneme/preload.ts"], outfile: "dist/deneme-preload.cjs" });
await build({ ...common, platform: "browser", format: "iife", target: "chrome120", entryPoints: ["deneme/pencere.ts"], outfile: "dist/deneme-pencere.js" });
for (const f of ["deneme.html", "deneme.css"]) copyFileSync(`${import.meta.dirname}/deneme/${f}`, `${import.meta.dirname}/dist/${f}`);
console.log("electron kabuğu derlendi");
