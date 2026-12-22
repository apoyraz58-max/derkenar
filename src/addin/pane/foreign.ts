/** Read a snapshot, never select a range or save settings in the open document.
 * The only output is a new DOCX. Word and the local library remain untouched. */
import { LIBRARY_NS } from "../../core/librarycopy.js";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import {
  fieldIssue,
  missingEntries,
  fieldSources,
  type FieldSources,
  isZoteroFieldCode,
  parseZoteroField,
  uriKey,
  type ZoteroField,
} from "../../core/zoterodoc.js";
import {
  commitPlan,
  documentState,
  citationIdFromTag,
  newCitationId,
  planRefresh,
  putCitation,
  TAG_BIBLIOGRAPHY,
  TAG_CITATION,
} from "../../core/docstate.js";
import { compareBibliography, differences, printed, sameLook, segmentsToHtml } from "../../core/foreigncopy.js";
import { htmlToSegments, htmlToText } from "../../core/html.js";
import type { CslItem, Segment } from "../../core/types.js";
import { creatorLine, fromCsl, titleOf, toCsl, type Item } from "../../core/zotero.js";
import { fieldCodes } from "../word.js";
import { IS_TEST } from "../channel.js";
import { $, doc, getPreviewRenderer, S, setMessage } from "./core.js";
import { showReview, type Review, type Issue, type Conflict, partialWarning } from "./foreign-review.js";
import { documentFile } from "./vefeyat-import.js";

const W = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const WE = "http://schemas.microsoft.com/office/webextensions/webextension/2010/11";
const addin = IS_TEST ? "5d0c3a8e-9f41-4b7a-a2c6-31e8f04b9d17" : "8b2e4f17-3a9c-4d65-b0e1-7c54d29a6f38";
const all = (e: Document | Element, name: string, ns = W) => Array.from(e.getElementsByTagNameNS(ns, name));
function xml(bytes: Uint8Array) {
  const s = strFromU8(bytes);
  if (/<!DOCTYPE/i.test(s)) throw new Error("Desteklenmeyen XML.");
  const d = new DOMParser().parseFromString(s, "application/xml");
  if (d.getElementsByTagName("parsererror").length) throw new Error("Dosya yapısı doğrulanamadı.");
  return d;
}
const encode = (d: Document) => strToU8(new XMLSerializer().serializeToString(d));
/** Characters Word keeps as elements of their own. */
const SIGNS: Record<string, string> = { tab: "\t", br: "\n", noBreakHyphen: "\u2011", softHyphen: "\u00ad" };
/** The visible text of one run ("tab" in paragraph properties is a tab stop, not text). */
const runText = (r: Element) =>
  Array.from(r.children)
    .map((c) => (c.namespaceURI !== W ? "" : c.localName === "t" ? (c.textContent ?? "") : (SIGNS[c.localName] ?? "")))
    .join("");
const text = (nodes: Element[]) => nodes.flatMap((n) => (n.localName === "r" ? [n] : all(n, "r")).map(runText)).join("");
/** Runs as Künye keeps them: text with italics, bold … */
function segmentsOf(nodes: Element[]): Segment[] {
  return nodes
    .flatMap((n) => (n.localName === "r" ? [n] : all(n, "r")))
    .map((r) => {
      const props = Array.from(r.children).find((c) => c.localName === "rPr");
      const value = (name: string) => {
        const e = props && Array.from(props.children).find((c) => c.localName === name);
        return e ? (e.getAttributeNS(W, "val") ?? "1") : "0";
      };
      const on = (name: string) => !["0", "false", "off", "none"].includes(value(name));
      return {
        text: runText(r),
        ...(on("i") ? { italic: true } : {}),
        ...(on("b") ? { bold: true } : {}),
        ...(on("smallCaps") ? { smallCaps: true } : {}),
        ...(on("u") ? { underline: true } : {}),
        ...(value("vertAlign") === "superscript" ? { superscript: true } : {}),
        ...(value("vertAlign") === "subscript" ? { subscript: true } : {}),
      };
    })
    .filter((x) => x.text);
}
const normal = (s: string) => s.replace(/\s+/g, " ").trim();
interface Existing {
  id: string;
  story: string;
  noteIndex: number;
  before: string;
  order: number;
}
interface Target {
  order: number;
  field: ZoteroField;
  nodes: Element[];
  before: string;
  place: string;
  noteIndex: number;
  id: string;
  /** The runs stay as they are. */
  keep: boolean;
  /** The text was changed by hand: never written by Künye, whatever it would write. */
  own: boolean;
  story: string;
  code: string;
}

interface Inspection {
  review: Review;
  issues: Issue[];
  seen: string[];
  kept: string[];
  audit?: boolean;
}

/**
 * Word may save a field with plain text in it as one w:fldSimple element. It says the same as
 * the begin / code / separate / result / end runs, so it is written out that way and read below.
 * One that holds anything but plain runs, or stands inside another field, is left (and refused).
 */
