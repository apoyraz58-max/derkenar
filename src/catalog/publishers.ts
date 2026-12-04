/**
 * Theology publishers of Türkiye: who they are, whether an open catalog already
 * covers them, and how to find the books no open catalog lists.
 *
 * 1. Publishers are clustered from the theology editions of the catalog (the
 *    selected publisher field; spelling variants are joined with samePublisher).
 * 2. Each publisher's ISBN block is inferred from its own ISBNs: ISBNs that share
 *    their first nine digits are one group, the group's longest common prefix is
 *    the block. A block where more than a tenth of the held ISBNs name another
 *    publisher is marked shared and is not probed.
 * 3. Catalog status comes from evidence only: Crossref membership with book DOIs
 *    (open, CC0 metadata), and how many of the publisher's theology editions the
 *    open library catalogs (K10plus, DNB) and ISAM already hold.
 * 4. Publishers without an open catalog are found by their ISBN blocks: K10plus
 *    accepts a truncated ISBN (pica.isb=978605326*), so one query harvests a
 *    block; numbers missing from a block are probed one by one in Open Library,
 *    which is used only as a pointer (its records are not archived).
 */
import { createRequire } from "node:module";
import { foldText } from "../core/isnadstyle.js";
import { isTheologyCode, samePublisher } from "./model.js";
import { loadRanges, registrantPrefix, type Ranges } from "./isbnranges.js";

const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as typeof import("node:sqlite");

/** ISBN-13 check digit for the first twelve digits. */
export function isbn13Check(first12: string): string {
  let sum = 0;
  for (let i = 0; i < 12; i++) sum += Number(first12[i]) * (i % 2 ? 3 : 1);
  return String((10 - (sum % 10)) % 10);
}

const lcp = (values: readonly string[]) => {
  let prefix = values[0] ?? "";
  for (const v of values) while (!v.startsWith(prefix)) prefix = prefix.slice(0, -1);
  return prefix;
};

/** Registration groups the ISBN Agency assigns to Türkiye. */
export const TURKISH_GROUPS = ["978605", "978625", "978975", "9789944"];

export interface IsbnBlock {
  /** Truncation prefix (8–11 digits, 978/979 included). */
  prefix: string;
  /** The publisher's ISBNs under the prefix. */
  known: number;
  /** Lowest and highest publication number seen under the prefix. */
  min: number;
  max: number;
}

/**
 * Infers ISBN blocks from one publisher's ISBN-13s. With the ISBN Agency's range
 * file the block is the registrant prefix itself, exact even for a single ISBN.
 * Without it, ISBNs are grouped by their first nine digits and a group of two or
 * more gives its longest common prefix, capped at eleven digits.
 */
export function inferBlocks(isbns: readonly string[], ranges: Ranges | null = null): IsbnBlock[] {
  const groups = new Map<string, string[]>();
  for (const isbn of new Set(isbns)) {
    if (!/^97[89]\d{10}$/.test(isbn)) continue;
    const key = ranges ? registrantPrefix(isbn, ranges) : isbn.slice(0, 9);
    if (!key) continue;
    groups.set(key, [...groups.get(key) ?? [], isbn]);
  }
  const blocks: IsbnBlock[] = [];
  for (const [key, group] of groups) {
    if (!ranges && group.length < 2) continue;
    const prefix = ranges ? key : lcp(group).slice(0, 11);
    const numbers = group.map(i => Number(i.slice(prefix.length, 12)));
    blocks.push({ prefix, known: group.length, min: Math.min(...numbers), max: Math.max(...numbers) });
  }
  return blocks.sort((a, b) => a.prefix.localeCompare(b.prefix));
}

/**
 * ISBNs worth probing in a block: first the numbers just after the highest one
 * seen (newer books), then the gaps between known numbers from the top down.
 * Known ISBNs are skipped; every candidate carries its check digit.
 */
export function blockCandidates(block: IsbnBlock, known: ReadonlySet<string>, margin = 20, limit = 200): string[] {
  const width = 12 - block.prefix.length;
  const top = 10 ** width - 1;
  const isbn = (n: number) => { const first12 = block.prefix + String(n).padStart(width, "0"); return first12 + isbn13Check(first12); };
  const out: string[] = [];
  const push = (n: number) => { const v = isbn(n); if (!known.has(v) && out.length < limit) out.push(v); };
  for (let n = block.max + 1; n <= Math.min(top, block.max + margin); n++) push(n);
  for (let n = block.max - 1; n >= block.min && out.length < limit; n--) push(n);
  return out;
}

export type CatalogStatus = "crossref" | "blok-dolu" | "onek-taramasi" | "blok-paylasimli" | "isbn-yok";

/** Numbers between the lowest and highest ISBN seen in unshared blocks that the catalog does not hold. */
export function missingInBlocks(blocks: readonly (IsbnBlock & { shared?: boolean })[]): { span: number; known: number; missing: number } {
  let span = 0, known = 0;
  for (const b of blocks) if (!b.shared) { span += b.max - b.min + 1; known += b.known; }
  return { span, known, missing: Math.max(0, span - known) };
}

