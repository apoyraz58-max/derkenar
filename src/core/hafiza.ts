/**
 * Dipnot hafızası (W2.02): the works the user cites, across documents and sessions.
 *
 * Kept in this computer's storage (the pane's IndexedDB meta store, key "hafiza"), never in the
 * document and never sent anywhere. For each work: how often and when it was last cited, and the
 * place (cilt/sayfa) of that last citation. The place is only ever shown to the user as a choice
 * ("son: 1/45"); nothing here puts it into a new citation by itself.
 *
 * Aliases ("th" → et-Tahrîr) are the user's own short names for works.
 */
import { fold } from "./search.js";
import type { CiteRef } from "./types.js";

export interface WorkMemory {
  /** How many citations (each insert or update counts once per work). */
  n: number;
  /** When it was last cited (ms). */
  last: number;
  /** The cilt and place of the last citation, only for plain page/varak places. */
  volume?: string;
  locator?: string;
  label?: string;
}

export interface Hafiza {
  v: 1;
  works: Record<string, WorkMemory>;
  /** alias (folded) → work key */
  aliases: Record<string, string>;
}

const MAX_WORKS = 500;

export const emptyHafiza = (): Hafiza => ({ v: 1, works: {}, aliases: {} });

/** A stored value read back: anything unexpected gives an empty memory, never a crash. */
export function readHafiza(raw: unknown): Hafiza {
  if (!raw || typeof raw !== "object" || (raw as Hafiza).v !== 1) return emptyHafiza();
  const h = raw as Hafiza;
  const works: Record<string, WorkMemory> = {};
  for (const [k, w] of Object.entries(h.works ?? {})) {
    if (!w || typeof w.n !== "number" || typeof w.last !== "number") continue;
    works[k] = { n: w.n, last: w.last, ...(typeof w.volume === "string" ? { volume: w.volume } : {}), ...(typeof w.locator === "string" ? { locator: w.locator } : {}), ...(typeof w.label === "string" ? { label: w.label } : {}) };
  }
  const aliases: Record<string, string> = {};
  for (const [a, k] of Object.entries(h.aliases ?? {})) if (typeof k === "string" && aliasKey(a) === a) aliases[a] = k;
  return { v: 1, works, aliases };
}

/** Only a plain place is remembered: a page or a varak, with its cilt. A hadith, a sûre or a madde is not. */
function plainPlace(r: CiteRef): Pick<WorkMemory, "volume" | "locator" | "label"> {
  if (r.madde || r.sure || r.kitab || r.bab || r.hadisNo || r.kitap) return {};
  if (r.label && r.label !== "page" && r.label !== "folio") return {};
  return { ...(r.volume?.trim() ? { volume: r.volume.trim() } : {}), ...(r.locator?.trim() ? { locator: r.locator.trim() } : {}), ...(r.label === "folio" ? { label: "folio" } : {}) };
}

/** After a successful insert or update: each work of the citation once. */
export function remember(h: Hafiza, refs: readonly CiteRef[], at: number): Hafiza {
  const works = { ...h.works };
  const seen = new Set<string>();
  for (const r of refs) {
    if (seen.has(r.id)) continue;
    seen.add(r.id);
    const before = works[r.id];
    works[r.id] = { n: (before?.n ?? 0) + 1, last: at, ...plainPlace(r) };
  }
  const keys = Object.keys(works);
  if (keys.length > MAX_WORKS) {
    for (const k of keys.sort((a, b) => works[a]!.last - works[b]!.last).slice(0, keys.length - MAX_WORKS)) delete works[k];
  }
  return { ...h, works };
}

/** Most recently cited first. */
export function recentWorks(h: Hafiza, limit = 8): string[] {
  return Object.entries(h.works).sort((a, b) => b[1].last - a[1].last).slice(0, limit).map(([k]) => k);
}

/** Most often cited (three times at least), ties by recency. */
export function frequentWorks(h: Hafiza, limit = 8, min = 3): string[] {
  return Object.entries(h.works).filter(([, w]) => w.n >= min).sort((a, b) => b[1].n - a[1].n || b[1].last - a[1].last).slice(0, limit).map(([k]) => k);
}

/** The last place written as the user typed it ("1/45", "45", "12b"), or null. */
export function lastPlace(h: Hafiza, key: string): string | null {
  const w = h.works[key];
  if (!w?.locator && !w?.volume) return null;
  return w.volume && w.locator ? `${w.volume}/${w.locator}` : w.locator ? w.locator : `c. ${w.volume}`;
}

/** An alias as stored: folded, one word of letters and digits, 1–12 characters. */
export function aliasKey(alias: string): string {
  return fold(alias).replace(/\s+/g, "");
}

export function validAlias(alias: string): string | null {
  const k = aliasKey(alias);
  if (!k) return "Kısayol boş olamaz.";
  if (/\s/.test(alias.trim())) return "Kısayol tek kelime olmalı (boşluksuz).";
  if (!/^[\p{L}][\p{L}\p{N}]{0,11}$/u.test(k)) return "Kısayol harfle başlayan, boşluksuz, en çok 12 harf ya da rakam olmalı.";
  return null;
}

export function setAlias(h: Hafiza, alias: string, key: string): Hafiza {
  const error = validAlias(alias);
  if (error) throw new Error(error);
  const aliases = { ...h.aliases };
  // One alias per work: the new one replaces the work's old alias.
  for (const [a, k] of Object.entries(aliases)) if (k === key) delete aliases[a];
  aliases[aliasKey(alias)] = key;
  return { ...h, aliases };
}

export function removeAlias(h: Hafiza, key: string): Hafiza {
  const aliases = Object.fromEntries(Object.entries(h.aliases).filter(([, k]) => k !== key));
  return { ...h, aliases };
}

export function aliasOf(h: Hafiza, key: string): string | null {
  return Object.entries(h.aliases).find(([, k]) => k === key)?.[0] ?? null;
}

/** The work an alias names ("th"), or null. */
export function workOfAlias(h: Hafiza, word: string): string | null {
  return h.aliases[aliasKey(word)] ?? null;
}
