#!/usr/bin/env node
// Künye Connector'ı derler: dist/chrome (Chrome, Edge) ve dist/firefox. Ağdan bir şey indirmez.
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { build } from "esbuild";

const here = import.meta.dirname;
const manifest = JSON.parse(readFileSync(join(here, "manifest.json"), "utf8"));
for (const target of ["chrome", "firefox"]) {
  const out = join(here, "dist", target);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  await build({ entryPoints: [join(here, "src/popup.ts")], outfile: join(out, "popup.js"), bundle: true, format: "esm", target: target === "chrome" ? "chrome116" : "firefox128", minify: true, legalComments: "none", logLevel: "warning" });
  cpSync(join(here, "src/popup.html"), join(out, "popup.html"));
  cpSync(join(here, "src/popup.css"), join(out, "popup.css"));
  cpSync(join(here, "simge"), join(out, "simge"), { recursive: true });
  const m = target === "firefox"
    ? { ...manifest, minimum_chrome_version: undefined, browser_specific_settings: { gecko: { id: "connector@kunye.invalid", strict_min_version: "128.0" } } }
    : manifest;
  writeFileSync(join(out, "manifest.json"), JSON.stringify(m, null, 2));
}
console.log("Künye Connector derlendi: connector/dist/chrome, connector/dist/firefox");
