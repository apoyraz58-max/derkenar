/**
 * Thin wrapper around citeproc-js, the CSL processor Zotero itself uses.
 * One Renderer per (style, locale); items are swapped in without rebuilding it.
 */
import { SENTENCE, joiners, writeJoiners } from "./ayirac.js";
import CSL from "citeproc";
import { composeLocator } from "./isnadmodes.js";
import type { CiteRef, CslItem } from "./types.js";

/**
 * Sort form of a name or title: the ayn and hamza signs and apostrophes do not
 * count ("ʿAbduh" under A, not after Z), nor does a leading Arabic article
 * ("el-Mustaṣfâ" under M), as in DİA and library catalogues.
 */
export function sortForm(s: string): string {
  return s.replace(/[ʿʾ‘’'`ʼʻ]/g, "").replace(/^\s*(?:el|er|ez|es|eş|en|et|ed|eṭ|eṣ|eḍ|eẓ|eż|al|ar|az|as|an|at|ad)-(?=\p{L})/iu, "");
}
type Compare = (a: string, b: string) => number;
const csl = CSL as { getSortCompare: (this: unknown, locale?: string) => Compare };
const baseCompare = csl.getSortCompare;
csl.getSortCompare = function (this: unknown, locale?: string) {
  const cmp = baseCompare.call(this, locale);
  return (a: string, b: string) => cmp(sortForm(a), sortForm(b));
};

export interface StyleMeta {
  readonly title: string;
  readonly note: boolean;
  readonly defaultLocale?: string;
  readonly hasBibliography: boolean;
  /** An İSNAD style: Künye's İSNAD rules (a.mlf., b.y./y.y., output tidying) apply only to these. */
  readonly isnad: boolean;
  /**
   * The output depends on note numbers: ibid. ("a.g.e."), near-note or the number of the
   * first note. Without them (both İSNAD styles) only the order counts, and citeproc is
   * given one note number for every footnote: deleting or adding a note near the start
   * then no longer makes it re-evaluate every later citation (docs/BENCHMARKS.md).
   */
  readonly noteNumbers: boolean;
}

/** Positions and variables through which note numbers reach a style's output. */
const NOTE_NUMBER_USE = /\bposition="[^"]*\b(?:ibid|ibid-with-locator|near-note)\b|first-reference-note-number/;

export function styleMeta(xml: string): StyleMeta {
  const title = /<title>([^<]*)<\/title>/.exec(xml)?.[1]?.trim() ?? "Adsız stil";
  const cls = /<style\b[^>]*\bclass="([^"]+)"/.exec(xml)?.[1];
  const defaultLocale = /<style\b[^>]*\bdefault-locale="([^"]+)"/.exec(xml)?.[1];
  return { title: decodeXml(title), note: cls === "note", defaultLocale, hasBibliography: /<bibliography\b/.test(xml), isnad: /İSNAD|ISNAD/i.test(title), noteNumbers: NOTE_NUMBER_USE.test(xml) };
}

function decodeXml(text: string): string {
  return text.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'");
}

/** A citation in document order. noteIndex: footnote number (1…), 0 in the body. */
export interface OrderedCitation {
  readonly id: string;
  readonly items: readonly CiteRef[];
  readonly noteIndex: number;
}

export interface Bibliography {
  /** heading: a section title ("Kitaplar") when the bibliography is divided by kind. */
  readonly entries: { readonly ids: string[]; readonly html: string; readonly heading?: boolean }[];
  readonly hangingIndent: boolean;
  readonly lineSpacing: number;
  readonly entrySpacing: number;
  readonly secondFieldAlign: boolean;
}

export const MISSING = "[Kaynak bulunamadı]";

type Locales = (lang: string) => string | undefined;

interface Engine {
  opt: { development_extensions: Record<string, boolean>; xclass?: string };
  rebuildProcessorState(citations: unknown[], mode: string, uncited?: string[]): [string, number, string][];
  processCitationCluster(citation: unknown, pre: [string, number][], post: [string, number][], flag?: unknown): [{ bibchange: boolean }, [number, string, string][]];
  makeBibliography(section?: Record<string, unknown>): false | [Record<string, unknown>, string[]];
  previewCitationCluster(citation: unknown, pre: unknown[], post: unknown[], mode: string): string;
  updateItems(ids: string[]): void;
  updateUncitedItems(ids: string[]): void;
  setOutputFormat(mode: string): void;
}

