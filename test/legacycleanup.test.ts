import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { payload, redundant, safePackage } from "../src/core/legacycleanup.js";
import { LIBRARY_NS, packLibrary, unpackLibrary } from "../src/core/librarycopy.js";
import { emptyItem } from "../src/core/zotero.js";

const local = {
  owner: "mine",
  items: [{ ...emptyItem("book"), key: "A" }],
  collections: [{ key: "c", name: "one" }],
  searches: [],
  tagColors: [],
};
const xml = packLibrary({ ...local, owner: undefined });
const copy = unpackLibrary(xml)!;
const id = "{11111111-1111-1111-1111-111111111111}";
const files: Record<string, string> = {
  "[Content_Types].xml":
    '<Types><Override ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>',
  "word/_rels/document.xml.rels":
    '<Relationships><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXml" Target="../customXml/item7.xml"/></Relationships>',
  "word/document.xml": "<document/>",
  "word/footnotes.xml": "<notes>DERKENAR:C:one ADDIN ZOTERO_ITEM</notes>",
  "customXml/item1.xml": "<other/>",
  "customXml/item7.xml": xml,
  "customXml/_rels/item7.xml.rels":
    '<Relationships><Relationship Target="itemProps7.xml" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/customXmlProps"/></Relationships>',
  "customXml/itemProps7.xml": `<ds:datastoreItem ds:itemID="${id}"><ds:schemaRef ds:uri="${LIBRARY_NS}"/></ds:datastoreItem>`,
};
function check(extra: Record<string, string> = {}, guid = id) {
  const bytes = zipSync(Object.fromEntries(Object.entries({ ...files, ...extra }).map(([k, v]) => [k, strToU8(v)])));
  try {
    return safePackage(bytes, guid, payload(xml)!);
  } catch {
    return false;
  }
}

describe("automatic removal of an exact duplicate", () => {
  it("accepts ownerless legacy data only when records are identical", () => {
    expect(redundant(copy, local)).toBe(true);
    expect(redundant({ ...copy, owner: "other" }, local)).toBe(false);
    expect(redundant(copy, { ...local, items: [] })).toBe(false);
    expect(redundant(copy, { ...local, items: [{ ...local.items[0]!, fields: { title: "changed" } }] })).toBe(false);
    expect(redundant(copy, { ...local, collections: [] })).toBe(false);
    expect(redundant({ ...copy, items: [...copy.items, ...copy.items] }, local)).toBe(false);
  });
  it("leaves unrelated XML alone and requires the right part ID, version and payload", () => {
    expect(check()).toBe(true);
    expect(check({}, id.replace("1111", "1122"))).toBe(false);
    expect(check({ "customXml/item7.xml": xml.replace('v="1"', 'v="2"') })).toBe(false);
    expect(check({ "customXml/item7.xml": xml.replace("H4s", "AAA") })).toBe(false);
    expect(check({ "customXml/item7.xml": xml + "<other/>" })).toBe(false);
    expect(check({ "customXml/item8.xml": xml })).toBe(false);
    expect(check({ "customXml/_rels/item7.xml.rels": "" })).toBe(false);
  });
  it.each([
    ["word/settings.xml", "<w:documentProtection/>"],
    ["word/settings.xml", "<w:trackRevisions/>"],
    ["word/header1.xml", "<w:dataBinding/>"],
    ["word/footnotes.xml", id],
    ["_xmlsignatures/sig1.xml", "signature"],
    ["word/vbaProject.bin", "macro"],
  ])("skips unsafe package %s %s", (name, value) => {
    expect(check({ [name]: value })).toBe(false);
  });
});
