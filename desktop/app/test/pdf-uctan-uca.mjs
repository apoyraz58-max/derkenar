#!/usr/bin/env node
/**
 * PDF araştırma merkezi (Adım 9A) uçtan uca denemesi: derlenmiş uygulama gerçek Electron'da
 * açılır, okuyucu Playwright ile kullanılır. PDF'ler yapaydır (test/masaustu/yapay-pdf.ts);
 * kullanıcı verisi yoktur. Dosya pencereleri yerine KUNYE_TEST_YOLLAR kullanılır.
 *
 * Kullanım: node desktop/app/test/pdf-uctan-uca.mjs [--paket <kurulu Kunye.exe>] [--ekran <png>] [--sayfa <n>]
 * Denenen: PDF'nin parça parça okunması (Range), sayfa çizimi ve sanallaştırma, basılı/fiziksel
 * sayfa göstergesi, sayfaya gitme, içindekiler, metin seçimi → renkli işaret, alt çizgi,
 * açıklama, sayfa notu, yer imi, seçimden fiş ve atıf önizlemesi (basılı sayfa ile), PDF içinde
 * arama, iki PDF sekmesi ve yan yana görünüm, basılı sayfa düzeltmesi, işaretlerin dışa ve içe
 * aktarımı (PDF değişmeden), kaynaklar arası tam metin araması, fiş listesi, ağa çıkış olmadığı.
 */
import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const { _electron } = require("playwright");
const APP = resolve(import.meta.dirname, "..");
const ROOT = resolve(APP, "../..");
const args = process.argv.slice(2);
const opt = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : undefined);
const shot = opt("--ekran");
const packaged = opt("--paket");
const PAGES = Number(opt("--sayfa") ?? 800);

let ok = 0, fail = 0;
const check = (name, cond, info = "") => {
  if (cond) ok++;
  else fail++;
  console.log(`${cond ? "GEÇTİ " : "KALDI "} ${name}${info ? ` — ${info}` : ""}`);
};

const { yapayKitap, yapayPdf } = await import(pathToFileURL(join(ROOT, "test/masaustu/yapay-pdf.ts")).href);
const work = mkdtempSync(join(tmpdir(), "kunye-pdf-"));
const big = join(work, "buyuk-kitap.pdf");
const small = join(work, "ikinci-cilt.pdf");
writeFileSync(big, yapayKitap(PAGES, 30));
writeFileSync(small, yapayKitap(40, 20));
// Taranmış belge: metni yalnız görüntüde olan iki sayfa (Türkçe ve Arapça). Görüntüler sabittir
// (test/ornek/taranmis-*.jpg, Linux'ta Chromium tuvalinde DejaVu Sans ile çizildi): her platform
// aynı görüntüyü tanır. Önceden her koşuda çiziliyordu; Windows'ta yazı tipi farklı olduğundan
// OCR girdisi de farklıydı. OCR'ın bulması beklenen sözcükler bu görüntülerdedir.
const scanned = join(work, "taranmis.pdf");
writeFileSync(scanned, yapayPdf({ pages: [1, 2].map((n) => ({ jpeg: { bytes: new Uint8Array(readFileSync(join(import.meta.dirname, "ornek", `taranmis-${n}.jpg`))), width: 1240, height: 1754 } })) }));
const sha = (p) => createHash("sha256").update(readFileSync(p)).digest("hex");
const bigSha = sha(big);
const scannedSha = sha(scanned);
const exportFile = join(work, "isaretler.kunye-isaretler.json");

let xvfb = null;
const env = { ...process.env, KUNYE_TEST: "1", KUNYE_VERI_KLASORU: join(work, "kullanici"), KUNYE_TEST_YOLLAR: JSON.stringify({ attach: [big, small, scanned], "annotations-export": [exportFile], "annotations-import": [exportFile] }) };
if (process.platform === "linux" && !process.env.DISPLAY) {
  xvfb = spawn("Xvfb", [":97", "-screen", "0", "1600x1000x24"], { stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 800));
  env.DISPLAY = ":97";
}
const app = await _electron.launch({ executablePath: packaged ?? require(join(APP, "node_modules/electron")), args: [...(packaged ? [] : [APP]), ...(process.platform === "linux" ? ["--no-sandbox"] : [])], env });
const win = await app.firstWindow();
await win.setViewportSize({ width: 1600, height: 1000 }).catch(() => undefined);
const errors = [];
win.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
win.on("pageerror", (e) => errors.push(String(e)));
const external = [];
win.on("request", (r) => { if (!/^(kunye|file|data|blob|devtools|chrome-extension):/.test(r.url())) external.push(r.url()); });
await win.waitForSelector(".nav.active");

