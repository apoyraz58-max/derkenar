import { appendFile, readFile, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { setTimeout } from "node:timers/promises";
import type { Creator } from "../../core/zotero.js";
import { type Attribution, type Claim, type RecordInput } from "../model.js";
import { lines } from "./files.js";

/**
 * ISAM Kütüphanesi (Yordam). Collected with the user's approval (2 December 2026), only bibliographic fields from the
 * public result lists, one request per robots.txt Crawl-delay (300 s). A list card carries the title/responsibility
 * statement, the main heading, the imprint, the physical description, the shelf classification and (as the cover
 * image's alt text) the ISBN; no record page is requested.
 */
export const ISAM_BASE = "https://katalog.isam.org.tr";
export const ISAM_DELAY_MS = 300_000;
/** Books (tür 0100) classed under 2xx, "Din" (religion and theology). */
export const ISAM_THEOLOGY = ['kunyeAnaTurKN_str:"0100"', 'kunyeSiniflamaHarf_str:"2"'];

/**
 * Islamic law shelved under law (3xx, e.g. "347.22 ERT.İ", İslam ceza hukuku) rather than 297.5. Counted as theology
 * only when the title names Islamic law (user decision, 6 December 2026); the shelf class alone does not.
 */
export const ISLAMIC_LAW_TITLE = /(?<![\p{L}])(?:[iİ]sl[aâ]m[îi]?\s+(?:ceza\s+|aile\s+|miras\s+|anayasa\s+|devletler\s+|usul\s+|borçlar\s+|eşya\s+|ticaret\s+|kamu\s+|özel\s+)?hukuk|fık(?:ıh|h)|fikh|fiqh|şer['ʿ’]?[iî](?:at|a)?(?![\p{L}])|şeriat|shari['ʿ’]?a|islamic\s+(?:law|jurisprudence)|mecelle|fetva|fetâvâ|fetava|muamelat|muâmelât|vakıf\s+hukuk)/iu;

/** ISAM's shelf class (first character) and language narrowing of the book filter. */
// ISAM's own Islam-specific numbers on the social-science shelf: a 3xx number ending in the 297 (Islam) extension,
// e.g. 320.297 İslam siyaseti, 330.297 İslam iktisadı, 332.8297 İslami bankacılık, 396.297 İslam'da kadın; and
// 347.22, where the library shelves fıkıh (often titles like "Edebü'l-kadı" with no keyword). Religious sciences
// shelved outside 2xx count as well (user decision, 12 December 2026: "din bilimleri de ilahiyatın altında"):
// 181.2 İslam felsefesi (Fârâbî, İbn Sînâ, İbn Rüşd …) and 377.8 din eğitimi with its country extensions
// (377.8956 Türkiye: imam-hatip liseleri, medreseler, din dersleri).
export const ISAM_ISLAMIC_CLASS = /^(?:(?:3\d\d\.\d*297|347\.22)(?![\d])|181\.2|377\.8)/;

export function isamFilters(lang?: string, shelf = "2"): readonly string[] {
  if (!/^\d$/.test(shelf)) throw new Error(`Geçersiz ISAM sınıfı: ${shelf}`);
  const base = shelf === "2" ? ISAM_THEOLOGY : [ISAM_THEOLOGY[0]!, `kunyeSiniflamaHarf_str:"${shelf}"`];
  if (!lang) return base;
  // "-tur,-ota" leaves those languages out, so the rest is collected without fetching finished languages again.
  const codes = lang.split(",");
  if (codes.length > 1 && !codes.every(c => c.startsWith("-"))) throw new Error(`Birden çok dil yalnız dışlama olarak verilebilir: ${lang}`);
  for (const c of codes) if (!/^-?[a-z0-9]{2,5}$/.test(c)) throw new Error(`Geçersiz ISAM dil kodu: ${lang}`);
  return [...base, ...codes.map(c => c.startsWith("-") ? `-qDil_strs:"${c.slice(1)}"` : `qDil_strs:"${c}"`)];
}

/** Cards read before this version cut the statement at its first apostrophe; they are collected again. */
export const ISAM_CARD_VERSION = 2;

export interface IsamCard {
  v?: number; query: string; page: number; recordId: string; demirbas: string;
  statement: string; heading: string; imprint: string; physical: string; isbn: string; classification: string;
}

type Fetch = typeof fetch;

const unescape = (s: string) => s
  .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&([a-z]+);/gi, (m, name: string) => ({ amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'", nbsp: " ", ouml: "ö", Ouml: "Ö",
    uuml: "ü", Uuml: "Ü", ccedil: "ç", Ccedil: "Ç", acirc: "â", Acirc: "Â", icirc: "î", Icirc: "Î", ucirc: "û", Ucirc: "Û",
    lsquo: "‘", rsquo: "’", ldquo: "“", rdquo: "”", ndash: "–", mdash: "—", hellip: "…", laquo: "«", raquo: "»",
    aacute: "á", agrave: "à", auml: "ä", Auml: "Ä", eacute: "é", Eacute: "É", egrave: "è", ecirc: "ê", euml: "ë", iuml: "ï",
    iacute: "í", oacute: "ó", ocirc: "ô", uacute: "ú", ntilde: "ñ", szlig: "ß", lrm: "", rlm: "" } as Record<string, string>)[name] ?? m);
