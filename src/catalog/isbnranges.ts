/**
 * ISBN registrant ranges from the International ISBN Agency's RangeMessage.xml
 * (data/catalog/isbn/RangeMessage.xml, https://www.isbn-international.org/export_rangemessage.xml).
 * A registrant prefix is the part of an ISBN-13 that one publisher owns:
 * 978-975-389-208-7 → 978975389.
 */
import { existsSync, readFileSync } from "node:fs";

export interface RangeRule { from: number; to: number; length: number }
export type Ranges = Map<string, RangeRule[]>;

/** Registration groups ("978975") with their registrant-length rules. */
export function parseRanges(xml: string): Ranges {
  const groups: Ranges = new Map();
  const section = xml.slice(xml.indexOf("<RegistrationGroups>"));
  for (const g of section.matchAll(/<Group>\s*<Prefix>([\d-]+)<\/Prefix>[\s\S]*?<Rules>([\s\S]*?)<\/Rules>/g)) {
    const rules = [...g[2]!.matchAll(/<Range>(\d+)-(\d+)<\/Range>\s*<Length>(\d+)<\/Length>/g)]
      .map(r => ({ from: Number(r[1]), to: Number(r[2]), length: Number(r[3]) }));
    groups.set(g[1]!.replace(/-/g, ""), rules);
  }
  return groups;
}

let cached: Ranges | null | undefined;
/** The committed range file, or null when it is missing. */
export function loadRanges(file = "data/catalog/isbn/RangeMessage.xml"): Ranges | null {
  if (cached === undefined) cached = existsSync(file) ? parseRanges(readFileSync(file, "utf8")) : null;
  return cached;
}

/** Registrant prefix of an ISBN-13, or null when the group or range is unassigned (length 0). */
export function registrantPrefix(isbn: string, ranges: Ranges): string | null {
  if (!/^97[89]\d{10}$/.test(isbn)) return null;
  for (let len = 4; len <= 8; len++) {
    const rules = ranges.get(isbn.slice(0, len));
    if (!rules) continue;
    const next = Number(isbn.slice(len, len + 7).padEnd(7, "0"));
    const rule = rules.find(r => next >= r.from && next <= r.to);
    return rule && rule.length > 0 ? isbn.slice(0, len + rule.length) : null;
  }
  return null;
}
