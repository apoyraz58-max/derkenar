// Real-Word measurement summary (Adım 6, docs/GERCEK-WORD-PERFORMANS.md).
//
//   node scripts/olcum-ozet.mjs <files…>
//
// Files: ozet-*.csv and olcum-*.csv from the Windows measurement tool
// (bench/gercek-word), Künye performance records (*.json, Bilgi → Performans kaydı),
// and the hand-filled form (form*.csv) when the tool could not be used.
// Prints Markdown for docs/BENCHMARKS.md "Gerçek Word" section: for every step and
// program the two times (can type again / all updates done), medians of the repeats,
// and the longest freeze; Künye's own records per operation (total, Word, round trips).
import { readFileSync } from "node:fs";
import { basename } from "node:path";

const files = process.argv.slice(2);
if (!files.length) {
  console.error("Kullanım: node scripts/olcum-ozet.mjs ozet-*.csv olcum-*.csv kunye-perf-*.json form.csv");
  process.exit(2);
}

const median = (xs) => {
  const v = xs.filter((x) => Number.isFinite(x)).sort((a, b) => a - b);
  if (!v.length) return NaN;
  const m = v.length >> 1;
  return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
};
const fmt = (ms) => (!Number.isFinite(ms) ? "—" : ms >= 10000 ? `${(ms / 1000).toFixed(1).replace(".", ",")} sn` : `${Math.round(ms).toLocaleString("tr-TR")} ms`);
const readCsv = (f) =>
  readFileSync(f, "utf8")
    .replace(/^﻿/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim())
    .map((l) => l.split(";"));

/** "K1 kunye-yeni 1" → step, program, repeat. Unknown shapes keep the label whole. */
// The full-automatic programs first; the deferred modes are reported apart (not equivalent).
const PROGRAMS = ["kunye-eski", "kunye-yeni", "zotero", "kunye-yeni-hizli", "zotero-ertelenmis", "eklentisiz"];
function parseLabel(label) {
  const parts = label.trim().split(/\s+/);
  const program = parts.find((p) => PROGRAMS.includes(p.toLowerCase()))?.toLowerCase() ?? "?";
  const rest = parts.filter((p) => p.toLowerCase() !== program);
  const repeat = /^\d+$/.test(rest.at(-1) ?? "") ? Number(rest.pop()) : 1;
  return { step: rest.join(" ") || "?", program, repeat };
}

const rows = []; // { step, program, repeat, canType, done, maxFreeze, source }
const info = new Map(); // file → system lines
const freezes = []; // { file, label, ms }
const perf = []; // { file, version, platform, spans }
const accuracy = []; // { step, program, repeat, same, note }

for (const f of files) {
  const name = basename(f);
  if (f.endsWith(".json")) {
    const j = JSON.parse(readFileSync(f, "utf8"));
    perf.push({ file: name, version: j.version, platform: j.platform, spans: j.spans ?? [] });
    continue;
  }
  const table = readCsv(f);
  const head = table[0].map((h) => h.trim().toLowerCase());
  if (head[0] === "etiket" && head.includes("beklenenle_ayni")) {
    for (const r of table.slice(1)) {
      const v = (r[head.indexOf("beklenenle_ayni")] ?? "").trim().toLocaleLowerCase("tr");
      if (!v) continue;
      accuracy.push({ ...parseLabel(r[0] ?? ""), same: v === "evet", note: r[head.indexOf("not")] ?? "" });
    }
  } else if (head[0] === "etiket" && head.includes("tamam_ms")) {
    // ozet-*.csv from the tool, or the hand form with the same columns.
    const ix = (k) => head.indexOf(k);
    for (const r of table.slice(1)) {
      const l = parseLabel(r[0] ?? "");
      if (/otomatik yazım/.test(r[0]) || !r[ix("tamam_ms")]) continue;
      rows.push({ ...l, canType: Number(r[ix("yazilabilir_ms")]) || NaN, done: Number(r[ix("tamam_ms")]) || NaN, maxFreeze: Number(r[ix("en_uzun_donma_ms")]) || NaN, source: name });
    }
  } else if (head[0] === "zaman" && head.includes("tur")) {
    const lines = [];
    for (const r of table.slice(1)) {
      if (r[2] === "bilgi") lines.push(r[5]);
      if (r[2] === "donma") freezes.push({ file: name, label: r[3], ms: Number(r[4]) });
      if (r[2] === "yazim" && r[4]) lines.push(`otomatik yazım (${r[3]}): ${r[5]}`);
    }
    info.set(name, lines);
  } else {
    console.error(`Tanınmayan dosya: ${f}`);
  }
}

