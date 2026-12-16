/**
 * Künye Connector: bir web sayfasının künyesini sayfanın kendi yapılandırılmış üstverisinden
 * çıkarır. Saf ve ağsızdır: tarayıcı eklentisi sayfadan küçük bir anlık görüntü alır
 * (`PageSnapshot`), künye burada kurulur; DOI/ISBN çözümü ve mükerrer denetimi masaüstünde yapılır.
 *
 * Okunan kaynaklar (öncelik sırasıyla):
 *  1. Highwire Press `citation_*` etiketleri (DergiPark, OJS, yayıncılar, DSpace),
 *  2. Dublin Core `DC.*` / `dc.*` / `DCTERMS.*`,
 *  3. schema.org JSON-LD (ScholarlyArticle, Article, Book, Chapter, Thesis),
 *  4. COinS (`span.Z3988`, kütüphane katalogları),
 *  5. PRISM ve Open Graph (yalnız eksik alan için; tek başına "düşük" güven).
 *
 * Sayfada olmayan bilgi uydurulmaz: alan ancak sayfada yazıyorsa doldurulur ve her alanın
 * kaynağı `evidence`'ta tutulur. DİA maddesi sayfada üstveri taşımaz; adresinden tanınır ve
 * künye yerleşik DİA kataloğundan alınır (`diaSlug`).
 */
import { cleanDoi, cleanIsbn, splitName } from "./importers.js";
import { type Creator, type Item, emptyItem, newKey, now } from "./zotero.js";

export interface PageMeta {
  name?: string;
  property?: string;
  content: string;
}

/** Tarayıcı eklentisinin sayfadan aldığı anlık görüntü (yalnız bunlar; sayfa metni alınmaz). */
export interface PageSnapshot {
  url: string;
  title: string;
  metas: PageMeta[];
  /** `<script type="application/ld+json">` içerikleri. */
  jsonld: string[];
  /** COinS `title` öznitelikleri. */
  coins: string[];
  /** `<html lang>`. */
  lang?: string;
}

export type Confidence = "yuksek" | "orta" | "dusuk";

export interface Candidate {
  item: Item;
  /** Alan → hangi üstveriden geldiği ("citation_title", "JSON-LD", "COinS" …). */
  evidence: Record<string, string>;
  confidence: Confidence;
  doi?: string;
  isbn?: string[];
  /** Sayfanın bildirdiği PDF (yalnız http/https, sayfa adresine göre çözülmüş). İndirilmez. */
  pdfUrl?: string;
  /** DİA maddesi: islamansiklopedisi.org.tr/<slug>. */
  diaSlug?: string;
}

type Fields = Record<string, string>;
interface Draft {
  type?: string;
  fields: Fields;
  authors: string[];
  editors: string[];
  keywords: string[];
  isbn: string[];
  pdf?: string;
  ev: Record<string, string>;
}

const blank = (): Draft => ({ fields: {}, authors: [], editors: [], keywords: [], isbn: [], ev: {} });
const clean = (s: string | undefined): string => (s ?? "").replace(/\s+/g, " ").trim();

function httpUrl(raw: string | undefined, base: string): string | undefined {
  if (!raw) return undefined;
  try {
    const u = new URL(raw.trim(), base);
    return u.protocol === "https:" || u.protocol === "http:" ? u.href : undefined;
  } catch {
    return undefined;
  }
}

