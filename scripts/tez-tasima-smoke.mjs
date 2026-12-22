// A thesis written with another citation program moves to Künye without a changed footnote
// (W1.10), in the fake Word: the copy is made, read back, opened again and written on.
// Part of `npm run smoke`. The thesis is synthetic.
import { readFile } from "node:fs/promises";
import { FAKE } from "./fakeword.mjs";

const NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
const plainOf = (xml) => xml.replace(/<w:instrText[^>]*>[^<]*<\/w:instrText>/g, "").replace(/<w:noBreakHyphen\/>/g, "‑").replace(/<[^>]*>/g, "").replace(/&lt;/g, "<").replace(/&quot;/g, '"').replace(/&amp;/g, "&");

export async function smokeTezTasima(browser, base, fail) {
  const { zipSync, unzipSync, strToU8, strFromU8 } = await import("fflate");
  const context = await browser.newContext({ viewport: { width: 380, height: 900 }, acceptDownloads: true });
  await context.route("https://appsforoffice.microsoft.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: FAKE }));
  const errs = [];
  const open = async (settings, flow) => {
    const p = await context.newPage();
    p.on("pageerror", (e) => errs.push(e.message));
    if (flow) await p.route("**/__flow.json", (r) => r.fulfill({ json: { flow } }));
    await p.goto(base + "taskpane.html?action=insert");
    await p.evaluate(([s, f]) => {
      if (s) sessionStorage.setItem("__settings", JSON.stringify({ derkenar: s }));
      if (f) sessionStorage.setItem("__flowUrl", "__flow.json");
    }, [settings, Boolean(flow)]);
    if (settings || flow) await p.reload();
    await p.waitForSelector("#summary:has-text('kaynak')");
    return p;
  };

  // Eserler. İhyâ'nın iki dipnotunda iki ayrı yayınevi; Atıfsız Eser yalnız kaynakçada.
  const uri = (key) => `http://zotero.org/users/1/items/${key}`;
  const book = (id, title, family, given, publisher, date) => ({ id, type: "book", title, author: [{ family, given }], issued: { "date-parts": [[date]] }, publisher, "publisher-place": "İstanbul" });
  const W = {
    IHYA0001: book(1, "Yapay İhyâ", "Örnekzâde", "Ali", "Birinci Yayınevi", 2005),
    IHYA0002: book(1, "Yapay İhyâ", "Örnekzâde", "Ali", "İkinci Yayınevi", 2005),
    MAKALE01: { id: 2, type: "article-journal", title: "Yapay Makale", author: [{ family: "Deneme", given: "Veli" }], "container-title": "Örnek Dergisi", volume: "3", issue: "2", page: "10-30", issued: { "date-parts": [[2010]] } },
    KITAP003: book(3, "Üçüncü Kitap", "Misal", "Can", "Beta Yayınları", 2011),
  };
  const code = (items, plain, extra = {}) =>
    "ADDIN ZOTERO_ITEM CSL_CITATION " +
    JSON.stringify({ citationID: plain, properties: { plainCitation: plain, noteIndex: 1, ...extra }, citationItems: items.map(([key, locator, more]) => ({ id: 1, uris: [uri(key.replace("IHYA0002", "IHYA0001"))], itemData: W[key], locator, label: "page", ...more })) });
  const run = (t, look = "") => `<w:r><w:rPr>${look}<w:rFonts w:cs="Traditional Arabic"/></w:rPr>${t.startsWith("<") ? t : `<w:t xml:space="preserve">${esc(t)}</w:t>`}</w:r>`;
  const I = "<w:i/>";
  const field = (c, result) =>
    `<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> ${esc(c)} </w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r>${result}<w:r><w:fldChar w:fldCharType="end"/></w:r>`;
  // Dipnotlar: [alan kodu, sonuç, önündeki yazı, ardındaki yazı]. Kullanıcının stili İSNAD'dan farklı.
  const N = [
    [code([["IHYA0001", "45"]], "Ali Örnekzâde, Yapay İhyâ, (Birinci Yayınevi, İstanbul, 2005), s. 45"), run("Ali Örnekzâde, ") + run("Yapay İhyâ", I) + run(", (Birinci Yayınevi, İstanbul, 2005), s. 45"), "Bu konuda bk. ", "; krş. ayrıca kendi notum."],
    [code([["MAKALE01", "12"]], "Veli Deneme, Yapay Makale, s. 12"), '<w:bookmarkStart w:id="5" w:name="_GoBack"/>' + run("Veli Deneme, ") + '<w:bookmarkEnd w:id="5"/>' + run("Yapay Makale", I) + "<w:proofErr w:type=\"spellStart\"/>" + run(", s. 12"), "", "."],
    [code([["IHYA0002", "50"]], "Örnekzâde, Yapay İhyâ, s. 50"), run("Örnekzâde, ") + "<w:r><w:lastRenderedPageBreak/><w:t>Yapay İhyâ</w:t></w:r>" + run(", s. 50"), "", "."],
    null,
    // Künye'nin yazacağıyla harfi harfine ve italiğiyle aynı olan dipnot.
    [code([["KITAP003", "7"]], "Can Misal, Üçüncü Kitap (İstanbul: Beta Yayınları, 2011), 7."), run("Can Misal, ") + run("Üçüncü Kitap", I) + run(" (İstanbul: Beta Yayınları, 2011), 7."), "", ""],
    [code([["MAKALE01", "15"], ["KITAP003", "9"]], "Deneme, s. 15; Misal, s. 9"), run("Deneme, s. 15; bunu elle değiştirdim & ") + "<w:r><w:noBreakHyphen/></w:r>" + run("Misal, s. 9"), "", "."],
  ];
  const hand = "Elle yazılmış açıklama dipnotu.";
  const notes = N.map((n, i) => `<w:footnote w:id="${i + 1}"><w:p><w:r><w:footnoteRef/></w:r>${n ? (n[2] ? run(n[2]) : "") + field(n[0], n[1]) + (n[3] ? run(n[3]) : "") : run(hand)}</w:p></w:footnote>`);
  const bibCode = (more = "") => `ADDIN ZOTERO_BIBL {"uncited":[${more}],"omitted":[],"custom":[]} CSL_BIBLIOGRAPHY`;
  const oldBib = ["DENEME Veli, Yapay Makale, Örnek Dergisi, 2010.", "MİSAL Can, Üçüncü Kitap, Beta, 2011.", "ÖRNEKZÂDE Ali, Yapay İhyâ, 2005.", "KAYIP Eser, Belgede Atfı Olmayan Kitap, 1999."];
  const link = field('HYPERLINK "https://example.org"', run("bağlantı"));
  const bibXml = (c) => {
    const [before, after] = field(c, "|").split("|");
    return oldBib.map((l, i) => `<w:p><w:pPr><w:ind w:left="720" w:hanging="720"/></w:pPr>${i === 0 ? before : ""}<w:r>${i === 2 ? "<w:lastRenderedPageBreak/>" : ""}<w:t xml:space="preserve">${l}</w:t></w:r>${i === 1 ? link : ""}${i === oldBib.length - 1 ? after : ""}</w:p>`).join("");
  };
  const bytes = (uncited) =>
    zipSync({
      "[Content_Types].xml": strToU8('<Types><Override ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'),
      "word/webextensions/webextension1.xml": strToU8('<we:webextension xmlns:we="http://schemas.microsoft.com/office/webextensions/webextension/2010/11"><we:reference id="8b2e4f17-3a9c-4d65-b0e1-7c54d29a6f38"/><we:properties/></we:webextension>'),
      "word/document.xml": strToU8(`<w:document ${NS}><w:body><w:p>${run("Tezin metni")}${N.map((_, i) => `<w:r><w:footnoteReference w:id="${i + 1}"/></w:r>`).join("")}</w:p>${bibXml(bibCode(uncited))}</w:body></w:document>`),
      "word/footnotes.xml": strToU8(`<w:footnotes ${NS}>${notes.join("")}</w:footnotes>`),
    });

  // Kütüphanede atıfsız eser: bir belgeden alınır, sonra tez açılır.
  const item = { key: "ATIFSIZ1", itemType: "book", fields: { title: "Atıfsız Eser", publisher: "Gama Yayınları", place: "Ankara", date: "2001" }, creators: [{ creatorType: "author", lastName: "Fazla", firstName: "Nuri" }], tags: [], collections: [], relations: [], notes: [], dateAdded: "2026-01-01T00:00:00Z", dateModified: "2026-01-01T00:00:00Z", source: "belge" };
  const seed = await open(JSON.stringify({ v: 1, style: "isnad-dipnotlu", locale: "tr-TR", items: { ATIFSIZ1: item }, citations: { s1: { items: [{ id: "ATIFSIZ1" }] } }, rendered: {} }));
  const convert = async (d, uncited) => {
    await d.evaluate(([b, codes, bib]) => {
      window.bytes = b;
      window.__doc.flow.splice(0, window.__doc.flow.length, { fn: { controls: [], text: "", fields: codes.map((c) => ({ code: c, text: "x" })) } }, { field: { code: bib, text: "Kaynakça" } });
      Office.FileType = { Compressed: "compressed" };
      Office.context.document.getFileAsync = (_, o, cb) => cb({ status: "succeeded", value: { size: window.bytes.length, sliceCount: 1, getSliceAsync: (i, k) => k({ status: "succeeded", value: { data: window.bytes } }), closeAsync: (k) => k() } });
    }, [Array.from(bytes(uncited)), N.filter(Boolean).map((n) => n[0]), bibCode(uncited)]);
    await d.evaluate(() => document.getElementById("tab-belge").click());
    await d.evaluate(() => document.getElementById("foreign-convert").click());
    await d.waitForSelector("#foreign-report:not([hidden])", { state: "attached" }).catch(async () => fail("tez taşıma: " + (await d.textContent("#message"))));
    await d.waitForSelector("#busy[hidden]", { state: "attached" });
    return d.textContent("#foreign-report");
  };
  const uncited = `["${uri("ATIFSIZ1")}"]`;
  const d = await open();
  if (!(await d.isChecked("#foreign-keep"))) fail("metni koruma açık başlamıyor");
  // Kütüphanede yokken kaynakçadan sessizce düşmez.
  let report = await convert(d, uncited);
  if (!report.includes("1 eserin künyesi belgede yok") || (await d.getAttribute("#foreign-download", "href"))) fail("atıfsız eser sessizce düştü: " + report);
  await seed.evaluate(() => document.getElementById("import-doc").click());
  await seed.waitForSelector("#message:has-text('kütüphaneye alındı')", { state: "attached" });
  await d.reload();
  await d.waitForSelector("#summary:has-text('kaynak')");
  report = await convert(d, uncited);
  if (!report.includes("2 farklı künyesi var") || !report.includes("İkinci Yayınevi") || (await d.getAttribute("#foreign-download", "href"))) fail("çelişen künye sorulmadı: " + report);
  if (await d.$("#foreign-partial")) fail("çelişen künye kısmi kopyayla geçilebiliyor");
  await d.locator(".foreign-conflict input").nth(1).check();
  await d.click("#foreign-match");
  await d.waitForSelector("#foreign-download[href]").catch(async () => fail("kopya: " + (await d.textContent("#message")) + (await d.textContent("#foreign-report"))));
  report = await d.textContent("#foreign-report");
  for (const s of ["Metni aynen kalan atıf — 5", "sıraya göre güncellenecek — 1", "Kaynakça — 4 eser", "KAYIP Eser", "Eski kaynakçada bulunamadı, yenisine girdi: Fazla, Atıfsız Eser", "Programla eklenmemiş dipnot — 1 (dokunulmadı): 4", "seçtiğiniz künye kullanıldı"])
    if (!report.includes(s)) fail(`rapor "${s}" demiyor: ${report}`);
  const [file] = await Promise.all([d.waitForEvent("download"), d.click("#foreign-download")]);
  const out = unzipSync(await readFile(await file.path()));

  // Tek bir dipnotun yazısı, italiği, yazı tipi değişmedi.
  const outNotes = strFromU8(out["word/footnotes.xml"]);
  const split = (xml) => xml.match(/<w:footnote [\s\S]*?<\/w:footnote>/g);
  const before = split(notes.join(""));
  const after = split(outNotes);
  const looks = (xml) => (xml.match(/<w:r>(?:(?!<\/w:r>).)*<w:(?:t|noBreakHyphen)\b(?:(?!<\/w:r>).)*<\/w:r>/gs) ?? []).join("");
  before.forEach((b, i) => {
    if (plainOf(b) !== plainOf(after[i])) fail(`dipnot ${i + 1} değişti: "${plainOf(b)}" → "${plainOf(after[i])}"`);
    if (looks(b) !== looks(after[i])) fail(`dipnot ${i + 1} biçimi değişti:\n${looks(b)}\n${looks(after[i])}`);
  });
  if (/ZOTERO_/.test(outNotes + strFromU8(out["word/document.xml"]))) fail("eski alan kaldı");
  if (!after[1].includes("_GoBack")) fail("yer imi kayboldu");
  const bibliography = plainOf(strFromU8(out["word/document.xml"]).split("DERKENAR:BIB")[1]);
  for (const s of ["Yapay İhyâ", "İkinci Yayınevi", "Yapay Makale", "Üçüncü Kitap", "Atıfsız Eser"]) if (!bibliography.includes(s)) fail(`kaynakçada "${s}" yok: ${bibliography}`);

  // Kopya açılır: yeni dipnot kısa biçimde, eski dipnotlar yerinde; nihai denetim de dokunmaz.
  const saved = await d.evaluate((x) => JSON.parse(new DOMParser().parseFromString(x, "application/xml").getElementsByTagNameNS("*", "property")[0].getAttribute("value")), strFromU8(out["word/webextensions/webextension1.xml"]));
  const flow = after.map((n) => {
    const id = /w:tag w:val="([^"]+)"/.exec(n)?.[1];
    return id ? { fn: [{ tag: id, text: plainOf(/<w:sdtContent>([\s\S]*)<\/w:sdtContent>/.exec(n)[1]) }] } : { fn: [] };
  });
  const c = await open(saved, flow);
  const texts = () => c.evaluate(() => window.__notes());
  const kept = await texts();
  await c.evaluate(() => (window.__doc.cursor = window.__doc.flow.length));
  await c.keyboard.press("Control+k");
  await c.waitForSelector("#komut:not([hidden])");
  await c.fill("#komut-q", "yapay ihya 99");
  await c.waitForSelector('#komut-list [aria-selected="true"]:has-text("Yapay İhyâ")');
  await c.press("#komut-q", "Enter");
  await c.waitForFunction((n) => window.__notes().length === n + 1, kept.length).catch(async () => fail("kopyada yeni atıf: " + (await c.textContent("#message"))));
  await c.waitForFunction(() => window.__notes().at(-1).trim() === "Örnekzâde, Yapay İhyâ, 99.").catch(async () => fail("yeni dipnot kısa değil: " + (await texts()).at(-1)));
  const same = async (what) => {
    const now = (await texts()).slice(0, kept.length);
    if (now.join("\n") !== kept.join("\n")) fail(`${what} eski dipnotu değiştirdi:\n${now.join("\n")}`);
  };
  await same("yeni atıf");
  await c.click("#tab-belge");
  await c.evaluate(() => document.getElementById("refresh").click());
  await c.waitForFunction(() => document.getElementById("refresh-stat").textContent.includes("Nihai denetim"));
  await same("nihai denetim");

  // İşaret kaldırılırsa Künye biçimiyle yazılır (eski davranış).
  await d.uncheck("#foreign-keep");
  if (await d.getAttribute("#foreign-download", "href")) fail("seçenek değişince eski kopya kaldı");
  if (errs.length) fail("tez taşıma: " + errs.join("; "));
  await context.close();
  console.log("Tez taşıma: dipnot yazısı ve biçimi aynen, kaynakça 4 eser, yeni dipnot kısa, nihai denetim dokunmadı (taklit Word)");
}