const text = (s: string) => unescape(s.replace(/<[^>]+>/g, " ")).replace(/\s+/g, " ").trim();

/** The result cards of one Yordam list page. */
export function isamCards(html: string, query: string, page: number): IsamCard[] {
  const cards: IsamCard[] = [];
  const starts = [...html.matchAll(/<div class='card mb-3 kutu[^']*'([^>]*)>/g)];
  starts.forEach((m, i) => {
    const attrs = m[1]!;
    const body = html.slice(m.index!, starts[i + 1]?.index ?? html.length);
    // The value ends at its own quote: titles carry apostrophes ("Atatürk'ün", "es-Sefaratü'l-İslamiyye").
    const attr = (name: string) => unescape(new RegExp(`${name}=(?:"([^"]*)"|'([^']*)')`).exec(attrs)?.slice(1).find(v => v !== undefined) ?? "").trim();
    const middle = /<div class='orta[^']*'[^>]*>([\s\S]*?)<!--orta-->/.exec(body)?.[1] ?? "";
    const heading = /<!--<div class=''>([\s\S]*?)<\/div>-->/.exec(middle)?.[1] ?? "";
    const imprintBlock = /<div class=''>((?:(?!<div)[\s\S])*?)<br\/>([\s\S]*?)<\/div>/.exec(middle.replace(/<!--[\s\S]*?-->/g, ""));
    const alt = /<img [^>]*alt='([^']*)'/.exec(body)?.[1] ?? "";
    const footer = (label: string) => text(new RegExp(`<span>${label}</span>\\s*<b>([\\s\\S]*?)</b>`).exec(body)?.[1] ?? "");
    const card: IsamCard = {
      v: ISAM_CARD_VERSION, query, page, recordId: attr("data-recordid"), demirbas: attr("data-demirbas") || footer("Demirbaş"),
      statement: attr("data-eseradi"), heading: text(heading),
      imprint: text(imprintBlock?.[1] ?? ""), physical: text(imprintBlock?.[2] ?? ""),
      isbn: /^[0-9Xx-]{10,17}$/.test(alt.trim()) ? alt.trim() : "", classification: footer("Sınıflama yer bilgisi"),
    };
    if (card.demirbas && card.statement) cards.push(card);
  });
  return cards;
}

export function isamListUrl(filters: readonly string[], page: number, perPage = 50, words = "*"): string {
  const fq = filters.map(f => `&fq[]=${encodeURIComponent(f)}`).join("");
  return `${ISAM_BASE}/?p=1&dil=0&q=${words === "*" ? "*" : encodeURIComponent(words)}${fq}&gorunum=liste&adet=${perPage}&sno=${page}`;
}

/** Total hits on a list page ("Bulunan : 84.160 Adet"). */
export function isamTotal(html: string): number | null {
  const m = /Bulunan[\s\S]{0,200}?([\d.]+)\s*(?:<[^>]*>\s*)*Adet/.exec(html);
  return m ? Number(m[1]!.replace(/\./g, "")) : null;
}

/**
 * Appends the cards of the next list pages to a JSONL file and stops after `pages` requests. Resumes after the highest
 * page already in the file. The time of the last request is kept beside the file, so separate runs keep the delay too.
 */
