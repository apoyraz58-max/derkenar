/**
 * The incremental citation engine against the full one (Adım 5).
 *
 * A warm Renderer keeps citeproc's state between refreshes and gives it only
 * what changed. After every edit of a synthetic thesis (insert, delete, move,
 * edit, work data change, a.mlf., several sources in one note, two citations
 * in one note) its output must equal a fresh Renderer's full run, citation by
 * citation, and the bibliography too. The data is generated (bench/lib/corpus),
 * no user data.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { thesis, rng } from "../bench/lib/corpus.js";
import { commitPlan, emptyState, planRefresh, putCitation, type FoundCitation } from "../src/core/docstate.js";
import { INCREMENTAL_LIMIT, Renderer, noRepeatedName, type OrderedCitation } from "../src/core/engine.js";
import type { CiteRef, DocState } from "../src/core/types.js";
import type { Item } from "../src/core/zotero.js";
import { parseZoteroRdf } from "../src/core/rdf.js";

// Full renders of 150-160 works: on a loaded machine one test can exceed the 5 s default.
vi.setConfig({ testTimeout: 30_000 });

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

/** Everything a refresh produces that the document shows: every citation and the bibliography. */
function full(state: DocState, found: readonly FoundCitation[], r: Renderer) {
  const plan = planRefresh(state, found, r, true);
  return { citations: Object.fromEntries(plan.updates), bibliography: plan.bibliography?.entries.map((e) => e.html) ?? null };
}

function same(state: DocState, found: readonly FoundCitation[], warm: Renderer, id: string, step: string) {
  const got = full(state, found, warm);
  const want = full(state, found, new Renderer(style(id), locales, warm.language));
  expect(got.citations, step).toEqual(want.citations);
  expect(got.bibliography, step).toEqual(want.bibliography);
  return got;
}

/** A thesis with an editor: every operation keeps footnote numbers as Word would. */
class Doc {
  readonly state: DocState;
  order: { id: string; note: number }[];
  readonly works: Item[];
  private next = 0;
  private readonly r: () => number;
  constructor(citations: number, seed: number) {
    const t = thesis({ citations, works: Math.max(8, Math.round(citations / 4)), multiSource: 0.25, seed });
    this.state = t.state;
    this.works = t.works;
    this.order = t.found.map((f) => ({ id: f.id, note: f.noteIndex }));
    this.r = rng(seed * 31 + 1);
    // Two works of one author, so a.mlf. can appear and disappear (İSNAD).
    const kutlu = (key: string, title: string): Item => ({ ...this.works[0]!, key, itemType: "book", fields: { title, publisher: "Ankara Okulu", place: "Ankara", date: "2008" }, creators: [{ creatorType: "author", lastName: "Kutlu", firstName: "Sönmez" }] });
    this.state.items.KUT1 = kutlu("KUT1", "Türk Toplumunda İslâm Anlayışı");
    this.state.items.KUT2 = kutlu("KUT2", "İslâm Düşüncesinde İlk Gelenekçiler");
  }
  get found(): FoundCitation[] {
    return this.order.map((o) => ({ id: o.id, noteIndex: o.note, text: "" }));
  }
  private int(n: number) {
    return Math.floor(this.r() * n);
  }
  private renumber() {
    // Footnotes are numbered by position; a citation sharing a note keeps sharing it.
    let n = 0;
    let prev = -1;
    this.order = this.order.map((o) => {
      if (o.note !== prev) n++;
      prev = o.note;
      return { id: o.id, note: n };
    });
  }
  private refs(): CiteRef[] {
    const keys = Object.keys(this.state.items);
    const many = this.r() < 0.3 ? 2 + this.int(2) : 1;
    const list: CiteRef[] = [];
    for (let i = 0; i < many; i++) {
      const k = keys[this.int(keys.length)]!;
      if (!list.some((x) => x.id === k)) list.push({ id: k, locator: String(1 + this.int(400)) });
    }
    return list;
  }
  insert(at = this.int(this.order.length + 1), refs = this.refs(), shareNote = false): string {
    const id = `n${this.next++}`;
    putCitation(this.state, id, refs, {});
    const note = shareNote && at > 0 ? this.order[at - 1]!.note : (this.order[at - 1]?.note ?? 0) + 0.5;
    this.order.splice(at, 0, { id, note });
    this.renumber();
    return id;
  }
  remove(at = this.int(this.order.length)) {
    this.order.splice(at, 1);
    this.renumber();
  }
  move(from = this.int(this.order.length), to = this.int(this.order.length)) {
    const [c] = this.order.splice(from, 1);
    this.order.splice(to, 0, { id: c!.id, note: (this.order[to - 1]?.note ?? 0) + 0.5 });
    this.renumber();
  }
  edit(at = this.int(this.order.length)) {
    const id = this.order[at]!.id;
    const c = this.state.citations[id]!;
    putCitation(this.state, id, c.items.map((x) => ({ ...x, locator: String(1 + this.int(400)) })), {});
  }
  changeWork() {
    const keys = Object.keys(this.state.items);
    const k = keys[this.int(keys.length)]!;
    const w = this.state.items[k]!;
    this.state.items[k] = this.r() < 0.5 ? { ...w, fields: { ...w.fields, title: `${w.fields.title ?? "Eser"} (gözden geçirilmiş)` } } : { ...w, creators: [{ creatorType: "author", lastName: "Kaya", firstName: "Ahmet" }, ...w.creators] };
  }
  /** Index of a work's first citation in the document. */
  firstOf(key: string): number {
    return this.order.findIndex((o) => this.state.citations[o.id]!.items.some((x) => x.id === key));
  }
}

