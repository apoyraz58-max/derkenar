/**
 * Getting works out: a lossless Künye backup, CSL JSON (Zotero imports it),
 * RIS and BibTeX. Roles Zotero has no field for travel in Extra / note lines
 * ("editorial-director: Nâşir || Ali"), the convention Zotero itself reads.
 */
import type { CslItem } from "./types.js";
import { type Collection, type Item, ISNAD_ROLES, extraLine, toCsl } from "./zotero.js";

/**
 * Künye backup (open JSON). `derkenar: 1` stays the format mark, so older
 * Künye versions still read the items and collections; a full library
 * backup adds `extra` (saved searches, tag colors, the Şahıslar table,
 * citation templates, uploaded styles, keys deleted for good). Credentials
 * (API keys) and attachment files are never in it.
 */
export interface Backup {
  derkenar: 1;
  exported: string;
  items: Item[];
  collections: Collection[];
  extra?: BackupExtra;
}

export interface BackupExtra {
  searches?: unknown[];
  tagColors?: { tag: string; color: string }[];
  persons?: unknown;
  citeTemplates?: unknown;
  customStyles?: unknown;
  tombstones?: Record<string, string>;
  /** Şahıslarım'da "aynı kişi" / "farklı kişiler" kararları (Adım 11). */
  personDecisions?: unknown;
  /** Şahıs kayıtlarına eklenen kaynaklı bilgiler (Adım 11). */
  personAdditions?: unknown;
  editionChoices?: unknown;
  /** Şahıs kartındaki kaynaklı ilmî ilişki fişleri (W3.03). */
  personRelations?: unknown;
  /** Eser ilişkileri ve nispet rivayetleri (W3.04). */
  workRelations?: unknown;
  workAttributions?: unknown;
  /** Yazma nüsha ve pasaj fişleri (W3.04). */
  manuscripts?: unknown;
  passages?: unknown;
}

export function backup(items: readonly Item[], collections: readonly Collection[], extra?: BackupExtra): string {
  const b: Backup = { derkenar: 1, exported: new Date().toISOString(), items: [...items], collections: [...collections], ...(extra ? { extra } : {}) };
  return JSON.stringify(b, null, 1);
}

export function isBackup(text: string): boolean {
  return /^\s*\{\s*"derkenar"\s*:\s*1/.test(text);
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const strs = (x: unknown): string[] => (Array.isArray(x) ? x.filter((v): v is string => typeof v === "string") : []);

/**
 * A record from a backup made safe to store: required fields present and of
 * the right type (missing lists become empty), unknown types dropped.
 * Returns null when the record cannot be a work (no key or type).
 */
export function cleanBackupItem(x: unknown): Item | null {
  if (!isObj(x) || typeof x.key !== "string" || !x.key || typeof x.itemType !== "string" || !x.itemType) return null;
  const fields: Record<string, string> = {};
  if (isObj(x.fields)) for (const [k, v] of Object.entries(x.fields)) if (typeof v === "string") fields[k] = v;
  const creators = (Array.isArray(x.creators) ? x.creators : []).filter(isObj).filter((c) => typeof c.creatorType === "string").map((c) => ({ ...(c as unknown as Item["creators"][number]) }));
  const tags = (Array.isArray(x.tags) ? x.tags : []).filter((t): t is { tag: string } => isObj(t) && typeof t.tag === "string");
  const notes = (Array.isArray(x.notes) ? x.notes : []).filter(isObj) as unknown as Item["notes"];
  const attachments = Array.isArray(x.attachments) ? (x.attachments.filter((a) => isObj(a) && typeof a.key === "string") as unknown as Item["attachments"]) : undefined;
  const date = (v: unknown) => (typeof v === "string" ? v : "");
  return {
    ...(x as unknown as Item),
    key: x.key,
    itemType: x.itemType,
    fields,
    creators,
    tags,
    collections: strs(x.collections),
    relations: strs(x.relations),
    notes,
    ...(attachments ? { attachments } : {}),
    dateAdded: date(x.dateAdded),
    dateModified: date(x.dateModified),
    source: typeof x.source === "string" ? x.source : "manual",
  };
}

/** Reads a Künye backup; damaged records are skipped and counted, a damaged file is refused. */
export function parseBackup(text: string): Backup & { skipped: number } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("Künye yedeği okunamadı: dosya bozuk ya da yarım (JSON değil).");
  }
  if (!isObj(raw) || raw.derkenar !== 1 || !Array.isArray(raw.items)) throw new Error("Künye yedeği okunamadı: Künye yedeği biçiminde değil.");
  const items: Item[] = [];
  let skipped = 0;
  for (const x of raw.items) {
    const it = cleanBackupItem(x);
    if (it) items.push(it);
    else skipped++;
  }
  const collections = (Array.isArray(raw.collections) ? raw.collections : []).filter((c): c is Collection => isObj(c) && typeof c.key === "string" && typeof c.name === "string");
  const extra = isObj(raw.extra) ? (raw.extra as BackupExtra) : undefined;
  return { derkenar: 1, exported: typeof raw.exported === "string" ? raw.exported : "", items, collections, ...(extra ? { extra } : {}), skipped };
}

