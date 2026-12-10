#!/usr/bin/env node
/**
 * Başlangıç ölçümü: uygulama açılışından arayüzün ilk liste sayfasını çizip "hazır" bildirmesine
 * kadar geçen süre ve süreç belleği (ana + işçi + arayüz). Kullanım:
 *   node desktop/app/test/baslangic.mjs <kullanıcı veri klasörü> [tekrar=5]
 */
import { spawn } from "node:child_process";
import { readFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
const require = createRequire(import.meta.url);
const APP = resolve(import.meta.dirname, "..");
const [userData, n = "5"] = process.argv.slice(2);
const exe = require(join(APP, "node_modules", "electron"));
const xvfb = process.platform === "linux" && !process.env.DISPLAY ? spawn("Xvfb", [":96", "-screen", "0", "1440x900x24", "-nolisten", "tcp"], { stdio: "ignore" }) : null;
if (xvfb) await new Promise((r) => setTimeout(r, 800));
const runs = [];
for (let i = 0; i < Number(n); i++) {
  const file = join(tmpdir(), `kunye-baslangic-${process.pid}-${i}.log`);
  rmSync(file, { force: true });
  const p = spawn(exe, [APP, ...(process.platform === "linux" ? ["--no-sandbox"] : [])], { env: { ...process.env, KUNYE_TEST: "1", KUNYE_VERI_KLASORU: userData, KUNYE_OLCUM_DOSYA: file, KUNYE_KAPAT: "1", KUNYE_BEKLE: "1500", ...(xvfb ? { DISPLAY: ":96" } : {}) }, stdio: "ignore" });
  let rss = 0;
  // Süreç ağacının toplam belleği (Linux /proc), hazır olduktan sonra.
  const poll = setInterval(() => {
    try {
      const pids = [p.pid, ...require("node:child_process").execSync(`pgrep -P ${p.pid} || true`).toString().split(/\s+/).filter(Boolean).map(Number)];
      const all = new Set(pids);
      for (const q of pids) for (const c of require("node:child_process").execSync(`pgrep -P ${q} || true`).toString().split(/\s+/).filter(Boolean)) all.add(Number(c));
      let sum = 0;
      for (const q of all) {
        try { sum += Number(/VmRSS:\s+(\d+)/.exec(readFileSync(`/proc/${q}/status`, "utf8"))?.[1] ?? 0); } catch {}
      }
      rss = Math.max(rss, sum);
    } catch {}
  }, 200);
  await new Promise((r) => p.on("exit", r));
  clearInterval(poll);
  const lines = readFileSync(file, "utf8").trim().split("\n").map((l) => JSON.parse(l.replace(/^KUNYE /, "")));
  const ev = Object.fromEntries(lines.map((l) => [l.event, l]));
  runs.push({ hazir: ev.hazir?.ms, isci: ev["isci-hazir"]?.ms, satir: ev.hazir?.rapor?.rows, arayuz: ev.hazir?.rapor?.ms, rssMB: Math.round(rss / 1024) });
}
xvfb?.kill();
const med = (k) => runs.map((r) => r[k]).sort((a, b) => a - b)[Math.floor(runs.length / 2)];
console.log(JSON.stringify({ runs, medyan: { hazir: med("hazir"), isci: med("isci"), arayuz: med("arayuz"), rssMB: med("rssMB") } }, null, 1));
