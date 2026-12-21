// Real-Word test package (Adım 6, docs/GERCEK-WORD-PERFORMANS.md).
//
//   npm run bench:docx -- --profile=s100 --beklenen        (and s700-5000, s1500 with --beklenen,
//   npm run bench:docx -- --profile=s1500-yogun             s1500-yogun without)
//   node scripts/gercek-word-paket.mjs
//
// Writes dist/kunye-gercek-word-paketi.zip: the guide as HTML, the test documents and their
// expected footnote texts, the Windows measurement tool and the forms. Nothing in it is user
// data; the documents are synthetic (bench/lib/corpus.ts).
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";

// s700 (4.900 atıf): s700-5000 Word'de sorun çıkarırsa yedek (KI-065).
const DOCS = ["s100", "s700-5000", "s700", "s1500", "s1500-yogun"];
const EXPECTED = ["s100", "s700-5000", "s700", "s1500"];
const HOSTILE = ["zararli.json", "zararli.ris", "zararli.bib"];
const missing = [...DOCS.map((d) => `dist/bench-docs/${d}.docx`), ...HOSTILE.map((f) => `dist/bench-docs/${f}`), ...EXPECTED.flatMap((d) => [`dist/bench-docs/beklenen-${d}.md`, `dist/bench-docs/ek-kaynaklar-${d}.json`])].filter((f) => !existsSync(f));
if (missing.length) {
  console.error(`Eksik: ${missing.join(", ")}\nÖnce: npm run bench:docx -- --profile=<profil> --beklenen`);
  process.exit(2);
}

// ---------------------------------------------------------------- a small Markdown → HTML
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const inline = (s) =>
  esc(s)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");