try {
  // ---------------------------------------------------------------- kaynak ve ekler
  const setup = await win.evaluate(async () => {
    const k = globalThis.kunye;
    const it = await k.call("create", "book");
    await k.call("save", { ...it, fields: { ...it.fields, title: "Deneme Kitabı", date: "1990", place: "İstanbul", publisher: "Yapay" }, creators: [{ creatorType: "author", lastName: "Yazar", firstName: "Deneme" }] });
    const atts = await k.call("addFile", it.key);
    return { item: it.key, atts: atts.map((a) => a.key) };
  });
  check("üç PDF eki eklendi (biri taranmış)", setup.atts.length === 3);
  // Dizinlemenin bitmesini bekle (metin işçisi ayrı süreç).
  const tIdx = Date.now();
  let st = {};
  for (let i = 0; i < 300; i++) {
    st = await win.evaluate(async (a) => globalThis.kunye.call("textState", a), setup.atts[0]);
    if (st.state === "tam" && !st.running) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  check(`${PAGES} sayfalık PDF dizinlendi`, st.state === "tam" && st.indexedPages === PAGES, `${Date.now() - tIdx} ms (bekleme dahil)`);

  // ---------------------------------------------------------------- okuyucuyu sağ bölmeden aç
  await win.locator(".vl-row").first().click();
  const picker = win.getByLabel("PDF dosyası", { exact: true });
  await picker.waitFor();
  check("sağ bölmede üç yerel PDF seçilebilir", await picker.locator("option").count() === 3);
  await picker.selectOption(setup.atts[0]);
  await win.locator(".pdf-access").getByText("PDF aç", { exact: true }).click();
  await win.waitForSelector(".pdf-page canvas", { timeout: 20000 });
  const open = await win.evaluate(() => globalThis.__kunyePdf);
  check("PDF okuyucuda açıldı", open?.pages === PAGES, `${open?.ms} ms`);
  const size = readFileSync(big).length;
  check("PDF tümüyle belleğe alınmadı (HTTP Range)", open.stats.bytes < size * 0.5 && open.stats.requests >= 1, `${open.stats.bytes} / ${size} bayt, ${open.stats.requests} istek`);
  const drawn = await win.locator(".pdf-page canvas").count();
  check("yalnız görünen sayfalar çizildi (sanallaştırma)", drawn > 0 && drawn <= 10, `${drawn} tuval`);
  check("basılı sayfa göstergesi Roma rakamı (ön sayfa)", (await win.inputValue(".pdf-page-input")) === "i");

  // sayfaya git: basılı 10 → fiziksel 14
  await win.fill(".pdf-page-input", "10");
  await win.press(".pdf-page-input", "Enter");
  await win.waitForTimeout(600);
  check("basılı sayfa 10'a gidildi (fiz. 14)", /fiz\. 14/.test(await win.textContent(".pdf-page-info")), await win.textContent(".pdf-page-info"));
  await win.fill(".pdf-page-input", "f300");
  await win.press(".pdf-page-input", "Enter");
  await win.waitForTimeout(800);
  check("fiziksel sayfaya gidildi (f300 → s. 296)", (await win.inputValue(".pdf-page-input")) === "296");
  await win.waitForSelector('.pdf-page[data-n="300"] canvas', { timeout: 10000 });
  const drawn2 = await win.locator(".pdf-page canvas").count();
  check("uzak sayfaya atlayınca çizili sayfa sınırı korundu", drawn2 <= 10, `${drawn2} tuval`);
  // Bellek: 60 sayfa boyunca kaydırıldıktan sonra süreçlerin çalışma kümesi (yalnız raporlanır).
  const mem0 = await app.evaluate(({ app }) => app.getAppMetrics().map((m) => ({ type: m.type, kb: m.memory.workingSetSize })));
  for (let n = 300; n <= 360; n += 4) { await win.fill(".pdf-page-input", `f${n}`); await win.press(".pdf-page-input", "Enter"); await win.waitForSelector(`.pdf-page[data-n="${n}"] canvas`, { timeout: 10000 }); }
  const mem1 = await app.evaluate(({ app }) => app.getAppMetrics().map((m) => ({ type: m.type, kb: m.memory.workingSetSize })));
  const sum = (ms, t) => Math.round(ms.filter((m) => m.type === t).reduce((a, m) => a + m.kb, 0) / 1024);
  const drawn3 = await win.locator(".pdf-page canvas").count();
  check("60 sayfa kaydırmada çizili sayfa sınırı korundu", drawn3 <= 10, `${drawn3} tuval; arayüz süreci ${sum(mem0, "Tab")} → ${sum(mem1, "Tab")} MB, GPU ${sum(mem1, "GPU")} MB, yardımcı süreçler ${sum(mem1, "Utility")} MB`);

  // içindekiler
  await win.locator(".pdf-side-tab", { hasText: "İçindekiler" }).click();
  await win.locator(".outline button", { hasText: "Birinci bölüm" }).click();
  await win.waitForTimeout(800);
  check("içindekilerden bölüme gidildi", (await win.inputValue(".pdf-page-input")) === "1");

  // ---------------------------------------------------------------- seçim → işaret
  const selectOn = async (n, from, to) => {
    await win.waitForSelector(`.pdf-page[data-n="${n}"] .textLayer span`, { timeout: 10000 });
    await win.evaluate(({ n, from, to }) => {
      const spans = [...document.querySelectorAll(`.pdf-page[data-n="${n}"] .textLayer span`)].filter((s) => s.textContent?.trim());
      const r = document.createRange();
      r.setStart(spans[from].firstChild, 0);
      r.setEnd(spans[to].firstChild, spans[to].firstChild.length);
      const sel = getSelection();
      sel.removeAllRanges();
      sel.addRange(r);
      const b = spans[to].getBoundingClientRect();
      document.querySelector(".pdf-pages").dispatchEvent(new MouseEvent("mouseup", { bubbles: true, clientX: b.right, clientY: b.bottom }));
    }, { n, from, to });
    await win.waitForSelector(".pdf-menu:not([hidden])");
  };
  await win.fill(".pdf-page-input", "f10");
  await win.press(".pdf-page-input", "Enter");
  await selectOn(10, 1, 2);
  await win.locator('.pdf-menu .swatch[title="Yeşil işaretle"]').click();
  await win.waitForSelector('.pdf-page[data-n="10"] .ann-highlight');
  let anns = await win.evaluate((a) => globalThis.kunye.call("annotations", a), setup.atts[0]);
  check("seçimden renkli işaret kaydedildi", anns.length === 1 && anns[0].color === "yesil" && anns[0].page === 10 && anns[0].rects.length >= 1 && /Satır 1/.test(anns[0].text), JSON.stringify(anns[0]?.rects?.[0]));
  check("işaret PDF uzayında (yakınlaştırmadan bağımsız)", anns[0].rects.every((r) => r[0] >= 0 && r[2] <= 700 && r[1] >= 0 && r[3] <= 900 && r[2] > r[0] && r[3] > r[1]));

  // alt çizgi + açıklama
  await selectOn(10, 4, 4);
  await win.locator(".pdf-menu button", { hasText: "A̲" }).click();
  await win.waitForSelector('.pdf-page[data-n="10"] .ann-underline');
  check("alt çizgi kaydedildi", true);
  await selectOn(10, 6, 6);
  await win.locator('.pdf-menu button[title="İşaretle ve açıklama yaz"]').click();
  await win.fill('.modal textarea[aria-label="Açıklama"]', "Metne bağlı açıklama");
  await win.locator(".modal button", { hasText: "Kaydet" }).click();
  await win.waitForTimeout(300);
  anns = await win.evaluate((a) => globalThis.kunye.call("annotations", a), setup.atts[0]);
  check("metne bağlı açıklama kaydedildi", anns.some((a) => a.comment === "Metne bağlı açıklama" && a.text));

  // sayfa notu ve yer imi
  await win.locator('.pdf-toolbar button[title="Bu sayfaya not"]').click();
  await win.fill('.modal textarea[aria-label="Sayfa notu"]', "Sayfaya bağlı not");
  await win.locator(".modal button", { hasText: "Kaydet" }).click();
  await win.locator('.pdf-toolbar button[title="Bu sayfaya yer imi"]').click();
  await win.waitForTimeout(400);
  anns = await win.evaluate((a) => globalThis.kunye.call("annotations", a), setup.atts[0]);
  check("sayfa notu ve yer imi kaydedildi", anns.some((a) => a.type === "note" && a.comment === "Sayfaya bağlı not") && anns.some((a) => a.type === "bookmark"));

  // ---------------------------------------------------------------- seçimden fiş
  await selectOn(10, 8, 9);
  await win.locator(".pdf-menu button", { hasText: "Fiş" }).click();
  await win.waitForSelector(".modal .preview");
  await win.waitForFunction(() => /Yazar/.test(document.querySelector(".modal .preview")?.textContent ?? ""));
  const preview = await win.textContent(".modal .preview");
  check("fiş atıf önizlemesi basılı sayfayla (fiz. 10 → s. 6)", /\b6\b/.test(preview) && (await win.inputValue('.modal input[aria-label="Basılı sayfa"]')) === "6", preview.trim());
  check("atıfta a.g.e. ve ölüm tarihi yok", !/a\.g\.e\./i.test(preview) && !/ö\.\s*\d/.test(preview));
  await win.fill('.modal input[aria-label="Etiketler"]', "deneme, ihlâs");
  await win.locator(".modal button", { hasText: "Fişi kaydet" }).click();
  await win.waitForTimeout(400);
  const fisler = await win.evaluate(() => globalThis.kunye.call("fisler"));
  check("fiş kaydedildi (basılı ve fiziksel sayfa ayrı)", fisler.length === 1 && fisler[0].page === "6" && fisler[0].physicalPage === 10 && fisler[0].tags.length === 2 && !!fisler[0].annotationKey);

  // ---------------------------------------------------------------- PDF içinde arama
  await win.fill(".pdf-find", "fiziksel sayfa 123");
  await win.press(".pdf-find", "Enter");
  await win.waitForSelector(".hit-list li");
  const hitText = await win.textContent(".hit-list");
  check("PDF içinde arama sonuç verdi", /s\. 119/.test(hitText), hitText.slice(0, 80));
  await win.locator(".hit-list button", { hasText: "s. 119" }).first().click();
  await win.waitForSelector('.pdf-page[data-n="123"] .textLayer .find-hit', { timeout: 10000 });
  check("eşleşen metin sayfada vurgulandı", (await win.locator('.pdf-page[data-n="123"] .find-hit').count()) > 0);

  // ---------------------------------------------------------------- basılı sayfa düzeltmesi
  await win.locator('.pdf-toolbar button[title^="Belge ayarları"]').click();
  await win.fill('.modal input[aria-label="Fiziksel sayfa"]', "5");
  await win.fill('.modal input[aria-label="Basılı numara"]', "11");
  await win.locator(".modal button", { hasText: "Uygula" }).click();
  await win.waitForTimeout(400);
  await win.fill('.modal input[aria-label="Cilt"]', "1");
  await win.locator(".modal button", { hasText: "Kaydet" }).click();
  await win.waitForTimeout(400);
  const doc = await win.evaluate(([i, a]) => globalThis.kunye.call("pdfDocument", i, a), [setup.item, setup.atts[0]]);
  check("basılı sayfa düzeltmesi kullanıcı eşlemesi olarak kaydedildi", doc.pageMap.source === "user" && doc.pageMap.segments.some((s) => s.from === 5 && s.start === 11) && doc.volume === "1");
  await win.fill(".pdf-page-input", "f10");
  await win.press(".pdf-page-input", "Enter");
  await win.waitForTimeout(500);
  check("gösterge düzeltmeye uydu (fiz. 10 → s. 16)", (await win.inputValue(".pdf-page-input")) === "16");
  // Önekli numara (KI-085): numarayla birlikte yazılan önek ayrılır, bölüm listesinde görünür.
  await win.locator('.pdf-toolbar button[title^="Belge ayarları"]').click();
  await win.fill('.modal input[aria-label="Fiziksel sayfa"]', "700");
  await win.fill('.modal input[aria-label="Basılı numara"]', "A-1");
  await win.locator(".modal button", { hasText: "Uygula" }).click();
  await win.waitForFunction(() => [...document.querySelectorAll(".modal .seg-list li")].some((li) => li.textContent === "fiz. 700 → A-1"), null, { timeout: 5000 }).catch(() => {});
  const segTexts = await win.locator(".modal .seg-list li").allTextContents();
  await win.locator(".modal button", { hasText: "Kaydet" }).click();
  await win.waitForTimeout(400);
  const doc2 = await win.evaluate(([i, a]) => globalThis.kunye.call("pdfDocument", i, a), [setup.item, setup.atts[0]]);
  check("önekli basılı numara kaydedildi ve listede göründü (fiz. 700 → A-1)", segTexts.includes("fiz. 700 → A-1") && doc2.pageMap.segments.some((s) => s.from === 700 && s.prefix === "A-" && s.start === 1), segTexts.join(" | "));
  await win.fill(".pdf-page-input", "f702");
  await win.press(".pdf-page-input", "Enter");
  await win.waitForTimeout(500);
  check("gösterge önekli numarayı gösteriyor (fiz. 702 → A-3)", (await win.inputValue(".pdf-page-input")) === "A-3", await win.inputValue(".pdf-page-input"));

  // ---------------------------------------------------------------- dışa/içe aktarma
  await win.locator('.pdf-toolbar button[title^="Belge ayarları"]').click();
  await win.locator(".modal button", { hasText: "Dışa aktar…" }).click();
  await win.waitForTimeout(500);
  anns = await win.evaluate((a) => globalThis.kunye.call("annotations", a), setup.atts[0]);
  const exported = JSON.parse(readFileSync(exportFile, "utf8"));
  check("işaretler taşınabilir dosyaya aktarıldı", exported.format === "kunye-isaretler" && exported.annotations.length === anns.length && exported.document.sha256 === bigSha, `${exported.annotations.length} işaret, ${exported.fisler.length} fiş`);
  await win.locator(".modal button", { hasText: "Vazgeç" }).click();
  // içe aktarma: bir işaret silinir, dosyadan geri gelir
  await win.evaluate(async (k) => globalThis.kunye.call("deleteAnnotation", k), anns[0].key);
  await win.locator('.pdf-toolbar button[title^="Belge ayarları"]').click();
  await win.locator(".modal button", { hasText: "İçe aktar…" }).click();
  await win.waitForTimeout(600);
  await win.locator(".modal button", { hasText: "Vazgeç" }).click();
  const back = await win.evaluate((a) => globalThis.kunye.call("annotations", a), setup.atts[0]);
  check("işaretler dosyadan geri alındı", back.length === anns.length && back.some((a) => a.key === anns[0].key));
  // başka PDF'ye alınmak istenirse sha256 uyuşmaz, zorlanmadan alınmaz
  const other = await win.evaluate(async ([i, a]) => { try { await globalThis.kunye.call("importAnnotations", i, a, false); return "alındı"; } catch (e) { return e.message; } }, [setup.item, setup.atts[1]]);
  check("başka PDF'ye özet denetimi olmadan alınmadı", /başka bir PDF/.test(other), other);
  check("özgün PDF değişmedi", sha(big) === bigSha);

  // ---------------------------------------------------------------- ikinci PDF ve yan yana
  await win.locator(".tab-btn", { hasText: /^Kütüphane|Bütün kaynaklar/ }).first().click();
  await win.locator("button", { hasText: "Künye'de aç" }).nth(1).click();
  await win.waitForFunction(() => document.querySelectorAll(".pdf-tab").length === 2);
  await win.locator(".pdf-tabs button", { hasText: "Yan yana" }).click();
  await win.waitForFunction(() => [...document.querySelectorAll(".pdf-pane")].filter((p) => !p.hidden && p.querySelector(".pdf-page canvas")).length === 2, null, { timeout: 15000 });
  check("iki PDF yan yana açık", true);
  if (shot) await win.screenshot({ path: shot });

  // ---------------------------------------------------------------- tam metin modülü
  await win.locator(".sidebar .nav", { hasText: "Tam metin" }).click();
  await win.fill('input[aria-label="Tam metinde ara"]', "kelime500 ihlas");
  await win.waitForSelector(".hit-doc", { timeout: 10000 });
  const docs = await win.locator(".hit-doc").count();
  check("kaynaklar arası tam metin araması (şapkasız yazımla)", docs >= 1, await win.textContent(".module-body p"));
  await win.locator(".hit-doc .hit-list button").first().click();
  await win.waitForSelector(".reader .pdf-page canvas");
  check("tam metin sonucundan PDF o sayfada açıldı", true);

  // ---------------------------------------------------------------- fiş listesi
  await win.locator(".sidebar .nav", { hasText: "Fişler" }).click();
  await win.waitForSelector(".fis blockquote");
  await win.waitForFunction(() => /Yazar/.test(document.querySelector(".fis-cite")?.textContent ?? ""));
  check("fiş listesinde atıf (düzeltilmiş eşlemeden bağımsız: kayıtlı sayfa)", /\b6\b/.test(await win.textContent(".fis-cite")), await win.textContent(".fis-cite"));

  // ---------------------------------------------------------------- OCR (taranmış belge)
  const scanAtt = setup.atts[2];
  let ss = {};
  for (let i = 0; i < 100; i++) {
    ss = await win.evaluate((a) => globalThis.kunye.call("textState", a), scanAtt);
    if (ss.state === "tam") break;
    await new Promise((r) => setTimeout(r, 100));
  }
  check("taranmış sayfalar metinsiz olarak işaretlendi", ss.empty?.length === 2, JSON.stringify(ss.empty));
  await win.locator(".sidebar .nav", { hasText: "Kütüphane" }).count();
  await win.locator(".tab-btn").first().click();
  await win.locator("button", { hasText: "Künye'de aç" }).nth(2).click();
  await win.waitForFunction(() => document.querySelectorAll(".pdf-tab").length === 3);
  await win.locator('.pdf-pane:not([hidden]) .pdf-toolbar button[title^="Belge ayarları"]').last().click();
  await win.locator(".modal button", { hasText: "Metin tanıma (OCR)" }).click();
  await win.selectOption('.modal select[aria-label="Dil"]', "tur+ara");
  const tOcr = Date.now();
  await win.locator(".modal button", { hasText: "Başlat" }).click();
  for (let i = 0; i < 1200; i++) {
    ss = await win.evaluate((a) => globalThis.kunye.call("textState", a), scanAtt);
    if (ss.ocrPages === 2) break;
    await new Promise((r) => setTimeout(r, 250));
  }
  const ocrMs = Date.now() - tOcr;
  check("OCR iki sayfayı tanıdı (çevrimdışı)", ss.ocrPages === 2, `${ocrMs} ms`);
  const tr = await win.evaluate((a) => globalThis.kunye.call("textSearch", "ihlas bahsi", { attachmentKey: a }), scanAtt);
  check("OCR metni Türkçe aramada bulundu (OCR olarak işaretli)", tr.hits.length === 1 && tr.hits[0].source === "ocr" && tr.hits[0].page === 1, JSON.stringify(tr.hits[0]?.snippet?.map((x) => x.text).join("")));
  const ar = await win.evaluate((a) => globalThis.kunye.call("textSearch", "العلم", { attachmentKey: a }), scanAtt);
  check("OCR metni Arapça aramada bulundu", ar.hits.length === 1 && ar.hits[0].page === 2, JSON.stringify(ar.hits[0]?.snippet?.map((x) => x.text).join("") ?? ""));
  check("OCR PDF dosyasını değiştirmedi", sha(scanned) === scannedSha);
  if (shot) await win.screenshot({ path: shot.replace(/\.png$/, "-ocr.png") });

  check("arayüzden ağa istek yok", external.length === 0, external.slice(0, 3).join(" "));
  const bad = errors.filter((e) => !/Autofill|DevTools/.test(e));
  check("konsolda hata yok", bad.length === 0, bad.slice(0, 3).join(" | "));
} catch (e) {
  fail++;
  console.log("KALDI  beklenmeyen hata —", e.message);
  if (shot) await win.screenshot({ path: shot.replace(/\.png$/, "-hata.png") }).catch(() => undefined);
} finally {
  await app.close();
  xvfb?.kill();
}
console.log(`\n${ok} geçti, ${fail} kaldı`);
process.exit(fail ? 1 : 0);