/** A random sequence of edits; after each one the warm renderer must equal a fresh full run. */
function sequence(id: string, seed: number, citations: number, steps: number, lang?: string) {
  const doc = new Doc(citations, seed);
  const warm = new Renderer(style(id), locales, lang);
  same(doc.state, doc.found, warm, id, "başlangıç");
  expect(warm.lastRun.mode).toBe("full");
  const ops = ["insert", "insert", "remove", "move", "edit", "changeWork", "amlf", "share"] as const;
  const r = rng(seed + 5);
  const fallbacks: string[] = [];
  let incremental = 0;
  // Given-name disambiguation styles render in full each time (Renderer.incrementalSafe): fewer steps.
  const n = warm.incrementalSafe ? steps : 4;
  for (let step = 0; step < n; step++) {
    const op = ops[Math.floor(r() * ops.length)]!;
    if (op === "insert") doc.insert();
    else if (op === "remove") doc.remove();
    else if (op === "move") doc.move();
    else if (op === "edit") doc.edit();
    else if (op === "changeWork") doc.changeWork();
    else if (op === "amlf") doc.insert(undefined, [{ id: "KUT1", locator: "12" }, { id: "KUT2", locator: "40" }]);
    else doc.insert(Math.max(1, Math.floor(r() * doc.order.length)), [{ id: doc.works[1]!.key, locator: "3" }], true);
    same(doc.state, doc.found, warm, id, `${step}: ${op}`);
    // A work's names, dates or titles changed: a full run, by design (Renderer.needsFull).
    const expected = [...(op === "changeWork" ? ["kaynak bilgisi"] : []), ...(warm.incrementalSafe ? [] : ["stil"])];
    if (warm.lastRun.mode === "full" && !expected.includes(warm.lastRun.reason ?? "")) fallbacks.push(`${step}: ${op} (${warm.lastRun.reason})`);
    if (warm.lastRun.mode === "incremental") incremental++;
  }
  // The incremental path was really used, not the full one each time.
  expect(fallbacks).toEqual([]);
  expect(warm.incrementalSafe).toBe(id.startsWith("isnad"));
  if (warm.incrementalSafe) expect(incremental).toBeGreaterThan(n / 2);
}

describe("artımlı motor = tam motor (rastgele düzenleme dizileri)", () => {
  for (const id of STYLES) it(id, () => sequence(id, 11, 70, 36), 120_000);
  it("isnad-dipnotlu, başka tohumlar ve daha uzun belge", () => {
    sequence("isnad-dipnotlu", 23, 150, 40);
    sequence("isnad-dipnotlu", 47, 40, 40);
  }, 120_000);
  it("isnad-metinici, başka tohum", () => sequence("isnad-metinici", 31, 120, 40), 120_000);
  it("İngilizce İSNAD (en-US)", () => sequence("isnad-dipnotlu", 13, 70, 30, "en-US"), 120_000);
});

