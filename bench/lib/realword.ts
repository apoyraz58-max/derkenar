/**
 * Real-Word test documents (Adım 6): the layout of a synthetic thesis, the scenario
 * points marked in it, and the footnote texts each scenario step should produce.
 *
 * One plan serves three things, so they cannot drift apart:
 *   - bench/docx.ts writes the document with yellow ⟦K…⟧ marker paragraphs where the
 *     user performs each step (docs/GERCEK-WORD-PERFORMANS.md);
 *   - the same steps, applied to Künye's core engine, give the expected footnote texts
 *     after each step (beklenen-<profil>.md), for the accuracy check in Word;
 *   - the order of steps is the order of the guide.
 *
 * The document state for the expectations is built from the field codes the way the
 * pane's conversion builds it (parseZoteroField, fromCsl), not from the generator's
 * items, so a difference in the conversion would show up as a difference in Word.
 * Everything is synthetic (bench/lib/corpus.ts); no user data.
 */
import { cslMap, emptyState, planRefresh, putCitation, volumesCited, type FoundCitation } from "../../src/core/docstate.js";
import { htmlToText } from "../../src/core/html.js";
import { Renderer } from "../../src/core/engine.js";
import type { CiteRef, DocState } from "../../src/core/types.js";
import { parseZoteroField } from "../../src/core/zoterodoc.js";
import { fromCsl, toCsl, type Item } from "../../src/core/zotero.js";
import { paragraph, rng, thesis, WORDS_PER_PAGE, type PageProfile, type Thesis } from "./corpus.js";

export type Piece = { readonly text: string } | { readonly note: number };
export interface Para {
  readonly pieces: Piece[];
  /** Note numbers (1-based, document order) in this paragraph. */
  readonly notes: number[];
}

export interface Layout {
  readonly profile: PageProfile;
  readonly thesis: Thesis;
  readonly paras: Para[];
  /** Field code of note n at [n - 1]. */
  readonly codes: string[];
  /** The text shown in the field before conversion. */
  readonly shown: string[];
  readonly words: number;
  /** Note number of the citation kept as edited by hand (dontUpdate), K10. */
  readonly editedNote: number;
}

export const EDITED_SUFFIX = " [elle düzeltilmiş metin]";

const short = (t: string) => (t.length <= 40 ? t : `${t.slice(0, Math.max(t.lastIndexOf(" ", 40), 20)).replace(/[\s:,]+$/, "")}…`);
const label = (w: Item | undefined) => `${w?.creators[0]?.lastName ?? ""}, ${short(w?.fields.title ?? "")}`;

/** The thesis, its paragraphs and footnotes; the same for a profile on every machine. */
export function layout(p: PageProfile): Layout {
  const t = thesis({ citations: p.citations });
  const byKey = Object.fromEntries(t.works.map((w) => [w.key, w]));
  const allRefs: CiteRef[] = Object.values(t.state.citations).flatMap((c) => c.items);
  const csl = cslMap(byKey, volumesCited(allRefs));
  const editedNote = Math.max(1, Math.round(p.citations * 0.47));
  const codes: string[] = [];
  const shown: string[] = [];
  t.found.forEach((f, i) => {
    const refs = t.state.citations[f.id]!.items;
    let text = refs.map((ref) => `${label(byKey[ref.id])}, ${ref.volume ? `${ref.volume}/` : ""}${ref.locator ?? ""}`).join("; ") + ".";
    const edited = i + 1 === editedNote;
    if (edited) text += EDITED_SUFFIX;
    const code = {
      citationID: `bench${i}`,
      properties: { formattedCitation: edited ? text : "", plainCitation: edited ? text : "", noteIndex: i + 1, ...(edited ? { dontUpdate: true } : {}) },
      citationItems: refs.map((ref) => ({
        id: ref.id,
        uris: [`http://zotero.org/users/local/bench/items/B${ref.id}`],
        itemData: csl[ref.id],
        // İSNAD's cilt/page as the reference manager writes it.
        locator: ref.volume ? `${ref.volume}/${ref.locator ?? ""}` : (ref.locator ?? ""),
        ...(ref.label ? { label: ref.label } : {}),
      })),
      schema: "https://github.com/citation-style-language/schema/raw/master/csl-citation.json",
    };
    codes.push(`ADDIN ZOTERO_ITEM CSL_CITATION ${JSON.stringify(code)}`);
    shown.push(text);
  });

  // Body: the estimated words, in paragraphs of ~90 words, footnotes spread evenly.
  const r = rng(11);
  const totalWords = p.pages * WORDS_PER_PAGE;
  const count = Math.max(1, Math.round(totalWords / 90));
  const paras: Para[] = [];
  let note = 0;
  for (let i = 0; i < count; i++) {
    const text = paragraph(r, 90, i % 5 === 2);
    const upto = Math.round(((i + 1) / count) * p.citations);
    const pieces: Piece[] = [];
    const notes: number[] = [];
    const n = upto - note;
    const chunk = Math.max(1, Math.ceil(text.length / (n + 1)));
    let rest = text;
    for (let k = 0; k < n; k++) {
      const cut = rest.indexOf(" ", Math.min(rest.length, chunk));
      const piece = cut < 0 ? rest : rest.slice(0, cut);
      rest = cut < 0 ? "" : rest.slice(cut);
      note++;
      pieces.push({ text: piece }, { note });
      notes.push(note);
    }
    if (rest) pieces.push({ text: rest });
    paras.push({ pieces, notes });
  }
  return { profile: p, thesis: t, paras, codes, shown, words: count * 90, editedNote };
}

