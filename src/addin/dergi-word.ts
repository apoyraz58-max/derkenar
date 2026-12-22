/**
 * Reading and writing a document's layout for Dergi şablonuna uydurma (W6.02).
 *
 * Office.js used here (docs/WORD-DESTEK-MATRISI.md, W1.07):
 *   Paragraph font, alignment, indents, spacing                         WordApi 1.1
 *   Body.paragraphs with styleBuiltIn, tableNestingLevel, isListItem    WordApi 1.3
 *   Paragraph.getTextRanges, Paragraph.insertTable                      WordApi 1.3
 *   Document.getStyles, Style.font / paragraphFormat, Body.footnotes,
 *   NoteItem.body.paragraphs                                            WordApi 1.5
 *   Section.pageSetup                                                   WordApiDesktop 1.3
 * A part this Word cannot read comes back as null and is never reported as done.
 */
import { ARABIC, type DocInfo, type Group, type NoteStyle, type ParaChange, type ParaInfo, type ParaPatch, type Plan, type SectionSetup, target } from "../core/dergiprofil.js";
import type { Insertion, Line } from "../core/dergigiris.js";
import { headingLevel, isCaption, supports } from "./yapi.js";

const PARA = ["text", "styleBuiltIn", "style", "alignment", "tableNestingLevel", "isListItem", "lineSpacing", "spaceBefore", "spaceAfter", "firstLineIndent", "leftIndent", "rightIndent", "font/name", "font/size", "font/bold"].map((x) => `items/${x}`).join(",");
const PAGE = "pageWidth,pageHeight,topMargin,rightMargin,bottomMargin,leftMargin";
/** The style's name follows Word's language. */
const NOTE_STYLES = ["Footnote Text", "Dipnot Metni"];
const HEADING_STYLES = [1, 2, 3].flatMap((level) => [`Heading ${level}`, `Başlık ${level}`].map((name) => ({ level, name })));
/** Paragraphs written per round trip. */
const BATCH = 400;

export function pageSetupSupported(): boolean {
  try {
    return Office.context.requirements.isSetSupported("WordApiDesktop", "1.3");
  } catch {
    return false;
  }
}

interface Read {
  info: DocInfo;
  paras: Word.Paragraph[];
  notes: Word.Paragraph[];
  setups: Word.PageSetup[];
  note: Word.Style | null;
  headings: { level: number; style: Word.Style }[];
}

const infoOf = (p: Word.Paragraph): ParaInfo => ({
  text: p.text,
  level: headingLevel(p.styleBuiltIn, p.style),
  caption: isCaption(p.styleBuiltIn, p.style),
  quote: /^(?:Quote|IntenseQuote)$/.test(p.styleBuiltIn),
  inTable: p.tableNestingLevel > 0,
  listItem: p.isListItem,
  align: p.alignment,
  font: p.font.name || null,
  size: p.font.size || null,
  bold: p.font.bold,
  line: p.lineSpacing,
  before: p.spaceBefore,
  after: p.spaceAfter,
  first: p.firstLineIndent,
  left: p.leftIndent,
  right: p.rightIndent,
});