describe("artımlı motor: İSNAD 2 kılavuzunun örnek eserleri (bağımsız örnek kümesi)", () => {
  // The İSNAD team's own library of the guide's examples (test/fixtures/isnad, NOTICE.md):
  // classical and modern names, multi-volume works, articles, theses, manuscripts, laws.
  const { items } = parseZoteroRdf(readFileSync(new URL("fixtures/isnad/isnad2-eserler.rdf", import.meta.url), "utf8"), "file:isnad");
  for (const id of ["isnad-dipnotlu", "isnad-metinici"] as const) {
    it(id, () => {
      const works = items.slice(0, 160);
      const byKey = Object.fromEntries(works.map((w) => [w.key, w]));
      const state = emptyState(id);
      const r = rng(3);
      let order: { id: string; note: number }[] = [];
      // Each work cited twice: a first and a later citation; some notes with two sources.
      works.forEach((w, i) => {
        putCitation(state, `a${i}`, [{ id: w.key, locator: String(1 + i) }], byKey);
        putCitation(state, `b${i}`, r() < 0.3 ? [{ id: w.key, locator: "2" }, { id: works[(i + 7) % works.length]!.key, locator: "9" }] : [{ id: w.key, locator: "2" }], byKey);
      });
      const ids = works.flatMap((_, i) => [`a${i}`, `b${i}`]).sort(() => r() - 0.5);
      // A work's "a" citation is not always its first in the document: a later citation may come first.
      order = ids.map((c, i) => ({ id: c, note: i + 1 }));
      const found = () => order.map((o, i) => ({ id: o.id, noteIndex: i + 1, text: "" }));
      const warm = new Renderer(style(id), locales);
      same(state, found(), warm, id, "başlangıç");
      for (let step = 0; step < 24; step++) {
        const at = Math.floor(r() * order.length);
        const k = step % 3;
        if (k === 0) order.splice(at, 1);
        else if (k === 1) {
          const [c] = order.splice(at, 1);
          order.splice(Math.floor(r() * order.length), 0, c!);
        } else {
          const nid = `n${step}`;
          putCitation(state, nid, [{ id: works[Math.floor(r() * works.length)]!.key, locator: String(step) }], {});
          order.splice(at, 0, { id: nid, note: 0 });
        }
        same(state, found(), warm, id, `${step}`);
        expect(warm.lastRun.mode).not.toBe("full");
      }
    }, 120_000);
  }
});