// ---------------------------------------------------------------- scenario plan

export type Op =
  | { readonly kind: "edit-by-hand"; readonly note: number }
  | { readonly kind: "insert"; readonly beforePara: number; readonly refs: CiteRef[]; readonly fresh?: boolean }
  | { readonly kind: "delete"; readonly note: number }
  | { readonly kind: "move"; readonly para: number; readonly beforePara: number }
  | { readonly kind: "locator"; readonly note: number; readonly refs: CiteRef[] }
  | { readonly kind: "bibliography" }
  | { readonly kind: "check" };

export interface Step {
  /** Marker id shown in the document, e.g. "K4". */
  readonly id: string;
  readonly title: string;
  readonly op: Op;
  /** What the user does, in the guide's words (also the marker paragraph's text). */
  readonly instruction: string;
}

/** A marker paragraph: inserted before body paragraph `beforePara` (paras.length: at the end). */
export interface Marker {
  readonly beforePara: number;
  readonly text: string;
}

export interface Plan {
  readonly steps: Step[];
  readonly markers: Marker[];
  /**
   * Works not cited anywhere in the document (K13, K14): the user imports them into both
   * programs first (`ek-kaynaklar-<belge>.json`, CSL JSON). Synthetic, like the document.
   */
  readonly freshWorks: Item[];
}

/**
 * Two new works of the author the document cites with the most different books: the first
 * citation of a work (K13) and another work of the same author right after it (K14).
 */
function freshWorksFor(t: Thesis): Item[] {
  const byAuthor = new Map<string, Item[]>();
  for (const w of t.works) {
    const a = w.creators[0]?.lastName;
    if (a && w.itemType === "book") byAuthor.set(a, [...(byAuthor.get(a) ?? []), w]);
  }
  const model = [...byAuthor.values()].sort((a, b) => b.length - a.length || a[0]!.key.localeCompare(b[0]!.key))[0]![0]!;
  return ["Birinci", "İkinci"].map((n, i) => ({
    ...model,
    key: `YENI${i + 1}`,
    fields: { ...model.fields, title: `Deneme ${n} Yeni Risâle`, date: String(1995 + i), numberOfVolumes: "" },
  }));
}

/** The fresh works as CSL JSON, the format both programs import. */
export function freshWorksJson(P: Plan): string {
  return JSON.stringify(P.freshWorks.map((w) => ({ ...toCsl(w), id: w.key })), null, 1);
}

/**
 * The guide's steps for a layout. Positions are fractions of the document, so every
 * profile has them; works are chosen by their citation pattern (first citation late,
 * several citations, a multi-volume work), deterministically.
 */
