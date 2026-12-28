import { DOMParser } from "@xmldom/xmldom";
import type { Creator } from "../../core/zotero.js";
import { foldText } from "../../core/isnadstyle.js";
import { type Attribution, type Claim, type RecordInput } from "../model.js";
import { OZGUR_MARC } from "./collect.js";
import { inputStream } from "./files.js";
import { StringDecoder } from "node:string_decoder";

type MarcSource = "k10plus" | "doab" | "ozgur" | "dnb";

const MARC_NAMESPACE = "http://www.loc.gov/MARC21/slim";
const relators: Record<string, string> = {
  aut: "author", edt: "editor", trl: "translator", ill: "illustrator", pht: "photographer",
  aui: "introduction", aqt: "quotationAuthor", ann: "annotator", ctb: "contributor",
  com: "compiler", bkd: "bookDesigner", prf: "proofreader",
};
// Some source records carry subfield codes inside the text ("Roman$dSelim Erdoğan", "$nBarış Kitap", "Vahşeti$bMayıs 1919").
// "$b" starts a subtitle; any other code starts a statement that does not belong to this value.
const unmark = (value: string) => {
  const text = value.replace(/\$b/g, ": ");
  const at = text.search(/[$@][a-z0-9]/);
  if (at < 0) return text;
  const before = text.slice(0, at).trim();
  return before || text.slice(at + 2).split(/[$@][a-z0-9]/)[0]!;
};
const strip = (value: string) => unmark(value).trim().replace(/\s+[/:;,=]+\s*$/, "").trim();
const imprint = (value: string) => strip(value).replace(/^\[([^\]]+)\](?:[.,])?$/, "$1").replace(/[,:;]+$/, "").trim();
const elements = (node: Node, name: string) => Array.from(node.childNodes)
  .filter((child): child is Element => child.nodeType === 1 && (child as Element).localName === name);

// Month names folded (lower case, ı → i, marks dropped): Turkish, English, German and French.
const MONTHS = new Set(("ocak subat mart nisan mayis haziran temmuz agustos eylul ekim kasim aralik "
  + "january february march april may june july august september october november december "
  + "januar februar marz maerz mai juni juli oktober dezember "
  + "janvier fevrier mars avril juin juillet aout septembre octobre novembre decembre").split(" "));
const fold = (s: string) => s.toLocaleLowerCase("tr").replace(/ı/g, "i").normalize("NFD").replace(/\p{M}+/gu, "");
const sameYear = (hijri: number, gregorian: number) => Math.abs(gregorian - (hijri * 0.970229 + 621.5643)) <= 1;

/**
 * The 264$c/260$c date as İSNAD writes it; every other form stays as catalogued, for review.
 * A date of month names and one year ("Ekim 2026", "3. März 2019", "Haziran, Temmuz, Ağustos 2026",
 * "Eylül/September 2025", "Eylül 2022 [September 2022]", "2024 Ocak", "Ekım 2025") is the year: a book is cited by
 * year. "c2018", "© 2018" → "2018". Two years written side by side with nothing but brackets, "=" or a Hijri mark
 * ("h", "h.") between them ("1430 h. [2009]", "[1925] = 1341 h", "1444 = 2022", "1415 [1995]", "[1341] 1925")
 * become "1430/2009" (hicrî/milâdî) when they are the same year in the two calendars (±1). Rumi/mali years
 * ("1340 [māl]", "1338 h.s̆", "1339 m"), approximate ("ca. 2018", "2024?"), open ("2026-", "Ekim 2020-"), two
 * Gregorian years ("1989 [1990]", "2017 [erschienen] 2018") and lone Hijri years are not changed.
 */
