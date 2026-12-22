/**
 * Reading and writing a document's layout for Dergi şablonuna uydurma (W6.02).
 *
 * Office.js used here (docs/WORD-DESTEK-MATRISI.md, W1.07):
 *   Paragraph font, alignment, indents, spacing                         WordApi 1.1
 *   Body.paragraphs with styleBuiltIn, tableNestingLevel, isListItem    WordApi 1.3
 *   Document.getStyles, Style.font / paragraphFormat, Body.footnotes    WordApi 1.5
 *   Section.pageSetup                                                   WordApiDesktop 1.3
 * A part this Word cannot read comes back as null and is never reported as done.
 */
import type { DocInfo, Group, NoteStyle, ParaInfo, ParaPatch, Plan, SectionSetup } from "../core/dergiprofil.js";
import { headingLevel, isCaption, supports } from "./yapi.js";

const PARA = ["text", "styleBuiltIn", "style", "alignment", "tableNestingLevel", "isListItem", "lineSpacing", "spaceBefore", "spaceAfter", "firstLineIndent", "leftIndent", "rightIndent", "font/name", "font/size", "font/bold"].map((x) => `items/${x}`).join(",");
const PAGE = "pageWidth,pageHeight,topMargin,rightMargin,bottomMargin,leftMargin";
/** The style's name follows Word's language. */
const NOTE_STYLES = ["Footnote Text", "Dipnot Metni"];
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
  setups: Word.PageSetup[];
  note: Word.Style | null;
}

async function read(context: Word.RequestContext, style: string): Promise<Read> {
  const doc = context.document;
  const paras = doc.body.paragraphs;
  paras.load(PARA);
  const styles = supports("1.5");
  const candidates = styles ? NOTE_STYLES.map((n) => doc.getStyles().getByNameOrNullObject(n)) : [];
  for (const s of candidates) s.load("isNullObject,nameLocal");
  const notes = styles ? [doc.body.footnotes, doc.body.endnotes] : [];
  for (const n of notes) n.load("items/body/text");
  const sections = pageSetupSupported() ? doc.sections : null;
  sections?.load("items");
  await context.sync();
  const note = candidates.find((s) => !s.isNullObject) ?? null;
  note?.font.load("name,size,bold");
  note?.paragraphFormat.load("alignment,lineSpacing,spaceBefore,spaceAfter,firstLineIndent,leftIndent");
  const setups = (sections?.items ?? []).map((s) => s.pageSetup);
  for (const p of setups) p.load(PAGE);
  if (note || setups.length) await context.sync();
  const f = note?.paragraphFormat;
  const noteStyle: NoteStyle | null = note && f
    ? { font: note.font.name, size: note.font.size, bold: note.font.bold, align: f.alignment, line: f.lineSpacing, before: f.spaceBefore, after: f.spaceAfter, first: f.firstLineIndent, left: f.leftIndent }
    : null;
  return {
    paras: paras.items,
    setups,
    note,
    info: {
      style,
      noteStyle,
      noteText: styles ? notes.flatMap((n) => n.items.map((i) => i.body.text)).join("\n") : null,
      sections: sections ? setups.map((p): SectionSetup => ({ width: p.pageWidth, height: p.pageHeight, top: p.topMargin, right: p.rightMargin, bottom: p.bottomMargin, left: p.leftMargin })) : null,
      paras: paras.items.map((p): ParaInfo => ({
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
      })),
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

/** The document is read again and the plan computed on what it is now, so an edit made after the preview is not overwritten by position. */
export async function applyLayout(style: string, groups: ReadonlySet<Group>, plan: (d: DocInfo) => Plan): Promise<{ paragraphs: number; sections: number; notes: boolean }> {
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
    const notes = groups.has("dipnot") && p.note !== null && r.note !== null;
    if (notes) write(r.note!.font, r.note!.paragraphFormat, p.note!);
    const todo = p.paras.filter((x) => groups.has(x.group));
    for (let i = 0; i < todo.length; i += BATCH) {
      for (const { index, patch } of todo.slice(i, i + BATCH)) write(r.paras[index]!.font, r.paras[index]!, patch);
      await context.sync();
    }
    await context.sync();
    return { paragraphs: todo.length, sections, notes };
  });
}
