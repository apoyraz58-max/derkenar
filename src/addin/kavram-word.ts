/**
 * Kavram dizini in Word (W3.05): reading the paragraphs and notes, the page of each place, and the
 * index block at the end of the document. No marks are put in the text; the page numbers are plain
 * text, as in Vefeyât's Şahıslar Dizini.
 *
 * Office.js used here (docs/WORD-DESTEK-MATRISI.md):
 *   Body.paragraphs, Paragraph.getRange, Range.expandTo, insertContentControl  WordApi 1.3
 *   Body.footnotes / endnotes, NoteItem.reference                              WordApi 1.5
 *   Range.pages, Page.index                                                    WordApiDesktop 1.2
 */
import type { ConceptLine, ConceptPlace, ConceptSegment } from "../core/kavramdizini.js";
import { supports } from "./yapi.js";
import { plainQuotes, wordSearchText } from "./word.js";

const TAG = "kunye:kavram-dizini";
const HEADING = "Kavram Dizini";
const CHUNK = 50;

/** Whether this Word can tell on which page a place is (Microsoft 365 on a computer). */
export function canReadPages(): boolean {
  try {
    return Office.context.requirements.isSetSupported("WordApiDesktop", "1.2");
  } catch {
    return false;
  }
}

/** The text to index: no table of contents, no index already made (Künye's or Vefeyât's). */
export async function readSegments(notes: boolean): Promise<ConceptSegment[]> {
  return Word.run(async (context) => {
    const paragraphs = context.document.body.paragraphs;
    paragraphs.load("items/text,items/styleBuiltIn,items/style");
    const withNotes = notes && supports("1.5");
    const foot = withNotes ? context.document.body.footnotes : null;
    const end = withNotes ? context.document.body.endnotes : null;
    foot?.load("items/body/text");
    end?.load("items/body/text");
    await context.sync();
    const out: ConceptSegment[] = [];
    let skip = false;
    paragraphs.items.forEach((p, at) => {
      if (p.styleBuiltIn === "Heading1") skip = /^(kavram|şahıslar) dizini$/i.test(p.text.trim());
      if (skip || /^(toc|içindekiler)\s*\d/i.test(p.styleBuiltIn) || /^(toc|içindekiler)\s*\d/i.test(p.style) || !p.text.trim()) return;
      out.push({ text: p.text, at, part: "main" });
    });
    foot?.items.forEach((n, at) => out.push({ text: n.body.text, at, part: "foot" }));
    end?.items.forEach((n, at) => out.push({ text: n.body.text, at, part: "end" }));
    return out;
  });
}

/** Physical page (1-based) of the selection. */
export async function selectionPage(): Promise<number | null> {
  return Word.run(async (context) => {
    const pages = context.document.getSelection().pages;
    pages.load("items/index");
    await context.sync();
    return pages.items[0]?.index ?? null;
  });
}

const countBefore = (text: string, what: string, at: number): number => {
  let n = 0;
  for (let i = text.indexOf(what); i >= 0 && i < at; i = text.indexOf(what, i + what.length)) n++;
  return n;
};

/**
 * The page of every place, in the order given (null: Word did not say). A paragraph on one page
 * answers for all its places; in one that runs over a page break each place is looked up itself. A
 * note counts on the page of its reference.
 */
