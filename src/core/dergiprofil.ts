/**
 * Dergi şablonuna uydurma (W6.02): what in the document differs from a journal's rules, and the
 * exact changes that would remove the difference. Pure: Word is read and written in
 * src/addin/dergi-word.ts; the same plan is computed for the preview and again when it is applied.
 *
 * Only paragraphs whose part is known are touched. The title page, tables, captions, block
 * quotations, lists and centred lines are left as they are, and so is everything before the first
 * known section.
 */
import type { Journal, ParaRule, Range, SectionName } from "./dergiler.js";

/** A paragraph as Word gives it: points; null (or "") where its runs differ. */
export interface ParaInfo {
  readonly text: string;
  /** 1–9 for a heading style. */
  readonly level: number;
  readonly caption?: boolean;
  readonly quote?: boolean;
  readonly inTable?: boolean;
  readonly listItem?: boolean;
  readonly align: string;
  readonly font: string | null;
  readonly size: number | null;
  readonly bold: boolean | null;
  readonly line: number;
  readonly before: number;
  readonly after: number;
  readonly first: number;
  readonly left: number;
  readonly right: number;
  /** The paragraph style's name. */
  readonly style?: string;
  readonly italic?: boolean | null;
}

/** The styles Künye makes for the parts of an article that have no built-in one. */
export type TextStyle = "metin" | "oz" | "abstract" | "kaynakca";
export const TEXT_STYLES: Readonly<Record<TextStyle, string>> = {
  metin: "Künye Ana Metin", oz: "Künye Öz", abstract: "Künye Abstract", kaynakca: "Künye Kaynakça",
};
const STYLE_GROUP: Readonly<Record<TextStyle, Group>> = { metin: "metin", oz: "oz", abstract: "oz", kaynakca: "kaynakca" };

export interface SectionSetup {
  readonly width: number;
  readonly height: number;
  readonly top: number;
  readonly right: number;
  readonly bottom: number;
  readonly left: number;
}

/** The Footnote Text style (null: this Word cannot read styles). */
export type NoteStyle = Pick<ParaInfo, "font" | "size" | "bold" | "line" | "before" | "after" | "first" | "left" | "align">;

export interface HeadingStyle extends NoteStyle {
  readonly level: number;
  readonly color: string;
}

export interface DocInfo {
  readonly paras: readonly ParaInfo[];
  /** null: this Word cannot read the page setup / the styles / the notes. */
  readonly sections: readonly SectionSetup[] | null;
  readonly noteStyle: NoteStyle | null;
  /** Word's Başlık 1–3 styles, where found (null: this Word cannot read styles). */
  readonly headingStyles: readonly HeadingStyle[] | null;
  /** Künye's own styles already in the document (null: this Word cannot read styles). */
  readonly textStyles: readonly (NoteStyle & { readonly key: TextStyle })[] | null;
  readonly noteText: string | null;
  /** Every paragraph of the footnotes and endnotes (null: this Word cannot read them). */
  readonly notes: readonly ParaInfo[] | null;
  readonly style: string;
}

export type Role = "front" | "heading" | "abstract" | "keywords" | "body" | "bibliography" | "skip";
export type Group = "sayfa" | "metin" | "oz" | "baslik" | "kaynakca" | "dipnot" | "atif";

export const GROUP_TITLES: Readonly<Record<Group, string>> = {
  atif: "Atıf biçimi",
  sayfa: "Sayfa düzeni",
  metin: "Ana metin",
  oz: "Öz ve Abstract",
  baslik: "Başlıklar",
  kaynakca: "Kaynakça",
  dipnot: "Dipnotlar",
};

/** Values to write, in points. */
export interface ParaPatch {
  font?: string;
  size?: number;
  bold?: boolean;
  line?: number;
  before?: number;
  after?: number;
  first?: number;
  left?: number;
  align?: "Justified" | "Left";
}

export interface ParaChange {
  readonly index: number;
  readonly group: Group;
  readonly patch: ParaPatch;
  /** Font and size where the paragraph has several: written word by word, Arabic words left as they are. */
  readonly words?: Pick<ParaPatch, "font" | "size">;
}

export const ARABIC = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;