/** "2022-06-30", "2022/06/30", "30.06.2022", "2022" → ISO biçim; tanınmazsa yalnız yıl. */
export function normalizeDate(raw: string): string {
  const s = clean(raw);
  let m = /^(\d{4})[-/.](\d{1,2})(?:[-/.](\d{1,2}))?/.exec(s);
  if (m) return [m[1], m[2]!.padStart(2, "0"), ...(m[3] ? [m[3].padStart(2, "0")] : [])].join("-");
  m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(s);
  if (m) return `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  m = /\b(1\d{3}|20\d{2})\b/.exec(s);
  return m ? m[1]! : "";
}

function set(d: Draft, field: string, value: string | undefined, from: string): void {
  const v = clean(value);
  if (!v || d.fields[field]) return;
  d.fields[field] = v;
  d.ev[field] = from;
}

function metaValue(m: PageMeta): [string, string] | null {
  const key = (m.name ?? m.property ?? "").trim();
  return key ? [key, m.content] : null;
}

// ---------------------------------------------------------------- Highwire, DC, PRISM, OG

function fromMetas(metas: readonly PageMeta[], base: string): Draft {
  const d = blank();
  const all = metas.map(metaValue).filter((x): x is [string, string] => x !== null);
  const get = (k: string) => all.filter(([n]) => n.toLowerCase() === k.toLowerCase()).map(([, v]) => v);
  const one = (k: string) => get(k).find((v) => clean(v));

  // 1. Highwire
  set(d, "title", one("citation_title"), "citation_title");
  for (const a of get("citation_author")) if (clean(a)) d.authors.push(clean(a));
  if (d.authors.length) d.ev.creators = "citation_author";
  set(d, "publicationTitle", one("citation_journal_title"), "citation_journal_title");
  set(d, "journalAbbreviation", one("citation_journal_abbrev"), "citation_journal_abbrev");
  set(d, "bookTitle", one("citation_inbook_title") ?? one("citation_book_title"), "citation_inbook_title");
  set(d, "proceedingsTitle", one("citation_conference_title"), "citation_conference_title");
  set(d, "university", one("citation_dissertation_institution"), "citation_dissertation_institution");
  set(d, "publisher", one("citation_publisher"), "citation_publisher");
  set(d, "volume", one("citation_volume"), "citation_volume");
  set(d, "issue", one("citation_issue"), "citation_issue");
  const fp = clean(one("citation_firstpage"));
  const lp = clean(one("citation_lastpage"));
  if (fp) set(d, "pages", lp && lp !== fp ? `${fp}-${lp}` : fp, "citation_firstpage");
  const date = one("citation_publication_date") ?? one("citation_date") ?? one("citation_online_date") ?? one("citation_year");
  if (date) set(d, "date", normalizeDate(date), "citation_publication_date");
  set(d, "DOI", cleanDoi(one("citation_doi") ?? "") ?? undefined, "citation_doi");
  set(d, "ISSN", [...new Set(get("citation_issn").map(clean).filter(Boolean))].join(", "), "citation_issn");
  for (const i of get("citation_isbn")) {
    const c = cleanIsbn(i);
    if (c) d.isbn.push(c);
  }
  set(d, "language", one("citation_language"), "citation_language");
  set(d, "abstractNote", one("citation_abstract"), "citation_abstract");
  for (const k of get("citation_keywords")) d.keywords.push(...k.split(/[;,]/).map(clean).filter(Boolean));
  d.pdf = httpUrl(one("citation_pdf_url"), base);
  if (d.fields.university) d.type = "thesis";
  else if (d.fields.proceedingsTitle) d.type = "conferencePaper";
  else if (d.fields.bookTitle) d.type = "bookSection";
  else if (d.fields.publicationTitle) d.type = "journalArticle";
  else if (d.isbn.length && d.fields.title) d.type = "book";

  // 2. Dublin Core (DC.x, dc.x, DCTERMS.x)
  const dc = (k: string) => one(`DC.${k}`) ?? one(`dc.${k}`) ?? one(`DCTERMS.${k}`) ?? one(`dcterms.${k}`);
  const dcAll = (k: string) => [...get(`DC.${k}`), ...get(`dc.${k}`), ...get(`DCTERMS.${k}`), ...get(`dcterms.${k}`)];
  set(d, "title", dc("Title") ?? dc("title"), "DC.Title");
  if (!d.authors.length) {
    for (const a of [...dcAll("Creator.PersonalName"), ...dcAll("Creator"), ...dcAll("creator")]) if (clean(a)) d.authors.push(clean(a));
    if (d.authors.length) d.ev.creators = "DC.Creator";
  }
  set(d, "publicationTitle", d.type === undefined || d.type === "journalArticle" ? dc("Source") ?? dc("source") : undefined, "DC.Source");
  set(d, "issue", dc("Source.Issue"), "DC.Source.Issue");
  set(d, "volume", dc("Source.Volume"), "DC.Source.Volume");
  set(d, "pages", dc("Identifier.pageNumber"), "DC.Identifier.pageNumber");
  set(d, "ISSN", dc("Source.ISSN"), "DC.Source.ISSN");
  set(d, "DOI", cleanDoi(dc("Identifier.DOI") ?? "") ?? undefined, "DC.Identifier.DOI");
  set(d, "publisher", dc("Publisher") ?? dc("publisher"), "DC.Publisher");
  const dcDate = dc("Date.issued") ?? dc("issued") ?? dc("Date") ?? dc("date");
  if (dcDate) set(d, "date", normalizeDate(dcDate), "DC.Date");
  const dcLang = dc("Language") ?? dc("language");
  if (dcLang) set(d, "language", dcLang.split(/\s/)[0], "DC.Language");
  for (const id of [...dcAll("Identifier"), ...dcAll("identifier")]) {
    const doi = /doi/i.test(id) || /^10\./.test(id.trim()) ? cleanDoi(id) : null;
    if (doi) set(d, "DOI", doi, "DC.Identifier");
    else if (/isbn/i.test(id) || /^(97[89])?[\d-]{9,}[\dXx]$/.test(id.trim())) {
      const c = cleanIsbn(id);
      if (c) d.isbn.push(c);
    }
  }
  if (!d.type && d.fields.publicationTitle) d.type = "journalArticle";

  // 5. PRISM, Open Graph: only what is still missing.
  set(d, "publicationTitle", one("prism.publicationName"), "prism.publicationName");
  set(d, "volume", one("prism.volume"), "prism.volume");
  set(d, "issue", one("prism.number"), "prism.number");
  set(d, "DOI", cleanDoi(one("prism.doi") ?? "") ?? undefined, "prism.doi");
  for (const i of [...get("books:isbn"), ...get("book:isbn")]) {
    const c = cleanIsbn(i);
    if (c) d.isbn.push(c);
  }
  return d;
}

// ---------------------------------------------------------------- JSON-LD

const LD_TYPES: Record<string, string> = {
  ScholarlyArticle: "journalArticle",
  Article: "journalArticle",
  NewsArticle: "newspaperArticle",
  Book: "book",
  Chapter: "bookSection",
  Thesis: "thesis",
};

function ldNodes(raw: string): Record<string, unknown>[] {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return [];
  }
  const out: Record<string, unknown>[] = [];
  const walk = (x: unknown) => {
    if (Array.isArray(x)) x.forEach(walk);
    else if (x && typeof x === "object") {
      const o = x as Record<string, unknown>;
      if (o["@graph"]) walk(o["@graph"]);
      const t = ([] as unknown[]).concat(o["@type"] ?? []).map(String);
      if (t.some((y) => y in LD_TYPES)) out.push(o);
    }
  };
  walk(data);
  return out;
}

const ldText = (v: unknown): string => {
  if (typeof v === "string" || typeof v === "number") return String(v);
  if (Array.isArray(v)) return ldText(v[0]);
  if (v && typeof v === "object") return ldText((v as Record<string, unknown>).name ?? (v as Record<string, unknown>)["@value"]);
  return "";
};
const ldList = (v: unknown): unknown[] => (Array.isArray(v) ? v : v === undefined || v === null ? [] : [v]);

function fromJsonLd(node: Record<string, unknown>): Draft {
  const d = blank();
  const t = ([] as unknown[]).concat(node["@type"] ?? []).map(String).find((y) => y in LD_TYPES)!;
  d.type = LD_TYPES[t];
  set(d, "title", ldText(node.headline ?? node.name), "JSON-LD");
  for (const a of ldList(node.author)) {
    const o = a as Record<string, unknown>;
    const n = typeof a === "string" ? a : o && (o.familyName ? `${ldText(o.familyName)}, ${ldText(o.givenName)}` : ldText(o.name));
    if (clean(n)) d.authors.push(clean(n));
  }
  for (const a of ldList(node.editor)) if (clean(ldText(a))) d.editors.push(clean(ldText(a)));
  if (d.authors.length) d.ev.creators = "JSON-LD";
  // isPartOf zinciri: sayı → cilt → süreli yayın, ya da kitap.
  let part = node.isPartOf as Record<string, unknown> | undefined;
  for (let depth = 0; part && typeof part === "object" && depth < 4; depth++) {
    const pt = ldText(part["@type"]);
    if (/Book/.test(pt)) set(d, "bookTitle", ldText(part.name), "JSON-LD");
    if (/Issue/.test(pt)) set(d, "issue", ldText(part.issueNumber), "JSON-LD");
    if (/Volume/.test(pt)) set(d, "volume", ldText(part.volumeNumber), "JSON-LD");
    if (/Periodical/.test(pt)) {
      set(d, "publicationTitle", ldText(part.name), "JSON-LD");
      set(d, "ISSN", ldText(part.issn), "JSON-LD");
    }
    part = part.isPartOf as Record<string, unknown> | undefined;
  }
  const sp = ldText(node.pageStart);
  const ep = ldText(node.pageEnd);
  set(d, "pages", ldText(node.pagination) || (sp && ep && ep !== sp ? `${sp}-${ep}` : sp), "JSON-LD");
  const date = ldText(node.datePublished ?? node.dateCreated ?? node.copyrightYear);
  if (date) set(d, "date", normalizeDate(date), "JSON-LD");
  set(d, "publisher", ldText(node.publisher), "JSON-LD");
  set(d, "language", ldText(node.inLanguage), "JSON-LD");
  set(d, "numberOfPages", ldText(node.numberOfPages), "JSON-LD");
  set(d, "edition", ldText(node.bookEdition), "JSON-LD");
  for (const i of ldList(node.isbn)) {
    const c = cleanIsbn(ldText(i));
    if (c) d.isbn.push(c);
  }
  for (const id of ldList(node.identifier).concat(ldList(node.sameAs), ldList(node["@id"]))) {
    const s = ldText(id) || (id && typeof id === "object" ? ldText((id as Record<string, unknown>).value) : "");
    const doi = /doi/i.test(s) || /^10\./.test(s) ? cleanDoi(s) : null;
    if (doi) set(d, "DOI", doi, "JSON-LD");
  }
  if (d.type === "journalArticle" && !d.fields.publicationTitle) d.type = d.isbn.length ? "book" : "webpage";
  return d;
}

// ---------------------------------------------------------------- COinS

function fromCoins(title: string): Draft | null {
  let p: URLSearchParams;
  try {
    p = new URLSearchParams(title.replace(/&amp;/g, "&"));
  } catch {
    return null;
  }
  const d = blank();
  const g = (k: string) => p.get(`rft.${k}`) ?? undefined;
  const genre = (g("genre") ?? "").toLowerCase();
  const fmt = p.get("rft_val_fmt") ?? "";
  set(d, "title", g("atitle") ?? g("btitle") ?? g("title"), "COinS");
  if (g("atitle") && g("jtitle")) set(d, "publicationTitle", g("jtitle"), "COinS");
  if (g("atitle") && g("btitle")) set(d, "bookTitle", g("btitle"), "COinS");
  d.type = genre === "article" || /journal/.test(fmt) ? "journalArticle" : genre === "bookitem" ? "bookSection" : genre === "book" || /book/.test(fmt) ? "book" : genre === "dissertation" ? "thesis" : undefined;
  if (d.type === "journalArticle" && !d.fields.publicationTitle) set(d, "publicationTitle", g("jtitle") ?? g("title"), "COinS");
  for (const a of p.getAll("rft.au")) if (clean(a)) d.authors.push(clean(a));
  if (!d.authors.length && g("aulast")) d.authors.push(clean(`${g("aulast")}, ${g("aufirst") ?? ""}`).replace(/,\s*$/, ""));
  if (d.authors.length) d.ev.creators = "COinS";
  set(d, "volume", g("volume"), "COinS");
  set(d, "issue", g("issue"), "COinS");
  const sp = g("spage");
  const ep = g("epage");
  set(d, "pages", g("pages") ?? (sp && ep && ep !== sp ? `${sp}-${ep}` : sp), "COinS");
  if (g("date")) set(d, "date", normalizeDate(g("date")!), "COinS");
  set(d, "publisher", g("pub"), "COinS");
  set(d, "place", g("place"), "COinS");
  set(d, "ISSN", g("issn"), "COinS");
  for (const i of p.getAll("rft.isbn")) {
    const c = cleanIsbn(i);
    if (c) d.isbn.push(c);
  }
  for (const id of p.getAll("rft_id")) {
    const doi = /doi/i.test(id) ? cleanDoi(decodeURIComponent(id)) : null;
    if (doi) set(d, "DOI", doi, "COinS");
  }
  return d.fields.title ? d : null;
}

// ---------------------------------------------------------------- birleştirme

function merge(into: Draft, from: Draft): void {
  for (const [k, v] of Object.entries(from.fields)) set(into, k, v, from.ev[k] ?? "");
  if (!into.authors.length && from.authors.length) {
    into.authors = from.authors;
    into.ev.creators = from.ev.creators ?? "";
  }
  if (!into.editors.length) into.editors = from.editors;
  into.isbn.push(...from.isbn);
  if (!into.keywords.length) into.keywords = from.keywords;
  into.type ??= from.type;
  into.pdf ??= from.pdf;
}

function creator(name: string, creatorType: string): Creator {
  return { creatorType, ...splitName(name) };
}

function toCandidate(d: Draft, url: string): Candidate | null {
  const title = d.fields.title;
  if (!title) return null;
  const isbn = [...new Set(d.isbn)];
  const type = d.type ?? (isbn.length ? "book" : "webpage");
  const item = emptyItem(type, "connector");
  const allowed = new Set(FIELDS[type] ?? FIELDS.webpage);
  for (const [k, v] of Object.entries(d.fields)) if (allowed.has(k)) item.fields[k] = v;
  if (isbn.length && allowed.has("ISBN")) item.fields.ISBN = isbn.join(", ");
  // Türünde DOI alanı olmayan kayıtta DOI "Ekstra"ya yazılır (dış kütüphanelerin kuralı).
  if (d.fields.DOI && !allowed.has("DOI")) item.fields.extra = `DOI: ${d.fields.DOI}`;
  item.fields.url = url;
  item.fields.accessDate = now().slice(0, 10);
  item.creators = [...d.authors.map((a) => creator(a, "author")), ...d.editors.map((a) => creator(a, "editor"))];
  item.tags = [...new Set(d.keywords)].slice(0, 30).map((tag) => ({ tag, type: 1 }));
  if (d.pdf) item.attachments = [{ key: newKey(), kind: "link", title: "PDF (sayfanın bildirdiği)", url: d.pdf, dateAdded: now() }];
  const f = item.fields;
  const strong = Boolean(d.fields.DOI || isbn.length);
  const full = Boolean(item.creators.length && f.date && (f.publicationTitle || f.bookTitle || f.publisher || f.university));
  const confidence: Confidence = strong || full ? "yuksek" : item.creators.length || f.date ? "orta" : "dusuk";
  return { item, evidence: { ...d.ev }, confidence, ...(d.fields.DOI ? { doi: d.fields.DOI } : {}), ...(isbn.length ? { isbn } : {}), ...(d.pdf ? { pdfUrl: d.pdf } : {}) };
}

/** Kayıt türüne göre yazılan alanlar (Zotero alan adları; türde olmayan alan atılır). */
const FIELDS: Record<string, string[]> = {
  journalArticle: ["title", "publicationTitle", "journalAbbreviation", "volume", "issue", "pages", "date", "DOI", "ISSN", "language", "abstractNote", "url", "accessDate"],
  bookSection: ["title", "bookTitle", "publisher", "place", "volume", "pages", "date", "ISBN", "DOI", "language", "abstractNote", "edition", "url", "accessDate"],
  book: ["title", "publisher", "place", "date", "ISBN", "numberOfPages", "edition", "volume", "language", "abstractNote", "url", "accessDate"],
  thesis: ["title", "university", "place", "date", "numberOfPages", "language", "abstractNote", "url", "accessDate"],
  conferencePaper: ["title", "proceedingsTitle", "publisher", "place", "pages", "date", "DOI", "ISBN", "language", "abstractNote", "url", "accessDate"],
  newspaperArticle: ["title", "publicationTitle", "date", "pages", "language", "abstractNote", "url", "accessDate"],
  webpage: ["title", "websiteTitle", "date", "language", "abstractNote", "url", "accessDate"],
};

const DIA_HOST = /^(?:www\.)?islamansiklopedisi\.org\.tr$/i;

/** DİA madde adresinden madde kısa adı ("gazzali"); başka adres için null. */
export function diaSlug(url: string): string | null {
  try {
    const u = new URL(url);
    if (!DIA_HOST.test(u.hostname)) return null;
    const slug = decodeURIComponent(u.pathname.replace(/^\/+|\/+$/g, ""));
    return /^[a-z0-9-]+$/.test(slug) ? slug : null;
  } catch {
    return null;
  }
}

/**
 * Sayfanın künye adayları: sayfanın kendi künyesi (varsa) önce, ardından sayfadaki başka
 * kayıtlar (ör. katalog sonuç listesindeki COinS'ler). Hiçbir üstveri yoksa boş liste döner;
 * yalnız sayfa başlığından künye kurulmaz.
 */
export function extractCandidates(snap: PageSnapshot): Candidate[] {
  const slug = diaSlug(snap.url);
  if (slug) {
    const item = emptyItem("encyclopediaArticle", "connector");
    item.fields.title = clean(snap.title.replace(/\s*-\s*TDV İslâm Ansiklopedisi\s*$/i, ""));
    item.fields.url = snap.url;
    return [{ item, evidence: { title: "sayfa başlığı" }, confidence: "dusuk", diaSlug: slug }];
  }
  const main = fromMetas(snap.metas, snap.url);
  const lds = snap.jsonld.flatMap(ldNodes).map(fromJsonLd);
  if (lds[0]) merge(main, lds[0]);
  const coins = snap.coins.map(fromCoins).filter((x): x is Draft => x !== null);
  const out: Candidate[] = [];
  if (main.fields.title) {
    if (coins.length === 1) merge(main, coins[0]!);
    const c = toCandidate(main, snap.url);
    if (c) out.push(c);
  }
  const extra = main.fields.title && coins.length === 1 ? [] : coins;
  for (const d of extra) {
    const c = toCandidate(d, snap.url);
    if (c) out.push(c);
  }
  for (const d of lds.slice(1)) {
    const c = toCandidate(d, snap.url);
    if (c && !out.some((o) => o.item.fields.title === c.item.fields.title)) out.push(c);
  }
  // Open Graph tek başına: yalnız başka hiçbir şey yokken ve "düşük" güvenle.
  if (!out.length) {
    const og = snap.metas.find((m) => m.property === "og:title")?.content;
    const t = og ? clean(og) : "";
    if (t && /article|book/i.test(snap.metas.find((m) => m.property === "og:type")?.content ?? "")) {
      const d = blank();
      set(d, "title", t, "og:title");
      const c = toCandidate(d, snap.url);
      if (c) out.push({ ...c, confidence: "dusuk" });
    }
  }
  return out;
}