export function expandSimpleFields(d: Document): void {
  let depth = 0;
  for (const n of all(d, "*")) {
    if (n.localName === "fldChar") {
      const kind = n.getAttributeNS(W, "fldCharType");
      if (kind === "begin") depth++;
      else if (kind === "end") depth--;
    }
    const code = n.localName === "fldSimple" ? (n.getAttributeNS(W, "instr") ?? "") : "";
    if (!isZoteroFieldCode(code) || depth || n.parentElement?.localName !== "p") continue;
    const runs = Array.from(n.children);
    if (!runs.length || runs.some((r) => r.namespaceURI !== W || r.localName !== "r") || all(n, "fldChar").length || all(n, "fldSimple").length) continue;
    const run = (name: string, type?: string) => {
      const r = d.createElementNS(W, "w:r");
      const e = d.createElementNS(W, `w:${name}`);
      if (type) e.setAttributeNS(W, "w:fldCharType", type);
      else {
        e.setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:space", "preserve");
        e.textContent = code;
      }
      r.append(e);
      return r;
    };
    n.replaceWith(run("fldChar", "begin"), run("instrText"), run("fldChar", "separate"), ...runs, run("fldChar", "end"));
  }
}

/** Accept only complete, unnested fields. Do not consume surrounding text, bookmarks or reviews. */
function scan(
  d: Document,
  main: Document,
  story: string,
  out: Target[],
  errors: string[],
  existing: Existing[],
  sources: FieldSources,
  check: Inspection,
  keepTexts = false,
) {
  const stack: { begin: Element; code: string; split?: Element; nested: boolean }[] = [];
  // Note IDs and XML storage order need not follow the visible reference order.
  const notes = new Map<Element, number>();
  if (story !== "body") {
    const byId = new Map<string, Element>();
    for (const note of all(d, story)) {
      const id = note.getAttributeNS(W, "id");
      if (!id || byId.has(id)) errors.push("Dipnot veya sonnot kimliği doğrulanamadı.");
      else byId.set(id, note);
    }
    for (const ref of all(main, story + "Reference")) {
      const note = byId.get(ref.getAttributeNS(W, "id") ?? "");
      if (!note || notes.has(note)) errors.push("Dipnot veya sonnot sırası doğrulanamadı.");
      else notes.set(note, notes.size + 1);
    }
  }
  expandSimpleFields(d);
  let order = 0;
  for (const n of all(d, "*")) {
    order++;
    if (n.localName === "tag" && n.getAttributeNS(W, "val")?.startsWith("DERKENAR:")) {
      const id = citationIdFromTag(n.getAttributeNS(W, "val"));
      const control = n.parentElement?.parentElement;
      const parent = control?.parentElement?.parentElement;
      const noteIndex = (parent && notes.get(parent)) || 0;
      if (
        !id ||
        !control ||
        control.localName !== "sdt" ||
        control.parentElement?.localName !== "p" ||
        (story !== "body" && !noteIndex) ||
        stack.length ||
        all(control, "fldChar").length ||
        all(control, "sdt").length
      ) {
        errors.push("Mevcut Künye alanı güvenle korunamadı. İç içe alan veya ikinci kaynakça olabilir.");
      } else existing.push({ id, story, noteIndex, before: text([control]), order });
    }
    if (n.localName === "fldSimple" && isZoteroFieldCode(n.getAttributeNS(W, "instr") ?? "")) errors.push("Basit alan desteklenmiyor.");
    const frame = stack[stack.length - 1];
    if (n.localName === "instrText") {
      if (frame && !frame.split) frame.code += n.textContent;
      else if (/ZOTERO_/i.test(n.textContent ?? "")) errors.push("Eksik alan kodu.");
    }
    if (n.localName !== "fldChar") continue;
    const kind = n.getAttributeNS(W, "fldCharType");
    if (kind === "begin") {
      if (frame) frame.nested = true;
      stack.push({ begin: n, code: "", nested: !!frame });
    } else if (kind === "separate" && frame) frame.split = n;
    else if (kind === "end" && frame) {
      stack.pop();
      if (!isZoteroFieldCode(frame.code)) continue;
      const start = frame.begin.parentElement!,
        end = n.parentElement!;
      const p = start.parentElement!,
        last = end.parentElement!;
      const block = /^\s*ADDIN\s+ZOTERO_BIBL/i.test(frame.code);

      const parent = p.parentElement!;
      const noteIndex = notes.get(parent) ?? 0;
      const number = check.seen.length + 1;
      const key = JSON.stringify([story, noteIndex, number, frame.code]);
      check.seen.push(key);
      const place = block
        ? "Kaynakça"
        : (noteIndex ? (story === "footnote" ? "Dipnot " : "Sonnot ") + noteIndex : "Metin") + " · alan " + number;
      const preserve = () => {
        const range = d.createRange();
        range.setStartBefore(start);
        range.setEndAfter(end);
        check.kept.push(JSON.stringify([story, noteIndex, new XMLSerializer().serializeToString(range.cloneContents())]));
      };
      if (check.audit) {
        preserve();
        continue;
      }
      const choice = check.review.choices.get(key);
      const field = parseZoteroField(frame.code, sources, choice);
      const problem = (reason: string, missing: number[] = []) => {
        check.issues.push({ key, code: frame.code, inNote: story !== "body", reason: place + " — " + reason, missing });
        if (check.review.partial) preserve();
      };
      if (!frame.nested && frame.split && block && check.review.partial) {
        problem("Önceki programın kaynakçası olduğu gibi korundu.");
        continue;
      }
      if (!field && !frame.nested && frame.split) {
        const hint = frame.split.parentElement?.parentElement;
        const sample = hint ? normal(text([hint])).slice(0, 180) : "";
        problem(
          (block ? "Özel veya okunamayan kaynakça" : fieldIssue(frame.code, sources)) + (sample ? "\n" + sample : ""),
          block ? [] : missingEntries(frame.code, sources),
        );
        continue;
      }
      if (field?.kind === "bibliography") {
        const unknown = (field.uncited ?? []).filter((u) => !S.byKey.has(uriKey(u)) && !sources.get(u));
        if (unknown.length) {
          problem(`Kaynakçaya atıf yapılmadan eklenmiş ${unknown.length} eserin künyesi belgede yok. Eski programdaki kütüphanenizi Künye'ye aktarıp yeniden inceleyin.`);
          continue;
        }
      }
      if (
        !field ||
        (frame.nested && !block) ||
        !frame.split ||
        start.localName !== "r" ||
        end.localName !== "r" ||
        p.localName !== "p" ||
        last.localName !== "p" ||
        (block ? parent.localName !== "body" || last.parentElement !== parent : p !== last) ||
        (story !== "body" && !noteIndex) ||
        (story === "body" && !["body", "tc"].includes(parent.localName)) ||
        (frame.begin.previousElementSibling && frame.begin.previousElementSibling.localName !== "rPr") ||
        n.nextElementSibling
      ) {
        errors.push(place + " — iç içe veya karmaşık alan");
        continue;
      }
      const nodes: Element[] = [];
      for (let e: Element | null = block ? p : start; e; e = e.nextElementSibling) {
        nodes.push(e);
        if (e === (block ? last : end)) break;
      }
      // Word's proofing markers contain no user text. All other unfamiliar
      // children (bookmarks, links, comments, drawings) remain protected.
      const proof = (e: Element) => e.namespaceURI === W && e.localName === "proofErr" && !e.childNodes.length;
      // Marks Word leaves by itself (where a page ended, where the cursor was) and signs that are text.
      const mark = (e: Element) => e.namespaceURI === W && ["bookmarkStart", "bookmarkEnd"].includes(e.localName);
      const known = ["pPr", "rPr", "r", "t", "instrText", "fldChar", "lastRenderedPageBreak", ...Object.keys(SIGNS)];
      // The bibliography is written anew: links Word made in the old one go with it.
      if (block) known.push("hyperlink");
      const pageBreak = (e: Element) => e.localName === "br" && !["", "textWrapping"].includes(e.getAttributeNS(W, "type") ?? "");
      const unsupported = nodes.some(
        (e) =>
          (e.localName !== (block ? "p" : "r") && !(!block && (proof(e) || mark(e)))) ||
          [e, ...all(e, "*")].some(
            (x) =>
              ["p", "r"].includes(x.localName) &&
              Array.from(x.children).some(
                (c) =>
                  !proof(c) && !mark(c) && (c.namespaceURI !== W || !known.includes(c.localName) || pageBreak(c)),
              ),
          ),
      );
      if (
        unsupported ||
        nodes.some((e) => all(e, "sectPr").length || all(e, "pPrChange").length || all(e, "rPrChange").length) ||
        (block &&
          (Array.from(p.children)
            .slice(0, Array.from(p.children).indexOf(start))
            .some((e) => e.localName !== "pPr" && !proof(e) && !mark(e)) ||
            Array.from(last.children)
              .slice(Array.from(last.children).indexOf(end) + 1)
              .some((e) => !proof(e) && !mark(e)))) ||
        (!block && nodes.flatMap((e) => all(e, "fldChar")).length !== 3)
      ) {
        const labels: Record<string, string> = {
          hyperlink: "bağlantı",
          commentRangeStart: "yorum",
          drawing: "görsel",
          sectPr: "bölüm sonu",
          sdt: "içerik denetimi",
          br: "sayfa veya sütun sonu",
        };
        const extra = new Set(
          nodes
            .flatMap((e) => [e, ...all(e, "*")])
            .map((e) => labels[e.localName])
            .filter(Boolean),
        );
        problem(extra.size ? [...extra].join(", ") + " bulundu." : "Alanın içinde korunması gereken başka içerik var.");
        continue;
      }
      const before = nodes.map((e) => text([e])).join(block ? "\n" : "");
      if (!before.trim()) {
        problem("Görünen metin boş.");
        continue;
      }
      const own = field.kind === "citation" && (!!field.edited || normal(before) !== normal(field.text));
      const keep = own || (keepTexts && field.kind === "citation");
      out.push({ order, story, code: frame.code, field, nodes, before, place, noteIndex, id: newCitationId(), keep, own });
    }
  }
  if (stack.length) errors.push("Kapanmamış Word alanı.");
}