async function read(context: Word.RequestContext, style: string): Promise<Read> {
  const doc = context.document;
  const paras = doc.body.paragraphs;
  paras.load(PARA);
  const styles = supports("1.5");
  const candidates = styles ? NOTE_STYLES.map((n) => doc.getStyles().getByNameOrNullObject(n)) : [];
  for (const s of candidates) s.load("isNullObject,nameLocal");
  const headStyles = styles ? HEADING_STYLES.map(({ level, name }) => ({ level, style: doc.getStyles().getByNameOrNullObject(name) })) : [];
  for (const s of headStyles) s.style.load("isNullObject,nameLocal");
  const notes = styles ? [doc.body.footnotes, doc.body.endnotes] : [];
  for (const n of notes) n.load("items/body/text");
  const sections = pageSetupSupported() ? doc.sections : null;
  sections?.load("items");
  await context.sync();
  const note = candidates.find((s) => !s.isNullObject) ?? null;
  const found = headStyles.filter((s) => !s.style.isNullObject);
  const headings = found.filter((s, i) => found.findIndex((x) => x.level === s.level) === i);
  for (const s of [...(note ? [note] : []), ...headings.map((x) => x.style)]) {
    s.font.load("name,size,bold,color");
    s.paragraphFormat.load("alignment,lineSpacing,spaceBefore,spaceAfter,firstLineIndent,leftIndent");
  }
  const setups = (sections?.items ?? []).map((s) => s.pageSetup);
  for (const p of setups) p.load(PAGE);
  const noteParas = notes.flatMap((n) => n.items.map((i) => i.body.paragraphs));
  for (const n of noteParas) n.load(PARA);
  if (note || headings.length || setups.length || noteParas.length) await context.sync();
  const inNotes = noteParas.flatMap((n) => n.items);
  const styleInfo = ({ font, paragraphFormat: f }: Word.Style): NoteStyle => ({ font: font.name, size: font.size, bold: font.bold, align: f.alignment, line: f.lineSpacing, before: f.spaceBefore, after: f.spaceAfter, first: f.firstLineIndent, left: f.leftIndent });
  return {
    paras: paras.items,
    notes: inNotes,
    setups,
    note,
    headings,
    info: {
      style,
      noteStyle: note ? styleInfo(note) : null,
      headingStyles: styles ? headings.map((x) => ({ level: x.level, color: x.style.font.color, ...styleInfo(x.style) })) : null,
      notes: styles ? inNotes.map(infoOf) : null,
      noteText: styles ? notes.flatMap((n) => n.items.map((i) => i.body.text)).join("\n") : null,
      sections: sections ? setups.map((p): SectionSetup => ({ width: p.pageWidth, height: p.pageHeight, top: p.topMargin, right: p.rightMargin, bottom: p.bottomMargin, left: p.leftMargin })) : null,
      paras: paras.items.map(infoOf),
    },
  };
}

function need(): void {
  if (!supports("1.3")) throw new Error("Bu Word sürümü paragraf biçimlerini okuyamıyor (WordApi 1.3 gerekli).");
}

export async function readLayout(style: string): Promise<DocInfo> {
  need();
  return Word.run(async (context) => (await read(context, style)).info);
}

function write(font: Word.Font, format: Word.Paragraph | Word.ParagraphFormat, p: ParaPatch): void {
  if (p.font !== undefined) font.name = p.font;
  if (p.size !== undefined) font.size = p.size;
  if (p.bold !== undefined) font.bold = p.bold;
  if (p.align !== undefined) format.alignment = p.align;
  if (p.line !== undefined) format.lineSpacing = p.line;
  if (p.before !== undefined) format.spaceBefore = p.before;
  if (p.after !== undefined) format.spaceAfter = p.after;
  if (p.left !== undefined) format.leftIndent = p.left;
  if (p.first !== undefined) format.firstLineIndent = p.first;
}

/** Paragraphs with several fonts or sizes: each word is read, and the words without Arabic letters are written. */
async function writeWords(context: Word.RequestContext, list: readonly { p: Word.Paragraph; words: NonNullable<ParaChange["words"]> }[]): Promise<void> {
  for (let i = 0; i < list.length; i += 50) {
    const part = list.slice(i, i + 50).map(({ p, words }) => ({ words, ranges: p.getTextRanges([" "], false) }));
    for (const { ranges } of part) ranges.load("items/text,items/font/name,items/font/size");
    await context.sync();
    for (const { words, ranges } of part)
      for (const r of ranges.items) {
        if (ARABIC.test(r.text)) continue;
        if (words.font !== undefined && r.font.name !== words.font) r.font.name = words.font;
        if (words.size !== undefined && r.font.size !== words.size) r.font.size = words.size;
      }
    await context.sync();
  }
}

