// Performance laboratory runner (docs/BENCHMARKS.md).
//   node scripts/bench.mjs core [--full] [--only=N]   core engine (Node)
//   node scripts/bench.mjs word [--profile=s300] [--full] [--latency=ms]   fake Word in Chromium (needs npm run build)
//   node scripts/bench.mjs docx [--profile=s100]      test documents for real Word
// TypeScript benches are bundled with esbuild into dist/bench/ and run with --expose-gc.
import { build } from "esbuild";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const [what = "core", ...rest] = process.argv.slice(2);
const entries = { core: "bench/core.ts", word: "bench/fakeword.ts", docx: "bench/docx.ts" };
if (what === "word" && !existsSync("dist/addin/taskpane.html")) {
  console.error("Önce npm run build.");
  process.exit(2);
}
const entry = entries[what];
if (!entry || !existsSync(entry)) {
  console.error(`Bilinmeyen benchmark: ${what} (core, word, docx)`);
  process.exit(2);
}
const outfile = `dist/bench/${what}.mjs`;
await build({
  entryPoints: [entry],
  outfile,
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node22",
  logLevel: "warning",
  external: ["playwright"],
  // citeproc and others are CommonJS: give them require().
  banner: { js: "import { createRequire as __cr } from 'node:module'; const require = __cr(import.meta.url);" },
});
const r = spawnSync(process.execPath, ["--expose-gc", "--max-old-space-size=8192", outfile, ...rest], { stdio: "inherit" });
process.exit(r.status ?? 1);