export async function collectIsam(file: string, options: { pages: number; filters?: readonly string[]; delayMs?: number; perPage?: number; words?: string } , fetchFn: Fetch = fetch) {
  if (!file.endsWith(".jsonl")) throw new Error("ISAM anlık görüntüsü için .jsonl uzantısı kullanın.");
  const filters = options.filters ?? ISAM_THEOLOGY;
  const words = options.words?.trim() || "*";
  // A word search is its own resumable query: its cards carry the words in front of the filters.
  const query = (words === "*" ? [] : [`q=${words}`]).concat(filters).join(" AND ");
  const delay = options.delayMs ?? ISAM_DELAY_MS;
  const stamp = `${file}.son-istek`;
  let last = 0;
  if (existsSync(file)) for await (const line of lines(file)) {
    if (!line.trim()) continue;
    const card = JSON.parse(line) as IsamCard;
    if (card.query === query && card.v === ISAM_CARD_VERSION) last = Math.max(last, card.page);
  }
  let total: number | null = null;
  let written = 0;
  let page = last;
  for (let n = 0; n < options.pages; n++) {
    page++;
    const previous = existsSync(stamp) ? Number(await readFile(stamp, "utf8")) || 0 : 0;
    const wait = previous + delay - Date.now();
    if (wait > 0) await setTimeout(wait);
    await writeFile(stamp, String(Date.now()));
    const response = await fetchFn(isamListUrl(filters, page, options.perPage, words), {
      signal: AbortSignal.timeout(120_000), headers: { "User-Agent": "Derkenar-Catalog/0.1 (ISAM izinli kunye aktarimi)" } });
    if (!response.ok) throw new Error(`ISAM yanıt vermedi (${response.status}), sayfa ${page}.`);
    const html = await response.text();
    total ??= isamTotal(html);
    const cards = isamCards(html, query, page);
    if (!cards.length) { page--; break; }
    await appendFile(file, cards.map(c => `${JSON.stringify(c)}\n`).join(""));
    written += cards.length;
  }
  return { query, total, lastPage: page, written };
}

// ---------------------------------------------------------------- reading the snapshot