/**
 * The evidence-based route for a publisher. Crossref book DOIs mean the publisher
 * deposits open metadata. Otherwise the ISBN blocks tell how complete the open
 * catalogs are: a block whose seen range is at least 80% held needs no scan.
 */
export function catalogStatus(p: { crossrefBooks: number; blocks: readonly (IsbnBlock & { shared?: boolean })[] }): CatalogStatus {
  if (p.crossrefBooks > 0) return "crossref";
  const { span, known } = missingInBlocks(p.blocks);
  if (!span) return p.blocks.length ? "blok-paylasimli" : "isbn-yok";
  return known / span >= 0.8 ? "blok-dolu" : "onek-taramasi";
}

export interface PublisherRow {
  name: string; variants: string[]; theology: number; isbn: number;
  sources: Record<string, number>; blocks: (IsbnBlock & { shared: boolean })[];
  crossref?: { id: number; name: string; books: number }; status?: CatalogStatus;
}

/** Clusters the theology editions of a catalog by publisher (step 1–2 of the module comment). */
export function theologyPublishers(dbFile: string, ranges: Ranges | null = loadRanges()): PublisherRow[] {
  const db = new DatabaseSync(dbFile, { readOnly: true } as never);
  const theology = new Set<number>();
  for (const r of db.prepare(`SELECT r.edition_id AS e, c.value AS v FROM claims c JOIN raw_records r ON r.id=c.raw_id
    WHERE c.field='subject' AND r.edition_id IS NOT NULL`).all() as { e: number; v: string }[]) if (isTheologyCode(r.v)) theology.add(r.e);
  const publisher = new Map<number, string>();
  for (const r of db.prepare(`SELECT f.edition_id AS e, c.value AS v FROM edition_fields f JOIN claims c ON c.id=f.claim_id
    WHERE f.field='publisher'`).all() as { e: number; v: string }[]) publisher.set(r.e, r.v.trim());
  const isbnOf = new Map<number, string>();
  for (const r of db.prepare("SELECT edition_id AS e, value AS v FROM identifiers WHERE scheme='ISBN'").all() as { e: number; v: string }[])
    isbnOf.set(r.e, r.v);
  const sourcesOf = new Map<number, string[]>();
  for (const r of db.prepare(`SELECT edition_id AS e, group_concat(DISTINCT source) AS s FROM raw_records
    WHERE edition_id IS NOT NULL GROUP BY edition_id`).all() as { e: number; s: string }[]) sourcesOf.set(r.e, r.s.split(","));

  type Cluster = { head: string; names: Map<string, number>; editions: number[] };
  const clusters: Cluster[] = [];
  const byName = new Map<string, Cluster>();
  for (const e of theology) {
    const name = publisher.get(e);
    if (!name) continue;
    let cluster = byName.get(name);
    if (!cluster) {
      cluster = clusters.find(c => foldText(c.head).length > 2 && samePublisher(c.head, name));
      if (!cluster) clusters.push(cluster = { head: name, names: new Map(), editions: [] });
      byName.set(name, cluster);
    }
    cluster.names.set(name, (cluster.names.get(name) ?? 0) + 1);
    cluster.editions.push(e);
  }

  const inBlock = db.prepare(`SELECT i.value AS isbn, c.value AS publisher FROM identifiers i
    JOIN edition_fields f ON f.edition_id=i.edition_id AND f.field='publisher' JOIN claims c ON c.id=f.claim_id
    WHERE i.scheme='ISBN' AND i.value >= ? AND i.value < ?`);
  const rows = clusters.map(c => {
    const names = [...c.names].sort((a, b) => b[1] - a[1]).map(([n]) => n);
    const isbns = c.editions.map(e => isbnOf.get(e)).filter((v): v is string => !!v);
    const sources: Record<string, number> = {};
    for (const e of c.editions) for (const s of sourcesOf.get(e) ?? []) sources[s] = (sources[s] ?? 0) + 1;
    // Only Türkiye's registration groups: a foreign group on a Turkish publisher is a co-publication or a typing error.
    const blocks = inferBlocks(isbns.filter(i => TURKISH_GROUPS.some(g => i.startsWith(g))), ranges).map(b => {
      // Another publisher's ISBN inside the block's seen range means the prefix is shared (imprints, co-publications, errors).
      const width = 12 - b.prefix.length;
      const from = b.prefix + String(b.min).padStart(width, "0"), to = b.prefix + String(b.max + 1).padStart(width, "0");
      const held = inBlock.all(from, to) as { isbn: string; publisher: string }[];
      // A stray foreign ISBN (a cataloguing error, a co-publication) does not make a block shared; more than a tenth does.
      const foreign = held.filter(r => !names.some(n => samePublisher(n, r.publisher))).length;
      const shared = foreign > held.length / 10;
      // "known" counts every ISBN the catalog holds in the seen range, not only theology: the gap is what no source has yet.
      return { ...b, known: new Set(held.map(r => r.isbn)).size, shared };
    });
    return { name: names[0]!, variants: names, theology: c.editions.length, isbn: isbns.length, sources, blocks };
  });
  db.close();
  return rows.sort((a, b) => b.theology - a.theology);
}