export async function readPages(segments: readonly ConceptSegment[], places: readonly ConceptPlace[], progress: (done: number, total: number) => void = () => {}): Promise<(number | null)[]> {
  return Word.run(async (context) => {
    const out: (number | null)[] = places.map(() => null);
    const bySegment = new Map<number, number[]>();
    places.forEach((p, i) => bySegment.set(p.segment, [...(bySegment.get(p.segment) ?? []), i]));
    const body = context.document.body;
    const paragraphs = body.paragraphs;
    paragraphs.load("items/text");
    const used = new Set([...bySegment.keys()].map((s) => segments[s]!.part));
    const foot = used.has("foot") ? body.footnotes : null;
    const end = used.has("end") ? body.endnotes : null;
    foot?.load("items/type");
    end?.load("items/type");
    await context.sync();
    const list = [...bySegment];
    const wide: number[] = [];
    for (let from = 0; from < list.length; from += CHUNK) {
      const chunk = list.slice(from, from + CHUNK).map(([s, mine]) => {
        const seg = segments[s]!;
        const p = seg.part === "main" ? paragraphs.items[seg.at] : undefined;
        if (seg.part === "main" && p?.text !== seg.text) throw new Error("Belge tarama sırasında değişti. Yeniden deneyin.");
        const range = p ? p.getRange("Whole") : (seg.part === "foot" ? foot : end)?.items[seg.at]?.reference;
        const pages = range?.pages;
        pages?.load("items/index");
        return { seg, mine, pages };
      });
      await context.sync();
      for (const { seg, mine, pages } of chunk) {
        if (!pages?.items.length) continue;
        if (pages.items.length > 1 && seg.part === "main") wide.push(...mine);
        else for (const i of mine) out[i] = pages.items[0]!.index;
      }
      progress(Math.min(from + CHUNK, list.length), list.length);
    }
    for (let from = 0; from < wide.length; from += CHUNK) {
      const cache = new Map<string, Word.RangeCollection>();
      const looked = wide.slice(from, from + CHUNK).map((i) => {
        const p = places[i]!;
        const key = `${p.segment}|${p.surface}`;
        let r = cache.get(key);
        if (!r) {
          r = paragraphs.items[segments[p.segment]!.at]!.getRange("Whole").search(wordSearchText(p.surface), { matchCase: true });
          r.load("items/text");
          cache.set(key, r);
        }
        return { i, p, r };
      });
      await context.sync();
      const pages = looked.map(({ i, p, r }) => {
        const same = r.items.filter((x) => plainQuotes(x.text) === plainQuotes(p.surface));
        const at = same[countBefore(plainQuotes(segments[p.segment]!.text), plainQuotes(p.surface), p.at)]?.pages;
        at?.load("items/index");
        return { i, at };
      });
      await context.sync();
      for (const { i, at } of pages) out[i] = at?.items[0]?.index ?? null;
    }
    return out;
  });
}

/** Writes the index at the end, or where the previous one stood (which it replaces). */
export async function writeConceptIndex(lines: readonly ConceptLine[]): Promise<void> {
  await Word.run(async (context) => {
    const old = context.document.body.contentControls.getByTag(TAG);
    old.load("items");
    await context.sync();
    const first = old.items[0] ? old.items[0].insertParagraph(HEADING, "Before") : context.document.body.insertParagraph(HEADING, "End");
    first.styleBuiltIn = "Heading1" as Word.BuiltInStyleName;
    let last = first;
    for (const l of lines) {
      last = last.insertParagraph(l.text, "After");
      last.styleBuiltIn = "Normal" as Word.BuiltInStyleName;
      last.font.bold = l.kind === "letter";
      last.spaceBefore = l.kind === "letter" ? 8 : 0;
      last.spaceAfter = 0;
    }
    for (const c of old.items) c.delete(false);
    await context.sync();
    const control = first.getRange("Whole").expandTo(last.getRange("Whole")).insertContentControl();
    control.tag = TAG;
    control.title = "Künye: kavram dizini";
    await context.sync();
    try {
      control.insertBreak("Page" as Word.BreakType.page, "Start");
      await context.sync();
    } catch {
      /* The index stays on the page where the text ends. */
    }
  });
}

export async function removeConceptIndex(): Promise<boolean> {
  return Word.run(async (context) => {
    const old = context.document.body.contentControls.getByTag(TAG);
    old.load("items");
    await context.sync();
    for (const c of old.items) c.delete(false);
    await context.sync();
    return old.items.length > 0;
  });
}