export function plan(L: Layout): Plan {
  const { thesis: t, paras } = L;
  const N = L.codes.length;
  const items = (n: number) => t.state.citations[t.found[n - 1]!.id]!.items;
  const byKey = new Map(t.works.map((w) => [w.key, w]));
  const name = (k: string) => {
    const w = byKey.get(k)!;
    return `«${w.fields.title}» (${w.creators[0]?.lastName ?? "—"})`;
  };
  const paraOf = new Map<number, number>();
  paras.forEach((p, i) => p.notes.forEach((n) => paraOf.set(n, i)));
  const notesOf = new Map<string, number[]>();
  for (let n = 1; n <= N; n++) for (const r of items(n)) notesOf.set(r.id, [...(notesOf.get(r.id) ?? []), n]);
  const at = (f: number) => Math.min(N, Math.max(1, Math.round(N * f)));
  const used = new Set<string>();
  const pick = (ok: (k: string, notes: number[]) => boolean, why: string): string => {
    for (const [k, notes] of notesOf) if (!used.has(k) && byKey.get(k)?.itemType === "book" && ok(k, notes)) return (used.add(k), k);
    for (const [k, notes] of notesOf) if (!used.has(k) && ok(k, notes)) return (used.add(k), k);
    throw new Error(`Senaryo için eser bulunamadı: ${why}`);
  };
  const paraAt = (f: number) => paraOf.get(at(f))!;
  /** A new citation of a work: multi-volume works get cilt 1, as İSNAD needs a cilt there. */
  const cite = (k: string, page: string): CiteRef => (Number(byKey.get(k)?.fields.numberOfVolumes ?? 0) > 1 ? { id: k, volume: "1", locator: page } : { id: k, locator: page });
  const where = (r: CiteRef) => `${name(r.id)} ${r.volume ? `cilt ${r.volume}, ` : ""}s. ${r.locator}`;

  const steps: Step[] = [];
  const markers: Marker[] = [];
  const add = (s: Step, marker?: { beforePara: number; text?: string }) => {
    steps.push(s);
    if (marker) markers.push({ beforePara: marker.beforePara, text: marker.text ?? `⟦${s.id}⟧ ${s.title}: ${s.instruction}` });
  };

  add({ id: "K0", title: "Künye'ye çevirme", op: { kind: "check" }, instruction: "Belgeyi Künye ile açın ve Belge sekmesinde \"Künye atıflarına çevir\". (Diğer programda: ilk Refresh.) Örnek dipnotlar aşağıdaki gibi olmalıdır." });

  // K9: a citation edited by hand in Word, before everything else; it must survive every later step.
  const k9 = (() => {
    for (let p = paraAt(0.45); p < paras.length; p++) {
      const n = paras[p]!.notes[0];
      if (n && items(n).length === 1 && !paras[p]!.notes.includes(L.editedNote)) return n;
    }
    throw new Error("Senaryo için dipnot bulunamadı: K9");
  })();
  add(
    { id: "K9", title: "Elle düzenleme", op: { kind: "edit-by-hand", note: k9 }, instruction: `Bu işaretin altındaki paragrafın ilk dipnotunun metninin sonuna, noktadan sonra, " [elle eklendi]" yazın (${name(items(k9)[0]!.id)} atfı). Sonraki bütün adımlarda bu ek kalmalıdır.` },
    { beforePara: paraOf.get(k9)! },
  );
  // K10 needs no step: the generated document has a citation kept as edited (dontUpdate).
  markers.push({ beforePara: paraOf.get(L.editedNote)!, text: `⟦K10⟧ Bu işaretin altındaki paragrafta, metninin sonunda "${EDITED_SUFFIX.trim()}" yazan dipnot daha önce elle düzeltilmiştir. Çevirmeden ve bütün güncellemelerden sonra bu metin değişmemelidir.` });

  // K1: the start of the document; a work first cited past the middle (its old first citation becomes short).
  const k1 = pick((_, ns) => ns.length >= 3 && ns[0]! > N * 0.5 && ns[0]! < N * 0.75, "K1");
  add({ id: "K1", title: "Belgenin başına yeni dipnot", op: { kind: "insert", beforePara: 0, refs: [cite(k1, "15")] }, instruction: `İmleci bu satırın sonuna koyun; ${where(cite(k1, "15"))} ile atıf yapın.` }, { beforePara: 0 });

  // K2: the middle; a work already cited before, not in the neighbouring notes.
  const mid = paraAt(0.5);
  const midNote = paras[mid]!.notes[0]!;
  const k2 = pick((k, ns) => ns.length >= 3 && ns[0]! < midNote - 50 && !items(midNote).some((r) => r.id === k) && !items(Math.max(1, midNote - 1)).some((r) => r.id === k), "K2");
  add({ id: "K2", title: "Belgenin ortasına yeni dipnot", op: { kind: "insert", beforePara: mid, refs: [cite(k2, "20")] }, instruction: `İmleci bu satırın sonuna koyun; ${where(cite(k2, "20"))} ile atıf yapın.` }, { beforePara: mid });

  // K3: the end; a work cited many times.
  const k3 = pick((k, ns) => ns.length >= 4 && !items(N).some((r) => r.id === k), "K3");
  add({ id: "K3", title: "Belgenin sonuna yeni dipnot", op: { kind: "insert", beforePara: paras.length, refs: [cite(k3, "25")] }, instruction: `İmleci bu satırın sonuna koyun; ${where(cite(k3, "25"))} ile atıf yapın.` }, { beforePara: paras.length });

  // K4: just before a work's first citation (≥ 60%): the old first citation becomes short.
  const k4 = pick((_, ns) => ns.length >= 3 && ns[0]! > N * 0.6 && ns[0]! < N * 0.8 && paraOf.get(ns[0]!)! !== mid, "K4");
  const k4para = paraOf.get(notesOf.get(k4)![0]!)!;
  add({ id: "K4", title: "İlk atıftan önce yeni atıf", op: { kind: "insert", beforePara: k4para, refs: [cite(k4, "77")] }, instruction: `İmleci bu satırın sonuna koyun; ${where(cite(k4, "77"))} ile atıf yapın. Bu eserin şimdiye kadarki ilk atfı aşağıdaki paragraftadır; o atıf kısa biçime dönmelidir.` }, { beforePara: k4para });

  // K5: delete a work's first citation (a note with that work alone, ~30%): its next citation becomes full.
  let k5note = 0;
  const k5 = pick((_, ns) => {
    const n = ns[0]!;
    if (n < N * 0.3 || n > N * 0.45 || ns.length < 3 || items(n).length !== 1) return false;
    k5note = n;
    return true;
  }, "K5");
  add({ id: "K5", title: "İlk atfı silme", op: { kind: "delete", note: k5note }, instruction: `Bu işaretin altındaki paragrafta ${name(k5)} eserini gösteren dipnotun numarasını (metindeki üst simgeyi) seçip silin. Bu, eserin ilk atfıdır; sonraki atfı tam biçime dönmelidir.` }, { beforePara: paraOf.get(k5note)! });

  // K6: move a paragraph holding a work's first citation (~20%) to ~85%.
  let k6para = -1;
  const k6 = pick((_, ns) => {
    const p = paraOf.get(ns[0]!)!;
    if (ns[0]! < N * 0.18 || ns[0]! > N * 0.3 || ns.length < 3 || ns[1]! > N * 0.8) return false;
    if ([k1, k2, k3, k4, k5].some((k) => paras[p]!.notes.some((n) => items(n).some((r) => r.id === k)))) return false;
    k6para = p;
    return true;
  }, "K6");
  const k6to = paraAt(0.85);
  add(
    { id: "K6", title: "Dipnotu taşıma", op: { kind: "move", para: k6para, beforePara: k6to }, instruction: `Bu işaretin altındaki paragrafı (dipnotlarıyla, paragraf işareti dahil) kesin ve ⟦K6-hedef⟧ satırının altına yapıştırın. Paragrafta ${name(k6)} eserinin ilk atfı var; taşınınca eserin sonraki atfı tam biçime, taşınan atıf kısa biçime dönmelidir.` },
    { beforePara: k6para },
  );
  markers.push({ beforePara: k6to, text: "⟦K6-hedef⟧ K6 adımında kesilen paragrafı bu satırın altına yapıştırın." });

  // K7: change the cilt and page of a multi-volume work's citation (~70%).
  let k7note = 0;
  for (let n = at(0.7); n < N && !k7note; n++) {
    const its = items(n);
    if (its.length === 1 && its[0]!.volume && !used.has(its[0]!.id) && Number(byKey.get(its[0]!.id)?.fields.numberOfVolumes ?? 0) > 1) k7note = n;
  }
  if (!k7note) throw new Error("Senaryo için çok ciltli eser bulunamadı: K7");
  const k7ref = items(k7note)[0]!;
  used.add(k7ref.id);
  const vols = Number(byKey.get(k7ref.id)!.fields.numberOfVolumes);
  const newVol = String(Number(k7ref.volume) >= vols ? 1 : Number(k7ref.volume) + 1);
  add(
    { id: "K7", title: "Cilt ve sayfa değiştirme", op: { kind: "locator", note: k7note, refs: [{ ...k7ref, volume: newVol, locator: "123" }] }, instruction: `Bu işaretin altındaki paragrafta ${name(k7ref.id)} eserine yapılan atfın cildini ${k7ref.volume} yerine ${newVol}, sayfasını ${k7ref.locator} yerine 123 yapın.` },
    { beforePara: paraOf.get(k7note)! },
  );

  // K8: one footnote with two sources (~40%).
  const p8 = paraAt(0.4);
  const n8 = paras[p8]!.notes[0]!;
  const k8a = pick((k, ns) => ns.length >= 2 && ns[0]! < n8 - 20 && !items(n8).some((r) => r.id === k), "K8a");
  const k8b = pick((k, ns) => ns.length >= 2 && ns[0]! < n8 - 20 && !items(n8).some((r) => r.id === k), "K8b");
  add({ id: "K8", title: "Bir dipnota birden fazla kaynak", op: { kind: "insert", beforePara: p8, refs: [cite(k8a, "30"), cite(k8b, "31")] }, instruction: `İmleci bu satırın sonuna koyun; tek dipnotta iki kaynak: ${where(cite(k8a, "30"))} ve ${where(cite(k8b, "31"))}.` }, { beforePara: p8 });

  // K13, K14: a work cited for the first time (~55%), then another work of the same author
  // in the next paragraph (~57%). The works come from ek-kaynaklar-<belge>.json.
  const freshWorks = freshWorksFor(t);
  const [f1, f2] = freshWorks as [Item, Item];
  const freshName = (w: Item) => `«${w.fields.title}» (${w.creators[0]?.lastName ?? "—"})`;
  const p13 = paraAt(0.55);
  const p14 = Math.max(p13 + 1, paraAt(0.57));
  add({ id: "K13", title: "Bir esere ilk atıf", op: { kind: "insert", beforePara: p13, refs: [{ id: f1.key, locator: "40" }], fresh: true }, instruction: `Önce (bir kez, K0'dan önce) ek-kaynaklar dosyasını kütüphaneye aktarın. İmleci bu satırın sonuna koyun; ${freshName(f1)} s. 40 ile atıf yapın. Bu eser belgede ilk kez geçer: tam künye yazılmalıdır.` }, { beforePara: p13 });
  add({ id: "K14", title: "Aynı müellifin başka eseri", op: { kind: "insert", beforePara: p14, refs: [{ id: f2.key, locator: "41" }], fresh: true }, instruction: `İmleci bu satırın sonuna koyun; ${freshName(f2)} s. 41 ile atıf yapın. Aynı müellifin K13'teki eserinden sonra gelir; müellif adı ve kısaltma kuralı beklenen dosyadaki gibi olmalıdır.` }, { beforePara: p14 });

  add({ id: "K11", title: "Kaynakça güncelleme", op: { kind: "bibliography" }, instruction: "Belgenin sonundaki kaynakçayı güncelleyin." });
  add({ id: "K12", title: "Nihai denetim", op: { kind: "check" }, instruction: "Bütün atıfları ve kaynakçayı baştan doğrulayın (Künye: Nihai denetim; diğer program: Refresh)." });

  markers.push({ beforePara: paraAt(0.52), text: "⟦YAZ⟧ Uzun süreli yazım denemesi: imleci bu satırın sonuna koyup yazın." });
  return { steps, markers, freshWorks };
}

