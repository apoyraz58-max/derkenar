import { strToU8, zipSync } from "fflate";
import { FAKE } from "./fakeword.mjs";

// Each pane shares the real IndexedDB but has its own synthetic Word document.
export async function checkCleanup(context, base, xml) {
  const id = "{11111111-1111-1111-1111-111111111111}";
  const parts = [
    { id, xml },
    { id: "other", xml: "<unrelated/>" },
  ];
  const bytes = Array.from(
    zipSync({
      "[Content_Types].xml": strToU8(
        '<Types><Override ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
      ),
      "word/_rels/document.xml.rels": strToU8(
        '<Relationships><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXml" Target="../customXml/item1.xml"/></Relationships>',
      ),
      "word/document.xml": strToU8("<document>Text</document>"),
      "word/footnotes.xml": strToU8("<notes>DERKENAR:C:one ADDIN ZOTERO_ITEM</notes>"),
      "customXml/item1.xml": strToU8(xml),
      "customXml/_rels/item1.xml.rels": strToU8(
        '<Relationships><Relationship Target="itemProps1.xml" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXmlProps"/></Relationships>',
      ),
      "customXml/itemProps1.xml": strToU8(
        `<ds:datastoreItem ds:itemID="${id}" xmlns:ds="http://schemas.openxmlformats.org/officeDocument/2006/customXml"><ds:schemaRef ds:uri="https://apoyraz58-max.github.io/derkenar/library"/></ds:datastoreItem>`,
      ),
      "customXml/item2.xml": strToU8(parts[1].xml),
    }),
  );
  const page = await context.newPage();
  try {
    await page.route("https://appsforoffice.microsoft.com/**", (r) => r.fulfill({ contentType: "text/javascript", body: FAKE }));
    await page.addInitScript((p) => sessionStorage.setItem("__xml", JSON.stringify(p)), parts);
    await page.goto(base + "taskpane.html?action=insert");
    await page.waitForSelector("#summary:has-text('3 kaynak')");
    await page.evaluate((bytes) => {
      Office.DocumentMode = { ReadWrite: "readWrite" };
      Office.context.document.mode = Office.DocumentMode.ReadWrite;
      Office.FileType = { Compressed: "compressed" };
      Office.context.document.getFileAsync = (_, opts, cb) =>
        cb({
          status: "succeeded",
          value: {
            size: bytes.length,
            sliceCount: 1,
            getSliceAsync: (i, k) => k({ status: "succeeded", value: { data: bytes } }),
            closeAsync: (k) => k(),
          },
        });
      window.__doc.flow.push(
        { text: "Tez metni" },
        { fn: { text: "Dipnot", controls: [], fields: [{ code: "ADDIN ZOTERO_ITEM", text: "Atıf" }] } },
      );
    }, bytes);
    const before = await page.evaluate(() => window.__text());
    await page.waitForFunction(() => JSON.parse(sessionStorage.getItem("__xml")).length === 1, null, { timeout: 30000 });
    const [after, remaining] = await page.evaluate(() => [window.__text(), sessionStorage.getItem("__xml")]);
    if (!before.includes("Dipnot") || before !== after || remaining !== JSON.stringify(parts.slice(1)))
      throw Error("legacy cleanup changed another part");
    console.log("Otomatik yedek temizliği ve diğer XML parçası doğrulandı");
  } finally {
    await page.close();
  }
}
