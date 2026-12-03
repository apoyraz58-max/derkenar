// Sayfa toplayıcısı için OCR sunucusu: stdin'den satır başına bir görüntü yolu okur, stdout'a satır başına
// {"path","text"} JSON yazar. Projenin kendi tesseract.js bağımlılığını ve dil verilerini (tur, eng) kullanır.
import { createRequire } from "node:module";
import { copyFileSync, existsSync, mkdirSync } from "node:fs";
import { createInterface } from "node:readline";

const root = new URL("../", import.meta.url);
const require = createRequire(new URL("package.json", root));
const Tesseract = require("tesseract.js");

const langDir = new URL("katalog/.tessdata/", root);
mkdirSync(langDir, { recursive: true });
for (const l of ["tur", "eng"]) {
  const dst = new URL(`${l}.traineddata.gz`, langDir);
  if (!existsSync(dst)) copyFileSync(new URL(`node_modules/@tesseract.js-data/${l}/4.0.0_best_int/${l}.traineddata.gz`, root), dst);
}
const worker = await Tesseract.createWorker(["tur", "eng"], 1, { langPath: langDir.pathname, cachePath: langDir.pathname, gzip: true });
const rl = createInterface({ input: process.stdin });
for await (const line of rl) {
  const path = line.trim();
  if (!path) continue;
  try {
    const { data } = await worker.recognize(path);
    process.stdout.write(JSON.stringify({ path, text: data.text }) + "\n");
  } catch (e) {
    process.stdout.write(JSON.stringify({ path, text: "", error: String(e) }) + "\n");
  }
}
await worker.terminate();