describe("artımlı motor: kenar durumları (İSNAD dipnotlu)", () => {
  const id = "isnad-dipnotlu";
  const setup = () => {
    const doc = new Doc(40, 3);
    const warm = new Renderer(style(id), locales);
    same(doc.state, doc.found, warm, id, "başlangıç");
    return { doc, warm };
  };

  it("bir eserin ilk atfından önce yeni atıf: eski ilk atıf kısa künyeye döner", () => {
    const { doc, warm } = setup();
    const key = doc.works[2]!.key;
    const first = doc.firstOf(key);
    expect(first).toBeGreaterThan(0);
    const oldFirst = doc.order[first]!.id;
    const before = full(doc.state, doc.found, warm).citations[oldFirst]!;
    const added = doc.insert(first - 1, [{ id: key, locator: "7" }]);
    const after = same(doc.state, doc.found, warm, id, "ilk atıftan önce");
    expect(warm.lastRun.mode).toBe("incremental");
    expect(after.citations[oldFirst]).not.toBe(before);
    expect(after.citations[added]!.length).toBeGreaterThan(after.citations[oldFirst]!.length);
  });

  it("ilk atfı silmek: sonraki atıf tam künyeye döner", () => {
    const { doc, warm } = setup();
    const key = doc.works[0]!.key;
    const first = doc.firstOf(key);
    doc.remove(first);
    same(doc.state, doc.found, warm, id, "ilk atıf silindi");
    expect(warm.lastRun.mode).toBe("incremental");
  });

  it("dipnot taşımak (başa, sona) ve aynı dipnotta iki atıf", () => {
    const { doc, warm } = setup();
    doc.move(doc.order.length - 1, 0);
    same(doc.state, doc.found, warm, id, "sondan başa");
    doc.move(0, doc.order.length - 1);
    same(doc.state, doc.found, warm, id, "baştan sona");
    doc.insert(5, [{ id: doc.works[3]!.key, locator: "9" }], true);
    same(doc.state, doc.found, warm, id, "aynı dipnotta");
    expect(warm.lastRun.mode).toBe("incremental");
  });

  it("a.mlf. gelir ve gider; aynı müellifin farklı eserleri ayrı dipnotlarda", () => {
    const { doc, warm } = setup();
    const both = doc.insert(10, [{ id: "KUT1", locator: "12" }, { id: "KUT2", locator: "40" }]);
    const out = same(doc.state, doc.found, warm, id, "a.mlf.").citations[both]!;
    expect(out).toContain("a.mlf.");
    putCitation(doc.state, both, [{ id: "KUT1", locator: "12" }], {});
    expect(same(doc.state, doc.found, warm, id, "a.mlf. gitti").citations[both]).not.toContain("a.mlf.");
    doc.insert(2, [{ id: "KUT2", locator: "5" }]);
    same(doc.state, doc.found, warm, id, "aynı müellif, başka dipnot");
    expect(warm.lastRun.mode).toBe("incremental");
  });

  it("kaynak bilgisi değişince o eserin bütün atıfları ve kaynakça yenilenir", () => {
    const { doc, warm } = setup();
    const key = doc.works.find((w) => w.itemType === "book" && doc.firstOf(w.key) >= 0)!.key;
    const w = doc.state.items[key]!;
    // Publisher: only this work's citations change; citeproc is given them alone.
    doc.state.items[key] = { ...w, fields: { ...w.fields, publisher: "Yepyeni Yayınevi" } };
    let out = same(doc.state, doc.found, warm, id, "yayınevi değişti");
    expect(warm.lastRun.mode).toBe("incremental");
    expect(out.bibliography!.some((h) => h.includes("Yepyeni Yayınevi"))).toBe(true);
    // Title: disambiguation and sorting may change elsewhere, so a full run.
    doc.state.items[key] = { ...doc.state.items[key]!, fields: { ...doc.state.items[key]!.fields, title: "Tamamen Yeni Başlık" } };
    out = same(doc.state, doc.found, warm, id, "başlık değişti");
    expect(warm.lastRun).toMatchObject({ mode: "full", reason: "kaynak bilgisi" });
    expect(out.bibliography!.some((h) => h.includes("Tamamen Yeni Başlık"))).toBe(true);
  });

  it("yazar adı ayrıştırması değişince (klasik ad → modern ad) çıktı tam motorla aynı", () => {
    const { doc, warm } = setup();
    const key = doc.works[1]!.key;
    const w = doc.state.items[key]!;
    doc.state.items[key] = { ...w, creators: [{ creatorType: "author", lastName: "İbn Haldûn", firstName: "Abdurrahman b. Muhammed", fieldMode: 0 } as Item["creators"][number]] };
    same(doc.state, doc.found, warm, id, "ad değişti");
    doc.state.items[key] = { ...w, creators: [{ creatorType: "author", name: "Şeyh Bedreddin" } as unknown as Item["creators"][number]] };
    same(doc.state, doc.found, warm, id, "tek alanlı ad");
  });

  it("kaynakçası sıralanmayan stil: dipnot taşınınca kaynakça sırası da tam motorla aynı", () => {
    // A style whose bibliography follows the order of first citations (no <sort>).
    const xml = style(id).replace(/(<bibliography[\s\S]*?)<sort>[\s\S]*?<\/sort>/, "$1");
    expect(xml).not.toBe(style(id));
    const doc = new Doc(40, 3);
    const warm = new Renderer(xml, locales);
    const check = (step: string) => {
      const got = full(doc.state, doc.found, warm);
      const want = full(doc.state, doc.found, new Renderer(xml, locales));
      expect(got, step).toEqual(want);
    };
    check("başlangıç");
    doc.move(doc.order.length - 1, 0);
    check("sondan başa");
    expect(warm.lastRun.mode).toBe("incremental");
    doc.remove(0);
    check("ilk silindi");
  });

  it("hiçbir şey değişmediyse citeproc çağrılmaz; kaynakça önbellekten gelir", () => {
    const { doc, warm } = setup();
    const a = warm.bibliography();
    full(doc.state, doc.found, warm);
    expect(warm.lastRun.mode).toBe("none");
    expect(warm.bibliography()).toBe(a);
  });

  it("kaynakçaya atıfsız eser eklemek ve stil değişikliği tam çalışmaya döner", () => {
    const { doc, warm } = setup();
    doc.state.bibUncited = ["KUT1"];
    same(doc.state, doc.found, warm, id, "atıfsız eser");
    expect(warm.lastRun).toMatchObject({ mode: "full", reason: "kaynakçaya eklenen" });
    // A style change makes a new Renderer in the pane: its first run is full.
    const chicago = new Renderer(style("chicago-notes-bibliography"), locales);
    same(doc.state, doc.found, chicago, "chicago-notes-bibliography", "stil değişti");
    expect(chicago.lastRun).toMatchObject({ mode: "full", reason: "ilk" });
  });

  it(`çok değişiklik (> ${INCREMENTAL_LIMIT} atıf) tek tam çalışmayla yapılır`, () => {
    const { doc, warm } = setup();
    for (let i = 0; i <= INCREMENTAL_LIMIT; i++) doc.insert();
    same(doc.state, doc.found, warm, id, "yapıştırılan bölüm");
    expect(warm.lastRun).toMatchObject({ mode: "full", reason: "çok değişiklik" });
  });

  it("bütün atıflar silinip yeniden eklenir", () => {
    const { doc, warm } = setup();
    const saved = doc.order;
    doc.order = [];
    full(doc.state, doc.found, warm);
    doc.order = saved.slice(0, 5);
    same(doc.state, doc.found, warm, id, "yeniden");
  });

  it("elle düzenlenmiş atıf korunur, artımlı yenilemede de üzerine yazılmaz", () => {
    const { doc, warm } = setup();
    const st = doc.state;
    commitPlan(st, planRefresh(st, doc.found, warm, true));
    const handId = doc.order[8]!.id;
    const found = () => doc.found.map((f) => ({ ...f, text: f.id === handId ? "Elle yazılmış dipnot." : "x" }));
    doc.insert(0, [{ id: doc.works[0]!.key, locator: "1" }]);
    // Other citations' Word text: what Künye wrote (so they are not "edited").
    const texts = new Map(Object.entries(st.rendered));
    const plan = planRefresh(st, found().map((f) => (f.id === handId ? f : { ...f, text: texts.has(f.id) ? texts.get(f.id)!.replace(/<[^>]+>/g, "") : "" })), warm);
    expect(plan.edited.get(handId)).toBe("Elle yazılmış dipnot.");
    expect(plan.updates.has(handId)).toBe(false);
  });
});

