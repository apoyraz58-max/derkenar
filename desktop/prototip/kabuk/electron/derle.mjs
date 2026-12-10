import { build } from "esbuild";
const common = { bundle: true, platform: "node", format: "cjs", target: "node22", external: ["electron"], logLevel: "warning", absWorkingDir: import.meta.dirname };
// Ana süreç: node:sqlite için import.meta.url karşılığı.
await build({ ...common, entryPoints: ["main.ts"], outfile: "dist/main.cjs", define: { "import.meta.url": "__kunyeMetaUrl" }, banner: { js: "const __kunyeMetaUrl = require(\"node:url\").pathToFileURL(__filename).href;" } });
// Preload kum havuzunda çalışır: yalnız electron modülü.
await build({ ...common, entryPoints: ["preload.ts"], outfile: "dist/preload.cjs" });
console.log("electron kabuğu derlendi");