/** A citation as citeproc gets it, with what decides its output. */
interface Prepared {
  readonly id: string;
  readonly noteIndex: number;
  /** citeproc's input for the citation's items (locators, prefixes, a.mlf.). */
  readonly sig: string;
  readonly citation: { citationID: string; citationItems: Record<string, unknown>[]; properties: { noteIndex: number } };
  readonly itemIds: readonly string[];
}

/** How the last renderCitations worked (the pane's measurement record, tests). */
export interface RenderRun {
  /** full: every citation in order; incremental: only the changed ones; none: nothing had changed. */
  readonly mode: "full" | "incremental" | "none";
  /** citeproc calls for single citations (incremental). */
  readonly calls: number;
  /** Why the run was full. */
  readonly reason?: string;
  /** Citations citeproc wrote again (a changed text or a changed position). */
  readonly rendered: number;
}

/**
 * At most this many single-citation calls in one incremental run; more changes at once
 * (a pasted chapter, a converted document) are cheaper as one full run.
 */
export const INCREMENTAL_LIMIT = 40;

/** Lets a long full run give the pane back between citations (see Renderer.rebuildSliced). */
export type Yield = () => Promise<void>;

export class Renderer {
  readonly meta: StyleMeta;
  private items: Record<string, CslItem> = {};
  /** Made again for every full run: citeproc's registry keeps old sort keys and names of changed works. */
  private engine: Engine;
  private readonly sys: { retrieveLocale: (l: string) => string | undefined; retrieveItem: (id: string) => CslItem };
  private readonly xml: string;
  /** A second processor for previews: holds only the previewed works (KI-052). */
  private previewEngine: Engine | null = null;

  // ---- Incremental state: what citeproc holds now, and what it wrote.
  /** Citations citeproc holds, in its order; null: nothing yet (or after an error). */
  private held: { id: string; noteIndex: number; sig: string; itemIds: readonly string[] }[] | null = null;
  /** citeproc's text of every held citation, tidied. */
  private outputs = new Map<string, string>();
  /** Each work's CSL as last given (to see which works changed). */
  private itemSigs = new Map<string, string>();
  /** Works whose data changed since citeproc last saw them. */
  private changedItems = new Set<string>();
  /** Each work's names, dates, titles and type as last given (see ambiguityKey). */
  private itemAmbig = new Map<string, string>();
  /** A changed work's names, dates, titles or type changed: disambiguation may change elsewhere. */
  private ambiguityChanged = false;
  private uncitedSig = "";
  /** Bibliography of the held state; null: to be made again. */
  private bib: Bibliography | null | undefined = undefined;
  /** Bumped whenever citeproc's state may change: a bibliography being made in slices is then stale. */
  private stateVersion = 0;
  /** Numbered styles and unsorted bibliographies: the order of first citations is the bibliography's order. */
  private readonly numbered: boolean;
  /** The style's output does not depend on what order citeproc saw the citations in. */
  readonly incrementalSafe: boolean;
  /**
   * citeproc's paged bibliography gives the same entries as one call: not when an entry depends
   * on the one before it (subsequent-author-substitute) or on parallel or consolidated entries.
   */
  private readonly pageable: boolean;
  /** How the last renderCitations worked. */
  lastRun: RenderRun = { mode: "none", calls: 0, rendered: 0 };

  private readonly lang: string;

  /** The language the citations are written in ("tr-TR", "en-US"). */
  get language(): string {
    return this.lang;
  }

  constructor(styleXml: string, locales: Locales, lang?: string) {
    this.meta = styleMeta(styleXml);
    this.lang = lang ?? this.meta.defaultLocale ?? "tr-TR";
    const sys = {
      retrieveLocale: (l: string) => locales(l) ?? locales(l.split("-")[0] ?? l) ?? locales("en-US"),
      retrieveItem: (id: string) => this.items[id] ?? { id, type: "document", title: MISSING },
    };
    this.sys = sys;
    // English İSNAD writes EI3's article with the surname ("al-Bukhārī, Abū ʿAbdallāh …") and files it under B.
    this.xml = this.meta.isnad && /^en/.test(this.lang) && !/demote-non-dropping-particle=/.test(styleXml) ? styleXml.replace(/<style\b/, '<style demote-non-dropping-particle="sort-only"') : styleXml;
    // Numbered styles, and bibliographies without a sort, follow the order of first citations.
    const bibXml = styleXml.slice(styleXml.indexOf("<bibliography"));
    this.numbered = /variable="citation-number"/.test(styleXml) || (styleXml.includes("<bibliography") && !/<sort\b/.test(bibXml));
    // Given-name disambiguation ("Ş. Doğan") comes out differently citation by citation than in
    // a full run (an editor's surname counts): such styles render in full (test/incremental.test.ts).
    this.incrementalSafe = !/disambiguate-add-givenname="true"/.test(styleXml);
    this.pageable = !/subsequent-author-substitute|parallel-first|parallel-last|consolidate-containers/.test(styleXml);
    this.engine = this.newEngine();
  }

