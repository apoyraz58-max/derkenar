import { readFile } from "node:fs/promises";
import { FAKE } from "./fakeword.mjs";
// Conversion only produces a separate DOCX. No change to the original or library.
export async function smokeForeign(browser, base, fail) {
  const { zipSync, unzipSync, strToU8, strFromU8 } = await import("fflate");
  const d = await browser.newPage({ acceptDownloads: true });
  await d.route("https://appsforoffice.microsoft.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: FAKE }));
  await d.goto(base + "taskpane.html?action=insert");
  await d.waitForSelector("#summary:has-text('kaynak')");
  // These steps check the choice that rewrites the footnotes; tez-tasima-smoke.mjs checks the default.
  await d.evaluate(() => (document.getElementById("foreign-keep").checked = false));
  const field = (loc) => {
    const text = "Eski metin " + loc;
    const citationItems = [
      {
        id: 1,
        uris: ["http://zotero.org/users/1/items/ZOTKEY01"],
        itemData: {
          id: 1,
          type: "book",
          title: "Zoteroda Eklenmiş Kitap",
          author: [{ family: "Ekinci", given: "Selim" }],
          issued: { "date-parts": [["2011"]] },
          publisher: "Dergâh Yayınları",
          "publisher-place": "İstanbul",
        },
        locator: String(loc),
        label: "page",
      },
    ];
    if (loc === 1509)
      citationItems.push({
        id: 2,
        uris: ["http://zotero.org/users/1/items/ZOTKEY02"],
        itemData: { id: 2, type: "book", title: "İkinci deneme kaydı", author: [{ family: "Deneme" }] },
        locator: "2/45",
        prefix: "bk.",
        suffix: "vd.",
        label: "page",
      });
    return {
      text,
      code:
        "ADDIN ZOTERO_ITEM CSL_CITATION " +
        JSON.stringify({ citationID: "z" + loc, properties: { plainCitation: text, noteIndex: 1 }, citationItems }),
    };
  };
  const w = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
  const runs = (code, text) =>
    '<w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText>' +
    code.slice(0, 16) +
    "</w:instrText></w:r><w:r><w:instrText>" +
    code.slice(16) +
    '</w:instrText></w:r><w:r><w:fldChar w:fldCharType="separate"/></w:r><w:r><w:t>' +
    text +
    '</w:t></w:r><w:r><w:fldChar w:fldCharType="end"/></w:r>';
  const ids = [10, 11, 12];
  const order = [11, 10, 12];
  const pack = (bad) =>
    zipSync({
      "[Content_Types].xml": strToU8(
        '<Types><Override ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
      ),
      "word/webextensions/webextension1.xml": strToU8(
        '<we:webextension xmlns:we="http://schemas.microsoft.com/office/webextensions/webextension/2010/11"><we:reference id="8b2e4f17-3a9c-4d65-b0e1-7c54d29a6f38"/><we:properties/></we:webextension>',
      ),
      "word/document.xml": strToU8(
        "<w:document " +
          w +
          "><w:body><w:p><w:r><w:t>Ana metin</w:t></w:r>" +
          order.map((i) => '<w:r><w:footnoteReference w:id="' + i + '"/></w:r>').join("") +
          "</w:p><w:p>" +
          runs('ADDIN ZOTERO_BIBL {"custom":[],"omitted":[],"uncited":[]} CSL_BIBLIOGRAPHY', "Eski kaynakça") +
          "</w:p></w:body></w:document>",
      ),
      "word/footnotes.xml": strToU8(
        "<w:footnotes " +
          w +
          ">" +
          ids
            .map(
              (i) =>
                '<w:footnote w:id="' +
                i +
                '"><w:p><w:r><w:t>Not </w:t></w:r>' +
                runs(
                  bad === true && i === 11 ? field(i).code.replace('"citationItems":[', '"citationItems":[{},') : field(i).code,
                  i === 12 ? "Elle yazıldı" : field(i).text,
                ) +
                "</w:p></w:footnote>",
            )
            .join("") +
          "</w:footnotes>",
      ),
    });
  const install = (fields) =>
    d.evaluate((f) => {
      window.__doc.flow.push(
        { fn: { controls: [], text: "", fields: f } },
        { field: { code: 'ADDIN ZOTERO_BIBL {"custom":[],"omitted":[],"uncited":[]} CSL_BIBLIOGRAPHY', text: "Kaynakça" } },
      );
      Office.FileType = { Compressed: "compressed" };
      Office.context.document.getFileAsync = (_, opts, cb) =>
        cb({
          status: "succeeded",
          value: {
            size: window.bytes.length + (window.truncated ? 1 : 0),
            sliceCount: 1,
            getSliceAsync: (i, k) => k({ status: "succeeded", value: { data: window.bytes } }),
            closeAsync: (k) => k(),
          },
        });
    }, fields);
  await install(order.map(field));
  await d.click("#tab-belge");
  const preview = async (bad) => {
    const files = unzipSync(pack(bad));
    if (bad === "protected")
      files["word/settings.xml"] = strToU8("<w:settings " + w + '><w:documentProtection w:enforcement="1"/></w:settings>');
    if (bad === "missing") delete files["word/webextensions/webextension1.xml"];
    if (bad === "stale")
      files["word/footnotes.xml"] = strToU8(strFromU8(files["word/footnotes.xml"]).replace('"locator":"10"', '"locator":"999"'));
    if (bad === "section")
      files["word/document.xml"] = strToU8(
        strFromU8(files["word/document.xml"]).replace("</w:p><w:p>", "</w:p><w:p><w:pPr><w:sectPr/></w:pPr>"),
      );
    await d.evaluate((bytes) => (window.bytes = bytes), Array.from(zipSync(files)));
    await d.click("#foreign-convert");
    await d.waitForSelector("#busy[hidden]", { state: "attached" });
    if (!(await d.isVisible("#foreign-report"))) fail("conversion: " + (await d.textContent("#message")));
  };
  await d.evaluate(
    (bytes) => {
      window.bytes = bytes;
      window.truncated = true;
    },
    Array.from(pack(false)),
  );
  await d.click("#foreign-convert");
  await d.waitForSelector("#message:has-text('dosyanın tamamını veremedi')");
  if (await d.getAttribute("#foreign-download", "href")) fail("partial file accepted");
  await d.evaluate(() => (window.truncated = false));
  const legacy = unzipSync(pack(false));
  legacy["customXml/item7.xml"] = strToU8('<derkenar xmlns="https://apoyraz58-max.github.io/derkenar/library" v="1">test</derkenar>');
  await d.evaluate((bytes) => (window.bytes = bytes), Array.from(zipSync(legacy)));
  await d.click("#foreign-convert");
  await d.waitForSelector("#message:has-text('eski bir kütüphane yedeği')");
  if (await d.getAttribute("#foreign-download", "href")) fail("library copied to converted document");
  const broken = field(11).code.replace('"citationItems":[', '"citationItems":[{},');
  await d.evaluate((code) => (window.__doc.flow[0].fn.fields[0].code = code), broken);
  await preview(true);
  if ((await d.isVisible("#foreign-download")) || !(await d.textContent("#foreign-report")).includes("Dipnot 1"))
    fail("partial cluster accepted");
  await d.locator("#foreign-report button", { hasText: "Word’de alana git" }).first().click();
  await d.waitForFunction(() => !!window.__doc.fieldSel);
  const [reportFile] = await Promise.all([d.waitForEvent("download"), d.click("#foreign-export")]);
  if (!(await readFile(await reportFile.path(), "utf8")).includes("Dipnot 1")) fail("missing report detail");
  await d.click("#foreign-actions summary");
  await d.click("#foreign-partial");
  await d.waitForSelector("#busy[hidden]", { state: "attached" });
  if (!(await d.isVisible("#foreign-warning")) || !(await d.isVisible("#foreign-download")))
    fail("partial: " + (await d.textContent("#message")) + " " + (await d.textContent("#foreign-report")));
  const [partial] = await Promise.all([d.waitForEvent("download"), d.click("#foreign-download")]);
  const kept = unzipSync(await readFile(await partial.path()));
  const keptNotes = strFromU8(kept["word/footnotes.xml"]);
  if (
    !partial.suggestedFilename().includes("kismi") ||
    !keptNotes.includes(runs(broken, field(11).text)) ||
    (keptNotes.match(/DERKENAR:C:/g) ?? []).length !== 2 ||
    !strFromU8(kept["word/document.xml"])
      .replace(/<[^>]*>/g, "")
      .includes("ZOTERO_BIBL")
  )
    fail("skipped note or bibliography lost");
  await d.evaluate((code) => (window.__doc.flow[0].fn.fields[0].code = code), field(11).code);
  await preview(false);
  if (!(await d.isVisible("#foreign-download"))) fail(await d.textContent("#foreign-report"));
  await d.click("#foreign-cancel");
  if (await d.getAttribute("#foreign-download", "href")) fail("cancel retained copy");
  for (const issue of ["protected", "missing", "stale", "section"]) {
    await preview(issue);
    if (await d.getAttribute("#foreign-download", "href")) fail("unsafe copy offered: " + issue);
    if (issue !== "section" && (await d.$("#foreign-partial"))) fail("unsafe partial offered: " + issue);
  }
  // A long thesis with the first two note references in a different order from storage.
  for (let id = 13; id < 1510; id++) {
    ids.push(id);
    order.push(id);
  }
  await d.evaluate((fields) => (window.__doc.flow[0].fn.fields = fields), order.map(field));
  const start = Date.now();
  await preview(false);
  if (!(await d.isVisible("#foreign-download"))) fail((await d.textContent("#foreign-report")).slice(0, 400));
  const [download] = await Promise.all([d.waitForEvent("download"), d.click("#foreign-download")]);
  const copy = unzipSync(await readFile(await download.path()));
  const notesXml = strFromU8(copy["word/footnotes.xml"]);
  const visible = notesXml.replace(/<[^>]*>/g, "");
  if (
    !visible.includes("Selim Ekinci, Zoteroda Eklenmiş Kitap (İstanbul: Dergâh Yayınları, 2011), 11.") ||
    !visible.includes("Not Ekinci, Zoteroda Eklenmiş Kitap, 10.") ||
    !visible.includes("Not Elle yazıldı") ||
    (notesXml.match(/DERKENAR:C:/g) ?? []).length !== 1500
  )
    fail("conversion: " + visible.slice(0, 250));
  const ext = strFromU8(copy["word/webextensions/webextension1.xml"]);
  const state = await d.evaluate(
    (x) =>
      JSON.parse(
        JSON.parse(new DOMParser().parseFromString(x, "application/xml").getElementsByTagNameNS("*", "property")[0].getAttribute("value")),
      ),
    ext,
  );
  if (
    Object.keys(state.citations).length !== 1500 ||
    Object.keys(state.items).length !== 2 ||
    Object.values(state.citations).some((c, i) => c.items[0].id !== "ZOTKEY01" || c.items[0].locator !== String(order[i]))
  )
    fail("bad refs");
  const last = Object.values(state.citations).at(-1).items;
  if (
    last.length !== 2 ||
    last[1].id !== "ZOTKEY02" ||
    last[1].volume !== "2" ||
    last[1].locator !== "45" ||
    last[1].prefix !== "bk." ||
    last[1].suffix !== "vd." ||
    !visible.includes("İkinci deneme kaydı")
  )
    fail("multi-source note");
  const main = strFromU8(copy["word/document.xml"]);
  if (!main.includes("Ana metin") || !main.includes("DERKENAR:BIB") || !main.includes("Ekinci")) fail("bibliography conversion");
  if (!(await d.evaluate(() => window.__doc.flow[0].fn.fields.length === 1500 && !window.__doc.settings.derkenar?.includes("ZOTKEY01"))))
    fail("original changed");
  console.log("Kopya doğrulandı (taklit Word, 1500 dipnot, 1501 kullanım), ms", Date.now() - start);
  // A mixed document with an existing control before the first imported
  // citation, nonstandard part name, proofing marks and a missing itemData.
  const oldId = Object.keys(state.citations)[0];
  const snapshot = { ...state, citations: { [oldId]: state.citations[oldId] }, rendered: { [oldId]: state.rendered[oldId] } };
  await d.evaluate((json) => sessionStorage.setItem("__settings", JSON.stringify({ derkenar: json })), JSON.stringify(snapshot));
  await d.reload();
  await d.waitForSelector("#summary:has-text('kaynak')");
  // These steps check the choice that rewrites the footnotes; tez-tasima-smoke.mjs checks the default.
  await d.evaluate(() => (document.getElementById("foreign-keep").checked = false));
  ids.length = order.length = 3;
  const incomplete = field(10);
  const payload = JSON.parse(incomplete.code.slice(incomplete.code.indexOf("{")));
  delete payload.citationItems[0].itemData;
  incomplete.code = "ADDIN ZOTERO_ITEM CSL_CITATION " + JSON.stringify(payload);
  await install([field(11), incomplete, field(12)]);
  const files = unzipSync(pack(false));
  const part = "word/custom-part.xml";
  files["[Content_Types].xml"] = strToU8(
    strFromU8(files["[Content_Types].xml"]).replace(
      "</Types>",
      '<Override ContentType="application/vnd.ms-office.webextension+xml" PartName="/' + part + '"/></Types>',
    ),
  );
  files[part] = strToU8(
    strFromU8(files["word/webextensions/webextension1.xml"]).replace(
      "<we:properties/>",
      '<we:properties><we:property name="derkenar" value="' +
        JSON.stringify(JSON.stringify(snapshot)).replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll('"', "&quot;") +
        '"/></we:properties>',
    ),
  );
  delete files["word/webextensions/webextension1.xml"];
  const cc =
    '<w:sdt><w:sdtPr><w:tag w:val="DERKENAR:C:' +
    oldId +
    '"/></w:sdtPr><w:sdtContent><w:r><w:t>Korunan atıf</w:t></w:r></w:sdtContent></w:sdt>';
  files["word/footnotes.xml"] = strToU8(
    strFromU8(files["word/footnotes.xml"])
      .replace(runs(field(10).code, field(10).text), runs(incomplete.code, incomplete.text))
      .replace('<w:footnote w:id="11"><w:p>', '<w:footnote w:id="11"><w:p>' + cc),
  );
  files["word/document.xml"] = strToU8(
    strFromU8(files["word/document.xml"]).replace(
      "<w:r><w:t>Eski kaynakça</w:t></w:r>",
      '<w:proofErr w:type="spellStart"/><w:r><w:t>Eski kaynakça</w:t></w:r><w:proofErr w:type="spellEnd"/>',
    ),
  );
  await d.click("#tab-belge");
  const inspect = async () => {
    await d.evaluate((bytes) => (window.bytes = bytes), Array.from(zipSync(files)));
    await d.click("#foreign-convert");
    await d.waitForSelector("#busy[hidden]", { state: "attached" });
  };
  await inspect();
  const report = await d.textContent("#foreign-report");
  if (
    !(await d.isVisible("#foreign-download")) ||
    !report.includes("aynı kaynağın diğer atfından") ||
    !report.includes("Aynen korunan Künye atfı — 1")
  )
    fail("mixed: " + report + " " + (await d.textContent("#message")));
  const [mixed] = await Promise.all([d.waitForEvent("download"), d.click("#foreign-download")]);
  const converted = unzipSync(await readFile(await mixed.path()));
  const notes = strFromU8(converted["word/footnotes.xml"]);
  if (
    !notes.includes("Korunan atıf") ||
    !notes.includes(oldId) ||
    (notes.match(/DERKENAR:C:/g) ?? []).length !== 4 ||
    !strFromU8(converted[part]).includes(oldId)
  )
    fail("mixed citation disappeared");
  files["word/footnotes.xml"] = strToU8(strFromU8(files["word/footnotes.xml"]).replace(cc, cc + cc));
  await inspect();
  if ((await d.getAttribute("#foreign-download", "href")) || !(await d.textContent("#foreign-report")).includes("tekrarlı"))
    fail("duplicate mixed ID accepted");
  console.log("Karma belge ve korunan atıf doğrulandı");
  await d.evaluate(() => document.querySelector("#import-doc").click());
  await d.waitForSelector("#message:has-text('kütüphaneye alındı')");
  const unknown = incomplete.code.replace("ZOTKEY01", "ZZZZ9999");
  files["word/footnotes.xml"] = strToU8(
    strFromU8(files["word/footnotes.xml"])
      .replace(cc + cc, cc)
      .replace(runs(incomplete.code, incomplete.text), runs(unknown, incomplete.text)),
  );
  await d.evaluate((code) => (window.__doc.flow[0].fn.fields[1].code = code), unknown);
  await inspect();
  await d.fill('#foreign-report input[type="search"]', "İkinci deneme");
  await d.locator("#foreign-report button", { hasText: "İkinci deneme kaydı" }).first().click();
  if (await d.getAttribute("#foreign-download", "href")) fail("selection without confirmation");
  await d.click("#foreign-match");
  await d.waitForSelector("#busy[hidden]", { state: "attached" });
  if (!(await d.isVisible("#foreign-download")))
    fail("manual match: " + (await d.textContent("#message")) + " " + (await d.textContent("#foreign-report")));
  const [manual] = await Promise.all([d.waitForEvent("download"), d.click("#foreign-download")]);
  const matched = unzipSync(await readFile(await manual.path()));
  const matchedState = await d.evaluate(
    (x) =>
      JSON.parse(
        JSON.parse(new DOMParser().parseFromString(x, "application/xml").getElementsByTagNameNS("*", "property")[0].getAttribute("value")),
      ),
    strFromU8(matched[part]),
  );
  if (!Object.values(matchedState.citations).some((c) => c.items[0].id === "ZOTKEY02" && c.items[0].locator === "10"))
    fail("manual match lost");
  console.log("Alana gitme, rapor, kısmi kopya ve elle eşleştirme doğrulandı");
  await d.close();
}
