#!/usr/bin/env node
/**
 * Ortak çekirdek sınırı: Word eklentisi ile masaüstü uygulamasının paylaşacağı kodun
 * platformdan bağımsız kaldığını denetler ve yeniden kullanılabilirlik oranını ölçer.
 *
 * Katmanlar:
 *  - ortak çekirdek: src/core, vefeyat/src/core. Office.js, DOM, IndexedDB, tarayıcı
 *    depolaması ve eklenti kodu kullanamaz. İhlal varsa çıkış kodu 1.
 *  - eklenti modülleri: src/addin, vefeyat/src/addin. Her dosya doğrudan kullandığı platform
 *    yüzeyine göre (Word, depo, DOM, ağ) ve içe aktardıklarının toplamına göre sınıflanır.
 *
 * Kullanım: node scripts/core-boundary.mjs [--json] [--quiet]
 */
import { readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const CORE_DIRS = ["src/core", "vefeyat/src/core"];
const ADDIN_DIRS = ["src/addin", "vefeyat/src/addin"];

/** Platform yüzeyleri: yorumlar ve dizgeler çıkarıldıktan sonra kodda aranır. */
export const SURFACES = {
  word: /\b(?:Word|Office|OfficeExtension)\s*\.|\bcontext\.sync\s*\(/,
  depo: /\bindexedDB\b|\bIDB[A-Z]\w*|\blocalStorage\b|\bsessionStorage\b|\broamingSettings\b/,
  dom: /\bdocument\s*\.|\bwindow\s*\.|\bHTML\w*Element\b|\bnavigator\s*\.|\.innerHTML\b|\baddEventListener\s*\(/,
  ag: /\bfetch\s*\(|\bXMLHttpRequest\b|\bWebSocket\b/,
};

function walk(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...walk(p));
    else if (/\.ts$/.test(name) && !/\.d\.ts$/.test(name)) out.push(p);
  }
  return out;
}

/** Yorumları ve dizge/şablon içeriklerini boşaltır; içe aktarma yolları ayrıca okunur. */
export function stripCode(src) {
  let out = "";
  for (let i = 0; i < src.length; ) {
    const c = src[i], n = src[i + 1];
    if (c === "/" && n === "/") { while (i < src.length && src[i] !== "\n") i++; continue; }
    if (c === "/" && n === "*") { const e = src.indexOf("*/", i + 2); i = e < 0 ? src.length : e + 2; out += " "; continue; }
    if (c === '"' || c === "'" || c === "`") {
      const q = c; i++;
      while (i < src.length && src[i] !== q) { if (src[i] === "\\") i++; i++; }
      i++; out += q + q; continue;
    }
    out += c; i++;
  }
  return out;
}

const IMPORT_RE = /(?:^|\n)\s*(?:import|export)\s[^;]*?from\s*["']([^"']+)["']|import\(\s*["']([^"']+)["']\s*\)/g;

export function importsOf(src) {
  const out = [];
  for (const m of src.matchAll(IMPORT_RE)) out.push(m[1] ?? m[2]);
  return out;
}

function resolveImport(from, spec) {
  if (!spec.startsWith(".")) return null;
  const base = resolve(dirname(from), spec).replace(/\.js$/, "");
  for (const cand of [base + ".ts", join(base, "index.ts")]) {
    try { if (statSync(cand).isFile()) return cand; } catch { /* yok */ }
  }
  return null;
}

export function analyse(root = ROOT) {
  const files = new Map();
  const layerOf = (p) => {
    const r = relative(root, p);
    if (CORE_DIRS.some((d) => r.startsWith(d + "/"))) return "cekirdek";
    if (ADDIN_DIRS.some((d) => r.startsWith(d + "/"))) return "eklenti";
    return "diger";
  };
  for (const d of [...CORE_DIRS, ...ADDIN_DIRS]) {
    for (const p of walk(join(root, d))) {
      const src = readFileSync(p, "utf8");
      const code = stripCode(src);
      const direct = Object.entries(SURFACES).filter(([, re]) => re.test(code)).map(([k]) => k);
      const specs = importsOf(src);
      const deps = specs.map((s) => resolveImport(p, s)).filter(Boolean);
      const packages = specs.filter((s) => !s.startsWith("."));
      files.set(p, { path: relative(root, p), layer: layerOf(p), lines: src.split("\n").length, direct, deps, packages });
    }
  }
  // Geçişli yüzey: bir modül, içe aktardıklarının yüzeyini de taşır.
  const memo = new Map();
  const total = (p, seen = new Set()) => {
    if (memo.has(p)) return memo.get(p);
    if (seen.has(p)) return new Set();
    seen.add(p);
    const f = files.get(p);
    const s = new Set(f ? f.direct : []);
    for (const d of f ? f.deps : []) for (const x of total(d, seen)) s.add(x);
    memo.set(p, s);
    return s;
  };
  const violations = [];
  for (const [p, f] of files) {
    f.transitive = [...total(p)].sort();
    if (f.layer !== "cekirdek") continue;
    for (const s of f.direct) if (s !== "ag") violations.push(`${f.path}: platform yüzeyi "${s}"`);
    for (const d of f.deps) if (files.get(d)?.layer === "eklenti") violations.push(`${f.path}: eklenti modülünü içe aktarıyor (${files.get(d).path})`);
    for (const pkg of f.packages) if (pkg === "office-js" || pkg.startsWith("@microsoft/office")) violations.push(`${f.path}: Office paketi (${pkg})`);
  }
  const sum = (pred) => [...files.values()].filter(pred).reduce((a, f) => a + f.lines, 0);
  const core = sum((f) => f.layer === "cekirdek");
  const addin = sum((f) => f.layer === "eklenti");
  const addinFree = sum((f) => f.layer === "eklenti" && !f.transitive.some((s) => s === "word" || s === "depo" || s === "dom"));
  const addinUiOnly = sum((f) => f.layer === "eklenti" && !f.transitive.includes("word") && f.transitive.includes("dom"));
  const addinWord = sum((f) => f.layer === "eklenti" && f.direct.includes("word"));
  return {
    files: [...files.values()].map(({ deps, ...f }) => f).sort((a, b) => a.path.localeCompare(b.path)),
    violations,
    lines: { core, addin, addinFree, addinUiOnly, addinWordDirect: addinWord, total: core + addin },
  };
}

const isMain = process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const r = analyse();
  if (process.argv.includes("--json")) console.log(JSON.stringify(r, null, 2));
  else if (!process.argv.includes("--quiet")) {
    const pct = (a) => ((100 * a) / r.lines.total).toFixed(1) + " %";
    const L = r.lines;
    console.log(`Ortak çekirdek (src/core + vefeyat/src/core): ${L.core} satır (${pct(L.core)})`);
    console.log(`Eklenti katmanı: ${L.addin} satır (${pct(L.addin)})`);
    console.log(`  platform yüzeyi taşımayan eklenti modülleri: ${L.addinFree} satır (${pct(L.addinFree)})`);
    console.log(`  Word'e bağlı değil, yalnız DOM (paylaşılabilir arayüz adayı): ${L.addinUiOnly} satır (${pct(L.addinUiOnly)})`);
    console.log(`  Word API'sini doğrudan kullanan: ${L.addinWordDirect} satır (${pct(L.addinWordDirect)})`);
    console.log("\nEklenti modülleri (doğrudan / geçişli yüzey):");
    for (const f of r.files.filter((f) => f.layer === "eklenti")) {
      console.log(`  ${f.path.padEnd(38)} ${String(f.lines).padStart(5)}  ${(f.direct.join(",") || "-").padEnd(16)} ${f.transitive.join(",") || "-"}`);
    }
  }
  if (r.violations.length) {
    console.error("\nÇekirdek sınırı ihlalleri:\n  " + r.violations.join("\n  "));
    process.exit(1);
  }
  if (!process.argv.includes("--json")) console.log("\nÇekirdek sınırı: ihlal yok.");
}
