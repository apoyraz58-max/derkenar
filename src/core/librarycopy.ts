/**
 * An optional full-library backup inside a Word document: a compressed copy
 * in a custom XML part. Off unless the user turns it on for a document
 * (sharing the document shares the copy). The works a document cites travel
 * in its citation state anyway (`documentState`), without personal data.
 *
 * A copy names the library it came from (`owner`), so a copy from someone
 * else's document is never merged without the user's choice, and it carries
 * the keys deleted for good (`deleted`), which never come back from a copy.
 */
import { Gunzip, gzipSync, strFromU8, strToU8 } from "fflate";
import type { SavedSearch } from "./searchquery.js";
import type { Collection, Item } from "./zotero.js";

export const LIBRARY_NS = "https://apoyraz58-max.github.io/derkenar/library";

export interface LibraryCopy {
  v: 1;
  saved: string;
  items: Item[];
  collections: Collection[];
  searches: SavedSearch[];
  tagColors: { tag: string; color: string }[];
  /** Id of the library that wrote the copy (absent in copies before 0.3). */
  owner?: string;
  /** Keys deleted for good in that library. */
  deleted?: string[];
}

function toBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

function fromBase64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/**
 * What a copy holds, without the time it was written and independent of
 * record order (storage returns records by key): equal → no need to write again.
 */
export function copyContent(copy: Omit<LibraryCopy, "v" | "saved">): string {
  const byKey = <T extends { key: string }>(a: readonly T[]) => [...a].sort((x, y) => (x.key < y.key ? -1 : x.key > y.key ? 1 : 0));
  return JSON.stringify({ ...copy, items: byKey(copy.items), collections: byKey(copy.collections), searches: byKey(copy.searches), deleted: [...(copy.deleted ?? [])].sort() });
}

export function packLibrary(copy: Omit<LibraryCopy, "v" | "saved">): string {
  const data: LibraryCopy = { v: 1, saved: new Date().toISOString(), ...copy };
  const b64 = toBase64(gzipSync(strToU8(JSON.stringify(data)), { level: 9 }));
  return `<derkenar xmlns="${LIBRARY_NS}" v="1">${b64}</derkenar>`;
}

/**
 * Largest library a copy may unpack to. A document is outside data: a small
 * compressed part that inflates to gigabytes ("zip bomb") must not take the
 * pane down. 200 MB of JSON is far beyond any real library.
 */
export const MAX_COPY_BYTES = 200 * 1024 * 1024;

/** gunzip that stops (returns null) as soon as the output passes `limit`. */
export function gunzipLimited(bytes: Uint8Array, limit = MAX_COPY_BYTES): Uint8Array | null {
  const chunks: Uint8Array[] = [];
  let total = 0;
  let over = false;
  const g = new Gunzip((chunk) => {
    if (over) return;
    total += chunk.length;
    if (total > limit) over = true;
    else chunks.push(chunk);
  });
  for (let i = 0; i < bytes.length && !over; i += 65536) g.push(bytes.subarray(i, i + 65536), i + 65536 >= bytes.length);
  if (over) return null;
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

export function unpackLibrary(xml: string): LibraryCopy | null {
  const m = /<derkenar[^>]*>([A-Za-z0-9+/=\s]+)<\/derkenar>/.exec(xml);
  if (!m) return null;
  try {
    const raw = gunzipLimited(fromBase64(m[1]!.replace(/\s+/g, "")));
    if (!raw) return null;
    const data = JSON.parse(strFromU8(raw)) as LibraryCopy;
    return data.v === 1 && Array.isArray(data.items) ? data : null;
  } catch {
    return null;
  }
}

/**
 * Whose copy this is, as far as the pane may act on it:
 * "own"     written by this library: may bring back what storage lost;
 * "foreign" another library (or a copy too old to say): only on the user's choice.
 */
export function copyOwner(copy: LibraryCopy, libraryId: string | undefined): "own" | "foreign" {
  return libraryId && copy.owner === libraryId ? "own" : "foreign";
}

/**
 * Union by key; the newer dateModified wins (items), the copy fills what the
 * library lacks. Keys in `tombstones` (deleted for good here) are never taken
 * from the copy, nor are keys the copy itself lists as deleted.
 */
export function mergeLibrary(
  local: { items: Item[]; collections: Collection[]; searches: SavedSearch[] },
  copy: LibraryCopy,
  tombstones: Readonly<Record<string, string>> = {},
  only?: ReadonlySet<string>,
): { items: Item[]; collections: Collection[]; searches: SavedSearch[]; added: number; updated: number } {
  const items = new Map(local.items.map((i) => [i.key, i]));
  const gone = new Set([...Object.keys(tombstones), ...(copy.deleted ?? [])]);
  let added = 0;
  let updated = 0;
  for (const it of copy.items) {
    if (gone.has(it.key) || (only && !only.has(it.key))) continue;
    const mine = items.get(it.key);
    if (!mine) {
      items.set(it.key, it);
      added++;
    } else if (it.dateModified > mine.dateModified) {
      items.set(it.key, it);
      updated++;
    }
  }
  const byKey = <T extends { key: string }>(a: T[], b: T[]) => {
    const m = new Map(a.map((x) => [x.key, x]));
    for (const x of b) if (!m.has(x.key) && !gone.has(x.key)) m.set(x.key, x);
    return [...m.values()];
  };
  return { items: [...items.values()], collections: byKey(local.collections, copy.collections), searches: byKey(local.searches, copy.searches), added, updated };
}
