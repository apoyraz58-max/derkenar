/**
 * The building blocks of a journal's front matter (dergigiris.ts) and of the journal data files.
 */
import type { Journal, ParaRule, SectionName } from "./dergiler.js";
import type { TextStyle } from "./dergiprofil.js";

export type FieldId = "baslik" | "baslikEn" | "yazar" | "unvan" | "kurum" | "kurumEn" | "sehir" | "eposta" | "orcid";
export type Fields = Partial<Record<FieldId, string>>;

export interface Line extends ParaRule {
  readonly text: string;
  readonly center?: boolean;
  readonly right?: boolean;
  readonly italic?: boolean;
  /** Written in the Başlık 1 style, so it is in the navigation pane and the contents. */
  readonly heading?: boolean;
  /** Künye's style for this line (set by planInsertions). */
  readonly style?: TextStyle;
  /** The next line begins a new page. */
  readonly pageBreak?: boolean;
  /** A two-column table instead of a paragraph. */
  readonly table?: readonly (readonly [string, string])[];
}

export interface FrontPart {
  readonly id: string;
  readonly label: string;
  /** The section it stands for: left out when the document already has it. */
  readonly section?: SectionName;
  readonly place: "front" | "beforeBibliography" | "end";
  readonly lines: readonly Line[];
  /** Its text differs from Öz and Abstract: none of Künye's styles. */
  readonly ownLayout?: boolean;
  /** Wanted only after acceptance: offered unticked. */
  readonly later?: boolean;
}

/** A line of the header or footer. `{sayfa}` is Word's page number field. */
export interface PageLine extends Line {
  readonly where: "header" | "footer";
  /** `all`: every page the journal does not treat separately (with `even`, the odd ones). */
  readonly pages: "all" | "even" | "first";
}

export interface FrontMatter {
  /** What the user is told about it. */
  readonly note: string;
  readonly parts: readonly FrontPart[];
  /** Üst ve alt yazılar of the journal's template; none when it has none or does not want them. */
  readonly pageLines?: readonly PageLine[];
}

/** A journal as the data files give it; `front` is missing when the journal says nothing to build it from. */
export interface JournalData {
  readonly journal: Journal;
  readonly front?: FrontMatter;
}

export const title = (id: string, label: string, lines: Line[]): FrontPart => ({ id, label, place: "front", lines });
export const section = (id: SectionName, label: string, lines: Line[], place: FrontPart["place"] = "front"): FrontPart => ({ id, label, section: id, place, lines });

export const line = (rule: ParaRule, text: string, more: Partial<Line> = {}): Line => ({ ...rule, ...more, text });
export const header = (rule: ParaRule, text: string, pages: PageLine["pages"] = "all", more: Partial<Line> = {}): PageLine => ({ ...rule, ...more, text, pages, where: "header" });
export const footer = (rule: ParaRule, text: string, pages: PageLine["pages"] = "all", more: Partial<Line> = {}): PageLine => ({ ...rule, ...more, text, pages, where: "footer" });