// ---------------------------------------------------------------- expected texts

export interface Expectation {
  readonly step: Step;
  /** Footnotes whose text changed in this step (number after the step, text before, text after). */
  readonly changed: { note: number; before: string | null; after: string }[];
  readonly totalNotes: number;
  readonly bibliography?: { entries: number; added: string[]; first: string[] };
  /** For the check steps: sample footnotes to compare in full (number, text). */
  readonly samples?: { note: number; text: string }[];
}

/** The pane's conversion of the fields, without Word (parseZoteroField + fromCsl, one id a field). */
export function convertedState(L: Layout): { state: DocState; ids: string[] } {
  const state = emptyState();
  const ids: string[] = [];
  L.codes.forEach((code, i) => {
    const f = parseZoteroField(code);
    if (f?.kind !== "citation") throw new Error(`Alan ${i + 1} okunamadı.`);
    const works: Record<string, Item> = {};
    const refs: CiteRef[] = f.works.map((w) => {
      const item = state.items[w.key ?? ""] ?? fromCsl({ ...w.data }, "belge", w.key);
      works[item.key] = item;
      return { ...w.ref, id: item.key };
    });
    const id = `k${String(i).padStart(6, "0")}`;
    putCitation(state, id, refs, works);
    if (f.edited && f.text.trim()) state.citations[id]!.override = f.text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    ids.push(id);
  });
  return { state, ids };
}

