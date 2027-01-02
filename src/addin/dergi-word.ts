/**
 * Reading and writing a document's layout for Dergi şablonuna uydurma (W6.02).
 *
 * Office.js used here (docs/WORD-DESTEK-MATRISI.md, W1.07):
 *   Section.getHeader / getFooter, Body.clear                           WordApi 1.1
 *   Range.insertBookmark, Document.getBookmarkRangeOrNullObject         WordApi 1.4
 *   Range.insertField (page number; not in Word on the web)             WordApi 1.5
 *   Paragraph font, alignment, indents, spacing                         WordApi 1.1
 *   Body.paragraphs with styleBuiltIn, tableNestingLevel, isListItem    WordApi 1.3
 *   Paragraph.getTextRanges, Paragraph.insertTable                      WordApi 1.3
 *   Document.addStyle, Paragraph.style,
 *   Document.getStyles, Style.font / paragraphFormat, Body.footnotes,
 *   NoteItem.body.paragraphs                                            WordApi 1.5
 *   Section.pageSetup                                                   WordApiDesktop 1.3
 * A part this Word cannot read comes back as null and is never reported as done.
 */
import { ARABIC, type DocInfo, type Group, type NoteStyle, type ParaChange, type ParaInfo, type ParaPatch, type Plan, type SectionSetup, TEXT_STYLES, type TextStyle, target } from "../core/dergiprofil.js";
import { type FrontRecord, type Insertion, type Line, type PageLine, ownWords, samePageLine } from "../core/dergigiris.js";
import { headingLevel, isCaption, supports } from "./yapi.js";