describe("arka planda tam çalışma ve önizleme", () => {
  it("rebuildSliced = renderCitations(…, true), parçalara bölünerek; iptal edilebilir", async () => {
    const doc = new Doc(60, 9);
    const ordered = (): OrderedCitation[] => doc.order.map((o) => ({ id: o.id, items: doc.state.citations[o.id]!.items, noteIndex: o.note }));
    const a = new Renderer(style("isnad-dipnotlu"), locales);
    const b = new Renderer(style("isnad-dipnotlu"), locales);
    full(doc.state, doc.found, a); // items into both
    full(doc.state, doc.found, b);
    const want = a.renderCitations(ordered(), [], true);
    let pauses = 0;
    expect(await b.rebuildSliced(ordered(), [], async () => void pauses++, () => false, 0)).toBe(true);
    expect(pauses).toBeGreaterThan(0);
    expect(b.renderCitations(ordered())).toEqual(want);
    expect(b.lastRun.mode).toBe("none");
    expect(b.bibliography()).toEqual(a.bibliography());
    const c = new Renderer(style("isnad-dipnotlu"), locales);
    full(doc.state, doc.found, c);
    expect(await c.rebuildSliced(ordered(), [], async () => {}, () => true, 0)).toBe(false);
    expect(c.warm).toBe(false);
  });

  it("önizleme ayrı işlemcide: belgedeki ilk atıf çıktısıyla aynı, belgenin durumunu bozmaz", () => {
    const doc = new Doc(30, 4);
    const r = new Renderer(style("isnad-dipnotlu"), locales);
    full(doc.state, doc.found, r);
    for (const w of doc.works.slice(0, 6)) {
      const refs: CiteRef[] = [{ id: w.key, locator: "15" }];
      const alone = new Renderer(style("isnad-dipnotlu"), locales);
      const st = emptyState();
      putCitation(st, "p", refs, { [w.key]: doc.state.items[w.key]! });
      const want = full(st, [{ id: "p", noteIndex: 1, text: "" }], alone).citations.p!;
      expect(noRepeatedName(r.preview(refs))).toBe(want);
    }
    full(doc.state, doc.found, r);
    expect(r.lastRun.mode).toBe("none");
  });
});

