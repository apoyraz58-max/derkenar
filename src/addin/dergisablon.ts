/**
 * Derginin kendi Word şablonuna yerleştirme (W6.02): the article is put into the journal's own .docx
 * template instead of being laid out from rules read off it. The result is a new file: the
 * template's front pages (every language, table, logo and footnote), sections, headers and footers
 * as they are, and the article's text in the layout of the template's sample text. The article's own
 * parts (citations, footnotes, Künye's settings) stay because its package is the one written into.
 *
 * Nothing here knows a journal: the file decides. What the template does not show (a form without
 * sample text) is reported, never guessed. The finished file is read again and compared with the
 * template; the checks in the result come from that reading.
 */
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import type { Journal, ParaRule } from "../core/dergiler.js";
import { TEXT_STYLES, sectionOf } from "../core/dergiprofil.js";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const R = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const PR = "http://schemas.openxmlformats.org/package/2006/relationships";
const CT = "http://schemas.openxmlformats.org/package/2006/content-types";
const MC = "http://schemas.openxmlformats.org/markup-compatibility/2006";
const A = "http://schemas.openxmlformats.org/drawingml/2006/main";
const XML_NS = "http://www.w3.org/XML/1998/namespace";
const XMLNS = "http://www.w3.org/2000/xmlns/";
const BASE = "KunyeSablon";
const ARABIC = /[\u0600-\u06FF\u0750-\u077F\uFB50-\uFDFF\uFE70-\uFEFF]/;

/** The browser's parser in the pane, xmldom in tests. */
export interface Xml {
  parse(text: string): Document;
  serialize(d: Document): string;
}

export interface Check {
  readonly ok: boolean;
  readonly label: string;
  readonly detail: string;
}

export interface Fitted {
  readonly bytes: Uint8Array;
  readonly checks: readonly Check[];
  /** What the user still has to do. */
  readonly todo: readonly string[];
}

// ---------------------------------------------------------------- XML

const isEl = (n: Node | null | undefined): n is Element => n?.nodeType === 1;
const named = (e: Element, name: string): boolean => e.localName === name && e.namespaceURI === W;
function* children(e: Node): Generator<Element> {
  for (let n = e.firstChild; n; ) {
    const next: ChildNode | null = n.nextSibling;
    if (isEl(n)) yield n;
    n = next;
  }
}
const child = (e: Node | null | undefined, name: string): Element | undefined => {
  if (e) for (const c of children(e)) if (named(c, name)) return c;
  return undefined;
};
const walk = (e: Node, f: (e: Element) => boolean | void): void => {
  for (const c of children(e)) if (f(c) !== false) walk(c, f);
};
const all = (e: Node, name: string): Element[] => {
  const out: Element[] = [];
  walk(e, (c) => void (named(c, name) && out.push(c)));
  return out;
};
const at = (e: Element | null | undefined, name: string): string | null => (e?.hasAttributeNS(W, name) ? e.getAttributeNS(W, name) : null);
const setAt = (e: Element, name: string, v: string): void => e.setAttributeNS(W, `w:${name}`, v);
const make = (d: Document, name: string, attrs: Readonly<Record<string, string>> = {}): Element => {
  const e = d.createElementNS(W, `w:${name}`);
  for (const [k, v] of Object.entries(attrs)) setAt(e, k, v);
  return e;
};
const drop = (e: Node): void => void e.parentNode?.removeChild(e);
const unwrap = (e: Element): void => {
  while (e.firstChild) e.parentNode!.insertBefore(e.firstChild, e);
  drop(e);
};
const within = (e: Node, name: string, stop?: Node): Element | null => {
  for (let p = e.parentNode; p && p !== stop; p = p.parentNode) if (isEl(p) && named(p, name)) return p;
  return null;
};

// ---------------------------------------------------------------- package

type Files = Record<string, Uint8Array>;

export function openDocx(bytes: Uint8Array, what: string): Files {
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) throw new Error(`${what} eski .doc biçiminde. Word'de açıp Farklı Kaydet ile .docx olarak kaydedin, sonra onu seçin.`);
  let size = 0;
  let files: Files;
  try {
    files = unzipSync(bytes, {
      filter: (f) => {
        if (f.name.split("/").some((p) => ["..", "__proto__", "constructor", "prototype"].includes(p))) throw new Error("bozuk");
        // Folder entries: Word has refused files that have them.
        if (f.name.endsWith("/")) return false;
        size += f.originalSize;
        if (size > 256 * 1024 * 1024) throw new Error("büyük");
        return true;
      },
    });
  } catch {
    throw new Error(`${what} okunamadı: bozuk, parolalı ya da Word belgesi değil.`);
  }
  if (!files["word/document.xml"] || !files["[Content_Types].xml"]) throw new Error(`${what} bir Word belgesi (.docx) değil.`);
  return files;
}

const dirOf = (path: string) => path.slice(0, path.lastIndexOf("/") + 1);
const relsOf = (path: string) => `${dirOf(path)}_rels/${path.slice(path.lastIndexOf("/") + 1)}.rels`;
function resolve(from: string, target: string): string {
  if (target.startsWith("/")) return target.slice(1);
  const parts = dirOf(from).split("/").filter(Boolean);
  for (const p of target.split("/")) p === ".." ? parts.pop() : p !== "." && parts.push(p);
  return parts.join("/");
}

