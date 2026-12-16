#!/usr/bin/env node
// Connector ölçümünü derleyip çalıştırır: node connector/test/olc.mjs [N]
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { build } from "esbuild";
const out = join(mkdtempSync(join(tmpdir(), "kunye-olc-")), "olc.cjs");
await build({ bundle: true, platform: "node", format: "cjs", target: "node22", entryPoints: [join(import.meta.dirname, "olcum.ts")], outfile: out, logLevel: "warning", define: { "import.meta.url": "__u" }, banner: { js: "const __u = require('node:url').pathToFileURL(__filename).href;" }, loader: { ".csl": "text", ".xml": "text" } });
execFileSync(process.execPath, ["--no-warnings", "--expose-gc", out, ...process.argv.slice(2)], { stdio: "inherit", env: { ...process.env, KUNYE_KOK: resolve(import.meta.dirname, "../..") } });
