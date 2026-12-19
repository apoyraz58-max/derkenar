/**
 * The real-Word test documents (Adım 6): the scenario plan and its expected texts.
 *
 * The expected footnote texts a user compares in Word are only as good as two things:
 * the simulated conversion must give what rendering the generator's own data gives (else
 * the expectations would describe another document), and every step must change what the
 * guide says it changes (K4: the old first citation becomes short, K5: the next one full…).
 * Synthetic data only (bench/lib/corpus).
 */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { EDITED_SUFFIX, convertedState, expectations, layout, plan } from "../bench/lib/realword.js";
import { planRefresh } from "../src/core/docstate.js";
import { Renderer } from "../src/core/engine.js";
import { htmlToText } from "../src/core/html.js";

vi.setConfig({ testTimeout: 30_000 });

const dir = new URL("../data/styles/", import.meta.url);
const STYLE = readFileSync(new URL("isnad-dipnotlu.csl", dir), "utf8");
const locales = (l: string) => {
  try {
    return readFileSync(new URL(`locales-${l}.xml`, dir), "utf8");
  } catch {
    return undefined;
  }
};

// The shipped practice document (s100), so the test covers what the user gets.
const L = layout({ id: "s100", pages: 100, citations: 700 });
const P = plan(L);
const E = expectations(L, P, STYLE, locales);
const step = (id: string) => E.find((e) => e.step.id === id)!;

describe("gerçek Word deneme belgesi: senaryo planı", () => {
  it("bütün adımlar kılavuzdaki sırayla ve her adımın işareti belgede", () => {
    expect(P.steps.map((s) => s.id)).toEqual(["K0", "K9", "K1", "K2", "K3", "K4", "K5", "K6", "K7", "K8", "K13", "K14", "K11", "K12"]);
    const marked = P.markers.map((m) => /⟦([^⟧]+)⟧/.exec(m.text)![1]);
    for (const id of ["K1", "K2", "K3", "K4", "K5", "K6", "K6-hedef", "K7", "K8", "K9", "K10", "K13", "K14", "YAZ"]) expect(marked).toContain(id);
    for (const m of P.markers) expect(m.beforePara).toBeGreaterThanOrEqual(0), expect(m.beforePara).toBeLessThanOrEqual(L.paras.length);
  });

  it("dipnotlar paragraflara sırayla ve eksiksiz dağıtılır", () => {
    expect(L.paras.flatMap((p) => p.notes)).toEqual(Array.from({ length: L.codes.length }, (_, i) => i + 1));
  });

  it("taklit çevirme, üreticinin verisiyle aynı metni verir (K10 dışında)", () => {
    const { state, ids } = convertedState(L);
    const found = ids.map((id, i) => ({ id, noteIndex: i + 1, text: "" }));
    const converted = planRefresh(state, found, new Renderer(STYLE, locales), true).updates;
    const original = planRefresh(L.thesis.state, L.thesis.found, new Renderer(STYLE, locales), true).updates;
    ids.forEach((id, i) => {
      const text = htmlToText(converted.get(id)!);
      if (i + 1 === L.editedNote) expect(text.endsWith(EDITED_SUFFIX.trim())).toBe(true);
      else expect(text, `dipnot ${i + 1}`).toBe(htmlToText(original.get(L.thesis.found[i]!.id)!));
    });
  });
});

describe("gerçek Word deneme belgesi: beklenen sonuçlar", () => {
  it("ekleme adımları bir dipnot ekler, silme bir dipnot eksiltir, taşıma sayıyı değiştirmez", () => {
    const n = L.codes.length;
    expect(step("K1").totalNotes).toBe(n + 1);
    expect(step("K3").totalNotes).toBe(n + 3);
    expect(step("K4").totalNotes).toBe(n + 4);
    expect(step("K5").totalNotes).toBe(n + 3);
    expect(step("K6").totalNotes).toBe(n + 3);
    expect(step("K8").totalNotes).toBe(n + 4);
  });

  it("K13, K14: belgede hiç geçmeyen esere ilk atıf tam; aynı müellifin ikinci eseri de tam ve ayrı", () => {
    const n = L.codes.length;
    expect(step("K13").totalNotes).toBe(n + 5);
    expect(step("K14").totalNotes).toBe(n + 6);
    const [f1, f2] = P.freshWorks;
    const a = step("K13").changed.find((x) => x.before === null)!;
    const b = step("K14").changed.find((x) => x.before === null)!;
    // Only the new note changes: nothing else in the document cites these works.
    expect(step("K13").changed).toHaveLength(1);
    expect(step("K14").changed).toHaveLength(1);
    expect(a.after).toContain(f1!.fields.title!);
    expect(a.after).toContain("40");
    expect(b.after).toContain(f2!.fields.title!);
    expect(b.after).toContain("41");
    // Both by the same author as a work the document already cites; synthetic keys, CSL JSON for the import.
    expect(f1!.creators).toEqual(f2!.creators);
    expect(L.thesis.works.some((w) => w.creators[0]?.lastName === f1!.creators[0]?.lastName)).toBe(true);
  });

  it("K4: yeni atıf tam, eserin eski ilk atfı kısa biçime döner", () => {
    const c = step("K4").changed;
    const added = c.find((x) => x.before === null)!;
    const shortened = c.find((x) => x.before !== null && x.after.length < x.before.length);
    expect(added).toBeDefined();
    expect(shortened).toBeDefined();
    expect(shortened!.note).toBeGreaterThan(added.note);
  });

  it("K5: ilk atıf silinince eserin sonraki atfı tam biçime döner", () => {
    const c = step("K5").changed;
    expect(c.some((x) => x.before !== null && x.after.length > x.before.length)).toBe(true);
  });

  it("K6: taşınan paragraftaki ilk atıf kısa, eserin sonraki atfı tam biçime döner", () => {
    const c = step("K6").changed;
    expect(c.some((x) => x.before !== null && x.after.length > x.before.length)).toBe(true);
    expect(c.some((x) => x.before !== null && x.after.length < x.before.length)).toBe(true);
  });

  it("K7: yalnız cildi ve sayfası değişen atıf değişir", () => {
    const [c] = step("K7").changed;
    expect(step("K7").changed).toHaveLength(1);
    expect(c!.after).toMatch(/, \d+\/123\.$/);
  });

  it("K8: tek yeni dipnotta iki kaynak", () => {
    const added = step("K8").changed.filter((x) => x.before === null);
    expect(added).toHaveLength(1);
    expect(added[0]!.after.split("; ")).toHaveLength(2);
  });

  it("elle düzenlenen (K9) ve elle düzeltilmiş (K10) dipnotlar sona kadar korunur", () => {
    const final = step("K12").samples!;
    expect(final.filter((s) => s.text.endsWith("[elle eklendi]"))).toHaveLength(1);
    expect(final.filter((s) => s.text.endsWith(EDITED_SUFFIX.trim()))).toHaveLength(1);
    expect(step("K12").changed).toEqual([]);
    expect(step("K11").changed).toEqual([]);
  });
});
