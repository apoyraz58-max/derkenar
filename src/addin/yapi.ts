/**
 * The document's structure for Evre 2: headings and captions (sections), Künye's hidden
 * bookmarks (cross-reference targets, task anchors) and cross-reference fields.
 *
 * Office.js used here (docs/WORD-DESTEK-MATRISI.md, W1.07):
 *   Paragraph.styleBuiltIn / style, Range.expandTo, Range.getRange   WordApi 1.3
 *   Range.insertBookmark, Range.getBookmarks, Document.getBookmarkRangeOrNullObject,
 *   Document.deleteBookmark, Body.fields, Field.code / result          WordApi 1.4
 *   Range.footnotes / endnotes, NoteItem.reference, Range.insertField,
 *   Field.updateResult                                                  WordApi 1.5
 * Every public function says what it does when the set is missing; nothing is shown as done
 * that Word did not do.
 */
import { citationIdFromTag } from "../core/docstate.js";

export const BOOKMARK_REF = "_Kunye_";
export const BOOKMARK_TASK = "_KunyeG_";

export function supports(version: "1.3" | "1.4" | "1.5"): boolean {
  try {
    return Office.context.requirements.isSetSupported("WordApi", version);
  } catch {
    return false;
  }
}

/** A heading level 1–9 from a built-in or a named style ("Heading 2", "Başlık 2"), else 0. */
export function headingLevel(styleBuiltIn: string | undefined, style: string | undefined): number {
  const m = /^Heading([1-9])$/.exec(styleBuiltIn ?? "") ?? /^(?:heading|başlık|baslik)\s*([1-9])$/i.exec((style ?? "").trim());
  return m ? Number(m[1]) : 0;
}

export function isCaption(styleBuiltIn: string | undefined, style: string | undefined): boolean {
  return styleBuiltIn === "Caption" || /^(caption|resim yazısı|açıklama|tablo başlığı|şekil başlığı)$/i.test((style ?? "").trim());
}

export interface Segment {
  /** -1: before the first heading. */
  heading: number;
  footnotes: number;
  endnotes: number;
  /** Künye citation ids written in the text of this section. */
  inline: string[];
  /** Künye bookmarks (targets and task anchors) in the text of this section. */
  bookmarks: string[];
}

export interface Structure {
  headings: { text: string; level: number }[];
  captions: { text: string; heading: number }[];
  segments: Segment[];
  /** Künye bookmarks inside footnotes: note number (1-based) → names. */
  noteBookmarks: { note: number; names: string[] }[];
  /** False when WordApi 1.5 is missing: footnotes were not counted. */
  notes: boolean;
}

const kunyeMark = (n: string) => n.startsWith(BOOKMARK_REF) || n.startsWith(BOOKMARK_TASK);

/**
 * Reads the headings once and, section by section, how many notes, which in-text citations and
 * which Künye bookmarks it holds. Run only on request (Pusula's "Bölümleri oku", the task list):
 * it reads every paragraph's style and text.
 */
