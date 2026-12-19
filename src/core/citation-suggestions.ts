import type { DocState } from "./types.js";
import { isNoteItem, type Item } from "./zotero.js";

/** Active controls only. Stored citations may also include deleted notes for undo. */
export function citationUsage(order: readonly { id: string }[], state: DocState): Map<string, number> {
  const counts = new Map<string, number>();
  function count(id: string) {
    const refs = state.citations[id]?.items;
    if (!refs) return;
    const seen = refs.length > 1 ? new Set<string>() : null;
    for (const ref of refs) {
      if (seen?.has(ref.id)) continue;
      seen?.add(ref.id);
      counts.set(ref.id, (counts.get(ref.id) ?? 0) + 1);
    }
  }
  const pending = new Set(state.pending);
  for (const { id } of order) {
    pending.delete(id);
    count(id);
  }
  for (const id of pending) count(id);
  return counts;
}

export function rememberWorks(previous: readonly string[], refs: readonly { id: string }[]): string[] {
  return [...new Set([...refs.map(r => r.id).reverse(), ...previous])].slice(0, 2);
}

const available = (item?: Item): item is Item => !!item && !item.deleted && !isNoteItem(item);

/** Keep only the newest candidates. The pane reuses this list until the library changes. */
export function newestWorks(items: readonly Item[]): Item[] {
  const top: Item[] = [];
  for (const item of items) {
    if (!available(item)) continue;
    let lo = 0;
    let hi = top.length;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (item.dateAdded > top[mid]!.dateAdded) hi = mid;
      else lo = mid + 1;
    }
    if (lo >= 40) continue;
    top.splice(lo, 0, item);
    if (top.length > 40) top.pop();
  }
  return top;
}

export interface Suggestion {
  item: Item;
  group: string;
  count: number;
}

/**
 * Empty search: the document's favorites, the last used works, the document's frequent and other
 * works, the works the user cites most in other documents (dipnot hafızası), then new records.
 */
export function suggestWorks(usage: ReadonlyMap<string, number>, recent: readonly string[], lookup: (key: string) => Item | undefined, newest: readonly Item[], extra: { favorites?: readonly string[]; memory?: readonly string[] } = {}): Suggestion[] {
  const rows: Suggestion[] = [];
  const seen = new Set<string>();
  function add(item: Item | undefined, group: string) {
    if (!available(item) || seen.has(item.key) || rows.length >= 40) return;
    seen.add(item.key);
    rows.push({ item, group, count: usage.get(item.key) ?? 0 });
  }
  for (const key of extra.favorites ?? []) add(lookup(key), "Belgenin favorileri");
  for (const key of recent) if (usage.has(key)) add(lookup(key), "Son kullanılanlar");
  // Stable ties follow the first occurrence in the document.
  const active = [...usage].sort((a, b) => b[1] - a[1]);
  const additions = newest.filter(item => !usage.has(item.key));
  for (const [key, n] of active) {
    if (rows.length >= 40 - Math.min(5, additions.length)) break;
    add(lookup(key), n >= 2 ? "Bu belgede sık kullanılanlar" : "Bu belgede kullanılanlar");
  }
  for (const key of (extra.memory ?? []).slice(0, 5)) add(lookup(key), "Önceki çalışmalarda sık kullanılanlar");
  for (const item of additions) add(item, "Yeni eklenenler");
  return rows;
}