const PARA = ["text", "styleBuiltIn", "style", "alignment", "tableNestingLevel", "isListItem", "lineSpacing", "spaceBefore", "spaceAfter", "firstLineIndent", "leftIndent", "rightIndent", "font/name", "font/size", "font/bold", "font/italic"].map((x) => `items/${x}`).join(",");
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
  textStyles: Map<TextStyle, Word.Style>;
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
  style: p.style,
  italic: p.font.italic,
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
  const own = styles ? (Object.keys(TEXT_STYLES) as TextStyle[]).map((key) => ({ key, style: doc.getStyles().getByNameOrNullObject(TEXT_STYLES[key]) })) : [];
  for (const s of own) s.style.load("isNullObject,nameLocal");
  const notes = styles ? [doc.body.footnotes, doc.body.endnotes] : [];
  for (const n of notes) n.load("items/body/text");
  const sections = pageSetupSupported() ? doc.sections : null;
  sections?.load("items");
  await context.sync();
  const note = candidates.find((s) => !s.isNullObject) ?? null;
  const found = headStyles.filter((s) => !s.style.isNullObject);
  const headings = found.filter((s, i) => found.findIndex((x) => x.level === s.level) === i);
  const textStyles = own.filter((s) => !s.style.isNullObject);
  for (const s of [...(note ? [note] : []), ...headings.map((x) => x.style), ...textStyles.map((x) => x.style)]) {
    s.font.load("name,size,bold,color");
    s.paragraphFormat.load("alignment,lineSpacing,spaceBefore,spaceAfter,firstLineIndent,leftIndent");
  }
  const setups = (sections?.items ?? []).map((s) => s.pageSetup);
  for (const p of setups) p.load(PAGE);
  const noteParas = notes.flatMap((n) => n.items.map((i) => i.body.paragraphs));
  for (const n of noteParas) n.load(PARA);
  if (note || headings.length || textStyles.length || setups.length || noteParas.length) await context.sync();
  const inNotes = noteParas.flatMap((n) => n.items);
  const styleInfo = ({ font, paragraphFormat: f }: Word.Style): NoteStyle => ({ font: font.name, size: font.size, bold: font.bold, align: f.alignment, line: f.lineSpacing, before: f.spaceBefore, after: f.spaceAfter, first: f.firstLineIndent, left: f.leftIndent });
  return {
    paras: paras.items,
    notes: inNotes,
    setups,
    note,
    headings,
    textStyles: new Map(textStyles.map((x) => [x.key, x.style])),
    info: {
      style,
      noteStyle: note ? styleInfo(note) : null,
      textStyles: styles ? textStyles.map((x) => ({ key: x.key, ...styleInfo(x.style) })) : null,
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

/** Makes or changes Künye's styles. */
function ensureStyles(context: Word.RequestContext, have: ReadonlyMap<TextStyle, Word.Style>, list: Iterable<readonly [TextStyle, ParaPatch]>): void {
  for (const [key, patch] of list) {
    const s = have.get(key) ?? context.document.addStyle(TEXT_STYLES[key], "Paragraph");
    write(s.font, s.paragraphFormat, patch);
  }
}

/** null: Word's Normal, whatever its name in this Word's language. */
const wear = (p: Word.Paragraph, name: string | null): void => {
  if (name === null) p.styleBuiltIn = "Normal" as Word.BuiltInStyleName;
  else p.style = name;
};

/**
 * Gives paragraphs their style. Word drops the direct formatting that covers more than half of a
 * paragraph when a style is applied, so italics, bold and Arabic words are read first and written
 * back. A paragraph where that cannot be done exactly keeps its style; returns how many did.
 */
async function assignStyles(context: Word.RequestContext, list: readonly { p: Word.Paragraph; info: ParaInfo; name: string | null }[]): Promise<number> {
  const isMixed = (x: ParaInfo) => x.font === null || x.size === null || typeof x.bold !== "boolean" || typeof x.italic !== "boolean";
  const plain = list.filter((x) => !isMixed(x.info));
  for (let i = 0; i < plain.length; i += BATCH) {
    for (const { p, info, name } of plain.slice(i, i + BATCH)) {
      wear(p, name);
      if (info.bold) p.font.bold = true;
      if (info.italic) p.font.italic = true;
    }
    await context.sync();
  }
  const mixed = list.filter((x) => isMixed(x.info));
  let kept = 0;
  for (let i = 0; i < mixed.length; i += 50) {
    const part = mixed.slice(i, i + 50).map((x) => ({ ...x, ranges: x.p.getTextRanges([" "], false) }));
    for (const { ranges } of part) ranges.load("items/text,items/font/name,items/font/size,items/font/bold,items/font/italic");
    await context.sync();
    const back: (() => void)[] = [];
    for (const { p, name, ranges } of part) {
      const words = ranges.items.map((r) => ({ r, n: r.text.length, bold: r.font.bold as boolean | null, italic: r.font.italic as boolean | null, font: r.font.name, size: r.font.size as number | null, arabic: ARABIC.test(r.text) }));
      const total = words.reduce((a, w) => a + w.n, 0);
      const atRisk = (["bold", "italic"] as const).some((k) => words.some((w) => typeof w[k] !== "boolean") && words.reduce((a, w) => a + (w[k] === false ? 0 : w.n), 0) >= total * 0.4);
      if (atRisk) {
        kept++;
        continue;
      }
      wear(p, name);
      for (const w of words)
        if (w.bold || w.italic || w.arabic) back.push(() => {
          if (w.bold) w.r.font.bold = true;
          if (w.italic) w.r.font.italic = true;
          if (w.arabic && w.font) w.r.font.name = w.font;
          if (w.arabic && w.size) w.r.font.size = w.size;
        });
    }
    await context.sync();
    for (const f of back) f();
    await context.sync();
  }
  return kept;
}

/** The document is read again and the plan computed on what it is now, so an edit made after the preview is not overwritten by position. */
export async function applyLayout(style: string, groups: ReadonlySet<Group>, plan: (d: DocInfo) => Plan): Promise<{ paragraphs: number; sections: number; notes: number; noteStyle: boolean; headingStyles: number; textStyles: number; kept: number }> {
  need();
  return Word.run(async (context) => {
    let r = await read(context, style);
    let p = plan(r.info);
    const styled = p.styled.filter((x) => groups.has(x.group));
    const making = p.textStyles.filter((x) => groups.has(x.group));
    let kept = 0;
    const bare = p.unstyled.filter((x) => groups.has(x.group));
    if (styled.length || making.length || bare.length) {
      ensureStyles(context, r.textStyles, making.map((x) => [x.key, x.patch] as const));
      await context.sync();
      kept = await assignStyles(context, styled.map((x) => ({ p: r.paras[x.index]!, info: r.info.paras[x.index]!, name: TEXT_STYLES[x.key] })));
      if (bare.length) kept += await assignStyles(context, bare.map((x) => ({ p: r.paras[x.index]!, info: r.info.paras[x.index]!, name: null })));
      // What the styles did not settle is written on the paragraphs.
      r = await read(context, style);
      p = plan(r.info);
    }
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
    return { paragraphs: new Set([...styled, ...bare, ...inText].map((x) => x.index)).size, sections, textStyles: new Set([...styled, ...making].map((x) => x.key)).size, kept, notes: inNotes.length, noteStyle, headingStyles: heads.length };
  });
}

function writeLine(p: Word.Paragraph, l: Line, asHeading: boolean, styled: boolean): void {
  if (l.style && styled) p.style = TEXT_STYLES[l.style];
  else p.styleBuiltIn = (l.heading && asHeading ? "Heading1" : "Normal") as Word.BuiltInStyleName;
  p.alignment = l.center ? "Centered" : l.justify ? "Justified" : "Left";
  p.rightIndent = 0;
  p.font.italic = l.italic === true;
  p.font.color = "#000000";
  const { justify: _written, ...rule } = l; // the alignment is set above
  write(p.font, p, { before: 0, after: 0, ...target({ ...rule, bold: l.bold === true }) });
}

/** Word's error with the call it refused, so a report from a real Word says where it stopped. */
function reason(e: unknown): string {
  const x = e as { code?: string; message?: string; debugInfo?: { errorLocation?: string } };
  return [x.code ?? x.message ?? String(e), x.debugInfo?.errorLocation].filter(Boolean).join(", ");
}

/**
 * The journal's front matter; `plan` is computed on the document as it is now. The text goes in
 * first; layout, tables and page breaks follow in steps of their own, so one Word refuses does not
 * take the rest with it. Returns the steps that failed and what must be kept to take it out again.
 */
export async function insertFront(style: string, headingStyles: boolean, plan: (d: DocInfo) => readonly Insertion[], styles: ReadonlyMap<TextStyle, ParaPatch>, pageLines: readonly PageLine[] = []): Promise<InsertedFront> {
  need();
  return Word.run(async (context) => {
    const failed: string[] = [];
    const attempt = async (what: string, step: () => void): Promise<boolean> => {
      try {
        step();
        await context.sync();
        return true;
      } catch (e) {
        console.error(what, e);
        failed.push(`${what} (${reason(e)})`);
        return false;
      }
    };
    const r = await read(context, style);
    // A numbered Başlık 1 would write "1. Öz".
    const asHeading = headingStyles && !r.info.paras.some((x) => x.level === 1 && x.listItem);
    const insertions = plan(r.info);
    const wanted = new Set(insertions.flatMap((x) => x.lines.flatMap((l) => (l.style ? [l.style] : []))));
    const made: { p: Word.Paragraph; l: Line }[] = [];
    try {
      for (const { before, lines } of insertions) {
        const next = r.paras[before];
        for (const l of lines) made.push({ l, p: next ? next.insertParagraph(l.text, "Before") : context.document.body.insertParagraph(l.text, "End") });
      }
      await context.sync();
    } catch (e) {
      throw new Error(`Word giriş sayfasının metnini eklemeyi reddetti (${reason(e)}). Belge korumalı ya da salt okunur olabilir; belgenin başı bir tablo ya da içerik denetimiyse önüne boş bir satır ekleyip yeniden deneyin.`);
    }
    // An existing style is left to "Seçilenleri uydur": changing it here would change the text.
    const missing = [...styles].filter(([k]) => wanted.has(k) && !r.textStyles.has(k));
    let styled = r.info.textStyles !== null;
    if (styled && missing.length) styled = await attempt("metin stilleri", () => ensureStyles(context, r.textStyles, missing));
    const lay = ({ p, l }: (typeof made)[number], own: boolean) => writeLine(p, l, asHeading, own && l.style !== undefined && styles.has(l.style));
    try {
      for (const x of made) lay(x, styled);
      await context.sync();
    } catch (e) {
      // Line by line, without Künye's styles: writing a value twice changes nothing.
      console.error("biçim", e);
      let bad = 0;
      let why = e;
      for (const x of made) {
        try {
          lay(x, false);
          await context.sync();
        } catch (e2) {
          bad++;
          why = e2;
        }
      }
      failed.push(bad ? `${bad} satırın biçimi (${reason(why)})` : `metin stilleri (${reason(why)})`);
    }
    for (const { p, l } of made) {
      if (l.table) await attempt("makale bilgileri tablosu", () => {
        const t = p.insertTable(l.table!.length, 2, "After", l.table!.map((x) => [...x]));
        if (l.font) t.font.name = l.font;
        if (l.size) t.font.size = l.size;
        t.font.bold = false;
      });
      if (l.pageBreak) await attempt("sayfa sonu", () => p.insertBreak("Page", "After"));
    }
    // The run of paragraphs with its table and page break, so that it can be found and taken out.
    const blocks: FrontRecord["blocks"][number][] = [];
    let k = 0;
    for (const { before, lines } of insertions) {
      const own = made.slice(k, (k += lines.length));
      const first = own[0];
      if (!first) continue;
      const mark = `_KunyeGiris_${Date.now().toString(36)}${blocks.length}`;
      const next = r.paras[before];
      const texts = [...new Set(own.flatMap(({ l }) => [l.text, ...(l.table ?? []).flat()]).filter((x) => x.trim()))];
      if (await attempt("sonradan kaldırabilmek için işaret", () => {
        const end = next ? next.getPrevious() : context.document.body.paragraphs.getLast();
        first.p.getRange("Whole").expandTo(end.getRange("Whole")).insertBookmark(mark);
      })) blocks.push({ mark, texts });
    }
    const kept: string[] = [];
    const written = pageLines.length ? await writePageLines(context, pageLines, attempt, kept) : [];
    return { failed, kept, blocks, pageLines: written };
  });
}

export interface InsertedFront {
  failed: string[];
  /** Headers and footers left alone because they had text. */
  kept: string[];
  blocks: FrontRecord["blocks"];
  pageLines: NonNullable<FrontRecord["pageLines"]>;
}

const PAGES = { all: "Primary", even: "EvenPages", first: "FirstPage" } as const;
const pageLineName = (l: { where: PageLine["where"]; pages: PageLine["pages"] }) => `${{ all: "", even: "çift sayfa ", first: "ilk sayfa " }[l.pages]}${l.where === "header" ? "üst yazısı" : "alt yazısı"}`;
const pageBody = (s: Word.Section, l: { where: PageLine["where"]; pages: PageLine["pages"] }): Word.Body => (l.where === "header" ? s.getHeader(PAGES[l.pages]) : s.getFooter(PAGES[l.pages]));

/** Into the first section; later ones follow it unless the user unlinked them. A header with text is never overwritten. */
async function writePageLines(context: Word.RequestContext, lines: readonly PageLine[], attempt: (what: string, step: () => void) => Promise<boolean>, kept: string[]): Promise<NonNullable<FrontRecord["pageLines"]>> {
  const written: NonNullable<FrontRecord["pageLines"]>[number][] = [];
  const special = (["first", "even"] as const).filter((x) => lines.some((l) => l.pages === x));
  const section = context.document.sections.getFirst();
  // Word shows these only when the page setup separates them.
  let separate = !special.length;
  if (special.length && pageSetupSupported()) separate = await attempt("ilk ve çift sayfa üst yazılarını ayırma", () => {
    if (special.includes("first")) section.pageSetup.differentFirstPageHeaderFooter = true;
    if (special.includes("even")) section.pageSetup.oddAndEvenPagesHeaderFooter = true;
  });
  else if (special.length) kept.push("ilk ve çift sayfa üst yazıları (Word'de Üst Bilgi > \"İlk sayfada farklı\" ve \"Tek ve çift sayfalarda farklı\" kutularını işaretleyip elle yazın)");
  for (const l of lines) {
    if (l.pages !== "all" && !separate) continue;
    const name = pageLineName(l);
    let body: Word.Body | undefined;
    if (!(await attempt(name, () => { body = pageBody(section, l); body.load("text"); })) || !body) continue;
    if (body.text.trim()) {
      kept.push(`${name} (belgede zaten yazı var)`);
      continue;
    }
    const [before, ...rest] = l.text.split("{sayfa}");
    let p: Word.Paragraph | undefined;
    if (!(await attempt(name, () => {
      p = body!.paragraphs.getFirst();
      p.insertText(before!, "Start");
      p.alignment = l.center ? "Centered" : l.right ? "Right" : "Left";
      p.firstLineIndent = 0;
      p.leftIndent = 0;
      if (l.font) p.font.name = l.font;
      if (l.size) p.font.size = l.size;
      p.font.bold = Boolean(l.bold);
      p.font.italic = Boolean(l.italic);
    }))) continue;
    if (rest.length) {
      if (!supports("1.5") || !(await attempt(`${name}: sayfa numarası`, () => { p!.getRange("Content").insertField("End", "Page" as Word.FieldType); }))) {
        if (!supports("1.5")) kept.push(`${name}: sayfa numarası (Word'de Ekle > Sayfa Numarası)`);
        written.push({ where: l.where, pages: l.pages, text: before! });
        continue;
      }
      const after = rest.join("");
      if (after) await attempt(name, () => { p!.insertText(after, "End"); });
    }
    written.push({ where: l.where, pages: l.pages, text: l.text });
  }
  return written;
}

/** What is still in the document of the front matter Künye wrote, and what the user wrote into it. */
export async function inspectFront(front: FrontRecord): Promise<{ found: boolean; own: string[] }> {
  if (!supports("1.4")) return { found: false, own: [] };
  return Word.run(async (context) => {
    const blocks = await readBlocks(context, front);
    return { found: blocks.length > 0 || Boolean(front.pageLines?.length), own: blocks.flatMap((b) => b.paras.items.flatMap((p, i) => (b.own[i] ? [p.text.trim()] : []))) };
  });
}

async function readBlocks(context: Word.RequestContext, front: FrontRecord) {
  const ranges = front.blocks.map((b) => ({ b, range: context.document.getBookmarkRangeOrNullObject(b.mark) }));
  for (const x of ranges) x.range.load("isNullObject");
  await context.sync();
  const live = ranges.filter((x) => !x.range.isNullObject).map((x) => ({ ...x, paras: x.range.paragraphs, tables: x.range.tables }));
  for (const x of live) {
    x.paras.load("items/text,items/tableNestingLevel");
    x.tables.load("items/values");
  }
  await context.sync();
  return live.map((x) => ({ ...x, own: ownWords(x.paras.items.map((p) => p.text), x.b) }));
}

/**
 * Takes out the front matter Künye wrote. With `keepOwn` the paragraphs the user wrote or changed
 * stay, and so does a table with the user's words. Headers go only when they are as written.
 */
export async function removeFront(front: FrontRecord, keepOwn: boolean): Promise<{ removed: number; kept: number }> {
  need();
  return Word.run(async (context) => {
    let removed = 0;
    let kept = 0;
    for (const { b, paras, tables, own } of await readBlocks(context, front)) {
      const tableKept = tables.items.map((t) => keepOwn && ownWords(t.values.flat(), b).some(Boolean));
      paras.items.forEach((p, i) => {
        if (p.tableNestingLevel > 0) return;
        if (keepOwn && own[i]) return void kept++;
        p.delete();
        removed++;
      });
      tables.items.forEach((t, i) => (tableKept[i] ? kept++ : (t.delete(), removed++)));
      context.document.deleteBookmark(b.mark);
      await context.sync();
    }
    if (front.pageLines?.length) {
      const section = context.document.sections.getFirst();
      const bodies = front.pageLines.map((l) => ({ l, body: pageBody(section, l) }));
      for (const x of bodies) x.body.load("text");
      await context.sync();
      for (const { l, body } of bodies) {
        if (samePageLine(body.text, l.text)) {
          body.clear();
          removed++;
        } else if (body.text.trim()) kept++;
      }
      await context.sync();
    }
    return { removed, kept };
  });
}
