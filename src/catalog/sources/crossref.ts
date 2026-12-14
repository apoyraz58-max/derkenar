import { createWriteStream } from "node:fs";
import { link, unlink } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { setTimeout } from "node:timers/promises";
import { turkeyPlace, type Attribution, type Claim, type PartInput, type RecordInput } from "../model.js";
import { lines } from "./files.js";
import { isAllCaps } from "../../core/isnad.js";
import { isnadName } from "../../core/isnadstyle.js";

const API = "https://api.crossref.org";
const BOOK_TYPES = ["book", "monograph", "edited-book", "reference-book"];
const PART_TYPES = ["book-chapter", "book-section", "book-part"];
// The works route does not allow selecting isbn-type, language or edition-number, so whole records are kept.
const KEEP = ["DOI", "type", "title", "subtitle", "publisher", "publisher-location", "language", "ISBN", "isbn-type",
  "issued", "published-print", "published-online", "author", "editor", "translator", "edition-number", "URL", "member",
  "page", "container-title"] as const;
type Fetch = typeof fetch;

interface CrossrefName { given?: string; family?: string; name?: string; sequence?: string }
interface CrossrefWork {
  DOI: string; type: string; member?: string; title?: string[]; subtitle?: string[]; publisher?: string;
  "publisher-location"?: string; language?: string; "isbn-type"?: { value: string; type: string }[]; ISBN?: string[];
  issued?: { "date-parts"?: (number | null)[][] }; "published-print"?: { "date-parts"?: (number | null)[][] };
  "published-online"?: { "date-parts"?: (number | null)[][] };
  author?: CrossrefName[]; editor?: CrossrefName[]; translator?: CrossrefName[]; "edition-number"?: string;
  page?: string; "container-title"?: string[];
}

async function getJson(url: string, fetchFn: Fetch) {
  for (let attempt = 0; ; attempt++) {
    const response = await fetchFn(url, { signal: AbortSignal.timeout(120_000),
      headers: { Accept: "application/json", "User-Agent": "Kunye-Catalog/0.1" } }).catch(() => undefined);
    if (response?.ok) return response.json() as Promise<{ message: Record<string, unknown> }>;
    await response?.body?.cancel();
    if (attempt === 4) throw new Error(`Crossref yanıt vermedi (${response?.status ?? "ağ hatası"}): ${url}`);
    await setTimeout(2000 * 2 ** attempt);
  }
}

/**
 * Collects the book-level works of Crossref members whose registered location
 * is Türkiye into a JSONL snapshot. Member location only selects candidates;
 * it is not treated as evidence of the place of publication.
 */
export async function collectCrossref(file: string, options: { limit?: number; delayMs?: number; members?: string[]; parts?: boolean } = {}, fetchFn: Fetch = fetch) {
  const types = options.parts ? PART_TYPES : BOOK_TYPES;
  if (!file.endsWith(".jsonl")) throw new Error("Crossref anlık görüntüsü için .jsonl uzantısı kullanın.");
  const members: { id: string; name: string }[] = [];
  if (options.members) members.push(...options.members.map(id => ({ id, name: id })));
  else {
    for (let cursor = "*"; cursor;) {
      const page = await getJson(`${API}/members?rows=1000&cursor=${encodeURIComponent(cursor)}`, fetchFn);
      const items = (page.message.items ?? []) as { id: number; "primary-name": string; location?: string; "counts-type"?: { all?: Record<string, number> } }[];
      for (const m of items) {
        const count = types.reduce((sum, t) => sum + (m["counts-type"]?.all?.[t] ?? 0), 0);
        if (/t[uü]rk/i.test(m.location ?? "") && count > 0) members.push({ id: String(m.id), name: m["primary-name"] });
      }
      cursor = items.length ? String(page.message["next-cursor"] ?? "") : "";
    }
  }
  const temp = `${file}.${randomUUID()}.part`;
  const out = createWriteStream(temp, { flags: "wx" });
  const write = (text: string) => new Promise<void>((resolve, reject) => out.write(text, e => e ? reject(e) : resolve()));
  let written = 0;
  try {
    outer: for (const member of members) {
      const filter = types.map(t => `type:${t}`).join(",");
      for (let cursor = "*"; cursor;) {
        const page = await getJson(`${API}/members/${member.id}/works?rows=1000&filter=${filter}&cursor=${encodeURIComponent(cursor)}`, fetchFn);
        const items = (page.message.items ?? []) as CrossrefWork[];
        for (const item of items) {
          if (written === options.limit) break outer;
          const kept = Object.fromEntries(KEEP.filter(k => k in item).map(k => [k, item[k as keyof CrossrefWork]]));
          await write(`${JSON.stringify({ ...kept, member: member.id })}\n`);
          written++;
        }
        cursor = items.length ? String(page.message["next-cursor"] ?? "") : "";
        if (options.delayMs) await setTimeout(options.delayMs);
      }
    }
    await new Promise<void>((resolve, reject) => out.end((e?: Error | null) => e ? reject(e) : resolve()));
    await link(temp, file);
    return { members: members.length, written };
  } finally {
    out.destroy();
    await unlink(temp).catch(() => undefined);
  }
}