export function marcDate(value: string): string {
  const v = value.trim();
  if (/-$/.test(v)) return v;
  const tokens = fold(v).replace(/(?<=\p{L})(?=\d)|(?<=\d)(?=\p{L})/gu, " ").split(/[\s,./\-\[\]()]+/u).filter(Boolean);
  const years = tokens.filter(t => /^\d{4}$/.test(t));
  if (years.length && new Set(years).size === 1 && tokens.some(t => MONTHS.has(t))
    && tokens.every(t => MONTHS.has(t) || /^\d{4}$/.test(t) || /^\d{1,2}$/.test(t))) return years[0]!;
  const copyright = /^(?:c|©|cop\.)\s*(\d{4})$/i.exec(v);
  if (copyright) return copyright[1]!;
  // "h" counts only as the Hijri mark after a year or an opening bracket ("1430 h.", "[h.=1900]").
  if (/^[\d\s[\]()=.]+$/.test(v.replace(/(\d|\[)\s*h\.?/g, "$1"))) {
    const n = v.match(/\d+/g) ?? [];
    if (n.length === 2 && n.every(x => x.length === 4)) {
      const [a, b] = n as [string, string];
      if (sameYear(Number(a), Number(b))) return `${a}/${b}`;
      if (sameYear(Number(b), Number(a))) return `${b}/${a}`;
    }
  }
  return v;
}

// Words of a statement of responsibility other than the names: roles, academic titles, conjunctions (folded).
const STATEMENT_WORDS = new Set(("editor editorler editors editoren ed eds edited by hazirlayan hazirlayanlar haz "
  + "hazirliyan hazirliyanlar yayina ceviren cevirenler cev ceviri yazan yazar yazarlar derleyen derleyenler der sunan "
  + "prof dr doc yrd ogr uyesi gor ars uzm av herausgegeben hrsg von mit translated translator ve and und").split(" "));

/**
 * The title without a trailing statement of responsibility that only repeats the record's own creators
 * ("Medeni Hukuk. Cilt 5 Eşya Hukuku / Süleyman Yılmaz", "… / Editörler Prof. Dr. Hüseyin Sabri Alanyalı, Doç. Dr.
 * Serap Akca"): K10plus writes it into 245$n$p of a volume. Every word after the last " / " must be a word of a creator's
 * name, a role or an academic title, and a creator's surname must be among them. Slashes in the title itself
 * ("Siyah / Beyaz Anılar", "Dêsim / Dersim", "H. 1279-1280 / M. 1862-1863") and statements naming anyone else stay.
 */
export function titleWithoutStatement(title: string, names: readonly Omit<Creator, "creatorType">[]): string {
  const cut = title.lastIndexOf(" / ");
  if (cut <= 0 || !names.length) return title;
  const words = (s: string) => fold(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  const own = new Set(names.flatMap(n => words([n.firstName, n.lastName, n.name].filter(Boolean).join(" "))));
  const surnames = new Set(names.flatMap(n => words(n.lastName ?? n.name ?? "")));
  const tail = words(title.slice(cut + 3));
  if (!tail.length || !tail.some(w => surnames.has(w)) || !tail.every(w => own.has(w) || STATEMENT_WORDS.has(w))) return title;
  return title.slice(0, cut).replace(/[\s,.;:/]+$/u, "");
}

function roles(field: Element): string[] {
  const terms = elements(field, "subfield")
    .filter(s => ["e", "4"].includes(s.getAttribute("code") ?? ""))
    .map(s => (s.textContent ?? "").toLocaleLowerCase("tr").trim().replace(/[.,]+$/, ""));
  const known = terms.flatMap(t => {
    const code = /^https?:.*\/([a-z]{3})$/.exec(t)?.[1] ?? t;
    if (relators[code]) return [relators[code]];
    if (/tahkik|muhakkik|critical edit/.test(t)) return ["muhakkik"];
    if (/neşreden|nâşir|\bnşr\b/.test(t)) return ["nasir"];
    if (/sadeleştir/.test(t)) return ["sadelestiren"];
    if (/hazırlayan|\bhaz\b/.test(t)) return ["hazirlayan"];
    if (/yazar|verfasser|author/.test(t)) return ["author"];
    if (/editör|editor|herausgeber/.test(t)) return ["editor"];
    if (/çevir|mütercim|translat|übersetz/.test(t)) return ["translator"];
    return [];
  });
  if (known.includes("editor") && known.some(r => ["nasir", "muhakkik", "hazirlayan", "sadelestiren"].includes(r))) {
    return [...new Set(known.filter(r => r !== "editor"))];
  }
  if (known.length) return [...new Set(known)];
  if (terms.length) return ["contributor"];
  return /^(100|110|111)$/.test(field.getAttribute("tag") ?? "") ? ["author"] : ["contributor"];
}

export function marcRecord(raw: string, source: MarcSource): RecordInput | null {
  let malformed = false;
  // MARC collection and SRU files may declare the record prefix on an ancestor.
  const prefix = /^<([\w.-]+):record\b/.exec(raw)?.[1];
  const xml = prefix && !raw.slice(0, raw.indexOf(">")).includes(`xmlns:${prefix}=`)
    ? raw.replace(/^<[^\s>]+/, root => `${root} xmlns:${prefix}="${MARC_NAMESPACE}"`)
    : raw;
  const doc = new DOMParser({ errorHandler: { warning() {}, error() { malformed = true; }, fatalError() { malformed = true; } } }).parseFromString(xml, "application/xml");
  const record = doc.documentElement;
  if (malformed || record.localName !== "record" || (record.namespaceURI && record.namespaceURI !== MARC_NAMESPACE)) {
    throw new Error("Geçersiz MARCXML kaydı.");
  }
  const leader = elements(record, "leader")[0]?.textContent ?? "";
  // DOAB yalnız kitap listeler; dışa aktarımındaki leader sabit bir yer tutucudur ("     naaaa").
  const doabPlaceholder = source === "doab" && /^ {5}naaaa\b/.test(leader);
  if (leader[6] !== "a" || (leader[7] !== "m" && !doabPlaceholder)) return null;
  const control = (tag: string) => elements(record, "controlfield").find(e => e.getAttribute("tag") === tag)?.textContent ?? "";
  const id = control("001").trim();
  if (!id) throw new Error("MARCXML 001 alanı boş.");
  const df = (tag: string) => elements(record, "datafield").filter(e => e.getAttribute("tag") === tag);
  const sub = (field: Element | undefined, code: string) => field
    ? elements(field, "subfield").filter(e => e.getAttribute("code") === code).map(e => (e.textContent ?? "").trim())
    : [];
  const first = (tag: string, code: string) => sub(df(tag)[0], code)[0] ?? "";
  const fields: Claim[] = [];
  const add = (field: string, value: string, path: string) => {
    if (value && !/^(?:\[?s\.\s?[ln]\.\]?|\[?(?:basım yeri|yayıncı|yayın tarihi) yok\]?)$/i.test(value)) fields.push({ field, value, path });
  };
  // 245$b may carry a parallel title ("= Futbol", "subtitle = parallel title"); İSNAD writes the title without it.
  const remainder = strip(first("245", "b"));
  const [subtitle, ...parallel] = remainder.startsWith("=") ? ["", remainder.replace(/^=\s*/, "")] : remainder.split(/\s+=\s+/);
  const title = [strip(first("245", "a")), strip(subtitle ?? "")].filter(Boolean).join(": ");
  add("parallelTitle", strip(parallel.join(" = ")), "245$b");
  const part = [strip(first("245", "n")), strip(first("245", "p"))].filter(Boolean).join(" ");
  // German cataloguer notes on the volume type ("[Schülerbd.]", "[Hauptbd.]", "[Text]") are not part of the title.
  // A statement of responsibility after " / " stays: for many textbooks it is the only record of the author.
  const fullTitle = [title, part].filter(Boolean).join(". ")
    .replace(/\s*[,.;:]?\s*\[(?:\p{L}+bd\.|Text|Book|Bildband|Hauptw\.)\]/gu, "").trim();
  add("title", fullTitle, "245$a$b$n$p");
  for (const tag of ["130", "240"]) {
    const uniform = strip(first(tag, "a"));
    if (!uniform) continue;
    add("workTitle", [uniform, strip(first(tag, "n")), strip(first(tag, "p"))].filter(Boolean).join(". "), `${tag}$a$n$p`);
    break;
  }
  const pub = df("264").find(e => e.getAttribute("ind2") === "1") ?? df("260")[0];
  const pubTag = pub?.getAttribute("tag") ?? "264";
  const fixed = control("008");
  const date = marcDate(imprint(sub(pub, "c")[0] ?? "").replace(/\.$/, ""));
  const fixedYear = /^[st]$/.test(fixed[6] ?? "") && /^\d{4}$/.test(fixed.slice(7, 11)) ? fixed.slice(7, 11) : "";
  const firstPlace = imprint(sub(pub, "a")[0] ?? "");
  // "Turkey" alone names a country, not a place: keep it as country evidence; İSNAD then writes "y.y.".
  if (/^(turkey|türkiye|turkiye|türkei|turquie)$/i.test(firstPlace)) add("country", "TR", `${pubTag}$a`);
  else add("place", firstPlace, `${pubTag}$a`);
  // Co-publications list further places ("Berlin ; İstanbul"); keep them as scope evidence, not as the selected place.
  const publicationFields = pubTag === "264" ? df("264").filter(e => e.getAttribute("ind2") === "1") : df("260");
  const places = [...new Set(publicationFields.flatMap(e => sub(e, "a")).map(imprint).filter(Boolean))];
  add("otherPlaces", places.slice(1).join(" ; "), `${pubTag}$a[1…]`);
  add("publisher", imprint(sub(pub, "b")[0] ?? ""), `${pubTag}$b`);
  add("date", date || fixedYear, date ? `${pubTag}$c` : "008/06–10");
  // DOAB dışa aktarımında 008/15–17 her kayıtta "sp"dir; yayın ülkesi kanıtı sayılmaz.
  const country = source === "doab" ? "" : fixed.slice(15, 18).trim();
  const explicitTr = df("044").some(e => sub(e, "c").some(c => /^(TR|XB-TR)$/i.test(c)));
  if (explicitTr) add("country", "TR", "044$c");
  if (/^[a-z]{2,3}$/.test(country) && !/^(xx|vp|xxu)$/.test(country)) add("country", country, "008/15–17");
  if (country === "xxu") add("country", "US", "008/15–17");
  const language = first("041", "a") || fixed.slice(35, 38);
  if (/^[a-z]{3}$/.test(language) && !["und", "zxx", "mul"].includes(language)) add("language", language, first("041", "a") ? "041$a" : "008/35–37");
  add("edition", imprint(first("250", "a")).replace(/\.$/, ""), "250$a");
  const physical = first("300", "a");
  add("numPages", /(?:^|[\s(])(\d+)\s*(?:sayfa|Seiten|pages|p\.|s\.)/i.exec(physical)?.[1] ?? "", "300$a");
  add("numberOfVolumes", /^(\d+)\s*(?:cilt|vol\.|c\.|v\.)/i.exec(physical)?.[1] ?? "", "300$a");
  const carriers = df("338").flatMap(e => sub(e, "b"));
  if (carriers.includes("nc")) add("format", "Basılı", "338$b");
  if (carriers.includes("cr")) add("format", "Elektronik", "338$b");
  for (const [i, e] of df("020").entries()) {
    for (const isbn of sub(e, "a")) {
      const q = [...sub(e, "q"), /\((.*?)\)/.exec(isbn)?.[1] ?? ""].join(" ");
      if (carriers.includes("nc") && /ebook|e-book|online|elektron|pdf|epub/i.test(q)) continue;
      if (carriers.includes("cr") && /print|paperback|hardcover|brosch|karton/i.test(q)) continue;
      add("ISBN", isbn.replace(/\s*\([^)]*\)\s*$/, ""), `020[${i}]$a`);
    }
  }
  for (const [i, e] of df("024").entries()) {
    if (sub(e, "2").includes("doi")) add("DOI", sub(e, "a")[0] ?? "", `024[${i}]$a`);
  }
  // WorldCat numbers: supporting evidence for ISBN-less duplicates, never an identifier on their own.
  for (const [i, e] of df("035").entries()) {
    for (const value of sub(e, "a")) {
      const oclc = /^\(OCoLC\)(?:ocm|ocn|on)?0*(\d+)$/.exec(value.trim())?.[1];
      if (oclc) add("OCLC", oclc, `035[${i}]$a`);
    }
  }
  // Subject classification (BK, RVK, SSG/FID, LCC, DDC): evidence for the subject field, not cited by İSNAD.
  for (const [i, e] of df("084").entries()) {
    const scheme = (sub(e, "2")[0] ?? "").trim().toLowerCase();
    if (!["bkl", "rvk", "ssgn", "fid", "sdnb"].includes(scheme)) continue;
    for (const code of sub(e, "a")) add("subject", `${scheme}:${code.trim()}`, `084[${i}]$a$2`);
  }
  for (const [i, e] of df("082").entries()) for (const code of sub(e, "a")) add("subject", `ddc:${code.trim()}`, `082[${i}]$a`);
  for (const [i, e] of df("050").entries()) for (const code of sub(e, "a")) add("subject", `lcc:${code.trim()}`, `050[${i}]$a`);
  const creators: Attribution[] = [];
  for (const tag of ["100", "110", "111", "700", "710", "711"]) {
    for (const [i, e] of df(tag).entries()) {
      const value = imprint(sub(e, "a")[0] ?? "").replace(/,\s*$/, "");
      if (!value) continue;
      // A meeting (111/711) names a congress or symposium; İSNAD cites its proceedings by title and editor, not by the meeting.
      if (tag.endsWith("11")) { add("meetingName", value, `${tag}[${i}]$a`); continue; }
      const personal = tag.endsWith("00");
      const comma = value.indexOf(",");
      const lastName = value.slice(0, comma).trim();
      const firstName = personal && comma > 0 ? statementOrder(lastName, value.slice(comma + 1).trim(), first("245", "c")) : null;
      const name: Omit<Creator, "creatorType"> = personal && comma > 0
        ? { lastName, firstName: firstName ?? value.slice(comma + 1).trim() }
        : { name: value };
      for (const role of roles(e)) creators.push({
        creator: { creatorType: role, ...name },
        kind: personal ? "person" : "organization",
        path: `${tag}[${i}]$a$e$4${firstName ? "+245$c" : ""}`,
      });
    }
  }
  const links = df("856").flatMap(e => sub(e, "u"));
  const url = source === "ozgur"
    ? links.find(u => /^https:\/\/(?:www\.)?ozguryayinlari\.com\//i.test(u)) ?? `${OZGUR_MARC}#${encodeURIComponent(id)}`
    : source === "dnb"
    ? `https://d-nb.info/${encodeURIComponent(id)}`
    : source === "k10plus"
    ? `https://kxp.k10plus.de/DB=2.1/PPNSET?PPN=${encodeURIComponent(id)}`
    : links.find(u => /^https:\/\/directory\.doabooks\.org\//.test(u))
      ?? `https://memo.doabooks.org/file/oapen/DOAB_MARCXML.xml#${encodeURIComponent(id)}`;
  // A volume's statement of responsibility (245$n$p "… / Süleyman Yılmaz") is not part of the title when it only names
  // the record's creators; the full 245 stays in the raw record.
  const titleClaim = fields.find(f => f.field === "title");
  if (titleClaim) {
    const clean = titleWithoutStatement(titleClaim.value, creators.filter(c => c.kind === "person").map(c => c.creator));
    if (clean !== titleClaim.value) Object.assign(titleClaim, { value: clean, path: "245$a$b$n$p (sorumluluk bildirimi ayıklandı)" });
  }
  return { id, url, raw, fields, creators };
}

/** Frame MARC records in a collection or SRU response with bounded memory. */
export async function* marcFile(file: string, source: MarcSource) {
  const stream = inputStream(file);
  const decoder = new StringDecoder("utf8");
  let buffer = "";
  const start = /<((?:[\w.-]+:)?record)(?=[\s>])[^>]*>\s*<(?:[\w.-]+:)?leader(?=[\s>])/;
  try {
    for await (const chunk of stream) {
      buffer += decoder.write(chunk);
      while (buffer) {
        const match = start.exec(buffer);
        if (!match) {
          buffer = buffer.slice(-8192);
          break;
        }
        const end = buffer.indexOf(`</${match[1]}>`, match.index + match[0].length);
        if (end < 0) {
          buffer = buffer.slice(match.index);
          if (buffer.length > 8 * 1024 * 1024) throw new Error("MARCXML kaydı çok büyük veya eksik.");
          break;
        }
        const next = end + match[1]!.length + 3;
        const raw = buffer.slice(match.index, next);
        const record = marcRecord(raw, source);
        buffer = buffer.slice(next);
        if (record) yield record;
      }
    }
    if (start.test(buffer) || /<\/?(?:[\w.-]+:)?record\b[^>]*$/.test(buffer)) throw new Error("MARCXML dosyasının son kaydı eksik.");
  } finally {
    stream.destroy();
  }
}

/**
 * Given names in the order the title page has them. Cataloguers sometimes swap a woman's own and family given names
 * ("Tiryaki, Bilgin Kübra" for "Kübra Bilgin Tiryaki"); the statement of responsibility (245$c) transcribes the title
 * page. When it has the same words with the surname last but the given names in another order, that order is taken.
 * Returns null when the statement gives no such evidence.
 */
export function statementOrder(lastName: string, firstName: string, statement: string): string | null {
  const fold = (w: string) => foldText(w);
  const given = firstName.split(/\s+/).filter(Boolean);
  const last = lastName.split(/\s+/).filter(Boolean);
  if (given.length < 2 || !last.length || !statement) return null;
  const words = statement.split(/[^\p{L}\p{M}'’-]+/u).filter(Boolean).map(fold);
  const g = given.map(fold), l = last.map(fold), n = g.length + l.length;
  for (let i = 0; i + n <= words.length; i++) {
    const window = words.slice(i, i + n);
    if (window.slice(g.length).join(" ") !== l.join(" ")) continue;
    const order = window.slice(0, g.length);
    if ([...order].sort().join(" ") !== [...g].sort().join(" ") || order.join(" ") === g.join(" ")) continue;
    const pool = [...given];
    return order.map(w => pool.splice(pool.findIndex(p => fold(p) === w), 1)[0]!).join(" ");
  }
  return null;
}