export async function readStructure(): Promise<Structure> {
  if (!supports("1.3")) throw new Error("Bu Word sürümü başlıkları okuyamıyor (WordApi 1.3 gerekli).");
  const notes = supports("1.5");
  const marks = supports("1.4");
  return Word.run(async (context) => {
    const body = context.document.body;
    const paras = body.paragraphs;
    paras.load("items/text,items/styleBuiltIn,items/style");
    await context.sync();
    const headings: Structure["headings"] = [];
    const captions: Structure["captions"] = [];
    const starts: Word.Paragraph[] = [];
    for (const p of paras.items) {
      const level = headingLevel(p.styleBuiltIn, p.style);
      if (level && p.text.trim()) {
        headings.push({ text: p.text.trim(), level });
        starts.push(p);
      } else if (isCaption(p.styleBuiltIn, p.style) && p.text.trim()) captions.push({ text: p.text.trim(), heading: headings.length - 1 });
    }
    const ranges: { heading: number; range: Word.Range }[] = [];
    ranges.push({ heading: -1, range: starts[0] ? body.getRange("Start").expandTo(starts[0].getRange("Start")) : body.getRange("Whole") });
    starts.forEach((p, i) => ranges.push({ heading: i, range: starts[i + 1] ? p.getRange("Start").expandTo(starts[i + 1]!.getRange("Start")) : p.getRange("Start").expandTo(body.getRange("End")) }));
    const loaded = ranges.map(({ heading, range }) => {
      const ccs = range.contentControls;
      ccs.load("items/tag");
      const foot = notes ? range.footnotes : null;
      const end = notes ? range.endnotes : null;
      foot?.load("items/type");
      end?.load("items/type");
      const bm = marks ? range.getBookmarks(true, false) : null;
      return { heading, ccs, foot, end, bm };
    });
    let noteMarks: { note: number; names: OfficeExtension.ClientResult<string[]> }[] = [];
    let all: Word.NoteItemCollection | null = null;
    if (notes && marks) {
      all = body.footnotes;
      all.load("items/type");
    }
    await context.sync();
    if (all) {
      noteMarks = all.items.map((n, i) => ({ note: i + 1, names: n.body.getRange("Whole").getBookmarks(true, false) }));
      if (noteMarks.length) await context.sync();
    }
    const segments: Segment[] = loaded.map(({ heading, ccs, foot, end, bm }) => ({
      heading,
      footnotes: foot?.items.length ?? 0,
      endnotes: end?.items.length ?? 0,
      inline: ccs.items.map((c) => citationIdFromTag(c.tag)).filter((x): x is string => Boolean(x)),
      bookmarks: (bm?.value ?? []).filter(kunyeMark),
    }));
    return {
      headings,
      captions,
      segments,
      noteBookmarks: noteMarks.map((x) => ({ note: x.note, names: x.names.value.filter(kunyeMark) })).filter((x) => x.names.length),
      notes,
    };
  });
}

// ---------------------------------------------------------------- cross-reference targets

export type TargetKind = "heading" | "caption" | "footnote";

export interface Target {
  kind: TargetKind;
  /** Position among the targets of its kind (0-based), checked against `text` before use. */
  index: number;
  text: string;
  level?: number;
}

/** Headings, captions (tables, figures) and footnotes, read on request. */
export async function listTargets(kind: TargetKind): Promise<Target[]> {
  return Word.run(async (context) => {
    if (kind === "footnote") {
      if (!supports("1.5")) throw new Error("Bu Word sürümü dipnotları okuyamıyor (WordApi 1.5 gerekli).");
      const notes = context.document.body.footnotes;
      notes.load("items/body/text");
      await context.sync();
      return notes.items.map((n, i) => ({ kind, index: i, text: n.body.text.replace(/^[\s\u0002]+/, "").trim().slice(0, 120) }));
    }
    const paras = context.document.body.paragraphs;
    paras.load("items/text,items/styleBuiltIn,items/style");
    await context.sync();
    const out: Target[] = [];
    for (const p of paras.items) {
      if (!p.text.trim()) continue;
      const level = headingLevel(p.styleBuiltIn, p.style);
      if (kind === "heading" && level) out.push({ kind, index: out.length, text: p.text.trim(), level });
      if (kind === "caption" && !level && isCaption(p.styleBuiltIn, p.style)) out.push({ kind, index: out.length, text: p.text.trim() });
    }
    return out;
  });
}

export type RefForm = "text" | "page" | "note";

const FIELD: Record<RefForm, string> = { text: "Ref", page: "PageRef", note: "NoteRef" };