/**
 * Applies the plan's steps in order to the converted state with Künye's engine (one warm
 * Renderer, which the incremental tests hold equal to a full run) and lists, for every
 * step, the footnotes whose text changed.
 */
export function expectations(L: Layout, P: Plan, styleXml: string, locales: (l: string) => string | undefined): Expectation[] {
  const { state, ids } = convertedState(L);
  const keyOf = (generatorKey: string) => `B${generatorKey}`.toUpperCase();
  // Body paragraphs and their citation ids, in order; moves and inserts edit this list.
  let order: { id: string; para: number }[] = ids.map((id, i) => ({ id, para: L.paras.findIndex((p) => p.notes.includes(i + 1)) }));
  const renderer = new Renderer(styleXml, locales);
  const handEdited = new Map<string, string>();
  const render = () => {
    const found: FoundCitation[] = order.map((o, i) => ({ id: o.id, noteIndex: i + 1, text: "" }));
    const p = planRefresh(state, found, renderer, true);
    const text = new Map(order.map((o) => [o.id, handEdited.get(o.id) ?? htmlToText(p.updates.get(o.id) ?? "")]));
    return { text, bib: p.bibliography?.entries.map((e) => htmlToText(e.html)) ?? [] };
  };
  const positionBefore = (para: number) => {
    const i = order.findIndex((o) => o.para >= para);
    return i < 0 ? order.length : i;
  };
  let prev = render();
  const out: Expectation[] = [];
  let next = 0;
  for (const step of P.steps) {
    const op = step.op;
    const idAt = (note: number) => ids[note - 1]!;
    if (op.kind === "insert") {
      const id = `y${next++}`;
      const fresh = op.fresh ? Object.fromEntries(P.freshWorks.map((w) => [keyOf(w.key), { ...w, key: keyOf(w.key) }])) : {};
      putCitation(state, id, op.refs.map((r) => ({ ...r, id: keyOf(r.id) })), fresh);
      order.splice(positionBefore(op.beforePara), 0, { id, para: op.beforePara - 0.5 });
    } else if (op.kind === "delete") {
      order = order.filter((o) => o.id !== idAt(op.note));
    } else if (op.kind === "move") {
      const moved = order.filter((o) => o.para === op.para);
      order = order.filter((o) => o.para !== op.para);
      order.splice(positionBefore(op.beforePara), 0, ...moved.map((o) => ({ ...o, para: op.beforePara - 0.25 })));
    } else if (op.kind === "locator") {
      putCitation(state, idAt(op.note), op.refs.map((r) => ({ ...r, id: keyOf(r.id) })), {});
    } else if (op.kind === "edit-by-hand") {
      handEdited.set(idAt(op.note), `${prev.text.get(idAt(op.note))} [elle eklendi]`);
    }
    const now = render();
    const changed: Expectation["changed"] = [];
    order.forEach((o, i) => {
      const before = prev.text.get(o.id) ?? null;
      const after = now.text.get(o.id)!;
      if (before !== after) changed.push({ note: i + 1, before, after });
    });
    const added = now.bib.filter((e) => !prev.bib.includes(e));
    const check = op.kind === "bibliography" || op.kind === "check";
    // Samples: the first notes, the middle, the last, and the citations kept as edited.
    const pickNotes = [1, 2, 3, Math.ceil(order.length / 2), order.length, ...order.flatMap((o, i) => (handEdited.has(o.id) || state.citations[o.id]?.override ? [i + 1] : []))];
    const samples = op.kind === "check" ? [...new Set(pickNotes)].sort((a, b) => a - b).map((n) => ({ note: n, text: now.text.get(order[n - 1]!.id)! })) : undefined;
    out.push({ step, changed, totalNotes: order.length, ...(check || added.length ? { bibliography: { entries: now.bib.length, added, first: now.bib.slice(0, 3) } } : {}), ...(samples ? { samples } : {}) });
    prev = now;
  }
  return out;
}

