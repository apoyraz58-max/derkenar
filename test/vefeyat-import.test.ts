import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { IMPORTED_KEY, importSummary, mergeOldSettings, oldVefeyatSettings, webExtensionSettings } from "../src/core/vefeyat-import.js";

// A webextension part the way Word writes it into a .docx (synthetic data).
const part = (id: string, props: Record<string, unknown>) =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<we:webextension xmlns:we="http://schemas.microsoft.com/office/webextensions/webextension/2010/11" id="{52A1B3C4-0000-4000-8000-000000000001}"><we:reference id="${id}" version="0.4.300.0" store="\\\\localhost\\vefeyat" storeType="Filesystem"/><we:alternateReferences/><we:properties>${Object.entries(props)
    .map(([k, v]) => `<we:property name="${k}" value="${JSON.stringify(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;")}"/>`)
    .join("")}</we:properties><we:bindings/><we:snapshot xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"/></we:webextension>`;

const persons = JSON.stringify([{ shortName: "Deneme Kişi", fullName: "Deneme Kişi", date: "(1900-1950)" }]);
const spellings = JSON.stringify({ "gazali": "Gazzâlî" });

describe("eski Vefeyât verisi", () => {
  it("reads only the Vefeyât add-in's part (braces and case in its id do not matter)", () => {
    expect(webExtensionSettings(part("{6F3C2A4E-8B1D-4C7A-9E52-0D9A7B3E5F21}", { "vefeyat.prefix": "v" }))).toEqual({ "vefeyat.prefix": "v" });
    expect(webExtensionSettings(part("8b2e4f17-3a9c-4d65-b0e1-7c54d29a6f38", { "vefeyat.prefix": "v" }))).toBeNull();
  });

  it("finds Vefeyât's settings in a .docx and leaves others out", () => {
    const docx = zipSync({
      "word/document.xml": strToU8("<w:document/>"),
      "word/webextensions/webextension1.xml": strToU8(part("8b2e4f17-3a9c-4d65-b0e1-7c54d29a6f38", { "derkenar.x": 1 })),
      "word/webextensions/webextension2.xml": strToU8(part("6f3c2a4e-8b1d-4c7a-9e52-0d9a7b3e5f21", { "vefeyat.persons": persons, "vefeyat.spellings": spellings, "vefeyat.prefix": "ö", "Office.AutoShowTaskpaneWithDocument": true })),
    });
    expect(oldVefeyatSettings(docx)).toEqual({ "vefeyat.persons": persons, "vefeyat.spellings": spellings, "vefeyat.prefix": "ö" });
    expect(oldVefeyatSettings(zipSync({ "word/document.xml": strToU8("<w:document/>") }))).toBeNull();
    expect(oldVefeyatSettings(new Uint8Array([1, 2, 3]))).toBeNull();
  });

  it("joins lists and maps with what Künye already has; Künye's own settings win", () => {
    const current: Record<string, unknown> = {
      "vefeyat.persons": JSON.stringify([{ shortName: "Başka Kişi", fullName: "Başka Kişi", date: "(1800-1850)" }]),
      "vefeyat.spellings": JSON.stringify({ gazali: "Gazâlî" }),
      "vefeyat.prefix": "v",
    };
    const taken = mergeOldSettings({ "vefeyat.persons": persons, "vefeyat.spellings": JSON.stringify({ gazali: "Gazzâlî", razi: "Râzî" }), "vefeyat.prefix": "ö", "vefeyat.scope": "all" }, (k) => current[k]);
    expect(JSON.parse(taken["vefeyat.persons"] as string)).toHaveLength(2);
    expect(JSON.parse(taken["vefeyat.spellings"] as string)).toEqual({ gazali: "Gazâlî", razi: "Râzî" });
    expect(taken).not.toHaveProperty("vefeyat.prefix");
    expect(taken["vefeyat.scope"]).toBe("all");
    expect(mergeOldSettings({ "vefeyat.persons": persons }, () => persons)).toEqual({});
    expect(importSummary(taken, (k) => current[k])).toBe("Eski Vefeyât eklentisinin bu belgedeki verileri alındı: 1 kendi şahsınız, 1 yazım tercihi, 1 ayar.");
    expect(IMPORTED_KEY).toBe("vefeyat.imported");
  });
});
