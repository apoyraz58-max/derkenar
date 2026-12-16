import type { FoundCitation } from "./docstate.js";
import { LOCATOR_LABELS } from "./engine.js";
import { fold } from "./search.js";
import type { CiteRef, DocState } from "./types.js";
import { creatorLine, titleOf, yearOf } from "./zotero.js";

const labels = new Map(LOCATOR_LABELS);

export function referencePlace(r: CiteRef): string {
  const parts: string[] = [];
  const add = (label: string, value?: string) => {
    if (value?.trim()) parts.push(label + value.trim());
  };
  if (r.madde?.trim()) parts.push(`“${r.madde.trim()}”`);
  add("Kitâb ", r.kitab);
  add("", r.kitap);
  add("Bâb ", r.bab);
  add("Hadis ", r.hadisNo);
  add("Cümle ", r.cumle);
  add("Sûre ", r.sure);
  add("Âyet ", r.ayet);
  add("", r.paren);
  const page = !r.label || r.label === "page";
  if (page && r.volume?.trim() && r.locator?.trim()) parts.push(`${r.volume.trim()}/${r.locator.trim()}`);
  else {
    add("Cilt ", r.volume);
    add(page ? "s. " : (labels.get(r.label!) ?? r.label) + " ", r.locator);
  }
  return parts.join(" · ") || "Yer belirtilmemiş";
}

interface Occurrence {
  id: string;
  position: string;
  places: string[];
  search?: string;
}

export interface WorkUsage {
  key: string;
  title: string;
  details: string;
  occurrences: Occurrence[];
  search: string;
}

export function buildWorkMap(order: readonly FoundCitation[], state: DocState) {
  const works = new Map<string, WorkUsage>();
  let missing = 0;
  let inline = 0;
  for (const field of order) {
    const position = field.endnoteIndex ? `Sonnot ${field.endnoteIndex}` : field.noteIndex ? `Dipnot ${field.noteIndex}` : `Metin içi ${++inline}`;
    const refs = state.citations[field.id]?.items;
    if (!refs?.length) {
      missing++;
      continue;
    }
    const here = new Map<string, Occurrence>();
    for (const ref of refs) {
      let work = works.get(ref.id);
      if (!work) {
        const item = state.items[ref.id];
        const title = item ? titleOf(item) || "(Başlıksız)" : "Kaynak kaydı eksik";
        const details = item ? [creatorLine(item), yearOf(item), item.fields.publisher].filter(Boolean).join(" · ") : ref.id;
        work = { key: ref.id, title, details, occurrences: [], search: fold(title + " " + details) };
        works.set(ref.id, work);
      }
      let occurrence = here.get(ref.id);
      if (!occurrence) {
        occurrence = { id: field.id, position, places: [] };
        here.set(ref.id, occurrence);
        work.occurrences.push(occurrence);
      }
      const place = referencePlace(ref);
      if (!occurrence.places.includes(place)) occurrence.places.push(place);
    }
  }
  const list = [...works.values()].sort((a, b) => b.occurrences.length - a.occurrences.length);
  return { list, missing };
}

export function usageLine(row: Occurrence): string {
  return `${row.position} — ${row.places.join(" • ")}`;
}

export function filterWorks(list: WorkUsage[], query: string): WorkUsage[] {
  const terms = query.split(/\s+/).map(fold).filter(Boolean);
  if (!terms.length) return list;
  return list.flatMap(work => {
    const rest = terms.filter(t => !work.search.includes(t));
    if (!rest.length) return [work];
    const occurrences = work.occurrences.filter(row => {
      const text = row.search ??= fold(usageLine(row));
      return rest.every(t => text.includes(t));
    });
    return occurrences.length ? [{ ...work, occurrences }] : [];
  });
}