  private newEngine(): Engine {
    const Engine = (CSL as unknown as { Engine: new (...args: unknown[]) => Engine }).Engine;
    const engine = new Engine(this.sys, this.xml, this.lang, true);
    engine.opt.development_extensions.wrap_url_and_doi = false;
    return engine;
  }

  /** citeproc holds the document's citations: a change costs only the changed citations. */
  get warm(): boolean {
    return this.held !== null;
  }

  setItems(items: Record<string, CslItem>): void {
    this.stateVersion++;
    this.items = {};
    for (const [id, item] of Object.entries(items)) {
      const view = this.view(id, item);
      this.items[id] = view;
      const sig = JSON.stringify(view);
      const before = this.itemSigs.get(id);
      if (before !== undefined && before !== sig) {
        this.changedItems.add(id);
        if (this.itemAmbig.get(id) !== ambiguityKey(view)) this.ambiguityChanged = true;
      }
      this.itemSigs.set(id, sig);
      this.itemAmbig.set(id, ambiguityKey(view));
    }
  }

  /** Preview with temporary works without changing the document or its update cache. */
  previewWithItems(items: Record<string, CslItem>, refs: readonly CiteRef[]): string {
    const documentItems = this.items;
    this.items = {};
    try {
      for (const [id, item] of Object.entries(items)) this.items[id] = this.view(id, item);
      return this.preview(refs);
    } finally {
      this.items = documentItems;
    }
  }

  private view(id: string, item: CslItem): CslItem {
    const view = clampLong({ ...item, id }) as CslItem;
    // İSNAD 2, Kitap-Elektronik: the format precedes the publisher.
    // The publication place stays in the catalog and exchange data.
    if (this.meta.isnad && view.type === "book" && typeof view.medium === "string" && /^(pdf|epub)$/i.test(view.medium.trim())) {
      delete view["publisher-place"];
    }
    return view;
  }

  /** A fingerprint of each work's data as citeproc sees it (the document's render signature). */
  itemSignature(id: string): string {
    return this.itemSigs.get(id) ?? "";
  }

  private prepare(citations: readonly OrderedCitation[]): Prepared[] {
    const numbers = this.meta.noteNumbers;
    return citations.map((c) => {
      const joints = joiners(c.items);
      const citationItems = c.items.map((r, i) => this.citeItem(r, i === 0 || joints[i] === ".", i > 0 && joints[i] === "."));
      // Notes stay notes (1) and text stays text (0); the number itself only where the style reads it.
      const noteIndex = numbers || c.noteIndex <= 0 ? c.noteIndex : 1;
      return { id: c.id, noteIndex, sig: JSON.stringify(citationItems), citation: { citationID: c.id, citationItems, properties: { noteIndex } }, itemIds: c.items.map((r) => r.id) };
    });
  }

  private finish(raw: string): string {
    if (!this.meta.isnad) return writeJoiners(this.tidy(raw));
    const html = writeJoiners(noRepeatedName(this.tidy(raw)));
    return this.meta.note ? html : isnadInTextDates(html);
  }

  /**
   * Renders the citations in document order, so first/later citations, ibid. and
   * disambiguation come out right. Returns id → HTML for every citation.
   *
   * When citeproc already holds the document (an earlier call), only what changed is
   * given to it again: an added, edited or moved citation, a deleted one, changed note
   * numbers or changed work data. citeproc itself re-evaluates the positions of all
   * citations in each such call and rewrites those whose text changes (a later citation
   * that becomes the first, a.mlf., ibid.), so the result is the same as a full run; the
   * tests compare the two (test/incremental.test.ts). `full` (or a first call, a changed
   * uncited list, too many changes, an error) renders everything from the start.
   */
  renderCitations(citations: readonly OrderedCitation[], uncited: readonly string[] = [], full = false): Map<string, string> {
    this.stateVersion++;
    const next = this.prepare(citations);
    let reason = this.reasonFor(next, uncited, full);
    if (!reason) {
      try {
        const done = this.incremental(next);
        if (done) return this.collect(next);
        reason = "çok değişiklik";
      } catch {
        reason = "hata";
      }
    }
    this.rebuild(next, uncited);
    this.lastRun = { mode: "full", calls: 0, reason, rendered: next.length };
    return this.collect(next);
  }

