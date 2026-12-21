#!/usr/bin/env node
// pdf-olcum.ts'i esbuild ile geçici bir dosyaya derleyip çalıştırır (pdf.js ve node:sqlite dışarıda).
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const here = import.meta.dirname;
const root = resolve(here, "../../..");
const out = mkdtempSync(join(tmpdir(), "kunye-olcum-js-"));
const file = join(out, "olcum.mjs");
await build({ entryPoints: [join(here, "pdf-olcum.ts")], outfile: file, bundle: true, platform: "node", format: "esm", external: ["pdfjs-dist", "node:sqlite"], logLevel: "warning", absWorkingDir: root });
try {
  const { olc } = await import(pathToFileURL(file).href);
  const pdfjs = await import(pathToFileURL(join(root, "node_modules/pdfjs-dist/legacy/build/pdf.mjs")).href);
  const r = await olc(pdfjs);
  console.log(JSON.stringify(r, null, 1));
  const j = process.argv.indexOf("--json");
  if (j > 0) writeFileSync(process.argv[j + 1], JSON.stringify(r, null, 1));
} finally {
  rmSync(out, { recursive: true, force: true });
}
