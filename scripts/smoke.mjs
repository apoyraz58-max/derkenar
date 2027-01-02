// End-to-end smoke test of the built pane in Chromium with a fake Word.
// The fake keeps the document as a flow of text, citation controls and
// footnotes, and implements only the WordApi calls src/addin/word.ts uses.
// Run after `npm run build`:  npm run smoke   (SMOKE_SCREENSHOT=dir saves screenshots)
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
import { smokeForeign } from "./foreign-smoke.mjs";
import { smokeHizliAtif } from "./hizliatif-smoke.mjs";
import { smokeDergi } from "./dergi-smoke.mjs";
import { smokeTezTasima } from "./tez-tasima-smoke.mjs";
import { checkCleanup } from "./legacy-cleanup-smoke.mjs";
import { FAKE } from "./fakeword.mjs";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
const dist = new URL("../dist/addin/", import.meta.url);
const shots = process.env.SMOKE_SCREENSHOT;

const types = { ".svg": "image/svg+xml", ".rdf": "application/xml", ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".csl": "application/xml", ".xml": "application/xml", ".json": "application/json", ".mjs": "text/javascript", ".wasm": "application/wasm" };
const server = createServer(async (req, res) => {
  try {
    const path = new URL(`.${new URL(req.url, "http://x").pathname}`, dist);
    const body = await readFile(path);
    res.writeHead(200, { "content-type": types[extname(path.pathname)] ?? "application/octet-stream" });
    res.end(body);
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/`;



const RDF = await readFile(new URL("../test/fixtures/zotero.rdf", import.meta.url));

const fail = (m) => {
  throw new Error(m);
};
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 380, height: 900 }, acceptDownloads: true });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
await page.route("https://appsforoffice.microsoft.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: FAKE }));
const zoteroPosts = [];
// The online library's one record; a test may change it (sync conflict).
let remoteOverride = null;
const zoteroRemote = () => remoteOverride ?? { key: "ZOTK2345", version: 20, data: { key: "ZOTK2345", itemType: "book", title: "Kitâbü't-Ta'arruf", creators: [{ creatorType: "author", lastName: "Kelâbâzî", firstName: "Ebû Bekir" }], publisher: "Matbaatü's-Saâde", place: "Kahire", date: "1933", tags: [{ tag: "tasavvuf" }], collections: [] } };
await page.route("https://api.zotero.org/**", async (r) => {
  const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "*", "Access-Control-Expose-Headers": "Total-Results, Last-Modified-Version" };
  if (r.request().method() === "OPTIONS") return r.fulfill({ status: 204, headers: cors });
  if (r.request().method() === "POST") {
    const body = JSON.parse(r.request().postData());
    zoteroPosts.push(body);
    const successful = Object.fromEntries(body.map((b, i) => [String(i), { key: b.key, version: 21 }]));
    return r.fulfill({ contentType: "application/json", headers: { ...cors, "Last-Modified-Version": "21" }, body: JSON.stringify({ successful, unchanged: {}, failed: {} }) });
  }
  const url = r.request().url();
  const body = url.includes("/collections")
    ? []
    : [zoteroRemote()];
  return r.fulfill({ contentType: "application/json", headers: { ...cors, "Total-Results": String(body.length), "Last-Modified-Version": "20" }, body: JSON.stringify(body) });
});
const notes = () => page.evaluate(() => window.__notes());
const waitNotes = (fn, label) => page.waitForFunction(fn, null, { timeout: 8000 }).catch(async () => fail(`${label}: ${JSON.stringify(await notes())}`));
const cite = async (q, vol, loc) => {
  await page.click("#tab-atif");
  await page.fill("#q", q);
  await page.press("#q", "Enter");
  if (vol !== undefined) await page.fill("#basket .vol", vol);
  await page.fill('#basket [data-f="locator"]', loc ?? "");
  await page.press('#basket [data-f="locator"]', "Enter");
};

try {
  await smokeForeign(browser, base, fail);
  await smokeTezTasima(browser, base, fail);
  await smokeHizliAtif(browser, base, fail);
  await smokeDergi(browser, base, fail);
  await page.goto(`${base}taskpane.html?action=insert`);
  await page.waitForSelector("#summary:has-text('kaynak')");
  if (!(await page.isVisible("#empty-library"))) fail("empty library notice missing");

  // The edition from the built-in catalog must also work after reopening the library.
  {
    const d = await browser.newPage({ viewport: { width: 380, height: 900 } });
    await d.route("https://appsforoffice.microsoft.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: FAKE }));
    await d.goto(base + "taskpane.html?action=insert");
    await d.waitForSelector("#summary:has-text('kaynak')");
    await d.waitForFunction(() => document.querySelector("#catalog-status")?.textContent.includes("eser"));
    await d.fill("#q", "Lisânü’l-ʿArab");
    await d.locator("#outside-offer button").filter({ hasText: "1414/1993" }).filter({ hasText: "Lisânü’l-ʿArab" }).first().click();
    const field = d.locator('#basket [aria-label="Madde adı"]');
    await field.waitFor();
    await d.click("#clear-basket");
    await d.reload();
    await d.waitForSelector("#summary:has-text('kaynak')");
    await d.waitForFunction(() => document.querySelector("#catalog-status")?.textContent.includes("eser"));
    await d.fill("#q", "Lisânü’l-ʿArab");
    await d.click("#results .r-title:has-text('Lisânü’l-ʿArab')");
    await field.waitFor();
    if (await field.inputValue() || !(await d.textContent("#basket")).includes("1414/1993")) fail("catalog dictionary field");
    console.log("Lisânü’l-ʿArab 1414/1993: Madde adı, katalog ve kayıtlı kitap");
    await d.click("#clear-basket");
    await d.fill("#q", "Muʿcemü meḳāyîsi’l-luġa");
    await d.locator("#outside-offer button").filter({ hasText: "1392/1972" }).filter({ hasText: "Muʿcemü meḳāyîsi’l-luġa" }).first().click();
    await field.waitFor();
    if (await field.inputValue() || !(await d.textContent("#basket")).includes("İbn Fâris")) fail("İbn Fâris dictionary");
    await field.fill("Deneme");
    await d.waitForSelector("#preview:has-text('“Deneme”')");
    console.log("İbn Fâris 1392/1972: Madde adı ve önizleme");
    await d.click("#clear-basket");
    // A catalog row's "Düzenle" puts the record into the library and opens it; the author is in DİA's full name, editable.
    await d.fill("#q", "Ebyâtü’l-istişhâd");
    await d.locator("#outside-offer .outside-row", { hasText: "Ebyâtü’l-istişhâd" }).first().locator("button.outside-edit").click();
    const given = d.locator('[aria-label="Ad"]').first();
    await given.waitFor();
    if ((await given.inputValue()) !== "Ebü’l-Hüseyn Ahmed b. Fâris b. Zekeriyyâ b. Muhammed er-Râzî el-Kazvînî el-Hemedânî") fail(`catalog author not in DİA's full name: ${await given.inputValue()}`);
    console.log("Katalog: Düzenle, müellif DİA tam adıyla");
    await d.click("#ed-back");
    await d.click("#tab-kutuphane");
    await d.selectOption("#lib-new", "book");
    await d.fill('[data-field="title"]', "Deneme Kitabı");
    await d.click("#ed-back");
    await d.click("#tab-atif");
    await d.fill("#q", "Deneme Kitabı");
    await d.click("#results .r-title:has-text('Deneme Kitabı')");
    await d.click("#basket button:has-text('Sözlük maddesi ekle')");
    await d.click("#insert");
    await d.waitForSelector('#basket [data-f="madde"]:focus');
    await d.click("#basket button:has-text('Kitap atfına dön')");
    if (await field.count()) fail("dictionary override did not reset");
    await d.click("#basket button:has-text('Sözlük maddesi ekle')");
    await field.fill("Deneme");
    await d.click("#insert");
    await d.waitForFunction(() => window.__notes().length === 1 && document.querySelector("#basket-section").hidden);
    await d.evaluate(() => window.__select(window.__doc.flow.find((x) => x.fn).fn.controls[0]));
    await d.waitForSelector("#edit-bar:not([hidden])");
    if (await field.inputValue() !== "Deneme") fail("dictionary override lost on edit");
    await d.close();
  }

  // One dictionary record, two headwords in one note. Separate library and document.
  {
    const d = await browser.newPage({ viewport: { width: 380, height: 900 } });
    await d.route("https://appsforoffice.microsoft.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: FAKE }));
    await d.goto(base + "taskpane.html?action=insert");
    await d.waitForSelector("#summary:has-text('kaynak')");
    for (const title of ["Lisânü’l-ʿArab", "Fıkıh ve Hukuk Terimleri Sözlüğü"]) {
      await d.click("#tab-kutuphane");
      await d.selectOption("#lib-new", "book");
      await d.fill('[data-field="title"]', title);
      await d.click("#ed-back");
      await d.click("#tab-atif");
      await d.fill("#q", title);
      const result = d.locator('#results [role="option"]').filter({ hasText: title }).first();
      await result.locator(".r-type:has-text('Sözlük')").waitFor();
      await result.click();
      const headword = d.locator('#basket [data-f="madde"]');
      if (await headword.inputValue()) fail("book title used as headword");
      await d.click("#insert");
      await d.waitForSelector('#basket [data-f="madde"]:focus');
      await d.click("#clear-basket");
    }
    await d.click("#tab-kutuphane");
    await d.selectOption("#lib-new", "dictionaryEntry");
    await d.fill('[data-field="dictionaryTitle"]', "Deneme Sözlüğü");
    await d.click("#ed-fields button:has-text('+ Kişi ekle')");
    await d.locator("#ed-fields .creator input").first().fill("Örnek");
    await d.click("#ed-back");
    await d.click("#tab-atif");
    await d.fill("#q", "deneme sözlüğü");
    await d.click("#results .r-title:has-text('Deneme Sözlüğü')");
    await d.click("#insert");
    await d.waitForSelector('#basket [data-f="madde"]:focus');
    const fillEntry = async (name, vol, page) => {
      const row = d.locator("#basket > li").last();
      await row.locator('[data-f="madde"]').fill(name);
      await row.locator(".vol").fill(vol);
      await row.locator('[data-f="locator"]').fill(page);
    };
    await fillEntry("Elma", "1", "42");
    await d.click("#basket button:has-text('Aynı sözlükten')");
    await fillEntry("Elma", "1", "42");
    await d.waitForSelector("#preview:has-text('1/42')");
    await d.waitForTimeout(150);
    if ((await d.textContent("#preview")).split("“Elma”").length !== 2) fail("duplicate dictionary preview");
    await fillEntry("Armut", "2", "53");
    const started = performance.now();
    await d.click("#insert");
    await d.waitForFunction(() => window.__notes().length === 1 && document.querySelector("#basket-section").hidden);
    console.log("Sözlük, iki madde (taklit Word, tıklamadan sepetin kapanmasına):", Math.round(performance.now() - started), "ms");
    const note = await d.evaluate(() => window.__notes()[0]);
    if (!note.includes("“Elma”, 1/42; Örnek, “Armut”, 2/53.") || note.split("Deneme Sözlüğü").length !== 2) fail("dictionary: " + note);
    await d.evaluate(() => window.__select(window.__doc.flow.find((x) => x.fn).fn.controls[0]));
    await d.waitForSelector("#edit-bar:not([hidden])");
    if ((await d.locator('#basket [data-f="madde"]').evaluateAll((els) => els.map(e => e.value))).join() !== "Elma,Armut") fail("dictionary edit");
    await d.close();
  }

  // Vefeyât's Teslim öncesi temizle inside Künye: Künye's citations and bibliography become plain text too.
  {
    const d = await browser.newPage({ viewport: { width: 380, height: 900 } });
    await d.route("https://appsforoffice.microsoft.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: FAKE }));
    await d.goto(base + "taskpane.html?action=insert");
    await d.waitForSelector("#summary:has-text('kaynak')");
    await d.click("#tab-kutuphane");
    await d.selectOption("#lib-new", "book");
    await d.fill('[data-field="title"]', "Teslim Kitabı");
    await d.click("#ed-back");
    await d.click("#tab-atif");
    await d.fill("#q", "Teslim Kitabı");
    await d.click("#results .r-title:has-text('Teslim Kitabı')");
    await d.click("#insert");
    await d.waitForFunction(() => window.__notes().length === 1 && document.querySelector("#basket-section").hidden);
    await d.click("#tab-belge");
    await d.click("#bibliography");
    await d.waitForSelector("#message:has-text('Kaynakça')");
    const controls = () => d.evaluate(() => window.__doc.flow.reduce((n, x) => n + (x.fn ? x.fn.controls.length : 0) + (x.cc ? 1 : 0) + (x.controls?.length ?? 0), 0));
    if (!(await controls())) fail("no Künye controls before the submission cleanup");
    await d.click("#tab-vefeyat");
    // Vefeyât is ready once it has read the selection (no name selected here).
    await d.waitForFunction(() => /şahıs adı/.test(document.querySelector("#vefeyat-host")?.shadowRoot?.getElementById("message")?.textContent ?? ""));
    await d.evaluate(() => document.querySelector("#vefeyat-host").shadowRoot.getElementById("run-temizlik").click());
    await d.evaluate(() => document.querySelector("#vefeyat-host").shadowRoot.getElementById("run-temizlik").click());
    const vefMessage = () => d.evaluate(() => document.querySelector("#vefeyat-host").shadowRoot.getElementById("message")?.textContent ?? "");
    await d.waitForFunction(() => /Temizlendi|temizliği/.test(document.querySelector("#vefeyat-host").shadowRoot.getElementById("message")?.textContent ?? ""), null, { timeout: 8000 }).catch(async () => fail(`submission cleanup: ${await vefMessage()} | ${await d.textContent("#message")}`));
    const said = await vefMessage();
    if (!said.includes("1 atıf ve kaynakça düz metne çevrildi")) fail(`submission cleanup left Künye's citations: ${said}`);
    if (await controls()) fail("Künye controls left after the submission cleanup");
    if (!(await d.evaluate(() => window.__notes()[0] ?? "")).includes("Teslim Kitabı")) fail("citation text lost in the submission cleanup");
    if (await d.evaluate(() => "derkenar" in window.__doc.settings)) fail("citation state left after the submission cleanup");
    console.log("Teslim öncesi temizle: atıf ve kaynakça düz metin");
    await d.close();
  }

  // Evre 2: Künye Komut, dipnot hafızası, atıf pusulası, iç göndermeler, kaynaklandırma görevleri.
  {
    const d = await browser.newPage({ viewport: { width: 380, height: 900 } });
    const errs = [];
    d.on("pageerror", (e) => errs.push(e.message));
    await d.route("https://appsforoffice.microsoft.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: FAKE }));
    await d.goto(base + "taskpane.html?action=insert");
    await d.waitForSelector("#summary:has-text('kaynak')");
    await d.click("#tab-kutuphane");
    await d.selectOption("#lib-new", "book");
    await d.fill('[data-field="title"]', "Tahrîr Deneme Kitabı");
    await d.click("#ed-back");
    const dnotes = () => d.evaluate(() => window.__notes());
    const msg = () => d.textContent("#message");
    const komut = async (text) => {
      if (await d.$eval("#komut", (e) => e.hidden)) await d.keyboard.press("Control+k");
      await d.waitForSelector("#komut:not([hidden])", { timeout: 4000 }).catch(() => fail("Ctrl+K Künye Komut'u açmadı"));
      await d.fill("#komut-q", text);
    };
    // Kütüphanedeki kayıt Atıf sonuçlarında Düzenle ile açılır (katalogdan eklenmiş kitaplar için).
    await d.click("#tab-atif");
    await d.fill("#q", "Tahrîr Deneme");
    await d.click('#results li:has-text("Tahrîr Deneme Kitabı") .r-edit');
    await d.waitForSelector("#view-kaynak:not([hidden])", { timeout: 4000 }).catch(() => fail("Atıf sonucundaki Düzenle düzenleyiciyi açmadı"));
    if (await d.evaluate(() => window.__notes().length)) fail("Düzenle atıf ekledi");
    await d.click("#ed-back");
    await d.click("#tab-atif");
    await d.fill("#q", "");
    // 2.1: eser ve yer yazıp Enter: atıf; önizleme belgeye bir şey yazmadan gösterilir.
    await d.click("#tab-atif");
    await komut("tahrir 1/45");
    await d.waitForSelector('#komut-list [aria-selected="true"]:has-text("Tahrîr Deneme Kitabı — 1/45")');
    await d.waitForSelector("#komut-preview:has-text('Atıf:')", { timeout: 4000 }).catch(async () => fail("Künye Komut önizlemesi: " + (await d.textContent("#komut-preview"))));
    if ((await dnotes()).length) fail("Künye Komut önizlemesi belgeye yazdı");
    await d.press("#komut-q", "Enter");
    await d.waitForFunction(() => window.__notes().length === 1, null, { timeout: 8000 }).catch(async () => fail(`Künye Komut atıfı: ${await msg()}`));
    if (!(await d.$eval("#komut", (e) => e.hidden))) fail("atıftan sonra Künye Komut kapanmadı");
    if (!(await dnotes())[0].includes("1/45")) fail("Künye Komut atıfı: " + (await dnotes())[0]);
    // 2.2: yalnız yeni sayfa: son eser; önceki cilt yalnız açıkça gösterilerek önerilir.
    await komut("47");
    await d.waitForSelector('#komut-list [aria-selected="true"]:has-text("Tahrîr Deneme Kitabı — 1/47")');
    await d.waitForSelector('#komut-list [aria-selected="true"] .r-more:has-text("son atıftaki cilt 1")');
    await d.waitForSelector('#komut-list li:has-text("Tahrîr Deneme Kitabı — s. 47")');
    await d.press("#komut-q", "Enter");
    await d.waitForFunction(() => window.__notes().length === 2, null, { timeout: 8000 }).catch(async () => fail(`yalnız sayfa ile atıf: ${await msg()}`));
    if (!(await dnotes())[1].includes("1/47")) fail("yeni sayfa atfı: " + (await dnotes())[1]);
    // Yapılmamış modül çalışır görünmez; Esc kapatır.
    await komut("#");
    await d.waitForSelector('#komut-list li[aria-disabled="true"]:has-text("fiş")');
    await d.press("#komut-q", "Enter");
    await d.waitForSelector("#message:has-text('henüz geliştirilmedi')");
    await d.press("#komut-q", "Escape");
    // Eser kısayolu (+kisayol) sonra kısayolla atıf.
    await komut("+kısayol");
    await d.press("#komut-q", "Enter");
    await d.waitForSelector("#komut:not([hidden])");
    await d.fill("#komut-q", "tdk");
    await d.press("#komut-q", "Enter");
    await d.waitForSelector("#message:has-text('\"tdk\" artık')", { timeout: 4000 }).catch(async () => fail(`kısayol: ${await msg()}`));
    await komut("tdk 2/3");
    await d.waitForSelector('#komut-list [aria-selected="true"]:has-text("Tahrîr Deneme Kitabı — 2/3")');
    await d.press("#komut-q", "Escape");
    // 2.3: >pusula: Belge sekmesinde harita; başlıklar istenince okunur.
    await d.evaluate(() => {
      const f = window.__doc.flow;
      const second = f.filter((x) => x.fn)[1];
      f.unshift({ kind: "text", text: "Giriş", style: "Heading1" });
      f.splice(f.indexOf(second), 0, { kind: "text", text: "Birinci Bölüm", style: "Heading1" }, { kind: "text", text: "Tartışmalı pasaj metni." });
      window.__doc.cursor = f.length;
    });
    await komut(">pusula");
    await d.waitForSelector('#komut-list [aria-selected="true"]:has-text("Atıf pusulası")');
    await d.press("#komut-q", "Enter");
    await d.waitForSelector("#work-summary:has-text('1 / 1 eser')", { timeout: 8000 }).catch(async () => fail(`pusula: ${await d.textContent("#work-summary")}`));
    if (!(await d.textContent("#work-list summary")).includes("2 atıf · c. 1 · 2 farklı yer · ilk Dipnot 1 · son Dipnot 2")) fail("pusula satırı: " + (await d.textContent("#work-list summary")));
    await d.click("#work-sections");
    await d.waitForSelector("#message:has-text('2 başlık okundu; 2 atıfın bölümü bulundu')", { timeout: 8000 }).catch(async () => fail(`bölümler: ${await msg()}`));
    await d.click("#work-list summary");
    await d.waitForSelector("#work-list .pusula:has-text('Bölümler: Giriş • Birinci Bölüm')");
    await d.click('#work-list button:has-text("Dipnot 2")');
    await d.waitForFunction(() => window.__doc.selected === window.__doc.flow.filter((x) => x.fn)[1].fn.controls[0]);
    // >onceki: imleçten önceki dipnotun kaynağı sepete, sayfa boş.
    await d.evaluate(() => { window.__doc.selected = null; window.__doc.cursor = window.__doc.flow.length; });
    await komut(">önceki");
    await d.press("#komut-q", "Enter");
    await d.waitForSelector("#message:has-text('Dipnot 2 kaynağı sepette')", { timeout: 8000 }).catch(async () => fail(`önceki dipnot: ${await msg()}`));
    if ((await d.inputValue('#basket [data-f="locator"]')) !== "" || (await d.inputValue("#basket .vol")) !== "1") fail("önceki dipnot: sayfa boş, cilt görünür olmalı");
    await d.click("#clear-basket");
    // 2.4: başlığa ve dipnota gönderme; hedef silinince bozuk; elle yazılmış gönderme.
    await d.click("#tab-belge");
    await d.click("#xref-box > summary");
    await d.click("#xref-targets-btn");
    // The row goes to the target and changes nothing; "Gönderme koy" writes the reference at the cursor.
    {
      const cursor = await d.evaluate(() => window.__doc.cursor);
      const flowLength = await d.evaluate(() => window.__doc.flow.length);
      await d.click('#xref-list button.xref-go:has-text("Birinci Bölüm")');
      await d.waitForFunction(() => { const f = window.__doc.flow; return window.__doc.cursor === f.findIndex((x) => x.text === "Birinci Bölüm"); }, null, { timeout: 8000 }).catch(async () => fail(`hedefe git: ${await msg()}`));
      if ((await d.evaluate(() => window.__doc.flow.length)) !== flowLength) fail("hedefe git belgeyi değiştirdi");
      await d.evaluate((c) => { window.__doc.cursor = c; }, cursor);
    }
    await d.click('#xref-list li:has-text("Birinci Bölüm") button.xref-put');
    await d.waitForSelector("#message:has-text('Gönderme eklendi: “Birinci Bölüm”')", { timeout: 8000 }).catch(async () => fail(`iç gönderme: ${await msg()}`));
    await d.selectOption("#xref-kind", "footnote");
    await d.click("#xref-targets-btn");
    await d.click('#xref-list li:has-text("2. dipnot") button.xref-go');
    await d.waitForFunction(() => { const f = window.__doc.flow; return window.__doc.cursor === f.indexOf(f.filter((x) => x.fn)[1]); }, null, { timeout: 8000 }).catch(async () => fail(`dipnota git: ${await msg()}`));
    await d.evaluate((c) => { window.__doc.cursor = c; }, await d.evaluate(() => window.__doc.flow.length));
    await d.click('#xref-list li:has-text("2. dipnot") button.xref-put');
    await d.waitForSelector("#message:has-text('Gönderme eklendi: “2”')", { timeout: 8000 }).catch(async () => fail(`dipnot göndermesi: ${await msg()}`));
    await d.click("#xref-update");
    await d.waitForSelector("#xref-status:has-text('2 gönderme güncellendi; hepsinin hedefi yerinde')", { timeout: 8000 }).catch(async () => fail(`güncelle: ${await d.textContent("#xref-status")}`));
    await d.evaluate(() => { const f = window.__doc.flow; f.splice(f.findIndex((x) => x.text === "Birinci Bölüm"), 1); });
    await d.click("#xref-update");
    await d.waitForSelector("#xref-status:has-text('1 tanesi bozuk')", { timeout: 8000 }).catch(async () => fail(`silinen hedef: ${await d.textContent("#xref-status")}`));
    await d.waitForSelector("#xref-list .bad:has-text('Hedef silinmiş')");
    await d.evaluate(() => window.__doc.flow.push({ kind: "text", text: "Bu konu için bk. dn. 9." }));
    await d.click("#xref-hand");
    await d.waitForSelector("#xref-status:has-text('1 elle yazılmış gönderme bulundu (1 kesin hatalı)')", { timeout: 8000 }).catch(async () => fail(`elle gönderme: ${await d.textContent("#xref-status")}`));
    // 2.5: görev imleçteki paragrafa bağlanır, belgeyle saklanır, silinen yere götürmez.
    await d.evaluate(() => { const f = window.__doc.flow; window.__doc.cursor = f.findIndex((x) => x.text === "Tartışmalı pasaj metni.") + 1; });
    await d.click("#task-box > summary");
    await d.selectOption("#task-type", "sayfa");
    await d.selectOption("#task-prio", "yuksek");
    await d.fill("#task-note", "Beyrut baskısı");
    await d.click("#task-add");
    await d.waitForSelector("#message:has-text('Görev eklendi: Sayfa doğrulanacak: Beyrut baskısı')", { timeout: 8000 }).catch(async () => fail(`görev: ${await msg()}`));
    const saved = await d.evaluate(() => JSON.parse(window.__doc.settings.derkenar).tasks ?? []);
    if (saved.length !== 1 || !saved[0].bookmark?.startsWith("_KunyeG_") || saved[0].snippet !== "Tartışmalı pasaj metni.") fail("görev belgeye kaydedilmedi: " + JSON.stringify(saved));
    await d.click("#task-sections");
    await d.waitForSelector("#message:has-text('1 / 1 görevin bölümü bulundu')", { timeout: 8000 }).catch(async () => fail(`görev bölümü: ${await msg()}`));
    await d.selectOption("#task-f-section", "Giriş");
    await d.waitForSelector("#task-list .task-title:has-text('Beyrut baskısı')");
    await d.evaluate(() => (window.__doc.cursor = 0));
    await d.click('#task-list button:has-text("Git")');
    await d.waitForSelector("#message:has-text('Görevin yeri seçildi')");
    if (await d.evaluate(() => window.__doc.flow[window.__doc.cursor - 1]?.text) !== "Tartışmalı pasaj metni.") fail("Git görevin yerine gitmedi");
    await d.click("#tab-aktar");
    await d.click("#tab-belge");
    await d.waitForSelector("#unlink-scope:has-text('Teslimden önce: 1 açık kaynaklandırma görevi (1 yüksek öncelikli)')", { timeout: 4000 }).catch(async () => fail(`teslim kapsamı: ${await d.textContent("#unlink-scope")}`));
    await d.evaluate(() => { const f = window.__doc.flow; f.splice(f.findIndex((x) => x.text === "Tartışmalı pasaj metni."), 1); window.__doc.cursor = 0; });
    await d.click("#task-verify");
    await d.waitForSelector("#message:has-text('1 görevin yeri silinmiş')", { timeout: 8000 }).catch(async () => fail(`doğrula: ${await msg()}`));
    await d.click('#task-list button:has-text("Git")');
    await d.waitForSelector("#message:has-text('başka yere gidilmedi')");
    if (await d.evaluate(() => window.__doc.cursor) !== 0) fail("silinmiş görev imleci taşıdı");
    // Teslimden önce açık görev raporu: Denetim ve düz metin uyarısı.
    await d.click("#tab-denetim");
    await d.selectOption("#chk-scope", "document");
    await d.click("#chk-run").catch(() => undefined);
    await d.waitForSelector("#chk-summary:has-text('1 açık kaynaklandırma görevi')", { timeout: 8000 }).catch(async () => fail(`denetim görev raporu: ${await d.textContent("#chk-summary")}`));
    if (errs.length) fail("Evre 2 sayfa hataları: " + errs.join(" | "));
    console.log("Evre 2: Künye Komut, hafıza, pusula, iç gönderme, görevler");
    await d.close();
  }

  // 1. Zotero RDF export: items, collections, notes, tags, İSNAD roles.
  await page.click("#tab-aktar");
  await page.setInputFiles("#file", { name: "kutuphane.rdf", mimeType: "application/rdf+xml", buffer: RDF });
  await page.waitForSelector("#message:has-text('3 kaynak eklendi, 2 koleksiyon')");

  // 1b. Document privacy (E1.03): by default the library is not written into the document.
  await page.waitForTimeout(5000);
  if ((await page.evaluate(() => sessionStorage.getItem("__xml") || "")).includes("derkenar")) fail("library copy written into the document without being turned on");
  // Simulate a pre-existing backup and legacy opt-in from an older version.
  await page.click("#tab-belge");
  if (await page.locator("#keep-library").count()) fail("full library embedding still available");
  const legacy = await page.evaluate(async () => {
    const db = await new Promise((resolve) => { const q = indexedDB.open("derkenar"); q.onsuccess = () => resolve(q.result); });
    const all = (name) => new Promise((resolve) => {
      const q = db.transaction(name).objectStore(name).getAll();
      q.onsuccess = () => resolve(q.result);
    });
    const data = { v: 1, saved: new Date().toISOString(), items: await all("items"), collections: await all("collections"), searches: [], tagColors: [] };
    db.close();
    window.__doc.settings.derkenar = JSON.stringify({ ...JSON.parse(window.__doc.settings.derkenar || "{}"), v: 1, keepLibrary: true });
    return data;
  });
  const compressed = Buffer.from((await import("node:zlib")).gzipSync(JSON.stringify(legacy))).toString("base64");
  const legacyXml = JSON.stringify([{ id: "legacy", xml: `<derkenar xmlns="https://apoyraz58-max.github.io/derkenar/library" v="1">${compressed}</derkenar>` }]);
  await checkCleanup(context, base, JSON.parse(legacyXml)[0].xml);
  await page.evaluate((parts) => sessionStorage.setItem("__xml", parts), legacyXml);
  // Capture the old setting before startup refresh can normalize and save it.
  const partsBefore = await page.evaluate(() => sessionStorage.getItem("__xml"));
  await page.evaluate(() => sessionStorage.setItem("__settings", JSON.stringify(window.__doc.settings)));
  await page.reload();
  await page.waitForSelector("#summary:has-text('3 kaynak')");
  if (!(await page.evaluate(() => JSON.parse(window.__initialSettings.derkenar || "{}").keepLibrary))) fail("test setup: settings not kept over the reload");
  await page.click("#tab-belge");
  await page.uncheck("#auto");
  // The choice lasts for this session only: the saved setting carries no "auto".
  await page.waitForFunction(() => !("keepLibrary" in JSON.parse(window.__doc.settings.derkenar)));
  if (await page.evaluate(() => "auto" in JSON.parse(window.__doc.settings.derkenar))) fail("automatic update choice saved into the document");
  if (await page.evaluate(() => "keepLibrary" in JSON.parse(window.__doc.settings.derkenar))) fail("obsolete library setting survived save");
  await page.waitForTimeout(5000);
  if ((await page.evaluate(() => sessionStorage.getItem("__xml"))) !== partsBefore) fail("unchanged library rewritten into the document on open");
  // Office's add-in storage is wiped (cache cleared, add-in re-added): the backup is offered, never merged by itself.
  await page.evaluate(() => new Promise((r) => { const q = indexedDB.deleteDatabase("derkenar"); q.onsuccess = q.onerror = q.onblocked = () => r(); }));
  await page.reload();
  await page.waitForSelector("#copy-offer:not([hidden])", { timeout: 10000 }).catch(() => fail("no offer for the document's library backup"));
  if (!(await page.textContent("#copy-offer-text")).includes("Kütüphaneniz boş")) fail("offer text for an empty library");
  const dbCount = () => page.evaluate(() => new Promise((r) => { const q = indexedDB.open("derkenar"); q.onsuccess = () => { const c = q.result.transaction("items").objectStore("items").count(); c.onsuccess = () => (r(c.result), q.result.close()); }; q.onerror = () => r(-1); }));
  if ((await dbCount()) !== 0) fail("library filled from the document before the user chose");
  await page.click("#copy-offer-show");
  await page.waitForSelector("#copy-review-list li", { timeout: 5000 });
  if ((await page.locator("#copy-review-list li").count()) !== 3) fail("backup review does not list the 3 records");
  await page.click("#copy-adopt");
  await page.waitForSelector("#message:has-text('3 kaynak kütüphanenize eklendi')", { timeout: 10000 });

  // 2. Library: collection tree, editor with roles, İSNAD fix, autosave.
  await page.click("#tab-kutuphane");
  const options = await page.locator("#lib-view option").allTextContents();
  if (!options.some((o) => o.startsWith("Tez (")) || !options.some((o) => o.includes("└ Usûl"))) fail(`collections: ${options}`);
  await page.selectOption("#lib-view", { label: options.find((o) => o.startsWith("Tez ("))});
  if ((await page.locator("#lib-list li.item-row").count()) !== 2) fail("collection Tez (with Usûl) should show 2 items");
  await page.click("#lib-list li.item-row:has-text('Kelâm')");
  await page.waitForSelector("#view-kaynak:not([hidden])");
  await page.click("#ed-issues button:has-text('Düzelt')");
  await page.waitForFunction(() => document.querySelector('[data-field="pages"]')?.value === "45-78");
  await page.click("#ed-back");
  await page.selectOption("#lib-view", "all");
  await page.click("#lib-list li.item-row:has-text('Müstasfâ')");
  const roles = await page.locator('#ed-fields .creator .pick[data-f="role"]').evaluateAll((els) => els.map((e) => e.value));
  if (JSON.stringify(roles) !== JSON.stringify(["author", "muhakkik", "nasir"])) fail(`roles: ${roles}`);
  if (!(await page.textContent("#ed-notes .rich")).includes("Önemli nüsha")) fail("note missing");
  // Add a hazırlayan and a date, save by typing.
  await page.click("#ed-fields button:has-text('+ Kişi ekle')");
  await page.locator("#ed-fields .creator .pick-btn").last().click();
  if (shots) await page.screenshot({ path: `${shots}/rol.png` });
  await page.click('#ed-fields .pick-list li[data-v="hazirlayan"]');
  if (await page.isVisible("#ed-fields .pick-pop")) fail("role list stayed open");
  await page.locator("#ed-fields .creator input").nth(-2).fill("Hazır");
  await page.locator("#ed-fields .creator input").last().fill("Veli");
  await page.fill('[data-field="date"]', "1413/1993");
  await page.waitForTimeout(600);
  if (shots) await page.screenshot({ path: `${shots}/kaynak.png`, fullPage: true });

  // 2b. Transkripsiyon klavyesi writes where the cursor is.
  await page.click("#translit-toggle");
  await page.click('[data-field="title"]');
  await page.keyboard.press("End");
  await page.click('#translit-keys .tk:has-text("ḥ")');
  if (!(await page.inputValue('[data-field="title"]')).endsWith("ḥ")) fail("transliteration key");
  await page.keyboard.press("Backspace");
  await page.click("#translit-toggle");

  // 3. New item by hand (manuscript) with İSNAD warnings.
  await page.click("#ed-back");
  await page.selectOption("#lib-new", "manuscript");
  await page.waitForSelector("#view-kaynak:not([hidden])");
  await page.fill('[data-field="title"]', "Risâle fi'l-vücûd");
  await page.click("#ed-fields button:has-text('+ Kişi ekle')");
  await page.locator("#ed-fields .creator input").first().fill("Kemalpaşazâde");
  await page.waitForSelector("#ed-issues:has-text('kütüphane')");
  await page.fill('[data-field="archive"]', "Süleymaniye Ktp.");
  await page.fill('[data-field="archiveLocation"]', "Fatih, 5426");
  await page.waitForTimeout(500);

  // 4. Citations: cilt/sayfa, short form, insert before, automatic updates.
  await cite("gazzali mustasfa", "1", "45");
  await waitNotes(() => window.__notes().length === 1, "first note");
  let n = await notes();
  if (n[0] !== "Ebû Hâmid Muhammed b. Muhammed Gazzâlî, el-Müstasfâ min ʿilmi’l-uṣûl, nşr. Ali Nâşir, thk. Hamza b. Züheyr Hâfız, haz. Veli Hazır (Medine: el-Câmiʿatü’l-İslâmiyye, 1413/1993), 1/45.") fail(`note 1: ${n[0]}`);
  // Separate document, same library. Put the caret inside an existing control
  // both before and after choosing an additional source.
  {
    const inner = await page.context().newPage();
    await inner.route("https://appsforoffice.microsoft.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: FAKE }));
    await inner.goto(base + "taskpane.html?action=insert");
    await inner.waitForSelector("#summary:has-text('kaynak')");
    const choose = async (q, key) => {
      await inner.fill("#q", q);
      await inner.waitForSelector("#results .r-title");
      await inner.press("#q", key);
    };
    const inside = () => inner.evaluate(() => window.__select(window.__doc.flow.find((x) => x.fn).fn.controls[0]));
    const checkGroup = async (pages) => {
      await inner.waitForSelector("#basket-section[hidden]", { state: "attached", timeout: 8000 });
      const state = await inner.evaluate(() => ({
        notes: window.__notes(), groups: Object.values(JSON.parse(window.__doc.settings.derkenar).citations),
      }));
      if (state.notes.length !== 1 || state.groups.length !== 1 ||
          state.groups[0].items.map((r) => r.locator).join(",") !== pages ||
          state.groups[0].items[0].volume !== "1" || !state.notes[0].includes("1/45; ")) fail("inside citation: " + JSON.stringify(state));
    };
    await choose("gazzali mustasfa 1/45", "Enter");
    await inner.click("#insert");
    await inner.waitForFunction(() => window.__notes()[0]?.endsWith("1/45."));
    await inside();
    await inner.waitForSelector("#edit-bar:not([hidden])");
    await choose("yilmaz 71", "Control+Enter");
    await checkGroup("45,71");
    await inner.evaluate(() => window.__select(null));
    await choose("kemalpasazade 13b", "Enter");
    await inside();
    await inner.waitForTimeout(350);
    await inner.click("#insert");
    await checkGroup("45,71,13b");
    await inside();
    await inner.waitForSelector("#edit-bar:not([hidden])");
    await choose("gazzali mustasfa 2/82", "Enter");
    await inner.getByRole("button", { name: "Atfa ekle", exact: true }).click();
    await checkGroup("45,71,13b,82");
    await inner.close();
  }
  // First citation already present, then the same pages plus another work in the basket.
  // Word may omit the control in the paragraph slice at the end of a footnote.
  {
    const repeat = await browser.newPage();
    await repeat.route("https://appsforoffice.microsoft.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: FAKE }));
    await repeat.goto(base + "taskpane.html?action=insert");
    await repeat.waitForSelector("#summary:has-text('kaynak')");
    await repeat.click("#tab-aktar");
    const books = RDF.toString().replace(/<bib:Article[\s\S]*$/, `
      <bib:Book rdf:about="#item_2">
        <z:itemType>book</z:itemType>
        <dc:title>İkinci Deneme Kitabı</dc:title>
        <dc:date>2015</dc:date>
      </bib:Book>
    </rdf:RDF>`);
    await repeat.setInputFiles("#file", { name: "iki-kitap.rdf", mimeType: "application/rdf+xml", buffer: Buffer.from(books) });
    await repeat.waitForSelector("#message:has-text('2 kaynak eklendi')");
    await repeat.click("#tab-atif");
    const choose = async (q) => {
      await repeat.fill("#q", q);
      await repeat.waitForSelector("#results .r-title");
      await repeat.press("#q", "Enter");
    };
    await choose("gazzali mustasfa 1/189-190");
    await repeat.click("#insert");
    await repeat.waitForSelector("#basket-section[hidden]", { state: "attached" });
    const first = await repeat.evaluate(() => window.__notes()[0]);
    if (!first.endsWith("1/189-190.")) fail("first citation: " + first);
    await repeat.evaluate(() => {
      window.__doc.noteCursor = 0;
      window.__doc.omitParagraphControl = true;
    });
    await choose("gazzali mustasfa 1/189-190");
    await choose("ikinci deneme 2/140");
    await repeat.waitForSelector("#preview:has-text('2/140')");
    const preview = await repeat.textContent("#preview");
    const start = Date.now();
    await repeat.evaluate(() => {
      const button = document.getElementById("insert");
      button.click();
      button.click();
    });
    await repeat.waitForSelector("#basket-section[hidden]", { state: "attached", timeout: 8000 });
    const result = await repeat.evaluate(() => ({
      notes: window.__notes(), groups: Object.values(JSON.parse(window.__doc.settings.derkenar).citations),
    }));
    const joined = result.notes[0];
    if (joined !== preview) fail("preview mismatch: " + preview + " / " + joined);
    if (result.notes.length !== 1 || result.groups.length !== 1 || result.groups[0].items.length !== 2 ||
        !joined.startsWith(first.slice(0, -1) + "; ") || joined.split("1/189-190").length !== 2 ||
        !joined.endsWith("2/140.") || joined.split("; ").length !== 2) fail("duplicate first citation: " + JSON.stringify(result));
    console.log("İki kaynak, tek dipnot (ms)", Date.now() - start);
    await repeat.close();
  }
  // Quick format: "gazzali 2/10" fills cilt and sayfa.
  await page.fill("#q", "gazzali 2/10");
  await page.press("#q", "Enter");
  if ((await page.inputValue("#basket .vol")) !== "2" || (await page.inputValue('#basket [data-f="locator"]')) !== "10") fail("quick format");
  // The basket's own drop-down (Yer türü) stays open while Word is busy: nothing redraws the basket, the watcher waits.
  await page.evaluate(() => { window.__mut = 0; window.__sel = document.querySelector("#basket .pick"); new MutationObserver((m) => { window.__mut += m.filter((r) => !r.target.closest?.(".pick")).length; }).observe(document.querySelector("#basket"), { childList: true, subtree: true }); });
  await page.click("#basket .pick-btn");
  await page.waitForTimeout(3500);
  if (!(await page.isVisible("#basket .pick-pop"))) fail("drop-down closed by itself");
  if (await page.evaluate(() => window.__mut || !window.__sel.isConnected)) fail("basket redrawn while its drop-down was open");
  await page.click('#basket .pick-list li:has-text("Varak")');
  if ((await page.textContent("#basket .pick-btn")) !== "Varak" || (await page.isVisible("#basket .pick-pop"))) fail("drop-down choice");
  await page.focus("#basket .pick-btn");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Home");
  for (const k of ["ArrowUp", "ArrowUp", "ArrowUp"]) await page.keyboard.press(k);
  await page.evaluate(() => document.querySelectorAll("#basket .pick-list li")[0].click());
  if ((await page.textContent("#basket .pick-btn")) !== "Sayfa") fail("drop-down back to Sayfa");
  await page.focus('#basket [data-f="locator"]');
  await page.press("#q", "Control+Enter");
  await waitNotes(() => window.__notes()[1] === "Gazzâlî, el-Müstasfâ min ʿilmi’l-uṣûl, 2/10.", "short form");
  await cite("yilmaz", undefined, "50");
  await cite("kemalpasazade", undefined, "12b");
  await waitNotes(() => window.__notes().length === 4, "four notes");
  n = await notes();
  if (!n[3].includes("Süleymaniye Ktp.") || !n[3].endsWith(", 12b.") || n[3].includes("vr.")) fail(`manuscript: ${n[3]}`);
  // Recent use is insertion order, frequency counts distinct citation controls.
  await page.waitForSelector("#results .group-head:has-text('sık kullanılanlar')");
  const picks = page.locator('#results [role="option"]');
  const firstThree = await picks.evaluateAll(rows => rows.slice(0, 3).map(row => row.textContent));
  if (!firstThree[0].includes("Kemalpaşazâde") || !firstThree[1].includes("Yılmaz") || !firstThree[2].includes("2 atıf") || !firstThree[2].includes("Gazzâlî")) fail("suggestions: " + firstThree);
  await page.press("#q", "ArrowDown");
  await page.press("#q", "ArrowDown");
  if (await picks.nth(2).getAttribute("aria-selected") !== "true") fail("suggestion headings intercepted navigation");
  // Inserted before everything: becomes full, the old first one shortens.
  await page.evaluate(() => (window.__doc.cursor = 0));
  await cite("gazzali", "3", "7");
  await waitNotes(() => window.__notes().length === 5 && window.__notes()[1] === "Gazzâlî, el-Müstasfâ min ʿilmi’l-uṣûl, 1/45.", "insert before");
  await page.waitForSelector('#results [role="option"][aria-selected="true"]:has-text("3 atıf")');
  // The user deletes the first footnote in Word (not through Künye): the next one becomes full by itself.
  await page.evaluate(() => {
    const d = window.__doc;
    const [first, second] = d.flow.filter(x => x.fn);
    const cc = second.fn.controls[0];
    d.undoFirst = first;
    d.undoRuns = cc.runs;
    d.undoId = cc.tag.slice("DERKENAR:C:".length);
    d.beforeDelete = JSON.parse(d.settings.derkenar).rendered[d.undoId];
    d.flow.splice(d.flow.indexOf(first), 1);
    // Refuse one rewrite. The watcher must retry without a further edit.
    const insert = cc.insertText;
    cc.insertText = (...args) => {
      cc.insertText = insert;
      d.rejected = true;
      throw new Error("Simulated Word write rejection");
    };
  });
  await waitNotes(() => window.__doc.rejected && window.__notes()[0].startsWith("Ebû Hâmid Muhammed b. Muhammed Gazzâlî") && window.__notes()[0].endsWith("1/45."), "retry after delete");
  // Undo restores both the removed footnote and the earlier short text.
  await page.evaluate(() => {
    const d = window.__doc;
    const cc = d.flow.find(x => x.fn).fn.controls[0];
    cc.runs = d.undoRuns;
    d.flow.unshift(d.undoFirst);
  });
  await waitNotes(() => {
    const d = window.__doc;
    const st = JSON.parse(d.settings.derkenar);
    return !st.edited?.[d.undoId] && st.rendered[d.undoId] === d.beforeDelete && st.citations[d.undoFirst.fn.controls[0].tag.slice("DERKENAR:C:".length)]?.items[0].locator === "7";
  }, "undo restores citation and short form");
  await page.evaluate(() => window.__doc.flow.shift());
  await waitNotes(() => window.__notes()[0].startsWith("Ebû Hâmid") && window.__notes()[0].endsWith("1/45."), "redo after delete");
  // The user moves (cut/paste) the Yılmaz note to the front: it stays full, Gazzâlî notes keep their order.
  await page.evaluate(() => {
    const d = window.__doc;
    const fns = d.flow.filter((x) => x.fn);
    const y = fns.find((x) => x.fn.controls[0].text.includes("Yılmaz"));
    d.flow.splice(d.flow.indexOf(y), 1);
    d.flow.unshift(y);
  });
  await page.waitForTimeout(2200);
  n = await notes();
  if (!n[0].startsWith("Ahmet Yılmaz") || !n[1].startsWith("Ebû Hâmid")) fail(`after move: ${JSON.stringify(n)}`);
  // Usage map uses the new note order after the move, without rewriting the notes.
  await page.click("#tab-belge");
  await page.click("#work-map > summary");
  await page.waitForSelector("#work-summary:has-text('3 / 3 eser')");
  await page.fill("#work-query", "gazzali");
  await page.click("#work-list summary");
  await page.waitForSelector("#work-list details[open] button");
  const locations = await page.locator("#work-list button").allTextContents();
  if (locations.join("|") !== "Dipnot 2 — 1/45|Dipnot 3 — 2/10") fail("usage order: " + locations);
  await page.fill("#work-query", "gazzali 2/10");
  await page.click("#work-list summary");
  await page.click('#work-list button:has-text("Dipnot 3")');
  await page.waitForFunction(() => window.__doc.selected === window.__doc.flow.filter(x => x.fn)[2].fn.controls[0]);
  if (JSON.stringify(await notes()) !== JSON.stringify(n)) fail("usage map modified the notes");
  await page.evaluate(() => { window.__doc.selected = null; });
  await page.click("#work-map > summary");
  // Hızlı yazım: the citation goes in at once with a provisional text, told in the banner and
  // kept in the document's state; "Şimdi kesinleştir" puts the document in order.
  await page.click("#tab-belge");
  await page.selectOption("#update-mode", "hizli");
  await page.waitForSelector("#message:has-text('Hızlı yazım')");
  await page.evaluate(() => (window.__doc.cursor = 0));
  await cite("gazzali", "4", "8");
  await waitNotes(() => window.__notes()[0].startsWith("Ebû Hâmid") && window.__notes()[0].endsWith("4/8."), "provisional note");
  await page.waitForSelector("#pending:not([hidden]):has-text('1 atıf geçici')");
  if ((await notes())[2] !== n[1]) fail("Hızlı yazım rewrote other notes at once");
  if ((JSON.parse(await page.evaluate(() => window.__doc.settings.derkenar)).pending ?? []).length !== 1) fail("pending citation not kept in the document");
  await page.click("#pending-now");
  await page.waitForSelector("#pending", { state: "hidden" });
  await waitNotes(() => window.__notes()[2] === "Gazzâlî, el-Müstasfâ min ʿilmi’l-uṣûl, 1/45.", "provisional settled");
  if (JSON.parse(await page.evaluate(() => window.__doc.settings.derkenar)).pending) fail("pending list not cleared");
  await page.click("#tab-belge");
  await page.selectOption("#update-mode", "akilli");
  // Nihai denetim: everything rendered again from the start, compared with the incremental updates.
  await page.click("#refresh");
  await page.waitForSelector("#refresh-stat:has-text('Nihai denetim')");
  if (!(await page.textContent("#refresh-stat")).includes("hepsi aynıydı")) fail(`incremental differs from a full run: ${await page.textContent("#refresh-stat")}`);
  // Back to the notes as they were (the new one deleted in Word).
  await page.evaluate(() => {
    const d = window.__doc;
    d.flow.splice(d.flow.findIndex((x) => x.fn), 1);
  });
  await waitNotes(() => window.__notes()[0].startsWith("Ahmet Yılmaz") && window.__notes()[1].startsWith("Ebû Hâmid"), "provisional removed");
  // Editing a cited work in the library updates its citations.
  await page.click("#tab-kutuphane");
  await page.click("#lib-list li.item-row:has-text('Kelâm')");
  await page.fill('[data-field="title"]', "Kelâm ilminin doğuşu");
  await waitNotes(() => window.__notes()[0].includes("“Kelâm ilminin doğuşu”"), "library edit flows into note");
  if (shots) await page.screenshot({ path: `${shots}/atif.png`, fullPage: true });

  // 5. Edit a citation from the cursor. The cursor never pulls the user away from another tab.
  await page.click("#tab-kutuphane");
  await page.evaluate(() => window.__select(window.__doc.flow.filter((x) => x.fn)[2].fn.controls[0]));
  await page.waitForTimeout(600);
  if (await page.isHidden("#view-kutuphane")) fail("cursor in a citation switched away from Kütüphane");
  await page.keyboard.press("Alt+1");
  await page.waitForSelector("#edit-bar:not([hidden])");
  await page.fill('#basket [data-f="locator"]', "99");
  await page.click("#insert");
  await waitNotes(() => window.__notes()[2] === "Gazzâlî, el-Müstasfâ min ʿilmi’l-uṣûl, 2/99.", "edit");
  await page.evaluate(() => window.__select(null));

  // 5-. Another work onto an existing citation: its text selected (not a bare cursor), then the cursor
  // gone from it before "Atfa ekle". A prefixed work starts a new sentence; the user can choose ";".
  {
    const third = () => window.__notes()[2];
    const was = await page.evaluate(third);
    const pick = async () => {
      await page.evaluate(() => { window.__select(window.__doc.flow.filter((x) => x.fn)[2].fn.controls[0]); });
      await page.waitForSelector("#edit-bar:not([hidden])");
      await page.fill("#q", "kemalpasazade");
      await page.press("#q", "Enter");
      await page.waitForSelector("#insert:has-text('Atfa ekle')");
    };
    await pick();
    await page.locator("#basket > li").last().locator(".prefix-chips .chip", { hasText: /^ayrıca bk\.$/ }).click();
    await page.waitForSelector("#basket .joint .chip.on:has-text('Otomatik: nokta')", { timeout: 8000 }).catch(async () => fail(`ayırıcı seçimi: ${await page.textContent("#basket")}`));
    if (process.env.SHOT_JOINT) await page.locator("#basket-section").screenshot({ path: process.env.SHOT_JOINT });
    await page.evaluate(() => { window.__doc.selText = "Gazzâlî"; });
    await page.click("#insert");
    await waitNotes(() => window.__notes()[2].includes("2/99. Ayrıca bk. "), "prefixed work after a full stop");
    await page.evaluate(() => { window.__doc.selText = ""; window.__select(null); });
    // The semicolon chosen by hand.
    await page.evaluate(() => { window.__select(window.__doc.flow.filter((x) => x.fn)[2].fn.controls[0]); });
    await page.waitForSelector("#edit-bar:not([hidden])");
    await page.locator("#basket .joint .chip", { hasText: /^Noktalı virgül$/ }).click();
    await page.click("#insert");
    await waitNotes(() => window.__notes()[2].includes("2/99; ayrıca bk. "), "semicolon chosen");
    await page.evaluate(() => window.__select(null));
    // Back to one work, then the cursor leaves the citation while the new work waits in the basket.
    await page.evaluate(() => { window.__select(window.__doc.flow.filter((x) => x.fn)[2].fn.controls[0]); });
    await page.waitForSelector("#edit-bar:not([hidden])");
    await page.locator('#basket button[title="Çıkar"]').last().click();
    await page.click("#insert");
    await page.waitForFunction((t) => window.__notes()[2] === t, was, { timeout: 8000 }).catch(async () => fail(`tek kaynağa dönmedi: ${await page.evaluate(third)}`));
    await page.evaluate(() => window.__select(null));
    await pick();
    await page.evaluate(() => { window.__doc.selected = null; });
    const many = (await notes()).length;
    await page.click("#insert");
    await waitNotes(() => window.__notes()[2].includes("2/99; Kemalpaşazâde") || window.__notes()[2].includes("2/99; "), "cursor left the citation");
    if ((await notes()).length !== many) fail("a new note was opened instead of extending the citation");
    await page.evaluate(() => window.__select(null));
    await page.evaluate(() => { window.__select(window.__doc.flow.filter((x) => x.fn)[2].fn.controls[0]); });
    await page.waitForSelector("#edit-bar:not([hidden])");
    await page.locator('#basket button[title="Çıkar"]').last().click();
    await page.click("#insert");
    await page.waitForFunction((t) => window.__notes()[2] === t, was, { timeout: 8000 }).catch(async () => fail(`tek kaynağa dönmedi (2): ${await page.evaluate(third)}`));
    await page.evaluate(() => window.__select(null));
  }

  // 5a. Delete a citation: remove its works in the edit pane, then "Atıfı sil" — its footnote goes too.
  const count = (await notes()).length;
  await page.evaluate(() => window.__select(window.__doc.flow.filter((x) => x.fn)[3].fn.controls[0]));
  await page.waitForSelector("#edit-bar:not([hidden])");
  while (await page.locator('#basket button[title="Çıkar"]').count()) await page.locator('#basket button[title="Çıkar"]').first().click();
  if (!(await page.isVisible("#basket-section")) || (await page.textContent("#insert")) !== "Atıfı sil") fail("delete button missing after emptying the citation");
  await page.click("#insert");
  await waitNotes(() => true, "");
  await page.waitForSelector("#message:has-text('Atıf ve dipnotu silindi')");
  if ((await notes()).length !== count - 1) fail("footnote not deleted");
  await page.evaluate(() => window.__select(null));

  // 5b. Cursor in a footnote right after a citation: the new work joins it with "; " (no new note).
  const before = (await notes()).length;
  await page.evaluate(() => { window.__doc.noteCursor = 0; window.__doc.noteGap = " "; });
  await cite("kemalpasazade", undefined, "3a");
  await waitNotes(() => window.__notes()[0].includes("; Kemalpaşazâde"), "join with ;");
  if ((await notes()).length !== before) fail("a new footnote was opened inside a footnote");
  // Main text directly after a footnote marker. No second note or stray separator.
  const firstGroup = (await notes())[0];
  await page.evaluate(() => { window.__doc.noteCursor = null; window.__doc.referenceCursor = 0; window.__doc.noteGap = "; "; });
  await cite("mustasfa", "2", "83");
  await waitNotes(() => window.__notes()[0].includes("2/83") && !window.__doc.noteGap, "extend from note reference");
  const extendedNote = (await notes())[0];
  if ((await notes()).length !== before || !extendedNote.startsWith(firstGroup.slice(0, -1) + "; ") || extendedNote.includes(";;")) fail("lost previous citation: " + extendedNote);
  await page.evaluate(() => { window.__doc.referenceCursor = null; window.__doc.noteCursor = 0; });
  // After own text in the note ("Ayrıca bk. "): a second citation in the same note.
  await page.evaluate(() => { window.__doc.noteGap = " Ayrıca bk. "; });
  await cite("mustasfa", undefined, "9");
  await waitNotes(() => window.__notes()[0].split(" | ").length === 2, "second citation in the same note");
  if ((await notes()).length !== before) fail("a new footnote was opened (2)");
  // Word does not say the cursor is in a note: the refused footnote falls back to writing in place.
  await page.evaluate(() => { window.__doc.bodyType = "Unknown"; window.__doc.noteGap = " Krş. "; });
  await cite("yilmaz", undefined, "60");
  await waitNotes(() => window.__notes()[0].split(" | ").length === 3, "fallback after NotAllowed");
  if ((await notes()).length !== before) fail("a new footnote was opened (3)");
  await page.evaluate(() => { window.__doc.noteCursor = null; window.__doc.noteGap = undefined; window.__doc.bodyType = undefined; });
  // A text box (or header, comment): no citation Künye could never update again (E1.11, KI-034).
  {
    const flowBefore = await page.evaluate(() => window.__doc.flow.length);
    await page.evaluate(() => { window.__doc.bodyType = "TextBox"; });
    await cite("yilmaz", undefined, "61");
    await page.waitForSelector("#message:has-text('Atıf buraya eklenmedi')", { timeout: 8000 }).catch(async () => fail(`text box: ${await page.textContent("#message")}`));
    if ((await page.evaluate(() => window.__doc.flow.length)) !== flowBefore) fail("a citation was written into a text box");
    await page.evaluate(() => { window.__doc.bodyType = undefined; });
    await page.click("#tab-atif");
    await page.locator("#basket .chip-x, #basket-clear").first().click().catch(() => undefined);
  }

  // 6. İSNAD check of the document.
  await page.click("#tab-denetim");
  await page.click("#chk-run");
  await page.waitForSelector("#chk-summary:has-text('kaynak denetlendi')");
  if (shots) await page.screenshot({ path: `${shots}/denetim.png`, fullPage: true });

  // 7. Bibliography, list, unlink.
  await page.evaluate(() => (window.__doc.cursor = window.__doc.flow.length));
  await page.click("#tab-belge");
  await page.click("#bibliography");
  await page.waitForSelector("#message:has-text('Kaynakça eklendi')");
  const text = await page.evaluate(() => window.__text());
  if (!text.includes("# Kaynakça\n")) fail(`bibliography heading: ${text}`);
  if (!text.includes("Gazzâlî, Ebû Hâmid Muhammed b. Muhammed. el-Müstasfâ min ʿilmi’l-uṣûl. nşr. Ali Nâşir. thk. Hamza b. Züheyr Hâfız.")) fail(`bibliography: ${text}`);
  // Kısaltmalar listesi: abbreviations of the citations and of the text typed by hand.
  await page.evaluate(() => window.__doc.flow.unshift({ kind: "text", text: "Hz. Peygamber (s.a.v.) buyurdu. " }));
  await page.evaluate(() => (window.__doc.cursor = 1));
  await page.click("#abbreviations");
  await page.waitForSelector("#message:has-text('Kısaltmalar listesi eklendi')");
  const withAbbr = await page.evaluate(() => window.__text());
  if (!withAbbr.includes("# Kısaltmalar") || !/thk\.\tTahkik eden/.test(withAbbr) || !/Hz\.\tHazreti/.test(withAbbr) || !/s\.a\.v\.\tSallallahu/.test(withAbbr)) fail(`abbreviations list: ${withAbbr.slice(0, 600)}`);

  // Divided by kind, and back to one list.
  await page.check("#bib-sections");
  await page.waitForSelector("#message:has-text('türlere ayrıldı')");
  const sections = await page.evaluate(() => window.__text());
  if (!/Kitaplar ve Kitap Bölümleri\n/.test(sections) || !sections.includes("Gazzâlî, Ebû Hâmid Muhammed b. Muhammed. el-Müstasfâ")) fail(`bibliography sections: ${sections}`);
  await page.uncheck("#bib-sections");
  await page.waitForSelector("#message:has-text('tek liste')");
  if ((await page.evaluate(() => window.__text())).includes("Kitaplar ve Kitap Bölümleri")) fail("sections not removed");
  // Kaynakçayı düzenle: leave a cited work out, add an uncited one.
  await page.click("#bib-edit summary");
  await page.locator("#bib-works li", { hasText: "Müstasfâ" }).locator("input").uncheck();
  await page.waitForFunction(() => !window.__text().includes("Gazzâlî, Ebû Hâmid Muhammed b. Muhammed. el-Müstasfâ"));
  await page.locator("#bib-works li", { hasText: "Müstasfâ" }).locator("input").check();
  await page.waitForFunction(() => window.__text().includes("Gazzâlî, Ebû Hâmid Muhammed b. Muhammed. el-Müstasfâ"));
  const bibBefore = await page.evaluate(() => window.__text());
  await page.fill("#bib-add-q", "a");
  const hit = page.locator("#bib-add-hits button").first();
  if (await hit.count()) {
    await hit.click();
    await page.waitForSelector("#message:has-text('atıf yapılmadan')");
    if ((await page.evaluate(() => window.__text())).length <= bibBefore.length) fail("uncited work not in the bibliography");
    await page.locator("#bib-works button", { hasText: "atıfsız" }).first().click();
    await page.waitForFunction((n) => window.__text().length === n, bibBefore.length);
  }
  await page.click("#bib-edit summary");
  if ((await page.locator("#doc-citations li").count()) !== 5) fail("document list should show 5 citations");
  if (shots) await page.screenshot({ path: `${shots}/belge.png`, fullPage: true });

  // 7b. Zotero features in the library.
  await page.click("#tab-kutuphane");
  await page.selectOption("#lib-view", "all");
  await page.click("#adv-box summary");
  await page.selectOption("#adv-conds .cond select >> nth=0", "title");
  await page.fill("#adv-conds .cond input", "kelam");
  await page.click("#adv-run");
  await page.waitForFunction(() => document.querySelectorAll("#lib-list li.item-row").length === 1);
  await page.click("#adv-save");
  await page.fill("#coll-name", "Kelâm kaynakları");
  await page.press("#coll-name", "Enter");
  await page.waitForSelector("#message:has-text('kayıtlı aramalara eklendi')");
  if (!(await page.locator("#lib-view option").allTextContents()).some((o) => o.includes("Kelâm kaynakları"))) fail("saved search missing");
  await page.selectOption("#lib-view", "all");
  // Tags: rename and color.
  await page.click("#tag-box summary");
  await page.check("#tag-manage");
  await page.waitForSelector(".tag-row");
  const usulIndex = await page.evaluate(() => [...document.querySelectorAll(".tag-row input")].findIndex((i) => i.value === "usûl"));
  if (usulIndex < 0) fail("tag usûl missing in manager");
  const usul = page.locator(".tag-row").nth(usulIndex);
  await usul.locator("select").selectOption({ index: 1 });
  await page.waitForFunction(() => [...document.querySelectorAll(".tag-row select")].some((x) => x.value !== ""));
  // Yeniden adlandırmadan önce renk kaydının bitmesi beklenir (KI-060, KI-089: bu adım CI'da ara sıra
  // zaman aşımına uğruyor; sebebi yerelde üretilemedi, aşağıdaki tanı çıktısı bir dahakine gösterecek).
  await page.waitForSelector("#lib-list .dot");
  await page.waitForFunction(() => [...document.querySelectorAll(".tag-row")].some((r) => r.querySelector("input")?.value === "usûl" && r.querySelector("select")?.value !== ""));
  await usul.locator("input").fill("usûl-i fıkıh");
  await usul.locator("input").press("Enter");
  try {
    await page.waitForSelector("#message:has-text('usûl-i fıkıh')");
  } catch (e) {
    const state = await page.evaluate(() => ({
      message: document.querySelector("#message")?.textContent,
      busy: document.querySelector("#busy-text")?.textContent,
      rows: [...document.querySelectorAll(".tag-row")].map((r) => [r.querySelector("input")?.value, r.querySelector("select")?.value]),
    }));
    console.error("KI-089 tanı:", JSON.stringify(state));
    throw e;
  }
  await page.uncheck("#tag-manage");
  if (!(await page.locator("#lib-list .dot").count())) fail("tag color dot missing");
  // Standalone rich note and a link attachment.
  await page.selectOption("#lib-new", "note");
  await page.waitForSelector("#view-kaynak:not([hidden]) .rich");
  await page.click(".rich");
  await page.keyboard.type("Tez planı: ");
  await page.click(".rich-bar .b");
  await page.keyboard.type("önemli");
  await page.waitForTimeout(700);
  await page.click("#ed-back");
  await page.waitForSelector("#lib-list li.item-row:has-text('Tez planı')");
  await page.click("#lib-list li.item-row:has-text('Müstasfâ')");
  await page.fill("#ed-link", "https://islamansiklopedisi.org.tr/gazzali");
  await page.press("#ed-link", "Enter");
  await page.waitForSelector("#ed-attachments a:has-text('islamansiklopedisi')");
  await page.click("#ed-back");
  // Zotero: receive, edit, send back.
  await page.click("#tab-aktar");
  await page.fill("#z-id", "1234567");
  await page.fill("#z-key", "x");
  await page.click("#z-sync");
  await page.waitForSelector("#message:has-text('1 kaynak ve 0 koleksiyon')");
  // The API key is not kept as plain text (KI-041).
  {
    const stored = await page.evaluate(() => new Promise((r) => { const q = indexedDB.open("derkenar"); q.onsuccess = () => { const st = q.result.transaction("meta").objectStore("meta"); const a = st.get("zotero"); const b = st.get("secret.zoteroKey"); b.onsuccess = () => (r({ z: a.result, s: b.result ? { sealed: b.result.sealed, type: typeof b.result } : null }), q.result.close()); }; }));
    if (!stored.z || "apiKey" in stored.z || stored.s?.sealed !== 1) fail(`API key storage: ${JSON.stringify(stored)}`);
  }
  await page.click("#tab-kutuphane");
  await page.click("#lib-list li.item-row:has-text('Kelâbâzî')");
  await page.fill('[data-field="title"]', "Kitâbü't-Taʿarruf li-mezhebi ehli't-tasavvuf");
  await page.waitForTimeout(600);
  await page.click("#tab-aktar");
  await page.waitForSelector("#z-push-count:has-text('1 değişiklik')");
  await page.click("#z-push");
  await page.waitForSelector("#message:has-text('1 kaynak çevrimiçi kütüphaneye')");
  if (zoteroPosts.length !== 1 || zoteroPosts[0][0].version !== 20 || !zoteroPosts[0][0].title.includes("li-mezhebi")) fail(`push: ${JSON.stringify(zoteroPosts)}`);
  if (await page.textContent("#z-push-count")) fail("dirty mark not cleared");
  // Changed here and online since: the sync keeps yours and asks (E1.04).
  {
    const base0 = zoteroRemote();
    remoteOverride = { ...base0, version: 22, data: { ...base0.data, version: 22, title: "Çevrimiçi Değişmiş Başlık" } };
    await page.click("#tab-kutuphane");
    await page.click("#lib-list li.item-row:has-text('Kelâbâzî')");
    await page.fill('[data-field="title"]', "Künye'de Değişmiş Başlık");
    await page.waitForTimeout(600);
    await page.click("#tab-aktar");
    await page.click("#z-sync");
    await page.waitForSelector('#message:has-text("hâliniz korundu")', { timeout: 10000 }).catch(async () => fail(`sync conflict: ${await page.textContent("#message")}`));
    await page.click("#tab-kutuphane");
    if (!(await page.locator("#lib-list li.item-row", { hasText: "Künye'de Değişmiş Başlık" }).count())) fail("sync overwrote the local edit");
    await page.click("#tab-aktar");
    await page.waitForSelector("#z-conflict-list li");
    await page.click("#z-conflict-list button:has-text('Çevrimiçi hâlini al')");
    await page.waitForFunction(() => !document.querySelector("#z-conflict-list"));
    await page.click("#tab-kutuphane");
    if (!(await page.locator("#lib-list li.item-row", { hasText: "Çevrimiçi Değişmiş Başlık" }).count())) fail("choosing the online version did not take it");
    remoteOverride = null;
    await page.click("#tab-aktar");
  }
  // Zotero RDF export.
  await page.selectOption("#ex-format", "rdf");
  const [rdf] = await Promise.all([page.waitForEvent("download"), page.click("#ex-download")]);
  const rdfText = await readFile(await rdf.path(), "utf8");
  if (!rdfText.includes("<z:Collection") || !rdfText.includes("Tez planı")) fail("RDF export");
  // Full Künye backup: lossless and without credentials; a damaged backup is refused, nothing half-imported (E1.04).
  {
    await page.selectOption("#ex-format", "backup");
    await page.selectOption("#ex-scope", "library");
    const [bk] = await Promise.all([page.waitForEvent("download"), page.click("#ex-download")]);
    const text = await readFile(await bk.path(), "utf8");
    const b = JSON.parse(text);
    if (b.derkenar !== 1 || !b.extra || !Array.isArray(b.extra.searches) || !b.items.length) fail("full backup lacks its parts");
    if (/apiKey|secret\.|googleBooksKey/.test(text)) fail("backup carries credentials");
    const before = await page.textContent("#summary");
    await page.setInputFiles("#file", { name: "kunye-yedek-bozuk.json", mimeType: "application/json", buffer: Buffer.from(text.slice(0, Math.floor(text.length / 2))) });
    await page.waitForSelector("#message:has-text('bozuk ya da yarım')", { timeout: 8000 }).catch(async () => fail(`damaged backup: ${await page.textContent("#message")}`));
    if ((await page.textContent("#summary")) !== before) fail("damaged backup changed the library");
  }

  // 8. Export (download) and the stored document state.
  await page.click("#tab-aktar");
  await page.selectOption("#ex-format", "csl");
  const [dl] = await Promise.all([page.waitForEvent("download"), page.click("#ex-download")]);
  const exported = JSON.parse(await readFile(await dl.path(), "utf8"));
  if (exported.length < 4 || !exported.some((e) => e.note?.includes("editorial-director: Nâşir || Ali"))) fail("CSL export");
  const stored = JSON.parse(await page.evaluate(() => window.__doc.settings.derkenar));
  if (stored.style !== "isnad-dipnotlu" || !stored.items[Object.keys(stored.items)[0]].itemType) fail("document state");
  if (!(await page.evaluate(() => window.__doc.settings["Office.AutoShowTaskpaneWithDocument"]))) fail("auto-open not set");
  if (Object.keys(stored.edited ?? {}).length) fail(`citations wrongly taken as edited by hand: ${JSON.stringify(stored.edited)}`);

  // 8b. A citation typed over in Word: kept, reported in Denetim, reverted on request.
  await page.evaluate(() => { const fn = window.__doc.flow.filter((x) => x.fn)[1].fn; fn.controls[0].runs = [{ text: "Elle yazılmış atıf.", font: {} }]; });
  await page.click("#tab-belge");
  await page.click("#refresh");
  await page.waitForSelector("#message:has-text('elle değiştirilmiş')");
  if (!(await notes())[1].startsWith("Elle yazılmış")) fail("hand-edited citation overwritten");
  await page.click("#tab-denetim");
  await page.selectOption("#chk-scope", "document");
  await page.click("#chk-run");
  await page.selectOption("#chk-kind", "edited-in-word");
  const manual = page.locator("#chk-citations .issue");
  if (await manual.count() !== 1 || !(await manual.first().innerText()).includes("Elle yazılmış atıf.")) fail("filtered delivery check");
  if (!(await notes())[1].startsWith("Elle yazılmış")) fail("delivery check modified a note");
  await page.locator("#chk-list button", { hasText: "metnine dön" }).first().click();
  await page.waitForSelector("#message:has-text('metnine döndü')");
  if ((await notes())[1].startsWith("Elle yazılmış")) fail("revert did not rewrite the citation");

  // 9. İSNAD dipnotlu → metin içi: citations alone in a footnote move into the text; back again.
  await page.click("#tab-belge");
  const notesBefore = (await notes()).length;
  const lone = await page.evaluate(() => window.__doc.flow.filter((x) => x.fn && x.fn.controls.length >= 1 && !x.fn.text.trim()).length);
  await page.selectOption("#style", "isnad-metinici");
  await page.waitForSelector("#message:has-text('dipnottan metne taşındı')");
  if ((await notes()).length !== notesBefore - lone) fail(`to text: ${notesBefore} → ${(await notes()).length}, lone ${lone}`);
  const inline = await page.evaluate(() => window.__doc.flow.filter((x) => x.cc && x.cc.tag.startsWith("DERKENAR:C:")).map((x) => x.cc.text));
  if (!inline.length || !inline.every((t) => /^\(.+\)$/.test(t))) fail(`in-text citations: ${JSON.stringify(inline)}`);
  await page.selectOption("#style", "isnad-dipnotlu");
  await page.waitForSelector("#message:has-text('dipnota taşındı')");
  if ((await notes()).length !== notesBefore) fail(`back to notes: ${(await notes()).length} vs ${notesBefore}`);
  if (!(await notes()).some((n) => n.startsWith("Ebû Hâmid") || n.startsWith("Ahmet Yılmaz"))) fail("notes not re-rendered");

  // 9b. APA: in-text, no İSNAD abbreviations; back to İSNAD.
  await page.selectOption("#style", "apa");
  await page.waitForSelector("#message:has-text('Stil: APA')");
  const apa = await page.evaluate(() => window.__doc.flow.filter((x) => x.cc && x.cc.tag.startsWith("DERKENAR:C:")).map((x) => x.cc.text));
  if (!apa.length || apa.some((t) => /a\.mlf\.|b\.y\.|y\.y\./.test(t)) || !apa.every((t) => /^\(.+\)$/.test(t))) fail(`APA citations: ${JSON.stringify(apa)}`);
  // An in-text citation typed by hand (the same text as a rendered one): found, matched, turned into a citation.
  // (The shortest: the footnote of two citations joined in 9 is one citation of two places now.)
  const typed = apa.filter((t) => /\d{4}/.test(t) && !t.includes(";")).sort((a, b) => a.length - b.length)[0];
  await page.evaluate((t) => window.__doc.flow.push({ kind: "text", text: ` Elle yazılmış ${t} burada.` }), typed);
  await page.click("#tab-belge");
  if (!(await page.isVisible("#hand-intext-scan"))) await page.click("#hand-box summary");
  await page.click("#hand-intext-scan");
  await page.waitForSelector("#hand-intext-result:has-text('1 metin içi atıf kütüphanedeki eserlerle eşleşti')", { timeout: 5000 }).catch(async () => fail(`in-text scan for ${typed}: ${await page.textContent("#hand-intext-result")} / ${await page.textContent("#message")}`));
  await page.locator("#hand-intext-result button").click();
  await page.waitForSelector("#message:has-text('1 metin içi atıf Künye atıfına çevrildi')");
  const after = await page.evaluate(() => window.__doc.flow.filter((x) => x.cc && x.cc.tag.startsWith("DERKENAR:C:")).length);
  if (after !== apa.length + 1) fail(`in-text conversion: ${after} citations, expected ${apa.length + 1}`);
  await page.selectOption("#style", "isnad-dipnotlu");
  await page.waitForSelector("#message:has-text('dipnota taşındı')");

  // 9d. Two citations in one footnote (as a user may put them, or another program's fields) become one citation in the text.
  const joined = await page.evaluate(() => {
    const fns = window.__doc.flow.filter((x) => x.fn && x.fn.controls.length === 1 && !x.fn.text.trim());
    if (fns.length < 2) return false;
    fns[0].fn.controls.push(fns[1].fn.controls[0]);
    window.__doc.flow.splice(window.__doc.flow.indexOf(fns[1]), 1);
    return true;
  });
  if (!joined) fail("not enough lone footnotes to join two");
  const before9c = (await notes()).length;
  await page.selectOption("#style", "isnad-metinici");
  await page.waitForSelector("#message:has-text('dipnottan metne taşındı')");
  const joinedText = await page.evaluate(() => window.__doc.flow.filter((x) => x.cc && x.cc.tag.startsWith("DERKENAR:C:")).map((x) => x.cc.text));
  if (!joinedText.some((t) => /Gazzâlî.*1\/45|Cilt 1.*45/.test(t) && /99/.test(t))) fail(`two citations of one footnote not joined: ${JSON.stringify(joinedText)}`);
  await page.selectOption("#style", "isnad-dipnotlu");
  await page.waitForSelector("#message:has-text('dipnota taşındı')");
  if ((await notes()).length !== before9c) fail(`9c back to notes: ${(await notes()).length} vs ${before9c}`);
  if (!(await notes()).some((n) => /1\/45; .*2\/99|1\/45, 2\/99/.test(n))) fail(`joined citation in a note: ${JSON.stringify(await notes())}`);

  // A name's results under their kinds: the library's book and article apart, each under its heading.
  await page.click("#tab-atif");
  await page.fill("#q", "ilm");   // el-Müstasfâ min ʿilmi’l-uṣûl (book), “Kelâm ilminin doğuşu” (article)
  await page.waitForTimeout(200);
  const heads = await page.locator("#results .group-head").allTextContents();
  if (!heads.some((t) => t.startsWith("Kitaplar")) || !heads.some((t) => t.startsWith("Makaleler"))) fail(`result kinds: ${JSON.stringify(heads)}`);
  if (shots) await page.screenshot({ path: `${shots}/turler.png`, fullPage: true });
  await page.fill("#q", "");
  // 9e. Şamile kataloğu: imported in Aktar; a search in Atıf offers its books; one click adds the İSNAD record.
  const catalogJson = JSON.stringify({ name: "el-Mektebetü’ş-Şâmile", source: "smoke", entries: [
    { id: 5756, ar: "عمدة القاري شرح صحيح البخاري", title: "ʿUmdetü’l-ḳārî şerḥu Ṣaḥîḥi’l-Buḫârî", plain: "Umdetü’l-kârî şerhu Sahîhi’l-Buhârî", authors: [{ dia: "Aynî, Bedreddin", diaFull: "Ebû Muhammed Bedrüddîn Mahmûd b. Ahmed el-Aynî", group: "Arap", shamela: "بدر الدين العيني", death: 855, match: "kesin" }], place: "Beyrut", ed: "Dâru İhyâi’t-Türâsi’l-Arabî", volumes: 25 },
  ] });
  await page.click("#tab-aktar");
  await page.setInputFiles("#catalog-file", { name: "samile.json", mimeType: "application/json", buffer: Buffer.from(catalogJson) });
  await page.waitForSelector("#message:has-text('kataloğu yüklendi')");
  await page.click("#tab-atif");
  // "umdetul kari 3/45": the volume/page typed after the title must not hide the catalog book; it goes into the citation.
  await page.fill("#q", "umdetul kari 3/45");
  // The built-in database (DİA, makale kataloğu) may offer works with the same words: the catalog book is the one with its number.
  // the row tells the print, so that two editions can be told apart
  await page.waitForSelector("#outside-offer button:has-text('Şâmile, no. 5756')");
  if (!(await page.locator("#outside-offer button", { hasText: "Şâmile, no. 5756" }).first().textContent())?.includes("Beyrut: Dâru İhyâi’t-Türâsi’l-Arabî, 25 cilt")) fail("catalog row without its print");
  // the book's page on Şamile's site, next to the row (as an article's PDF link)
  if ((await page.locator("#outside-offer .outside-row", { has: page.locator("button", { hasText: "Şâmile, no. 5756" }) }).locator("a", { hasText: "Şamile" }).first().getAttribute("href")) !== "https://shamela.ws/book/5756") fail("catalog row without its Şamile link");
  if (shots) await page.screenshot({ path: `${shots}/katalog.png`, fullPage: true });
  await page.locator("#outside-offer button", { hasText: "Şâmile, no. 5756" }).first().click();
  await page.waitForSelector("#message:has-text('kataloğundan eklendi')");
  { const vols = await page.locator("#basket .vol").evaluateAll((e) => e.map((x) => x.value)); const locs = await page.locator('#basket [data-f="locator"]').evaluateAll((e) => e.map((x) => x.value)); if (vols.at(-1) !== "3" || locs.at(-1) !== "45") fail("catalog book: typed 3/45 not in the citation " + JSON.stringify([vols, locs, await page.textContent("#basket")])); }
  await page.fill("#q", "umdetul kari");
  await page.waitForTimeout(300);
  if (await page.locator("#outside-offer button", { hasText: "Şâmile, no. 5756" }).count()) fail("catalog book offered again after it was added");
  if (!(await page.textContent("#basket"))?.includes("Umdetü’l-ḳārî")) fail("catalog book not in the citation");
  if ((await page.locator("#results li", { hasText: "Umdetü’l-ḳārî" }).locator("a.r-open", { hasText: "Şamile" }).first().getAttribute("href").catch(() => null)) !== "https://shamela.ws/book/5756") fail("library row of a Şamile book without its Şamile link");
  // Kaynak doğrulama (W3.06): the record against the catalog; a wrong place is told, and taken back only on a click.
  {
    await page.locator("#results li", { hasText: "Umdetü’l-ḳārî" }).first().locator(".r-edit").click();
    await page.waitForSelector("#view-kaynak:visible");
    const verifyNow = async () => {
      await page.click("#view-kaynak details.menu > summary");
      await page.click("#ed-verify");
    };
    await verifyNow();
    await page.waitForSelector("#ed-verify-box .v-verdict", { timeout: 15000 }).catch(async () => fail(`doğrulama: ${await page.textContent("#message")}`));
    if ((await page.textContent("#ed-verify-box .v-verdict")) !== "Doğrulanmış") fail(`doğrulama (aynı kayıt): ${await page.textContent("#ed-verify-box")}`);
    await page.fill('[data-field="place"]', "Kahire");
    await page.waitForTimeout(400);
    await verifyNow();
    await page.waitForFunction(() => document.querySelector("#ed-verify-box .v-verdict")?.textContent === "Bibliyografik bilgileri çelişkili", null, { timeout: 15000 }).catch(async () => fail(`doğrulama (yer farklı): ${await page.textContent("#ed-verify-box")}`));
    if ((await page.inputValue('[data-field="place"]')) !== "Kahire") fail("doğrulama kaydı kendiliğinden değiştirdi");
    await page.locator("#ed-verify-box tr", { hasText: "Yer" }).locator(".v-take").click();
    await page.waitForFunction(() => document.querySelector("#ed-verify-box .v-verdict")?.textContent === "Doğrulanmış", null, { timeout: 15000 }).catch(async () => fail(`doğrulama (düzeltme sonrası): ${await page.textContent("#ed-verify-box")}`));
    if ((await page.inputValue('[data-field="place"]')) !== "Beyrut") fail(`kataloğun yeri alınmadı: ${await page.inputValue('[data-field="place"]')}`);
    // Denetim: every record of the library, one after another (after the edit is saved).
    await page.waitForSelector("#ed-saved:has-text('Kaydedildi')", { timeout: 8000 });
    await page.click("#tab-denetim");
    await page.selectOption("#chk-scope", "library");
    await page.click("#chk-verify");
    await page.waitForSelector("#chk-summary:has-text('kataloğa göre karşılaştırıldı')", { timeout: 60000 }).catch(async () => fail(`toplu doğrulama: ${await page.textContent("#chk-summary")}`));
    if (!(await page.locator("#chk-list .verify-row", { hasText: "Umdetü’l-ḳārî" }).first().textContent())?.includes("Doğrulanmış")) fail(`toplu doğrulama satırı: ${await page.textContent("#chk-list")}`);
    await page.selectOption("#chk-scope", "document");
    await page.click("#tab-atif");
  }
  // Istılah (W3.05): terim yazımı DİA sözlüğüne göre; yer gösterme, belge sözlüğü; belge metni değişmez.
  {
    const sentence = "Hanefîler istihsân ile istihsanı delil sayar; kelâm ve kelam. Usûl-i fıkıh, usûl ve usul.";
    await page.evaluate((t) => window.__doc.flow.push({ kind: "text", text: t, istilah: true }), sentence);
    await page.click("#tab-denetim");
    await page.click("#terms-box summary");
    await page.click("#terms-run");
    await page.waitForSelector("#terms-summary:has-text('terim kökü')", { timeout: 30000 }).catch(async () => fail(`terim denetimi: ${await page.textContent("#terms-summary")}`));
    const row = page.locator("#terms-list .term-finding", { hasText: "DİA'nın yazımı: istihsan." });
    const rowText = (await row.textContent()) ?? "";
    if (!rowText.includes("DİA'nın yazımı: istihsan") || !rowText.includes("Karışık yazım")) fail(`istihsan bulgusu: ${rowText}`);
    const usul = (await page.locator("#terms-list .term-finding", { hasText: /farklı maddelerde kullanıyor \((usul, usûl|usûl, usul)\)/ }).textContent()) ?? "";
    if (!usul.includes("farklı kavramlar olabilir") || usul.includes("DİA'nın yazımı")) fail(`usul/usûl eş yazım olarak bildirilmedi: ${usul}`);
    // Göster: belgede o yazılışla başlayan kelime seçilir ("istihsanı" içinde "istihsan").
    await row.locator(".t-go").first().click();
    await page.waitForFunction(() => window.__doc.searchSelected?.text?.toLocaleLowerCase("tr") === "istihsan", null, { timeout: 8000 }).catch(async () => fail(`terim yeri seçilmedi: ${JSON.stringify(await page.evaluate(() => window.__doc.searchSelected))}`));
    // Belge sözlüğü: bu belgede "istihsân"; öteki yazılış "tercih dışı" kalır ve belgeye kaydedilir.
    await row.locator(".t-prefer", { hasText: "istihsân" }).click();
    await page.waitForSelector("#terms-list .term-finding:has-text('Tercih dışı'):has-text('Bu belge için seçilen yazılış: istihsân')", { timeout: 8000 }).catch(async () => fail(`belge tercihi: ${await page.textContent("#terms-list")}`));
    if (!(await page.evaluate(() => JSON.parse(window.__doc.settings.derkenar ?? "{}").terms?.prefer?.istihsan)) ) fail("belge sözlüğü belgeye kaydedilmedi");
    if ((await page.evaluate(() => window.__doc.flow.find((x) => x.istilah)?.text)) !== sentence) fail("terim denetimi belge metnini değiştirdi");
    // Hepsini DİA'nın yazımına çevir: önce kelime listesi, seçilenler değişir; atıflar dokunulmaz.
    const kelam = page.locator("#terms-list .term-finding", { hasText: "DİA'nın yazımı: kelâm." });
    await kelam.locator(".t-replace").click();
    await kelam.locator(".t-replace-list li", { hasText: "kelam → kelâm (1)" }).waitFor({ timeout: 8000 }).catch(async () => fail(`değiştirme önizlemesi: ${await kelam.textContent()}`));
    await kelam.locator(".t-apply").click();
    await page.waitForSelector("#message:has-text('1 yer \"kelâm\" yazılışına çevrildi')", { timeout: 8000 }).catch(async () => fail(`toplu değiştirme: ${await page.textContent("#message")}`));
    if ((await page.evaluate(() => window.__doc.flow.find((x) => x.istilah)?.text)) !== sentence.replace("kelam.", "kelâm.")) fail(`toplu değiştirme metni: ${await page.evaluate(() => window.__doc.flow.find((x) => x.istilah)?.text)}`);
    await page.waitForFunction(() => !(document.querySelector("#terms-list")?.textContent ?? "").includes("DİA'nın yazımı: kelâm."), null, { timeout: 8000 }).catch(async () => fail(`değiştirmeden sonra kelâm hâlâ karışık: ${await page.textContent("#terms-list")}`));
    // DİA yazımına uymayanlar (baştan sona aynı yazılmış olsa da): işaretliler değişir, tırnak içindeki değişmez.
    const textOf = () => page.evaluate(() => window.__doc.flow.find((x) => x.istilah)?.text);
    const setText = (t) => page.evaluate((v) => { window.__doc.flow.find((x) => x.istilah).text = v; }, t);
    const before = await textOf();
    await setText("İhtilaf vardır; umumül belva sebebiyle âmm lafız. “Eski muamelat bahsi.”");
    await page.click("#terms-run");
    await page.waitForSelector("#terms-fixes li:has-text('umumül belva → umûmü’l-belvâ')", { timeout: 30000 }).catch(async () => fail(`tamlama bulunmadı: ${await page.textContent("#terms-fixes")} ${await page.textContent("#terms-summary")}`));
    const ticked = async (t) => page.locator("#terms-fixes li", { hasText: t }).locator("input").isChecked();
    if (!(await ticked("İhtilaf → İhtilâf")) || !(await ticked("âmm → âm")) || (await ticked("muamelat → "))) fail(`işaretler: ${await page.textContent("#terms-fixes")}`);
    if (process.env.SHOT_TERMS) await page.locator("#terms-box").screenshot({ path: process.env.SHOT_TERMS });
    await page.click("#terms-apply");
    await page.waitForSelector("#message:has-text('3 yer değiştirildi')", { timeout: 8000 }).catch(async () => fail(`seçilenleri değiştir: ${await page.textContent("#message")}`));
    if ((await textOf()) !== "İhtilâf vardır; umûmü’l-belvâ sebebiyle âm lafız. “Eski muamelat bahsi.”") fail(`değişen metin: ${await textOf()}`);
    // Seçim: yalnız seçili metin denetlenir; seçim değiştiyse değiştirilmez.
    await setText("Burada kelam geçer.");
    await page.evaluate(() => { window.__doc.selText = "kelam"; });
    await page.click("#terms-run-selection");
    await page.waitForSelector("#terms-summary:has-text('Seçili metin (\"kelam\"): 1 kelime')", { timeout: 8000 }).catch(async () => fail(`seçim denetimi: ${await page.textContent("#terms-summary")}`));
    await page.evaluate(() => { window.__doc.selText = "başka"; });
    await page.click("#terms-apply");
    await page.waitForSelector("#message:has-text('seçim değişmiş')", { timeout: 8000 }).catch(async () => fail(`seçim değişti uyarısı: ${await page.textContent("#message")}`));
    if ((await textOf()) !== "Burada kelam geçer.") fail("seçim değiştiği hâlde metin değişti");
    await page.evaluate(() => { window.__doc.selText = "kelam"; });
    await page.click("#terms-apply");
    await page.waitForFunction(() => window.__doc.flow.find((x) => x.istilah)?.text === "Burada kelâm geçer.", null, { timeout: 8000 }).catch(async () => fail(`seçimde değiştirme: ${await textOf()}`));
    // Bütün belgede: seçilen kelime sayılır, her çekimi listelenir, hepsi birden değişir; tırnak içindeki işaretsizdir.
    await setText("Burada kelam geçer; kelamın konusu, kelamın usulü ve kelâm. “Eski kelamı oku.”");
    await page.evaluate(() => { window.__doc.selText = "kelam"; });
    await page.click("#terms-run-selection");
    await page.waitForSelector("#terms-all li:has-text('kelamın → kelâmın (2)')", { timeout: 15000 }).catch(async () => fail(`bütün belgede: ${await page.textContent("#terms-all")}`));
    if (!/"kelâm" \d+ yerde geçiyor, \d+ yerde yazılışı farklı/.test(await page.textContent("#terms-all"))) fail(`bütün belgede sayı: ${await page.textContent("#terms-all")}`);
    if (await page.locator("#terms-all li", { hasText: "kelamı →" }).locator("input").isChecked()) fail("tırnak içinde geçen yazılış işaretli geldi");
    if (process.env.SHOT_TERMS_ALL) await page.locator("#terms-box").screenshot({ path: process.env.SHOT_TERMS_ALL });
    await page.click("#terms-all-apply");
    await page.waitForSelector("#message:has-text('Bütün belgede 3 yer değiştirildi')", { timeout: 15000 }).catch(async () => fail(`tümünü değiştir: ${await page.textContent("#message")}`));
    if ((await textOf()) !== "Burada kelâm geçer; kelâmın konusu, kelâmın usulü ve kelâm. “Eski kelamı oku.”") fail(`tümünü değiştir metni: ${await textOf()}`);
    // Yalnız eser başlığında ayınlı: ma‘rifet → mârifet; tırnakta tek kelime işaretli, çeviri yazılı eser adı işaretsizdir.
    await setText("Usul “ma‘rifet” üzerinden tarif edilir; ma‘rifetin konusu. Kitâbü’l-İşârât ilâ maʿrifeti anılır.");
    await page.evaluate(() => { window.__doc.selText = "ma‘rifet"; });
    await page.click("#terms-run-selection");
    await page.waitForSelector("#terms-all li:has-text('ma‘rifetin → mârifetin')", { timeout: 15000 }).catch(async () => fail(`ma‘rifet: ${await page.textContent("#terms-box")}`));
    if (!/"mârifet" \d+ yerde/.test(await page.textContent("#terms-all"))) fail(`terimin adı: ${await page.textContent("#terms-all")}`);
    if (await page.locator("#terms-all li", { hasText: "maʿrifeti →" }).locator("input").isChecked()) fail("çeviri yazılı eser adı işaretli geldi");
    if (process.env.SHOT_TERMS_ALL) await page.locator("#terms-box").screenshot({ path: process.env.SHOT_TERMS_ALL });
    await page.click("#terms-all-apply");
    await page.waitForSelector("#message:has-text('Bütün belgede 2 yer değiştirildi')", { timeout: 15000 }).catch(async () => fail(`ma‘rifet değişmedi: ${await page.textContent("#message")}`));
    if ((await textOf()) !== "Usul “mârifet” üzerinden tarif edilir; mârifetin konusu. Kitâbü’l-İşârât ilâ maʿrifeti anılır.") fail(`ma‘rifet metni: ${await textOf()}`);
    // Ayınlı yazılmış kelime: DİA'nın düz yazımı önerilir; terim maddesine sayfa aralığıyla atıf yapılır.
    await setText("Burada ta‘rîf geçer.");
    await page.evaluate(() => { window.__doc.selText = "ta‘rîf"; });
    await page.click("#terms-run-selection");
    await page.waitForSelector("#terms-fixes li:has-text('ta‘rîf → tarif')", { timeout: 8000 }).catch(async () => fail(`ta‘rîf: ${await page.textContent("#terms-fixes")}`));
    if (!(await ticked("ta‘rîf → tarif"))) fail("seçilen tek kelimenin düzeltmesi işaretli değil");
    {
      const saved = await page.evaluate(() => { const d = window.__doc; const s = { cursor: d.cursor, n: d.flow.length, cites: Object.keys(JSON.parse(d.settings.derkenar ?? "{}").citations ?? {}).length }; d.cursor = d.flow.findIndex((x) => x.istilah) + 1; return s; });
      if (process.env.SHOT_TERMS) await page.locator("#terms-box").screenshot({ path: process.env.SHOT_TERMS });
      await page.locator("#terms-list .term", { hasText: "Tarif" }).first().locator(".t-cite").click();
      await page.waitForSelector("#message:has-text('maddesine atıf yapıldı (40/28)')", { timeout: 20000 }).catch(async () => fail(`terime atıf: ${await page.textContent("#message")}`));
      const note = await page.evaluate((s) => { const d = window.__doc; const x = d.flow[d.flow.findIndex((y) => y.istilah) + 1]; return { text: x?.fn?.controls.map((c) => c.text).join("") ?? "", grew: d.flow.length - s.n }; }, saved);
      if (note.grew !== 1 || !/Ömer Türker, “Tarif”.*40\/28/.test(note.text)) fail(`terime atıf dipnotu: ${JSON.stringify(note)}`);
      console.log("term citation:", note.text);
      // Tanımlı dipnot: DİA'nın kendi tanımı, sonra maddenin atfı.
      await page.evaluate(() => { const d = window.__doc; document.querySelector("#message").textContent = ""; d.cursor = d.flow.findIndex((x) => x.istilah) + 1; });
      await page.locator("#terms-list .term", { hasText: "Tarif" }).first().locator(".t-define").click();
      await page.waitForSelector("#message:has-text('maddesine tanımıyla atıf yapıldı (40/28)')", { timeout: 20000 }).catch(async () => fail(`tanımlı dipnot: ${await page.textContent("#message")}`));
      const defined = await page.evaluate(() => { const d = window.__doc; return d.flow[d.flow.findIndex((y) => y.istilah) + 1]?.fn?.controls.map((c) => c.text).join("") ?? ""; });
      if (!/^Tarif, “bir [^”]+[^.”]” olarak tanımlanır\. Ayrıntılı bilgi için bk\. .*Türker, “Tarif”.*40\/28/.test(defined)) fail(`tanımlı dipnot metni: ${defined}`);
      console.log("term definition:", defined);
    }
    // Kendi maddesi olmayan kelime: içinde geçtiği tamlama, öyle olduğu söylenerek gösterilir.
    await page.evaluate(() => { window.__doc.selText = "umûm"; });
    await page.click("#terms-run-selection");
    await page.waitForSelector("#terms-list:has-text('kendi maddesi yok'):has-text('Umûmü’l-Belvâ')", { timeout: 8000 }).catch(async () => fail(`umûm: ${await page.textContent("#terms-list")}`));
    // DİA'da maddesi olmayan kelime: söylenir, başka maddeyi arayıp atıf yapma yolu açık kalır.
    await page.evaluate(() => { window.__doc.selText = "Mef‘ûle"; });
    await page.click("#terms-run-selection");
    await page.waitForSelector("#terms-none", { timeout: 8000 }).catch(async () => fail(`maddesiz kelime: ${await page.textContent("#terms-list")}`));
    await page.fill("#terms-q", "nahiv");
    await page.waitForSelector("#terms-list .term:has-text('Nahiv') .t-cite", { timeout: 8000 }).catch(async () => fail(`nahiv araması: ${await page.textContent("#terms-list")}`));
    await page.fill("#terms-q", "");
    await page.evaluate(() => { window.__doc.selText = ""; });
    await setText(before);
    await page.click("#terms-run");
    // Eş yazımlı terim yok sayılır ve listeden kalkar.
    await page.locator("#terms-list .term-finding", { hasText: /farklı maddelerde kullanıyor \((usul, usûl|usûl, usul)\)/ }).locator(".t-ignore").click();
    await page.waitForFunction(() => !/farklı maddelerde kullanıyor \((usul, usûl|usûl, usul)\)/.test(document.querySelector("#terms-list")?.textContent ?? ""), null, { timeout: 8000 }).catch(async () => fail(`yok sayılan terim hâlâ listede: ${await page.textContent("#terms-list")}`));
    // Sözlük araması: DİA maddesi, tanımı ve disiplini.
    await page.fill("#terms-q", "istihsan");
    await page.waitForSelector("#terms-list .term:has-text('İstihsan'):has-text('fıkıh')", { timeout: 8000 }).catch(async () => fail(`sözlük araması: ${await page.textContent("#terms-list")}`));
    const ist = (await page.locator("#terms-list .term", { hasText: "İstihsan" }).first().textContent()) ?? "";
    if (!ist.includes("استحسان") || !ist.includes("Wikidata") || !ist.includes("EI3 ile denetlenmedi")) fail(`sözlükte Arapça/İngilizce ad ve kaynağı yok: ${ist}`);
    await page.fill("#terms-q", "");
    await page.click("#terms-run");
    await page.locator("#terms-list .t-reset").click();
    await page.waitForFunction(() => !JSON.parse(window.__doc.settings.derkenar ?? "{}").terms, null, { timeout: 8000 }).catch(() => fail("belge sözlüğü sıfırlanmadı"));
    await page.evaluate(() => { const d = window.__doc; d.flow.splice(d.flow.findIndex((x) => x.istilah), 1); });
    // Kitap adları (W3.07): yazılış ve italik; yalnız işaretliler değişir, ek italik olmaz, "Böyle kalsın" belgeyle saklanır.
    {
      const text = "Müellif Keşfüz-zunun’da ve el-Hidâye’de anlatır; el-Müstasfâ da böyledir.";
      await page.evaluate((t) => { const at = t.indexOf("el-Müstasfâ"); window.__doc.flow.push({ kind: "text", text: t, kitap: true, italic: [[at, at + 11]] }); }, text);
      const now = () => page.evaluate(() => { const x = window.__doc.flow.find((y) => y.kitap); return { text: x.text, italic: x.italic.map(([a, b]) => x.text.slice(a, b)) }; });
      const saw = (sel, why) => page.waitForSelector(sel, { timeout: 30000 }).catch(async () => fail(`${why}: ${await page.textContent("#titles-box")}`));
      await page.click("#titles-box summary");
      await page.click("#titles-run");
      await saw("#titles-out li:has-text('Keşfüz-zunun’da'):has(option:first-child:has-text('Keşfü’z-zunûn’da (DİA)')):has(option:has-text('Keşfü’z-zunûn an esâmi’l-kütüb ve’l-fünûn’da (Şamile, tam ad'))", "kitap adı ya da Şamile seçeneği bulunmadı");
      await saw("#titles-out li:has-text('el-Hidâye’de (1)')", "italik olmayan kitap adı bulunmadı");
      if (await page.locator("#titles-out li", { hasText: "Müstasfâ" }).count()) fail("italik yazılmış ad italik değil sayıldı");
      if ((await now()).text !== text) fail("kitap adı denetimi metni değiştirdi");
      if (process.env.SHOT_TITLES) await page.locator("#titles-box").screenshot({ path: process.env.SHOT_TITLES });
      for (const li of await page.locator("#titles-out section:first-child li").all()) if (!(await li.textContent()).includes("Keşfüz-zunun")) await li.locator("input").uncheck();
      await page.click("#titles-apply");
      await saw("#titles-out:not(:has-text('Keşfüz-zunun'))", "kitap adı düzeltilmedi");
      if ((await now()).text !== text.replace("Keşfüz-zunun", "Keşfü’z-zunûn")) fail(`kitap adı düzeltmesi: ${(await now()).text}`);
      await page.locator("#titles-out li", { hasText: "Keşfü’z-zunûn’da" }).locator(".t-skip").click();
      await saw("#titles-reset", "bırakılan kitap adı saklanmadı");
      await page.click("#titles-italic");
      await saw("#titles-out:not(:has-text('el-Hidâye’de'))", "italik yapılmadı");
      const it = await now();
      if (!it.italic.includes("el-Hidâye") || it.italic.some((x) => x.includes("’de") || x.includes("zunûn"))) fail(`italik yerler: ${JSON.stringify(it)}`);
      // Seçili metin (dipnotta da seçim böyle okunur): yalnız o denetlenir; seçim yoksa söylenir.
      await page.evaluate(() => { window.__doc.selText = "Hidaye"; });
      await page.click("#titles-run-selection");
      await saw("#titles-summary:has-text('Seçili metinde 1 kitabın adı')", "seçili kitap adı tanınmadı");
      await saw("#titles-out li:has-text('Hidaye'):has-text('Hidâye') input:checked", "seçili kitap adı önerisi işaretli değil");
      // Bütün belgede: seçilen adın bütün geçişleri sayılır, hepsi birden düzelir ve italik olur.
      {
        const was = await now();
        await page.evaluate(() => { const x = window.__doc.flow.find((y) => y.kitap); window.__was = { text: x.text, italic: x.italic }; x.text = "Müellif el-Hidaye’de der; el-Hidaye’nin şerhi de vardır, el-Hidâye budur."; x.italic = []; window.__doc.selText = "el-Hidaye"; });
        await page.click("#titles-run-selection");
        await saw("#titles-all:has-text('3 yerde geçiyor: 2 yerde yazılışı farklı, 3 yer italik değil')", "kitap adı bütün belgede sayılmadı");
        if (process.env.SHOT_TITLES_ALL) await page.locator("#titles-box").screenshot({ path: process.env.SHOT_TITLES_ALL });
        await page.click("#titles-all-apply");
        await saw("#titles-all:has-text('3 yerde geçiyor: yazılışlar uygun')", "bütün belgede kitap adı değişmedi");
        await page.click("#titles-all-italic");
        await saw("#titles-all:has-text('italik olmayan yer bulunmadı')", "bütün belgede italik yapılmadı");
        // Listedeki adın kendisi seçilince (Göster) liste silinmez.
        await page.evaluate(() => { window.__doc.selText = "el-Hidâye’nin"; window.__fireSelection(); });
        await page.waitForTimeout(900);
        if (!(await page.locator("#titles-all h3").count())) fail("aynı ad seçilince bütün belge listesi silindi");
        const all = await now();
        if (all.text !== "Müellif el-Hidâye’de der; el-Hidâye’nin şerhi de vardır, el-Hidâye budur." || all.italic.join("|") !== "el-Hidâye|el-Hidâye|el-Hidâye") fail(`bütün belgede kitap adı: ${JSON.stringify(all)}`);
        await page.evaluate(() => { Object.assign(window.__doc.flow.find((y) => y.kitap), window.__was); });
        if ((await now()).text !== was.text) fail("deneme metni geri konmadı");
      }
      // Çeviri yazılı doğru ad: neyin uygun bulunduğu ve öbür yazılışı görünür; yeni seçim düğmesiz denetlenir.
      await page.evaluate(() => { window.__doc.selText = "Fetḥu’l-ḳadîr’de"; window.__fireSelection(); });
      await saw("#titles-right li:has-text('Fetḥu’l-ḳadîr’de'):has-text('Fethu’l-kadîr’de'):has(button:text-is('Bunu yaz'))", "yeni seçim izlenmedi ya da uygun ad gösterilmedi");
      await page.evaluate(() => { window.__doc.selText = ""; });
      await page.click("#titles-run-selection");
      await saw("#titles-summary:has-text('seçili metin yok')", "boş seçim söylenmedi");
      await page.selectOption("#titles-prefer", "samile");
      await page.click("#titles-run");
      await saw("#titles-out li:has-text('el-Hidâye’de'):has(strong:text-is('el-Hidâye fî şerhi Bidâyeti’l-mübtedî’de')):has-text('Şamile, tam ad; Mergīnânî')", "Şamile'deki tam ad önerilmedi");
      if (await page.locator("#titles-out section:first-child li", { hasText: "el-Hidâye’de" }).locator("input").isChecked()) fail("doğru yazılmış ada tam ad işaretli önerildi");
      await page.selectOption("#titles-prefer", "dia");
      await page.click("#titles-reset");
      await saw("#titles-out li:has-text('Keşfü’z-zunûn’da')", "bırakılan ad geri gelmedi");
      await page.click("#titles-box summary");
      await page.evaluate(() => { const d = window.__doc; d.flow.splice(d.flow.findIndex((x) => x.kitap), 1); });
    }
    // Kavram dizini: tarama, kendi kavramı, sayfa sınırını aşan paragraf, yeniden kurma ve kaldırma.
    const flowBefore = await page.evaluate(() => { const d = window.__doc; window.__desktopWas = d.desktop; return d.flow.length; });
    await page.click("#concepts-box summary");
    await page.evaluate(() => {
      const d = window.__doc;
      d.desktop = true;
      d.flow.push({ kind: "text", text: "Kıyas ile istihsan. Hermenötik.", page: 5, kd: 1 }, { kind: "text", text: "Burada istihsan geçer; sonra istihsana dönülür.", page: 6, breakAt: 25, kd: 1 }, { kind: "text", text: "umumül belva, istihsan", page: 9, kd: 1 });
    });
    await page.click("#concepts-scan");
    await page.waitForSelector("#concepts-list li:has-text('Umûmü’l-Belvâ (1)')", { timeout: 30000 }).catch(async () => fail(`kavram taraması: ${await page.textContent("#concepts-summary")} ${await page.textContent("#message")}`));
    await page.fill("#concepts-new", "Hermenötik");
    await page.click("#concepts-add button");
    await page.waitForSelector("#concepts-list li:has-text('Hermenötik (1) · sizin kavramınız')", { timeout: 15000 }).catch(async () => fail(`kendi kavramı: ${await page.textContent("#concepts-list")}`));
    await page.locator("#concepts-list li", { hasText: "Kıyas (" }).locator("input").uncheck();
    if (process.env.SHOT_CONCEPTS) await page.locator("#concepts-box").screenshot({ path: process.env.SHOT_CONCEPTS });
    const blocks = () => page.evaluate(() => window.__doc.flow.filter((x) => x.cc?.tag === "kunye:kavram-dizini").map((x) => ({ lines: x.cc.text.split("\r"), br: x.cc.breakBefore, head: x.cc.styles[0] })));
    for (const pass of ["ilk", "yeniden"]) {
      await page.waitForFunction(() => !document.querySelector("#concepts-build").disabled);
      await page.evaluate(() => { document.querySelector("#message").textContent = ""; });
      await page.click("#concepts-build");
      await page.waitForSelector("#message:has-text('Kavram dizini hazır')", { timeout: 20000 }).catch(async () => fail(`dizin (${pass}): ${await page.textContent("#message")}`));
      const b = await blocks();
      if (b.length !== 1 || b[0].lines[0] !== "Kavram Dizini" || b[0].head !== "Heading1" || b[0].br !== "Page") fail(`dizin bloğu (${pass}): ${JSON.stringify(b)}`);
      for (const want of ["Hermenötik, 5", "İstihsan, 5-7, 9", "Umûmü’l-Belvâ, 9"]) if (!b[0].lines.includes(want)) fail(`dizin satırı (${pass}) ${want}: ${JSON.stringify(b[0].lines)}`);
      if (b[0].lines.some((l) => l.startsWith("Kıyas"))) fail("işareti kaldırılan kavram dizine girdi");
    }
    await page.click("#concepts-remove");
    await page.waitForSelector("#message:has-text('Kavram dizini kaldırıldı')", { timeout: 8000 });
    if ((await blocks()).length) fail("kavram dizini kaldırılmadı");
    await page.evaluate(() => { const d = window.__doc; d.flow = d.flow.filter((x) => !x.kd); d.desktop = window.__desktopWas; });
    if ((await page.evaluate(() => window.__doc.flow.length)) !== flowBefore) fail("kavram dizini belgede artık bıraktı");
    await page.click("#tab-atif");
    // Sağ tık → Terimleri denetle: pencere Denetim'de açılır; seçim varsa seçim, yoksa bütün belge denetlenir.
    for (const [sel, want] of [["kelam", "Seçili metin (\"kelam\"): 1 kelime"], ["", "terim kökü"]]) {
      const c = await browser.newContext();
      const t = await c.newPage();
      await t.route("https://appsforoffice.microsoft.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: FAKE }));
      await t.addInitScript((v) => { const i = setInterval(() => { if (window.__doc) { window.__doc.selText = v; clearInterval(i); } }, 1); }, sel);
      await t.goto(base + "taskpane.html?action=terms");
      await t.waitForFunction((w) => document.querySelector("#terms-box").open && document.querySelector("#terms-summary").textContent.includes(w), want, { timeout: 30000 }).catch(async () => fail(`sağ tık (${sel || "seçimsiz"}): ${await t.textContent("#terms-summary")}`));
      await c.close();
    }
    // Sağ tık ya da şerit → Kitap adlarını denetle.
    {
      const c = await browser.newContext();
      const t = await c.newPage();
      await t.route("https://appsforoffice.microsoft.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: FAKE }));
      await t.addInitScript(() => { const i = setInterval(() => { if (window.__doc) { window.__doc.selText = "Keşfüz-zunun"; clearInterval(i); } }, 1); });
      await t.goto(base + "taskpane.html?action=titles");
      await t.waitForFunction(() => document.querySelector("#titles-box").open && document.querySelector("#titles-out").textContent.includes("Keşfü’z-zunûn (DİA)"), null, { timeout: 30000 }).catch(async () => fail(`kitap adları komutu: ${await t.textContent("#titles-box")}`));
      await c.close();
    }
    await page.click("#tab-atif");
  }
  await page.fill("#q", "");
  await page.click("#clear-basket");
  // Yerleşik veritabanı: DİA maddesi hiçbir dosya yüklenmeden aranır, tek tıkla eklenir ve atıfa girer.
  await page.fill("#q", "gazzali");
  await page.locator("#outside-offer button", { hasText: "DİA 13/489-505" }).first().waitFor();
  // Makaleyi/maddeyi aç: satırda basılı nüshanın PDF bağlantısı
  const pdfHref = await page.locator("#outside-offer .outside-row", { has: page.locator("button", { hasText: "DİA 13/489-505" }) }).locator("a", { hasText: "PDF" }).first().getAttribute("href").catch(() => null);
  if (!pdfHref?.startsWith("https://cdn2.islamansiklopedisi.org.tr/dosya/13/")) fail(`built-in DİA row has no PDF link (${pdfHref})`);
  await page.locator("#outside-offer button", { hasText: "DİA 13/489-505" }).first().click();
  await page.waitForSelector("#message:has-text('Yerleşik veritabanından eklendi')");
  if (!(await page.textContent("#basket"))?.includes("Gazzâlî")) fail("built-in DİA madde not in the citation");
  // Kütüphaneye alınan kayıtta da PDF bağlantısı (sonuç satırında)
  await page.fill("#q", "gazzali");
  const libPdf = await page.locator("#results li a.r-open", { hasText: "PDF" }).first().getAttribute("href").catch(() => null);
  if (!libPdf?.startsWith("https://cdn2.islamansiklopedisi.org.tr/dosya/13/")) fail(`library record has no PDF link (${libPdf})`);
  await page.fill("#q", "gazzali");
  await page.waitForTimeout(300);
  if (await page.locator("#outside-offer button", { hasText: "DİA 13/489-505" }).count()) fail("built-in DİA madde offered again after it was added");
  await page.fill("#q", "");
  await page.click("#clear-basket");

  // Katalog sonuçlarının sıralaması: seçici yalnız katalog sonucu varken görünür; yıla göre yeni önce, seçim hatırlanır.
  {
    await page.fill("#q", "tasavvuf");
    await page.locator("#catalog-sort").waitFor({ timeout: 8000 }).catch(() => fail("no catalog sort control"));
    const shownBefore = await page.locator("#outside-offer .outside").count();
    await page.selectOption("#catalog-sort", "yil");
    const books = await page.evaluate(() => {
      const out = [];
      let section = "";
      for (const el of document.getElementById("outside-offer").children) {
        if (!el.querySelector(".outside") && !el.classList.contains("outside-row")) { section = el.textContent ?? ""; continue; }
        if (section.startsWith("Kitaplar")) out.push(el.querySelector(".r-more")?.textContent ?? "");
      }
      return { rows: out, note: document.getElementById("outside-offer").textContent };
    });
    const years = books.rows.map((t) => Number(t.match(/\([^)]*?(\d{4})[^)]*\)/)?.[1] ?? NaN));
    const dated = years.filter((y) => !Number.isNaN(y));
    if (books.rows.length < 2) fail(`sorted catalog: too few book rows (${books.rows.length})`);
    if (dated.some((y, i) => i && y > dated[i - 1])) fail(`catalog books not newest first: ${dated.join(",")}`);
    if (years.findIndex((y) => Number.isNaN(y)) !== -1 && years.slice(years.findIndex((y) => Number.isNaN(y))).some((y) => !Number.isNaN(y))) fail(`undated catalog book before a dated one: ${books.rows.slice(0, 5).join(" | ")}`);
    if (books.rows.length <= 15 && !books.note.includes("sıralandı") && (await page.locator("#outside-offer .outside").count()) <= shownBefore) fail("sorted catalog shows no more candidates and says nothing");
    if (await page.evaluate(() => localStorage.getItem("derkenar.katalogSirasi")) !== "yil") fail("catalog sort not remembered");
    await page.selectOption("#catalog-sort", "ilgi");
    // Alan süzgeci: isteğe bağlı; seçilince tıp/fen kayıtları gizlenir, sayısı söylenir, bir aramada geri açılır, seçim hatırlanır.
    await page.fill("#q", "hipertansiyon");
    await page.locator("#catalog-fields").waitFor({ timeout: 8000 }).catch(() => fail("no field filter"));
    const articles = () => page.locator("#outside-offer .outside").count();
    const med = await articles();
    if (med < 10 || await page.locator(".fields-note").count()) fail(`field filter not off by default (${med})`);
    await page.click("#catalog-fields summary");
    await page.click("#alan-beseri");
    await page.locator(".fields-note", { hasText: "sonuç gösterilmiyor" }).waitFor({ timeout: 8000 }).catch(async () => fail(`fields not hidden: ${await page.textContent("#outside-offer")}`));
    if ((await articles()) >= med) fail("medical articles still listed");
    if (process.env.SHOT_FIELDS) await page.screenshot({ path: process.env.SHOT_FIELDS });
    if (await page.evaluate(() => localStorage.getItem("derkenar.gizliAlanlar")) !== "smz") fail("hidden fields not remembered");
    await page.locator(".fields-note button").click();
    await page.waitForFunction((k) => document.querySelectorAll("#outside-offer .outside").length >= k, med, { timeout: 8000 }).catch(() => fail("hidden results not shown again"));
    await page.fill("#q", "tasavvuf");
    await page.locator("#outside-offer .outside").first().waitFor({ timeout: 8000 });
    await page.click("#alan-hepsi");
    if (await page.evaluate(() => localStorage.getItem("derkenar.gizliAlanlar")) !== "") fail("field filter not cleared");
    await page.locator("#outside-offer .outside").first().waitFor({ timeout: 8000 });
    await page.click("#catalog-fields summary");
    await page.fill("#q", "");
    if (await page.locator("#catalog-sort").count()) fail("catalog sort control without catalog results");
  }

  // Üç katmanlı arama (W3.02): haricî kaynaklara istek yalnız "Çevrimiçi ara" ile gider; süzülür, eklenince atıfa girer.
  {
    const extCalls = [];
    const cors = { "Access-Control-Allow-Origin": "*" };
    await page.route("https://api.crossref.org/works?**", (r) => {
      extCalls.push(r.request().url());
      r.fulfill({ contentType: "application/json", headers: cors, body: JSON.stringify({ message: { items: [
        { DOI: "10.9999/zumrut.1", type: "journal-article", title: ["Zümrütanka Deneme Makalesi"], author: [{ family: "Örnekoğlu", given: "Deniz" }], "container-title": ["Yapay Dergi"], issued: { "date-parts": [[2021]] }, volume: "3", page: "1-20" },
        { DOI: "10.9999/alakasiz", type: "journal-article", title: ["Başka Konu"], issued: { "date-parts": [[2020]] } },
      ] } }) });
    });
    await page.route("https://sru.k10plus.de/**", (r) => {
      extCalls.push(r.request().url());
      r.fulfill({ contentType: "application/xml", headers: cors, body: '<searchRetrieveResponse><records><record><recordData><record xmlns="http://www.loc.gov/MARC21/slim"><leader>00000nam a2200000 c 4500</leader><controlfield tag="001">123456789</controlfield><datafield tag="245" ind1="1" ind2="0"><subfield code="a">Zümrütanka deneme kitabı</subfield></datafield><datafield tag="264" ind1=" " ind2="1"><subfield code="a">Ankara :</subfield><subfield code="b">Yapay Yayınları,</subfield><subfield code="c">2010</subfield></datafield></record></recordData></record></records></searchRetrieveResponse>' });
    });
    await page.fill("#q", "zümrütanka deneme");
    await page.locator("#outside-offer .ext-search").waitFor();
    await page.waitForTimeout(300);
    if (extCalls.length) fail("external search ran before the user asked");
    await page.click("#outside-offer .ext-search");
    await page.locator("#outside-offer .ext-row").first().waitFor();
    if (extCalls.length !== 2) fail(`external search: ${extCalls.length} requests`);
    const extText = await page.textContent("#outside-offer");
    if (!extText.includes("Haricî kaynaklar · doğrulanmadı") || !extText.includes("Zümrütanka Deneme Makalesi") || !extText.includes("Zümrütanka deneme kitabı") || extText.includes("Başka Konu")) fail(`external results: ${extText}`);
    if ((await page.locator("#outside-offer .outside-row", { hasText: "Zümrütanka Deneme Makalesi" }).locator("a").first().getAttribute("href")) !== "https://doi.org/10.9999/zumrut.1") fail("external row without its DOI link");
    await page.locator("#outside-offer .ext-row", { hasText: "Zümrütanka Deneme Makalesi" }).click();
    await page.waitForSelector("#message:has-text('Crossref kaydından eklendi')");
    if (!(await page.textContent("#basket"))?.includes("Zümrütanka")) fail("external record not in the citation");
    // Kütüphanede olan haricî sonuçta yeniden önerilmez; sorgu değişince düğme yeniden çıkar.
    await page.fill("#q", "zümrütanka deneme");
    await page.locator("#outside-offer .ext-row").first().waitFor();
    if (await page.locator("#outside-offer .ext-row", { hasText: "Zümrütanka Deneme Makalesi" }).count()) fail("external record offered again after it was added");
    await page.fill("#q", "zümrütanka deneme kitabı");
    await page.locator("#outside-offer .ext-search").waitFor();
    await page.unroute("https://api.crossref.org/works?**");
    await page.unroute("https://sru.k10plus.de/**");
    await page.fill("#q", "");
    await page.click("#clear-basket");
  }

  // KI-161 (W3.01): yayımlanmış veride gerçek bir ihtilaflı baskı: arama satırında işaret ve uyarı,
  // kayda eklenince ek bilgide, kaynak doğrulamada "Muhtemel eşleşme" (ihtilaflı alan doğrulanmış sayılmaz).
  {
    await page.fill("#q", "çelen islam hukukunda icma");
    const drow = page.locator("#outside-offer .outside-row", { hasText: "İslam Hukukunda İcma" }).first();
    await drow.waitFor({ timeout: 15000 }).catch(async () => fail(`disputed catalog book not offered: ${await page.textContent("#outside-offer")}`));
    const dtext = (await drow.textContent()) ?? "";
    console.log("İhtilaflı katalog satırı:", dtext.replace(/\s+/g, " ").trim().slice(0, 200));
    const dtitle = (await drow.locator("button.outside").first().getAttribute("title")) ?? "";
    if (!/ihtilaflı: sayfa sayısı/.test(dtext) || !dtitle.includes("88 (isam) / 87 (isam)")) fail(`disputed row: ${dtext} | ${dtitle}`);
    await drow.locator("button.outside").first().click();
    await page.waitForSelector("#message:has-text('Yerleşik veritabanından eklendi')");
    const dmsg = (await page.textContent("#message")) ?? "";
    if (!dmsg.includes("Kontrol edilecek: kaynaklar ayrılıyor") || !(await page.getAttribute("#message", "class"))?.includes("warning")) fail(`disputed record message: ${dmsg}`);
    await page.click("#clear-basket");
    await page.fill("#q", "islam hukukunda icma");
    await page.locator("#results li", { hasText: "İslam Hukukunda İcma" }).first().locator(".r-edit").click();
    await page.waitForSelector("#view-kaynak:visible");
    const extra = await page.inputValue('[data-field="extra"]').catch(() => "");
    if (!extra.includes("Kaynaklar arasında ihtilaf")) fail(`disputed record without the note in extra: ${extra}`);
    await page.click("#view-kaynak details.menu > summary");
    await page.click("#ed-verify");
    await page.waitForSelector("#ed-verify-box .v-verdict", { timeout: 15000 }).catch(() => {});
    const vbox = (await page.textContent("#ed-verify-box")) ?? "";
    // Sayfa sayısı atıf alanı değildir: karşılaştırılan alanlar tutar, ayrılık notta açıkça yazılır.
    if ((await page.textContent("#ed-verify-box .v-verdict")) !== "Doğrulanmış" || !vbox.includes("karşılaştırılmayan şu alanda ayrılıyor: sayfa sayısı (88 / 87)")) fail(`disputed record verification: ${vbox}`);
    await page.click("#tab-atif");
    await page.fill("#q", "");
  }

  // Künye ID (W3.04): bir eserin baskıları (kütüphane + katalog), belgeye özgü tercih, sepette uyarı.
  {
    // Katalogdan bir baskı kütüphaneye alınır; sonra o kaydın "Baskılar"ı açılır.
    await page.fill("#q", "bilmen büyük tefsir tarihi");
    await page.locator("#outside-offer button.outside", { hasText: "(1974)" }).filter({ hasText: "Büyük Tefsir Tarihi" }).first().click();
    await page.waitForSelector("#message:has-text('Yerleşik veritabanından eklendi')");
    await page.click("#clear-basket");
    await page.fill("#q", "büyük tefsir tarihi");
    const row = page.locator("#results li", { hasText: "Büyük Tefsir Tarihi" }).first();
    await row.locator(".r-editions").click();
    await page.locator("#editions .ed-row").first().waitFor();
    await page.waitForFunction(() => !document.querySelector("#editions [role=status]")?.textContent?.includes("aranıyor"));
    const edText = await page.textContent("#editions");
    console.log("Baskılar:", (await page.textContent("#editions [role=status]")).trim());
    if (!edText.includes("kütüphanede") || !edText.includes("hiçbir kayıt birleştirilmez")) fail(`editions panel: ${edText.slice(0, 400)}`);
    const catalogRows = page.locator("#editions .ed-row", { hasText: "katalogda" });
    if ((await catalogRows.count()) < 3) fail(`editions panel: ${await catalogRows.count()} catalog editions of Büyük Tefsir Tarihi`);
    if (await page.locator("#editions .ed-row", { hasText: "Sempozyumu" }).count()) fail("editions panel lists another work");
    if (!(await catalogRows.first().locator(".ed-ids").textContent())?.match(/Baskı kimliği: \S+ · Katalog no\.: KTP[0-9A-Z]{10}/)) fail("catalog edition without its Künye IDs");
    const flowBefore = await page.evaluate(() => JSON.stringify(window.__doc.flow));
    // Katalogdaki bir baskıyı bu belgede tercih et: kütüphaneye girer, belge durumuna yazılır.
    await catalogRows.first().locator(".ed-prefer").click();
    await page.waitForSelector("#message:has-text('Bu belgede tercih edilen baskı')");
    await page.locator("#editions .ed-row.ed-pref").waitFor();
    if (await page.evaluate(() => JSON.stringify(window.__doc.flow)) !== flowBefore) fail("choosing an edition changed the document text");
    // Kütüphanedeki öteki baskı atıfa konunca uyarı; "tercih edilene geç" yalnız sepeti değiştirir.
    await page.locator("#editions .ed-row:not(.ed-pref)", { hasText: "kütüphanede" }).first().locator(".ed-cite").click();
    await page.locator("#basket .ed-hint").waitFor();
    await page.locator("#basket .ed-swap").click();
    await page.waitForSelector("#message:has-text('tercih edilen baskı kullanılacak')");
    if (await page.locator("#basket .ed-hint").count()) fail("edition hint stays after switching to the preferred edition");
    // Denetim: belgede aynı eserin iki baskısına atıf (bilerek de olabilir) bildirilir; atıflar değişmez.
    await page.evaluate(() => (window.__doc.cursor = window.__doc.flow.length));
    let flowLen = await page.evaluate(() => window.__doc.flow.length);
    await page.click("#insert");
    await page.waitForFunction((n) => window.__doc.flow.length > n, flowLen);
    await page.locator("#editions .ed-row:not(.ed-pref)", { hasText: "kütüphanede" }).first().locator(".ed-cite").click();
    await page.evaluate(() => (window.__doc.cursor = window.__doc.flow.length));
    flowLen = await page.evaluate(() => window.__doc.flow.length);
    await page.click("#insert");
    await page.waitForFunction((n) => window.__doc.flow.length > n, flowLen);
    const citedFlow = await page.evaluate(() => JSON.stringify(window.__doc.flow));
    await page.click("#tab-denetim");
    await page.selectOption("#chk-scope", "document");
    await page.click("#chk-run");
    await page.locator("#chk-list .ed-mixed").waitFor();
    if (!(await page.textContent("#chk-list .ed-mixed")).includes("[tercih]")) fail("mixed editions finding without the preferred mark");
    if (await page.evaluate(() => JSON.stringify(window.__doc.flow)) !== citedFlow) fail("edition check changed the document");
    await page.click("#tab-atif");
    // AC-W3.04-8: eser kimliği, nispet rivayetleri (ihtilaf) ve eser ilişkileri; atıflar değişmez.
    const wr = (sel) => page.locator("#editions .work-records " + sel);
    await wr("").waitFor();
    if (!/Eser kimliği: KE-[0-9A-Z]/.test(await wr("").textContent())) fail(`work id missing: ${await wr("").textContent()}`);
    const addAttr = async (person, source) => {
      await wr(".ed-add summary", ).filter({ hasText: "Nispet" }).click();
      await wr("input[name=attr-person]").fill(person);
      await wr("input[name=attr-source]").fill(source);
      await wr("form:has(input[name=attr-person]) button[type=submit]").click();
      await page.waitForSelector(`#editions .ed-attr li:has-text('${person}')`);
    };
    await wr(".ed-add summary").filter({ hasText: "Nispet" }).click();
    await wr("input[name=attr-person]").fill("Yapay Nispet");
    await wr("form:has(input[name=attr-person]) button[type=submit]").click();
    await page.waitForSelector("#message:has-text('kaynaksız')");
    await wr(".ed-add summary").filter({ hasText: "Nispet" }).click();
    await addAttr("Yapay Birinci", "Yapay kaynak");
    if (await wr(".warn").count()) fail("a single attribution marked disputed");
    await addAttr("Yapay İkinci", "Yapay kaynak 2");
    if (!(await wr("").textContent()).includes("ihtilaflı: Yapay Birinci / Yapay İkinci")) fail(`disputed attribution not shown: ${await wr("").textContent()}`);
    await wr(".ed-attr li", ).filter({ hasText: "Yapay İkinci" }).locator("button", { hasText: "Bu rivayeti reddet" }).click();
    await page.waitForSelector("#editions .ed-attr li:has-text('reddedildi')");
    if ((await wr("").textContent()).includes("ihtilaflı:")) fail("rejected attribution still counted");
    await wr(".ed-add summary").filter({ hasText: "Eser ilişkisi" }).click();
    await wr("select[name=rel-type]").selectOption("iktibas:from");
    await wr("input[name=rel-work]").fill("müstasfa");
    const workOpts = await wr("datalist option").evaluateAll((os) => os.map((o) => o.value));
    const mus = workOpts.find((v) => v.includes("Müstasf"));
    if (!mus || workOpts.some((v) => v.includes("Büyük Tefsir"))) fail(`work picker: ${workOpts.join(" | ")}`);
    await wr("input[name=rel-work]").fill(mus ?? "");
    await wr("form:has(select[name=rel-type]) button[type=submit]").click();
    await page.waitForSelector("#message:has-text('kaynaksız')");
    await wr("input[name=rel-source]").fill("Yapay kaynak");
    await wr("input[name=rel-page]").fill("7");
    await wr("form:has(select[name=rel-type]) button[type=submit]").click();
    await page.waitForSelector("#editions .ed-rel li:has-text('İktibas ettiği eser')");
    const relLine = await wr(".ed-rel li").first().textContent();
    if (!relLine.includes("Müstasf") || !relLine.includes("Yapay kaynak, 7")) fail(`work relation line: ${relLine}`);
    const stored = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open("derkenar"); r.onsuccess = () => { const g = r.result.transaction("meta").objectStore("meta").get("otorite:eser-iliskileri"); g.onsuccess = () => res(JSON.stringify(g.result ?? null)); }; }));
    if (!stored.includes("iktibas")) fail(`work relation not in meta store: ${stored.slice(0, 200)}`);
    if (await page.evaluate(() => JSON.stringify(window.__doc.flow)) !== citedFlow) fail("work records changed the document");
    await wr(".ed-rel li").first().locator("button", { hasText: "Kaldır" }).click();
    await page.waitForSelector("#editions .ed-rel li:has-text('eklenmemiş')");
    // AC-W3.04-13: versiyon (KV) baskı satırında; nüsha (KN) ve pasaj (KS) fişleri; pasaj atıfa cilt/sayfasıyla.
    if (!/Versiyon: .+ · KV-[0-9A-Z]/.test((await page.locator("#editions .ed-version").first().textContent()) ?? "")) fail("edition row without its version");
    await wr(".ed-add summary").filter({ hasText: "Nüsha ekle" }).click();
    await wr("input[name=ms-library]").fill("Yapay Kütüphane");
    await wr("form:has(input[name=ms-library]) button[type=submit]").click();
    await page.waitForSelector("#message:has-text('demirbaş')");
    await wr("input[name=ms-shelfmark]").fill("Yapay 1");
    await wr("input[name=ms-folios]").fill("1b-85a");
    await wr("form:has(input[name=ms-library]) button[type=submit]").click();
    await page.waitForSelector("#message:has-text('dayanmalı')");
    await wr("input[name=ms-inspected]").check();
    await wr("form:has(input[name=ms-library]) button[type=submit]").click();
    await page.waitForSelector("#editions .ed-mss li:has-text('Yapay Kütüphane, Yapay 1')");
    const msLine = await wr(".ed-mss li").first().textContent();
    if (!msLine.includes("vr. 1b-85a") || !msLine.includes("nüsha incelendi") || !/Nüsha kimliği: KN-/.test(msLine)) fail(`manuscript line: ${msLine}`);
    await wr(".ed-add summary").filter({ hasText: "Pasaj ekle" }).click();
    const placeOpts = await wr("select[name=ps-place] option").evaluateAll((os) => os.map((o) => o.value));
    if (!placeOpts.some((v) => v.startsWith("b:")) || !placeOpts.some((v) => v.startsWith("n:"))) fail(`passage places: ${placeOpts.join(" | ")}`);
    await wr("select[name=ps-place]").selectOption(placeOpts.find((v) => v.startsWith("b:")));
    await wr("input[name=ps-start]").fill("45");
    await wr("input[name=ps-end]").fill("47");
    await wr("textarea[name=ps-quote]").fill("Yapay alıntı.");
    await wr("form:has(select[name=ps-place]) button[type=submit]").click();
    await page.waitForSelector("#editions .ed-passages li:has-text('45-47')");
    await wr(".ed-add summary").filter({ hasText: "Pasaj ekle" }).click();
    await wr("select[name=ps-place]").selectOption(placeOpts.find((v) => v.startsWith("n:")));
    await wr("input[name=ps-start]").fill("12");
    await wr("form:has(select[name=ps-place]) button[type=submit]").click();
    await page.waitForSelector("#message:has-text('yüzüyle')");
    await wr("input[name=ps-start]").fill("12a");
    await wr("form:has(select[name=ps-place]) button[type=submit]").click();
    await page.waitForSelector("#editions .ed-passages li:has-text('vr. 12a')");
    const flowP = await page.evaluate(() => JSON.stringify(window.__doc.flow));
    if (await page.isVisible("#clear-basket")) await page.click("#clear-basket");
    await wr(".ed-passages li", ).filter({ hasText: "45-47" }).locator(".ed-passage-cite").click();
    const locs = await page.locator('#basket [data-f="locator"]').evaluateAll((e) => e.map((x) => x.value));
    if (locs.at(-1) !== "45-47") fail(`passage into the basket: ${JSON.stringify(locs)}`);
    if (await page.evaluate(() => JSON.stringify(window.__doc.flow)) !== flowP) fail("passage changed the document before Ekle");
    const stored2 = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open("derkenar"); r.onsuccess = () => { const st = r.result.transaction("meta").objectStore("meta"); const a = st.get("otorite:nushalar"), b = st.get("otorite:pasajlar"); b.onsuccess = () => res(JSON.stringify([a.result ?? null, b.result ?? null])); }; }));
    if (!stored2.includes("Yapay 1") || !stored2.includes("12a")) fail(`manuscripts/passages not in meta: ${stored2.slice(0, 200)}`);
    await page.locator("#editions .icon-btn").click();
    if (!(await page.isHidden("#editions"))) fail("editions panel does not close");
    await page.fill("#q", "");
    if (await page.isVisible("#clear-basket")) await page.click("#clear-basket");
  }

  // 9a. Yeni kaynak: ekleme yolları; RIS metni yapıştırarak ekleme.
  await page.click("#tab-kutuphane");
  await page.selectOption("#lib-new", "__ways");
  if (!(await page.isVisible("#view-yeni")) || (await page.locator("#new-types button").count()) < 8) fail("new-source view");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/yeni.png`, fullPage: true });
  await page.fill("#new-paste", "TY  - BOOK\nAU  - Kara, Mustafa\nTI  - Tasavvuf ve tarikatlar tarihi\nCY  - İstanbul\nPB  - Dergâh Yayınları\nPY  - 1985\nER  - \n");
  await page.click("#new-paste-form button[type=submit]");
  await page.waitForSelector("#message:has-text('1 kaynak eklendi')");
  if (!(await page.isVisible("#view-kaynak"))) fail("pasted record not opened");
  const pastedTitle = await page.inputValue('[data-field="title"]');
  if (pastedTitle !== "Tasavvuf ve Tarikatlar Tarihi") fail(`İSNAD title case on paste: ${pastedTitle}`);
  if (!(await page.textContent("#message")).includes("İSNAD'a göre düzeltildi")) fail("no İSNAD note in the message");
  // A DİA madde: the Atıf box and the printed-volume sentence.
  await page.click("#tab-kutuphane");
  await page.selectOption("#lib-new", "__ways");
  await page.fill("#new-paste", 'MUSTAFA ÇAĞRICI, "GAZZÂLÎ", TDV İslâm Ansiklopedisi, https://islamansiklopedisi.org.tr/gazzali#1 (17.11.2026).\nMaddenin bu bölümü TDV İslâm Ansiklopedisi’nin 1996 yılında İstanbul’da basılan 13. cildinde, 489-505 numaralı sayfalarda yer almıştır.');
  await page.click("#new-paste-form button[type=submit]");
  await page.waitForSelector("#message:has-text('Çağrıcı, Gazzâlî')");
  if ((await page.inputValue('[data-field="pages"]')) !== "489-505") fail("DİA pages");
  // Bağlantısız eklenmiş eski bir makale: yerleşik katalogdaki karşılığının PDF/sayfa bağlantısı getirilir.
  await page.click("#tab-kutuphane");
  await page.selectOption("#lib-new", "__ways");
  await page.fill("#new-paste", "TY  - JOUR\nAU  - Akman, Kaan\nTI  - İstikrar ve Adalet Arayışında İbn Zafer'in Yönetim Düşüncesi\nT2  - Ankara Üniversitesi Sosyal Bilimler Dergisi\nPY  - 2021\nER  - \n");
  await page.click("#new-paste-form button[type=submit]");
  await page.waitForSelector("#message:has-text('1 kaynak eklendi')");
  await page.click("#tab-atif");
  await page.fill("#q", "ibn zafer yönetim akman");
  const oldLink = await page.locator("#results li a.r-open").first().getAttribute("href", { timeout: 15000 }).catch(() => null);
  if (!/sobild|dergipark\.org\.tr\/tr\/download\/article-file\//.test(oldLink ?? "")) fail(`older library article got no catalog link (${oldLink})`);
  // The found links are saved together, a moment later, into the library record itself.
  await page.waitForFunction(() => new Promise((done) => {
    const open = indexedDB.open("derkenar");
    open.onsuccess = () => {
      const all = open.result.transaction("items").objectStore("items").getAll();
      all.onsuccess = () => done(all.result.some((i) => /Zafer/.test(i.fields?.title ?? "") && (i.attachments ?? []).some((a) => a.kind === "link")));
      all.onerror = () => done(false);
    };
    open.onerror = () => done(false);
  }), null, { timeout: 8000, polling: 500 }).catch(() => fail("catalog link not saved into the library record"));

  // Serbest künye: a list copied from another thesis's bibliography and a footnote.
  await page.click("#tab-kutuphane");
  await page.selectOption("#lib-new", "__ways");
  await page.fill("#new-paste", "Kutlu, Sönmez. Türklerin İslâmlaşma Sürecinde Mürcie ve Tesirleri. Ankara: TDV Yayınları, 2000.\nRecep Eren, Mâtürîdî'nin Müteşâbih Âyetlere Yaklaşımı (Sivas: Cumhuriyet Üniversitesi, Sosyal Bilimler Enstitüsü, Yüksek Lisans Tezi, 2017), 45.\nbu bir künye değil");
  await page.click("#new-paste-form button[type=submit]");
  await page.waitForSelector("#message:has-text('2 kaynak eklendi')");
  if ((await page.inputValue("#new-paste")).trim() !== "bu bir künye değil") fail("unreadable line should stay in the box");
  await page.click("#tab-kutuphane");
  await page.selectOption("#lib-view", "all");
  if (!(await page.locator("#lib-list li.item-row", { hasText: "Müteşâbih Âyetlere" }).count())) fail("free-text thesis not in the library");

  // 9b2. Fotoğraftan / PDF'ten ekle: a photographed title page (OCR) and an article PDF with an "Atıf:" line.
  {
    const maker = await browser.newPage({ viewport: { width: 700, height: 1000 } });
    await maker.setContent(`<body style="font-family:Georgia,serif;text-align:center;padding:40px;background:#f4efe4;color:#222">
      <div style="font-size:24px;letter-spacing:2px;margin-top:30px">HÜSEYİN YILMAZ</div>
      <div style="font-size:52px;font-weight:bold;margin-top:80px;line-height:1.2">OSMANLI TAŞRASINDA<br>KADI SİCİLLERİ</div>
      <div style="font-size:22px;margin-top:30px">Çeviren: Ahmet Serdaroğlu</div>
      <div style="font-size:24px;margin-top:260px">KÜRE YAYINLARI</div>
      <div style="font-size:20px;margin-top:8px">İstanbul 2016</div></body>`);
    const photo = await maker.screenshot({ type: "jpeg", quality: 85 });
    await maker.setContent(`<body style="font-family:Arial;padding:30px">
      <p style="font-size:10pt">Kader Dergisi · Cilt 21, Sayı 2, 2023</p>
      <h1 style="font-size:22pt">Mâtürîdî’de İnsan Fiilleri</h1>
      <p style="font-size:12pt">Mehmet Ali Demir</p>
      <p style="font-size:9pt">Atıf: Demir, Mehmet Ali. “Mâtürîdî’de İnsan Fiilleri”. Kader 21/2 (2023), 401-425.</p>
      <p style="font-size:9pt">Geliş Tarihi: 12.03.2023</p><p>Öz: Bu makalede …</p></body>`);
    const pdf = await maker.pdf({ format: "A4" });
    await maker.close();
    await page.click("#tab-kutuphane");
    await page.selectOption("#lib-new", "__ways");
    await page.setInputFiles("#new-scan", { name: "makale.pdf", mimeType: "application/pdf", buffer: pdf });
    await page.waitForSelector("#message:has-text('Eklendi (sayfadaki atıf satırı)')", { timeout: 60000 });
    if ((await page.inputValue('[data-field="title"]')) !== "Mâtürîdî’de İnsan Fiilleri") fail(`pdf title: ${await page.inputValue('[data-field="title"]')}`);
    if ((await page.inputValue('[data-field="pages"]')) !== "401-425") fail("pdf pages");
    if (!(await page.textContent("#ed-attachments")).includes("makale")) fail("pdf not attached");
    await page.click("#tab-kutuphane");
    await page.selectOption("#lib-new", "__ways");
    await page.setInputFiles("#new-scan", { name: "kapak.jpg", mimeType: "image/jpeg", buffer: photo });
    await page.waitForSelector("#message:has-text('Eklendi (sayfanın düzeni)')", { timeout: 120000 });
    const ocrTitle = await page.inputValue('[data-field="title"]');
    if (ocrTitle !== "Osmanlı Taşrasında Kadı Sicilleri") fail(`ocr title: ${ocrTitle}`);
    if ((await page.inputValue('[data-field="publisher"]')) !== "Küre Yayınları") fail(`ocr publisher: ${await page.inputValue('[data-field="publisher"]')}`);
    if ((await page.inputValue('[data-field="date"]')) !== "2016") fail("ocr year");
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/fotograf.png`, fullPage: true });
    // A place written another way: Denetim offers to write it one way across the library.
    await page.fill('[data-field="place"]', "Istanbul");
    await page.press('[data-field="place"]', "Tab");
    await page.waitForTimeout(1500);
    await page.click("#tab-denetim");
    await page.selectOption("#chk-scope", "library");
    await page.click("#chk-run");
    const variant = page.locator("#chk-list li", { hasText: "Yer farklı yazılmış" });
    await variant.waitFor();
    await variant.locator("button", { hasText: "Hepsini bu yazıma çevir" }).click();
    await page.waitForSelector("#message:has-text('yer \"İstanbul\" olarak birleştirildi')");
    if (await page.locator("#chk-list li", { hasText: "Yer farklı yazılmış" }).count()) fail("place variants left after unifying");
  }

  // The same record again: not added twice, the existing one opens.
  await page.click("#tab-kutuphane");
  await page.selectOption("#lib-new", "__ways");
  await page.fill("#new-paste", "TY  - BOOK\nAU  - Kara, Mustafa\nTI  - Tasavvuf ve tarikatlar tarihi\nCY  - İstanbul\nPB  - Dergâh Yayınları\nPY  - 1985\nER  - \n");
  await page.click("#new-paste-form button[type=submit]");

  await page.waitForSelector("#message:has-text('zaten kütüphanede')");
  if (!(await page.isVisible("#view-kaynak"))) fail("existing record not opened");

  // 9c. Merging a cited record into its copy: the document's citations follow the merged record.
  await page.click("#tab-kutuphane");
  await page.selectOption("#lib-view", "all");
  const rowKeys = () => page.$$eval("#lib-list li.item-row", (ls) => ls.filter((l) => l.textContent.includes("Kelâm ilminin doğuşu")).map((l) => l.dataset.key));
  const [origKey] = await rowKeys();
  await page.click(`#lib-list li.item-row[data-key="${origKey}"]`);
  await page.click("#view-kaynak details.menu summary");
  await page.click("#ed-duplicate");
  await page.waitForSelector("#message:has-text('çoğaltıldı')");
  await page.click("#ed-back");
  const copyKey = (await rowKeys()).find((k) => k !== origKey);
  await page.click(`#lib-list li.item-row[data-key="${copyKey}"] input[type=checkbox]`);
  await page.click(`#lib-list li.item-row[data-key="${origKey}"] input[type=checkbox]`);
  await page.click('[data-bulk="merge"]');
  await page.waitForSelector("#message:has-text('birleştirilen kayda bağlandı')");

  // 9d2. Editor: live İSNAD preview; a new article of the same journal issue.
  await page.click("#tab-kutuphane");
  await page.selectOption("#lib-view", "all");
  await page.locator("#lib-list li.item-row", { hasText: "Kelâm ilminin doğuşu" }).first().click();
  await page.waitForFunction(() => document.querySelector("#ed-prev-note")?.textContent?.includes("“Kelâm ilminin doğuşu”"));
  if (!(await page.textContent("#ed-prev-bib")).includes("Yılmaz, Ahmet")) fail("preview bibliography");
  // The preview is built as text with formatting (italic journal title), not as markup.
  if (!(await page.$("#ed-prev-bib i")) || (await page.$("#ed-prev-bib a, #ed-prev-note div"))) fail("preview keeps italics and nothing else");
  const journal = await page.inputValue('[data-field="publicationTitle"]');
  await page.evaluate(() => (document.querySelector("#view-kaynak details.menu").open = true));
  await page.click("#ed-same");
  await page.waitForSelector("#message:has-text('aynı sayıdan yeni makale')");
  if ((await page.inputValue('[data-field="publicationTitle"]')) !== journal || (await page.inputValue('[data-field="title"]')) !== "") fail("same-publication record");
  if ((await page.getAttribute('[data-field="publicationTitle"]', "list")) !== "dl-publicationTitle") fail("no suggestions on the journal box");

  // 9e. Atıf kalıbı: a series of works saved by name and called back into the basket.
  await page.click("#tab-atif");
  await page.evaluate(() => (window.__doc.cursor = window.__doc.flow.length));
  await page.fill("#q", "yilmaz 50");
  await page.press("#q", "Enter");
  await page.fill("#q", "kemalpasazade");
  await page.press("#q", "Enter");
  if ((await page.locator("#basket > li").count()) !== 2) fail("basket for the template");
  await page.click("#tpl-save-open");
  await page.fill("#tpl-name", "Deneme tahrîci");
  await page.click("#tpl-form button[type=submit]");
  await page.waitForSelector("#message:has-text('kalıbı kaydedildi')");
  await page.click("#clear-basket");
  await page.click("#tpl-box summary");
  await page.locator("#tpl-list button", { hasText: "Deneme tahrîci" }).click();
  if ((await page.locator("#basket > li").count()) !== 2) fail("template did not fill the basket");
  if ((await page.inputValue('#basket li:first-child [data-f="locator"]')) !== "50") fail("template lost the page");
  await page.click("#clear-basket");

  // 9e2. Sırayla düzelt: the records with warnings one after another in the editor.
  await page.click("#tab-denetim");
  await page.selectOption("#chk-scope", "library");
  await page.click("#chk-run");
  await page.waitForSelector("#chk-review:not([hidden])");
  await page.click("#chk-review");
  await page.waitForSelector("#ed-review:not([hidden])");
  if (!/^Kayıt 1\/\d+/.test(await page.textContent("#ed-review-pos"))) fail("review position");
  if (!(await page.isDisabled("#ed-review-fix"))) {
    await page.click("#ed-review-fix");
    await page.waitForTimeout(300);
  }
  await page.click("#ed-review-next");
  await page.waitForTimeout(300);
  await page.click("#ed-review-end");
  if (!(await page.isVisible("#view-denetim"))) fail("review end returns to Denetim");

  // 9f. A style loaded from a .csl file; a dependent style is refused; back to İSNAD.
  await page.click("#tab-belge");
  await page.setInputFiles("#csl-file", { name: "nature-communications.csl", mimeType: "application/xml", buffer: await readFile(new URL("../test/fixtures/csl/nature-communications.csl", import.meta.url)) });
  await page.waitForSelector("#message:has-text('bağımlı')");
  await page.setInputFiles("#csl-file", { name: "mla.csl", mimeType: "application/xml", buffer: await readFile(new URL("../test/fixtures/csl/modern-language-association.csl", import.meta.url)) });
  await page.locator("#message", { hasText: "Stil: MLA Handbook" }).waitFor();
  const mla = await page.evaluate(() => window.__doc.flow.filter((x) => x.cc && x.cc.tag.startsWith("DERKENAR:C:")).map((x) => x.cc.text));
  if (!mla.length || mla.some((t) => /a\.mlf\.|b\.y\./.test(t))) fail(`MLA citations: ${JSON.stringify(mla)}`);
  const stored2 = JSON.parse(await page.evaluate(() => window.__doc.settings.derkenar));
  if (!stored2.customStyle?.xml?.includes("Modern Language Association")) fail("custom style not kept in the document");
  await page.click("#csl-remove");
  await page.waitForSelector("#message:has-text('listeden kaldırıldı')");

  // 9g. Restore points: take one, break a record, go back to it.
  await page.click("#go-info");
  await page.click("#snap-now");
  await page.waitForSelector("#message:has-text('şimdiki hâli saklandı')");
  const brokenKey = await page.evaluate(() => document.querySelectorAll("#snap-list li").length);
  if (brokenKey < 1) fail("restore point not listed");
  await page.click("#tab-kutuphane");
  await page.selectOption("#lib-view", "all");
  await page.locator("#lib-list li.item-row", { hasText: "Kelâm ilminin doğuşu" }).first().click();
  await page.fill('[data-field="title"]', "Bozulmuş başlık");
  await page.waitForTimeout(800);
  await page.click("#go-info");
  const firstSnap = page.locator("#snap-list li", { hasText: "elle" }).first().locator("button", { hasText: "Bu güne dön" });
  await firstSnap.click();
  await page.locator("#snap-list li", { hasText: "elle" }).first().locator("button", { hasText: "Emin misiniz" }).click();
  await page.waitForSelector("#message:has-text('hâline döndü')");
  await page.click("#tab-kutuphane");
  if (!(await page.locator("#lib-list li.item-row", { hasText: "Kelâm ilminin doğuşu" }).count())) fail("restore did not bring the title back");

  // 9z. Footnotes typed by hand: read, shown, then turned into citations in place.
  await page.evaluate(() => {
    for (const t of ["Hasan Kâmil Yılmaz, Anahatlarıyla Tasavvuf ve Tarikatlar (İstanbul: Ensar Neşriyat, 2004), 45.", "a.g.e., 46.", "Bu görüş için ileride ayrıca durulacaktır.", "Bk. Yılmaz, Anahatlarıyla Tasavvuf, 50."]) window.__doc.flow.push({ fn: { controls: [], text: t } });
  });
  await page.click("#tab-belge");
  if (!(await page.isVisible("#hand-scan"))) await page.click("#hand-box summary");
  await page.click("#hand-scan");
  await page.waitForSelector("#hand-result:has-text('3 tanesi atıfa çevrilebilir')");
  if (!(await page.textContent("#hand-result")).includes("kalır: künye olarak okunamadı")) fail("hand note with prose should stay");
  // A footnote added between the scan and the conversion shifts the numbering: nothing is written over the wrong note (E1.11, KI-024).
  const handBefore = await page.evaluate(() => JSON.stringify(window.__doc.flow.filter((x) => x.fn).map((x) => [x.fn.text, x.fn.controls.map((c) => c.tag)])));
  await page.evaluate(() => { const i = window.__doc.flow.findIndex((x) => x.fn && x.fn.text.startsWith("Hasan Kâmil")); window.__doc.flow.splice(i, 0, { fn: { controls: [], text: "Araya giren dipnot." } }); });
  await page.locator("#hand-result button", { hasText: "3 dipnotu atıfa çevir" }).click();
  await page.waitForSelector("#message:has-text('hiç dokunulmadı')", { timeout: 8000 }).catch(async () => fail(`shifted notes: ${await page.textContent("#message")}`));
  await page.evaluate(() => { const i = window.__doc.flow.findIndex((x) => x.fn && x.fn.text === "Araya giren dipnot."); window.__doc.flow.splice(i, 1); });
  if ((await page.evaluate(() => JSON.stringify(window.__doc.flow.filter((x) => x.fn).map((x) => [x.fn.text, x.fn.controls.map((c) => c.tag)])))) !== handBefore) fail("a footnote was changed although the numbering had shifted");
  await page.click("#hand-scan");
  await page.waitForSelector("#hand-result:has-text('3 tanesi atıfa çevrilebilir')");
  await page.locator("#hand-result button", { hasText: "3 dipnotu atıfa çevir" }).click();
  await page.waitForSelector("#message:has-text('3 dipnot Künye atıfına çevrildi')");
  const hand = await page.evaluate(() => window.__doc.flow.filter((x) => x.fn).slice(-4).map((x) => ({ cc: x.fn.controls.map((c) => c.text).join(""), text: x.fn.text })));
  if (!hand[0].cc.includes("Anahatlarıyla Tasavvuf ve Tarikatlar") || !hand[0].cc.includes("45")) fail(`hand note 1: ${JSON.stringify(hand[0])}`);
  if (!hand[1].cc || hand[1].text || /a\.g\.e|a\.e\./i.test(hand[1].cc) || !hand[1].cc.startsWith("Yılmaz, Anahatlarıyla")) fail(`hand note 2 should be a short reference, not a.g.e.: ${JSON.stringify(hand[1])}`);
  if (hand[2].cc || !hand[2].text.startsWith("Bu görüş")) fail("prose note changed");
  if (!/^bk\./i.test(hand[3].cc) || !hand[3].cc.includes("50")) fail(`hand note 4: ${JSON.stringify(hand[3])}`);
  console.log("hand notes:", JSON.stringify(hand.map((x) => x.cc || x.text)));
  // Kur’ân meali: the Sûre list of the basket is the pane's own, with a filter box; typing narrows it, Enter picks.
  await page.click("#tab-kutuphane");
  await page.selectOption("#lib-new", "book");
  await page.waitForSelector("#view-kaynak:not([hidden])");
  await page.fill('[data-field="title"]', "Kur’ân-ı Kerîm Meâli");
  await page.waitForTimeout(500);
  await page.click("#tab-atif");
  await page.fill("#q", "kerim meali");
  await page.press("#q", "Enter");
  await page.click('#basket .pick[data-f="sure"] .pick-btn');
  await page.fill("#basket .pick-q", "enf");
  if ((await page.locator('#basket .pick-list li[role="option"]').allTextContents()).join("|") !== "8 el-Enfâl") fail("sûre filter");
  if (shots) await page.screenshot({ path: `${shots}/sure.png` });
  await page.press("#basket .pick-q", "Enter");
  if ((await page.textContent('#basket .pick[data-f="sure"] .pick-btn')) !== "8 el-Enfâl") fail("sûre choice");
  await page.waitForTimeout(400);
  if (!(await page.textContent("#preview")).includes("el-Enfâl 8")) fail(`sûre preview: ${await page.textContent("#preview")}`);
  await page.click("#basket .icon-btn[title='Çıkar']");
  await page.click("#tab-belge");
  // A bibliography typed by hand: selected, read, its works go into the library and the bibliography.
  await page.evaluate(() => {
    window.__doc.selText = "KAYNAKÇA\rYılmaz, Hasan Kâmil. Anahatlarıyla Tasavvuf ve Tarikatlar. İstanbul: Ensar Neşriyat, 2004.\rOcak, Ahmet Yaşar. Türk Sufîliğine Bakışlar. İstanbul: İletişim Yayınları, 1996.\r";
  });
  if (!(await page.isVisible("#hand-bib-scan"))) await page.click("#hand-box summary");
  await page.click("#hand-bib-scan");
  await page.waitForSelector("#hand-bib-result:has-text('2 künyeden 2 tanesi okundu (1 eser kütüphanede yok')", { timeout: 4000 }).catch(async () => fail(`typed bibliography: ${await page.textContent("#hand-bib-result")} / ${await page.textContent("#message")}`));
  await page.locator("#hand-bib-result button").click();
  await page.waitForSelector("#message:has-text('2 eser kaynakçaya alındı')");
  const bibText = await page.evaluate(() => window.__doc.flow.filter((x) => x.cc && x.cc.tag === "DERKENAR:BIB").map((x) => x.cc.text).join(""));
  if (!bibText.includes("Türk Sufîliğine Bakışlar")) fail(`uncited work from the typed bibliography missing: ${bibText.slice(0, 300)}`);
  // Footnotes against a typed bibliography: nothing changes in the document, the differences are listed.
  await page.evaluate(() => {
    window.__doc.flow.push({ fn: { controls: [], text: "Süleyman Uludağ, Tasavvuf Terimleri Sözlüğü (İstanbul: Marifet Yayınları, 1995), 12." } });
    window.__doc.selText = "KAYNAKÇA\rOcak, Ahmet Yaşar. Türk Sufîliğine Bakışlar. İstanbul: İletişim Yayınları, 1996.\rKara, Mustafa. Bursa’da Tarikatlar ve Tekkeler. Bursa: Uludağ Yayınları, 1990.\r";
  });
  const flowBefore = await page.evaluate(() => JSON.stringify(window.__doc.flow));
  await page.click("#hand-check");
  await page.waitForSelector("#hand-check-result:has-text('Dipnotta anılıp kaynakçada olmayan')");
  const chk = await page.textContent("#hand-check-result");
  if (!chk.includes("Tasavvuf Terimleri Sözlüğü") || !chk.includes("Bursa’da Tarikatlar")) fail(`bibliography check: ${chk}`);
  if (flowBefore !== (await page.evaluate(() => JSON.stringify(window.__doc.flow)))) fail("bibliography check changed the document");
  await page.locator("#hand-check-result button", { hasText: "Sonucu panoya kopyala" }).click();
  await page.waitForSelector("#message:has-text('Uyum denetiminin sonucu panoya kopyalandı')");

  // 9y. A reference pasted into the citation search: added to the library and to the citation at once.
  await page.click("#tab-atif");
  await page.fill("#q", "Reşat Öngören, Osmanlılar'da Tasavvuf: Anadolu'da Sûfîler, Devlet ve Ulemâ (İstanbul: İz Yayıncılık, 2000), 45.");
  await page.locator("#outside-offer button", { hasText: "Bu künyeyi kütüphaneye ekle" }).click();
  await page.waitForSelector("#message:has-text('Atıfa eklendi: Öngören')");
  if (!(await page.textContent("#basket")).includes("Osmanlılar")) fail("pasted reference not in the citation");
  if ((await page.inputValue('#basket [data-f="locator"]')) !== "45") fail("page of the pasted reference not taken");
  if (await page.locator("#basket .basket-warn").count()) fail("a complete record should show no warning in the basket");
  await page.click("#clear-basket");
  // A record with gaps: the basket says so, and opens it for fixing.
  await page.fill("#q", "Kerim Akçay, Eksik Künyeli Bir Kitap (İstanbul: Akçay, 2001), 12.");
  await page.locator("#outside-offer button", { hasText: "Bu künyeyi kütüphaneye ekle" }).click();
  await page.waitForSelector("#basket .basket-warn:has-text('Künyede')");
  await page.locator("#basket .basket-warn button", { hasText: "Künyeyi düzelt" }).click();
  if (!(await page.isVisible("#view-kaynak"))) fail("Künyeyi düzelt did not open the editor");
  await page.click("#tab-atif");
  await page.click("#clear-basket");

  // 9x. Şahıslar tablosu: imported, then a person's name written with the death date.
  {
    const csv = "Sıra;Kısa Ad (DİA);Tam Ad (DİA);Orijinal Ad;Vefat Tarihi;EI3 Transliterasyonu (Kısa Ad);EI3 Transliterasyonu (Tam Ad);Osmanlıca Transliterasyon;Grup;Kural;Yöntem;Kontrol notu\n1;Gazzâlî;Ebû Hâmid Muhammed b. Muhammed el-Gazzâlî;;(ö. 505/1111);al-Ghazālī;Abū Ḥāmid Muḥammad b. Muḥammad al-Ghazālī;;Arap;;;\n2;Kâtib Çelebi;---;---;(ö. 1067/1657);Katib Çelebi;;Kātib Çelebi;Osmanlı / Türk;;;\n";
    await page.click("#tab-aktar");
    await page.setInputFiles("#persons-file", { name: "sahislar.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await page.waitForSelector("#message:has-text('Şahıslar tablosu yüklendi: 2 kişi')");
    // DİA spelling: a pasted reference with "Gazzali" takes DİA's form; a loosely written one is asked about.
    await page.click("#tab-kutuphane");
    await page.selectOption("#lib-new", "__ways");
    await page.fill("#new-paste", "Gazzali, Ebu Hamid Muhammed. el-Mustasfa min ilmi'l-usul. Beyrut: Daru'l-Kutubi'l-Ilmiyye, 1993.");
    await page.click("#new-paste-form button[type=submit]");
    await page.waitForSelector("#message:has-text('DİA yazımıyla: Gazzâlî')");
    if ((await page.inputValue('[aria-label="Ad"]')) !== "Ebû Hâmid Muhammed el-") fail(`DİA given name: ${await page.inputValue('[aria-label="Ad"]')}`);
    await page.fill('[aria-label="Soyad"]', "Gazali");
    await page.fill('[aria-label="Ad"]', "");
    await page.locator("#ed-issues .issue", { hasText: 'DİA\'da "Ebû Hâmid Muhammed el-Gazzâlî" (ö. 505/1111)' }).waitFor({ timeout: 5000 }).catch(async () => fail(`DİA issue: ${await page.textContent("#ed-issues")}`));
    await page.locator("#ed-issues button", { hasText: "DİA yazımını uygula" }).click();
    if ((await page.inputValue('[aria-label="Soyad"]')) !== "Gazzâlî") fail("DİA fix not applied");
    // Names in a selected English text, DİA → EI3 (and no death dates anywhere: that is Vefeyât's work).
    await page.evaluate(() => { window.__doc.flow.push({ kind: "text", text: " Abstract: Kâtib Çelebi’s view." }); window.__doc.selText = "Abstract: Kâtib Çelebi’s view."; });
    await page.click("#tab-atif");
    await page.click("#person-helper summary");
    await page.click("#person-ei3");
    await page.waitForSelector("#message:has-text('ad EI3 yazımına çevrildi')");
    if (!(await page.evaluate(() => window.__doc.flow.map((x) => (x.cc ? x.cc.text : typeof x.text === "string" ? x.text : "")).join("").includes("Abstract: Katib Çelebi’s view.")))) fail(`EI3 in selection: ${await page.evaluate(() => JSON.stringify(window.__doc.flow.filter((x) => typeof x.text === "string").map((x) => x.text).slice(-3)))}`);
  }

  if (process.env.SHOTS) {
    await page.click("#tab-belge");
    await page.screenshot({ path: `${process.env.SHOTS}/belge.png`, fullPage: true });
    await page.click("#tab-aktar");
    await page.screenshot({ path: `${process.env.SHOTS}/aktar.png`, fullPage: true });
    await page.click("#tab-atif");
    await page.screenshot({ path: `${process.env.SHOTS}/atif.png`, fullPage: true });
  }

  // 10. Veri bilgisi ve kılavuz.
  await page.click("#go-info");
  await page.waitForSelector("#info-document dd:has-text('kaynak,')");
  const facts = await page.textContent("#info-library");
  if (!/Kaynak\s*[1-9]/.test(facts)) fail(`data info: ${facts}`);
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/veri.png`, fullPage: true });
  if (!(await page.textContent("#info-types")).trim()) fail("data info: no item types");
  await page.click("#go-help");
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/kilavuz.png`, fullPage: true });
  if (!(await page.isVisible("#view-yardim")) || !(await page.textContent("#about-version")).trim()) fail("guide view");
  await page.click("#tab-belge");

  // Document privacy (E1.03).
  {
    const state = await page.evaluate(() => window.__doc.settings.derkenar);
    const works = Object.values(JSON.parse(state).items);
    if (!works.length) fail("document state has no works");
    if (works.some((w) => w.notes.length || w.tags.length || w.collections.length || w.attachments) || state.includes("Önemli nüsha")) fail("document state carries notes, tags or collections");
    // Another library's backup in a document: offered, not merged (AC-E1.03-6).
    const { gunzipSync, gzipSync, strFromU8, strToU8 } = await import("fflate");
    const parts = JSON.parse(await page.evaluate(() => sessionStorage.getItem("__xml")));
    const lib = parts.find((x) => x.xml.includes("/library"));
    if (!lib) fail("no library backup to work with");
    const b64 = /<derkenar[^>]*>([^<]+)</.exec(lib.xml)[1];
    const data = JSON.parse(strFromU8(gunzipSync(Buffer.from(b64, "base64"))));
    data.owner = "someone-else";
    data.items.push({ ...data.items[0], key: "FOREIGN1", fields: { ...data.items[0].fields, title: "Yabancı Kütüphanenin Eseri" } });
    lib.xml = lib.xml.replace(b64, Buffer.from(gzipSync(strToU8(JSON.stringify(data)))).toString("base64"));
    const before = await dbCount();
    // A second pane on the same storage opens a document holding that backup.
    // (A popup shares the storage; its sessionStorage, the fake document's parts, is its own.)
    const [offerPage] = await Promise.all([page.waitForEvent("popup"), page.evaluate(() => window.open("about:blank"))]);
    await offerPage.route("https://appsforoffice.microsoft.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: FAKE }));
    await offerPage.goto(`${base}taskpane.html?action=library`);
    await offerPage.evaluate((p) => sessionStorage.setItem("__xml", p), JSON.stringify(parts));
    await offerPage.reload();
    await offerPage.waitForSelector("#copy-offer:not([hidden])", { timeout: 10000 }).catch(() => fail("no offer for another library's backup"));
    if (!(await offerPage.textContent("#copy-offer-text")).includes("1 tanesi sizde yok")) fail(`offer text: ${await offerPage.textContent("#copy-offer-text")}`);
    if ((await dbCount()) !== before) fail("another library's backup was merged without asking");
    await offerPage.click("#copy-offer-close");
    await offerPage.reload();
    await offerPage.waitForSelector("#summary:has-text('kaynak')");
    await offerPage.waitForTimeout(500);
    if (await offerPage.isVisible("#copy-offer")) fail("dismissed offer came back");
    await offerPage.close();
    // Explicit legacy removal still works, and unlink can clean a separate old copy.
    await page.evaluate((parts) => sessionStorage.setItem("__xml", parts), legacyXml);
    await page.click("#tab-belge");
    const [exported] = await Promise.all([page.waitForEvent("download"), page.click("#copy-export")]);
    const extracted = JSON.parse(await readFile(await exported.path(), "utf8"));
    if (extracted.derkenar !== 1 || extracted.items.length !== 3 || !extracted.collections.length) fail("legacy export incomplete");
    if (await page.evaluate(() => sessionStorage.getItem("__xml")) !== legacyXml) fail("export changed document");
    await page.click("#copy-remove");
    await page.waitForSelector("#copy-remove:has-text('Evet')");
    if (await page.evaluate(() => sessionStorage.getItem("__xml")) !== legacyXml) fail("backup removed without confirmation");
    await page.click("#copy-remove");
    await page.waitForSelector("#message:has-text('Kütüphane yedeği belgeden kaldırıldı')");
    if ((await page.evaluate(() => sessionStorage.getItem("__xml"))).includes("/library")) fail("backup stayed after removal");
    await page.click("#tab-kutuphane");
    await page.evaluate((parts) => sessionStorage.setItem("__xml", parts), legacyXml);
    await page.click("#tab-belge");
    await page.waitForSelector("#copy-remove", { state: "attached" });
    const scope = await page.textContent("#unlink-scope");
    if (!scope.includes("kütüphane yedeği silinir") || !scope.includes("Kütüphaneniz")) fail(`cleanup scope: ${scope}`);
  }

  await page.click("#unlink");
  await page.click("#unlink");
  await page.waitForSelector("#message:has-text('düz metne çevrildi')");
  // After "Düz metne çevir" with the default choice nothing of Künye stays in the document (AC-E1.03-3).
  await page.waitForTimeout(500);
  if (await page.evaluate(() => "derkenar" in window.__doc.settings)) fail("citation state left in the document after cleanup");
  if ((await page.evaluate(() => sessionStorage.getItem("__xml") || "")).includes("/library")) fail("library backup left in the document after cleanup");
  if (!(await page.textContent("#message")).includes("kütüphane yedeği, atıf durumu")) fail(`cleanup message: ${await page.textContent("#message")}`);
  // A bibliography put into a document without citations: the placeholder is replaced (it stayed "Kaynakça hazırlanıyor…").
  await page.evaluate(() => (window.__doc.cursor = window.__doc.flow.length));
  await page.click("#bibliography");
  await page.waitForSelector("#message:has-text('Kaynakça eklendi')", { timeout: 8000 }).catch(async () => fail(`empty bibliography: ${await page.textContent("#message")}`));
  {
    const t = await page.evaluate(() => window.__text());
    if (t.includes("Kaynakça hazırlanıyor") || !t.includes("(Kaynakça boş: belgede atıf yok.)")) fail(`empty bibliography left its placeholder: ${t.slice(-300)}`);
  }

  const unexpected = errors.filter((e) => !/bağımlı\) bir stil|Atıf buraya eklenmedi|bozuk ya da yarım/.test(e));
  if (unexpected.length) fail(`page errors: ${unexpected.join(" | ")}`);
  // Ribbon fingerprint: an installed manifest with an older ribbon gets the reinstall notice, once.
  {
    const published = JSON.parse(await (await fetch(`${base}version.json`)).text()).ribbon;
    if (!/^[0-9a-f]{10}$/.test(published ?? "")) fail(`version.json has no ribbon fingerprint: ${published}`);
    const manifest = await (await fetch(`${base}manifest.xml`)).text();
    if (!manifest.includes(`taskpane.html?rib=${published}"`) || manifest.includes("taskpane.html?action")) fail("manifest pane addresses lack the ribbon fingerprint");
    await page.goto(`${base}taskpane.html?rib=${published}`);
    await page.waitForSelector("#summary:has-text('kaynak')");
    await page.waitForTimeout(400);
    if (await page.isVisible("#ribbon-update")) fail("reinstall notice shown for the current ribbon");
    await page.goto(`${base}taskpane.html?rib=0000000000&action=library`);
    await page.waitForSelector("#ribbon-update", { state: "visible", timeout: 5000 }).catch(() => fail("no reinstall notice for an old ribbon"));
    if ((await page.getAttribute("#ribbon-update-link", "href")) !== "kur.html") fail("reinstall notice does not link the install page");
    await page.click("#ribbon-update-close");
    await page.reload();
    await page.waitForSelector("#summary:has-text('kaynak')");
    await page.waitForTimeout(400);
    if (await page.isVisible("#ribbon-update")) fail("dismissed reinstall notice came back");
    for (const file of ["kur.html", "kur-windows.txt", "kur-mac.sh"]) {
      const text = await (await fetch(base + file)).text();
      if (text.includes("{{") || !text.includes("apoyraz58-max.github.io/derkenar/")) fail(`${file} not filled in`);
    }
  }

  // Data safety (E1.04) in Chromium's IndexedDB: schema upgrade keeps a copy first and can go back; a multi-store write is all or nothing.
  {
    const { build } = await import("esbuild");
    const bundle = await build({ entryPoints: [new URL("../src/addin/store.ts", import.meta.url).pathname], bundle: true, write: false, format: "iife", globalName: "__store" });
    const lab = await browser.newPage();
    await lab.route("https://appsforoffice.microsoft.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
    await lab.goto(`${base}commands.html`);
    await lab.evaluate(new Function(`${bundle.outputFiles[0].text}; window.__st = __store;`));
    const r = await lab.evaluate(async () => {
      const st = window.__st;
      const out = {};
      // An old (version 1) library.
      await new Promise((res, rej) => {
        const q = indexedDB.open("derkenar", 1);
        q.onupgradeneeded = () => { const db = q.result; db.createObjectStore("items", { keyPath: "key" }); db.createObjectStore("collections", { keyPath: "key" }); db.createObjectStore("meta"); };
        q.onsuccess = () => { const db = q.result; const tx = db.transaction(["items", "meta"], "readwrite"); tx.objectStore("items").put({ key: "OLD1", itemType: "book", fields: { title: "Eski 1" } }); tx.objectStore("items").put({ key: "OLD2", itemType: "book", fields: { title: "Eski 2" } }); tx.objectStore("meta").put("x", "persons"); tx.oncomplete = () => (db.close(), res()); tx.onerror = rej; };
        q.onerror = rej;
      });
      out.afterUpgrade = (await st.loadItems()).length;
      const backups = await st.upgradeBackups();
      out.backups = backups.map((b) => [b.from, b.to, b.count]);
      // All or nothing: the second record has no key, so nothing is written.
      try { await st.writeAll([{ store: "items", put: [{ key: "NEW1", itemType: "book", fields: {} }] }, { store: "collections", put: [{ name: "anahtarsız" }] }]); out.atomic = "no error"; } catch { out.atomic = (await st.loadItems()).some((i) => i.key === "NEW1") ? "partly written" : "ok"; }
      // A faulty change after the upgrade, then back to the copy.
      await st.write("items", [], ["OLD1", "OLD2"]);
      await st.restoreUpgradeBackup(backups[0].id);
      out.restored = (await st.loadItems()).map((i) => i.key).sort().join(",");
      out.meta = await st.getMeta("persons");
      // Opening an up-to-date library makes no new copy.
      await st.loadItems();
      out.backupsAfter = (await st.upgradeBackups()).length;
      return out;
    });
    await lab.close();
    if (r.afterUpgrade !== 2 || JSON.stringify(r.backups) !== "[[1,2,2]]" || r.atomic !== "ok" || r.restored !== "OLD1,OLD2" || r.meta !== "x" || r.backupsAfter !== 1) fail(`data safety: ${JSON.stringify(r)}`);
  }

  // Interface security (E1.10): the note sanitizer in Chromium's own parser,
  // the CSP in the built pages, URL filtering in the element builder.
  {
    const { XSS, KEEP } = await import("../test/fixtures/xss-vectors.mjs");
    const { build } = await import("esbuild");
    const bundle = await build({ entryPoints: [new URL("../src/addin/pane/notehtml.ts", import.meta.url).pathname], bundle: true, write: false, format: "iife", globalName: "__notehtml" });
    const lab = await browser.newPage();
    await lab.route("https://appsforoffice.microsoft.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: "" }));
    await lab.goto(`${base}commands.html`);
    await lab.addScriptTag({ content: bundle.outputFiles[0].text }).catch(() => undefined);
    // The CSP forbids inline script, so the test code is evaluated by the
    // driver (not the page); check the policy really blocked the tag.
    if (await lab.evaluate(() => typeof window.__notehtml !== "undefined")) fail("CSP did not block an inline script");
    await lab.evaluate(new Function(`${bundle.outputFiles[0].text}; window.__clean = __notehtml.cleanNoteHtml;`));
    const result = await lab.evaluate(async ({ XSS, KEEP }) => {
      const bad = [];
      for (const v of XSS) {
        const out = window.__clean(v);
        const host = document.createElement("div");
        document.body.append(host);
        host.innerHTML = out;
        // Re-cleaning must change nothing (stable output, no mutation XSS).
        if (window.__clean(out) !== out) bad.push(`unstable: ${v} -> ${out}`);
        if (/\son[a-z]+=|javascript:|vbscript:|data:|<(script|svg|math|iframe|object|embed|style|img|template|form|base|meta|input|video|details)\b/i.test(out)) bad.push(`left: ${v} -> ${out}`);
        for (const el of host.querySelectorAll("*")) for (const a of el.attributes) if (!(el.tagName === "A" && a.name === "href")) bad.push(`attribute ${a.name} kept: ${v}`);
      }
      await new Promise((r) => setTimeout(r, 300));
      if (window.__pwned) bad.push("a vector ran");
      for (const [input, want] of KEEP) if (window.__clean(input) !== want) bad.push(`formatting: ${input} -> ${window.__clean(input)} (want ${want})`);
      return bad;
    }, { XSS, KEEP });
    if (result.length) fail(`note sanitizer: ${result.join(" | ")}`);
    await lab.close();
    for (const file of ["taskpane.html", "commands.html"]) {
      const html = await (await fetch(base + file)).text();
      const csp = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(html)?.[1] ?? "";
      for (const want of ["object-src 'none'", "base-uri 'none'", "script-src 'self'"]) if (!csp.includes(want)) fail(`${file}: CSP lacks ${want}`);
      if (/script-src[^;]*'unsafe-(inline|eval)'/.test(csp)) fail(`${file}: CSP allows inline script or eval`);
      // KI-066: the desktop prototype's ports belong to the test channel only.
      if (/4176[0-3]/.test(csp)) fail(`${file}: stable CSP allows the desktop test ports`);
    }
    // The KI-066 connection test is test-channel only: hidden in the stable build.
    if (!(await page.$eval("#desk-test", (e) => e.hidden))) fail("desktop connection test visible in the stable channel");
    // No unsafe address anywhere in the pane after the whole run.
    const unsafe = await page.$$eval("[href],[src],[action],[formaction]", (els) => els.map((e) => e.getAttribute("href") ?? e.getAttribute("src") ?? e.getAttribute("action") ?? e.getAttribute("formaction") ?? "").filter((u) => /^\s*(javascript|vbscript|data:text|file):/i.test(u)));
    if (unsafe.length) fail(`unsafe URLs in the pane: ${unsafe.join(" ")}`);
  }

  // Kullanıcı bildirimi: bazı Word sürümlerinde imleç konumunu soran Word.run boş sonuç veriyor
  // ("Cannot read properties of undefined (reading 'joinWith')"). Atıf yine yeni dipnot olmalı.
  {
    const before = (await notes()).length;
    await page.evaluate(() => {
      const run = window.Word.run;
      window.__restoreRun = () => (window.Word.run = run);
      window.Word.run = async (fn) => { const v = await run(fn); return String(fn).includes("parentContentControlOrNullObject") ? undefined : v; };
      window.__doc.cursor = window.__doc.flow.length;
    });
    await cite("yilmaz", undefined, "51");
    await page.waitForFunction((n) => window.__notes().length === n, before + 1, { timeout: 8000 }).catch(async () => {
      fail(`citation not added when Word returns no insertion point: ${await page.textContent("#message")}`);
    });
    await page.evaluate(() => window.__restoreRun());
  }

  // Klavye kısayolu manifesti (W1.04): şerit ve kısayollar bölmede kayıtlı işlevlerdir. Taklit
  // Word'de Office.actions yok; işlevler window'da da kayıtlıdır, Word'ün çağırdığı gibi çağrılır.
  {
    const call = (name) => page.evaluate((n) => new Promise((resolve, reject) => {
      const f = window[n];
      if (typeof f !== "function") return reject(new Error(`${n} kayıtlı değil`));
      f({ completed: () => resolve(true) });
      setTimeout(() => reject(new Error(`${n}: completed çağrılmadı`)), 5000);
    }), name);
    const go = (q) => `go_${[...new TextEncoder().encode(q)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
    await call(go("?action=check-doc")).catch((e) => fail(String(e)));
    await page.waitForSelector("#view-denetim:not([hidden])", { timeout: 8000 }).catch(() => fail("şerit işlevi ?action=check-doc Denetim'i açmadı"));
    await call("kunye_son").catch((e) => fail(String(e)));
    await page.waitForSelector("#basket-section:not([hidden])", { timeout: 8000 }).catch(() => fail("Son kaynağı an: sepet boş"));
    await page.evaluate(() => (window.__doc.cursor = 0));
    await call("kunye_duzenle").catch((e) => fail(String(e)));
    await page.waitForFunction(() => /İmleç|Atıfı güncelle/.test(document.querySelector("#message")?.textContent + document.querySelector("#insert")?.textContent), null, { timeout: 8000 }).catch(() => fail("İmleçteki atıfı düzenle: ne düzenleme ne bildirim"));
    await call("vefeyat_ara").catch((e) => fail(String(e)));
    await page.waitForSelector("#view-vefeyat:not([hidden])", { timeout: 8000 }).catch(() => fail("Şahıs ara kısayolu Vefeyât'ı açmadı"));
    for (const name of ["set_prefix_v", go("?vefeyat=1&action=insert"), go("?action=bib")]) if (!(await page.evaluate((n) => typeof window[n] === "function", name))) fail(`${name} kayıtlı değil`);
    // Atıf kısayolu iki saniye içinde ikinci kez: Künye Komut.
    await call("kunye_atif").catch((e) => fail(String(e)));
    await call("kunye_atif").catch((e) => fail(String(e)));
    await page.waitForSelector("#komut:not([hidden])", { timeout: 8000 }).catch(() => fail("Atıf kısayolu iki kez: Künye Komut açılmadı"));
    await page.keyboard.press("Escape");
    if (!(await page.$eval("#komut", (e) => e.hidden))) fail("Esc Künye Komut'u kapatmadı");
  }

  console.log("smoke ok");
} finally {
  await browser.close();
  server.close();
}