  /**
   * Why renderCitations(citations, uncited) would render everything; "" when it can give
   * citeproc only what changed (or nothing). The pane asks first and renders a long
   * document in slices (rebuildSliced) instead of holding Word up. setItems first.
   */
  needsFull(citations: readonly OrderedCitation[], uncited: readonly string[] = []): string {
    return this.reasonFor(this.prepare(citations), uncited, false);
  }

  private reasonFor(next: readonly Prepared[], uncited: readonly string[], full: boolean): string {
    if (full) return "zorla";
    const held = this.held;
    if (held === null) return "ilk";
    // With no remaining cluster citeproc cannot unregister the last cited works incrementally.
    if (held.length && !next.length) return "son atıf silindi";
    if (JSON.stringify(uncited) !== this.uncitedSig) return "kaynakçaya eklenen";
    // No citation brings a work that is only in the bibliography: its new data needs a full run.
    if (this.changedItems.size) {
      const cited = new Set(next.flatMap((c) => c.itemIds));
      if (uncited.some((id) => this.changedItems.has(id) && !cited.has(id))) return "kaynak bilgisi";
    }
    // citeproc re-disambiguates only the changed work: another work's "Ş. Doğan" could stay
    // "Ş. Doğan" where a full run writes "Doğan" (test/incremental.test.ts found it).
    if (this.ambiguityChanged) {
      const known = new Set([...held.flatMap((c) => c.itemIds), ...uncited]);
      if ([...this.changedItems].some((id) => known.has(id))) return "kaynak bilgisi";
    }
    if (!this.incrementalSafe) {
      const unchanged = next.length === held.length && next.every((c, i) => c.id === held[i]!.id && c.sig === held[i]!.sig && c.noteIndex === held[i]!.noteIndex) && !next.some((c) => c.itemIds.some((id) => this.changedItems.has(id)));
      if (!unchanged) return "stil";
    }
    return "";
  }

  /**
   * The same full run as renderCitations(…, true), one citation at a time, giving the
   * event loop back (`pause`) whenever a slice took `budgetMs`: the pane stays usable while
   * a long document is rendered (KI-051). Returns false when `cancelled` said stop, or when
   * another run replaced the processor meanwhile (citeproc then holds that run's state).
   */
  async rebuildSliced(citations: readonly OrderedCitation[], uncited: readonly string[], pause: Yield, cancelled: () => boolean = () => false, budgetMs = 12): Promise<boolean> {
    this.stateVersion++;
    const next = this.prepare(citations);
    this.held = null;
    this.outputs.clear();
    this.bib = undefined;
    const engine = this.newEngine();
    this.engine = engine;
    const outputs = new Map<string, string>();
    engine.updateItems([...new Set(next.flatMap((c) => c.itemIds))]);
    engine.setOutputFormat("html");
    const assume = (CSL as unknown as { ASSUME_ALL_ITEMS_REGISTERED: unknown }).ASSUME_ALL_ITEMS_REGISTERED;
    const pre: [string, number][] = [];
    let slice = performance.now();
    for (const c of next) {
      const [, changed] = engine.processCitationCluster(c.citation, pre, [], assume);
      pre.push([c.id, c.noteIndex]);
      for (const [, html, id] of changed) outputs.set(id ?? "", html);
      if (performance.now() - slice > budgetMs) {
        await pause();
        if (this.engine !== engine) return false;
        if (cancelled()) {
          this.engine = this.newEngine();
          return false;
        }
        slice = performance.now();
      }
    }
    engine.updateUncitedItems([...uncited]);
    this.outputs = new Map([...outputs].map(([id, html]) => [id, this.finish(html)]));
    this.held = next.map((c) => ({ id: c.id, noteIndex: c.noteIndex, sig: c.sig, itemIds: c.itemIds }));
    this.uncitedSig = JSON.stringify(uncited);
    this.changedItems.clear();
    this.ambiguityChanged = false;
    this.lastRun = { mode: "full", calls: 0, reason: "arka planda", rendered: next.length };
    return true;
  }