it("geçici önizleme belgedeki eserin yerini almaz", () => {
  const renderer = new Renderer(style("isnad-dipnotlu"), locales);
  const refs = [{ id: "a", locator: "42" }];
  renderer.setItems({ a: { id: "a", type: "book", title: "Asıl eser" } });
  const before = renderer.preview(refs);
  expect(before).toContain("Asıl eser");
  expect(renderer.previewWithItems({ a: { id: "a", type: "book", title: "Geçici eser" } }, refs)).toContain("Geçici eser");
  expect(renderer.preview(refs)).toBe(before);
});

describe("dipnot numarasını okumayan stiller: citeproc'a tek numara (W1.02)", () => {
  // The same style with note numbers really given to citeproc: a comment naming the variable
  // makes styleMeta keep them. Its output is the reference the normalised run must equal.
  const numbered = (id: string) => `${style(id)}\n<!-- first-reference-note-number: test -->\n`;

  it("hangi stil dipnot numarası okur", () => {
    expect(new Renderer(style("isnad-dipnotlu"), locales).meta.noteNumbers).toBe(false);
    expect(new Renderer(style("isnad-metinici"), locales).meta.noteNumbers).toBe(false);
    expect(new Renderer(style("apa"), locales).meta.noteNumbers).toBe(false);
    expect(new Renderer(style("chicago-notes-bibliography"), locales).meta.noteNumbers).toBe(true);
    expect(new Renderer(numbered("isnad-dipnotlu"), locales).meta.noteNumbers).toBe(true);
  });

  for (const id of ["isnad-dipnotlu", "isnad-metinici"] as const) {
    it(`${id}: baştan ekleme, ilk dipnotu silme, taşıma, ortak dipnot = gerçek numaralı tam çalışma`, () => {
      const doc = new Doc(240, 61);
      const warm = new Renderer(style(id), locales);
      const check = (step: string) => {
        const got = full(doc.state, doc.found, warm);
        const want = full(doc.state, doc.found, new Renderer(numbered(id), locales));
        expect(got.citations, step).toEqual(want.citations);
        expect(got.bibliography, step).toEqual(want.bibliography);
      };
      check("başlangıç");
      const steps: [string, () => void][] = [
        ["ilk dipnotu silme", () => doc.remove(0)],
        ["başa ekleme (en çok atıf yapılan eser)", () => void doc.insert(0, [{ id: doc.works[0]!.key, locator: "7" }])],
        ["başa a.mlf. ekleme", () => void doc.insert(0, [{ id: "KUT1", locator: "1" }, { id: "KUT2", locator: "2" }])],
        ["sondan başa taşıma", () => doc.move(doc.order.length - 1, 0)],
        ["baştan sona taşıma", () => doc.move(0, doc.order.length - 1)],
        ["ilk dipnota ikinci atıf (aynı dipnot)", () => void doc.insert(1, [{ id: doc.works[2]!.key, locator: "5" }], true)],
        ["ilk dipnotu yeniden silme", () => doc.remove(0)],
      ];
      for (const [step, op] of steps) {
        op();
        // Incremental and cheap: citeproc no longer rewrites every later citation.
        planRefresh(doc.state, doc.found, warm);
        expect(warm.lastRun.mode, step).not.toBe("full");
        expect(warm.lastRun.rendered, step).toBeLessThan(40);
        check(step);
      }
    }, 120_000);
  }

  it("metin içinde ve dipnotta karışık atıflar: metindekiler 0, dipnottakiler 1 olarak kalır", () => {
    const doc = new Doc(60, 71);
    const id = "isnad-dipnotlu";
    // Every fifth citation in the body text (noteIndex 0), as in a mixed document.
    const found = () => doc.found.map((f, i) => (i % 5 === 0 ? { ...f, noteIndex: 0 } : f));
    const warm = new Renderer(style(id), locales);
    const got = full(doc.state, found(), warm);
    const want = full(doc.state, found(), new Renderer(numbered(id), locales));
    expect(got.citations).toEqual(want.citations);
    doc.remove(1);
    expect(full(doc.state, found(), warm).citations).toEqual(full(doc.state, found(), new Renderer(numbered(id), locales)).citations);
  }, 60_000);
});