type Fetch = typeof fetch;
const UA = { "User-Agent": "Derkenar-Catalog/0.1", Accept: "application/json" };
const pause = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Crossref member whose name matches the publisher, with its book-type DOI count (one request). */
export async function crossrefMember(name: string, fetchFn: Fetch = fetch): Promise<PublisherRow["crossref"] | null> {
  // Crossref's member search needs the letters as written ("İşleri", not "isleri").
  const query = name.replace(/\([^)]*\)/g, " ").replace(/[^\p{L}\p{N} ]+/gu, " ").replace(/\s+/g, " ").trim();
  const response = await fetchFn(`https://api.crossref.org/members?rows=5&query=${encodeURIComponent(query)}`, { headers: UA, signal: AbortSignal.timeout(30_000) });
  if (!response.ok) throw new Error(`Crossref üye araması HTTP ${response.status}`);
  const items = ((await response.json()) as { message: { items: { id: number; "primary-name": string; names?: string[];
    "counts-type"?: { all?: Record<string, number> } }[] } }).message.items;
  const hit = items.find(m => [m["primary-name"], ...m.names ?? []].some(n => samePublisher(n, name)));
  if (!hit) return null;
  const all = hit["counts-type"]?.all ?? {};
  const books = ["book", "monograph", "edited-book", "reference-book", "book-set", "book-series"].reduce((s, t) => s + (all[t] ?? 0), 0);
  return { id: hit.id, name: hit["primary-name"], books };
}

/** Adds Crossref membership and the catalog route to the first `limit` publishers, one request a second. */
export async function classifyPublishers(rows: PublisherRow[], options: { crossref?: number; cache?: Record<string, PublisherRow["crossref"] | null> } = {},
  fetchFn: Fetch = fetch) {
  const cache = options.cache ?? {};
  for (const [i, row] of rows.entries()) {
    if (i < (options.crossref ?? 0) && !(row.name in cache)) {
      // A failed request is not cached as "no member": it is asked again on the next run.
      const member = await crossrefMember(row.name, fetchFn).catch(() => undefined);
      if (member !== undefined) cache[row.name] = member;
      await pause(1000);
    }
    row.crossref = cache[row.name] ?? undefined;
    row.status = catalogStatus({ crossrefBooks: row.crossref?.books ?? 0, blocks: row.blocks });
  }
  return cache;
}

/** K10plus CQL queries for the blocks, a few dozen prefixes per query. */
export function blockQueries(rows: readonly PublisherRow[], perQuery = 25): string[] {
  const prefixes = [...new Set(rows.flatMap(r => r.blocks.map(b => b.prefix)))].sort();
  // A prefix inside a shorter one adds nothing to a truncated search.
  const kept = prefixes.filter(p => !prefixes.some(q => q !== p && p.startsWith(q)));
  const queries: string[] = [];
  for (let i = 0; i < kept.length; i += perQuery) queries.push(kept.slice(i, i + perQuery).map(p => `pica.isb=${p}*`).join(" or "));
  return queries;
}

export interface Lead { isbn: string; publisher: string; prefix: string; url: string; title?: string; checked: string }

/**
 * Probes block candidates in Open Library, one request a second. A hit is a lead
 * (the ISBN exists); its record is not archived — the künye must come from an
 * archivable source (K10plus, DNB, ISAM) or the user-approved publisher.
 */
export async function probeBlocks(rows: readonly PublisherRow[], known: ReadonlySet<string>, options: { limit: number; margin?: number },
  onLead: (lead: Lead) => void, fetchFn: Fetch = fetch, onMiss: (isbn: string) => void = () => undefined) {
  let probed = 0, found = 0;
  for (const row of rows) for (const block of row.blocks) {
    if (block.shared) continue;
    for (const isbn of blockCandidates(block, known, options.margin)) {
      if (probed >= options.limit) return { probed, found };
      probed++;
      const response = await fetchFn(`https://openlibrary.org/isbn/${isbn}.json`, { headers: UA, redirect: "follow", signal: AbortSignal.timeout(30_000) })
        .catch(() => undefined);
      if (response?.ok) {
        const body = await response.json().catch(() => ({})) as { title?: string };
        found++;
        onLead({ isbn, publisher: row.name, prefix: block.prefix, url: `https://openlibrary.org/isbn/${isbn}`, title: body.title, checked: new Date().toISOString().slice(0, 10) });
      } else {
        await response?.body?.cancel();
        // Only a definite "not found" is remembered; a network error is tried again next time.
        if (response?.status === 404) onMiss(isbn);
      }
      await pause(1000);
    }
  }
  return { probed, found };
}