function newName(prefix: string): string {
  return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

/**
 * The target's range in the document (a footnote's reference mark, or the paragraph's text), read
 * again and compared with what the user chose: a changed document gives an error, never a wrong place.
 */
async function targetRange(context: Word.RequestContext, target: Target): Promise<Word.Range> {
  let range: Word.Range;
  let now = "";
  if (target.kind === "footnote") {
    const notes = context.document.body.footnotes;
    notes.load("items/body/text");
    await context.sync();
    const note = notes.items[target.index];
    if (!note) throw new Error("Seçilen dipnot artık yok; listeyi yenileyin.");
    now = note.body.text.replace(/^[\s\u0002]+/, "").trim().slice(0, 120);
    range = note.reference;
  } else {
    const paras = context.document.body.paragraphs;
    paras.load("items/text,items/styleBuiltIn,items/style");
    await context.sync();
    const list = paras.items.filter((p) => p.text.trim() && (target.kind === "heading" ? headingLevel(p.styleBuiltIn, p.style) > 0 : !headingLevel(p.styleBuiltIn, p.style) && isCaption(p.styleBuiltIn, p.style)));
    const p = list[target.index];
    if (!p) throw new Error("Seçilen hedef artık yok; listeyi yenileyin.");
    now = p.text.trim();
    range = p.getRange("Content");
  }
  if (now !== target.text) throw new Error("Belge değişmiş: seçilen hedefin metni farklı. Listeyi yenileyip yeniden seçin.");
  return range;
}

/** Puts the cursor on the target (a footnote's number in the text, a heading, a caption); the document is not changed. */
export async function goToTarget(target: Target): Promise<void> {
  if (target.kind === "footnote" && !supports("1.5")) throw new Error("Bu Word sürümü dipnotlara gidemiyor (WordApi 1.5 gerekli).");
  await Word.run(async (context) => {
    (await targetRange(context, target)).select("Start");
    await context.sync();
  });
}

/**
 * Puts a field at the cursor that Word keeps pointing at the target: the target gets a hidden
 * bookmark (_Kunye_…; one it already has is reused). Before writing, the target is read again
 * and compared with what the user chose; a changed document gives an error, never a wrong
 * reference. Returns the text Word computed for the field.
 */
export async function insertCrossRef(target: Target, form: RefForm): Promise<string> {
  if (!supports("1.5")) throw new Error("Bu Word sürümü alan ekleyemiyor (WordApi 1.5 gerekli). Göndermeyi Word'ün Başvurular → Çapraz Başvuru komutuyla ekleyin.");
  if (form === "note" && target.kind !== "footnote") throw new Error("Dipnot numarası yalnız dipnot hedefinde kullanılır.");
  return Word.run(async (context) => {
    const range = await targetRange(context, target);
    const existing = range.getBookmarks(true, false);
    await context.sync();
    let name = existing.value.find((n) => n.startsWith(BOOKMARK_REF));
    if (!name) {
      name = newName(BOOKMARK_REF);
      range.insertBookmark(name);
    }
    const field = context.document.getSelection().getRange("End").insertField("Replace", FIELD[form] as Word.FieldType, `${name} \\h`, true);
    field.result.load("text");
    await context.sync();
    return field.result.text;
  });
}

export interface CrossRef {
  /** Position in the list (body fields first, then footnote fields), for selecting it. */
  at: number;
  code: string;
  bookmark: string;
  kind: "Ref" | "PageRef" | "NoteRef";
  result: string;
  inNote: number;
  /** Why it is wrong: the target bookmark is gone, or Word's result is an error. */
  broken?: string;
  kunye: boolean;
}

const REF_CODE = /^\s*(REF|PAGEREF|NOTEREF)\s+(\S+)/i;
const ERROR_RESULT = /(Error!|Hata!|bulunamad|not defined|tanımlanmamış)/i;

async function fieldList(context: Word.RequestContext): Promise<{ field: Word.Field; inNote: number }[]> {
  const body = context.document.body.fields;
  body.load("items/code");
  const notes = supports("1.5") ? context.document.body.footnotes : null;
  notes?.load("items");
  await context.sync();
  const inNotes = (notes?.items ?? []).map((n) => {
    const f = n.body.fields;
    f.load("items/code");
    return f;
  });
  if (inNotes.length) await context.sync();
  return [...body.items.map((field) => ({ field, inNote: 0 })), ...inNotes.flatMap((c, i) => c.items.map((field) => ({ field, inNote: i + 1 })))].filter((x) => REF_CODE.test(x.field.code));
}

/**
 * Every cross-reference field (Künye's and Word's own), optionally updated first; each is
 * checked: does its bookmark still exist, is Word's result an error.
 */
export async function crossRefs(update: boolean): Promise<CrossRef[]> {
  if (!supports("1.4")) throw new Error("Bu Word sürümü alanları okuyamıyor (WordApi 1.4 gerekli).");
  if (update && !supports("1.5")) throw new Error("Bu Word sürümü alanları güncelleyemiyor (WordApi 1.5 gerekli). Word'de Ctrl+A, F9 ile güncelleyin.");
  return Word.run(async (context) => {
    const list = await fieldList(context);
    if (update) {
      for (const { field } of list) field.updateResult();
      if (list.length) await context.sync();
    }
    const read = list.map(({ field, inNote }) => {
      const m = REF_CODE.exec(field.code)!;
      field.result.load("text");
      const mark = context.document.getBookmarkRangeOrNullObject(m[2]!);
      mark.load("isNullObject");
      return { field, inNote, kind: m[1]!.toUpperCase(), bookmark: m[2]!, mark };
    });
    if (read.length) await context.sync();
    return read.map(({ field, inNote, kind, bookmark, mark }, at) => {
      const result = field.result.text;
      const broken = mark.isNullObject ? "Hedef silinmiş (yer imi yok)" : ERROR_RESULT.test(result) ? "Word hata gösteriyor" : undefined;
      return {
        at,
        code: field.code.trim(),
        bookmark,
        kind: (kind === "PAGEREF" ? "PageRef" : kind === "NOTEREF" ? "NoteRef" : "Ref") as CrossRef["kind"],
        result,
        inNote,
        ...(broken ? { broken } : {}),
        kunye: bookmark.startsWith(BOOKMARK_REF),
      };
    });
  });
}

/** Selects the n-th cross-reference field of crossRefs(); false when the list changed. */
export async function selectCrossRef(at: number, code: string): Promise<boolean> {
  return Word.run(async (context) => {
    const list = await fieldList(context);
    const x = list[at];
    if (!x || x.field.code.trim() !== code) return false;
    x.field.result.select("Select");
    await context.sync();
    return true;
  });
}

// ---------------------------------------------------------------- task anchors

export interface Anchor {
  bookmark?: string;
  snippet: string;
  place: "metin" | "dipnot" | "sonnot";
  citation?: string;
}

/**
 * Marks the selection (or, with nothing selected, the cursor's paragraph) with a hidden
 * bookmark for a task. Without WordApi 1.4 nothing is marked and only the text is kept.
 */
export async function anchorHere(): Promise<Anchor> {
  return Word.run(async (context) => {
    const sel = context.document.getSelection();
    sel.load("isEmpty,text");
    const parent = sel.parentBody;
    parent.load("type");
    const cc = sel.parentContentControlOrNullObject;
    cc.load("tag");
    const para = sel.paragraphs.getFirst();
    para.load("text");
    await context.sync();
    const range = sel.isEmpty ? para.getRange("Content") : sel;
    const text = (sel.isEmpty ? para.text : sel.text).replace(/\s+/g, " ").trim();
    const place = parent.type === "Footnote" ? "dipnot" : parent.type === "Endnote" ? "sonnot" : "metin";
    const citation = cc.isNullObject ? null : citationIdFromTag(cc.tag);
    let bookmark: string | undefined;
    if (supports("1.4")) {
      bookmark = newName(BOOKMARK_TASK);
      range.insertBookmark(bookmark);
      await context.sync();
    }
    return { ...(bookmark ? { bookmark } : {}), snippet: text.slice(0, 160), place, ...(citation ? { citation } : {}) };
  });
}

export type AnchorState = "ok" | "changed" | "deleted" | "unsupported";

/** Goes to a task's bookmark: selects it when it exists, says when its text changed or it is gone. */
export async function goToAnchor(bookmark: string | undefined, snippet: string, select = true): Promise<{ state: AnchorState; text?: string }> {
  if (!bookmark || !supports("1.4")) return { state: "unsupported" };
  return Word.run(async (context) => {
    const range = context.document.getBookmarkRangeOrNullObject(bookmark);
    range.load("text,isNullObject");
    await context.sync();
    if (range.isNullObject) return { state: "deleted" as const };
    const text = range.text.replace(/\s+/g, " ").trim();
    if (select) {
      range.select("Select");
      await context.sync();
    }
    return { state: sameStart(text, snippet) ? ("ok" as const) : ("changed" as const), text: text.slice(0, 160) };
  });
}

/** The anchor's text still starts like the saved snippet (spaces and case aside). */
export function sameStart(now: string, saved: string): boolean {
  const a = now.toLocaleLowerCase("tr").replace(/\s+/g, " ").trim();
  const b = saved.toLocaleLowerCase("tr").replace(/\s+/g, " ").trim();
  const n = Math.min(40, b.length);
  return n === 0 ? a.length === 0 : a.slice(0, n) === b.slice(0, n);
}

/** Removes Künye's task bookmarks (the text stays). Returns how many went; 0 without WordApi 1.4. */
export async function removeBookmarks(names: readonly string[]): Promise<number> {
  if (!names.length || !supports("1.4")) return 0;
  return Word.run(async (context) => {
    for (const n of names) context.document.deleteBookmark(n);
    await context.sync();
    return names.length;
  });
}

/** The document's text by place (main text, then each footnote) for the hand-written reference scan. */
export async function textsByPlace(): Promise<{ body: string; notes: string[] }> {
  return Word.run(async (context) => {
    const body = context.document.body;
    body.load("text");
    const notes = supports("1.5") ? body.footnotes : null;
    notes?.load("items/body/text");
    await context.sync();
    return { body: body.text, notes: (notes?.items ?? []).map((n) => n.body.text) };
  });
}

/** Selects the first occurrence of short text in the main text or in footnote n (1-based). */
export async function selectText(text: string, note: number): Promise<boolean> {
  const t = text.slice(0, 200).replace(/\^/g, "^^");
  if (!t.trim()) return false;
  return Word.run(async (context) => {
    let scope: Word.Body = context.document.body;
    if (note) {
      const notes = context.document.body.footnotes;
      notes.load("items");
      await context.sync();
      const n = notes.items[note - 1];
      if (!n) return false;
      scope = n.body;
    }
    const hits = scope.search(t, { matchCase: true });
    hits.load("items");
    await context.sync();
    if (!hits.items[0]) return false;
    hits.items[0].select("Select");
    await context.sync();
    return true;
  });
}

/**
 * Where the cursor is among the notes: in main text, how many footnotes (endnotes) have their
 * reference before it; inside a note, that note's number. One batch of location comparisons.
 */
export async function notesBeforeCursor(): Promise<{ footnotes: number; endnotes: number; inside?: { kind: "footnote" | "endnote"; index: number } } | null> {
  if (!supports("1.5")) return null;
  return Word.run(async (context) => {
    const sel = context.document.getSelection();
    const parent = sel.parentBody;
    parent.load("type");
    const foot = context.document.body.footnotes;
    const end = context.document.body.endnotes;
    foot.load("items");
    end.load("items");
    await context.sync();
    const kind = parent.type === "Footnote" ? "footnote" : parent.type === "Endnote" ? "endnote" : null;
    if (kind) {
      const set = kind === "footnote" ? foot : end;
      const cmp = set.items.map((n) => n.body.getRange("Whole").compareLocationWith(sel));
      await context.sync();
      const i = cmp.findIndex((c) => ["Contains", "Equal", "InsideStart", "InsideEnd", "ContainsStart", "ContainsEnd"].includes(c.value));
      return i < 0 ? null : { footnotes: kind === "footnote" ? i : 0, endnotes: kind === "endnote" ? i : 0, inside: { kind, index: i + 1 } };
    }
    const before = (set: Word.NoteItemCollection) => set.items.map((n) => n.reference.compareLocationWith(sel));
    const f = before(foot);
    const e = before(end);
    await context.sync();
    const count = (xs: OfficeExtension.ClientResult<Word.LocationRelation>[]) => xs.filter((c) => c.value === "Before" || c.value === "AdjacentBefore").length;
    return { footnotes: count(f), endnotes: count(e) };
  });
}