function html(md, title) {
  const out = [];
  const lines = md.split(/\r?\n/);
  let i = 0;
  let para = [];
  // Source lines are wrapped: they join with a space; a line ending in two spaces breaks.
  const joined = (xs) => xs.map((x, k) => inline(x.trimEnd()) + (k < xs.length - 1 ? (/\s{2}$/.test(x) ? "<br>" : " ") : "")).join("");
  const flush = () => {
    if (para.length) out.push(`<p>${joined(para)}</p>`);
    para = [];
  };
  while (i < lines.length) {
    const l = lines[i];
    if (/^```/.test(l)) {
      flush();
      const code = [];
      for (i++; i < lines.length && !/^```/.test(lines[i]); i++) code.push(lines[i]);
      out.push(`<pre><code>${esc(code.join("\n"))}</code></pre>`);
      i++;
      continue;
    }
    const h = /^(#{1,4})\s+(.*)$/.exec(l);
    if (h) {
      flush();
      out.push(`<h${h[1].length}>${inline(h[2])}</h${h[1].length}>`);
      i++;
      continue;
    }
    if (/^\|/.test(l)) {
      flush();
      const rows = [];
      for (; i < lines.length && /^\|/.test(lines[i]); i++) if (!/^\|\s*-/.test(lines[i])) rows.push(lines[i].replace(/^\||\|\s*$/g, "").split("|").map((c) => inline(c.trim())));
      out.push(`<table><thead><tr>${rows[0].map((c) => `<th>${c}</th>`).join("")}</tr></thead><tbody>${rows.slice(1).map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join("")}</tr>`).join("")}</tbody></table>`);
      continue;
    }
    if (/^>\s?/.test(l)) {
      flush();
      const q = [];
      for (; i < lines.length && /^>\s?/.test(lines[i]); i++) q.push(lines[i].replace(/^>\s?/, ""));
      out.push(`<blockquote><p>${inline(q.join(" "))}</p></blockquote>`);
      continue;
    }
    const li = /^(\s*)(-|\d+\.)\s+(.*)$/.exec(l);
    if (li) {
      flush();
      const ordered = /\d/.test(li[2]);
      const items = [];
      for (; i < lines.length; i++) {
        const m = /^(\s*)(-|\d+\.)\s+(.*)$/.exec(lines[i]);
        if (m) items.push(m[3]);
        else if (/^\s{2,}\S/.test(lines[i]) && items.length) items[items.length - 1] += `\n${lines[i].trimStart()}`;
        else break;
      }
      out.push(`<${ordered ? "ol" : "ul"}>${items.map((x) => `<li>${joined(x.split("\n"))}</li>`).join("")}</${ordered ? "ol" : "ul"}>`);
      continue;
    }
    if (!l.trim()) flush();
    else para.push(l);
    i++;
  }
  flush();
  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><style>
body{font:16px/1.55 "Segoe UI",system-ui,sans-serif;max-width:60rem;margin:0 auto;padding:1rem 1rem 4rem;color:#1d1d1f;background:#fff}
h1{font-size:1.7rem}h2{margin-top:2.2rem;border-bottom:1px solid #ddd;padding-bottom:.2rem}h3{margin-top:1.6rem}
table{border-collapse:collapse;margin:1rem 0;width:100%;font-size:.93rem}th,td{border:1px solid #ccc;padding:.35rem .5rem;vertical-align:top;text-align:left}th{background:#f3f3f3}
code{background:#f3f3f3;padding:.05rem .3rem;border-radius:3px}pre{background:#f3f3f3;padding:.7rem;overflow-x:auto}
blockquote{border-left:4px solid #c62828;margin:1rem 0;padding:.3rem 1rem;background:#fff5f5}
@media (prefers-color-scheme:dark){body{background:#1b1b1d;color:#e8e8e8}th{background:#2a2a2d}th,td{border-color:#444}code,pre{background:#2a2a2d}blockquote{background:#2a1d1d}}
</style></head><body>
${out.join("\n")}
</body></html>`;
}

// ---------------------------------------------------------------- forms
const PROGRAMS = ["kunye-eski", "kunye-yeni", "zotero"];
const STEPS = {
  "s700-5000": { label: "s700", steps: ["A1", "K0", "K1", "K2", "K3", "K4", "K5", "K6", "K7", "K8", "K11", "K12", "R1", "R2"], repeat: 3 },
  s1500: { label: "s1500", steps: ["A1", "K0", "K2", "K4", "K6", "K12", "R1", "R2"], repeat: 1 },
  "s1500-yogun": { label: "s1500y", steps: ["A1", "K0", "K2", "K12"], repeat: 1 },
};
const ACCURACY_STEPS = new Set(["K0", "K1", "K2", "K3", "K4", "K5", "K6", "K7", "K8", "K9", "K11", "K12", "R2"]);
const bom = "﻿";
const crlf = (rows) => bom + rows.join("\r\n") + "\r\n";
const timing = ["etiket;yazilabilir_ms;tamam_ms;en_uzun_donma_ms;toplam_donma_ms;donma_sayisi;sayfa_sayisi;not"];
const accuracy = ["etiket;beklenenle_ayni;not"];
for (const [, s] of Object.entries(STEPS)) {
  for (const p of PROGRAMS) {
    for (let r = 1; r <= s.repeat; r++) {
      for (const st of s.steps) timing.push(`${s.label} ${st} ${p} ${r};;;;;;;`);
      if (p !== "zotero") for (const st of [...s.steps, "K9"]) if (ACCURACY_STEPS.has(st)) accuracy.push(`${s.label} ${st} ${p} ${r};;`);
    }
  }
}

// ---------------------------------------------------------------- the zip
const guide = readFileSync("docs/GERCEK-WORD-PERFORMANS.md", "utf8");
const withBom = (path) => {
  const text = readFileSync(path, "utf8").replace(/^﻿/, "");
  // Windows PowerShell 5.1 reads a script without a BOM as ANSI: the Turkish text would break.
  return strToU8(bom + text.replace(/\r?\n/g, "\r\n"));
};
const files = {
  "KILAVUZ.html": strToU8(html(guide, "Künye gerçek Word deneme kılavuzu")),
  "olcum/BASLAT.cmd": strToU8(readFileSync("bench/gercek-word/BASLAT.cmd", "utf8").replace(/\r?\n/g, "\r\n")),
  "olcum/kunye-olcum.ps1": withBom("bench/gercek-word/kunye-olcum.ps1"),
  "olcum/KunyeOlcum.cs": withBom("bench/gercek-word/KunyeOlcum.cs"),
  "formlar/kronometre-formu.csv": strToU8(crlf(timing)),
  "formlar/dogruluk-formu.csv": strToU8(crlf(accuracy)),
};
for (const d of DOCS) files[`belgeler/${d}.docx`] = readFileSync(`dist/bench-docs/${d}.docx`);
for (const d of EXPECTED) {
  const md = readFileSync(`dist/bench-docs/beklenen-${d}.md`, "utf8");
  files[`belgeler/beklenen-${d}.html`] = strToU8(html(md, `Beklenen sonuçlar: ${d}`));
  files[`belgeler/beklenen-${d}.md`] = strToU8(md);
  files[`belgeler/ek-kaynaklar-${d}.json`] = strToU8(readFileSync(`dist/bench-docs/ek-kaynaklar-${d}.json`, "utf8"));
}
// Güvenlik denetimi G8: içe aktarılacak sentetik zararlı kaynakça (bench/lib/zararli.ts).
for (const f of HOSTILE) files[`guvenlik/${f}`] = strToU8(readFileSync(`dist/bench-docs/${f}`, "utf8"));
const zip = zipSync(files, { level: 9 });
writeFileSync("dist/kunye-gercek-word-paketi.zip", zip);
console.log(`dist/kunye-gercek-word-paketi.zip: ${Object.keys(files).length} dosya, ${(zip.length / 2 ** 20).toFixed(1)} MB`);
