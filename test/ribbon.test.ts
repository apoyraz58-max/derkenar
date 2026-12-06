import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
// @ts-expect-error plain JavaScript build script
import { fitRibbon, groupWidth, labelLines } from "../scripts/ribbon-fit.mjs";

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

  it("breaks large labels the way Word does", () => {
    expect(labelLines("Atıf Ekle/Düzenle")).toEqual(["Atıf Ekle/", "Düzenle"]);
    expect(labelLines("Kaynakça Ekle/Düzenle")).toEqual(["Kaynakça", "Ekle/Düzenle"]);
    expect(labelLines("Kütüphane")).toEqual(["Kütüphane"]);
  });

  it("keeps the most important commands within the budget and hands an orphan menu to the group before", () => {
    const c = (id: string, priority: number, keep = false) => ({ id, label: `Komut ${id}`, priority, keep });
    const groups = [
      { id: "A", label: "A", commands: [c("a1", 9), c("a2", 8), c("a3", 7)] },
      { id: "B", label: "B", labelWithNext: "B ve C", commands: [c("b1", 6), c("b2", 1)] },
      { id: "C", label: "C", commands: [c("c1", 2), c("menu", 0, true)] },
    ];
    const fit = fitRibbon(groups, 330);
    expect(fit.width).toBeLessThanOrEqual(330);
    expect(fit.groups.flatMap((g: { commands: { id: string }[] }) => g.commands.map((x) => x.id))).toContain("menu");
    expect(fit.overflow.map((x: { id: string }) => x.id)).not.toContain("a1");
  });
});

describe("Vefeyât on the Künye ribbon", () => {
  const xml = readFileSync(new URL("../manifest/manifest.template.xml", import.meta.url), "utf8");
  const source = readFileSync(new URL("../vefeyat/manifest/manifest-uyumlu.template.xml", import.meta.url), "utf8");

  it("keeps every Vefeyât command (as a button or a menu item) and every setting function", () => {
    const tab = source.slice(source.indexOf("<CustomTab"), source.indexOf("</CustomTab>"));
    const ids = [...tab.matchAll(/<(?:Control xsi:type="\w+"|Item) id="(Vefeyat\.[^"]+)"/g)].map((m) => m[1]!).filter((id) => id !== "Vefeyat.Info");
    const ownTab = xml.slice(xml.indexOf("<CustomTab"), xml.indexOf("</CustomTab>"));
    const menus = new Set(["Vefeyat.More", "Vefeyat.Prefs", "Vefeyat.Index"].concat(ids.filter((id) => /^Vefeyat\.S\.\w+$/.test(id))));
    for (const id of ids) if (!menus.has(id)) expect(ownTab, id).toContain(`id="${id}"`);
    const functions = (s: string) => [...s.matchAll(/<FunctionName>(\w+)<\/FunctionName>/g)].map((m) => m[1]).sort();
    expect(functions(ownTab)).toEqual(functions(tab));
  });
});
