// Dergi şablonu farklarının hesabı (W6.02): Künye'nin kendi maliyeti; Word'ün okuma ve yazma süresi değildir.
import { build } from "esbuild";
const out = await build({ stdin: { contents: 'export * from "./src/core/dergiprofil.ts"; export * from "./src/core/dergiler.ts";', resolveDir: new URL("..", import.meta.url).pathname }, bundle: true, format: "esm", write: false });
const { planFor, journalById } = await import("data:text/javascript;base64," + Buffer.from(out.outputFiles[0].text).toString("base64"));
const text = Array.from({ length: 80 }, (_, i) => `kelime${i}`).join(" ");
const base = { level: 0, align: "Left", font: "Calibri", size: 11, bold: false, line: 12, before: 0, after: 8, first: 0, left: 0, right: 0 };
for (const n of [150, 10000]) {
  const paras = [{ ...base, text: "Giriş", level: 1 }, ...Array.from({ length: n }, () => ({ ...base, text }))];
  const times = [];
  for (let i = 0; i < 5; i++) {
    const t = performance.now();
    planFor(journalById("cuid"), { paras, sections: [], noteStyle: null, headingStyles: [], textStyles: [], noteText: text.repeat(n / 10), notes: Array.from({ length: n / 2 }, () => ({ ...base, text: "Ebû Hanîfe, el-Âlim, 12." })), style: "isnad-dipnotlu" });
    times.push(performance.now() - t);
  }
  console.log(`${n} paragraf (${n * 80} kelime), ${n / 2} dipnot: ortanca ${times.sort((a, b) => a - b)[2].toFixed(1)} ms`);
}