export interface Difference {
  readonly group: Group;
  readonly label: string;
  readonly now: string;
  readonly want: string;
  /** How many paragraphs (or sections); absent for a style. */
  readonly count?: number;
}

export interface Finding {
  readonly level: "warning" | "info";
  readonly text: string;
}

export interface Plan {
  readonly differences: readonly Difference[];
  readonly findings: readonly Finding[];
  readonly paras: readonly ParaChange[];
  /** Changes to the paragraphs of the notes (index in DocInfo.notes). */
  readonly notes: readonly ParaChange[];
  readonly sections: readonly { readonly index: number; readonly patch: Partial<SectionSetup> }[];
  /** The Footnote Text style, for notes added later. */
  readonly note: ParaPatch | null;
  /** Paragraphs that get one of Künye's styles, and those styles as they must be (made if missing). */
  readonly styled: readonly { readonly index: number; readonly group: Group; readonly key: TextStyle }[];
  /** Paragraphs still in Künye's styles of an earlier journal, where this one wants only Normal. */
  readonly unstyled: readonly { readonly index: number; readonly group: Group }[];
  readonly textStyles: readonly { readonly key: TextStyle; readonly group: Group; readonly patch: ParaPatch }[];
  /** The heading styles, for headings added later; `black`: Word's own headings are coloured. */
  readonly headingStyles: readonly { readonly level: number; readonly patch: ParaPatch; readonly black: boolean }[];
  readonly style: string | null;
  /** Paragraphs with Arabic text and several fonts or sizes: only their other words are changed. */
  readonly mixed: number;
}

export const cm = (v: number): number => Math.round(v * 28.3465 * 20) / 20;
const tr = (n: number) => String(Math.round(n * 100) / 100).replace(".", ",");
const inCm = (pt: number) => `${tr(pt / 28.3465)} cm`;

// ---------------------------------------------------------------- parts of the article

const SECTION_NAMES: readonly (readonly [SectionName | "ek", RegExp])[] = [
  ["extended", /^(?:extended (?:\(?structured\)? )?abstract|structured abstract|extended summary|genişletilmiş (?:ingilizce )?özet|(?:ingilizce )?(?:geniş|uzun) özet)$/],
  ["oz", /^(?:öz|özet)$/],
  ["abstract", /^(?:abstract|summary)$/],
  ["anahtar", /^anahtar (?:kelimeler|kavramlar|sözcükler)$/],
  ["keywords", /^key ?words$/],
  ["giris", /^(?:giriş|introduction)$/],
  ["sonuc", /^(?:sonuç|conclusion|sonuç ve (?:öneriler|değerlendirme)|değerlendirme ve sonuç)$/],
  ["beyanname", /^(?:beyanname|beyanlar|declarations?)$/],
  ["kaynakca", /^(?:kaynakça|kaynaklar|bibliyografya|bibliography|references)$/],
  ["ek", /^(?:ek|ekler|appendix|appendices)(?: \d+)?$/],
];

/** "GİRİŞ", "1. Giriş", "Öz:" → its section; `rest` is what follows on the same line ("Öz: Bu makale …"). */
export function sectionOf(text: string): { name: SectionName | "ek"; rest: string } | null {
  const t = text.replace(/\s+/g, " ").trim();
  const norm = (s: string) => {
    const bare = s.replace(/^\d+(?:\.\d+)*\.?\s+/, "").replace(/\s*[:.]$/, "").trim();
    return [bare.toLocaleLowerCase("tr"), bare.toLowerCase()];
  };
  const find = (s: string) => SECTION_NAMES.find(([, re]) => norm(s).some((x) => re.test(x)))?.[0];
  if (t.length <= 60) {
    const name = find(t);
    if (name) return { name, rest: "" };
    // "Kaynakça | References", "Giriş / Introduction": both names of the same section.
    const both = t.split(/\s*[|/]\s*/);
    const first = both.length === 2 && find(both[0]!);
    if (first && first === find(both[1]!)) return { name: first, rest: "" };
  }
  const m = /^([^:]{2,40}):\s*(\S.*)$/.exec(t);
  const name = m && find(m[1]!);
  // Only the front matter is written on one line with its heading; "Sonuç: …" may be a sentence.
  return name && ["oz", "abstract", "anahtar", "keywords", "extended"].includes(name) ? { name, rest: m![2]! } : null;
}

