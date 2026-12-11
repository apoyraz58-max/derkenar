// Künye Masaüstü ve Künye Connector simgeleri, eklentinin logosundan (assets/logo/kunye-mark.svg):
// üçü aynı işareti kullanır. Logo değişince çalıştırın:  node scripts/desktop-icons.mjs
//   desktop/app/kaynak/simge.png (512), simge.ico (16–256, PNG gömülü), connector/simge/simge-*.png
import { createRequire } from "node:module";
import { mkdir, readFile, writeFile } from "node:fs/promises";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const svg = await readFile(new URL("../assets/logo/kunye-mark.svg", import.meta.url), "utf8");
const browser = await chromium.launch();
const page = await browser.newPage();
async function png(size) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<html><body style="margin:0;background:transparent">${svg.replace("<svg", `<svg width="${size}" height="${size}"`)}</body></html>`);
  return page.locator("svg").screenshot({ omitBackground: true });
}

const desk = new URL("../desktop/app/kaynak/", import.meta.url);
await mkdir(desk, { recursive: true });
await writeFile(new URL("simge.png", desk), await png(512));
// ICO: başlık + dizin + PNG görüntüler (Windows Vista ve sonrası PNG gömülü ICO okur).
const sizes = [16, 24, 32, 48, 64, 128, 256];
const images = [];
for (const s of sizes) images.push(await png(s));
const head = Buffer.alloc(6 + 16 * sizes.length);
head.writeUInt16LE(0, 0); head.writeUInt16LE(1, 2); head.writeUInt16LE(sizes.length, 4);
let offset = head.length;
sizes.forEach((s, i) => {
  const e = 6 + 16 * i;
  head.writeUInt8(s >= 256 ? 0 : s, e); head.writeUInt8(s >= 256 ? 0 : s, e + 1);
  head.writeUInt8(0, e + 2); head.writeUInt8(0, e + 3);
  head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
  head.writeUInt32LE(images[i].length, e + 8); head.writeUInt32LE(offset, e + 12);
  offset += images[i].length;
});
await writeFile(new URL("simge.ico", desk), Buffer.concat([head, ...images]));

const ext = new URL("../connector/simge/", import.meta.url);
await mkdir(ext, { recursive: true });
for (const s of [16, 32, 48, 128]) await writeFile(new URL(`simge-${s}.png`, ext), await png(s));
await browser.close();
console.log("Simgeler üretildi: desktop/app/kaynak, connector/simge");
