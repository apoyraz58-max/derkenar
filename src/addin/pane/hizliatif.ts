/**
 * Hızlı atıf (W2.06): what Künye Komut offers beyond the library. Each result is a "guest":
 * known to the pane so that it can be previewed and cited, written nowhere until it is cited,
 * and then only into the document.
 */
import { articleItem, bookDisputes, bookItem, diaItem, disputeText } from "../../core/builtin.js";
import { documentOnly, looksLikeReference, originOf, sameOrigin, titleRank } from "../../core/hizliatif.js";
import { copyFinder } from "../../core/library.js";
import { SearchIndex } from "../../core/search.js";
import type { CiteRef } from "../../core/types.js";
import type { Item } from "../../core/zotero.js";
import { builtinCandidates, currentHidden } from "./builtin.js";
import { catalogHits } from "./catalog.js";
import { S, doc } from "./core.js";

export interface QuickHit {
  item: Item;
  /** Where it was found, for the row. */
  from: string;
  /** What the user must check in the record. */
  warn?: string;
  /** In the library or the document already: cited as that record. */
  known: boolean;
  place?: Partial<CiteRef>;
}

const EACH = 4;
/** Typing pause before the catalogs are asked (each search downloads a few shards). */
const PAUSE = 180;
const MAX_GUESTS = 300;

/** The same catalog record keeps one key for the session, so a second search does not make a second work. */
const guestOf = new Map<string, Item>();

function guest(id: string, make: () => Item): Item {
  const have = guestOf.get(id);
  if (have) return have;
  const item = make();
  guestOf.set(id, item);
  S.guests.set(item.key, item);
  return item;
}

/** Before a new search: old guests go. Works waiting in the basket stay; what was cited is in the document. */
function dropOldGuests(): void {
  if (guestOf.size < MAX_GUESTS) return;
  for (const [k, i] of guestOf) if (!S.basket.some((b) => b.id === i.key)) (guestOf.delete(k), S.guests.delete(i.key));
}

const onlyInDocument = () => documentOnly(doc().items, (k) => S.byKey.has(k));

/** Works cited in this document that the library does not have, matching the words. */
export function documentWorks(words: string, limit: number): Item[] {
  const list = onlyInDocument();
  if (!list.length || !words.trim()) return [];
  const index = new SearchIndex(list);
  const hits = index.search(words, limit);
  return (hits.length ? hits : index.searchLoose(words, limit)).map((x) => x.item);
}

/** `failed`: a catalog could not be read, so the hits may be incomplete. */
interface Found { q: string; hits: QuickHit[]; failed: boolean; hidden?: number }
let last: Found | null = null;
let wanted = "";
let lastFields = "";
let timer = 0;

/** The catalogs' answer for these words; null while it is on its way (then `ready` is called). */
export function catalogWorks(words: string, ready: () => void): Found | null {
  const q = words.trim();
  if (q.length < 3) return { q, hits: [], failed: false };
  // The field filter changed since: the same words give other hits.
  const fields = [...currentHidden()].join("");
  if (fields !== lastFields) (last = null), (wanted = ""), (lastFields = fields);
  if (last?.q === q) return last;
  if (wanted !== q) {
    wanted = q;
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      void find(q).catch((): Found => ({ q, hits: [], failed: true })).then((r) => {
        if (wanted !== q) return; // something else was typed meanwhile
        // An answer that failed is shown once, not kept: the next opening asks again.
        last = r;
        ready();
        if (r.failed) (last = null), (wanted = "");
      });
    }, PAUSE);
  }
  return null;
}

async function find(q: string): Promise<Found> {
  const [built, io] = await Promise.all([builtinCandidates(q, EACH, true), import("./io.js")]);
  dropOldGuests();
  const inDoc = onlyInDocument();
  const out: QuickHit[] = [];
  const add = (raw: Item, from: string, warn?: string) => {
    const known = sameOrigin(raw, S.items, inDoc) ?? io.splitExisting([raw]).already[0];
    if (known && !known.deleted) {
      if (!out.some((x) => x.item.key === known.key)) out.push({ item: known, from, known: true });
      return;
    }
    const item = guest(originOf(raw) ?? raw.key, () => io.prepared([raw])[0]!);
    out.push({ item, from, known: false, ...(warn ? { warn } : {}) });
  };
  for (const r of built.books) {
    const disputes = bookDisputes(r);
    add(bookItem(r), "kitap kataloğu", disputes.length ? `kaynaklar ayrılıyor: ${disputes.map(disputeText).join("; ")}` : r[12] === "tek" ? "tek kaynakta" : undefined);
  }
  for (const c of catalogHits(q, EACH)) add(c.item(), c.entry.catalog ?? c.catalog, c.entry.review?.length ? c.entry.review.join("; ") : c.entry.place && c.entry.ed && c.entry.date ? undefined : "basım bilgisi eksik");
  for (const r of built.articles) add(articleItem(r), "makale kataloğu", r[14] === "tek" ? "tek kaynakta" : undefined);
  for (const e of built.dia.slice(0, EACH)) add(diaItem(e), "DİA", e.r?.length ? e.r.join("; ") : undefined);
  // Stable: within a rank the catalogs' own order stays.
  out.sort((a, b) => titleRank(a.item.fields.title ?? "", q) - titleRank(b.item.fields.title ?? "", q));
  return { q, hits: out, failed: built.incomplete, hidden: built.hidden };
}

let typed: { q: string; hit: QuickHit | null } | null = null;
let typing = "";

/** A whole reference typed or pasted: read as a record; null when it is not one, undefined while the reader loads. */
export function typedReference(text: string, ready: () => void): QuickHit | null | undefined {
  const q = text.trim();
  if (!looksLikeReference(q)) return null;
  if (typed?.q === q) return typed.hit;
  if (typing !== q) {
    typing = q;
    void readReference(q).catch(() => null).then((hit) => {
      if (typing !== q) return;
      typed = { q, hit };
      ready();
    });
  }
  return undefined;
}

async function readReference(q: string): Promise<QuickHit | null> {
  const [{ parseReference }, { cut }, io] = await Promise.all([import("../../core/freetext.js"), import("../../core/handnotes.js"), import("./io.js")]);
  const r = parseReference(q);
  if (!r || !r.item.fields.title || (!r.item.creators.length && !r.item.fields.date)) return null;
  const { body, ...place } = cut(q.replace(/\.$/, ""));
  const known = io.splitExisting([r.item]).already[0] ?? copyFinder(onlyInDocument()).find(r.item);
  if (known && !known.deleted) return { item: known, from: "yazdığınız künye", known: true, place };
  // The same reference with another page is the same work.
  const item = guest(`yazılan:${body}`, () => io.prepared([r.item])[0]!);
  return { item, from: "yazdığınız künye", known: false, place, warn: `künye yazdığınız metinden okundu${r.unsure.length ? `; bakın: ${r.unsure.join(", ")}` : ""}` };
}
