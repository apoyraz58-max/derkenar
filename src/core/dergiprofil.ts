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
}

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

export interface DocInfo {
  readonly paras: readonly ParaInfo[];
  /** null: this Word cannot read the page setup / the styles / the notes. */
  readonly sections: readonly SectionSetup[] | null;
  readonly noteStyle: NoteStyle | null;
  readonly noteText: string | null;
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
  align?: "Justified";
}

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
  readonly paras: readonly { readonly index: number; readonly group: Group; readonly patch: ParaPatch }[];
  readonly sections: readonly { readonly index: number; readonly patch: Partial<SectionSetup> }[];
  readonly note: ParaPatch | null;
  readonly style: string | null;
  /** Paragraphs in known parts whose runs have several fonts or sizes: these are not flattened. */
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

function target(rule: ParaRule): ParaPatch {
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
  return t;
}

function same(field: Field, now: unknown, want: unknown): boolean {
  if (typeof want === "number") return typeof now === "number" && Math.abs(now - want) <= (field === "first" || field === "left" ? 0.6 : 0.11);
  if (field === "font") return String(now).toLowerCase() === String(want).toLowerCase();
  return now === want;
}

/** What must change; a value Word reports as mixed (null, "") is left alone. */
function patchFor(now: NoteStyle, want: ParaPatch): { patch: ParaPatch; mixed: boolean } {
  const patch: Record<string, unknown> = {};
  let mixed = false;
  for (const { field } of FIELDS) {
    const w = want[field];
    if (w === undefined) continue;
    const n = now[field];
    if (n === null || n === "" || n === undefined) mixed = true;
    else if (!same(field, n, w)) patch[field] = w;
  }
  return { patch: patch as ParaPatch, mixed };
}

const outside = (n: number, r: Range) => (r.min !== undefined && n < r.min) || (r.max !== undefined && n > r.max);
const rangeText = (r: Range) => (r.min !== undefined && r.max !== undefined ? (r.min === r.max ? String(r.min) : `${r.min}–${r.max}`) : r.max !== undefined ? `en çok ${r.max}` : `en az ${r.min}`);

const SECTION_TITLES: Readonly<Record<SectionName, string>> = {
  oz: "Öz", anahtar: "Anahtar Kelimeler", abstract: "Abstract", keywords: "Keywords", giris: "Giriş", sonuc: "Sonuç",
  beyanname: "Beyanname", kaynakca: "Kaynakça", extended: "Extended Abstract (geniş özet)",
};

export function planFor(j: Journal, d: DocInfo): Plan {
  const parts = readParts(d.paras);
  const differences: Difference[] = [];
  const findings: Finding[] = [];
  const paras: { index: number; group: Group; patch: ParaPatch }[] = [];
  let mixed = 0;

  const style = j.styles.includes(d.style) ? null : j.styles[0]!;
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
  d.paras.forEach((p, index) => {
    const [group, rule] = groupOf[parts.roles[index]!] ?? [];
    if (!group || !rule) return;
    let want = targets.get(rule);
    if (!want) targets.set(rule, (want = target(rule)));
    // A centred heading was centred on purpose; its indent and alignment stay.
    if (group === "baslik" && p.align === "Centered") want = { ...want, first: undefined, left: undefined, align: undefined };
    const r = patchFor(p, want);
    if (r.mixed) mixed++;
    if (!Object.keys(r.patch).length) return;
    paras.push({ index, group, patch: r.patch });
    for (const { field, label, show } of FIELDS) {
      if (r.patch[field] === undefined) continue;
      const key = `${group}|${field}`;
      const e = tally.get(key) ?? { group, label, want: show(want[field]), count: 0, now: new Map<string, number>() };
      e.count++;
      const now = show(p[field]);
      e.now.set(now, (e.now.get(now) ?? 0) + 1);
      tally.set(key, e);
    }
  });
  for (const g of ["metin", "oz", "baslik", "kaynakca"] as const)
    for (const { label } of FIELDS)
      for (const e of tally.values()) {
        if (e.group !== g || e.label !== label) continue;
        const kinds = [...e.now].sort((a, b) => b[1] - a[1]).map(([k]) => k);
        differences.push({ group: g, label, now: kinds.slice(0, 3).join(", ") + (kinds.length > 3 ? " …" : ""), want: e.want, count: e.count });
      }

  let note: ParaPatch | null = null;
  if (j.footnote && d.noteStyle) {
    const want = target(j.footnote);
    const { patch } = patchFor(d.noteStyle, want);
    if (Object.keys(patch).length) {
      note = patch;
      for (const { field, label, show } of FIELDS) if (patch[field] !== undefined) differences.push({ group: "dipnot", label, now: show(d.noteStyle[field]), want: show(want[field]) });
    }
  } else if (j.footnote) {
    findings.push({ level: "warning", text: `Bu Word sürümü Dipnot Metni stilini eklentilere açmıyor. Stili elle ayarlayın: ${j.footnote.font ?? ""} ${j.footnote.size ? `${tr(j.footnote.size)} punto` : ""}.`.replace(/ +/g, " ") });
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
  if (mixed) findings.push({ level: "info", text: `${mixed} paragrafta birden çok yazı tipi ya da punto var (ör. Arapça ibare); bu paragrafların karışık olan özelliği değiştirilmez.` });
  return { differences, findings, paras, sections, note, style, mixed };
}