/** CSL JSON for Zotero: İSNAD roles also as note lines, so Zotero keeps them in Extra. */
export function toCslForExport(item: Item): CslItem {
  const csl = toCsl(item);
  const lines = item.creators.filter((c) => ISNAD_ROLES[c.creatorType] && c.creatorType !== "muhakkik").map(extraLine);
  if (lines.length) csl.note = [...lines, csl.note].filter(Boolean).join("\n");
  return csl;
}

export function cslJson(items: readonly Item[]): string {
  return JSON.stringify(items.map(toCslForExport), null, 2);
}

/** RIS / BibTeX through citation-js (loaded on demand). */
export async function formatAs(items: readonly Item[], format: "ris" | "bibtex" | "biblatex"): Promise<string> {
  const { Cite } = await import("@citation-js/core");
  await import("@citation-js/plugin-bibtex");
  await import("@citation-js/plugin-ris");
  // A malformed DOI ("10.1/x", "doi 10…") makes citation-js's RIS writer throw and the whole file is lost:
  // such a value goes to the note, where it is kept as text.
  // Neither writer prints a date it cannot split into numbers ("1374/1955", "Güz 2013"): the
  // text goes to the note and the milâdî year (the last four-digit number) is kept as the date.
  const records = items.map(toCslForExport).map((csl) => {
    let out = csl;
    const note = (line: string) => [out.note, line].filter(Boolean).join("\n");
    if (out.DOI !== undefined && !/^10\.\d{4,9}\/\S+$/.test(String(out.DOI).trim())) {
      const { DOI, ...rest } = out;
      out = { ...rest, note: note(`DOI: ${String(DOI)}`) } as typeof csl;
    }
    const literal = (out.issued as { literal?: string } | undefined)?.literal;
    if (literal) {
      const year = literal.match(/\b\d{4}\b/g)?.at(-1);
      const { issued: _, ...rest } = out;
      out = { ...rest, ...(year ? { issued: { "date-parts": [[Number(year)]] } } : {}), note: note(`Tarih: ${literal}`) } as typeof csl;
    }
    return out;
  });
  // BibTeX readers fold a note's line breaks into spaces; its lines go out joined by \par (read back by Künye).
  const PAR = "\u2029";
  const cite = await Cite.async(format === "ris" ? records : records.map((r) => (typeof r.note === "string" ? { ...r, note: r.note.replace(/\r?\n/g, PAR) } : r)));
  const output = cite as unknown as {
    format(f: string, options: { format: "text" }): string;
    format(f: "ris", options: { format: "object" }): Record<string, string | readonly string[]>[];
  };
  if (format !== "ris") return output.format(format, { format: "text" }).split(PAR).join("\\par ");
  // Citation.js's text writer wraps mid-word at 70 characters. Its reader
  // inserts a space at those line breaks, changing long titles and URLs.
  return output.format("ris", { format: "object" }).map(({ TY, ...record }) => {
    // A note's lines ("Tarih: …", role lines) stay apart as separate N1 tags, or they run together.
    const fields = Object.entries(record).flatMap(([tag, values]) => [values].flat()
      .flatMap((value) => (tag === "N1" ? String(value).split(/\r?\n/).filter((l) => l.trim()) : [String(value)]))
      .map(value => `${tag}  - ${value.replace(/\r?\n/g, " ")}`));
    return [`TY  - ${TY}`, ...fields, "ER  - "].join("\n");
  }).join("\n");
}