const year = (date?: { "date-parts"?: (number | null)[][] }) => {
  const y = date?.["date-parts"]?.[0]?.[0];
  return typeof y === "number" && y > 1400 && y < 2100 ? String(y) : "";
};

/**
 * Book-level contributors. A Crossref book with editors and four or more "authors" is an edited volume whose
 * chapter authors were deposited on the book; İSNAD cites such a book by its editors, so those authors are kept
 * as contributors ("contributor": evidence, not cited).
 */
function bookNames(work: CrossrefWork): Attribution[] {
  const chapterAuthors = (work.editor?.length ?? 0) > 0 && (work.author?.length ?? 0) >= 4;
  return [...names(work.author, chapterAuthors ? "contributor" : "author", "author"), ...names(work.editor, "editor", "editor"),
    ...names(work.translator, "translator", "translator")];
}

// Some members deposit names in capitals ("FİLİZ KİBAR"). İSNAD writes them in title case. A capital only Turkish
// uses (Ç, Ğ, Ş, İ; not Ö or Ü, which German shares) shows Turkish capitals, so a bare "I" is "ı"; a bare "I" without
// that evidence ("ISIK": Işık or Isık?) is left as deposited.
export function personCase(family: string, given: string): [string, string] {
  const full = `${given} ${family}`;
  if (!isAllCaps(full) || (/I/.test(full) && !/[ÇĞŞİ]/.test(full))) return [family, given];
  return [isnadName(family), given && isnadName(given)];
}

function names(list: CrossrefName[] | undefined, role: "author" | "editor" | "translator" | "contributor", path: string): Attribution[] {
  const sorted = [...(list ?? [])].map((n, i) => ({ n, i }))
    .sort((a, b) => Number(b.n.sequence === "first") - Number(a.n.sequence === "first") || a.i - b.i);
  return sorted.flatMap(({ n, i }): Attribution[] => {
    if (n.family?.trim()) {
      const [family, given] = personCase(n.family.trim(), n.given?.trim() ?? "");
      return [{ creator: { creatorType: role, lastName: family, ...(given ? { firstName: given } : {}) },
        path: `${path}[${i}]`, kind: "person" }];
    }
    const name = (n.name ?? n.given ?? "").trim();
    return name ? [{ creator: { creatorType: role, name }, path: `${path}[${i}]`, kind: "organization" }] : [];
  });
}

/**
 * Publisher and place. Some members write the imprint into the publisher field ("Ankara: Pegem Akademi Yayıncılık"):
 * a leading Türkiye place before a colon is the place, the rest the publisher. A web address is not a publisher.
 */