describe("belgede kaynakça yokken kaynakça hesaplanmaz (W1.02)", () => {
  it("atlanır, sonra kaynakça eklenince eksiksiz yazılır", () => {
    const doc = new Doc(80, 83);
    const r = new Renderer(style("isnad-dipnotlu"), locales);
    const skipped = planRefresh(doc.state, doc.found, r, false, undefined, false);
    expect(skipped.bibliography).toBeNull();
    expect(skipped.bibliographyChanged).toBe(false);
    expect(skipped.bibliographySkipped).toBe(true);
    commitPlan(doc.state, skipped);
    expect(doc.state.bibliographyHtml).toBeUndefined();
    // The citations are the same as with the bibliography made.
    const withBib = planRefresh(structuredClone(doc.state), doc.found, new Renderer(style("isnad-dipnotlu"), locales), true);
    for (const [id, html] of skipped.updates) expect(html).toBe(withBib.updates.get(id));
    // A new work cited, still no bibliography in the document, then the bibliography is put in.
    doc.insert(0, [{ id: "KUT1", locator: "3" }]);
    commitPlan(doc.state, planRefresh(doc.state, doc.found, r, false, undefined, false));
    const now = planRefresh(doc.state, doc.found, r, false, undefined, true);
    expect(now.bibliographyChanged).toBe(true);
    expect(now.bibliography?.entries.map((e) => e.html)).toEqual(full(doc.state, doc.found, new Renderer(style("isnad-dipnotlu"), locales)).bibliography);
  });
});

// Several records can change at once (a bibliography read in completes them): every one must show.
describe("several works change at once", () => {
  const work = (key: string, lastName: string, title: string, fields: Record<string, string> = {}): Item => ({ key, itemType: "journalArticle", fields: { title, publicationTitle: "Dergi", volume: "3", date: "1997", ...fields }, creators: [{ creatorType: "author", lastName, firstName: "Ali" }], tags: [], collections: [], relations: [], notes: [], dateAdded: "", dateModified: "", source: "test", attachments: [] }) as unknown as Item;
  const names = ["Kara", "Kutlu", "Uludağ"];
  const found: FoundCitation[] = names.map((n, i) => ({ id: `c${i}`, noteIndex: i + 1, text: "" }));
  const make = (cited: number) => {
    const state = emptyState();
    names.forEach((n, i) => {
      const w = work(`W${i}`, n, `${n} makalesi`);
      if (i < cited) putCitation(state, `c${i}`, [{ id: w.key, locator: "20", label: "page" }], { [w.key]: w });
      else {
        state.items[w.key] = w;
        state.bibUncited = [...(state.bibUncited ?? []), w.key];
      }
    });
    return state;
  };
  for (const id of STYLES)
    for (const cited of [3, 2])
      it(`${id}: the bibliography shows all of them (${cited} cited)`, () => {
        const state = make(cited);
        const notes = found.slice(0, cited);
        const warm = new Renderer(style(id), locales, "tr-TR");
        planRefresh(state, notes, warm);
        names.forEach((n, i) => (state.items[`W${i}`] = work(`W${i}`, n, `${n} makalesi`, { pages: `${i + 1}17-${i + 1}31` })));
        const plan = planRefresh(state, notes, warm);
        const fresh = planRefresh(state, notes, new Renderer(style(id), locales, "tr-TR"));
        const entries = (p: typeof plan) => p.bibliography?.entries.map((e) => e.html) ?? [];
        expect(entries(plan)).toEqual(entries(fresh));
        expect(entries(plan).filter((e) => /\d17\D+\d?31/.test(e)).length).toBe(3);
      });
});
