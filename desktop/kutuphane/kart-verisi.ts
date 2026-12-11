/** Yalnız kullanıcının dışa aktarma komutunda çalışır. PDF ve dosya yollarını taşımaz. */
import { type CardData, type CardLink, linkKey } from "../../src/core/otorite/kart-verisi.js";
import { catalogIdOfItem } from "../../src/core/otorite/katalog.js";
import { sourceText } from "../../src/core/otorite/ek.js";
import { WorkAuthority, type WorkRecord } from "../../src/core/otorite/eser.js";
import { isId } from "../../src/core/otorite/kimlik.js";
import { resolvePerson, type PersonRecord } from "../../src/core/otorite/sahis.js";
import type { LibraryService } from "./servis.js";

export function exportCardData(lib: LibraryService): CardData {
  const data: CardData = { format: "kunye-sahis-karti", version: 1, claims: [], slips: [] };
  const byKey = new Map<string, CardLink | null>();
  function item(key: string) {
    if (!byKey.has(key)) {
      const it = lib.get(key);
      byKey.set(key, it && !it.deleted && it.fields.title?.trim()
        ? { key, title: it.fields.title, catalog: catalogIdOfItem(it.fields.extra) ?? undefined } : null);
    }
    return byKey.get(key);
  }

  const people = new Map<string, PersonRecord>();
  for (const { data: row } of lib.store.ofKind("person")) {
    if (typeof row?.id === "string") people.set(row.id, row as unknown as PersonRecord);
  }
  function activeId(id: string) {
    // Yerleşik DİA kimliğinin masaüstünde ayrı bir kaydı olmayabilir.
    if (!people.has(id)) return id;
    const p = resolvePerson(id, (key) => people.get(key));
    return p && !p.mergedInto ? p.id : undefined;
  }

  const authority = new WorkAuthority();
  const ids = new Map<string, string>();
  for (const { key, data: row } of lib.store.ofKind("work")) {
    if (typeof row?.id !== "string") continue;
    authority.put(row as unknown as WorkRecord);
    ids.set(key, row.id);
  }
  const editions = new Map<string, Map<string, CardLink>>();
  for (const { data: d } of lib.store.ofKind("document")) {
    if (typeof d?.workKey !== "string" || typeof d.itemKey !== "string") continue;
    const w = authority.work(ids.get(d.workKey) ?? "");
    const book = item(d.itemKey);
    if (!book || !w || w.mergedInto) continue;
    const list = editions.get(w.id) ?? new Map<string, CardLink>();
    list.set(linkKey(book), book);
    editions.set(w.id, list);
  }
  for (const w of authority.works.values()) {
    if (w.mergedInto) continue;
    for (const c of w.attributions) {
      const person = activeId(c.value);
      if (c.rejected || !person) continue;
      const sources = c.sources.filter((s) => s.title.trim()).map(sourceText);
      if (!sources.length) continue;
      data.claims.push({ person, work: w.id, title: (w.titles.find((t) => t.type === "meshur" && t.value.trim()) ?? w.titles.find((t) => t.value.trim())!).value,
        certainty: c.certainty, sources, editions: [...(editions.get(w.id)?.values() ?? [])] });
    }
  }
  for (const f of lib.docs.fisler()) {
    const source = item(f.itemKey);
    if (!source) continue;
    const tags = f.tags.filter((t) => isId(t, "sahis"));
    const persons = [...new Set(tags.map(activeId).filter((id): id is string => !!id))];
    if (tags.length && !persons.length) continue;
    data.slips.push({ item: source, persons,
      quote: f.quote, comment: f.comment, volume: f.volume, page: f.page });
  }
  return data;
}
