/**
 * What an export format cannot carry. Decided by a round trip, not by a table:
 * the exported text is read back with Künye's own importer and every record is
 * compared with the original. A field whose value does not come back is
 * reported with the number of records it affects, so the user knows before
 * relying on the file (RIS, BibTeX and CSL JSON lose notes, collections,
 * attachments and many Zotero fields; RDF keeps most).
 */
import { fieldLabel, creatorTypeLabel, type Item } from "./zotero.js";

export interface Loss {
  /** What is lost, in the user's words: "Notlar", "Alan: Arşivdeki yeri", "Rol: Muhakkik (thk.)". */
  readonly what: string;
  /** Records affected. */
  readonly count: number;
}

const norm = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim().toLocaleLowerCase("tr");

/** Dates a format may write another way ("2019-07-12" / "12 Temmuz 2019"): compared by their numbers. */
const DATE_FIELDS = new Set(["date", "accessDate", "dateEnacted", "issueDate", "dateDecided", "filingDate"]);
/** Generated or format-specific values, not the user's data. */
const IGNORED = new Set(["citationKey", "libraryCatalog", "extra"]);

function sameDate(a: string | undefined, b: string | undefined): boolean {
  const d = (s: string | undefined) => (s ?? "").match(/\d+/g)?.map((x) => String(Number(x))).sort().join("-") ?? "";
  return d(a) !== "" && d(a) === d(b);
}

/**
 * Compares the records before export with what the importer read back (same
 * order). Returns what is lost, most frequent first.
 */
export function exportLosses(before: readonly Item[], after: readonly Item[]): Loss[] {
  const counts = new Map<string, number>();
  const add = (what: string) => counts.set(what, (counts.get(what) ?? 0) + 1);
  before.forEach((b, i) => {
    const a = after[i];
    if (!a) {
      add("Kayıt okunamadı");
      return;
    }
    const lost = new Set<string>();
    if (a.itemType !== b.itemType) lost.add(`Tür (${b.itemType} → ${a.itemType})`);
    // A value moved to another field of the same record (Zotero's base fields, Extra) still counts as kept.
    const values = new Set(Object.values(a.fields).flatMap((v) => [norm(v), ...v.split(/\r?\n/).map((l) => norm(l.replace(/^[^:]{1,40}:\s*/, "")))]));
    for (const [k, v] of Object.entries(b.fields)) {
      if (!v?.trim() || IGNORED.has(k)) continue;
      const kept = norm(a.fields[k]) === norm(v) || values.has(norm(v)) || (DATE_FIELDS.has(k) && Object.values(a.fields).some((x) => sameDate(x, v)));
      if (!kept) lost.add(`Alan: ${fieldLabel(k)}`);
    }
    const roles = (it: Item) => {
      const m = new Map<string, number>();
      for (const c of it.creators) m.set(c.creatorType, (m.get(c.creatorType) ?? 0) + 1);
      return m;
    };
    const ra = roles(a);
    for (const [type, n] of roles(b)) if ((ra.get(type) ?? 0) < n) lost.add(`Rol: ${creatorTypeLabel(type)}`);
    if (b.notes.length > a.notes.length) lost.add("Notlar");
    if (b.tags.length > a.tags.length) lost.add("Etiketler");
    if (b.collections.length && !a.collections.length) lost.add("Koleksiyonlar");
    if (b.relations.length > a.relations.length) lost.add("İlgili kayıtlar");
    if ((b.attachments?.length ?? 0) > (a.attachments?.length ?? 0)) lost.add("Ekler (dosya ve bağlantılar)");
    if (b.citeMode && b.citeMode !== a.citeMode) lost.add("Atıf sistemi seçimi (hadis, sözlük)");
    for (const w of lost) add(w);
  });
  return [...counts].map(([what, count]) => ({ what, count })).sort((x, y) => y.count - x.count || x.what.localeCompare(y.what, "tr"));
}

/** One line for the message area: "RIS şunları taşımaz: Notlar (12 kayıt), Alan: Arşivdeki yeri (3 kayıt) …". */
export function lossSummary(format: string, losses: readonly Loss[], checked: number, total: number): string {
  if (!losses.length) return `${format} dosyası denetlendi: ${checked === total ? "bütün" : `${checked}/${total}`} kayıt geri okununca bilgi kaybı görülmedi.`;
  const list = losses.slice(0, 8).map((l) => `${l.what} (${l.count} kayıt)`).join(", ");
  const more = losses.length > 8 ? ` ve ${losses.length - 8} başka bilgi` : "";
  const sample = checked < total ? ` (ilk ${checked} kayıt denetlendi)` : "";
  return `${format} biçimi şunları taşımaz${sample}: ${list}${more}. Kayıpsız aktarım için "Künye yedeği" ya da RDF seçin.`;
}