  private rebuild(next: readonly Prepared[], uncited: readonly string[]): void {
    this.outputs.clear();
    this.held = null;
    this.bib = undefined;
    this.engine = this.newEngine();
    for (const [id, , html] of this.engine.rebuildProcessorState(
      next.map((c) => c.citation),
      "html",
      [...uncited],
    ))
      this.outputs.set(id, this.finish(html));
    this.held = next.map((c) => ({ id: c.id, noteIndex: c.noteIndex, sig: c.sig, itemIds: c.itemIds }));
    this.uncitedSig = JSON.stringify(uncited);
    this.changedItems.clear();
    this.ambiguityChanged = false;
  }

  /** Gives citeproc only what changed; false: too much changed (do a full run). */
  private incremental(next: readonly Prepared[]): boolean {
    const held = this.held!;
    const before = new Map(held.map((c) => [c.id, c]));
    const changedItems = this.changedItems;
    const cites = (c: Prepared) => c.itemIds.some((id) => changedItems.has(id));
    // Added or edited citations each need a call of their own.
    const work = next.filter((c) => before.get(c.id)?.sig !== c.sig);
    const nextIds = new Set(next.map((c) => c.id));
    const removed = held.some((c) => !nextIds.has(c.id));
    const kept = next.filter((c) => before.has(c.id));
    const heldKept = held.filter((h) => nextIds.has(h.id));
    const moved = kept.length !== heldKept.length || kept.some((c, i) => c.id !== heldKept[i]!.id || before.get(c.id)!.noteIndex !== c.noteIndex);
    const dataChanged = next.some(cites);
    if (work.length > INCREMENTAL_LIMIT) return false;
    if (!work.length && !removed && !moved && !dataChanged) {
      this.lastRun = { mode: "none", calls: 0, rendered: 0 };
      this.held = next.map((c) => ({ id: c.id, noteIndex: c.noteIndex, sig: c.sig, itemIds: c.itemIds }));
      return true;
    }
    if (dataChanged) {
      // citeproc keeps the works it has read: read the changed ones again (all cited, in one list).
      this.engine.updateItems([...new Set(next.flatMap((c) => c.itemIds))]);
    }
    // Nothing added or edited, but deleted, moved, renumbered or with changed data: one call on
    // a citation at the first place that changed lets citeproc re-evaluate the whole order.
    if (!work.length) {
      const pivot = next.find((c, i) => cites(c) || held[i]?.id !== c.id || held[i]?.noteIndex !== c.noteIndex) ?? next[0];
      if (pivot) work.push(pivot);
    }
    // A call re-reads only the works of its own citation: each other work whose data changed
    // needs one too, else the bibliography keeps its old entry (two records completed at once).
    if (dataChanged) {
      const covered = new Set(work.flatMap((c) => c.itemIds));
      for (const c of next) {
        if (!c.itemIds.some((id) => changedItems.has(id) && !covered.has(id))) continue;
        work.push(c);
        for (const id of c.itemIds) covered.add(id);
      }
      if (work.length > INCREMENTAL_LIMIT) return false;
    }
    const known = new Set(held.filter((c) => nextIds.has(c.id)).map((c) => c.id));
    let rendered = 0;
    const citedSet = (list: readonly { itemIds: readonly string[] }[]) => [...new Set(list.flatMap((c) => c.itemIds))].sort().join("\u0000");
    let bibChanged = dataChanged || this.numbered || citedSet(held) !== citedSet(next);
    for (const c of work) {
      const pre: [string, number][] = [];
      const post: [string, number][] = [];
      let after = false;
      for (const o of next) {
        if (o.id === c.id) {
          after = true;
          continue;
        }
        if (!known.has(o.id)) continue;
        (after ? post : pre).push([o.id, o.noteIndex]);
      }
      const [info, changed] = this.engine.processCitationCluster(c.citation, pre, post);
      if (info.bibchange) bibChanged = true;
      known.add(c.id);
      rendered += changed.length;
      for (const [, html, id] of changed) this.outputs.set(id, this.finish(html));
    }
    for (const id of before.keys()) if (!nextIds.has(id)) this.outputs.delete(id);
    if (bibChanged) this.bib = undefined;
    this.held = next.map((c) => ({ id: c.id, noteIndex: c.noteIndex, sig: c.sig, itemIds: c.itemIds }));
    this.changedItems.clear();
    this.ambiguityChanged = false;
    this.lastRun = { mode: "incremental", calls: work.length, rendered };
    return true;
  }

