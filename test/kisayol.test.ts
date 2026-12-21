// Klavye kısayolu manifesti (W1.04 prototipi): scripts/kisayol-manifest.mjs, src/addin/kisayol.ts,
// manifest/shortcuts.json. Word'de denenmedi; bu test yalnız dosyaların tutarlılığını denetler.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { goName as goNameBuild, paneQueries, shortcutManifest } from "../scripts/kisayol-manifest.mjs";
import { RIBBON_QUERIES, SHORTCUT_ACTIONS, goName } from "../src/addin/kisayol.js";

const template = readFileSync(new URL("../manifest/manifest.template.xml", import.meta.url), "utf8");
const shortcuts = JSON.parse(readFileSync(new URL("../manifest/shortcuts.json", import.meta.url), "utf8")) as {
  actions: { id: string; type: string; name: string }[];
  shortcuts: { action: string; key: { default: string; mac: string } }[];
};
const vefeyat = JSON.parse(readFileSync(new URL("../vefeyat/manifest/shortcuts.json", import.meta.url), "utf8")) as typeof shortcuts;

/** Word'ün Windows'ta Alt+Shift ile kullandığı harfler (Microsoft'un Word kısayol listesi). */
const WORD_ALT_SHIFT = new Set([..."ACDEFIKLMNOPRTX"]);

describe("kısayol manifesti (W1.04 prototipi)", () => {
  const out = shortcutManifest(template);

  it("şeritteki her bölme adresi bölmede kayıtlı bir işleve çevrilir", () => {
    expect(new Set(paneQueries(template).values())).toEqual(new Set(RIBBON_QUERIES));
    const names = RIBBON_QUERIES.map(goName);
    expect(new Set(names).size).toBe(names.length);
    for (const q of RIBBON_QUERIES) expect(goNameBuild(q)).toBe(goName(q));
    for (const n of names) expect(n).toMatch(/^[A-Za-z_][A-Za-z0-9_]*$/);
    const called = [...out.matchAll(/<FunctionName>([^<]+)<\/FunctionName>/g)].map((m) => m[1]!);
    const settings = [...template.matchAll(/<FunctionName>([^<]+)<\/FunctionName>/g)].map((m) => m[1]!);
    for (const n of called) expect(names.includes(n) || settings.includes(n), n).toBe(true);
    expect(called.length).toBe(settings.length + (template.match(/xsi:type="ShowTaskpane"/g) ?? []).length);
  });

  it("paylaşılan çalışma zamanı, işlev dosyası ve kısayol listesi", () => {
    expect(out).toContain('<Set Name="SharedRuntime" MinVersion="1.1"/>');
    expect(out).toContain('<Runtime resid="Taskpane.Url" lifetime="long"/>');
    expect(out).toContain('<FunctionFile resid="Taskpane.Url"/>');
    expect(out).not.toContain("ShowTaskpane");
    expect(out.trimEnd().endsWith('<ExtendedOverrides Url="{{BASE_URL}}shortcuts.json"/>\n</OfficeApp>')).toBe(true);
    const defined = new Set([...out.matchAll(/<bt:(?:Image|Url|String) id="([^"]+)"/g)].map((m) => m[1]!));
    for (const m of out.matchAll(/resid="([^"]+)"/g)) expect(defined.has(m[1]!), m[1]).toBe(true);
    // Olağan manifest değişmez.
    expect(template).not.toContain("SharedRuntime");
  });

  it("kısayol listesi: kayıtlı işlevler, tekil tuşlar, Word ve AltGr ile çakışmayan seçim", () => {
    expect(shortcuts.actions.map((a) => a.id)).toEqual(Object.keys(SHORTCUT_ACTIONS));
    for (const a of shortcuts.actions) expect(a.name).toBe(SHORTCUT_ACTIONS[a.id as keyof typeof SHORTCUT_ACTIONS]);
    expect(shortcuts.shortcuts.map((s) => s.action)).toEqual(Object.keys(SHORTCUT_ACTIONS));
    for (const platform of ["default", "mac"] as const) {
      const keys = shortcuts.shortcuts.map((s) => s.key[platform].toUpperCase());
      expect(new Set(keys).size, platform).toBe(keys.length);
    }
    for (const s of shortcuts.shortcuts) {
      const m = /^Alt\+Shift\+([A-Z])$/.exec(s.key.default);
      expect(m, s.action).not.toBeNull();
      expect(WORD_ALT_SHIFT.has(m![1]!), s.key.default).toBe(false);
      expect(s.key.default).not.toMatch(/Ctrl\+Alt/); // Türkçe klavyede AltGr
      expect(s.key.mac).toMatch(/^Command\+Option\+/);
    }
  });

  it("Vefeyât eklentisiyle aynı tuş yalnız aynı iş için kullanılır", () => {
    const theirs = new Map(vefeyat.shortcuts.map((s) => [s.key.default.toUpperCase(), vefeyat.actions.find((a) => a.id === s.action)!.name]));
    for (const s of shortcuts.shortcuts) {
      const other = theirs.get(s.key.default.toUpperCase());
      if (other) expect(SHORTCUT_ACTIONS[s.action as keyof typeof SHORTCUT_ACTIONS], s.key.default).toContain(other);
    }
  });
});