const out = [];
out.push("### Gerçek Word ölçümü", "");
for (const [file, lines] of info) {
  out.push(`Ortam (${file}):`, "", ...lines.filter((l) => !/yoklama sayısı|Word bulundu|Word açık değil/.test(l)).map((l) => `- ${l}`), "");
}

if (rows.length) {
  const steps = [...new Set(rows.map((r) => r.step))].sort((a, b) => a.localeCompare(b, "tr", { numeric: true }));
  out.push(
    "Süreler kullanıcının işaretlerinden (Ctrl+Alt+Shift+1/2/3); tekrarların ortancası (n). \"Yazılabilir\": dipnot eklenip belgeye yeniden yazılabilen an; \"tamam\": bütün güncellemelerin bittiği an. En uzun donma: Word'ün 1 ile 3 arasında yanıt vermediği en uzun süre.",
    "",
    "| Adım | Program | n | Yazılabilir | Tamam | En uzun donma |",
    "| --- | --- | ---: | ---: | ---: | ---: |",
  );
  for (const s of steps) {
    for (const p of [...PROGRAMS, "?"]) {
      const g = rows.filter((r) => r.step === s && r.program === p);
      if (!g.length) continue;
      out.push(`| ${s} | ${p} | ${g.length} | ${fmt(median(g.map((r) => r.canType)))} | ${fmt(median(g.map((r) => r.done)))} | ${fmt(Math.max(...g.map((r) => r.maxFreeze).filter(Number.isFinite)))} |`);
    }
  }
  out.push("");
}

if (freezes.length) {
  const byLabel = new Map();
  for (const f of freezes) byLabel.set(f.label, [...(byLabel.get(f.label) ?? []), f.ms]);
  out.push("Word donmaları (≥ eşik) etikete göre:", "", "| Etiket | Sayı | ≥ 1 sn | En uzun | Toplam |", "| --- | ---: | ---: | ---: | ---: |");
  for (const [label, ms] of byLabel) out.push(`| ${label} | ${ms.length} | ${ms.filter((x) => x >= 1000).length} | ${fmt(Math.max(...ms))} | ${fmt(ms.reduce((a, b) => a + b, 0))} |`);
  out.push("");
}

if (accuracy.length) {
  const bad = accuracy.filter((a) => !a.same);
  out.push(`Doğruluk: ${accuracy.length} denetimden ${accuracy.length - bad.length} beklenenle aynı, ${bad.length} farklı.`, "");
  if (bad.length) out.push("| Adım | Program | Tekrar | Not |", "| --- | --- | ---: | --- |", ...bad.map((a) => `| ${a.step} | ${a.program} | ${a.repeat} | ${a.note.replace(/\|/g, "/")} |`), "");
}

for (const p of perf) {
  const groups = new Map();
  for (const s of p.spans) if (s.ms > 0) groups.set(s.name, [...(groups.get(s.name) ?? []), s]);
  out.push(`Künye performans kaydı (${p.file}; ${p.version}; ${p.platform}): ortanca (n), Word payı ve gidiş-dönüş.`, "", "| İşlem | n | Toplam | Word (context.sync) | Künye | Gidiş-dönüş |", "| --- | ---: | ---: | ---: | ---: | ---: |");
  for (const [name, ss] of groups) {
    const total = median(ss.map((s) => s.ms));
    const word = median(ss.map((s) => s.wordMs));
    out.push(`| ${name} | ${ss.length} | ${fmt(total)} | ${fmt(word)} | ${fmt(total - word)} | ${median(ss.map((s) => s.syncs))} |`);
  }
  out.push("");
}

console.log(out.join("\n"));