  private collect(next: readonly Prepared[]): Map<string, string> {
    const out = new Map<string, string>();
    for (const c of next) {
      const html = this.outputs.get(c.id);
      // citeproc wrote nothing for a held citation: not expected; a full run is the safe answer.
      if (html === undefined) throw new Error(`citeproc gave no text for citation ${c.id}`);
      out.set(c.id, html);
    }
    return out;
  }

  /**
   * What a new citation would look like, as a first citation (does not change the
   * document's processor). A small processor of its own holds only the previewed works,
   * so the cost does not grow with the document (KI-052).
   */
  preview(refs: readonly CiteRef[], noteIndex = 1): string {
    const joints = joiners(refs);
    const citation = { citationItems: refs.map((r, i) => this.citeItem(r, i === 0 || joints[i] === ".", i > 0 && joints[i] === ".")), properties: { noteIndex } };
    this.previewEngine ??= this.newEngine();
    // Read the works again each time: their data may have changed since the last preview.
    this.previewEngine.updateItems([...new Set(refs.map((r) => r.id))]);
    return writeJoiners(this.tidy(this.previewEngine.previewCitationCluster(citation, [], [], "html")));
  }

  /**
   * Cilt and sayfa: İSNAD writes "1/45"; a note style otherwise "1:45"
   * (Chicago); an in-text style "Cilt 1, s. 45" (APA).
   */
  private citeItem(r: CiteRef, first = false, sentence = false): Record<string, unknown> {
    const item = toCiteItem(r, this.lang);
    // The citation carries its own headword. Do not print the record's title as well.
    if (r.madde?.trim() && this.meta.isnad && this.items[r.id]?.type === "entry-dictionary") item.label = "sub verbo";
    // A footnote starts a sentence: "Bk. Gazzâlî, …" (the user types "bk.").
    if (first && this.meta.note && typeof item.prefix === "string") item.prefix = item.prefix.replace(/^(\s*)(\p{Ll})/u, (_, sp: string, c: string) => sp + c.toLocaleUpperCase(/^en/.test(this.lang) ? "en" : "tr"));
    if (sentence && this.meta.note && typeof item.prefix === "string") item.prefix = SENTENCE + item.prefix.trimStart();
    const vol = r.volume?.trim();
    if (this.meta.isnad || !vol || !r.locator || (r.label ?? "page") !== "page" || composeLocator(r)) return item;
    if (this.meta.note) item.locator = `${vol}:${r.locator}`;
    else {
      item.locator = `${vol}, ${/^en/.test(this.lang) ? "p." : "s."} ${r.locator}`;
      item.label = "volume";
    }
    return item;
  }