// Role phrases of the statement of responsibility, mapped to the roles the MARC reader uses (İSNAD keeps "haz.",
// "thk." and "nşr." apart from "ed."). Clauses that join two roles ("der. ve çev.", "haz.drl. çev.", "tercüme ve
// şerheden") or name an uncertain one ("red.", "tashih") are not guessed.
const ROLE: [RegExp, string][] = [
  [/^(?:çev(?:iren|irenler|iri)?\.?|terc[üe]me(?:\s+eden)?|terc\.|trc\.|mütercim(?:i|ler)?|türkçesi|türkçeleştiren|\p{L}+(?:ca|ce|ça|çe)dan\s+çeviren|\p{L}+(?:dan|den)\s+çeviren|translated by|trans\.)\s*:?\s+/iu, "translator"],
  [/^(?:tahk[iî]k(?:\s+eden)?|tahk\.|thk\.|muhakkik)\s*:?\s+/iu, "muhakkik"],
  [/^(?:(?:eseri\s+)?neşreden|naşir|nâşir|ne?şr\.)\s*:?\s+/iu, "nasir"],
  [/^(?:sadeleştiren|sad\.|sdl\.)\s*:?\s+/iu, "sadelestiren"],
  [/^(?:yay\.\s*lar|yayı[nm]a\s+hazırlayan(?:lar)?|baskıya\s+hazırlayan(?:lar)?|(?:(?:yay|bask?)\.\s*)?haz(?:ırlayan|ırlayanlar|\.\s*lar|\.)?)\s*:?\s+/iu, "hazirlayan"],
  [/^(?:ed(?:itör|itörler|it\.|\.|s\.)?|editor|edited by|derleyen|der\.)\s*:?\s+/iu, "editor"],
  // Foreign-language cards: "herausgegeben von", "general editor", "traduit par", "übersetzt von", Arabic "ta'rîb"
  // (translation into Arabic). Series, associate and consulting editors are not editors of the book; a phrase that
  // goes on with a second role ("translated and annotated by") is not guessed.
  [/^(?:editors|general\s+editors?|volume\s+editors?|herausgegeben(?:\s+von)?|herausgeber|hrsg\.)\s*:?\s+(?!(?:and|und|et|ve|&)\s)/iu, "editor"],
  [/^(?:translated|translations?\s+by|translation|translators?|traduction(?:\s+(?:française\s+)?(?:de|par))?|traduit(?:\s+par)?|übersetzt\s+von|übersetzung|übersetzer|ta['ʿ’]r[iî]b)\s*:?\s+(?!(?:and|und|et|ve|&)\s)/iu, "translator"],
];
// Arabic-text cards: "dirâse ve tahkîk" (study and critical edition), "tashih ve tahkik", "hakkakahu ve allaka aleyh"
// (he edited and annotated it) name the muhakkik; "i'dâd" (li'n-neşr) is the preparer; English "prepared by" and
// "compiled by" too. "tertib", "cem'", "tashih" alone and "işraf" are left out: they do not name one İSNAD role.
ROLE.push(
  [/^(?:dir[aâ]se\s+ve\s+tahk[iî]k|tash[iî]h\s+ve\s+tahk[iî]k|ha(?:kk|k)akah[uü]\s+ve\s+all?[ae]ka\s+aleyh[iî]?)\s*:?\s+/iu, "muhakkik"],
  [/^(?:i['ʿ’]?d[aâ]d(?:\s+li['ʿ’]?n-ne[şs]r)?|prepared\s+by)\s*:?\s+(?!(?:and|und|et|ve|&)\s)/iu, "hazirlayan"],
  [/^compiled\s+by\s*:?\s+(?!(?:and|und|et|ve|&)\s)/iu, "editor"],
);
const UNSURE = /^(?:\S+\s+(?:ve|and|und|et)\s+\S+|haz\.\s*drl\.|red\.|tashih|redaksiyon)/iu;

const namesOf = (s: string) => s.replace(/\[[^\]]*\]?|\.\.\.|…/g, " ").split(/\s*(?:,|\b(?:ve|and|und)\b|&)\s*/)
  .map(n => n.replace(/\bvd\.?$/g, "").trim())
  // A name has a capital letter: "metin", "geniş izah", "tahkik" are role words left over from "X, metin, notlar ve çev.: Y".
  // Five words at most, or twelve for a classical name with its nasab ("Ali b. Hasen b. Ali b. Abdilhamid el-Halebi el-Eseri").
  .filter(n => /^\p{L}[\p{L}.'’\- ]{2,}$/u.test(n) && n.split(/\s+/).length <= (/\s(?:b\.|bin|ibn|bt\.)\s/u.test(n) ? 12 : 5) && /\p{Lu}/u.test(n));

/**
 * The clauses of the statement of responsibility: "A, B; trc.: C" and "A, tercüme eden: C" alike. A clause that starts
 * with a role phrase gives that role; the leading clause without one names the authors.
 */
function statementRoles(statement: string): { role: string; name: string }[] {
  const responsibility = statement.split(" / ").slice(1).join(" / ");
  const clauses = responsibility.split(/\s*;\s*/).flatMap(part => part.split(/\s*,\s*(?=(?:[\p{L}.]+\s+){0,3}[\p{L}.]+\s*:)/u));
  const out: { role: string; name: string }[] = [];
  clauses.forEach((clause, i) => {
    if (UNSURE.test(clause) && !ROLE.some(([re]) => re.test(clause))) return;
    const hit = ROLE.find(([re]) => re.test(clause));
    if (hit) { for (const name of namesOf(clause.replace(hit[0], ""))) out.push({ role: hit[1], name }); return; }
    if (i === 0 && !clause.includes(":")) for (const name of namesOf(clause)) out.push({ role: "author", name });
  });
  return out;
}

// Heading dates: "1913-1998", "ö. 1932", "1366/1946", "40/661", "820/1417 ?", "870/1466'dan sonra".
const HEADING_DATE = /(?:^|,)\s*(?:(?:ö|d)\.\s*)?(?:[hHmM]\.\s*)?\d{1,4}(?:\s*[-/–]\s*(?:[hHmM]\.\s*)?\d{0,4})*(?:['’](?:dan|den|tan|ten)\s+(?:sonra|önce))?\s*\??\.?$/u;

const personName = (heading: string): Omit<Creator, "creatorType"> => {
  // Parenthesised qualifiers are epithets or see-also forms, not part of the name: "(Rifai)", "(Hacı)", "(Akyavaş, A. Ragıp)".
  let name = heading;
  for (let prev = ""; prev !== name;) { prev = name; name = name.replace(/\s*,?\s*\([^()]*\)/g, ""); }
  const comma = name.indexOf(",");
  if (comma > 0) {
    const lastName = name.slice(0, comma).trim();
    let firstName = name.slice(comma + 1).replace(HEADING_DATE, "").trim();
    // "Tirmizî, Ebû Îsâ Muhammed b. Îsâ b. Sevre et-Tirmizî": the nisba of the entry word repeated with its article at
    // the end of the given names. Other headings ("Nevevî, Ebû Zekeriyyâ Yahyâ b. Şeref b. Mürî") omit it, so it is dropped.
    const tail = firstName.match(/\s+\p{L}{1,2}-(\S+)$/u);
    if (tail && tail[1]!.toLocaleLowerCase("tr") === lastName.toLocaleLowerCase("tr")) firstName = firstName.slice(0, tail.index).trim();
    return { lastName, firstName };
  }
  const parts = name.trim().split(/\s+/);
  return parts.length > 1 ? { lastName: parts.pop()!, firstName: parts.join(" ") } : { name: name.trim() };
};

// A bracketed segment that ends with a meeting's number/year/place, "(VI. : 2009 : Bursa)" or "(2007 : Çorum)".
const MEETING = /\s*\[[^\[\]]*\([^()]*\b\d{4}\b[^()]*\)?\s*\]/gu;

/**
 * The imprint date as İSNAD writes it. A Gregorian and a Hijri year that ISAM separates with a space only
 * ("2022 1443", "1343 1925") are joined with a slash when they are the same year in the two calendars (±1); other
 * pairs ("1993 1996", the Rumi/Hijri "1339 1341") stay as written. An ISBN typed into the date slot
 * ("978-625-6123-52-6") is no date and is dropped; spaces around an explicit "/" or "-" are removed.
 */
export function isamDate(value: string): string {
  if (/^97[89][-\d]{10,14}$/.test(value.replace(/\s/g, ""))) return "";
  // Spaces around an explicit separator are typing, not data: "2021/ 1442", "1964 - 1965".
  const spaced = /^(\d{3,4})\s*([/-])\s*(\d{3,4})$/.exec(value.trim());
  if (spaced) return `${spaced[1]}${spaced[2]}${spaced[3]}`;
  const pair = /^(\d{4})\s+(\d{4})$/.exec(value.trim());
  if (!pair) return value;
  const [a, b] = [Number(pair[1]), Number(pair[2])];
  const [g, h] = a > b ? [a, b] : [b, a];
  return Math.abs(g - (h * 0.970229 + 621.5643)) <= 1 ? `${pair[1]}/${pair[2]}` : value;
}

export function isamRecord(card: IsamCard, raw: string): RecordInput {
  // Yordam escapes some fields twice ("&amp;ldquo;"), so a stored card can still hold "&ldquo;" or "&eacute;".
  card = { ...card, statement: unescape(card.statement), heading: unescape(card.heading), imprint: unescape(card.imprint) };
  const fields: Claim[] = [];
  const add = (field: string, value: string, path: string) => { if (value?.trim()) fields.push({ field, value: value.trim(), path }); };
  // Cataloguers add the meeting heading in brackets: "XI. Kur'an Sempozyumu [Kur'an Sempozyumu (XI: 2008: Samsun)]".
  // It is the meeting's name (MARC 111), not part of the title proper.
  let title = card.statement.split(" / ")[0]!;
  for (const m of title.match(MEETING) ?? []) {
    add("meetingName", m.replace(/^\s*\[|\]\s*$/g, "").split(/\s+=\s+/)[0]!.replace(/\s+:\s+/g, " : ").trim(), "data-eseradi (toplantı adı)");
    title = title.replace(m, " ");
  }
  add("title", title.replace(/\s+/g, " ").replace(/\s+:\s+/g, ": ").replace(/[\s.:;/]+$/, ""), "data-eseradi (başlık)");
  // "İstanbul : İletişim Yayınları, 2004" — several places or publishers are joined by " ; ".
  // "[t.y.]" (tarih yok) marks a missing date; it is not part of the publisher.
  const imprint = /^(.*?)\s*,\s*(\[t\.\s*y\.\]|\[?[\d?]{3,4}[^,]*?)$/.exec(card.imprint);
  const head = imprint ? imprint[1]! : card.imprint;
  const date = imprint && !/^\[t/.test(imprint[2]!) ? imprint[2]! : "";
  const groups = head.split(/\s+;\s+/).map(g => g.split(/\s+:\s+/));
  add("place", groups[0]?.length === 2 ? groups[0][0]! : "", "künye (yayın yeri)");
  const publishers = groups.filter(g => g.length === 2).map(g => g[1]!).join(" ; ");
  add("publisher", publishers, "künye (yayınevi)");
  for (const g of groups.slice(1)) if (g.length === 2) add("otherPlaces", g[0]!, "künye (yayın yeri)");
  add("date", isamDate(date), "künye (yayın tarihi)");
  // "240 s.", "[22], 486 s.", "618, 10 s.": the main pagination is the largest unbracketed number of the group.
  // "2. c. (349 s.)", "[1. c.] (547 s.)", "1-3. c. (1104 s.)": one volume (or a run) of a set. Bound-with forms
  // ("3. c'de 5. c.") and parts ("2. c. 2. kısım") are left alone.
  const vol = /^\[?(\d+(?:-\d+)?)\.\s*c\.\]?\s*(?=\(|;|$)/.exec(card.physical);
  add("volume", vol?.[1] ?? "", "fiziksel tanım (cilt)");
  const physical = vol ? card.physical.slice(vol[0].length) : card.physical;
  const pages = /^([^;]*?)\s*s\./.exec(physical)?.[1]?.replace(/\[[^\]]*\]/g, "").match(/\d+/g)?.map(Number) ?? [];
  add("numPages", pages.length ? String(Math.max(...pages)) : "", "fiziksel tanım");
  add("ISBN", card.isbn, "kapak görseli alt metni");
  add("subject", card.classification ? `isam:${card.classification}` : "", "Sınıflama yer bilgisi");
  if (/^3\d\d/.test(card.classification) && ISLAMIC_LAW_TITLE.test(title))
    add("subject", `isam-islam-hukuku:${card.classification}`, "Sınıflama yer bilgisi (hukuk) ve başlıkta İslam hukuku");
  if (ISAM_ISLAMIC_CLASS.test(card.classification))
    add("subject", `isam-islam-sinif:${card.classification}`, "Sınıflama yer bilgisi (İslam'a özgü numara: .297 eki, 347.22, 181.2 ya da 377.8)");
  add("format", "Basılı", "tür: Kitap");
  const creators: Attribution[] = [];
  const heading = card.heading ? personName(card.heading) : null;
  const sameName = (a: Omit<Creator, "creatorType">, b: Omit<Creator, "creatorType">) =>
    !!a.lastName && a.lastName.toLocaleLowerCase("tr") === b.lastName?.toLocaleLowerCase("tr");
  if (heading) creators.push({ creator: { creatorType: "author", ...heading }, kind: "person", path: "ana giriş (yazar)" });
  const roles = statementRoles(card.statement);
  // Co-authors come only from a leading clause that also names the main heading; otherwise the clause may be a corporate
  // body or a variant of the main heading, and it is left out.
  const authors = roles.filter(r => r.role === "author");
  const coAuthors = heading && authors.length > 1 && authors.some(a => sameName(personName(a.name), heading));
  for (const { role, name } of roles) {
    const person = personName(name);
    if (role === "author" && (!coAuthors || sameName(person, heading!))) continue;
    creators.push({ creator: { creatorType: role, ...person }, kind: "person", path: "data-eseradi (sorumluluk bildirimi)" });
  }
  const url = `${ISAM_BASE}/?p=1&dil=0&alan=kunyeDemirbasKN_txt&q=${encodeURIComponent(card.demirbas)}`;
  return { id: card.demirbas, url, raw, fields, creators };
}

export async function* isamFile(file: string): AsyncGenerator<RecordInput> {
  // A demirbaş can be read more than once (several queries, or again after a parser fix): the newest card version wins,
  // and among equals the first one read.
  const best = new Map<string, { card: IsamCard; line: string }>();
  for await (const line of lines(file)) {
    if (!line.trim()) continue;
    const card = JSON.parse(line) as IsamCard;
    const kept = best.get(card.demirbas);
    if (!kept || (card.v ?? 1) > (kept.card.v ?? 1)) best.set(card.demirbas, { card, line });
  }
  for (const { card, line } of best.values()) yield isamRecord(card, line);
}