function replace(t: Target, lines: string[]) {
  const first = t.nodes[0]!;
  const d = first.ownerDocument;
  const make = (name: string, value?: string) => {
    const e = d.createElementNS(W, "w:" + name);
    if (value) e.setAttributeNS(W, "w:val", value);
    return e;
  };
  const bib = t.field.kind === "bibliography";
  const control = make("sdt"),
    pr = make("sdtPr"),
    content = make("sdtContent");
  pr.append(make("alias", bib ? "Kaynakça" : "Atıf"), make("tag", bib ? TAG_BIBLIOGRAPHY : TAG_CITATION + t.id));
  control.append(pr, content);
  first.before(control);
  const marks = t.nodes.flatMap((n) => [...all(n, "bookmarkStart"), ...all(n, "bookmarkEnd"), ...(/^bookmark/.test(n.localName) ? [n] : [])]);
  if (t.keep) {
    // Keep the actual formatted Word result, not the possibly stale plainCitation.
    let result = false;
    for (const run of t.nodes) {
      const marker = all(run, "fldChar")[0];
      if (marker) {
        result = marker.getAttributeNS(W, "fldCharType") === "separate";
        // Text can share the run of the field's own marks.
        if (!runText(run)) continue;
        const rest = run.cloneNode(true) as Element;
        for (const e of [...all(rest, "fldChar"), ...all(rest, "instrText")]) e.remove();
        content.append(rest);
      } else if (result || /^bookmark/.test(run.localName)) content.append(run.cloneNode(true));
    }
    if (text([content]) !== t.before) throw new Error(t.place + " korunamadı.");
  } else
    for (const line of lines) {
      const parent = bib ? make("p") : content;
      if (bib) {
        const props = all(first, "pPr")[0];
        if (props) parent.append(props.cloneNode(true));
        content.append(parent);
      }
      for (const seg of htmlToSegments(line)) {
        const run = make("r"),
          props = make("rPr"),
          value = make("t");
        if (seg.bold) props.append(make("b"));
        if (seg.italic) props.append(make("i"));
        if (seg.smallCaps) props.append(make("smallCaps"));
        if (seg.underline) props.append(make("u", "single"));
        if (seg.superscript || seg.subscript) props.append(make("vertAlign", seg.superscript ? "superscript" : "subscript"));
        value.setAttributeNS("http://www.w3.org/XML/1998/namespace", "xml:space", "preserve");
        value.textContent = seg.text;
        run.append(props, value);
        parent.append(run);
      }
    }
  // Bookmarks inside a rewritten range stay in it, so nothing that points to them breaks.
  if (!t.keep) (bib ? (all(content, "p")[0] ?? content) : content).append(...marks);
  for (const node of t.nodes) node.remove();
}