export function publisherClaims(work: Pick<CrossrefWork, "publisher" | "publisher-location">): Claim[] {
  let publisher = work.publisher?.trim() ?? "";
  const location = work["publisher-location"]?.trim() ?? "";
  if (/^https?:\/\//i.test(publisher)) publisher = "";
  const imprint = /^([^:]{3,30}?)\s*:\s*(\S.*)$/u.exec(publisher);
  if (imprint && turkeyPlace(imprint[1]!)) {
    const place = location || imprint[1]!.replace(/^\p{Ll}/u, c => c.toLocaleUpperCase("tr"));
    return [{ field: "publisher", value: imprint[2]!, path: "publisher" },
      { field: "place", value: place, path: location ? "publisher-location" : "publisher" }];
  }
  return [{ field: "publisher", value: publisher, path: "publisher" }, { field: "place", value: location, path: "publisher-location" }];
}

/** Reads a Crossref JSONL snapshot; a print and an electronic ISBN become separate carriers, as in KBART. */
export async function* crossrefFile(file: string): AsyncGenerator<RecordInput> {
  let lineNumber = 0;
  for await (const raw of lines(file)) {
    lineNumber++;
    if (!raw.trim()) continue;
    let work: CrossrefWork;
    try { work = JSON.parse(raw) as CrossrefWork; } catch { throw new Error(`Crossref ${lineNumber}. satır geçersiz JSON.`); }
    if (!work.DOI || !BOOK_TYPES.includes(work.type)) continue;
    const doi = work.DOI.toLowerCase();
    const url = `https://doi.org/${work.DOI}`;
    const title = [work.title?.[0]?.trim(), work.subtitle?.[0]?.trim()].filter(Boolean).join(": ");
    const common: Claim[] = [
      { field: "title", value: title, path: work.subtitle?.[0] ? "title[0]+subtitle[0]" : "title[0]" },
      ...publisherClaims(work),
      { field: "language", value: work.language ?? "", path: "language" },
      { field: "edition", value: /^\d+$/.test(work["edition-number"] ?? "") ? work["edition-number"]! : "", path: "edition-number" },
      { field: "url", value: url, path: "DOI" },
    ];
    const creators = bookNames(work);
    const typed = (work["isbn-type"] ?? []).filter(i => i.value);
    const print = typed.filter(i => i.type === "print");
    const online = typed.filter(i => i.type === "electronic");
    const carriers = [
      ...print.map(i => ({ key: "print", isbn: i.value, format: "Basılı", date: year(work["published-print"]) || year(work.issued) })),
      ...online.map(i => ({ key: "online", isbn: i.value, format: "Elektronik", date: year(work["published-online"]) || year(work.issued) })),
    ];
    if (!carriers.length) {
      const isbn = work.ISBN?.length === 1 ? work.ISBN[0]! : "";
      yield { id: doi, url, raw, creators, fields: [...common, { field: "DOI", value: doi, path: "DOI" },
        { field: "ISBN", value: isbn, path: "ISBN[0]" }, { field: "date", value: year(work["published-print"]) || year(work.issued), path: "issued" }] };
      continue;
    }
    for (const c of carriers) {
      // One DOI can describe both carriers; keep it as work-level evidence to avoid a false merge.
      const doiField: Claim = { field: carriers.length === 1 ? "DOI" : "workDOI", value: doi, path: "DOI" };
      yield { id: carriers.length === 1 ? doi : `${doi}:${c.key}:${c.isbn}`, url, raw, creators, fields: [...common, doiField,
        { field: "ISBN", value: c.isbn, path: `isbn-type[${c.key}]` }, { field: "format", value: c.format, path: `isbn-type[${c.key}]` },
        { field: "date", value: c.date, path: c.key === "print" ? "published-print" : "published-online" }] };
    }
  }
}

/** Reads a Crossref JSONL snapshot of book chapters into parts linked by the book's ISBNs. */
export async function* crossrefParts(file: string): AsyncGenerator<PartInput> {
  let lineNumber = 0;
  for await (const raw of lines(file)) {
    lineNumber++;
    if (!raw.trim()) continue;
    let work: CrossrefWork;
    try { work = JSON.parse(raw) as CrossrefWork; } catch { throw new Error(`Crossref ${lineNumber}. satır geçersiz JSON.`); }
    const title = [work.title?.[0]?.trim(), work.subtitle?.[0]?.trim()].filter(Boolean).join(": ");
    if (!work.DOI || !PART_TYPES.includes(work.type) || !title) continue;
    const creators = [...names(work.author, "author", "author"), ...names(work.editor, "editor", "editor"),
      ...names(work.translator, "translator", "translator")].map(a => a.creator);
    yield { doi: work.DOI, title, creators, pages: work.page?.trim() ?? "", containerTitle: work["container-title"]?.[0]?.trim() ?? "",
      containerIsbns: [...(work["isbn-type"] ?? []).map(i => i.value), ...(work.ISBN ?? [])], url: `https://doi.org/${work.DOI}`, raw };
  }
}