/** The document is read again and the plan computed on what it is now, so an edit made after the preview is not overwritten by position. */
export async function applyLayout(style: string, groups: ReadonlySet<Group>, plan: (d: DocInfo) => Plan): Promise<{ paragraphs: number; sections: number; notes: number; noteStyle: boolean; headingStyles: number }> {
  need();
  return Word.run(async (context) => {
    const r = await read(context, style);
    const p = plan(r.info);
    let sections = 0;
    if (groups.has("sayfa")) {
      for (const { index, patch } of p.sections) {
        const s = r.setups[index]!;
        if (patch.width !== undefined) s.pageWidth = patch.width;
        if (patch.height !== undefined) s.pageHeight = patch.height;
        if (patch.top !== undefined) s.topMargin = patch.top;
        if (patch.bottom !== undefined) s.bottomMargin = patch.bottom;
        if (patch.left !== undefined) s.leftMargin = patch.left;
        if (patch.right !== undefined) s.rightMargin = patch.right;
        sections++;
      }
    }
    const noteStyle = groups.has("dipnot") && p.note !== null && r.note !== null;
    if (noteStyle) write(r.note!.font, r.note!.paragraphFormat, p.note!);
    const heads = groups.has("baslik") ? p.headingStyles : [];
    for (const { level, patch, black } of heads) {
      const s = r.headings.find((x) => x.level === level)!.style;
      write(s.font, s.paragraphFormat, patch);
      if (black) s.font.color = "#000000";
    }
    const inText = p.paras.filter((x) => groups.has(x.group));
    const inNotes = groups.has("dipnot") ? p.notes : [];
    const todo = [...inText.map((x) => ({ p: r.paras[x.index]!, ...x })), ...inNotes.map((x) => ({ p: r.notes[x.index]!, ...x }))];
    for (let i = 0; i < todo.length; i += BATCH) {
      for (const { p: para, patch } of todo.slice(i, i + BATCH)) write(para.font, para, patch);
      await context.sync();
    }
    await context.sync();
    await writeWords(context, todo.flatMap((x) => (x.words ? [{ p: x.p, words: x.words }] : [])));
    return { paragraphs: inText.length, sections, notes: inNotes.length, noteStyle, headingStyles: heads.length };
  });
}

function writeLine(p: Word.Paragraph, l: Line, asHeading: boolean): void {
  p.styleBuiltIn = (l.heading && asHeading ? "Heading1" : "Normal") as Word.BuiltInStyleName;
  p.alignment = l.center ? "Centered" : l.justify ? "Justified" : "Left";
  p.rightIndent = 0;
  p.font.italic = l.italic === true;
  p.font.color = "#000000";
  write(p.font, p, { before: 0, after: 0, ...target({ ...l, justify: false, bold: l.bold === true }) });
}

/** The journal's front matter; `plan` is computed on the document as it is now. Every part goes in in one run. */
export async function insertFront(style: string, headingStyles: boolean, plan: (d: DocInfo) => readonly Insertion[]): Promise<number> {
  need();
  return Word.run(async (context) => {
    const r = await read(context, style);
    const body = context.document.body;
    let count = 0;
    // A numbered Başlık 1 would write "1. Öz".
    const asHeading = headingStyles && !r.info.paras.some((x) => x.level === 1 && x.listItem);
    for (const { before, lines } of plan(r.info)) {
      const next = r.paras[before];
      for (const l of lines) {
        const p = next ? next.insertParagraph(l.text, "Before") : body.insertParagraph(l.text, "End");
        writeLine(p, l, asHeading);
        if (l.table) {
          const t = p.insertTable(l.table.length, 2, "After", l.table.map((x) => [...x]));
          if (l.font) t.font.name = l.font;
          if (l.size) t.font.size = l.size;
          t.font.bold = false;
        }
        if (l.pageBreak) p.insertBreak("Page", "After");
        count++;
      }
    }
    await context.sync();
    return count;
  });
}
