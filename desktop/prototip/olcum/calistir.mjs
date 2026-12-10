// Prototip ölçümlerini derleyip çalıştırır: node desktop/prototip/olcum/calistir.mjs veri [--n=...]
import { build } from "esbuild";
import { spawnSync } from "node:child_process";

const [what = "veri", ...rest] = process.argv.slice(2);
const entries = { veri: "desktop/prototip/olcum/veri-olcum.ts", motor: "desktop/prototip/olcum/motor-esligi.ts", tarayici: "desktop/prototip/olcum/tarayici-guvenlik.ts" };
if (!entries[what]) { console.error("Bilinmeyen ölçüm: " + what); process.exit(2); }
const outfile = `dist/prototip/${what}-olcum.mjs`;
await build({
  entryPoints: [entries[what]], outfile, bundle: true, platform: "node", format: "esm", target: "node22", logLevel: "warning", external: ["playwright"],
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
const r = spawnSync(process.execPath, ["--no-warnings", "--max-old-space-size=8192", outfile, ...rest], { stdio: "inherit" });
process.exit(r.status ?? 1);
