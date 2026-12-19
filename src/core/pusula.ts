/**
 * Atıf pusulası (W2.03): how each work is used in this document, from the citation order the
 * pane already holds (no Word read) and, on request, the sections read once from Word.
 */
import type { FoundCitation } from "./docstate.js";
import type { CiteRef, DocState } from "./types.js";
import { referencePlace } from "./work-map.js";
import { creatorLine, titleOf, yearOf } from "./zotero.js";

export interface PusulaUse {
  /** Permanent citation id (the field's tag): what navigation selects. */
  id: string;
  position: string;
  /** 1-based order among all citations of the document. */
  order: number;
  places: string[];
  section?: string;
}

export interface PusulaWork {
  key: string;
  title: string;
  details: string;
  uses: PusulaUse[];
  /** Citations (fields) naming the work. */
  total: number;
  volumes: string[];
  /** Distinct places with a page/volume, in first-use order. */
  places: string[];
  /** The same place cited more than once: place → positions. */
  repeated: { place: string; positions: string[] }[];
  /** Sections (when read) in first-use order. */
  sections: string[];
  first: PusulaUse;
  last: PusulaUse;
}

export function positionOf(f: FoundCitation, inline: number): string {
  return f.endnoteIndex ? `Sonnot ${f.endnoteIndex}` : f.noteIndex ? `Dipnot ${f.noteIndex}` : `Metin içi ${inline}`;
}

/**
 * One row per work, most used first. `sections` maps a citation id to its section's heading
 * (sectionsOf); without it the section columns stay empty.
 */
export function buildPusula(order: readonly FoundCitation[], state: DocState, sections?: ReadonlyMap<string, string>): PusulaWork[] {
  const works = new Map<string, PusulaWork>();
  let inline = 0;
  order.forEach((f, i) => {
    const position = positionOf(f, f.noteIndex ? 0 : ++inline);
    const refs = state.citations[f.id]?.items;
    if (!refs?.length) return;
    const section = sections?.get(f.id);
    const byWork = new Map<string, CiteRef[]>();
    for (const r of refs) byWork.set(r.id, [...(byWork.get(r.id) ?? []), r]);
    for (const [key, rs] of byWork) {
      let w = works.get(key);
      if (!w) {
        const item = state.items[key];
        const use0: PusulaUse = { id: f.id, position, order: i + 1, places: [] };
        w = {
          key,
          title: item ? titleOf(item) || "(Başlıksız)" : "Kaynak kaydı eksik",
          details: item ? [creatorLine(item), yearOf(item)].filter(Boolean).join(" · ") : key,
          uses: [],
          total: 0,
          volumes: [],
          places: [],
          repeated: [],
          sections: [],
          first: use0,
          last: use0,
        };
        works.set(key, w);
      }
      const use: PusulaUse = { id: f.id, position, order: i + 1, places: [...new Set(rs.map(referencePlace))], ...(section ? { section } : {}) };
      w.uses.push(use);
      w.total++;
      if (w.uses.length === 1) w.first = use;
      w.last = use;
      for (const r of rs) {
        const v = r.volume?.trim();
        if (v && !w.volumes.includes(v)) w.volumes.push(v);
      }
      if (section && !w.sections.includes(section)) w.sections.push(section);
    }
  });
  for (const w of works.values()) {
    const at = new Map<string, string[]>();
    for (const u of w.uses) for (const p of u.places) if (p !== "Yer belirtilmemiş") at.set(p, [...(at.get(p) ?? []), u.position]);
    w.places = [...at.keys()];
    w.repeated = [...at].filter(([, ps]) => ps.length > 1).map(([place, positions]) => ({ place, positions }));
  }
  return [...works.values()].sort((a, b) => b.total - a.total || a.first.order - b.first.order);
}

/** One line under a work: "12 atıf · c. 1, 2 · ilk Dipnot 3 · son Dipnot 140 · 2 yer tekrar". */
export function pusulaLine(w: PusulaWork): string {
  return [
    `${w.total} atıf`,
    w.volumes.length ? `c. ${w.volumes.join(", ")}` : "",
    `${w.places.length} farklı yer`,
    `ilk ${w.first.position}`,
    w.total > 1 ? `son ${w.last.position}` : "",
    w.repeated.length ? `${w.repeated.length} yer tekrar` : "",
    w.sections.length ? `${w.sections.length} bölüm` : "",
  ].filter(Boolean).join(" · ");
}

/** What the Structure of yapi.ts gives; kept here as plain data so it can be tested. */
export interface SectionData {
  headings: readonly { text: string; level: number }[];
  segments: readonly { heading: number; footnotes: number; endnotes: number; inline: readonly string[]; bookmarks: readonly string[] }[];
  noteBookmarks?: readonly { note: number; names: readonly string[] }[];
}

export const NO_SECTION = "(ilk başlıktan önce)";

export function sectionTitle(data: SectionData, heading: number): string {
  return heading < 0 ? NO_SECTION : data.headings[heading]?.text ?? NO_SECTION;
}

/** The section of footnote n (1-based) or endnote n: where the running note count reaches it. */
export function sectionOfNote(data: SectionData, n: number, kind: "footnotes" | "endnotes" = "footnotes"): string | undefined {
  let seen = 0;
  for (const s of data.segments) {
    seen += s[kind];
    if (n <= seen) return sectionTitle(data, s.heading);
  }
  return undefined;
}

/** Citation id → section heading, for the citations of `order`. */
export function sectionsOf(order: readonly FoundCitation[], data: SectionData): Map<string, string> {
  const out = new Map<string, string>();
  const inline = new Map<string, string>();
  for (const s of data.segments) for (const id of s.inline) inline.set(id, sectionTitle(data, s.heading));
  for (const f of order) {
    const s = f.endnoteIndex ? sectionOfNote(data, f.endnoteIndex, "endnotes") : f.noteIndex ? sectionOfNote(data, f.noteIndex) : inline.get(f.id);
    if (s) out.set(f.id, s);
  }
  return out;
}

/** Bookmark name → section heading (bookmarks in the text, then in footnotes). */
export function bookmarkSections(data: SectionData): Map<string, string> {
  const out = new Map<string, string>();
  for (const s of data.segments) for (const b of s.bookmarks) out.set(b, sectionTitle(data, s.heading));
  for (const nb of data.noteBookmarks ?? []) {
    const s = sectionOfNote(data, nb.note);
    if (s) for (const b of nb.names) out.set(b, s);
  }
  return out;
}

/** The citation just before position `at` (0-based index into order) that has works. */
export function previousCitation(order: readonly FoundCitation[], state: DocState, at: number): FoundCitation | null {
  for (let i = Math.min(at, order.length) - 1; i >= 0; i--) if (state.citations[order[i]!.id]?.items?.length) return order[i]!;
  return null;
}