  private tidy(html: string): string {
    if (!this.meta.isnad) return html;
    const out = isnadTidy(html);
    // ISNAD Citation Style 2nd Edition writes "no. 18138" inside a reference (the style has "No." built in).
    return /^en/.test(this.lang) ? out.replace(/(,\s|\(|:\s)No\.(\s|&#160;)/g, "$1no.$2") : out;
  }

  /** Bibliography of the works cited by the last renderCitations; null when the style has none. */
  bibliography(): Bibliography | null {
    if (!this.meta.hasBibliography) return null;
    // Unchanged since the last time (no work added, removed or changed): made once.
    if (this.bib !== undefined && this.held !== null) return this.bib;
    this.bib = this.makeBibliography();
    return this.bib;
  }

  /**
   * Makes the bibliography in pages of a few dozen entries, pausing between them, so a long
   * bibliography (≈1.000 works: 0,6–0,9 s in one piece) does not freeze the pane (KI-051).
   * The result is what bibliography() then returns. Styles whose entries depend on the entry
   * before them, and whose paged output citeproc does not support, are made in one piece.
   * If citeproc's state changes meanwhile (another refresh), nothing is kept.
   */
  async prepareBibliography(pause: Yield, pageLength = 50): Promise<void> {
    if (!this.meta.hasBibliography || (this.bib !== undefined && this.held !== null) || this.held === null) return;
    if (!this.pageable) return;
    const version = this.stateVersion;
    const section = this.defaultSection();
    const ids: string[][] = [];
    const entries: string[] = [];
    let first: Record<string, unknown> | null = null;
    let start: true | string = true;
    for (;;) {
      const result = this.engine.makeBibliography({ ...section, page_start: start, page_length: pageLength });
      if (!result) return;
      const [params, page] = result;
      first ??= params;
      const pageIds = (params.entry_ids as string[][]) ?? [];
      ids.push(...pageIds);
      entries.push(...page);
      const last = pageIds.at(-1)?.at(-1);
      if (params.done || last === undefined) break;
      start = last;
      await pause();
      if (this.stateVersion !== version) return;
    }
    if (this.stateVersion !== version || this.held === null) return;
    this.bib = this.finishBibliography({ ...first, entry_ids: ids }, entries);
  }

  /** citeproc's own exclusions (exclude types / fields), which it applies only to an unpaged call. */
  private defaultSection(): Record<string, unknown> {
    const opt = (this.engine as unknown as { bibliography: { opt: { exclude_types?: string[]; exclude_with_fields?: string[] } } }).bibliography.opt;
    const exclude = [...(opt.exclude_types ?? []).map((value) => ({ field: "type", value })), ...(opt.exclude_with_fields ?? []).map((field) => ({ field, value: true }))];
    return exclude.length ? { exclude } : {};
  }

  private makeBibliography(): Bibliography | null {
    const result = this.engine.makeBibliography();
    if (!result) return null;
    return this.finishBibliography(result[0], result[1]);
  }

  private finishBibliography(params: Record<string, unknown>, entries: readonly string[]): Bibliography {
    const ids = (params.entry_ids as string[][]) ?? [];
    // İSNAD: several entries of one dictionary are one bibliography line (madde names are not listed).
    const seen = new Set<string>();
    // İSNAD keeps the period after a title ending in ? or ! ("Nedir?”. Sabah", guide s. 112).
    const keepPeriod = (h: string) => h.replace(/([?!])”(\s|&#160;)(?=[\p{Lu}<])/gu, "$1”.$2");
    const unique = entries.map((html, i) => ({ ids: ids[i] ?? [], html: this.meta.isnad ? keepPeriod(this.tidy(stripArticle(html))) : html })).filter((e) => {
      const k = e.html.replace(/\s+/g, " ").trim();
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
    return {
      entries: unique,
      hangingIndent: Boolean(params.hangingindent),
      lineSpacing: Number(params.linespacing) || 1,
      entrySpacing: Number(params.entryspacing) || 0,
      secondFieldAlign: Boolean(params["second-field-align"]),
    };
  }
}

/**
 * İSNAD: no comma before a parenthesis ("…Defteri (1334-1336), 61a", guide s. 67).
 */
/**
 * A classical name whose well-known part is also in the given name (İSNAD's Zotero rule:
 * "Müslim" + "Ebü’l-Hüseyn Müslim b. el-Haccâc"): in a note the given name already says it,
 * so "… Müslim b. el-Haccâc Müslim, el-Câmiʿ" becomes "… Müslim b. el-Haccâc, el-Câmiʿ".
 * The bibliography keeps "Müslim, Ebü’l-Hüseyn Müslim b. el-Haccâc".
 */
/**
 * What citeproc's disambiguation and sorting read of a work: names, dates, titles, type.
 * A change elsewhere (publisher, pages, volume) leaves other citations as they are.
 */
function ambiguityKey(item: CslItem): string {
  const out: Record<string, unknown> = { type: item.type };
  for (const [k, v] of Object.entries(item)) {
    if (Array.isArray(v) || /title|date|issued|year|^references$|^annote$/.test(k) || (v && typeof v === "object" && "date-parts" in (v as object))) out[k] = v;
  }
  return JSON.stringify(out);
}

export function noRepeatedName(html: string): string {
  // The given name ends with the nisba's article ("… b. el-Haccâc"): "İmam Mâlik" after "… el-Asbahî" is a surname of two words, not a repeat.
  return html.replace(/(^|;\s|(?:^|>))((?:[^,;<>]*?\s)?(\p{Lu}[\p{L}’'ʿʾ-]+)(?:\s[^,;<>]*?)?\s(?:b\.|bin|bt\.)\s(?:[^,;<>]*?\s)?\p{Ll}{1,3}-[^\s,;<>]+)\s\3(?=,|<)/gu, "$1$2");
}

/**
 * İSNAD metin içi: the date of an in-text citation is what identifies the work, not the
 * record's full date phrase (guide s. 139-205): a standard's "Kabul 5 Haziran 2012" is
 * "(TSE, 5 Haziran 2012)", a post's "12 Mart 2019, 20:30" loses the time, a journal's
 * "Güz 2013" is the year. Only after a comma, only before a year or a day: titles keep
 * their words. Footnotes and the bibliography keep the record's phrase.
 */
/**
 * Longest text a field may give citeproc. Its formatting time grows faster than
 * the text (a 200.000-character title took seconds), so a broken or hostile
 * record could freeze the pane (W1.08). No real title, name or place comes near
 * it; the library keeps the whole value, only the rendered text ends in "…".
 */
export const FIELD_RENDER_LIMIT = 10_000;

function clampLong(value: unknown): unknown {
  if (typeof value === "string") return value.length > FIELD_RENDER_LIMIT ? `${value.slice(0, FIELD_RENDER_LIMIT)}…` : value;
  if (Array.isArray(value)) return value.some(isLong) ? value.map(clampLong) : value;
  if (value && typeof value === "object") {
    if (!isLong(value)) return value;
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, clampLong(v)]));
  }
  return value;
}

function isLong(value: unknown): boolean {
  if (typeof value === "string") return value.length > FIELD_RENDER_LIMIT;
  if (Array.isArray(value)) return value.some(isLong);
  if (value && typeof value === "object") return Object.values(value).some(isLong);
  return false;
}

export function isnadInTextDates(html: string): string {
  const sp = "(?:\\s|&#160;)+";
  return html
    .replace(new RegExp(`(,${sp})Kabul${sp}(?=\\d{1,2}${sp}\\p{L})`, "gu"), "$1")
    .replace(new RegExp(`(,${sp})(?:Güz|Bahar|Yaz|Kış|İlkbahar|Sonbahar)${sp}(?=\\d{4}(?:\\)|,|;))`, "gu"), "$1")
    .replace(new RegExp(`(\\d{4}),${sp}\\d{1,2}:\\d{2}(?=\\)|,|;)`, "gu"), "$1");
}

export function isnadTidy(html: string): string {
  return (
    html
      // A web source dated by its access only: "…, Ansiklopedisi (Erişim 12 Temmuz 2019)", no "ts." before it.
      .replace(/,(?:\s|&#160;)+(?:ts\.|n\.d\.)(?=(?:\s|&#160;)*\((?:Erişim|Access))/g, "")
      .replace(/,(\s|&#160;)+\(/g, " (")
      .replace(/,(\s|&#160;)*\./g, ".")
  );
}

/**
 * In the bibliography the Arabic article written at the end of the given
 * name (İSNAD's Zotero rule: "Buhârî, Ebû Abdillâh Muhammed b. İsmail el-")
 * is dropped: "Buhârî, Ebû Abdillâh Muhammed b. İsmail." (guide s. 87).
 */
export function stripArticle(html: string): string {
  return html.replace(/\s(?:[ae][lrsztdnş]|eş|ed|el)-(?=\.)/gu, "");
}

function toCiteItem(r: CiteRef, lang = "tr-TR"): Record<string, unknown> {
  const item: Record<string, unknown> = { id: r.id };
  const special = composeLocator(r, lang);
  if (special) {
    if (special.locator) item.locator = special.locator;
    if (special.label) item.label = special.label;
    if (r.prefix) item.prefix = r.prefix;
    if (r.suffix) item.suffix = r.suffix;
    if (r["suppress-author"]) item["suppress-author"] = true;
    return item;
  }
  const vol = r.volume?.trim();
  if (vol && r.locator && (r.label ?? "page") === "page") {
    item.locator = `${vol}/${r.locator}`;
    item.label = "page";
  } else if (r.locator) {
    item.locator = vol ? `${vol}/${r.locator}` : r.locator;
    item.label = r.label ?? "page";
  } else if (vol) {
    item.locator = vol;
    item.label = "volume";
  }
  if (r.prefix) item.prefix = r.prefix;
  if (r.suffix) item.suffix = r.suffix;
  if (r["suppress-author"]) item["suppress-author"] = true;
  if (r["author-only"]) item["author-only"] = true;
  return item;
}

/** CSL locator labels offered in the pane, Turkish names. */
export const LOCATOR_LABELS: readonly (readonly [string, string])[] = [
  ["page", "Sayfa"],
  ["volume", "Cilt"],
  ["chapter", "Bölüm"],
  ["folio", "Varak"],
  ["section", "Kısım"],
  ["sub verbo", "Madde (md.)"],
  ["paragraph", "Paragraf"],
  ["line", "Satır"],
  ["number", "Numara"],
  ["verse", "Ayet / Beyit"],
  ["column", "Sütun"],
  ["figure", "Şekil"],
  ["note", "Not"],
];
