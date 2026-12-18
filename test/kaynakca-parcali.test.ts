// Parçalı kaynakça (KI-051): citeproc'un sayfalı kaynakçası tek seferlik hesapla aynı çıktıyı
// vermeli; her stil, Türkçe ve İngilizce, kılavuzun bütün kayıtları ve büyük yapay tez.
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { thesis } from "../bench/lib/corpus.js";
import { commitPlan, emptyState, planBibliography, planRefresh, putCitation, type FoundCitation } from "../src/core/docstate.js";
import { Renderer } from "../src/core/engine.js";
import { parseZoteroRdf } from "../src/core/rdf.js";
import type { DocState } from "../src/core/types.js";

vi.setConfig({ testTimeout: 120_000 });

const dir = new URL("../data/styles/", import.meta.url);
const style = (id: string) => readFileSync(new URL(`${id}.csl`, dir), "utf8");
const locales = (l: string) => {
  try {
    return readFileSync(new URL(`locales-${l}.xml`, dir), "utf8");
  } catch {
    return undefined;
  }
};
const STYLES = ["isnad-dipnotlu", "isnad-metinici", "chicago-notes-bibliography", "apa"] as const;
const pause = () => new Promise<void>((r) => setTimeout(r, 0));

/** The guide's records, each cited once, in one document. */
function guide(): { state: DocState; found: FoundCitation[] } {
  const items = parseZoteroRdf(readFileSync(new URL("./fixtures/isnad/isnad2-eserler.rdf", import.meta.url), "utf8").normalize("NFC"), "g").items.filter((i) => i.itemType !== "note" && i.itemType !== "attachment");
  const state = emptyState();
  const found: FoundCitation[] = [];
  items.forEach((it, n) => {
    putCitation(state, `c${n}`, [{ id: it.key, locator: String(n + 1) }], { [it.key]: it });
    found.push({ id: `c${n}`, noteIndex: n + 1, text: "" });
  });
  return { state, found };
}

function compare(id: string, lang: string | undefined, doc: { state: DocState; found: readonly FoundCitation[] }) {
  const whole = new Renderer(style(id), locales, lang);
  planRefresh(doc.state, doc.found, whole, true, undefined, false);
  const want = whole.bibliography();
  const paged = new Renderer(style(id), locales, lang);
  planRefresh(doc.state, doc.found, paged, true, undefined, false);
  return { want, paged };
}

describe("parçalı kaynakça tek seferlik hesapla aynı (KI-051)", () => {
  for (const id of STYLES) {
    for (const lang of [undefined, "en-US"]) {
      it(`${id}${lang ? ` (${lang})` : ""}: kılavuzun bütün kayıtları, 7'li sayfalar`, async () => {
        const { want, paged } = compare(id, lang, guide());
        let pauses = 0;
        await paged.prepareBibliography(async () => void pauses++, 7);
        expect(pauses).toBeGreaterThan(5);
        expect(paged.bibliography()).toEqual(want);
      });
    }
  }

  it("büyük tez (4.900 atıf, 980 eser): aynı çıktı; parça başına süre tek seferlik hesabın küçük bir kesri", async () => {
    const t = thesis({ citations: 4900, works: 980, multiSource: 0.2, seed: 7 });
    const { want, paged } = compare("isnad-dipnotlu", undefined, t);
    let longest = 0;
    let last = performance.now();
    await paged.prepareBibliography(async () => {
      longest = Math.max(longest, performance.now() - last);
      await pause();
      last = performance.now();
    }, 50);
    longest = Math.max(longest, performance.now() - last);
    expect(paged.bibliography()).toEqual(want);
    expect(want!.entries.length).toBeGreaterThan(900);
    console.log(`parçalı kaynakça: ${want!.entries.length} kayıt, en uzun parça ${Math.round(longest)} ms`);
    expect(longest).toBeLessThan(250);
  });

  it("hesap sürerken atıflar değişirse yarım kaynakça tutulmaz", async () => {
    const t = thesis({ citations: 400, works: 120, multiSource: 0.2, seed: 3 });
    const r = new Renderer(style("isnad-dipnotlu"), locales);
    planRefresh(t.state, t.found, r, true, undefined, false);
    let once = false;
    await r.prepareBibliography(async () => {
      if (once) return;
      once = true;
      planRefresh(t.state, t.found.slice(1), r, false, undefined, false);
    }, 10);
    const fresh = new Renderer(style("isnad-dipnotlu"), locales);
    planRefresh(t.state, t.found.slice(1), fresh, true, undefined, false);
    expect(r.bibliography()).toEqual(fresh.bibliography());
  });

  it("yazar adı tekrarı yerine çizgi koyan stil parçalanmaz", async () => {
    const xml = style("chicago-notes-bibliography").replace("<bibliography ", '<bibliography subsequent-author-substitute="———" ');
    const t = thesis({ citations: 200, works: 60, multiSource: 0.2, seed: 5 });
    const r = new Renderer(xml, locales);
    planRefresh(t.state, t.found, r, true, undefined, false);
    let pauses = 0;
    await r.prepareBibliography(async () => void pauses++, 5);
    expect(pauses).toBe(0);
    const whole = new Renderer(xml, locales);
    planRefresh(t.state, t.found, whole, true, undefined, false);
    expect(r.bibliography()).toEqual(whole.bibliography());
  });
});

describe("yeni konan kaynakça boş da olsa yazılır", () => {
  it("atıfsız belge: \"Kaynakça hazırlanıyor…\" yerinde kalmaz; bir kez yazıldıktan sonra değişmeyen yazılmaz", () => {
    const state = emptyState();
    const r = new Renderer(style("isnad-dipnotlu"), locales);
    const first = planBibliography(state, planRefresh(state, [], r, false, undefined, false), r);
    expect(first.bibliographyChanged).toBe(true);
    commitPlan(state, first);
    expect(state.bibliographyHtml).toBe("");
    expect(planBibliography(state, planRefresh(state, [], r, false, undefined, false), r).bibliographyChanged).toBe(false);
  });
});