/** The expectations as the Markdown file that goes with a document. */
export function expectationsMarkdown(L: Layout, E: Expectation[], commit: string): string {
  const lines = [
    `# Beklenen sonuçlar: ${L.profile.id}`,
    "",
    `Belge: \`${L.profile.id}.docx\` (≈${L.profile.pages} sayfa tahmini, ${L.codes.length} dipnot). Stil: İSNAD 2 dipnotlu, Türkçe.`,
    `Künye'nin çekirdek motoruyla hesaplandı (commit ${commit}); adımlar kılavuzdaki sırayla ve birikerek uygulanır.`,
    "Dipnot numaraları o adımdan sonraki numaralardır. Burada yazmayan dipnotların metni o adımda değişmemelidir.",
    "Word'de görünen metin biçim (italik) dışında burada yazandan farklıysa ölçüm formuna yazın: bu bir doğruluk hatasıdır.",
    "",
    "Bu beklentiler yalnız Künye içindir; diğer programın İSNAD stili farklı biçim üretebilir.",
    "",
  ];
  for (const e of E) {
    lines.push(`## ${e.step.id}: ${e.step.title}`, "", e.step.instruction, "", `Dipnot sayısı bu adımdan sonra: ${e.totalNotes}.`, "");
    if (e.step.id === "K0") lines.push("Çevirmeden sonra bütün dipnotlar Künye'nin metniyle yazılır (K10 dışında).", "");
    else if (!e.changed.length) lines.push("Hiçbir dipnotun metni değişmemelidir.", "");
    else {
      lines.push(`Metni değişen dipnotlar (${e.changed.length}):`, "");
      for (const c of e.changed.slice(0, 12)) lines.push(`- **${c.note}.** ${c.after}${c.before ? `  \n  önce: ${c.before}` : "  \n  (yeni dipnot)"}`);
      if (e.changed.length > 12) lines.push(`- … ve ${e.changed.length - 12} dipnot daha (bunlar yalnız numara kaymasıyla değil, metinle değişir).`);
      lines.push("");
    }
    if (e.bibliography) {
      lines.push(`Kaynakça: ${e.bibliography.entries} girdi.${e.bibliography.added.length ? " Yeni ya da değişen girdiler:" : ""}`, "");
      for (const a of e.bibliography.added.slice(0, 6)) lines.push(`- ${a}`);
      if (e.bibliography.added.length) lines.push("");
      lines.push("İlk üç girdi:", "", ...e.bibliography.first.map((a) => `- ${a}`), "");
    }
    if (e.samples) {
      lines.push("Örnek dipnotlar (tam metin):", "", ...e.samples.map((x) => `- **${x.note}.** ${x.text}`), "");
    }
  }
  return lines.join("\n");
}
