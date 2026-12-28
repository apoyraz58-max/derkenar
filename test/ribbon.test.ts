import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain JavaScript build script
import { GROUP_GAP, groupWidth, labelLines, ribbonBudget, ribbonWidth } from "../scripts/ribbon-fit.mjs";

const w = (label: string, controls: string[]) => groupWidth(label, controls.map((l) => ({ label: l }))) as number;

describe("ribbon model", () => {
  it("matches Künye's groups as Word drew them (screenshot: 413, 216, 164, 136 px)", () => {
    const model = [
      w("Atıf", ["Atıf Ekle/Düzenle", "Kaynakça Ekle/Düzenle", "Kısaltmalar Listesi", "Belge Tercihleri", "Güncelle", "Düz Metne Çevir"]),
      w("Kütüphane", ["Kütüphane", "Yeni Kaynak", "İçe Aktar", "Dışa Aktar"]),
      w("İSNAD", ["Belgeyi Denetle", "Kütüphaneyi Denetle"]),
      w("Veri ve yardım", ["Veri bilgisi", "Kullanım kılavuzu"]),
    ];
    [413, 216, 164, 136].forEach((px, i) => expect(Math.abs(model[i]! - px), `group ${i}`).toBeLessThanOrEqual(8));
  });

  it("tells the layouts Word drew whole from the ones it squeezed (the user's 1780 px ribbon)", () => {
    const budget = ribbonBudget(1780) as number;
    expect(1554 + 6 * GROUP_GAP).toBeLessThanOrEqual(budget + 10); // drawn whole
    expect(1693 + 6 * GROUP_GAP).toBeGreaterThan(budget); // squeezed
    expect(1624 + 7 * GROUP_GAP).toBeGreaterThan(budget); // squeezed
  });

  it("breaks large labels the way Word does", () => {
    expect(labelLines("Atıf Ekle/Düzenle")).toEqual(["Atıf Ekle/", "Düzenle"]);
    expect(labelLines("Kaynakça Ekle/Düzenle")).toEqual(["Kaynakça", "Ekle/Düzenle"]);
    expect(labelLines("Kütüphane")).toEqual(["Kütüphane"]);
  });
});

describe("one ribbon for Künye and Vefeyât", () => {
  const xml = readFileSync(new URL("../manifest/manifest.template.xml", import.meta.url), "utf8");
  const source = readFileSync(new URL("../vefeyat/manifest/manifest-uyumlu.template.xml", import.meta.url), "utf8");
  const ownTab = xml.slice(xml.indexOf("<CustomTab"), xml.indexOf("</CustomTab>"));
  const strings = new Map([...xml.matchAll(/<bt:String id="([^"]+)" DefaultValue="([^"]*)"\/>/g)].map((m) => [m[1]!, m[2]!]));
  /** Each group's label and the labels of its own controls (menu items left out). */
  const groups = [...ownTab.matchAll(/<Group id="[^"]+">\n\s*<Label resid="([^"]+)"\/>([\s\S]*?)<\/Group>/g)].map((g) => ({
    label: strings.get(g[1]!),
    controls: [...g[2]!.matchAll(/^ {16}<Control xsi:type="(\w+)" id="[^"]+">\n\s*<Label resid="([^"]+)"\/>/gm)].map((c) => ({ label: strings.get(c[2]!)!, menu: c[1] === "Menu" })),
  }));

  it("keeps every Vefeyât command (as a button or a menu item) and every setting function", () => {
    const tab = source.slice(source.indexOf("<CustomTab"), source.indexOf("</CustomTab>"));
    // Veri bilgisi, CSV seç and Kullanım kılavuzu are the add-in's shared Veri bilgisi and Kullanım kılavuzu.
    const shared = new Set(["Vefeyat.Info", "Vefeyat.Csv", "Vefeyat.Help"]);
    const ids = [...tab.matchAll(/<(?:Control xsi:type="\w+"|Item) id="(Vefeyat\.[^"]+)"/g)].map((m) => m[1]!).filter((id) => !shared.has(id));
    // These two setting menus live on as items of Diğer ayarlar ("Ad biçimi: Kısa ad").
    const flattened = new Set(["Vefeyat.S.nameForm", "Vefeyat.S.auditMode"]);
    for (const id of ids) if (!flattened.has(id)) expect(ownTab, id).toContain(`id="${id}"`);
    const functions = (s: string) => [...s.matchAll(/<FunctionName>(\w+)<\/FunctionName>/g)].map((m) => m[1]).sort();
    expect(functions(ownTab)).toEqual(functions(tab));
  });

  it("shows the settings that decide what goes into the text as menus of their own", () => {
    const prefs = groups.find((g) => g.label === "Tercihler")!;
    expect(prefs.controls.map((c) => c.label)).toEqual(["Atıf Tercihleri", "Tarih ekleme", "Kısaltma", "Tarih biçimi", "Diğer ayarlar"]);
    for (const id of ["Vefeyat.S.scope", "Vefeyat.S.prefix", "Vefeyat.S.dateForm"]) expect(ownTab).toMatch(new RegExp(`^ {16}<Control xsi:type="Menu" id="${id.replace(/\./g, "\\.")}">`, "m"));
  });

  it("has one Veri bilgisi, one Kullanım kılavuzu and one context menu", () => {
    const labels = groups.flatMap((g) => g.controls.map((c) => c.label));
    expect(labels.filter((l) => l === "Veri bilgisi")).toHaveLength(1);
    expect(labels.filter((l) => l === "Kullanım kılavuzu")).toHaveLength(1);
    expect(labels).not.toContain("CSV seç");
    expect([...xml.matchAll(/<OfficeMenu id="ContextMenuText">([\s\S]*?)<\/OfficeMenu>/g)][0]![1]!.match(/<Control xsi:type="Menu"/g)).toHaveLength(1);
    expect(xml).toContain('<Item id="Vefeyat.C.Insert">');
    expect(xml).toMatch(/<Item id="[^"]*Ctx\.Terms">/);
    expect(xml).toContain("taskpane.html?action=terms");
    // Word shows no add-in items on a footnote's own context menu: the two checks are on the ribbon as well.
    for (const id of ["Ctx.Terms", "Ctx.Titles", "Checks.Terms", "Checks.Titles", "CheckLib"]) expect(xml).toContain(`<Item id="Derkenar.${id}">`);
    expect(xml).toContain("taskpane.html?action=titles");
  });

  it("fits the ribbon of the user's screen without Word squeezing it", () => {
    expect(groups.map((g) => g.label)).toEqual(["Atıf ve İSNAD", "Kütüphane", "Vefeyât", "Tercihler", "Teslim", "Veri ve yardım"]);
    expect(ribbonWidth(groups)).toBeLessThanOrEqual(ribbonBudget(1780));
    for (const g of groups) expect(g.controls.length, g.label).toBeLessThanOrEqual(6);
  });

  it("keeps menus within sixteen items", () => {
    for (const menu of ownTab.matchAll(/^( {16})<Control xsi:type="Menu"[\s\S]*?^\1<\/Control>/gm)) expect((menu[0].match(/<Item id=/g) ?? []).length).toBeLessThanOrEqual(16);
  });
});
