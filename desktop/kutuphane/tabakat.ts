/** Yerel tabakat pilotu. Sayfa metni yalnız mevcut metin dizininden okunur. */
import { printedPage } from "../../src/core/pagemap.js";
import { isId } from "../../src/core/otorite/kimlik.js";
import { foldText } from "./katla.js";
import type { TextIndex, TextSource } from "./metin-dizini.js";
import type { DocumentInfo, Fis } from "./belge.js";

export interface HeadCandidate {
  page: number;
  line: number;
  heading: string;
  excerpt: string;
  source: TextSource;
}

export interface HeadResults {
  sha: string;
  hits: HeadCandidate[];
  truncated: boolean;
  emptyPages: number;
}

export type EditionResults = HeadResults & { doc: DocumentInfo };

const numberPrefix = /^\s*[(\[【]?\p{N}{1,6}[)\]】.:\-–—\s]+/u;
const key = (s: string) => foldText(s).replace(/[.-]+/g, " ").replace(/\s+/g, " ").trim();

/** Numaralı veya bağımsız kısa satır yalnızca adaydır. Düz metindeki anmaları alma. */
export function findBiographies(index: TextIndex, item: string, att: string, sha: string, aliases: readonly string[]): HeadResults {
  const state = index.state(att);
  if (!state || state.state !== "tam" || state.itemKey !== item || !sha || state.sha256 !== sha) {
    throw new Error("Güncel PDF dizini bulunamadı. PDF’yi açıp dizinlemenin bitmesini bekleyin.");
  }
  const names = [...new Set(aliases.slice(0, 4).map((n) => key(n.slice(0, 160))).filter((s) => /\p{L}/u.test(s) && s.split(" ").some((w) => w.length >= 3)))];
  if (!names.length) throw new Error("En az üç harfli bir ad girin.");
  const pages = new Set<number>();
  let truncated = false;
  for (const name of names) {
    const result = index.search(name, { attachmentKey: att, limit: 250 });
    truncated ||= result.truncated;
    for (const hit of result.hits) pages.add(hit.page);
  }
  const hits: HeadCandidate[] = [];
  scan: for (const page of [...pages].sort((a, b) => a - b)) {
    const row = index.pageText(att, page);
    if (!row) continue;
    const lines = row.text.split(/\r?\n/);
    for (const [line, raw] of lines.entries()) {
      const heading = raw.trim();
      if (!heading || heading.length > 160) continue;
      const numbered = numberPrefix.test(heading);
      const title = key(heading.replace(numberPrefix, "").replace(/\s*[(（][^()）]*\p{N}[^()）]*[)）]\s*$/u, ""));
      if (!names.some((n) => n === title || (numbered && (" " + title + " ").includes(" " + n + " ")))) continue;
      if (hits.length === 40) { truncated = true; break scan; }
      const passage = [raw];
      for (const next of lines.slice(line + 1, line + 5)) {
        if (!next.trim() || numberPrefix.test(next)) break;
        passage.push(next);
      }
      hits.push({ page, line, heading, excerpt: passage.join("\n").slice(0, 900).trim(), source: row.source });
    }
  }
  return { hits, sha, truncated, emptyPages: state.empty.length };
}

export function proposedPage(doc: DocumentInfo, page: number): string {
  return doc.pageMap.source === "identity" ? "" : printedPage(doc.pageMap, page);
}

/** Kaynak, sayfa ve pasajı aktarım öncesi taze arama sonucuyla tekrar karşılaştır. */
export function verifiedSlip(original: EditionResults, current: EditionResults, hit: HeadCandidate,
  person: string, volume: string, page: string, confirmed: boolean): Partial<Fis> {
  if (!confirmed || !isId(person, "sahis")) throw new Error("Önce şahsı ve konumu nüshadan doğrulayın.");
  const doc = current.doc;
  if (original.sha !== current.sha || doc.attachmentKey !== original.doc.attachmentKey || doc.itemKey !== original.doc.itemKey ||
      doc.volume !== original.doc.volume || proposedPage(doc, hit.page) !== proposedPage(original.doc, hit.page) ||
      !current.hits.some((h) => h.page === hit.page && h.line === hit.line && h.excerpt === hit.excerpt && h.source === hit.source)) {
    throw new Error("Nüsha, konum veya metin değişti. Yeniden arayın.");
  }
  if (!page.trim() || page.length > 40 || volume.length > 40 || (!volume.trim() && doc.volume)) {
    throw new Error("Basılı sayfayı ve varsa cildi kontrol edin.");
  }
  return { itemKey: doc.itemKey, attachmentKey: doc.attachmentKey, physicalPage: hit.page,
    page: page.trim(), volume: volume.trim(), quote: hit.excerpt, tags: [person, "Tabakat"],
    comment: "Madde başı ve konum araştırmacı tarafından doğrulandı. Pasaj başlangıcı" + (hit.source === "ocr" ? " (OCR)." : ".") };
}

export interface LocalEdition {
  itemKey: string;
  attachmentKey: string;
  label: string;
}

/** Liste yalnız açık komutta gelir. Dosya yolu ve sayfa metni dışarı verilmez. */
export function localEditions(lib: import("./servis.js").LibraryService, filter: string) {
  const words = key(filter).split(" ").filter(Boolean);
  const editions: LocalEdition[] = [];
  const rows = lib.store.db.prepare(`SELECT r.key AS itemKey, m.title, m.creator, m.year,
      a.value ->> '$.key' AS attachmentKey, a.value ->> '$.fileName' AS fileName
    FROM item_meta m JOIN records r ON r.rowid=m.rowid, json_each(r.data, '$.attachments') a
    WHERE m.deleted=0 AND m.files>0 AND a.value ->> '$.kind'='file'
      AND lower(a.value ->> '$.fileName') LIKE '%.pdf' ORDER BY m.title, r.key`);
  for (const row of rows.iterate()) {
    const label = [row.creator, row.title, row.year, row.fileName].filter(Boolean).join(" · ");
    const text = key(label);
    if (!words.every((word) => text.includes(word))) continue;
    if (editions.length === 60) return { editions, more: true };
    editions.push({ label, itemKey: String(row.itemKey), attachmentKey: String(row.attachmentKey) });
  }
  return { editions, more: false };
}