const partialBibliography = (check: Inspection) => check.issues.some((i) => /ZOTERO_BIBL/i.test(i.code));

function settings(d: Document) {
  const references = all(d, "reference", WE);
  if (!references.some((r) => r.getAttribute("id")?.replace(/[{}]/g, "").trim().toLowerCase() === addin)) return;
  const properties = all(d, "properties", WE);
  return properties.length === 1 ? properties[0] : undefined;
}

export async function preview(review: Review = { partial: false, choices: new Map() }) {
  const check: Inspection = { review, issues: [], seen: [], kept: [] };
  const ticket = $("foreign-actions").firstChild;
  const keepTexts = $<HTMLInputElement>("foreign-keep").checked;
  const file = await documentFile();
  if (!file) throw new Error("Word dosyanın tamamını veremedi. Dönüşüm durdu.");
  let size = 0;
  const seen = new Set<string>();
  const files = unzipSync(file, {
    filter: (f) => {
      if (seen.has(f.name) || f.name.split("/").some((p) => ["..", "__proto__", "constructor", "prototype"].includes(p)))
        throw new Error("Geçersiz veya yinelenen dosya bölümü.");
      seen.add(f.name);
      size += f.originalSize;
      if (size > 256 * 1024 * 1024) throw new Error("Dosya güvenli işlem sınırını aşıyor.");
      return true;
    },
  });
  const names = Object.keys(files);
  if (
    !files["word/document.xml"] ||
    !files["[Content_Types].xml"] ||
    !strFromU8(files["[Content_Types].xml"]).includes("wordprocessingml.document.main+xml") ||
    names.some((n) => /_xmlsignatures|vbaProject/i.test(n))
  )
    throw new Error("Yalnızca imzasız, makrosuz .docx dosyaları desteklenir.");
  // A converted DOCX would otherwise silently inherit the entire private library.
  if (names.some((n) => /^customXml\/item\d+\.xml$/i.test(n) && strFromU8(files[n]!).includes(LIBRARY_NS)))
    throw new Error("Belgede eski bir kütüphane yedeği var. Özgünü saklayın. Ayrı bir kopyada Belgedeki Künye verisi bölümünden yedeği indirip kaldırın ve kopyayı kaydedin.");
  const errors: string[] = [];
  if (
    files["word/settings.xml"] &&
    all(xml(files["word/settings.xml"]), "documentProtection").some(
      (p) => !["0", "false", "off"].includes(p.getAttributeNS(W, "enforcement") ?? "1"),
    )
  )
    errors.push("Düzenleme koruması bulunan belge dönüştürülmedi.");
  const stories = new Map<string, Document>();
  const main = xml(files["word/document.xml"]);
  const targets: Target[] = [];
  const existing: Existing[] = [];
  const live = (await fieldCodes()).filter((f) => isZoteroFieldCode(f.code));
  const sources = fieldSources(live.map((f) => f.code));
  for (const [name, story] of [
    ["word/footnotes.xml", "footnote"],
    ["word/endnotes.xml", "endnote"],
    ["word/document.xml", "body"],
  ] as const) {
    if (!files[name]) continue;
    const d = story === "body" ? main : xml(files[name]);
    if (["ins", "del", "moveFrom", "moveTo"].some((k) => all(d, k).length)) errors.push("İzlenen değişiklik içeren belge dönüştürülmedi.");
    stories.set(name, d);
    scan(d, main, story, targets, errors, existing, sources, check, keepTexts);
  }
  for (const n of names)
    if (/^word\/.*\.xml$/i.test(n) && !stories.has(n) && !n.includes("/webextensions/") && /ZOTERO_(ITEM|BIBL)/i.test(strFromU8(files[n]!)))
      errors.push("Desteklenmeyen bölümde atıf var: " + n);
  // OPC may assign a different file name or directory to the extension.
  const parts = new Set(
    all(xml(files["[Content_Types].xml"]!), "Override", "*")
      .filter((e) => e.getAttribute("ContentType") === "application/vnd.ms-office.webextension+xml")
      .map((e) => e.getAttribute("PartName")?.replace(/^\//, "")),
  );
  const candidates = names
    .filter((n) => /^(?:word\/)?webextensions\/webextension[^/]*\.xml$/i.test(n) || parts.has(n))
    .map((name) => ({ name, d: xml(files[name]!) }));
  const ext = candidates.filter((x) => settings(x.d));
  const part = ext[0];
  if (!part || ext.length !== 1)
    errors.push(
      (ext.length > 1
        ? "Birden fazla Künye ayar bölümü bulundu."
        : candidates.length
          ? "Dosyadaki eklenti ayarları bu Künye sürümüyle eşleşmedi."
          : "Dosyada eklenti ayar bölümü bulunamadı.") +
        " Özgün belgeyi saklayın. Farklı Kaydet ile oluşturduğunuz .docx kopyasını kapatıp yeniden açın ve Künye'yi aynı kanalda çalıştırın.",
    );
  const source = doc();
  const state = documentState(source);
  state.citations = { ...source.citations };
  state.rendered = { ...source.rendered };
  if (part) {
    const entries = all(part.d, "property", WE).filter((e) => e.getAttribute("name") === "derkenar");
    if (
      entries.length > 1 ||
      (!entries.length && (existing.length || Object.keys(state.citations).length || Object.keys(state.items).length))
    )
      errors.push("Künye kayıtları dosyadaki ayarlarla eşleştirilemedi.");
    for (const e of entries) {
      try {
        const previous = JSON.parse(JSON.parse(e.getAttribute("value") ?? ""));
        if (
          previous.v !== 1 ||
          JSON.stringify(previous.citations) !== JSON.stringify(state.citations) ||
          // Older files can still have unused works. Require an exact match
          // against the loaded state or its persisted, privacy-filtered form.
          (JSON.stringify(previous.items) !== JSON.stringify(state.items) &&
            JSON.stringify(previous.items) !== JSON.stringify(source.items))
        )
          errors.push("Künye kayıtları dosyadan farklı. Belgeyi kaydedip yeniden inceleyin.");
      } catch {
        errors.push("Kayıtlı Künye ayarları okunamadı.");
      }
    }
  }
  const retained = new Map<string, string>();
  for (const old of existing) {
    const key = TAG_CITATION + old.id;
    const refs = state.citations[old.id]?.items;
    if (!old.before.trim() || retained.has(key) || !refs?.length || refs.some((r) => !state.items[r.id])) {
      errors.push("Künye atfının kimliği tekrarlı veya kaynak bağlantısı eksik. " + old.before.slice(0, 90));
    }
    retained.set(key, old.before);
  }
  const codes = (entries: { code: string; inNote: boolean }[]) => entries.map((e) => JSON.stringify([e.inNote, e.code.trim()])).sort();
  const snapshot = codes([...targets.map((t) => ({ code: t.code, inNote: !!t.noteIndex })), ...check.issues]);
  if (review.snapshot && JSON.stringify(review.snapshot) !== JSON.stringify(check.seen)) {
    throw new Error("Atıflar değişti. Seçimler uygulanmadı. İncele ve karşılaştır ile yeniden başlayın.");
  }
  review.snapshot = check.seen;
  if (!errors.length && (live.length !== snapshot.length || codes(live).some((code, i) => code !== snapshot[i]))) {
    errors.push("Word ile dosyadaki atıf alanları uyuşmuyor. Belgeyi kaydedip yeniden inceleyin.");
  }
  const cites = targets.filter((t) => t.field.kind === "citation").sort((a, b) => a.noteIndex - b.noteIndex);
  if (!errors.length && !cites.length) errors.push("Dönüştürülebilecek tam bir atıf bulunamadı.");
  if (targets.length - cites.length > 1) errors.push("Birden fazla kaynakça bulundu.");
  const ordered = [...cites, ...existing].sort((a, b) => a.noteIndex - b.noteIndex || a.order - b.order);
  if (new Set(ordered.map((t) => t.story)).size > 1) errors.push("Farklı bölümlerdeki atıfların ilk kullanım sırası doğrulanamadı.");
  if (cites.some((t) => t.story === "endnote")) state.notes = "endnote";
  const keys = new Map<string, string>();
  // One work can carry different künyes in different footnotes (it was corrected while the thesis was
  // being written). The library's record decides; without one the user chooses. Nothing is guessed.
  const identityOf = (w: { key?: string; uri?: string; data: CslItem }) =>
    w.key ?? JSON.stringify(w.data.id != null ? ["id", w.data.id] : ["data", w.uri, w.data]);
  const versions = new Map<string, Map<string, { data: CslItem; places: string[] }>>();
  for (const t of cites)
    if (t.field.kind === "citation")
      for (const w of t.field.works) {
        if (w.selectedKey) continue;
        const identity = identityOf(w);
        const list = versions.get(identity) ?? new Map<string, { data: CslItem; places: string[] }>();
        versions.set(identity, list);
        const signature = JSON.stringify(printed(w.data));
        const same = list.get(signature);
        if (same) same.places.push(t.place);
        else list.set(signature, { data: w.data, places: [t.place] });
      }
  const conflicts: Conflict[] = [];
  const notes: string[] = [];
  const known = (key: string | undefined) => (key ? (state.items[key] ?? source.items[key] ?? S.byKey.get(key)) : undefined);
  for (const [identity, list] of versions) {
    if (list.size < 2) continue;
    const first = [...list.values()][0]!.data;
    if (known(keys.get(identity) ?? (/^[A-Z0-9]{8}$/.test(identity) ? identity : undefined))) continue;
    const chosen = review.versions?.get(identity);
    if (chosen && list.has(chosen)) {
      notes.push(`${first.title} — seçtiğiniz künye kullanıldı.`);
      continue;
    }
    const base = printed(first);
    conflicts.push({
      identity,
      title: String(first.title),
      options: [...list].map(([signature, v], i) => ({
        signature,
        label: `${i + 1}. künye · ${v.places.length} atıf (${v.places.slice(0, 3).join(", ")}${v.places.length > 3 ? " …" : ""})`,
        detail: i ? differences(base, printed(v.data)).join("; ") : [...list.values()].slice(1).flatMap((o) => differences(printed(o.data), base)).join("; "),
      })),
    });
  }
  let count = 0;
  for (const t of cites) {
    if (t.field.kind !== "citation") continue;
    const refs = t.field.works.map((w) => {
      count++;
      if (w.selectedKey) {
        const selected = S.byKey.get(w.selectedKey);
        if (
          !selected ||
          selected.deleted ||
          JSON.stringify(toCsl(selected)) !== JSON.stringify(w.data) ||
          (state.items[w.selectedKey] && JSON.stringify(toCsl(state.items[w.selectedKey]!)) !== JSON.stringify(w.data))
        )
          throw new Error(t.place + " — seçilen kaynak değişti veya belgeyle çelişiyor. Yeniden inceleyin.");
        state.items[w.selectedKey] = selected;
        return { ...w.ref, id: w.selectedKey };
      }
      const identity = identityOf(w);
      const list = versions.get(identity)!;
      const data = list.get(review.versions?.get(identity) ?? "")?.data ?? [...list.values()][0]!.data;
      let key = keys.get(identity);
      if (!key) {
        const item = fromCsl(data, "belge", w.key);
        if (!titleOf(item) || (!w.key && state.items[item.key])) errors.push(t.place + " — eser kimliği veya başlığı doğrulanamadı.");
        const old = known(item.key);
        if (old) {
          const mine = printed(toCsl(old));
          const theirs = printed(data);
          if (mine.title !== theirs.title && mine.author !== theirs.author) errors.push(t.place + " — kütüphanede aynı kimlikle başka bir eser var.");
          const diff = [...new Set([...list.values()].flatMap((v) => differences(printed(v.data), mine)))];
          if (diff.length) notes.push(`${titleOf(old)} — kütüphanenizdeki künye kullanıldı. Belgedekinden farkı: ${diff.join("; ")}`);
        }
        key = item.key;
        state.items[key] = old ?? item;
        keys.set(identity, key);
      }
      return { ...w.ref, id: key };
    });
    if (state.citations[t.id]) {
      errors.push("Atıf kimliği çakıştı. Yeniden inceleyin.");
      continue;
    }
    putCitation(state, t.id, refs, {});
  }
  // Works in the old bibliography without a citation, and cited works taken out of it.
  for (const t of targets) {
    if (t.field.kind !== "bibliography") continue;
    const find = (uri: string): Item | undefined => {
      const data = sources.get(uri);
      return known(uriKey(uri)) ?? (data ? fromCsl(data, "belge", uriKey(uri)) : undefined);
    };
    for (const uri of t.field.uncited ?? []) {
      const item = find(uri);
      if (!item) continue;
      state.items[item.key] = item;
      if (!state.bibUncited?.includes(item.key)) state.bibUncited = [...(state.bibUncited ?? []), item.key];
    }
    const taken = (t.field.omitted ?? []).map(uriKey).filter((k) => state.items[k] && !state.bibExcluded?.includes(k));
    if (taken.length) {
      state.bibExcluded = [...(state.bibExcluded ?? []), ...taken];
      notes.push(...taken.map((k) => `${titleOf(state.items[k]!)} — eski kaynakçadan çıkarılmıştı, yeni kaynakçada da yok.`));
    }
  }
  if (ticket !== $("foreign-actions").firstChild) return;
  if (errors.length || conflicts.length || !part || (check.issues.length && !review.partial)) {
    const canKeep = !errors.length && !conflicts.length && !!part && cites.length > 0;
    showReview(
      [
        "İncelenen alan — " + check.seen.length + " · Sorunlu alan — " + check.issues.length + " · Mevcut Künye atfı — " + existing.length,
        ...errors,
      ],
      check.issues,
      review,
      canKeep,
      preview,
      conflicts,
    );
    setMessage("Kopya oluşturulmadı. İncelenecek alanlar aşağıda. Özgün belge değişmedi.", "warning");
    return;
  }
  const renderer = await getPreviewRenderer();
  if (renderer.meta.note !== Boolean(cites[0]!.noteIndex)) {
    throw new Error("Atıf konumuna uygun bir stil seçin. Dipnotlar için dipnotlu, metindeki atıflar için metin içi stil gerekir.");
  }
  const plan = planRefresh(
    state,
    ordered.map((t) => ({ id: t.id, noteIndex: t.noteIndex, text: t.before })),
    renderer,
    true,
  );
  // Every footnote as Künye would write it. A kept one that already reads and looks so stays under
  // Künye's care (first and later citations follow the order); any other becomes the user's own text.
  let same = 0;
  for (const t of cites) {
    if (!t.keep) continue;
    const mine = plan.updates.get(t.id);
    const segments = segmentsOf(t.nodes);
    if (mine === undefined) continue;
    if (!t.own && sameLook(segments, htmlToSegments(mine))) {
      same++;
      continue;
    }
    const html = segmentsToHtml(segments);
    state.citations[t.id]!.override = html;
    plan.updates.set(t.id, html);
  }
  if (cites.some((t) => !plan.updates.has(t.id)) || plan.duplicates.length || plan.orphans.length)
    throw new Error("Atıf sayısı doğrulanamadı.");
  // Existing controls and their last-rendered texts must remain paired.
  for (const old of existing) {
    plan.updates.delete(old.id);
    plan.restored.delete(old.id);
  }
  commitPlan(state, plan);
  const used = new Set(ordered.flatMap((t) => state.citations[t.id]!.items.map((ref) => ref.id)));
  const bibKeys = new Set([...used, ...(state.bibUncited ?? [])].filter((k) => !state.bibExcluded?.includes(k)));
  const rows: string[] = [];
  const outside = new Map<string, string>();
  // Compare all visible text outside converted ranges, including note explanations.
  const removed = new Set(targets.flatMap((t) => t.nodes.flatMap((n) => all(n, "t"))));
  for (const [name, d] of stories)
    outside.set(
      name,
      all(d, "t")
        .filter((t) => !removed.has(t))
        .map((t) => t.textContent)
        .join(""),
    );
  const expected = new Map<string, string>();
  for (const t of [...cites, ...targets.filter((t) => t.field.kind === "bibliography")]) {
    const bib = t.field.kind === "bibliography";
    const lines = bib ? (plan.bibliography?.entries.map((e) => e.html) ?? []) : [state.rendered[t.id]!];
    if (bib) {
      const ids = new Set(plan.bibliography?.entries.flatMap((e) => e.ids));
      if (ids.size !== bibKeys.size || [...bibKeys].some((key) => !ids.has(key))) throw new Error("Kaynakçadaki eserler doğrulanamadı.");
    }
    const after = t.keep ? t.before : lines.map(htmlToText).join("\n");
    if (!after.trim()) throw new Error(t.place + " için çıktı boş.");
    if (bib) {
      const { lost, added } = compareBibliography(
        t.before.split("\n"),
        [...bibKeys].map((k) => state.items[k]!).map((item) => ({ title: titleOf(item), author: item.creators[0]?.lastName ?? item.creators[0]?.name ?? "" })),
      );
      notes.unshift(
        `Kaynakça — ${bibKeys.size} eser`,
        ...lost.map((l) => "DİKKAT · Eski kaynakçadaki bu satırın karşılığı bulunamadı, kontrol edin: " + l),
        ...added.map((w) => `Eski kaynakçada bulunamadı, yenisine girdi: ${[w.author, w.title].filter(Boolean).join(", ")}`),
      );
    }
    replace(t, lines);
    expected.set(bib ? TAG_BIBLIOGRAPHY : TAG_CITATION + t.id, normal(after));
    rows.push(
      t.place +
        (t.field.kind === "citation"
          ? t.field.works.map((w, i) => (w.selectedKey ? " · " + (i + 1) + ". kaynak kütüphaneden seçildi — " + w.data.title : "")).join("")
          : "") +
        (t.field.kind === "citation" && t.field.works.some((w) => w.recovered) ? " · künye aynı kaynağın diğer atfından alındı" : "") +
        (t.keep ? " · görünen metin korundu\n" + t.before : "\nÖnce — " + t.before + "\nSonra — " + after),
    );
  }
  const properties = settings(part.d)!;
  const prop = part.d.createElementNS(WE, "we:property");
  prop.setAttribute("name", "derkenar");
  const saved = JSON.stringify(JSON.stringify(documentState(state)));
  prop.setAttribute("value", saved);
  for (const old of all(properties, "property", WE)) if (old.getAttribute("name") === "derkenar") old.remove();
  properties.append(prop);
  files[part.name] = encode(part.d);
  for (const [name, d] of stories) files[name] = encode(d);
  const bytes = zipSync(files, { level: 1 });
  // Reopen the exact output, including the settings string Word will load.
  const reopened = unzipSync(bytes, { filter: (f) => stories.has(f.name) || f.name === part.name });
  const values = all(xml(reopened[part.name]!), "property", WE).filter((p) => p.getAttribute("name") === "derkenar");
  if (values.length !== 1 || values[0]!.getAttribute("value") !== saved) throw new Error("Kopyanın ayarları doğrulanamadı.");
  const audit: Inspection = { review, issues: [], seen: [], kept: [], audit: true };
  for (const name of stories.keys()) {
    const d = xml(reopened[name]!);
    if (review.partial) {
      const invalid: string[] = [];
      scan(
        d,
        main,
        name === "word/document.xml" ? "body" : name === "word/footnotes.xml" ? "footnote" : "endnote",
        [],
        invalid,
        [],
        sources,
        audit,
      );
      if (invalid.length) throw new Error("Korunan alanlar doğrulanamadı.");
    } else if (
      /ZOTERO_(ITEM|BIBL)/i.test(
        all(d, "instrText")
          .map((e) => e.textContent)
          .join(""),
      )
    )
      throw new Error("Çevrilmemiş alan kaldı.");
    const inserted = new Set<Element>();
    for (const tag of all(d, "tag")) {
      const id = tag.getAttributeNS(W, "val") ?? "";
      if (!id.startsWith("DERKENAR:")) continue;
      const control = tag.parentElement!.parentElement!;
      const actual =
        id === TAG_BIBLIOGRAPHY
          ? all(control, "p")
              .map((p) => text([p]))
              .join("\n")
          : text([control]);
      if (retained.has(id)) {
        if (retained.get(id) !== actual) throw new Error("Mevcut Künye atfı değişti.");
        retained.delete(id);
        continue;
      }
      if (expected.get(id) !== normal(actual)) throw new Error("Kopyadaki atıf metni önizlemeyle eşleşmedi.");
      for (const value of all(control, "t")) inserted.add(value);
      expected.delete(id);
    }
    if (
      outside.get(name) !==
      all(d, "t")
        .filter((t) => !inserted.has(t))
        .map((t) => t.textContent)
        .join("")
    ) {
      throw new Error("Atıf dışındaki metin değişti. Kopya verilmedi.");
    }
  }
  if (JSON.stringify(audit.kept) !== JSON.stringify(check.kept) || check.kept.length + targets.length !== live.length)
    throw new Error("Korunan alanlar özgün belgeyle eşleşmedi.");
  if (expected.size || retained.size) throw new Error("Kopyada eksik alan var.");
  // Footnotes no program wrote: untouched, and said so.
  const plainNotes = ["footnote", "endnote"].flatMap((story) => {
    const d = stories.get(`word/${story}s.xml`);
    if (!d) return [];
    const byId = new Map(all(d, story).map((n) => [n.getAttributeNS(W, "id"), n]));
    return all(main, story + "Reference").flatMap((ref, i) => {
      const note = byId.get(ref.getAttributeNS(W, "id"));
      return note && text([note]).trim() && !all(note, "tag").some((x) => x.getAttributeNS(W, "val")?.startsWith("DERKENAR:")) && !all(note, "instrText").some((x) => /ZOTERO_/i.test(x.textContent ?? ""))
        ? [i + 1]
        : [];
    });
  });
  if (plainNotes.length)
    notes.push(`Programla eklenmemiş dipnot — ${plainNotes.length} (dokunulmadı): ${plainNotes.slice(0, 40).join(", ")}${plainNotes.length > 40 ? " …" : ""}. İçlerindeki eserler kaynakçaya girmez.`);
  if (!targets.some((t) => t.field.kind === "bibliography") && !partialBibliography(check))
    notes.push("Belgede güncellenebilir kaynakça bulunamadı. Kopyada şeritteki Kaynakça düğmesiyle ekleyin.");
  const twins = new Map<string, number>();
  for (const k of bibKeys) {
    const item = state.items[k]!;
    const name = [creatorLine(item), titleOf(item), item.fields.date].filter(Boolean).join(", ").toLocaleLowerCase("tr");
    twins.set(name, (twins.get(name) ?? 0) + 1);
  }
  for (const [name, n] of twins) if (n > 1) notes.push(`DİKKAT · Aynı görünen ${n} kayıt var, kaynakçada yinelenebilir: ${name}`);
  const summary =
    cites.length +
    " atıf · " +
    count +
    " kaynak kullanımı · " +
    new Set(cites.flatMap((t) => state.citations[t.id]!.items.map((r) => r.id))).size +
    " farklı eser · " +
    (targets.length - cites.length) +
    " kaynakça";
  if (ticket !== $("foreign-actions").firstChild) return;
  const partial = !!check.kept.length;
  showReview(
    [
      ...(partial ? [partialWarning, "Aynen korunan eski alan — " + check.kept.length, ...check.issues.map((i) => i.reason)] : []),
      "Dönüştürülen — " + summary,
      "Aynen korunan Künye atfı — " + existing.length,
      ...(keepTexts
        ? [`Metni aynen kalan atıf — ${cites.length}. Künye'nin yazımıyla aynı olduğu için sıraya göre güncellenecek — ${same}. Metni sabit kalacak — ${cites.length - same}.`]
        : []),
      ...notes,
      ...rows,
    ],
    [],
    review,
    false,
    preview,
  );
  const link = $("foreign-download") as HTMLAnchorElement;
  link.href = URL.createObjectURL(
    new Blob([bytes.slice()], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }),
  );
  link.download = (partial ? "Kunye-kismi-kopya-" : "Kunye-kopya-") + Date.now() + ".docx";
  link.textContent = partial ? "Kısmi çalışma kopyasını indir (.docx)" : "Künye kopyasını indir (.docx)";
  $("foreign-warning").hidden = !partial;
  $("foreign-warning").textContent = partial ? partialWarning : "";
  $("foreign-ready").hidden = false;
  if (partial) return setMessage("Kısmi çalışma kopyası hazır. Eski alanlar ve varsa eski kaynakça korunuyor.", "warning");
  setMessage("Kopya hazır. Önizleme, incelemeyi başlattığınız ana aittir. Sonraki değişiklikler için yeniden inceleyin.", "success");
}