class Package {
  private readonly docs = new Map<string, Document>();
  private count = 0;
  constructor(readonly files: Files, readonly xml: Xml) {}
  has(path: string): boolean {
    return this.docs.has(path) || path in this.files;
  }
  doc(path: string): Document {
    let d = this.docs.get(path);
    if (!d) this.docs.set(path, (d = this.fresh(path)));
    return d;
  }
  fresh(path: string): Document {
    const text = strFromU8(this.files[path]!);
    // Word writes no DTD; one in a downloaded file is an entity trick.
    if (/<!DOCTYPE/i.test(text.slice(0, 2000))) throw new Error("Dosyada beklenmeyen bir bölüm var; işlem durdu.");
    return this.xml.parse(text);
  }
  put(path: string, d: Document): void {
    this.docs.set(path, d);
  }
  root(path: string): Element {
    return this.doc(path).documentElement;
  }
  rels(path: string): Element {
    const r = relsOf(path);
    if (!this.has(r)) this.put(r, this.xml.parse(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="${PR}"/>`));
    return this.root(r);
  }
  rel(path: string, id: string): Element | undefined {
    if (this.has(relsOf(path))) for (const r of children(this.root(relsOf(path)))) if (r.getAttribute("Id") === id) return r;
    return undefined;
  }
  /** The parts with text in them: the document, its notes, headers, footers and comments. */
  stories(): string[] {
    return [...new Set([...Object.keys(this.files), ...this.docs.keys()])].filter((n) => /^word\/(?:[^/]*_)?(?:document|footnotes|endnotes|header\d*|footer\d*|comments)\.xml$/.test(n));
  }
  /** Headers and footers no section shows any more. */
  dropUnused(): void {
    const used = new Set<string>();
    walk(this.root("word/document.xml"), (e) => void ((named(e, "headerReference") || named(e, "footerReference")) && used.add(e.getAttributeNS(R, "id") ?? "")));
    const pictures = new Set<string>();
    const targets = (path: string) => (this.has(relsOf(path)) ? [...children(this.root(relsOf(path)))].filter((r) => r.getAttribute("TargetMode") !== "External").map((r) => resolve(path, r.getAttribute("Target")!)) : []);
    for (const r of [...children(this.rels("word/document.xml"))]) {
      if (!/\/(?:header|footer)$/.test(r.getAttribute("Type") ?? "") || used.has(r.getAttribute("Id") ?? "")) continue;
      const path = resolve("word/document.xml", r.getAttribute("Target")!);
      for (const x of targets(path)) if (x.startsWith("word/media/")) pictures.add(x);
      drop(r);
      for (const p of [path, relsOf(path)]) {
        delete this.files[p];
        this.docs.delete(p);
      }
      for (const e of [...children(this.root("[Content_Types].xml"))]) if (e.getAttribute("PartName") === `/${path}`) drop(e);
    }
    // Their logos go too, unless another part shows the same picture.
    for (const n of new Set([...Object.keys(this.files), ...this.docs.keys()])) {
      const of = /^(.*?)_rels\/([^/]+)\.rels$/.exec(n);
      if (of) for (const x of targets(of[1]! + of[2]!)) pictures.delete(x);
    }
    for (const x of pictures) delete this.files[x];
  }
  /** The part a story refers to by type ("styles", "footnotes"). */
  related(type: string): string | null {
    for (const r of children(this.rels("word/document.xml"))) if (r.getAttribute("Type")?.endsWith(`/${type}`)) return resolve("word/document.xml", r.getAttribute("Target")!);
    return null;
  }
  addRel(path: string, type: string, target: string, external = false): string {
    const root = this.rels(path);
    const id = `rKunye${++this.count}`;
    const e = root.ownerDocument.createElementNS(PR, "Relationship");
    e.setAttribute("Id", id);
    e.setAttribute("Type", type);
    e.setAttribute("Target", external ? target : `/${target}`);
    if (external) e.setAttribute("TargetMode", "External");
    root.appendChild(e);
    return id;
  }
  type(path: string): string | null {
    let byExt: string | null = null;
    const ext = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
    for (const e of children(this.root("[Content_Types].xml"))) {
      if (e.localName === "Override" && e.getAttribute("PartName") === `/${path}`) return e.getAttribute("ContentType");
      if (e.localName === "Default" && e.getAttribute("Extension")?.toLowerCase() === ext) byExt = e.getAttribute("ContentType");
    }
    return byExt;
  }
  setType(path: string, type: string): void {
    const root = this.root("[Content_Types].xml");
    const ext = path.slice(path.lastIndexOf(".") + 1);
    // Pictures are declared by their extension, as Word does.
    if (ext !== "xml" && ![...children(root)].some((e) => e.localName === "Default" && e.getAttribute("Extension")?.toLowerCase() === ext.toLowerCase())) {
      const e = root.ownerDocument.createElementNS(CT, "Default");
      e.setAttribute("Extension", ext);
      e.setAttribute("ContentType", type);
      root.insertBefore(e, root.firstChild);
      return;
    }
    const e = root.ownerDocument.createElementNS(CT, "Override");
    e.setAttribute("PartName", `/${path}`);
    e.setAttribute("ContentType", type);
    root.appendChild(e);
  }
  free(path: string): string {
    const m = /^(.*\/)?([^/]*?)(\.[^./]+)$/.exec(path)!;
    for (let i = 1; ; i++) {
      const p = `${m[1] ?? ""}kunye${i}_${m[2]}${m[3]}`;
      if (!this.has(p)) return p;
    }
  }
  zip(): Uint8Array {
    const out: Files = { ...this.files };
    for (const [path, d] of this.docs) {
      const text = this.xml.serialize(d);
      out[path] = strToU8(text.startsWith("<?xml") ? text : `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n${text}`);
    }
    // [Content_Types].xml first, as Word writes it.
    const { "[Content_Types].xml": types, ...rest } = out;
    return zipSync({ "[Content_Types].xml": types!, ...rest }, { level: 1 });
  }
}

// ---------------------------------------------------------------- the look of a paragraph

/** Child elements by name; attributes of spacing, ind and rFonts add up along the style chain. */
type Props = Map<string, Element>;
const ADD_UP = new Set(["spacing", "ind", "rFonts", "lang"]);
const SKIP_P = new Set(["pStyle", "rPr", "sectPr", "pPrChange", "cnfStyle", "divId", "numPr"]);
const SKIP_R = new Set(["rStyle", "rPrChange", "ins", "del", "moveFrom", "moveTo"]);
const P_ORDER = ["pStyle", "keepNext", "keepLines", "pageBreakBefore", "framePr", "widowControl", "numPr", "suppressLineNumbers", "pBdr", "shd", "tabs", "suppressAutoHyphens", "kinsoku", "wordWrap", "overflowPunct", "topLinePunct", "autoSpaceDE", "autoSpaceDN", "bidi", "adjustRightInd", "snapToGrid", "spacing", "ind", "contextualSpacing", "mirrorIndents", "suppressOverlap", "jc", "textDirection", "textAlignment", "textboxTightWrap", "outlineLvl", "divId", "cnfStyle", "rPr", "sectPr", "pPrChange"];
const R_ORDER = ["rStyle", "rFonts", "b", "bCs", "i", "iCs", "caps", "smallCaps", "strike", "dstrike", "outline", "shadow", "emboss", "imprint", "noProof", "snapToGrid", "vanish", "webHidden", "color", "spacing", "w", "kern", "position", "sz", "szCs", "highlight", "u", "effect", "bdr", "shd", "fitText", "vertAlign", "rtl", "cs", "em", "lang", "eastAsianLayout", "specVanish", "oMath"];

/** Word refuses a file whose properties are out of order. */
function put(parent: Element, e: Element, order: readonly string[]): void {
  const old = child(parent, e.localName);
  if (old) return void parent.replaceChild(e, old);
  const rank = order.indexOf(e.localName);
  for (const c of children(parent)) {
    const r = c.namespaceURI === W ? order.indexOf(c.localName) : -1;
    if (r < 0 || r > rank) return void parent.insertBefore(e, c);
  }
  parent.appendChild(e);
}

function pPrOf(p: Element): Element {
  const have = child(p, "pPr");
  if (have) return have;
  const e = make(p.ownerDocument, "pPr");
  p.insertBefore(e, p.firstChild);
  return e;
}
function rPrOf(r: Element): Element {
  const have = child(r, "rPr");
  if (have) return have;
  const e = make(r.ownerDocument, "rPr");
  r.insertBefore(e, r.firstChild);
  return e;
}

function merge(into: Props, from: Element | undefined, skip: ReadonlySet<string>): void {
  if (!from) return;
  for (const c of children(from)) {
    const k = c.localName;
    if (c.namespaceURI !== W || skip.has(k)) continue;
    const e = c.cloneNode(true) as Element;
    if (k === "ind") {
      for (const [a, b] of [["start", "left"], ["end", "right"]] as const) {
        const v = at(e, a);
        if (v !== null) (setAt(e, b, v), e.removeAttributeNS(W, a));
      }
    }
    const old = ADD_UP.has(k) ? into.get(k) : undefined;
    if (!old) {
      into.set(k, e);
      continue;
    }
    const sum = old.cloneNode(true) as Element;
    if (k === "ind" && (at(e, "firstLine") !== null || at(e, "hanging") !== null)) for (const x of ["firstLine", "hanging", "firstLineChars", "hangingChars"]) sum.removeAttributeNS(W, x);
    if (k === "rFonts") for (const x of ["ascii", "hAnsi", "eastAsia", "cs"]) if (at(e, x) !== null) sum.removeAttributeNS(W, x === "cs" ? "cstheme" : `${x}Theme`);
    for (let i = 0; i < e.attributes.length; i++) {
      const a = e.attributes[i]!;
      if (a.namespaceURI === W) setAt(sum, a.localName, a.value);
    }
    into.set(k, sum);
  }
}

interface Style {
  readonly e: Element;
  readonly id: string;
  readonly name: string;
  readonly type: string;
}

class Looks {
  readonly styles = new Map<string, Style>();
  private readonly defaults: { p: Element | undefined; r: Element | undefined };
  private readonly usual = new Map<string, string>();
  private readonly fonts = new Map<string, string>();
  private readonly colors = new Map<string, string>();
  constructor(readonly pkg: Package) {
    const path = pkg.related("styles");
    const root = path && pkg.has(path) ? pkg.root(path) : null;
    const d = child(root, "docDefaults");
    this.defaults = { p: child(child(d, "pPrDefault"), "pPr"), r: child(child(d, "rPrDefault"), "rPr") };
    if (root) for (const e of children(root)) if (named(e, "style")) {
      const id = at(e, "styleId") ?? "";
      const type = at(e, "type") ?? "paragraph";
      this.styles.set(id, { e, id, type, name: at(child(e, "name"), "val") ?? "" });
      if (/^(?:1|true|on)$/.test(at(e, "default") ?? "")) this.usual.set(type, id);
    }
    const theme = pkg.related("theme");
    if (theme && pkg.has(theme)) walk(pkg.root(theme), (e) => {
      if (e.namespaceURI === A && e.localName === "clrScheme") {
        for (const c of children(e)) {
          const v = [...children(c)][0];
          const hex = v?.getAttribute("lastClr") || v?.getAttribute("val");
          if (hex) this.colors.set(c.localName, hex);
        }
        for (const [k, v] of [["bg1", "lt1"], ["tx1", "dk1"], ["bg2", "lt2"], ["tx2", "dk2"]] as const) if (this.colors.has(v)) this.colors.set(k, this.colors.get(v)!);
        return false;
      }
      if (e.namespaceURI !== A || !/^(?:major|minor)Font$/.test(e.localName)) return;
      const face = (tag: string) => [...children(e)].find((x) => x.localName === tag)?.getAttribute("typeface") ?? "";
      const arab = [...children(e)].find((x) => x.localName === "font" && x.getAttribute("script") === "Arab")?.getAttribute("typeface");
      const k = e.localName.slice(0, 5);
      for (const x of ["Ascii", "HAnsi"]) this.fonts.set(k + x, face("latin"));
      this.fonts.set(`${k}EastAsia`, face("ea"));
      this.fonts.set(`${k}Bidi`, face("cs") || arab || "Times New Roman");
      return false;
    });
  }
  chain(id: string | null, type: string): Element[] {
    const out: Element[] = [];
    const seen = new Set<string>();
    for (let s = this.styles.get(id ?? this.usual.get(type) ?? ""); s && !seen.has(s.id); s = this.styles.get(at(child(s.e, "basedOn"), "val") ?? "")) {
      seen.add(s.id);
      out.unshift(s.e);
    }
    return out;
  }
  tableStyle(p: Element): Element[] {
    const tbl = within(p, "tbl");
    return tbl ? this.chain(at(child(child(tbl, "tblPr"), "tblStyle"), "val"), "table") : [];
  }
  /** Theme fonts and colours belong to the template's theme, which does not travel. */
  plain(e: Element): Element {
    const fix = (x: Element) => {
      if (named(x, "rFonts"))
        for (const [t, to] of [["asciiTheme", "ascii"], ["hAnsiTheme", "hAnsi"], ["eastAsiaTheme", "eastAsia"], ["cstheme", "cs"]] as const) {
          const v = at(x, t);
          if (v === null) continue;
          const face = this.fonts.get(v);
          if (face) setAt(x, to, face);
          x.removeAttributeNS(W, t);
        }
      for (const t of ["themeColor", "themeTint", "themeShade", "themeFill", "themeFillTint", "themeFillShade"]) if (at(x, t) !== null) x.removeAttributeNS(W, t);
    };
    fix(e);
    walk(e, fix);
    return e;
  }
  /** Colours of drawings named by the theme, written out. */
  paint(root: Element): void {
    const list: Element[] = [];
    walk(root, (e) => void (e.namespaceURI === A && e.localName === "schemeClr" && list.push(e)));
    for (const e of list) {
      const hex = this.colors.get(e.getAttribute("val") ?? "");
      if (!hex) continue;
      const c = e.ownerDocument.createElementNS(A, "a:srgbClr");
      c.setAttribute("val", hex);
      while (e.firstChild) c.appendChild(e.firstChild);
      e.parentNode!.replaceChild(c, e);
    }
  }
  p(p: Element): Props {
    const own = child(p, "pPr");
    const out: Props = new Map();
    merge(out, this.defaults.p, SKIP_P);
    // A list's indents: over the style when the paragraph itself is numbered, under it when the style is.
    const list = this.listIndent(p);
    const direct = child(own, "numPr") !== undefined;
    if (list && !direct) merge(out, list, SKIP_P);
    for (const s of [...this.tableStyle(p), ...this.chain(at(child(own, "pStyle"), "val"), "paragraph")]) merge(out, child(s, "pPr"), SKIP_P);
    if (list && direct) merge(out, list, SKIP_P);
    merge(out, own, SKIP_P);
    return out;
  }
  private lists: Map<string, Element> | null = null;
  private listIndent(p: Element): Element | undefined {
    const n = this.num(p);
    if (!n) return undefined;
    if (!this.lists) {
      this.lists = new Map();
      const path = this.pkg.related("numbering");
      const all_ = path && this.pkg.has(path) ? [...children(this.pkg.root(path))] : [];
      for (const x of all_) if (named(x, "num")) {
        const a = all_.find((e) => named(e, "abstractNum") && at(e, "abstractNumId") === at(child(x, "abstractNumId"), "val"));
        for (const l of a ? children(a) : []) {
          const ind = named(l, "lvl") ? child(child(l, "pPr"), "ind") : undefined;
          if (!ind) continue;
          const holder = make(l.ownerDocument, "pPr");
          holder.appendChild(ind.cloneNode(true));
          this.lists.set(`${at(x, "numId")} ${at(l, "ilvl")}`, holder);
        }
      }
    }
    return this.lists.get(`${at(child(n, "numId"), "val")} ${at(child(n, "ilvl"), "val") ?? "0"}`);
  }
  r(p: Element, rPr: Element | undefined): Props {
    const out: Props = new Map();
    merge(out, this.defaults.r, SKIP_R);
    for (const s of [...this.tableStyle(p), ...this.chain(at(child(child(p, "pPr"), "pStyle"), "val"), "paragraph")]) merge(out, child(s, "rPr"), SKIP_R);
    const char = at(child(rPr, "rStyle"), "val");
    if (char) for (const s of this.chain(char, "character")) merge(out, child(s, "rPr"), SKIP_R);
    merge(out, rPr, SKIP_R);
    const fonts = out.get("rFonts");
    if (fonts) this.plain(fonts);
    return out;
  }
  num(p: Element): Element | undefined {
    const own = child(p, "pPr");
    const direct = child(own, "numPr");
    if (direct) return direct;
    return this.chain(at(child(own, "pStyle"), "val"), "paragraph").map((s) => child(child(s, "pPr"), "numPr")).filter(Boolean).pop();
  }
  level(p: Element): number {
    const own = child(p, "pPr");
    const v = at(this.p(p).get("outlineLvl"), "val");
    if (v !== null && Number(v) < 9) return Number(v) + 1;
    for (const s of this.chain(at(child(own, "pStyle"), "val"), "paragraph").reverse()) {
      const m = /^(?:heading|başlık) ([1-9])$/i.exec(at(child(s, "name"), "val") ?? "");
      if (m) return Number(m[1]);
    }
    return 0;
  }
}

const num = (v: string | null, or = 0) => (v === null || !Number.isFinite(Number(v)) ? or : Number(v));
const on = (e: Element | undefined) => e !== undefined && !/^(?:0|false|off|none)$/.test(at(e, "val") ?? "1");
const JC: Readonly<Record<string, string>> = { start: "left", end: "right", both: "both", justify: "both" };

/** The visible look, defaults filled in: two paragraphs with the same string look the same. */
function lookOf(p: Props, r: Props): string {
  const s = p.get("spacing");
  const i = p.get("ind");
  const f = r.get("rFonts");
  const j = at(p.get("jc"), "val") ?? "left";
  return JSON.stringify([
    JC[j] ?? j, num(at(s, "before")), num(at(s, "after")), num(at(s, "line"), 240), at(s, "lineRule") ?? "auto", on(p.get("contextualSpacing")),
    num(at(i, "left")), num(at(i, "right")), num(at(i, "firstLine")) - num(at(i, "hanging")), on(p.get("bidi")),
    at(f, "ascii") ?? "Times New Roman", at(f, "cs") ?? "Times New Roman", num(at(r.get("sz"), "val"), 20), num(at(r.get("szCs"), "val"), 20), on(r.get("b")), on(r.get("i")),
  ]);
}

// ---------------------------------------------------------------- reading a text

const runsOf = (p: Element): Element[] => {
  const out: Element[] = [];
  walk(p, (e) => {
    if (named(e, "del") || named(e, "moveFrom") || named(e, "pPr") || named(e, "p")) return false;
    if (named(e, "r")) return (out.push(e), false);
    return undefined;
  });
  return out;
};
const runText = (r: Element): string => {
  let s = "";
  for (const c of children(r)) if (c.namespaceURI === W) s += c.localName === "t" ? c.textContent ?? "" : /^(?:tab|br|cr)$/.test(c.localName) ? " " : c.localName === "noBreakHyphen" ? "-" : "";
  return s;
};
const textOf = (p: Element): string => runsOf(p).map(runText).join("");
const tidy = (s: string) => s.replace(/\s+/g, " ").trim();
/** Paragraphs of a block in reading order, those in text boxes too, but not the copy for Word 2007. */
const parasOf = (block: Element): Element[] => {
  const out: Element[] = named(block, "p") ? [block] : [];
  walk(block, (e) => {
    if (e.namespaceURI === MC && e.localName === "Fallback") return false;
    if (named(e, "p")) out.push(e);
    return undefined;
  });
  return out;
};
const boxed = (p: Element) => within(p, "txbxContent") !== null;
/** The rPr most of the paragraph's letters have. */
function mainRun(p: Element): Element | undefined {
  const by = new Map<string, { n: number; rPr: Element | undefined }>();
  for (const r of runsOf(p)) {
    const n = tidy(runText(r)).length;
    const rPr = child(r, "rPr");
    if (!n || on(child(rPr, "vertAlign"))) continue;
    const key = rPr ? [...children(rPr)].filter((e) => e.localName !== "lang" && e.localName !== "noProof").map((e) => e.localName + [...["val", "ascii", "cs", "asciiTheme"]].map((a) => at(e, a) ?? "").join()).join("|") : "";
    const x = by.get(key);
    if (x) x.n += n;
    else by.set(key, { n, rPr });
  }
  return [...by.values()].sort((a, b) => b.n - a.n)[0]?.rPr ?? child(child(p, "pPr"), "rPr");
}

type Slot = "oz" | "anahtar" | "abstract" | "keywords" | "ozAr" | "anahtarAr";
const SLOT_NAMES: Readonly<Record<Slot, string>> = { oz: "Türkçe öz", anahtar: "Anahtar kelimeler", abstract: "Abstract", keywords: "Keywords", ozAr: "Arapça öz (الملخص)", anahtarAr: "Arapça anahtar kelimeler" };
type Hit = Slot | "giris" | "kaynakca" | "beyanname" | "extended" | "sonuc" | "ek";
const ARABIC_NAMES: readonly (readonly [Hit, RegExp])[] = [
  ["ozAr", /^(?:ال)?(?:ملخص|مستخلص|خلاصة)(?: البحث)?$/], ["anahtarAr", /^(?:ال)?كلمات (?:ال)?(?:مفتاحية|دالة|مفتاحيّة)$/],
  ["giris", /^(?:ال)?(?:مقدمة|مدخل)$/], ["sonuc", /^(?:ال)?خاتمة$/], ["kaynakca", /^(?:(?:ال)?مصادر(?: و(?:ال)?مراجع)?|(?:ال)?مراجع)$/],
];

/** The part a line opens; `label`: how many characters of the line are its name when the text follows on it. */
function hitOf(raw: string): { name: Hit; label: number } | null {
  const text = raw.replace(/\s/g, " ");
  if (text.length > 6000) return hitOf(raw.slice(0, 300));
  const colon = /^\s*([^:：]{2,40}?)\s*[:：]\s*(?=\S)/.exec(text);
  const whole = tidy(text).replace(/\s*[([][^)\]]*[)\]]\s*$/, "").replace(/[*:.\s]+$/, "").replace(/^[[(]\s*|\s*[\])]$/g, "");
  if (ARABIC.test(text)) {
    const bare = (s: string) => s.replace(/[\u064B-\u0652\u0640]/g, "").trim();
    for (const [name, re] of ARABIC_NAMES) {
      if (re.test(bare(whole))) return { name, label: 0 };
      if (colon && re.test(bare(colon[1]!))) return { name, label: colon[0].length };
    }
    if (!/[A-Za-zÇĞİÖŞÜçğıöşü]{3}/.test(text)) return null;
  }
  const own = whole.length <= 60 ? sectionOf(whole) : null;
  if (own && !own.rest) return { name: own.name as Hit, label: 0 };
  const lead = colon && sectionOf(colon[1]!.replace(/\s*[([][^)\]]*[)\]]\s*$/, ""));
  return lead && !lead.rest && lead.name in SLOT_NAMES ? { name: lead.name as Hit, label: colon[0].length } : null;
}
const isSlot = (h: { name: Hit } | null): h is { name: Slot; label: number } => h !== null && h.name in SLOT_NAMES;

interface Para {
  readonly p: Element;
  readonly text: string;
  readonly hit: { name: Hit; label: number } | null;
  /** Index of the block in the body. */
  readonly block: number;
}

interface Found {
  readonly slot: Slot;
  readonly head: Element;
  readonly label: number;
  readonly content: Element[];
}

/** A document as blocks, with the place where the article's text begins. */
class Text {
  readonly body: Element;
  readonly blocks: Element[];
  readonly paras: Para[];
  readonly looks: Looks;
  /** The first block of the article's text. */
  start = 0;
  readonly found: Found[];
  constructor(readonly pkg: Package) {
    this.looks = new Looks(pkg);
    this.body = child(pkg.root("word/document.xml"), "body")!;
    if (!this.body) throw new Error("Belgenin metni okunamadı.");
    this.blocks = [...children(this.body)].filter((e) => !named(e, "sectPr"));
    this.paras = this.blocks.flatMap((b, block) => parasOf(b).map((p): Para => {
      const text = textOf(p);
      return { p, text, hit: hitOf(text), block };
    }));
    const slots = this.paras.flatMap((x, i) => (isSlot(x.hit) ? [i] : []));
    // The first Giriş after an abstract; an instruction page may name the parts before it.
    const intro = this.paras.findIndex((x, i) => x.hit?.name === "giris" && !within(x.p, "tbl") && !boxed(x.p) && (!slots.length || i > slots[0]!));
    const bib = this.paras.findIndex((x) => x.hit?.name === "kaynakca" && !within(x.p, "tbl") && !boxed(x.p));
    const limit = intro >= 0 ? intro : bib >= 0 ? bib : this.paras.length;
    this.found = slots.filter((i) => i < limit).map((i) => this.gather(i, limit));
    if (intro >= 0) this.start = this.paras[intro]!.block;
    else if (this.found.length) {
      const last = this.found[this.found.length - 1]!;
      const end = last.content[last.content.length - 1] ?? last.head;
      this.start = this.paras.find((x) => x.p === end)!.block + 1;
      // A page or section break that closes the front pages belongs to them.
      while (this.start < this.blocks.length) {
        const b = this.blocks[this.start]!;
        if (!named(b, "p") || tidy(textOf(b))) break;
        this.start++;
      }
    }
  }
  titleLike(p: Element, text: string): boolean {
    const t = tidy(text);
    if (!t || t.length > 200) return false;
    return this.looks.level(p) > 0 || at(this.looks.p(p).get("jc"), "val") === "center" || (on(this.looks.r(p, mainRun(p)).get("b")) && !/[.!?…]["”’)]?$/.test(t));
  }
  /** In a table the text of "Öz" may stand in the cell below its name, or beside it. */
  private cellFor(head: Element): Element[] {
    const cell = within(head, "tc");
    const row = cell && within(cell, "tr");
    const table = row && within(row, "tbl");
    if (!cell || !row || !table) return [];
    const cells = (x: Element) => [...children(x)].filter((e) => named(e, "tc"));
    const rows = [...children(table)].filter((e) => named(e, "tr"));
    const k = cells(row).indexOf(cell);
    const below = rows[rows.indexOf(row) + 1];
    for (const c of [below && cells(below)[k], cells(row)[k + 1]]) {
      const list = c ? [...children(c)].filter((e) => named(e, "p") && tidy(textOf(e))) : [];
      if (list.length && !hitOf(textOf(list[0]!)) && textOf(list[0]!).length > 25) return list.slice(0, list.findIndex((e) => hitOf(textOf(e))) < 0 ? undefined : list.findIndex((e) => hitOf(textOf(e))));
    }
    return [];
  }
  private gather(i: number, limit: number): Found {
    const { p, hit } = this.paras[i]!;
    const slot = hit!.name as Slot;
    const content: Element[] = hit!.label ? [p] : [];
    const words = /^(?:anahtar|keywords)/.test(slot);
    for (let k = i + 1; k < limit && !(words && content.length); k++) {
      const x = this.paras[k]!;
      if (x.hit || x.p.parentNode !== p.parentNode || child(child(x.p, "pPr"), "sectPr")) break;
      if (!tidy(x.text)) {
        if (content.length) break;
        continue;
      }
      // "Amaç: …" in a structured abstract is bold only at its start.
      if ((!words && !/^[^:]{2,30}:/.test(tidy(x.text)) && this.titleLike(x.p, x.text)) || (x.text.length < 60 && titleOf(x.text))) break;
      content.push(x.p);
    }
    return { slot, head: p, label: hit!.label, content: content.length ? content : this.cellFor(p) };
  }
}

type Lang = "tr" | "en" | "ar";
const TITLE_NAMES: Readonly<Record<Lang, string>> = { tr: "Türkçe başlık", en: "İngilizce başlık", ar: "Arapça başlık" };
const small = (s: string) => s.replace(/İ/g, "i").replace(/I(?=[\p{Lu}\s]*[ĞŞÇÖÜ])|(?<=[ĞŞÇÖÜ][\p{Lu}]*)I/gu, "ı").toLowerCase();
/** Lines a template writes where the title goes, and for which language. */
function titleOf(raw: string): Lang | null {
  const t = small(tidy(raw));
  if (/başlık sayfa|title page|(?:alt|ara|kısa|düzey|derece\S*|seviye) başlık|short title|running|adlı makale/.test(t)) return null;
  const arabic = /عنوان/.test(t);
  if (!arabic && !/başlı[kğ]|\btitle\b|makale(?:nin)?\s+(?:türkçe\s+|ingilizce\s+)?(?:ad[ıi]|ismi)/.test(t)) return null;
  if (/ingilizce|english|الإنجليزية|الانجليزية/.test(t) && !/türkçe\s*(?:ve|\/)/.test(t)) return "en";
  if (/türkçe|turkish|التركية/.test(t)) return "tr";
  return arabic ? "ar" : /başlı[kğ]|makale/.test(t) ? "tr" : "en";
}
/** An instruction that mentions the title, unless it stands where the title does. */
const INSTRUCTION = /kelime|punto|\bwords?\b|olmalı|yazılmalı|[.!]\s+\S/i;

// ---------------------------------------------------------------- what the template says to the author

/** A line that tells the author what to do; it is not part of an article. */
const TELLS = /(?:m[ae]l[ıi])(?:d[ıi]r|s[ıi]n[ıi]z)?(?![\p{L}])|[ıiuü]n[ıiuü]z(?![\p{L}])|bilirsiniz|edilecektir|^dikkat|uyarı|\bshould\b|\bmust\b|\bplease\b|guidelines|يجب|حدد|واجعل/iu;
/** Heads a list of warnings, whatever the colour of the list. */
const WARNS = /^(?:[\p{L}()]+\s+(?:için\s+)?){0,3}(?:önemli\s+)?uyarı(?:lar)?\s*:?$|^(?:general\s+)?guidelines\s*:?$|^تنبيهات(?:\s+هامة)?\s*:?$/iu;
/** Red, but to be filled in by the author or left for the journal. */
const KEEPS = /…|\.{3}|x{3,}|dokunmay|@|orcid/iu;
const ANONYMOUS = /kimli[ğk]\S*\s+(?:ifşa|açı[kğ]|belli)|yazar(?:lar)?(?:ın)? bilgi\S*\s+(?:\S+\s+){0,2}(?:verilmeme|belirtmey|bulunmama|yazmay)|not include (?:any )?author|كشف هوية/iu;

const isRed = (v: string | null): boolean => {
  if (!v || !/^[\da-f]{6}$/i.test(v)) return false;
  const [a, b, c] = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16));
  return a! > 180 && b! < 60 && c! < 60;
};
/** Mostly red; web addresses in it are often blue. */
function redLine(t: Text, p: Element): boolean {
  let red = 0;
  let other = 0;
  for (const r of runsOf(p)) {
    const n = tidy(runText(r)).length;
    if (within(r, "hyperlink", p) || /^https?:/.test(tidy(runText(r)))) continue;
    if (isRed(at(t.looks.r(p, child(r, "rPr")).get("color"), "val"))) red += n;
    else other += n;
  }
  return red > other;
}

/**
 * The template's notes to the author: red lines that give instructions, with the red lines around
 * them, and a list of warnings. `filled`: names of parts the article filled. Under the name of a
 * part the author still has to write, the note stays: it says what belongs there.
 */
function notesToAuthor(t: Text, filled: ReadonlySet<Element>, taken: ReadonlySet<Element>): Para[] {
  const out: Para[] = [];
  const list = t.paras.filter((x) => tidy(x.text));
  const free = (x: Para) => !taken.has(x.p) && !filled.has(x.p) && !x.hit;
  for (let i = 0; i < list.length; ) {
    const x = list[i]!;
    if (!free(x) || !(redLine(t, x.p) || WARNS.test(tidy(x.text)))) {
      i++;
      continue;
    }
    let j = i + 1;
    const same = (y: Para) => free(y) && y.p.parentNode === x.p.parentNode;
    while (j < list.length && same(list[j]!) && redLine(t, list[j]!.p)) j++;
    const run = list.slice(i, j);
    const warned = run.some((y) => WARNS.test(tidy(y.text)));
    const above = list[i - 1];
    const under = above && above.p.parentNode === x.p.parentNode && tidy(above.text).length < 60 && !filled.has(above.p) && !out.includes(above);
    if (warned || (!under && run.some((y) => TELLS.test(tidy(y.text)) && !KEEPS.test(y.text)))) {
      out.push(...run.filter((y) => !KEEPS.test(y.text)));
      if (warned) while (j < list.length && same(list[j]!) && (t.looks.num(list[j]!.p) || TELLS.test(tidy(list[j]!.text)))) out.push(list[j++]!);
    }
    i = j;
  }
  return out;
}

/** Takes a paragraph away; where one must stay (a cell, a text box, a section's end) only its words go. */
function erase(p: Element): void {
  const only = !named(p.parentNode as Element, "body") && [...children(p.parentNode!)].filter((e) => named(e, "p")).length < 2;
  if (!only && !child(child(p, "pPr"), "sectPr") && !all(p, "drawing").length && !all(p, "pict").length && !all(p, "br").length) return drop(p);
  for (const r of runsOf(p)) for (const c of [...children(r)]) if (named(c, "t")) drop(c);
}

/** A line with the author's name, title, institution or address. */
function authorLine(text: string): boolean {
  const s = tidy(text).replace(/[*†‡\d¹²³]+/g, "").trim();
  if (!s || s.length > 200) return false;
  if (/@|orcid|üniversite|fakülte|enstitü|university|faculty|institute|(?:^|\s)(?:prof|doç|dr|öğr|arş)\.?\s/iu.test(s)) return true;
  return s.length <= 60 && /^\p{Lu}[\p{L}.’'-]*(?:\s+\p{Lu}[\p{L}.’'-]*){1,4}(?:\s*[,&-]\s*\p{Lu}[\p{L}.’'-]*(?:\s+\p{Lu}[\p{L}.’'-]*){1,4})*$/u.test(s);
}

// ---------------------------------------------------------------- bringing the template's parts over

const PICTURES = /\/(?:image|hyperlink|chart|diagramData|diagramLayout|diagramQuickStyle|diagramColors|diagramDrawing|chartUserShapes|chartColorStyle|chartStyle)$/;

class Mover {
  private readonly parts = new Map<string, string>();
  private readonly stories = new Map<string, string>();
  private readonly nums = new Map<string, string>();
  private readonly tables = new Set<string>();
  private readonly notes = new Map<string, string>();
  constructor(private readonly from: Text, private readonly to: Text) {}

  private get doc(): Document {
    return this.to.pkg.doc("word/document.xml");
  }

  private copyPart(path: string): string {
    const have = this.parts.get(path);
    if (have) return have;
    const { pkg } = this.from;
    const out = this.to.pkg;
    const name = out.free(path);
    this.parts.set(path, name);
    out.files[name] = pkg.files[path]!;
    out.setType(name, pkg.type(path) ?? "application/octet-stream");
    if (pkg.has(relsOf(path))) for (const r of children(pkg.root(relsOf(path)))) {
      const type = r.getAttribute("Type")!;
      if (!PICTURES.test(type) || r.getAttribute("TargetMode") === "External") continue;
      const target = resolve(path, r.getAttribute("Target")!);
      if (!pkg.has(target)) continue;
      const id = out.addRel(name, type, this.copyPart(target));
      const root = out.rels(name);
      for (const x of children(root)) if (x.getAttribute("Id") === id) x.setAttribute("Id", r.getAttribute("Id")!);
    }
    return name;
  }

  /** A header or footer. */
  private story(path: string): string {
    const have = this.stories.get(path);
    if (have) return have;
    const name = this.to.pkg.free(path);
    this.stories.set(path, name);
    const d = this.from.pkg.fresh(path);
    this.to.pkg.put(name, d);
    this.adopt(this.from.pkg.root(path), d.documentElement, path, name);
    this.to.pkg.setType(name, this.from.pkg.type(path)!);
    return name;
  }

  private tableStyle(id: string): void {
    if (this.tables.has(id)) return;
    this.tables.add(id);
    const s = this.from.looks.styles.get(id);
    const path = this.to.pkg.related("styles");
    if (!s || !path) return;
    const root = this.to.pkg.root(path);
    const e = this.from.looks.plain(root.ownerDocument.importNode(s.e, true) as Element);
    setAt(e, "styleId", `KS_${id}`);
    setAt(e, "customStyle", "1");
    e.removeAttributeNS(W, "default");
    setAt(child(e, "name")!, "val", `Künye ${s.name}`);
    for (const x of ["link", "next", "aliases"]) for (const c of [child(e, x)]) if (c) drop(c);
    const base = child(e, "basedOn");
    if (base) {
      this.tableStyle(at(base, "val")!);
      setAt(base, "val", `KS_${at(base, "val")}`);
    }
    root.appendChild(e);
  }

  private number(id: string): string | null {
    const have = this.nums.get(id);
    if (have) return have;
    const src = this.from.pkg.related("numbering");
    if (!src || !this.from.pkg.has(src)) return null;
    const list = [...children(this.from.pkg.root(src))];
    const n = list.find((e) => named(e, "num") && at(e, "numId") === id);
    const a = n && list.find((e) => named(e, "abstractNum") && at(e, "abstractNumId") === at(child(n, "abstractNumId"), "val"));
    if (!n || !a) return null;
    const out = this.to.pkg;
    let path = out.related("numbering");
    if (!path || !out.has(path)) {
      path = "word/numbering.xml";
      out.put(path, out.xml.parse(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:numbering xmlns:w="${W}"/>`));
      out.setType(path, "application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml");
      out.addRel("word/document.xml", `${R}/numbering`, path);
    }
    const root = out.root(path);
    const next = (tag: string, attr: string) => String(Math.max(0, ...[...children(root)].filter((e) => named(e, tag)).map((e) => num(at(e, attr)))) + 1);
    const a2 = this.from.looks.plain(root.ownerDocument.importNode(a, true) as Element);
    const n2 = root.ownerDocument.importNode(n, true) as Element;
    const aid = next("abstractNum", "abstractNumId");
    const nid = next("num", "numId");
    setAt(a2, "abstractNumId", aid);
    for (const x of ["nsid", "styleLink", "numStyleLink"]) for (const e of all(a2, x)) drop(e);
    for (const x of ["pStyle", "lvlPicBulletId"]) for (const e of all(a2, x)) drop(e);
    setAt(n2, "numId", nid);
    setAt(child(n2, "abstractNumId")!, "val", aid);
    const first = [...children(root)].find((e) => named(e, "num") || named(e, "numIdMacAtCleanup"));
    root.insertBefore(a2, first ?? null);
    root.insertBefore(n2, [...children(root)].find((e) => named(e, "numIdMacAtCleanup")) ?? null);
    this.nums.set(id, nid);
    return nid;
  }

  /** The author's "*" note and the like. */
  private note(kind: "footnote" | "endnote", id: string): string | null {
    const key = kind + id;
    const have = this.notes.get(key);
    if (have) return have;
    const src = this.from.pkg.related(`${kind}s`);
    const e = src && this.from.pkg.has(src) ? [...children(this.from.pkg.root(src))].find((x) => named(x, kind) && at(x, "id") === id) : undefined;
    if (!e || !src) return null;
    const out = this.to.pkg;
    let path = out.related(`${kind}s`);
    if (!path || !out.has(path)) {
      path = `word/${kind}s.xml`;
      const sep = (t: string, i: number) => `<w:${kind} w:type="${t}" w:id="${i}"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:${t}/></w:r></w:p></w:${kind}>`;
      out.put(path, out.xml.parse(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:${kind}s xmlns:w="${W}">${sep("separator", -1)}${sep("continuationSeparator", 0)}</w:${kind}s>`));
      out.setType(path, `application/vnd.openxmlformats-officedocument.wordprocessingml.${kind}s+xml`);
      out.addRel("word/document.xml", `${R}/${kind}s`, path);
    }
    const root = out.root(path);
    const next = String(Math.max(0, ...[...children(root)].map((x) => num(at(x, "id")))) + 1);
    const copy = root.ownerDocument.importNode(e, true) as Element;
    setAt(copy, "id", next);
    root.appendChild(copy);
    this.notes.set(key, next);
    this.adopt(e, copy, src, path);
    return next;
  }

  private relation(e: Element, value: string, src: string, dst: string): string | null {
    const r = this.from.pkg.rel(src, value);
    if (!r) return null;
    const type = r.getAttribute("Type")!;
    const target = r.getAttribute("Target")!;
    const out = this.to.pkg;
    // Only links stay outside: a picture fetched from a server would tell it who opens the file.
    if (r.getAttribute("TargetMode") === "External") return /\/hyperlink$/.test(type) && /^(?:https?|mailto):/i.test(target) ? out.addRel(dst, type, target, true) : null;
    const path = resolve(src, target);
    if (!this.from.pkg.has(path)) return null;
    if (/\/(?:header|footer)$/.test(type) && (named(e, "headerReference") || named(e, "footerReference"))) return out.addRel(dst, type, this.story(path));
    return PICTURES.test(type) ? out.addRel(dst, type, this.copyPart(path)) : null;
  }

  /** `copy` is a clone of `src`: every paragraph gets its whole look written on it, every reference its new part. */
  adopt(src: Element, copy: Element, srcPath: string, dstPath: string): void {
    const { looks } = this.from;
    const pairs = (name: string): [Element, Element][] => {
      const [a, b] = [all(src, name), all(copy, name)];
      if (named(src, name)) (a.unshift(src), b.unshift(copy));
      return a.map((x, i) => [x, b[i]!]);
    };
    const paras = pairs("p");
    const runs = pairs("r");
    const looksP = paras.map(([p]) => ({ p: looks.p(p), mark: looks.r(p, child(child(p, "pPr"), "rPr")), num: looks.num(p) }));
    const looksR = runs.map(([r]) => {
      const p = within(r, "p");
      return p ? looks.r(p, child(r, "rPr")) : null;
    });
    const d = copy.ownerDocument;
    const write = (into: Element, props: Props, order: readonly string[]) => {
      for (const e of props.values()) put(into, looks.plain(d.importNode(e, true) as Element), order);
    };
    paras.forEach(([, p], i) => {
      const x = looksP[i]!;
      const pPr = pPrOf(p);
      for (const c of children(pPr)) if (!named(c, "sectPr")) drop(c);
      write(pPr, x.p, P_ORDER);
      put(pPr, make(d, "pStyle", { val: BASE }), P_ORDER);
      const id = x.num && at(child(x.num, "numId"), "val");
      const nid = id && id !== "0" ? this.number(id) : null;
      if (nid) {
        const e = make(d, "numPr");
        e.appendChild(make(d, "ilvl", { val: at(child(x.num!, "ilvl"), "val") ?? "0" }));
        e.appendChild(make(d, "numId", { val: nid }));
        put(pPr, e, P_ORDER);
      }
      const mark = make(d, "rPr");
      write(mark, x.mark, R_ORDER);
      put(pPr, mark, P_ORDER);
    });
    runs.forEach(([, r], i) => {
      const x = looksR[i];
      if (!x) return;
      const rPr = rPrOf(r);
      for (const c of children(rPr)) if (c.namespaceURI === W) drop(c);
      write(rPr, x, R_ORDER);
    });
    for (const [t] of pairs("tbl")) {
      const usual = [...looks.styles.values()].find((s) => s.type === "table" && /^(?:1|true|on)$/.test(at(s.e, "default") ?? ""))?.id;
      const id = at(child(child(t, "tblPr"), "tblStyle"), "val") ?? usual;
      if (id) this.tableStyle(id);
    }
    for (const [, t] of pairs("tblStyle")) setAt(t, "val", `KS_${at(t, "val")}`);
    this.clean(copy);
    looks.paint(copy);
    const gone: Element[] = [];
    const visit = (e: Element) => {
      if (named(e, "footnoteReference") || named(e, "endnoteReference")) {
        const id = this.note(e.localName === "footnoteReference" ? "footnote" : "endnote", at(e, "id")!);
        if (id) setAt(e, "id", id);
        else gone.push(e);
        return;
      }
      for (let i = e.attributes.length - 1; i >= 0; i--) {
        const a = e.attributes[i]!;
        if (a.namespaceURI !== R) continue;
        const to = this.relation(e, a.value, srcPath, dstPath);
        if (to) e.setAttributeNS(R, a.name, to);
        else if (named(e, "hyperlink")) e.removeAttributeNS(R, a.localName);
        else gone.push(e);
      }
    };
    visit(copy);
    walk(copy, visit);
    for (const e of gone) drop(named(e, "headerReference") || named(e, "footerReference") ? e : within(e, "r", copy) ?? e);
  }

  /** What only makes sense in the template itself: review marks, bookmarks, bindings, form code. */
  private clean(root: Element): void {
    // The copy of a text box for Word 2007 would keep the sample text; links and pictures there are the same.
    const old: Element[] = [];
    walk(root, (e) => {
      if (e.namespaceURI !== MC || e.localName !== "Fallback") return;
      const choice = [...children(e.parentNode!)].find((x) => x.localName === "Choice");
      if (choice && all(choice, "txbxContent").length) old.push(e);
      return false;
    });
    for (const e of old) drop(e);
    for (const x of ["ins", "moveTo"]) for (const e of all(root, x)) if (e.parentNode && !within(e, "rPr")) unwrap(e);
    for (const x of ["del", "moveFrom", "bookmarkStart", "bookmarkEnd", "commentRangeStart", "commentRangeEnd", "commentReference", "permStart", "permEnd", "proofErr", "moveFromRangeStart", "moveFromRangeEnd", "moveToRangeStart", "moveToRangeEnd", "dataBinding", "altChunk", "object", "control", "lastRenderedPageBreak"])
      for (const e of all(root, x)) if (e.parentNode) drop(e);
    for (const e of all(root, "sdtPr")) for (const x of [child(e, "id")]) if (x) drop(x);
    const strip = (e: Element) => {
      for (let i = e.attributes.length - 1; i >= 0; i--) {
        const a = e.attributes[i]!;
        if (/^(?:paraId|textId)$/.test(a.localName) || (a.namespaceURI === W && /^rsid/.test(a.localName))) e.removeAttributeNS(a.namespaceURI, a.localName);
      }
    };
    strip(root);
    walk(root, strip);
    // A header that repeats a paragraph by its style name: that style is not in this file.
    for (const p of [...(named(root, "p") ? [root] : []), ...all(root, "p")]) {
      let open: Element[] | null = null;
      let named_ = false;
      for (const r of runsOf(p)) {
        const f = child(r, "fldChar");
        const kind = f && at(f, "fldCharType");
        if (kind === "begin") (open = [r]), (named_ = false);
        else if (open) {
          const ins = child(r, "instrText");
          if (ins) (open.push(r), (named_ ||= /STYLEREF/i.test(ins.textContent ?? "")));
          else if (kind) open.push(r);
          if (kind === "end") {
            if (named_) for (const x of open) drop(x);
            open = null;
          }
        }
      }
      for (const e of all(p, "fldSimple")) if (/STYLEREF/i.test(at(e, "instr") ?? "")) unwrap(e);
    }
  }

  block(e: Element): Element {
    const copy = this.doc.importNode(e, true) as Element;
    this.adopt(e, copy, "word/document.xml", "word/document.xml");
    return copy;
  }

  section(e: Element): Element {
    return this.block(e);
  }

  /** Prefixes named in attributes (mc:Ignorable, mc:Choice Requires) must be declared at the top. */
  prefixes(): void {
    const from = this.from.pkg.root("word/document.xml");
    const to = this.to.pkg.root("word/document.xml");
    for (let i = 0; i < from.attributes.length; i++) {
      const a = from.attributes[i]!;
      if (a.name.startsWith("xmlns:") && !to.hasAttribute(a.name)) to.setAttributeNS(XMLNS, a.name, a.value);
    }
    const [a, b] = [from, to].map((e) => (e.getAttributeNS(MC, "Ignorable") ?? "").split(/\s+/).filter(Boolean));
    const list = [...new Set([...b!, ...a!])].filter((x) => to.hasAttribute(`xmlns:${x}`));
    if (list.length) to.setAttributeNS(MC, "mc:Ignorable", list.join(" "));
  }
}

// ---------------------------------------------------------------- the article's text in the template's layout

/** The look of one kind of paragraph, from a sample in the template. */
interface Sample {
  readonly p: Props;
  readonly r: Props;
}

function sampleOf(t: Text, p: Element): Sample {
  return { p: t.looks.p(p), r: t.looks.r(p, mainRun(p)) };
}

/** The look most of the text has. */
function usualSample(t: Text, list: readonly Para[]): Sample | null {
  const by = new Map<string, { n: number; p: Element }>();
  for (const x of list) {
    const s = sampleOf(t, x.p);
    const k = lookOf(s.p, s.r);
    const have = by.get(k);
    if (have) have.n += x.text.length;
    else by.set(k, { n: x.text.length, p: x.p });
  }
  const best = [...by.values()].sort((a, b) => b.n - a.n)[0];
  return best ? sampleOf(t, best.p) : null;
}

interface Samples {
  readonly body: Sample | null;
  readonly headings: ReadonlyMap<number, Sample>;
  readonly bibliography: Sample | null;
  readonly note: Sample | null;
  readonly oz: Sample | null;
  readonly quote: Sample | null;
}

const depth = (text: string) => /^\s*(\d+(?:\.\d+)*)\.?\s/.exec(text)?.[1]!.split(".").length ?? 0;

type Role = "heading" | "body" | "bibliography" | "list" | "skip" | "none";
interface Placed {
  readonly x: Para;
  readonly role: Role;
  readonly level: number;
  readonly part: Hit | null;
}

/** A block quotation: indented on both sides, neither centred nor written from the right. */
function isQuote(t: Text, p: Element): boolean {
  const x = t.looks.p(p);
  const i = x.get("ind");
  return num(at(i, "left") ?? at(i, "start")) > 0 && num(at(i, "right") ?? at(i, "end")) > 0 && !/^(?:center|right|end)$/.test(at(x.get("jc"), "val") ?? "") && !on(x.get("bidi"));
}

/** What each paragraph after the front pages is. */
function rolesOf(t: Text): Placed[] {
  let part: Hit | null = null;
  return t.paras.filter((x) => x.block >= t.start).map((x): Placed => {
    const text = tidy(x.text);
    if (within(x.p, "tbl") || boxed(x.p)) return { x, role: "none", level: 0, part };
    if (!text) return { x, role: "skip", level: 0, part };
    const p = t.looks.p(x.p);
    const list = t.looks.num(x.p);
    const isList = list !== undefined && at(child(list, "numId"), "val") !== "0";
    const bold = on(t.looks.r(x.p, mainRun(x.p)).get("b"));
    const level = t.looks.level(x.p);
    const heads = level > 0 || (x.hit && !x.hit.label) || (bold && text.length <= 150 && !/[.!?…:]["”’)]?$/.test(text));
    if (heads) {
      if (x.hit) part = x.hit.name;
      else if (part !== "kaynakca" || level === 1) part = null;
      return { x, role: "heading", part, level: level || depth(text) || (isList ? num(at(child(list!, "ilvl"), "val")) + 1 : 1) };
    }
    if (part === "kaynakca") return { x, role: "bibliography", level: 0, part };
    if (isList) return { x, role: "list", level: 0, part };
    const i = p.get("ind");
    if (/^(?:center|right|end)$/.test(at(p.get("jc"), "val") ?? "") || (num(at(i, "left")) > 0 && num(at(i, "right")) > 0) || on(p.get("bidi")) || /^(?:caption|resim yazısı|quote|alıntı|intense quote)$/i.test(t.looks.styles.get(at(child(child(x.p, "pPr"), "pStyle"), "val") ?? "")?.name ?? "")) return { x, role: "skip", level: 0, part };
    return { x, role: "body", level: 0, part };
  });
}

/** What the template's own style says, where it shows no sample of it. */
function styleSample(t: Text, id: string): Sample {
  const d = t.pkg.doc("word/document.xml");
  const p = make(d, "p");
  pPrOf(p).appendChild(make(d, "pStyle", { val: id }));
  return { p: t.looks.p(p), r: t.looks.r(p, undefined) };
}

/** A rule of the journal's own page, where the template shows no sample. */
function sampleFrom(d: Document, r: ParaRule | undefined, body: Sample | null): Sample | null {
  if (!r?.font && !r?.size) return null;
  const tw = (cm: number) => String(Math.round(cm * 567));
  const pt = (v: number) => String(Math.round(v * 20));
  const spacing = make(d, "spacing", { before: pt(r.before ?? 0), after: pt(r.after ?? 0), line: String(Math.round((r.line ?? 1) * 240)), lineRule: "auto" });
  const first = r.first ?? 0;
  const ind = make(d, "ind", { left: tw(r.left ?? Math.max(0, -first)), ...(first < 0 ? { hanging: tw(-first) } : { firstLine: tw(first) }) });
  const p: Props = new Map([["spacing", spacing], ["ind", ind], ["jc", make(d, "jc", { val: r.justify ? "both" : "left" })]]);
  const face = r.font ?? at(body?.r.get("rFonts"), "ascii") ?? "Times New Roman";
  const size = r.size ? String(Math.round(r.size * 2)) : at(body?.r.get("sz"), "val") ?? "24";
  const run: Props = new Map([["rFonts", make(d, "rFonts", { ascii: face, hAnsi: face, cs: face })], ["sz", make(d, "sz", { val: size })], ["szCs", make(d, "szCs", { val: size })]]);
  if (r.bold) run.set("b", make(d, "b"));
  return { p, r: run };
}

/** Samples from the template; what it does not show comes from the journal's written rules. */
function samplesOf(t: Text, j: Journal | undefined): Samples & { readonly ruled: readonly string[] } {
  const s = readSamples(t);
  const d = t.pkg.doc("word/document.xml");
  const ruled: string[] = [];
  const or = (have: Sample | null, rule: ParaRule | undefined, what: string): Sample | null => {
    const x = have ? null : sampleFrom(d, rule, s.body);
    if (x) ruled.push(what);
    return have ?? x;
  };
  const body = or(s.body, j?.body, "ana metin");
  const heading = s.headings.size ? null : or(null, j?.heading, "başlık");
  const style = [...t.looks.styles.values()].find((x) => x.type === "paragraph" && /^(?:footnote text|dipnot metni)$/i.test(x.name));
  const note = or(s.note, j?.footnote, "dipnot") ?? (style ? styleSample(t, style.id) : null);
  return { ...s, body, headings: heading ? new Map([[1, heading]]) : s.headings, bibliography: or(s.bibliography, j?.bibliography, "kaynakça"), note, ruled };
}

function readSamples(t: Text): Samples {
  const roles = rolesOf(t);
  const end = roles.findIndex((x) => x.part === "kaynakca");
  const text = end < 0 ? roles : roles.slice(0, end);
  const long = text.filter((x) => x.role === "body" && x.x.text.length >= 60).map((x) => x.x);
  const headings = new Map<number, Sample>();
  for (const x of text) if (x.role === "heading" && !headings.has(x.level)) headings.set(x.level, sampleOf(t, x.x.p));
  const path = t.pkg.related("footnotes");
  const notes = path && t.pkg.has(path) ? [...children(t.pkg.root(path))].filter((e) => named(e, "footnote") && !at(e, "type")).flatMap((e) => parasOf(e)).map((p): Para => ({ p, text: textOf(p), hit: null, block: 0 })).filter((x) => tidy(x.text)) : [];
  const oz = t.found.find((f) => (f.slot === "oz" || f.slot === "abstract") && f.content.length);
  return {
    body: usualSample(t, long),
    headings,
    bibliography: usualSample(t, roles.filter((x) => x.role === "bibliography" && x.x.text.length > 20).map((x) => x.x)),
    note: usualSample(t, notes),
    oz: oz ? sampleOf(t, oz.content[0]!) : null,
    quote: usualSample(t, text.filter((x) => x.role === "skip" && x.x.text.length >= 60 && isQuote(t, x.x.p)).map((x) => x.x)),
  };
}

/** Spacing, indents and alignment written out in full, so that no style of the article shows through. */
function layoutOf(d: Document, s: Sample): Element[] {
  const full = (name: string, usual: Readonly<Record<string, string>>) => {
    const e = make(d, name, usual);
    const from = s.p.get(name);
    if (from) for (let i = 0; i < from.attributes.length; i++) if (from.attributes[i]!.namespaceURI === W) setAt(e, from.attributes[i]!.localName, from.attributes[i]!.value);
    if (name === "ind") at(e, "hanging") !== null ? e.removeAttributeNS(W, "firstLine") : at(e, "firstLine") === null && setAt(e, "firstLine", "0");
    return e;
  };
  return [full("spacing", { before: "0", after: "0", line: "240", lineRule: "auto" }), full("ind", { left: "0", right: "0" }), make(d, "jc", { val: at(s.p.get("jc"), "val") ?? "left" }), make(d, "contextualSpacing", { val: on(s.p.get("contextualSpacing")) ? "1" : "0" })];
}

function layFont(rPr: Element, s: Sample, how: { size?: boolean; bold?: boolean; arabic?: boolean }): void {
  const d = rPr.ownerDocument;
  const from = s.r.get("rFonts");
  const old = child(rPr, "rFonts");
  const f = (old?.cloneNode(true) as Element | undefined) ?? make(d, "rFonts");
  for (const [k, theme] of [["ascii", "asciiTheme"], ["hAnsi", "hAnsiTheme"], ...(how.arabic ? [["cs", "cstheme"] as const] : [])] as const) {
    setAt(f, k, at(from, k) ?? at(from, "ascii") ?? "Times New Roman");
    f.removeAttributeNS(W, theme);
  }
  f.removeAttributeNS(W, "hint");
  put(rPr, f, R_ORDER);
  if (how.size) put(rPr, make(d, "sz", { val: at(s.r.get("sz"), "val") ?? "20" }), R_ORDER);
  if (how.arabic) put(rPr, make(d, "szCs", { val: at(s.r.get("szCs"), "val") ?? "20" }), R_ORDER);
  if (how.bold !== undefined) for (const x of ["b", "bCs"]) put(rPr, make(d, x, { val: how.bold ? "1" : "0" }), R_ORDER);
}

/** The colour of the design; red and grey are how templates mark sample text. */
function colorOf(d: Document, s: Sample): Element {
  const v = at(s.r.get("color"), "val") ?? "auto";
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(v.slice(i, i + 2), 16));
  const sample = !/^[\da-f]{6}$/i.test(v) || (r! > 150 && g! < 90 && b! < 90) || (Math.max(r!, g!, b!) - Math.min(r!, g!, b!) < 12 && r! > 60);
  return make(d, "color", { val: sample ? "auto" : v });
}

function lay(p: Element, s: Sample, role: Role): void {
  const d = p.ownerDocument;
  const pPr = pPrOf(p);
  const whole = role === "heading" || role === "body" || role === "bibliography";
  if (whole) for (const e of layoutOf(d, s)) put(pPr, e, P_ORDER);
  const how = { size: role !== "skip", ...(role === "heading" ? { bold: on(s.r.get("b")) } : {}) };
  for (const r of runsOf(p)) {
    // Arabic words keep the font and size the author chose.
    if (ARABIC.test(runText(r))) continue;
    const rPr = rPrOf(r);
    layFont(rPr, s, how);
    if (role === "heading") put(rPr, colorOf(d, s), R_ORDER);
  }
  if (whole) {
    const mark = child(pPr, "rPr") ?? make(d, "rPr");
    layFont(mark, s, how);
    if (!mark.parentNode) put(pPr, mark, P_ORDER);
  }
}

/** The style itself, for paragraphs written later. */
function layStyle(style: Element, s: Sample, heading: boolean): void {
  const d = style.ownerDocument;
  const order = ["name", "aliases", "basedOn", "next", "link", "autoRedefine", "hidden", "uiPriority", "semiHidden", "unhideWhenUsed", "qFormat", "locked", "personal", "personalCompose", "personalReply", "rsid", "pPr", "rPr", "tblPr"];
  const get = (name: string) => {
    const e = child(style, name) ?? make(d, name);
    if (!e.parentNode) put(style, e, order);
    return e;
  };
  for (const e of layoutOf(d, s)) put(get("pPr"), e, P_ORDER);
  layFont(get("rPr"), s, { size: true, ...(heading ? { bold: on(s.r.get("b")) } : {}) });
  if (heading) {
    put(get("rPr"), colorOf(d, s), R_ORDER);
    // Capitals, slant and lines the earlier journal gave its headings.
    for (const x of ["i", "iCs", "caps", "smallCaps"]) put(get("rPr"), make(d, x, { val: on(s.r.get(x)) ? "1" : "0" }), R_ORDER);
    put(get("rPr"), make(d, "u", { val: at(s.r.get("u"), "val") ?? "none" }), R_ORDER);
    for (const x of ["pBdr", "shd"]) for (const e of [child(get("pPr"), x)]) if (e) drop(e);
  }
}

// ---------------------------------------------------------------- styles of an earlier template

const isTrue = (v: string | null) => /^(?:1|true|on)$/.test(v ?? "");
/** Künye's own styles of the text, by the names the pane uses in an open document. */
const OWN_STYLES = { body: ["KunyeAnaMetin", TEXT_STYLES.metin], bibliography: ["KunyeKaynakca", TEXT_STYLES.kaynakca], extended: ["KunyeAbstract", TEXT_STYLES.abstract] } as const;

/**
 * An article written in one journal's template carries that journal's styles: their names on the
 * paragraphs, and whatever they say that the new journal does not (capitals, borders, colours).
 * Here the text moves to Künye's own styles in the new journal's look and Word's own headings;
 * what has no sample in the new template keeps its look, written on the paragraph itself.
 */
class Shed {
  moved = 0;
  private readonly mine = new Set<string>();
  private readonly root: Element;
  constructor(private readonly t: Text, path: string) {
    this.root = t.pkg.root(path);
  }
  custom(id: string | null): boolean {
    const s = id === null ? undefined : this.t.looks.styles.get(id);
    return s !== undefined && isTrue(at(s.e, "customStyle"));
  }
  private idOf(p: Element): string | null {
    return at(child(child(p, "pPr"), "pStyle"), "val");
  }
  nameOf(p: Element): string {
    return this.t.looks.styles.get(this.idOf(p) ?? "")?.name ?? "";
  }
  /** Word's own style of that name in the article. */
  builtin(re: RegExp): string | null {
    return [...this.t.looks.styles.values()].find((s) => s.type === "paragraph" && !isTrue(at(s.e, "customStyle")) && re.test(s.name))?.id ?? null;
  }
  /** Künye's style in the new look; one left by an earlier journal is written anew. */
  own([id, name]: readonly [string, string], s: Sample): string {
    const old = [...this.t.looks.styles.values()].find((x) => x.name === name);
    if (old) drop(old.e);
    const d = this.root.ownerDocument;
    const e = make(d, "style", { type: "paragraph", customStyle: "1", styleId: old?.id ?? id });
    e.appendChild(make(d, "name", { val: name }));
    e.appendChild(make(d, "qFormat"));
    layStyle(e, s, false);
    layFont(child(e, "rPr")!, s, { size: true, arabic: true });
    this.root.appendChild(e);
    this.mine.add(old?.id ?? id);
    return old?.id ?? id;
  }
  /** What a run takes from a character style that belongs to a paragraph style ("Gövde Char"), written on the run. */
  runs(p: Element): void {
    for (const r of runsOf(p)) {
      const rPr = child(r, "rPr");
      const ref = child(rPr, "rStyle");
      const id = at(ref, "val");
      if (!rPr || !ref || !this.custom(id) || !child(this.t.looks.styles.get(id!)!.e, "link")) continue;
      const from: Props = new Map();
      for (const s of this.t.looks.chain(id, "character")) merge(from, child(s, "rPr"), SKIP_R);
      drop(ref);
      this.fillIn(rPr, from, ["b", "bCs", "i", "iCs", "vertAlign", "rtl"], R_ORDER);
    }
  }
  private fillIn(into: Element, from: Props, names: readonly string[] | null, order: readonly string[]): void {
    for (const [k, e] of from) if ((!names || names.includes(k)) && !child(into, k)) put(into, this.t.looks.plain(into.ownerDocument.importNode(e, true) as Element), order);
  }
  /** Text the new journal has a look for: the style changes, only the author's own emphasis stays. */
  to(p: Element, id: string): void {
    if (this.idOf(p) === id) return;
    const { looks } = this.t;
    const d = p.ownerDocument;
    // Arabic words keep the font and size they had, also when a style gave it.
    const arabic = [...runsOf(p)].filter((r) => ARABIC.test(runText(r))).map((r) => [r, looks.r(p, child(r, "rPr"))] as const);
    const list = looks.num(p);
    const pPr = pPrOf(p);
    if (this.custom(this.idOf(p))) this.moved++;
    put(pPr, make(d, "pStyle", { val: id }), P_ORDER);
    for (const [r, x] of arabic) {
      const fonts = child(rPrOf(r), "rFonts");
      if (fonts) drop(fonts);
      this.fillIn(rPrOf(r), x, ["rFonts", "sz", "szCs", "b", "bCs", "rtl"], R_ORDER);
    }
    // "1." before a heading is part of the text: it neither goes nor comes with the style.
    const now = looks.num(p);
    if (list !== now && !child(pPr, "numPr")) {
      const e = list ? (d.importNode(list, true) as Element) : make(d, "numPr");
      if (!list) e.appendChild(make(d, "numId", { val: "0" }));
      put(pPr, e, P_ORDER);
    }
    for (const x of ["pBdr", "shd", "framePr"]) for (const e of [child(pPr, x)]) if (e) drop(e);
  }
  /** No sample for it: its look is written out, the style's name goes. */
  keepLook(p: Element): void {
    if (!this.custom(this.idOf(p)) || this.mine.has(this.idOf(p)!)) return;
    const { looks } = this.t;
    const props = looks.p(p);
    const list = looks.num(p);
    const runs = [...all(p, "r")].filter((r) => within(r, "p") === p).map((r) => [r, looks.r(p, child(r, "rPr"))] as const);
    const mark = looks.r(p, child(child(p, "pPr"), "rPr"));
    const pPr = pPrOf(p);
    const level = looks.level(p);
    this.fillIn(pPr, props, null, P_ORDER);
    // Spacing, indents and fonts add up along the chain: the sum replaces the paragraph's own share.
    for (const k of ["spacing", "ind"]) for (const e of [props.get(k)]) if (e) put(pPr, p.ownerDocument.importNode(e, true) as Element, P_ORDER);
    if (list && !child(pPr, "numPr")) put(pPr, p.ownerDocument.importNode(list, true) as Element, P_ORDER);
    if (level && !child(pPr, "outlineLvl")) put(pPr, make(p.ownerDocument, "outlineLvl", { val: String(level - 1) }), P_ORDER);
    put(pPr, make(p.ownerDocument, "pStyle", { val: BASE }), P_ORDER);
    const write = (rPr: Element, x: Props) => {
      for (const e of [child(rPr, "rFonts")]) if (e) drop(e);
      this.fillIn(rPr, x, null, R_ORDER);
    };
    for (const [r, x] of runs) write(rPrOf(r), x);
    const m = child(pPr, "rPr") ?? make(p.ownerDocument, "rPr");
    write(m, mark);
    if (!m.parentNode) put(pPr, m, P_ORDER);
    this.moved++;
  }
  /** Styles nothing in the finished file uses go; returns how many. */
  prune(): number {
    const { pkg, looks } = this.t;
    // Second copies of text boxes and the like, which are not read as text above.
    for (const p of all(pkg.root("word/document.xml"), "p")) this.keepLook(p);
    const list = [...children(this.root)].filter((e) => named(e, "style"));
    const byId = new Map(list.map((e) => [at(e, "styleId")!, e]));
    const isCustom = (e: Element | undefined) => e !== undefined && isTrue(at(e, "customStyle"));
    // Word's own styles that stood on one of the earlier template's: the sum is written on them.
    for (const e of list) {
      const base = child(e, "basedOn");
      if (!base || isCustom(e) || !isCustom(byId.get(at(base, "val")!))) continue;
      const type = at(e, "type") ?? "paragraph";
      for (const [tag, skip, order] of [["pPr", SKIP_P, P_ORDER], ["rPr", SKIP_R, R_ORDER]] as const) {
        const sum: Props = new Map();
        for (const s of looks.chain(at(e, "styleId"), type)) merge(sum, child(s, tag), skip);
        if (!sum.size) continue;
        const into = child(e, tag) ?? make(e.ownerDocument, tag);
        // Borders and shading are the earlier journal's design, not a measure.
        for (const x of ["pBdr", "shd"]) sum.delete(x);
        for (const x of sum.values()) put(into, looks.plain(e.ownerDocument.importNode(x, true) as Element), order);
        if (!into.parentNode) e.insertBefore(into, tag === "pPr" ? child(e, "rPr") ?? child(e, "tblPr") ?? null : child(e, "tblPr") ?? null);
      }
      drop(base);
    }
    const used = new Set<string>([BASE]);
    const take = (id: string | null) => {
      if (id === null || used.has(id)) return;
      used.add(id);
      take(at(child(byId.get(id), "basedOn"), "val"));
    };
    for (const path of pkg.stories()) for (const tag of ["pStyle", "rStyle", "tblStyle"]) for (const e of all(pkg.root(path), tag)) take(at(e, "val"));
    const numbering = pkg.related("numbering");
    if (numbering && pkg.has(numbering)) for (const tag of ["styleLink", "numStyleLink"]) for (const e of all(pkg.root(numbering), tag)) take(at(e, "val"));
    for (const [id, e] of byId) if (!isCustom(e)) take(id);
    for (const [, id] of Object.entries(OWN_STYLES)) for (const s of list) if (at(child(s, "name"), "val") === id[1]) take(at(s, "styleId"));
    let gone = 0;
    for (const [id, e] of byId) if (!used.has(id)) {
      drop(e);
      gone++;
    }
    for (const [id, e] of byId) if (used.has(id)) for (const x of ["next", "link"]) for (const c of [child(e, x)]) if (c && !used.has(at(c, "val")!)) drop(c);
    if (numbering && pkg.has(numbering)) for (const e of all(pkg.root(numbering), "pStyle")) if (!used.has(at(e, "val")!)) drop(e);
    return gone;
  }
}

/** Takes the first `n` characters off a paragraph. */
function cut(p: Element, n: number): void {
  for (const r of runsOf(p)) for (const c of [...children(r)]) {
    if (n <= 0) return;
    if (/^(?:tab|br|cr|noBreakHyphen)$/.test(c.localName)) (n--, drop(c));
    else if (named(c, "t")) {
      const s = c.textContent ?? "";
      c.textContent = s.slice(n);
      c.setAttributeNS(XML_NS, "xml:space", "preserve");
      n -= s.length;
    }
  }
}

/** The article's words in a template paragraph's place and look. `keep`: characters of the template's own label. */
function fill(slot: Element, looks: Sample, own: Element, arabic: boolean, keep = 0): void {
  const d = slot.ownerDocument;
  let before: Node | null = null;
  let left = keep;
  let seen = false;
  for (const r of runsOf(slot)) {
    const text = runText(r);
    const only = [...children(r)].every((c) => named(c, "rPr") || /^(?:t|tab|br|cr|noBreakHyphen|sym|softHyphen)$/.test(c.localName));
    if (left > 0 && text.length <= left) {
      left -= text.length;
      continue;
    }
    if (left > 0) {
      // The label and the sample share a run.
      const tail = r.cloneNode(true) as Element;
      let n = left;
      for (const c of [...children(r)]) if (named(c, "t")) {
        const s = c.textContent ?? "";
        c.textContent = s.slice(0, Math.max(0, n));
        c.setAttributeNS(XML_NS, "xml:space", "preserve");
        n -= s.length;
      }
      left = 0;
      r.parentNode!.insertBefore(tail, r.nextSibling);
      before = tail;
      seen = true;
      continue;
    }
    if (!only || !text) continue;
    if (!seen) (before = r), (seen = true);
    else drop(r);
  }
  const holder = before ? before.parentNode! : slot;
  for (const c of [...children(own)]) {
    if (named(c, "pPr")) continue;
    holder.insertBefore(c, before);
    const runs = named(c, "r") ? [c] : runsOf(c);
    for (const r of runs) {
      const isArabic = ARABIC.test(runText(r));
      if (isArabic && !arabic) continue;
      const rPr = rPrOf(r);
      layFont(rPr, looks, { size: true, arabic: true, ...(on(looks.r.get("b")) || arabic ? { bold: on(looks.r.get("b")) } : {}) });
      put(rPr, colorOf(d, looks), R_ORDER);
      if (on(looks.r.get("i"))) put(rPr, make(d, "i", { val: "1" }), R_ORDER);
      if (arabic && isArabic) put(rPr, make(d, "rtl"), R_ORDER);
      if (child(rPr, "rStyle") && /^(?:Heading|Balk)/.test(at(child(rPr, "rStyle"), "val")!)) drop(child(rPr, "rStyle")!);
    }
  }
  if (before) drop(before);
}

const SETTINGS_AFTER = ["bookFoldRevPrinting", "bookFoldPrinting", "bookFoldPrintingSheets", "drawingGridHorizontalSpacing", "drawingGridVerticalSpacing", "displayHorizontalDrawingGridEvery", "displayVerticalDrawingGridEvery", "doNotUseMarginsForDrawingGridOrigin", "drawingGridHorizontalOrigin", "drawingGridVerticalOrigin", "doNotShadeFormData", "noPunctuationKerning", "characterSpacingControl", "printTwoOnOne", "strictFirstAndLastChars", "noLineBreaksAfter", "noLineBreaksBefore", "savePreviewPicture", "doNotValidateAgainstSchema", "saveInvalidXml", "ignoreMixedContent", "alwaysShowPlaceholderText", "doNotDemarcateInvalidXml", "saveXmlDataOnly", "useXSLTWhenSaving", "saveThroughXslt", "showXMLTags", "alwaysMergeEmptyNamespace", "updateFields", "hdrShapeDefaults", "footnotePr", "endnotePr", "compat", "docVars", "rsids", "mathPr", "attachedSchema", "themeFontLang", "clrSchemeMapping", "doNotIncludeSubdocsInStats", "doNotAutoCompressPictures", "forceUpgrade", "captions", "readModeInkLockDown", "smartTagType", "schemaLibrary", "shapeDefaults", "doNotEmbedSmartTags", "decimalSymbol", "listSeparator"];

function evenOdd(from: Package, to: Package): void {
  const [a, b] = [from, to].map((p) => {
    const path = p.related("settings");
    return path && p.has(path) ? p.root(path) : null;
  });
  if (!b) return;
  const have = child(b, "evenAndOddHeaders");
  const want = on(child(a, "evenAndOddHeaders"));
  if (have) drop(have);
  if (want) b.insertBefore(make(b.ownerDocument, "evenAndOddHeaders"), [...children(b)].find((e) => SETTINGS_AFTER.includes(e.localName) || e.namespaceURI !== W) ?? null);
}

const pageOf = (s: Element | undefined) => {
  const [z, m] = [child(s, "pgSz"), child(s, "pgMar")];
  return { w: num(at(z, "w"), 11906), h: num(at(z, "h"), 16838), top: num(at(m, "top"), 1440), right: num(at(m, "right"), 1440), bottom: num(at(m, "bottom"), 1440), left: num(at(m, "left"), 1440) };
};
const cm = (v: number) => String(Math.round((v / 567) * 100) / 100).replace(".", ",");
const pageText = (x: ReturnType<typeof pageOf>) => `kâğıt ${cm(x.w)} × ${cm(x.h)} cm; üst ${cm(x.top)}, sağ ${cm(x.right)}, alt ${cm(x.bottom)}, sol ${cm(x.left)} cm`;

/** The header and footer texts of a section: [kind, text]. */
function storiesOf(pkg: Package, s: Element | undefined): string[] {
  if (!s) return [];
  return [...children(s)].filter((e) => named(e, "headerReference") || named(e, "footerReference")).map((e) => {
    const r = pkg.rel("word/document.xml", e.getAttributeNS(R, "id") ?? "");
    const path = r && resolve("word/document.xml", r.getAttribute("Target")!);
    return `${e.localName} ${at(e, "type") ?? "default"}: ${path && pkg.has(path) ? tidy(parasOf(pkg.root(path)).map(textOf).join(" ")) : ""}`;
  }).sort();
}

/** The section that holds block `n`: its sectPr. */
function sectionAt(t: Text, n: number): Element | undefined {
  for (const b of t.blocks.slice(n)) for (const p of parasOf(b)) {
    const s = child(child(p, "pPr"), "sectPr");
    if (s) return s;
  }
  return child(t.body, "sectPr");
}

/** The article as a new file in the journal's own template. */
export function fitToTemplate(article: Uint8Array, template: Uint8Array, xml: Xml, journal?: Journal): Fitted {
  const T = new Text(new Package(openDocx(template, "Şablon dosyası"), xml));
  const article_ = openDocx(article, "Makaleniz");
  if (Object.keys(article_).some((n) => /_xmlsignatures|vbaProject/i.test(n))) throw new Error("İmzalı ya da makrolu belge şablona yerleştirilemez.");
  const D = new Text(new Package(article_, xml));
  if (D.looks.styles.has(BASE)) throw new Error("Bu belge zaten Künye'nin bir şablona yerleştirdiği kopya. Özgün makalenizi açıp oradan uygulayın; özgün belge değişmemiştir.");
  if (!T.found.length && !T.start) throw new Error("Seçtiğiniz dosyada Öz, Abstract ya da Giriş bölümü bulunamadı. Bu, derginin makale şablonu olmayabilir (yazar bilgi formu, telif formu gibi); makale şablonunu seçin.");
  const before = D.paras.map((x) => ({ text: tidy(x.text), hit: x.hit }));
  const samples = samplesOf(T, journal);
  const move = new Mover(T, D);
  const todo: string[] = [];
  const checks: Check[] = [];
  const doc = D.pkg.doc("word/document.xml");
  const stylesPath = D.pkg.related("styles");
  if (!stylesPath || !D.pkg.has(stylesPath)) throw new Error("Makalenizin stil bölümü okunamadı.");
  move.prefixes();

  // The base of everything that comes from the template: nothing of the article's styles shows through.
  {
    const root = D.pkg.root(stylesPath);
    const s = root.ownerDocument;
    const e = make(s, "style", { type: "paragraph", customStyle: "1", styleId: BASE });
    e.appendChild(make(s, "name", { val: "Künye Şablon" }));
    const p = make(s, "pPr");
    for (const x of [make(s, "spacing", { before: "0", after: "0", line: "240", lineRule: "auto" }), make(s, "ind", { left: "0", right: "0", firstLine: "0" }), make(s, "jc", { val: "left" })]) p.appendChild(x);
    const r = make(s, "rPr");
    for (const x of [make(s, "rFonts", { ascii: "Times New Roman", hAnsi: "Times New Roman", eastAsia: "Times New Roman", cs: "Times New Roman" }), make(s, "sz", { val: "20" }), make(s, "szCs", { val: "20" })]) r.appendChild(x);
    e.appendChild(p);
    e.appendChild(r);
    root.appendChild(e);
  }

  // ---- the article's body
  const roles = rolesOf(D);
  const ownSection = sectionAt(D, D.start);
  const ownStories = storiesOf(D.pkg, ownSection).filter((s) => !s.endsWith(": "));
  const count = { body: 0, heading: 0, bibliography: 0, list: 0, skip: 0, none: 0 };
  const laid: { p: Element; s: Sample }[] = [];
  const shed = new Shed(D, stylesPath);
  const styleIds = new Map<keyof typeof OWN_STYLES, string>();
  const styleFor = (k: keyof typeof OWN_STYLES, s: Sample) => styleIds.get(k) ?? styleIds.set(k, shed.own(OWN_STYLES[k], s)).get(k)!;
  const headingFor = (level: number): Sample | null => {
    for (let l = level; l > 0; l--) if (samples.headings.has(l)) return samples.headings.get(l)!;
    return [...samples.headings.values()][0] ?? null;
  };
  for (const { x, role, level, part } of roles) {
    shed.runs(x.p);
    if (role === "none") {
      shed.keepLook(x.p);
      continue;
    }
    const quote = role === "skip" && samples.quote !== null && isQuote(D, x.p);
    const s = quote ? samples.quote : role === "heading" ? headingFor(level) : role === "bibliography" ? samples.bibliography ?? samples.body : part === "extended" ? samples.oz ?? samples.body : samples.body;
    if (!s) {
      shed.keepLook(x.p);
      continue;
    }
    // Word's own lists of contents and figures keep their styles.
    if (role === "body" || role === "bibliography") {
      if (!/^(?:toc |table of |içindekiler |şekiller )/i.test(shed.nameOf(x.p))) shed.to(x.p, role === "bibliography" ? styleFor("bibliography", s) : part === "extended" ? styleFor("extended", s) : styleFor("body", s));
    } else {
      const own = role === "heading" && level ? shed.builtin(new RegExp(`^(?:heading|başlık) ${level}$`, "i")) : null;
      if (own && D.looks.level(x.p) && shed.custom(at(child(child(x.p, "pPr"), "pStyle"), "val"))) shed.to(x.p, own);
      else shed.keepLook(x.p);
    }
    if (quote) {
      lay(x.p, s, "body");
      count.skip++;
      laid.push({ p: x.p, s });
      continue;
    }
    lay(x.p, s, role);
    count[role]++;
    if (role === "heading" || role === "body" || role === "bibliography") laid.push({ p: x.p, s });
  }
  for (const s of D.looks.styles.values()) {
    const m = s.type === "paragraph" ? /^(?:heading|başlık) ([1-9])$/i.exec(s.name) : null;
    const h = m && headingFor(Number(m[1]));
    if (h) layStyle(s.e, h, true);
    if (samples.note && s.type === "paragraph" && /^(?:footnote text|dipnot metni)$/i.test(s.name)) layStyle(s.e, samples.note, false);
  }
  const ownNotes = D.pkg.related("footnotes");
  const notes = ownNotes && D.pkg.has(ownNotes) ? [...children(D.pkg.root(ownNotes))].filter((e) => named(e, "footnote") && !at(e, "type")).flatMap(parasOf) : [];
  const noteTexts = notes.map((p) => tidy(textOf(p)));
  const noteStyle = shed.builtin(/^(?:footnote text|dipnot metni)$/i);
  for (const p of notes) {
    shed.runs(p);
    if (samples.note && noteStyle && shed.custom(at(child(child(p, "pPr"), "pStyle"), "val"))) shed.to(p, noteStyle);
    else shed.keepLook(p);
    if (samples.note && tidy(textOf(p))) lay(p, samples.note, "body");
  }
  const endNotes = D.pkg.related("endnotes");
  if (endNotes && D.pkg.has(endNotes)) for (const p of parasOf(D.pkg.root(endNotes))) (shed.runs(p), shed.keepLook(p));

  // ---- the front pages, exactly as in the template
  const front = T.blocks.slice(0, T.start);
  // Lines are added and taken away while the parts wait here for their place in the document.
  const hold = (list: readonly Element[]) => {
    const e = make(doc, "body");
    for (const x of list) e.appendChild(x);
    return e;
  };
  const copied = front.map((b) => move.block(b));
  const cover = hold(copied);
  // A page break in a numbered line would show a lone "1." on the cover.
  for (const p of parasOf(cover)) if (!tidy(textOf(p)) && all(p, "br").length) for (const e of [child(child(p, "pPr"), "numPr")]) if (e) drop(e);
  const twin = new Map<Element, Element>();
  const pairs: { from: Element; to: Element }[] = [];
  front.forEach((b, i) => {
    const [a, c] = [parasOf(b), parasOf(copied[i]!)];
    a.forEach((p, k) => c[k] && (twin.set(p, c[k]!), pairs.push({ from: p, to: c[k]! })));
  });
  const endTwin = new Map<Element, Element>();
  const ends = T.blocks.flatMap((b, i) => {
    const h = i >= T.start && named(b, "p") ? hitOf(textOf(b)) : null;
    if (!h || h.label || (h.name !== "extended" && h.name !== "beyanname") || D.paras.some((x) => x.hit?.name === h.name)) return [];
    let to = i + 1;
    while (to < T.blocks.length && !(named(T.blocks[to]!, "p") && (hitOf(textOf(T.blocks[to]!)) || child(child(T.blocks[to]!, "pPr"), "sectPr")))) to++;
    return [{ name: h.name, blocks: hold(T.blocks.slice(i, to).map((x) => {
      const copy = move.block(x);
      const [a, c] = [parasOf(x), parasOf(copy)];
      a.forEach((p, k) => c[k] && endTwin.set(p, c[k]!));
      return copy;
    })) }];
  });
  const section = sectionAt(T, T.start);
  const bodySection = section && move.section(section);

  // ---- the article's own front matter into its places
  const used = new Set<Element>();
  const filled: string[] = [];
  const empty: string[] = [];
  const inFront = D.paras.filter((x) => x.block < D.start);
  const lastOf = new Map<Slot, { slot: Element; look: Sample }>();
  const heads = new Set<Element>();
  const shown = new Set(T.found.filter((f) => f.content.length).map((f) => f.slot));
  const places_ = T.found.flatMap((f): Found[] => {
    if (f.content.length) return [f];
    if (shown.has(f.slot)) return [];
    // Left empty by the journal: the blank line under the name, else the name's own line.
    shown.add(f.slot);
    let n = f.head.nextSibling;
    while (n && !isEl(n)) n = n.nextSibling;
    return isEl(n) && named(n, "p") && !tidy(textOf(n)) && !child(child(n, "pPr"), "sectPr") ? [{ ...f, content: [n] }] : [{ ...f, label: textOf(f.head).length, content: [f.head] }];
  });
  for (const f of places_) {
    const own = D.found.find((x) => x.slot === f.slot && x.content.length && !used.has(x.content[0]!));
    const name = SLOT_NAMES[f.slot];
    if (!own) {
      empty.push(name);
      continue;
    }
    const arabic = f.slot === "ozAr" || f.slot === "anahtarAr";
    const first = f.content[0]!;
    const look = first === f.head && f.label ? { p: T.looks.p(first), r: T.looks.r(first, [...runsOf(first)].filter((r) => tidy(runText(r))).pop() ? child([...runsOf(first)].filter((r) => tidy(runText(r))).pop()!, "rPr") : undefined) } : sampleOf(T, first);
    const slots = f.content.map((p) => twin.get(p)!).filter(Boolean);
    const pattern = slots[0]!.cloneNode(true) as Element;
    if (own.label) cut(own.content[0]!, own.label);
    if (first === f.head && f.label && !/[:：]\s+$/.test(textOf(first).slice(0, f.label))) {
      // "Öz" with nothing after it: the text follows on the name's own line.
      const run = make(doc, "r");
      const gap = make(doc, "t");
      gap.setAttributeNS(XML_NS, "xml:space", "preserve");
      gap.textContent = /[:：]$/.test(textOf(first).slice(0, f.label)) ? " " : ": ";
      run.appendChild(gap);
      const inner = own.content[0]!;
      inner.insertBefore(run, child(inner, "pPr")?.nextSibling ?? inner.firstChild);
    }
    // Extra paragraphs of the article repeat the sample's; extra samples go.
    let last = slots[0]!;
    own.content.forEach((p, i) => {
      let slot = slots[i];
      if (!slot) {
        slot = pattern.cloneNode(true) as Element;
        for (const r of runsOf(slot)) drop(r);
        last.parentNode!.insertBefore(slot, last.nextSibling);
      }
      fill(slot, look, p, arabic, i === 0 && first === f.head ? f.label : 0);
      last = slot;
      used.add(p);
    });
    for (const s of slots.slice(own.content.length)) drop(s);
    used.add(own.head);
    lastOf.set(f.slot, { slot: last, look });
    heads.add(f.head);
    filled.push(name);
  }
  // No place for the keywords in the template: right under their own abstract, in its look.
  for (const [words, text] of [["anahtar", "oz"], ["keywords", "abstract"], ["anahtarAr", "ozAr"]] as const) {
    if (T.found.some((f) => f.slot === words) || !filled.includes(SLOT_NAMES[text])) continue;
    const own = D.found.find((x) => x.slot === words && !used.has(x.head));
    const at_ = lastOf.get(text);
    if (!own || !at_) continue;
    let after = at_.slot;
    for (const p of new Set([own.head, ...own.content])) {
      const slot = at_.slot.cloneNode(true) as Element;
      for (const c of [...children(slot)]) if (!named(c, "pPr")) drop(c);
      // Bold as the author wrote it ("Anahtar Kelimeler:"), the rest as in the abstract.
      fill(slot, at_.look, p, words === "anahtarAr");
      after.parentNode!.insertBefore(slot, after.nextSibling);
      after = slot;
      used.add(p);
    }
    filled.push(SLOT_NAMES[words]);
  }
  const titlePlaces = new Set<Element>();
  const titleLines = new Set<Element>();
  let authorPlace = false;
  {
    // Titles: the line before each abstract; the first line of the document is the first of them.
    const titles = new Map<Lang, Element>();
    const lang: Partial<Record<Slot, Lang>> = { oz: "tr", abstract: "en", ozAr: "ar" };
    const content = new Set(D.found.flatMap((f) => [f.head, ...f.content]));
    const opening: Para[] = [];
    let run: Para[] = [];
    let first = true;
    for (const x of [...inFront, null]) {
      if (x && !isSlot(x.hit)) {
        if (tidy(x.text) && !content.has(x.p) && !within(x.p, "tbl")) run.push(x);
        continue;
      }
      if (x && !lang[(x.hit as { name: Slot }).name] && !first) continue;
      const l = x ? lang[(x.hit as { name: Slot }).name] ?? "tr" : first ? "tr" : null;
      const pick = first ? run[0] : run.length === 1 || (run[0] && D.titleLike(run[0].p, run[0].text)) ? run[0] : undefined;
      if (l && pick && !titles.has(l) && tidy(pick.text).length <= 300) titles.set(l, pick.p);
      if (first) opening.push(...run);
      first = false;
      run = [];
    }
    const taken = new Set(places_.flatMap((f) => [f.head, ...f.content]));
    const places = new Map<Lang, Element[]>();
    for (const x of T.paras) {
      const t = tidy(x.text);
      if (x.block >= T.start || taken.has(x.p) || !t || t.length > 160 || T.looks.num(x.p) || (INSTRUCTION.test(t) && !T.titleLike(x.p, t))) continue;
      const l = titleOf(t);
      if (l) places.set(l, [...(places.get(l) ?? []), x.p]);
    }
    // A template with a sample title: the title-like line right above the abstract.
    for (const f of places_) {
      const l = lang[f.slot];
      if (!l || places.has(l)) continue;
      const i = T.paras.findIndex((x) => x.p === f.head);
      let k = i - 1;
      while (k >= 0 && !tidy(T.paras[k]!.text)) k--;
      const x = T.paras[k];
      if (x && x.p.parentNode === f.head.parentNode && !x.hit && !taken.has(x.p) && ![...places.values()].flat().includes(x.p) && tidy(x.text).length >= 12 && T.titleLike(x.p, x.text) && !/dergi|journal|issn|@|orcid|\/|makale|\bcilt|volume/i.test(x.text)) places.set(l, [x.p]);
    }
    // The same sample title on the cover as well.
    for (const list of places.values()) {
      const words = new Set(list.map((p) => small(tidy(textOf(p)))));
      for (const x of T.paras) if (x.block < T.start && !taken.has(x.p) && !x.hit && !list.includes(x.p) && words.has(small(tidy(x.text)))) list.push(x.p);
      for (const p of list) titlePlaces.add(p);
    }
    for (const p of titles.values()) titleLines.add(p);
    for (const [l, list] of places) {
      const own = titles.get(l);
      if (!own) {
        empty.push(TITLE_NAMES[l]);
        continue;
      }
      const words = tidy(textOf(own));
      list.forEach((p, i) => {
        let source = own;
        if (i) {
          source = make(doc, "p");
          const r = make(doc, "r");
          const t = make(doc, "t");
          t.textContent = words;
          r.appendChild(t);
          source.appendChild(r);
        }
        fill(twin.get(p)!, sampleOf(T, p), source, l === "ar");
      });
      used.add(own);
      filled.push(TITLE_NAMES[l]);
    }
    // The author's name, where the template has a line for it and the article gives one.
    const name = opening[1];
    const place = T.paras.find((x) => x.block < T.start && !taken.has(x.p) && tidy(x.text).length <= 60 && /yazar[ıi]?n?\s*(?:ad[ıi])|(?:^|\s)ad[ıi]?\s+soyad|author(?:'s)?\s+(?:full\s+)?name/.test(small(x.text)) && !/[:：|@]|girme|provide/i.test(x.text));
    authorPlace = Boolean(place);
    if (name && place && tidy(name.text).length <= 60 && !/[@\d:]/.test(name.text)) {
      fill(twin.get(place.p)!, sampleOf(T, place.p), name.p, false);
      used.add(name.p);
      filled.push("Yazar adı");
    }
  }

  // ---- the template's notes to the author, and the author's name where the journal wants none
  const taken = new Set(places_.filter((f) => !heads.has(f.head)).flatMap((f) => [f.head, ...f.content]));
  for (const f of places_) if (heads.has(f.head)) for (const p of f.content) if (twin.get(p)?.parentNode) heads.add(p);
  const told = notesToAuthor(T, new Set([...heads, ...titlePlaces]), taken);
  const anonymous = !authorPlace && T.paras.some((x) => x.block < T.start && ANONYMOUS.test(tidy(x.text)) && !/kapak|cover/i.test(x.text));
  const toldHere = told.filter((x) => (twin.get(x.p) ?? endTwin.get(x.p))?.parentNode);
  for (const x of toldHere) erase((twin.get(x.p) ?? endTwin.get(x.p))!);
  if (toldHere.length) checks.push({ ok: true, label: "Çıkarılan uyarılar", detail: `şablonun yazara yönelik ${toldHere.length} açıklama satırı: ${toldHere.slice(0, 3).map((x) => `“${tidy(x.text).slice(0, 60)}”`).join(", ")}${toldHere.length > 3 ? " …" : ""}` });
  const removed = new Set<string>();
  if (anonymous) {
    const lines = inFront.filter((x) => !used.has(x.p) && !titleLines.has(x.p) && !x.hit && !D.looks.level(x.p) && authorLine(x.text));
    const path = D.pkg.related("footnotes");
    const list = path && D.pkg.has(path) ? [...children(D.pkg.root(path))] : [];
    let withNotes = 0;
    for (const x of lines) {
      removed.add(tidy(x.text));
      for (const ref of all(x.p, "footnoteReference")) {
        const e = list.find((n) => at(n, "id") === at(ref, "id") && !at(n, "type"));
        if (!e) continue;
        for (const p of parasOf(e)) removed.add(tidy(textOf(p)));
        drop(e);
        withNotes++;
      }
      used.add(x.p);
    }
    // Word shows the author's name in the file's properties too.
    for (const file of ["docProps/core.xml", "docProps/app.xml"]) if (D.pkg.has(file)) for (const e of children(D.pkg.root(file))) if (/^(?:creator|lastModifiedBy|Company|Manager)$/.test(e.localName)) e.textContent = "";
    if (lines.length) checks.push({ ok: true, label: "Yazar bilgisi çıkarıldı", detail: `dergi makalede yazar kimliği istemiyor: ${lines.map((x) => `“${tidy(x.text).slice(0, 60)}”`).join(", ")}${withNotes ? ` ve ${withNotes} dipnotu` : ""}; dosya özelliklerindeki ad da silindi. Özgün makalenizde duruyor` });
    todo.push("Dergi yazar bilgisini ayrı formda istiyor. Metinde ve dipnotlarda kimliğinizi belli eden başka bir ifade kalmadığına bakın.");
  }

  // ---- put together
  const anchor = D.blocks[D.start] ?? child(D.body, "sectPr") ?? null;
  const parent = D.body;
  const rest: Element[] = [];
  for (const b of D.blocks.slice(0, D.start)) {
    const words = tidy(parasOf(b).filter((p) => !used.has(p)).map(textOf).join(" "));
    const drawn = all(b, "drawing").length + all(b, "pict").length > 0 && !used.has(b);
    if (used.has(b) || (!words && !drawn)) drop(b);
    else rest.push(b);
  }
  for (const b of rest) for (const p of parasOf(b)) {
    const s = child(child(p, "pPr"), "sectPr");
    if (s) drop(s);
    shed.keepLook(p);
    if (used.has(p) && p !== b && parasOf(p.parentNode as Element).length > 1) drop(p);
  }
  const where = rest[0] ?? anchor;
  const copies = [...children(cover)];
  for (const c of copies) parent.insertBefore(c, where);
  if (rest.length) todo.push(`Şablonda yerini bulamadığım ${rest.length} satır ya da tablo Giriş'in hemen üstünde duruyor; yerine taşıyın ya da silin: ${rest.slice(0, 4).map((b) => `“${tidy(parasOf(b).map(textOf).join(" ")).slice(0, 60)}”`).join(", ")}${rest.length > 4 ? " …" : ""}`);
  const intro = T.blocks[T.start];
  if (intro && named(intro, "p") && on(T.looks.p(intro).get("pageBreakBefore"))) {
    const p = D.blocks[D.start];
    if (p && named(p, "p")) put(pPrOf(p), make(doc, "pageBreakBefore"), P_ORDER);
  }
  for (const { name, blocks } of ends) {
    const bib = name === "beyanname" ? D.blocks.slice(D.start).find((b) => parasOf(b).some((p) => hitOf(textOf(p))?.name === "kaynakca")) : undefined;
    for (const b of [...children(blocks)]) parent.insertBefore(b, bib ?? child(parent, "sectPr") ?? null);
    todo.push(`${name === "extended" ? "Geniş özet (Extended Abstract)" : "Beyanname"} bölümü şablondan eklendi; içini doldurun.`);
  }
  if (bodySection) {
    const last = child(parent, "sectPr");
    if (last) parent.replaceChild(bodySection, last);
    else parent.appendChild(bodySection);
    // The article's other sections: same page, turned where the article turned it.
    for (const p of D.paras) if (p.block >= D.start && p.p.parentNode) {
      const s = child(child(p.p, "pPr"), "sectPr");
      if (!s) continue;
      const wide = pageOf(s).w > pageOf(s).h;
      const kind = child(s, "type");
      const copy = bodySection.cloneNode(true) as Element;
      const z = child(copy, "pgSz");
      if (z && wide && num(at(z, "w")) < num(at(z, "h"))) {
        const [w, h] = [at(z, "w")!, at(z, "h")!];
        setAt(z, "w", h);
        setAt(z, "h", w);
        setAt(z, "orient", "landscape");
      }
      const mine = child(copy, "type");
      if (mine) drop(mine);
      if (kind) copy.insertBefore(kind.cloneNode(true), [...children(copy)].find((e) => !/^(?:headerReference|footerReference|footnotePr|endnotePr)$/.test(e.localName)) ?? null);
      s.parentNode!.replaceChild(copy, s);
    }
  }
  {
    // The article opens with a turned page: the front pages keep the template's own.
    const s = sectionAt(D, D.start);
    if (copies.length && bodySection && s && s !== child(parent, "sectPr") && pageOf(s).w > pageOf(s).h && pageOf(bodySection).w < pageOf(bodySection).h) {
      const p = make(doc, "p");
      pPrOf(p).appendChild(bodySection.cloneNode(true));
      parent.insertBefore(p, copies[copies.length - 1]!.nextSibling);
    }
  }
  evenOdd(T.pkg, D.pkg);
  // Notes in the order of the text; some programs number them by their place in the file.
  for (const kind of ["footnote", "endnote"] as const) {
    const path = D.pkg.related(`${kind}s`);
    if (!path || !D.pkg.has(path)) continue;
    const root = D.pkg.root(path);
    const list = [...children(root)].filter((e) => named(e, kind));
    const byId = new Map(list.filter((e) => !at(e, "type")).map((e) => [at(e, "id")!, e]));
    let n = Math.max(0, ...list.filter((e) => at(e, "type")).map((e) => num(at(e, "id"))));
    for (const ref of all(parent, `${kind}Reference`)) {
      const e = byId.get(at(ref, "id")!);
      if (!e) continue;
      byId.delete(at(ref, "id")!);
      root.appendChild(e);
      setAt(e, "id", String(++n));
      setAt(ref, "id", String(n));
    }
    for (const e of byId.values()) (root.appendChild(e), setAt(e, "id", String(++n)));
  }

  D.pkg.dropUnused();
  const shedStyles = shed.prune();

  // ---- the finished file read again and compared with the template
  const bytes = D.pkg.zip();
  const X = new Text(new Package(openDocx(bytes, "Hazırlanan belge"), xml));
  const say = (ok: boolean, label: string, detail: string) => checks.push({ ok, label, detail });
  const outParas = parasOf(X.body);
  const memParas = parasOf(D.body);
  const index = new Map(memParas.map((p, i) => [p, outParas[i]!]));
  {
    const want = pageOf(section);
    const got = pageOf(child(X.body, "sectPr"));
    say(JSON.stringify(want) === JSON.stringify(got), "Kâğıt ve kenar boşlukları", pageText(got));
    const sections = (t: Text, blocks: readonly Element[]) => blocks.flatMap((b) => parasOf(b)).map((p) => child(child(p, "pPr"), "sectPr")).filter((s): s is Element => Boolean(s)).map((s) => [pageOf(s), storiesOf(t.pkg, s)]);
    const [a, b] = [sections(T, front), sections(X, X.blocks.slice(0, copies.length))];
    if (a.length) say(JSON.stringify(a) === JSON.stringify(b), "Giriş sayfalarının kendi kesimleri", `${a.length} kesim`);
    const [h1, h2] = [storiesOf(T.pkg, section), storiesOf(X.pkg, child(X.body, "sectPr"))];
    say(JSON.stringify(h1) === JSON.stringify(h2), "Üst ve alt yazılar", h1.length ? `${h1.length} parça şablondakiyle aynı` : "şablonda yok");
    const words = [...new Set([...a.flatMap(([, s]) => s as string[]), ...h1].map((s) => s.slice(s.indexOf(": ") + 2)).filter((s) => /\p{L}{3}/u.test(s)))];
    if (words.length) todo.push(`Üst ve alt yazılarda şablonun örnek metni duruyor; yazar, başlık ve sayı bilgisini düzeltin: ${words.slice(0, 3).map((s) => `“${s.slice(0, 80)}”`).join(", ")}`);
    if (ownStories.length) todo.push("Makalenizin kendi üst ya da alt yazısı vardı; bu kopyada yerini şablonunki aldı.");
  }
  {
    const live = pairs.filter((x) => index.has(x.to));
    const wrong = live.filter(({ from, to }) => {
      const p = index.get(to)!;
      if (lookOf(T.looks.p(from), new Map()) !== lookOf(X.looks.p(p), new Map())) return true;
      if (textOf(from) !== textOf(p)) return false;
      const runs = (t: Text, x: Element) => runsOf(x).filter((r) => tidy(runText(r))).map((r) => runText(r) + lookOf(new Map(), t.looks.r(x, child(r, "rPr")))).join();
      return runs(T, from) !== runs(X, p);
    }).length;
    say(!wrong, "Giriş sayfası", `${live.length - wrong}/${live.length} satırın biçimi şablondakiyle aynı`);
    const slots = [...new Set(T.found.map((f) => SLOT_NAMES[f.slot]))];
    const there = [...new Set(X.found.map((f) => SLOT_NAMES[f.slot]))];
    if (slots.length) say(slots.every((s) => there.includes(s)), "Öz bölümleri", slots.join(", "));
  }
  const good = laid.filter(({ p, s }) => lookOf(X.looks.p(index.get(p)!), new Map()) === lookOf(new Map([...s.p, ...(X.looks.p(index.get(p)!).has("bidi") ? [["bidi", make(doc, "bidi")] as const] : [])].filter(([k]) => k !== "bidi" || X.looks.p(index.get(p)!).has("bidi"))), new Map()));
  const ruled = samples.ruled.length ? `; şablonda örneği olmayan ${samples.ruled.join(", ")} derginin yazım kurallarından` : "";
  if (samples.body) say(good.length === laid.length, "Makalenin metni", `${good.length}/${laid.length} paragraf ${samples.ruled.includes("ana metin") ? "derginin kurallarıyla" : "şablonun örnek metniyle"} aynı düzende (${count.body} ana metin, ${count.heading} başlık, ${count.bibliography} kaynakça)${ruled}`);
  else say(false, "Makalenin metni", "ne şablonda örnek ana metin ne derginin sayfasında kural var; ana metnin biçimi değiştirilmedi");
  if (notes.length) say(samples.note !== null, "Dipnotlar", samples.note ? `${notes.length} dipnot paragrafı ${samples.ruled.includes("dipnot") ? "derginin kurallarına göre" : "şablonun dipnot biçiminde"}` : "şablonda dipnot biçimi yok; dipnotların biçimi değiştirilmedi");
  {
    // Nothing the author wrote may be missing.
    const squeeze = (s: string) => s.replace(/\s+/g, "");
    const text = squeeze(parasOf(X.body).map(textOf).join(""));
    const lost = before.filter((x) => x.text && !removed.has(x.text) && !text.includes(squeeze(x.text)) && !(isSlot(x.hit) && text.includes(squeeze(x.text.slice(x.hit.label)))) && !(isSlot(x.hit) && !x.hit.label));
    const path = X.pkg.related("footnotes");
    const noteText = path && X.pkg.has(path) ? squeeze(all(X.pkg.root(path), "p").map(textOf).join("")) : "";
    const lostNotes = noteTexts.filter((t) => t && !removed.has(t) && !noteText.includes(squeeze(t)));
    if (lost.length || lostNotes.length) throw new Error(`Makalenizdeki bir metin yeni belgede bulunamadı, bu yüzden belge verilmedi: “${(lost[0]?.text ?? lostNotes[0]!).slice(0, 80)}”`);
    say(true, "Makalenizin metni eksiksiz", `${before.filter((x) => x.text).length} paragraf ve ${noteTexts.length} dipnot paragrafı yerinde`);
  }
  {
    const own = new Set<string>([...Object.values(OWN_STYLES).map((x) => x[1]), "Künye Şablon"]);
    const foreign = new Set<string>();
    for (const path of X.pkg.stories()) for (const e of all(X.pkg.root(path), "pStyle")) {
      const s = X.looks.styles.get(at(e, "val")!);
      if (s && isTrue(at(s.e, "customStyle")) && !own.has(s.name)) foreign.add(s.name);
    }
    if (foreign.size) say(false, "Önceki stiller", `${foreign.size} stil belgede kaldı: ${[...foreign].slice(0, 5).join(", ")}`);
    else if (shedStyles || shed.moved) say(true, "Önceki stiller", `belgede kalmadı: ${shed.moved} paragraf yeni biçime geçti, kullanılmayan ${shedStyles} stil çıkarıldı`);
  }
  if (filled.length) checks.push({ ok: true, label: "Yerine yazılanlar", detail: filled.join(", ") });
  if (empty.length) todo.unshift(`Şu yerlerde şablonun örnek metni duruyor; doldurun: ${[...new Set(empty)].join(", ")}.`);
  if (T.paras.some((x) => x.block < T.start && /kenar boşlu|sayfa ebad|satır aralığı/i.test(x.text))) todo.unshift("Dergi şablonun içine yazım açıklamaları da koymuş; okuduktan sonra o açıklamaları silin.");
  if (!anonymous) todo.push("Tarih, DOI, sayı ve kurum gibi örnek bilgileri giriş sayfasında kendinize göre düzeltin; anonim gönderimde yazar bilgisini boş bırakın.");
  return { bytes, checks, todo };
}
