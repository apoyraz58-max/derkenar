/**
 * Denetim of the citations themselves (not of the records): what İSNAD asks
 * of a footnote that the record cannot answer.
 */
import { refKey } from "./docstate.js";
import { isDictionary } from "./isnadmodes.js";
import type { CiteRef, DocState } from "./types.js";
import { creatorLine, titleOf } from "./zotero.js";

export interface CitationIssue {
  readonly citationId: string;
  /** Footnote number, 0 in the text. */
  readonly noteIndex: number;
  /** Position in the document (1 …), for in-text citations. */
  readonly position: number;
  readonly level: "error" | "warning" | "info";
  readonly code: "broken" | "shared-id" | "pending" | "excluded" | "headword" | "range" | "no-place" | "repeated" | "hand-edited" | "edited-in-word" | "age";
  readonly message: string;
}

/** Works whose citations point at a place: a page, a varak, a madde, a hadith … */
const NEEDS_PLACE = new Set(["book", "bookSection", "journalArticle", "magazineArticle", "thesis", "manuscript", "conferencePaper", "report", "dictionaryEntry"]);

export function hasPlace(r: CiteRef): boolean {
  return Boolean(r.locator?.trim() || r.volume?.trim() || r.madde?.trim() || r.kitab?.trim() || r.bab?.trim() || r.hadisNo?.trim() || r.sure?.trim() || r.ayet?.trim() || r.kitap?.trim());
}

/** "a.g.e.", "a.e.", "a.g.m.", "age", "Ibid.", "op. cit.": İSNAD writes a short reference instead. */
export const AGE = /(?:^|[\s(;,])(a\.\s?g\.\s?[em]\.|a\.\s?e\.|a\.\s?y\.\s?e\.|ag[em]\.|ibid\.?|ibidem|op\.\s?cit\.)(?=[\s,;.)]|$)/i;

/** How many times the document's own text (outside Künye's citations) says a.g.e. and the like. */
export function ageCount(text: string): number {
  return (text.match(new RegExp(AGE.source, "gi")) ?? []).length;
}

export function checkCitations(order: readonly { id: string; noteIndex: number }[], state: DocState): CitationIssue[] {
  const out: CitationIssue[] = [];
  const pending = new Set(state.pending);
  const excluded = new Set(state.bibExcluded);
  const ids = new Set<string>();
  const shared = new Set<string>();
  const names = new Map<string, { name: string; dictionary: boolean }>();
  for (const { id } of order) {
    if (ids.has(id)) shared.add(id);
    ids.add(id);
  }
  order.forEach((f, i) => {
    const c = state.citations[f.id];
    const at = { citationId: f.id, noteIndex: f.noteIndex, position: i + 1 };
    if (shared.has(f.id)) {
      out.push({ ...at, level: "error", code: "shared-id", message: "Birden çok alan aynı kimliği taşıyor. Belgeyi güncelleyip yeniden denetleyin." });
      return;
    }
    if (!c?.items?.length) {
      out.push({ ...at, level: "error", code: "broken", message: "Bu atfın kaydı belgede bulunamadı. Özgün belgedeki kaydı kontrol edin." });
      return;
    }
    if (pending.has(f.id)) out.push({ ...at, level: "warning", code: "pending", message: "Atıf henüz kesinleşmedi. Belgeyi güncelleyip yeniden denetleyin." });
    if (c.override) out.push({ ...at, level: "info", code: "hand-edited", message: "Atıf metni elle yazılmış hâliyle korunuyor; Künye bu atıfı güncellemiyor." });
    const text = state.edited?.[f.id];
    if (text !== undefined) out.push({ ...at, level: "warning", code: "edited-in-word", message: `Atıf Word'de elle değiştirilmiş ("${text.length > 80 ? text.slice(0, 80) + "…" : text}"). Künye bu atıfı şimdilik güncellemiyor.` });
    const own = c.override ?? text;
    if (own !== undefined && AGE.test(own)) out.push({ ...at, level: "warning", code: "age", message: `Elle yazılmış metinde "${AGE.exec(own)![0].trim()}" var. İSNAD a.g.e., a.e., a.g.m., Ibid. gibi kısaltmaları kullanmaz; aynı esere yeniden atıfta kısa künye yazılır. "Künye'nin metnine dön" kısa künyeyi koyar.` });
    const seen = new Set<string>();
    for (const r of c.items) {
      const item = state.items[r.id];
      if (!item) {
        out.push({ ...at, level: "error", code: "broken", message: `Kaynak kaydı eksik (${r.id}). Kaynağı doğrulayıp atfı yeniden bağlayın.` });
        continue;
      }
      if (!names.has(r.id)) names.set(r.id, { name: `${creatorLine(item) || "—"}, ${titleOf(item) || "(başlıksız)"}`, dictionary: isDictionary(item) });
      const { name, dictionary } = names.get(r.id)!;
      if (excluded.delete(r.id)) out.push({ ...at, level: "warning", code: "excluded", message: `Kaynakçadan çıkarılmış eser: ${name}. Bu tercih kasıtlıysa değiştirmeyin.` });
      const range = (!r.label || r.label === "page") && r.locator?.trim().match(/^(\d+)\s*[-–—]\s*(\d+)$/);
      if (range && range[1]!.length <= range[2]!.length && Number(range[1]) > Number(range[2])) {
        out.push({ ...at, level: "warning", code: "range", message: `Sayfa aralığı ters görünüyor (${r.locator}): ${name}.` });
      }
      if ((dictionary || r.dictionary) && !r.madde?.trim() && !(item.itemType === "dictionaryEntry" && item.fields.title?.trim())) {
        out.push({ ...at, level: "warning", code: "headword", message: `Madde adı yok: ${name}. Belirli bir maddeye atıf yaptıysanız adını girin.` });
      } else if (NEEDS_PLACE.has(item.itemType) && !dictionary && !r.dictionary && !hasPlace(r) && !r["suppress-author"] && !r.suffix?.trim()) {
        out.push({ ...at, level: "warning", code: "no-place", message: `Sayfa yok: ${name}. Eserin bütününe atıf yapılıyorsa böyle kalabilir.` });
      }
      if (c.items.length < 2) continue;
      const key = refKey(r);
      if (seen.has(key)) out.push({ ...at, level: "warning", code: "repeated", message: `Aynı eser aynı yerle iki kez: ${name}.` });
      seen.add(key);
    }
  });
  return out;
}