const WORD = /[\p{L}\p{N}]/u;
export const countWords = (text: string): number => text.split(/\s+/).filter((w) => WORD.test(w)).length;
const countKeywords = (text: string) => text.split(/[,;،؛]/).filter((w) => WORD.test(w)).length;

/** A heading typed in Normal: a short bold line that does not end like a sentence. */
const looksHeading = (p: ParaInfo) => p.bold === true && p.text.trim().length <= 150 && !/[.!?…]["”’)]?$/.test(p.text.trim().replace(/^\d+(?:\.\d+)*\.$/, ""));

export interface Parts {
  readonly roles: readonly Role[];
  readonly found: ReadonlySet<SectionName>;
  /** The section each paragraph is in. */
  readonly inSection: readonly (SectionName | "ek" | null)[];
  readonly text: ReadonlyMap<SectionName, string>;
}

export function readParts(paras: readonly ParaInfo[]): Parts {
  const roles: Role[] = [];
  const inSection: (SectionName | "ek" | null)[] = [];
  const found = new Set<SectionName>();
  const lines = new Map<SectionName, string[]>();
  const add = (n: SectionName | "ek" | null, t: string) => {
    if (!n || n === "ek" || !t) return;
    const l = lines.get(n);
    if (l) l.push(t);
    else lines.set(n, [t]);
  };
  // Without a Giriş the main text begins at the first heading that is not a known part.
  const hasIntro = paras.some((p) => !p.inTable && sectionOf(p.text)?.name === "giris");
  let section: SectionName | "ek" | null = null;
  for (const p of paras) {
    const t = p.text.trim();
    const hit = t && !p.inTable ? sectionOf(t) : null;
    if (hit) {
      section = hit.name;
      if (hit.name !== "ek") found.add(hit.name);
      add(hit.name, hit.rest);
      inSection.push(section);
      roles.push(!hit.rest ? "heading" : hit.name === "anahtar" || hit.name === "keywords" ? "keywords" : "abstract");
      continue;
    }
    const heading = !p.inTable && !p.caption && Boolean(t) && (p.level > 0 || looksHeading(p));
    // A title after Öz / Anahtar Kelimeler (the English title) ends that part.
    if (heading && section && ["oz", "abstract", "anahtar", "keywords"].includes(section)) section = hasIntro ? null : "giris";
    else if (heading && !section && !hasIntro && p.level > 0) section = "giris";
    inSection.push(section);
    if (!p.inTable) add(section, t);
    const untouched = !t || p.inTable || p.caption || p.quote || p.listItem || /^(?:Centered|Right)$/.test(p.align) || (p.left > 0 && p.right > 0);
    if (!section) roles.push("front");
    else if (untouched || section === "ek") roles.push("skip");
    else if (heading) roles.push("heading");
    else if (section === "oz" || section === "abstract" || section === "extended") roles.push("abstract");
    else if (section === "anahtar" || section === "keywords") roles.push("keywords");
    else if (section === "kaynakca") roles.push("bibliography");
    else roles.push("body");
  }
  return { roles, found, inSection, text: new Map([...lines].map(([n, l]) => [n, l.join("\n")])) };
}

// ---------------------------------------------------------------- differences

type Field = keyof ParaPatch;
const FIELDS: readonly { field: Field; label: string; show: (v: unknown) => string }[] = [
  { field: "font", label: "Yazı tipi", show: (v) => String(v) },
  { field: "size", label: "Punto", show: (v) => tr(v as number) },
  { field: "bold", label: "Kalın", show: (v) => (v ? "kalın" : "kalın değil") },
  { field: "line", label: "Satır aralığı", show: (v) => tr((v as number) / 12) },
  { field: "before", label: "Paragraf öncesi", show: (v) => `${tr(v as number)} nk` },
  { field: "after", label: "Paragraf sonrası", show: (v) => `${tr(v as number)} nk` },
  { field: "first", label: "İlk satır", show: (v) => ((v as number) < 0 ? `asılı ${inCm(-(v as number))}` : inCm(v as number)) },
  { field: "left", label: "Sol girinti", show: (v) => inCm(v as number) },
  { field: "align", label: "Hizalama", show: (v) => ({ Justified: "iki yana yaslı", Left: "sola", Right: "sağa", Centered: "ortada" })[String(v)] ?? "karışık" },
];

export function target(rule: ParaRule): ParaPatch {
  const t: ParaPatch = {};
  if (rule.font !== undefined) t.font = rule.font;
  if (rule.size !== undefined) t.size = rule.size;
  if (rule.bold !== undefined) t.bold = rule.bold;
  if (rule.line !== undefined) t.line = Math.round(rule.line * 12 * 100) / 100;
  if (rule.before !== undefined) t.before = rule.before;
  if (rule.after !== undefined) t.after = rule.after;
  if (rule.first !== undefined) t.first = cm(rule.first);
  if (rule.left !== undefined) t.left = cm(rule.left);
  if (rule.justify) t.align = "Justified";
  else if (rule.justify === false) t.align = "Left"; // only withoutEarlier says so
  return t;
}

function same(field: Field, now: unknown, want: unknown): boolean {
  if (typeof want === "number") return typeof now === "number" && Math.abs(now - want) <= (field === "first" || field === "left" ? 0.6 : 0.11);
  if (field === "font") return String(now).toLowerCase() === String(want).toLowerCase();
  return now === want;
}

/** What must change; a value Word reports as mixed (null, "") goes to `words` (font, size) or is left alone. */
function patchFor(now: NoteStyle, want: ParaPatch): { patch: ParaPatch; words: Pick<ParaPatch, "font" | "size"> | null } {
  const patch: Record<string, unknown> = {};
  const words: Record<string, unknown> = {};
  for (const { field } of FIELDS) {
    const w = want[field];
    if (w === undefined) continue;
    const n = now[field];
    if (n === null || n === "" || n === undefined) {
      if (field === "font" || field === "size") words[field] = w;
    }
    else if (!same(field, n, w)) patch[field] = w;
  }
  return { patch: patch as ParaPatch, words: Object.keys(words).length ? words : null };
}

const outside = (n: number, r: Range) => (r.min !== undefined && n < r.min) || (r.max !== undefined && n > r.max);
const rangeText = (r: Range) => (r.min !== undefined && r.max !== undefined ? (r.min === r.max ? String(r.min) : `${r.min}–${r.max}`) : r.max !== undefined ? `en çok ${r.max}` : `en az ${r.min}`);

const SECTION_TITLES: Readonly<Record<SectionName, string>> = {
  oz: "Öz", anahtar: "Anahtar Kelimeler", abstract: "Abstract", keywords: "Keywords", giris: "Giriş", sonuc: "Sonuç",
  beyanname: "Beyanname", kaynakca: "Kaynakça", extended: "Extended Abstract (geniş özet)",
};

/** What the text looked like before the first journal's layout was put on it, part by part. */
export type BaseRole = "body" | "abstract" | "heading" | "bibliography" | "footnote";
type BaseRule = Pick<ParaRule, "font" | "size" | "bold" | "line" | "before" | "after" | "first" | "left" | "justify">;
export type LayoutBase = Partial<Record<BaseRole, BaseRule>>;
export const BASE_ROLES: readonly BaseRole[] = ["body", "abstract", "heading", "bibliography", "footnote"];
const BASE_GROUP: Readonly<Record<BaseRole, Group>> = { body: "metin", abstract: "oz", heading: "baslik", bibliography: "kaynakca", footnote: "dipnot" };
/** Kept in the document: that first look, and whose layout each part has now. */
export interface LayoutRecord {
  readonly base: LayoutBase;
  readonly on: Partial<Record<Group, string>>;
}
const BASE_FIELDS = ["font", "size", "bold", "line", "before", "after", "first", "left"] as const;
const RESET_FIELDS = [...BASE_FIELDS, "justify"] as const;

/** The most common value of each measure in each part (read before anything is written). */
export function layoutBase(d: DocInfo): LayoutBase {
  // Künye's styles are there already: what is read would be an earlier journal's, not the text's own.
  const own = new Set<string>(Object.values(TEXT_STYLES));
  if (d.paras.some((p) => p.style && own.has(p.style))) return {};
  const parts = readParts(d.paras);
  const roleOf: Partial<Record<Role, BaseRole>> = { body: "body", abstract: "abstract", keywords: "abstract", heading: "heading", bibliography: "bibliography" };
  const lists: Record<BaseRole, ParaInfo[]> = { body: [], abstract: [], heading: [], bibliography: [], footnote: (d.notes ?? []).filter((p) => p.text.trim()) };
  d.paras.forEach((p, i) => {
    const r = roleOf[parts.roles[i]!];
    if (r && !mostlyArabic(p.text)) lists[r].push(p);
  });
  const out: LayoutBase = {};
  for (const r of BASE_ROLES) {
    if (!lists[r].length) continue;
    const rule: Record<string, unknown> = {};
    for (const f of BASE_FIELDS) {
      const n = new Map<unknown, number>();
      for (const p of lists[r]) {
        const v = p[f];
        if (v === null || v === "" || v === undefined) continue;
        n.set(v, (n.get(v) ?? 0) + 1);
      }
      const best = [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
      if (best === undefined) continue;
      rule[f] = f === "line" ? Math.round(((best as number) / 12) * 1000) / 1000 : f === "first" || f === "left" ? Math.round(((best as number) / 28.3465) * 1000) / 1000 : best;
    }
    // Centred or right-aligned: not a choice between ragged and justified, left alone.
    const of = (a: string) => lists[r].filter((p) => p.align === a).length;
    if (Math.max(of("Left"), of("Justified")) * 2 > lists[r].length) rule.justify = of("Justified") > of("Left");
    out[r] = rule as BaseRule;
  }
  return out;
}

/**
 * A journal's rules, completed with what they leave open: where the journal whose layout is on the
 * text said something and this one does not, the text goes back to what it was before the first of
 * them. Measures no journal touched stay as they are.
 */
export function withoutEarlier(j: Journal, earlier: (g: Group) => Journal | undefined, base: LayoutBase | undefined): Journal {
  if (!base) return j;
  const out: Record<string, unknown> = {};
  for (const r of BASE_ROLES) {
    const add: Record<string, unknown> = {};
    const old = earlier(BASE_GROUP[r]);
    if (!old || old.id === j.id) continue;
    for (const f of RESET_FIELDS)
      if (j[r]?.[f] === undefined && base[r]?.[f] !== undefined && old[r]?.[f] !== undefined) add[f] = base[r]![f];
    if (Object.keys(add).length) out[r] = { ...add, ...j[r] };
  }
  return Object.keys(out).length ? { ...j, ...out } : j;
}

/** Künye's styles in this journal's layout; none where the journal wants only the Normal style. */
export function textStyleTargets(j: Journal): Map<TextStyle, ParaPatch> {
  const rules: readonly (readonly [TextStyle, ParaRule | undefined])[] = j.noHeadingStyles ? [] : [["metin", j.body], ["oz", j.abstract], ["abstract", j.abstract], ["kaynakca", j.bibliography]];
  return new Map(rules.flatMap(([k, r]) => (r ? [[k, target(r)] as const] : [])));
}

/** A paragraph written in Arabic keeps its own font, size and style. */
const mostlyArabic = (text: string): boolean => {
  if (!ARABIC.test(text)) return false;
  const letters = text.match(/\p{L}/gu) ?? [];
  return letters.filter((c) => ARABIC.test(c)).length * 2 > letters.length;
};

export function planFor(j: Journal, d: DocInfo): Plan {
  const parts = readParts(d.paras);
  const differences: Difference[] = [];
  const findings: Finding[] = [];
  const paras: ParaChange[] = [];
  const notes: ParaChange[] = [];
  let mixed = 0;

  // No style: the journal wants one Künye does not have.
  const style = j.styles.includes(d.style) ? null : j.styles[0] ?? null;
  if (style) differences.push({ group: "atif", label: "Atıf stili", now: d.style, want: style });

  const sections: { index: number; patch: Partial<SectionSetup> }[] = [];
  if (j.page && d.sections) {
    const labels = { width: "Kâğıt eni", height: "Kâğıt boyu", top: "Üst kenar", bottom: "Alt kenar", left: "Sol kenar", right: "Sağ kenar" } as const;
    const seen = new Map<string, { now: string; want: string; label: string; count: number }>();
    d.sections.forEach((s, index) => {
      if (s.width > s.height) return; // a landscape section (a wide table) keeps its own page
      const patch: Partial<Record<keyof SectionSetup, number>> = {};
      for (const k of Object.keys(labels) as (keyof typeof labels)[]) {
        const w = j.page![k];
        if (w === undefined || Math.abs(s[k] - cm(w)) <= 1) continue;
        patch[k] = cm(w);
        const key = `${k}|${inCm(s[k])}`;
        const e = seen.get(key) ?? { label: labels[k], now: inCm(s[k]), want: `${tr(w)} cm`, count: 0 };
        e.count++;
        seen.set(key, e);
      }
      if (Object.keys(patch).length) sections.push({ index, patch });
    });
    for (const e of seen.values()) differences.push({ group: "sayfa", ...e });
    if (d.sections.some((s) => s.width > s.height)) findings.push({ level: "info", text: "Yatay sayfalı bölümlere dokunulmaz." });
  } else if (j.page) {
    findings.push({ level: "warning", text: `Bu Word sürümü sayfa düzenini eklentilere açmıyor. Düzen → Kenar Boşlukları'ndan elle ayarlayın: üst ${tr(j.page.top)}, alt ${tr(j.page.bottom)}, sol ${tr(j.page.left)}, sağ ${tr(j.page.right)} cm${j.page.width ? `; kâğıt ${tr(j.page.width)} × ${tr(j.page.height!)} cm` : ""}.` });
  }

  const groupOf: Partial<Record<Role, readonly [Group, ParaRule | undefined]>> = {
    body: ["metin", j.body], abstract: ["oz", j.abstract], keywords: ["oz", j.abstract], heading: ["baslik", j.heading], bibliography: ["kaynakca", j.bibliography],
  };
  const tally = new Map<string, { group: Group; label: string; want: string; count: number; now: Map<string, number> }>();
  const targets = new Map<ParaRule, ParaPatch>();
  const note1 = (group: Group, field: string, label: string, now: string, want: string) => {
    const key = `${group}|${field}|${want}`;
    const e = tally.get(key) ?? { group, label, want, count: 0, now: new Map<string, number>() };
    e.count++;
    e.now.set(now, (e.now.get(now) ?? 0) + 1);
    tally.set(key, e);
  };
  const compare = (p: ParaInfo, index: number, group: Group, rule: ParaRule, out: ParaChange[]) => {
    let want = targets.get(rule);
    if (!want) targets.set(rule, (want = target(rule)));
    // A centred heading was centred on purpose; its indent and alignment stay.
    if (group === "baslik" && p.align === "Centered") want = { ...want, first: undefined, left: undefined, align: undefined };
    if (mostlyArabic(p.text)) want = { ...want, font: undefined, size: undefined };
    const r = patchFor(p, want);
    const arabic = r.words !== null && ARABIC.test(p.text);
    if (arabic) mixed++;
    if (!r.words && !Object.keys(r.patch).length) return;
    out.push({ index, group, patch: r.patch, ...(r.words ? { words: r.words } : {}) });
    for (const { field, label, show } of FIELDS) {
      const byWord = !arabic && r.words !== null && field in r.words;
      if (r.patch[field] === undefined && !byWord) continue;
      note1(group, field, label, byWord ? "karışık" : show(p[field]), show(want[field]));
    }
  };
  const styleOf = d.textStyles ? textStyleTargets(j) : new Map<TextStyle, ParaPatch>();
  const styled: { index: number; group: Group; key: TextStyle }[] = [];
  const used = new Set<TextStyle>();
  const unstyled: { index: number; group: Group }[] = [];
  const ownKey = new Map((Object.keys(TEXT_STYLES) as TextStyle[]).map((k) => [TEXT_STYLES[k], k]));
  d.paras.forEach((p, index) => {
    const role = parts.roles[index]!;
    const at = parts.inSection[index];
    const key: TextStyle | null = role === "body" ? "metin" : role === "bibliography" ? "kaynakca" : role === "abstract" || role === "keywords" ? (at === "oz" || at === "anahtar" ? "oz" : at === "extended" && j.extended ? null : "abstract") : null;
    if (key && styleOf.has(key) && !mostlyArabic(p.text)) {
      used.add(key);
      if (p.style !== TEXT_STYLES[key]) {
        styled.push({ index, group: STYLE_GROUP[key], key });
        note1(STYLE_GROUP[key], "style", "Stil", p.style || "—", TEXT_STYLES[key]);
      }
    }
    const worn = j.noHeadingStyles && d.textStyles && p.style ? ownKey.get(p.style) : undefined;
    if (worn) {
      unstyled.push({ index, group: STYLE_GROUP[worn] });
      note1(STYLE_GROUP[worn], "style", "Stil", p.style!, "Normal");
    }
    const s = parts.inSection[index];
    const [group, rule] = role === "abstract" && s === "extended" && j.extended ? (["oz", j.extended] as const) : groupOf[role] ?? [];
    const own = group === "baslik" && s && s !== "ek" && sectionOf(p.text)?.name === s ? j.headings?.[s] : undefined;
    if (group && rule) compare(p, index, group, own ?? rule, paras);
  });
  if (j.footnote) d.notes?.forEach((p, index) => { if (p.text.trim()) compare(p, index, "dipnot", j.footnote!, notes); });
  for (const g of ["metin", "oz", "baslik", "kaynakca", "dipnot"] as const)
    for (const label of ["Stil", ...FIELDS.map((x) => x.label)])
      for (const e of tally.values()) {
        if (e.group !== g || e.label !== label) continue;
        const kinds = [...e.now].sort((a, b) => b[1] - a[1]).map(([k]) => k);
        differences.push({ group: g, label, now: kinds.slice(0, 3).join(", ") + (kinds.length > 3 ? " …" : ""), want: e.want, count: e.count });
      }

  const textStyles: { key: TextStyle; group: Group; patch: ParaPatch }[] = [];
  for (const key of used) {
    const now = d.textStyles!.find((x) => x.key === key);
    const patch = now ? patchFor(now, styleOf.get(key)!).patch : styleOf.get(key)!;
    if (!Object.keys(patch).length) continue;
    textStyles.push({ key, group: STYLE_GROUP[key], patch });
    if (now) differences.push({ group: STYLE_GROUP[key], label: `${TEXT_STYLES[key]} stili`, now: "başka biçimde", want: "derginin biçimi" });
  }

  let note: ParaPatch | null = null;
  if (j.footnote && d.noteStyle) {
    const want = target(j.footnote);
    const { patch } = patchFor(d.noteStyle, want);
    if (Object.keys(patch).length) {
      note = patch;
      for (const { field, label, show } of FIELDS) if (patch[field] !== undefined) differences.push({ group: "dipnot", label: `${label} (yeni dipnotlar için stil)`, now: show(d.noteStyle[field]), want: show(want[field]) });
    }
  } else if (j.footnote && d.notes === null) {
    findings.push({ level: "warning", text: `Bu Word sürümü Dipnot Metni stilini eklentilere açmıyor. Stili elle ayarlayın: ${j.footnote.font ?? ""} ${j.footnote.size ? `${tr(j.footnote.size)} punto` : ""}.`.replace(/ +/g, " ") });
  } else if (j.footnote && d.notes?.length) {
    findings.push({ level: "warning", text: "Dipnot Metni stili bulunamadı: var olan dipnotlar uydurulur, sonradan eklenenler eski biçimle gelir; ekleyince yeniden uydurun." });
  }

  const headingStyles: { level: number; patch: ParaPatch; black: boolean }[] = [];
  if (j.heading && !j.noHeadingStyles && d.headingStyles) {
    const want = target(j.heading);
    for (const h of d.headingStyles) {
      const { patch } = patchFor(h, want);
      const black = !/^(?:#000000|black|)$/i.test(h.color);
      if (black || Object.keys(patch).length) headingStyles.push({ level: h.level, patch, black });
    }
    const of = (list: readonly { level: number }[]) => `Başlık ${list.map((x) => x.level).join(", ")} stili`;
    for (const { field, label, show } of FIELDS) {
      const hit = headingStyles.filter((h) => h.patch[field] !== undefined);
      const now = new Set(hit.map((h) => show(d.headingStyles!.find((x) => x.level === h.level)![field])));
      if (hit.length) differences.push({ group: "baslik", label: `${label} (${of(hit)})`, now: [...now].join(", "), want: show(want[field]) });
    }
    const coloured = headingStyles.filter((h) => h.black);
    if (coloured.length) differences.push({ group: "baslik", label: `Renk (${of(coloured)})`, now: "renkli", want: "siyah" });
  } else if (j.heading && !j.noHeadingStyles && d.headingStyles === null) {
    findings.push({ level: "warning", text: "Bu Word sürümü başlık stillerini eklentilere açmıyor: var olan başlıklar uydurulur, sonradan eklenenler eski biçimle gelir." });
  }

  // What Künye only reports.
  const known = parts.found.size > 0 || d.paras.some((p) => p.level > 0);
  if (!known) findings.push({ level: "warning", text: "Belgede Öz, Giriş, Kaynakça gibi bir başlık bulunamadı; hangi paragrafın ana metin olduğu bilinmediği için metne dokunulmaz." });
  const missing = (j.required ?? []).filter((s) => !parts.found.has(s));
  if (missing.length) findings.push({ level: "warning", text: `Bulunamayan bölüm: ${missing.map((s) => SECTION_TITLES[s]).join(", ")}.` });
  const wordsIn = (s: SectionName, r: Range | undefined) => {
    if (!r || !parts.found.has(s)) return;
    const n = countWords(parts.text.get(s) ?? "");
    if (outside(n, r)) findings.push({ level: "warning", text: `${SECTION_TITLES[s]}: ${n} kelime; dergi ${rangeText(r)} istiyor.` });
  };
  wordsIn("oz", j.abstractWords);
  wordsIn("abstract", j.abstractWords);
  wordsIn("extended", j.extendedWords);
  for (const s of ["anahtar", "keywords"] as const) {
    if (!j.keywords || !parts.found.has(s)) continue;
    const n = countKeywords(parts.text.get(s) ?? "");
    if (outside(n, j.keywords)) findings.push({ level: "warning", text: `${SECTION_TITLES[s]}: ${n} tane; dergi ${rangeText(j.keywords)} istiyor.` });
  }
  if (j.words) {
    const { scope, max } = j.words;
    const out = new Set<string>(scope === "main" ? ["oz", "abstract", "anahtar", "keywords", "extended", "kaynakca", "ek"] : scope === "noExtended" ? ["extended"] : []);
    let n = scope === "main" ? 0 : countWords(d.noteText ?? "");
    d.paras.forEach((p, i) => { if (!out.has(parts.inSection[i] ?? "")) n += countWords(p.text); });
    const what = scope === "main" ? "öz, dipnot, kaynakça ve ekler hariç" : scope === "noExtended" ? "dipnotlar dahil, geniş özet hariç" : "dipnotlar ve kaynakça dahil";
    const partial = scope !== "main" && d.noteText === null ? " Bu Word sürümünde dipnotlar sayılamadı." : "";
    findings.push({ level: n > max ? "warning" : "info", text: `Uzunluk: ${n.toLocaleString("tr")} kelime (${what}); sınır ${max.toLocaleString("tr")}.${partial}` });
  }
  if (j.noHeadingStyles) {
    const n = d.paras.filter((p) => p.level > 0).length;
    if (n) findings.push({ level: "warning", text: `Dergi başlık stili istemiyor, yalnız "Normal"; belgede başlık stilli ${n} paragraf var. Künye stili değiştirmez (içindekiler ve iç göndermeler ona bağlıdır); göndereceğiniz kopyada değiştirin.` });
  }
  if (mixed) findings.push({ level: "info", text: `${mixed} paragrafta Arapça ibare var ve yazı tipi ya da punto karışık: Arapça kelimelere dokunulmaz, öteki kelimeler uydurulur.` });
  return { differences, findings, paras, notes, sections, note, styled, unstyled, textStyles, headingStyles, style, mixed };
}
