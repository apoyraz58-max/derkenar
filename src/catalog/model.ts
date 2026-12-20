import { createHash } from "node:crypto";
import { isbnForms } from "../core/isbn.js";
import { foldText, isnadPlace, isnadTitle, isTurkishPlace } from "../core/isnadstyle.js";
import { creatorFull, type Creator } from "../core/zotero.js";

export interface Claim {
  field: string;
  value: string;
  path: string;
}

export interface Attribution {
  creator: Creator;
  path: string;
  kind?: "person" | "organization";
}

export interface RecordInput {
  id: string;
  url: string;
  raw: string;
  fields: Claim[];
  creators: Attribution[];
}

/** A chapter or other part of a book; stored apart from editions. */
export interface PartInput {
  doi: string;
  title: string;
  creators: Creator[];
  pages: string;
  containerTitle: string;
  containerIsbns: string[];
  url: string;
  raw: string;
}

export interface Source {
  name: string;
  license: string;
  policy: string;
  priority: number;
}

export const SOURCES = {
  ttk: { name: "Türk Tarih Kurumu Kütüphanesi", license: "Elle doğrulanmış pilot künyeleri", policy: "https://kutuphane.ttk.gov.tr/", priority: 80 },
  asbu: { name: "ASBÜ KKTC Kütüphanesi", license: "Elle doğrulanmış pilot künyeleri", policy: "https://katalogkktc.asbu.edu.tr/", priority: 65 },
  dnb: { name: "Deutsche Nationalbibliothek", license: "CC0 1.0", policy: "https://www.dnb.de/EN/Professionell/Metadatendienste/Datenbezug/datenbezug_node.html", priority: 74 },
  k10plus: { name: "K10plus", license: "CC0 1.0", policy: "https://wiki.k10plus.de/display/K10PLUS/K10plus+Open+Data", priority: 75 },
  ozgur: { name: "Özgür Yayınları", license: "Yayınevinin katalog aktarım izni", policy: "https://www.ozguryayinlari.com/site/tr/libraries", priority: 78 },
  "ozgur-kunye": { name: "Özgür Yayınları (kitap künyeleri)", license: "Elle doğrulanmış bibliyografik alanlar", policy: "https://www.ozguryayinlari.com/site/tr/libraries", priority: 82 },
  "ozgur-kbart": { name: "Özgür Yayınları (KBART)", license: "Yayınevinin katalog aktarım izni", policy: "https://www.ozguryayinlari.com/site/tr/libraries", priority: 60 },
  crossref: { name: "Crossref (Türkiye konumlu üyeler)", license: "Crossref üstverisi, yeniden kullanıma açık", policy: "https://www.crossref.org/documentation/retrieve-metadata/rest-api/", priority: 68 },
  doab: { name: "Directory of Open Access Books", license: "CC0 1.0 (üstveri)", policy: "https://www.doabooks.org/en/librarians/doab-metadata", priority: 70 },
  isam: { name: "ISAM Kütüphanesi", license: "Kullanıcı onayıyla yalnız künye alanları (2 Aralık 2026); robots.txt Crawl-delay 300 sn", policy: "https://katalog.isam.org.tr/robots.txt", priority: 72 },
  yayinevi: { name: "Yayınevi siteleri", license: "Kullanıcı onayıyla yalnız künye alanları (4 Aralık 2026); robots.txt, istekler arası en az 2 sn", policy: "docs/ILAHIYAT-KATALOG-ALGORITMASI.md", priority: 66 },
  dergipark: { name: "DergiPark kitap tanıtımları", license: "Kullanıcı onayıyla (6 Aralık 2026) OAI-PMH üstverisi; yalnız tanıtım başlığındaki künye, metin saklanmaz", policy: "https://dergipark.org.tr/robots.txt", priority: 62 },
  tanitim: { name: "Kitap tanıtımları (elle doğrulanmış)", license: "Kullanıcı onayıyla okunan dergi tanıtımlarının başlık künyesi; her alan tanıtımı gösterir", policy: "docs/KATALOG-ILERLEME.md", priority: 61 },
  openlibrary: { name: "Open Library", license: "Internet Archive yeni hak ileri sürmez, mevcut katkı hakları saklıdır", policy: "https://openlibrary.org/developers/licensing", priority: 45 },
  exchange: { name: "Kullanıcı dosyası", license: "Kullanıcının sağladığı dosya", policy: "https://www.zotero.org/support/dev/data_formats", priority: 35 },
} satisfies Record<string, Source>;

export type SourceId = keyof typeof SOURCES;

export const digest = (value: string) => createHash("sha256").update(value).digest("hex");
export const textValue = (value: unknown) => typeof value === "string" ? value.trim() : "";

export function validIsbn(value: string): string | null {
  const isbn = value.replace(/^ISBN(?:-1[03])?\s*:?\s*/i, "").replace(/[\s\p{Pd}]/gu, "").toUpperCase();
  if (/^\d{9}[0-9X]$/.test(isbn)) {
    const sum = [...isbn].reduce((n, digit, i) => n + (digit === "X" ? 10 : Number(digit)) * (10 - i), 0);
    return sum % 11 === 0 ? isbnForms(isbn)[0]! : null;
  }
  if (!/^97[89]\d{10}$/.test(isbn)) return null;
  const sum = [...isbn].reduce((n, digit, i) => n + Number(digit) * (i % 2 ? 3 : 1), 0);
  return sum % 10 === 0 ? isbn : null;
}

// Whether an ISBN that fails its check digit is a single keying slip away from a valid ISBN-13: one digit
// changed, two neighbours swapped, one digit dropped or one added. A slip alone proves nothing; callers use it only
// to confirm a record whose other publication fields already agree.
export function isbnTypo(written: string, isbn13: string): boolean {
  const digits = written.replace(/^ISBN(?:-1[03])?\s*:?\s*/i, "").replace(/[\s\p{Pd}]/gu, "").toUpperCase();
  if (!/^\d{9,14}$|^\d{9}X$/.test(digits) || validIsbn(digits)) return false;
  const hit = (s: string) => validIsbn(s) === isbn13;
  const alphabet = "0123456789X";
  for (let i = 0; i <= digits.length; i++) {
    if (i < digits.length && hit(digits.slice(0, i) + digits.slice(i + 1))) return true;
    for (const c of alphabet) {
      if (i < digits.length && c !== digits[i] && hit(digits.slice(0, i) + c + digits.slice(i + 1))) return true;
      if (hit(digits.slice(0, i) + c + digits.slice(i))) return true;
    }
    if (i + 1 < digits.length && hit(digits.slice(0, i) + digits[i + 1] + digits[i] + digits.slice(i + 2))) return true;
  }
  return false;
}

export function equivalent(value: string): string {
  // Ligatures ("cœur" / "coeur"), leading zeros ("02 - 04 Şubat" / "2-4 Şubat") and the honorific "Hz." / "Hazreti"
  // are spellings of the same words.
  return value.replace(/[ıİI]/g, "i").toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").replace(/ß/g, "ss").normalize("NFD")
    .replace(/\p{M}+/gu, "").replace(/[ʿʾ‘’'`´.]/gu, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim()
    .replace(/(?<![\p{N}])0+(?=\p{N})/gu, "").replace(/(?<![\p{L}])hz(?![\p{L}])/gu, "hazreti");
}

// Cataloguers' "unknown" markers are not publisher or place evidence ("Verlag nicht ermittelbar", "[s.n.]", "y.y.").
const PLACEHOLDER = /\$?n?\[?(?<![\p{L}])(?:(?:kein\s+)?(?:verlag(?:sname)?|ort|erscheinungsort)\s+(?:nicht\s+)?ermittelbar|s\.\s?n\.?|s\.\s?l\.?|sine\s+(?:nomine|loco)|publisher\s+not\s+identified|place\s+of\s+publication\s+not\s+identified|y\.\s?y\.?|yayınevi\s+yok|yer\s+yok)(?![\p{L}])\]?/giu;

export function withoutPlaceholder(value: string): string {
  return value.replace(PLACEHOLDER, " ").replace(/^[\s:;,/\[\]]+|[\s:;,/\[]+$/gu, "").replace(/\s+/gu, " ").trim();
}

// Hebrew calendar years (Anno Mundi 5253– = 1493–): Jewish prints of Istanbul, Salonika and İzmir.
// The cataloguer's Gregorian year ("5688 [1928]", "5435 (1675)", "5615 = 1855", "5420 [1659 oder 1660]") is used;
// a bare year becomes the two Gregorian years it spans ("5722" → "1961/1962"), as İSNAD does for hijri years.
// Years that would fall before printing in the Ottoman lands ("5145") and disagreeing pairs stay as written, for review.
export function hebrewYear(value: string): string | null {
  const m = /^\[?(5\d{3})\]?\s*(?:(?:\[|\(|=|\/)\s*(\d{4})(?:\s*(?:\/|-|oder|or|veya)\s*(\d{2,4}))?\s*[\])]?)?\s*(-?)$/u.exec(value.trim());
  if (!m) return null;
  const am = Number(m[1]), dash = m[4] ?? "";
  if (m[2]) {
    const first = m[2];
    if (Math.abs(Number(first) - (am - 3761)) > 1) return null; // "5658 [1913]": the two years disagree.
    if (!m[3]) return first + dash;
    const second = m[3].length === 4 ? m[3] : first.slice(0, 4 - m[3].length) + m[3];
    return Number(second) === Number(first) + 1 ? `${first}/${second}${dash}` : null;
  }
  if (am < 5253 || am - 3761 > new Date().getFullYear()) return null;
  return `${am - 3761}/${am - 3760}${dash}`;
}

export function cleanClaim(claim: Claim): Claim {
  let value = claim.value.normalize("NFC").trim().replace(/\s+/gu, " ");
  if (claim.field === "publisher" || claim.field === "place" || claim.field === "otherPlaces") value = withoutPlaceholder(value);
  // Ottoman calendar notes cut short in the source ("1343 [h", "1341 ([māl.]"): close the bracket, keep the note.
  // "[u.a.]" (and others) after a publisher or place is a cataloguer's note, not part of the name.
  if (claim.field === "publisher" || claim.field === "place") {
    value = value.replace(/\s*\[?(?<![\p{L}])(?:u\.\s?a\.|usw\.|etc\.)\]?(?![\p{L}])/giu, "").replace(/[\s,;:]+$/u, "").trim();
  }
  if (claim.field === "date") value = value.replace(/^\((.*)\)$/u, "$1").trim();
  if (claim.field === "date") value = hebrewYear(value) ?? value;
  // "19XX-", "20XX", "18XX-", "s.a.", "o.J.", "n.d.": no known year (İSNAD writes "ts.").
  if (claim.field === "date" && (/^\[?\d{2}(?:XX|\d[X])\]?-?$/i.test(value) || /^\[?(?:s\.\s?a|o\.\s?j|n\.\s?d|t\.\s?y|b\.\s?t)\.?\]?$/i.test(value))) value = "";
  if (claim.field === "date") value = value.replace(/\(\s*\[/g, "[").replace(/\[([^\]]*)$/, (_, note: string) => `[${note.replace(/[\s.(]+$/, "")}]`);
  if (claim.field === "title") return { ...claim, value: isnadTitle(value) };
  if (claim.field === "place") return { ...claim, value: isnadPlace(value) };
  if (claim.field === "country" && /^(TR|TUR|Türkiye|Turkey|XB-TR|tu)$/i.test(value)) return { ...claim, value: "TR" };
  if (claim.field === "language") {
    const aliases: Record<string,string> = {tur:"tr", turkish:"tr", eng:"en", english:"en", "turkish-english":"tr, en", ara:"ar", ota:"ota", fra:"fr", fre:"fr", ger:"de", deu:"de", per:"fa", fas:"fa", türkçe:"tr", arapça:"ar", "osmanlı türkçesi":"ota", ingilizce:"en"};
    return { ...claim, value: value.split(/\s*[,;]\s*/).map(language => aliases[language.toLocaleLowerCase("tr")] ?? language).join(", ") };
  }
  if (claim.field === "date") return { ...claim, value: value.replace(/^©\s*(?=\d{4}$)/, "") };
  if (claim.field === "edition") {
    const ordinals: Record<string, string> = {birinci:"1", ikinci:"2", üçüncü:"3", dördüncü:"4", beşinci:"5", altıncı:"6", yedinci:"7", sekizinci:"8", dokuzuncu:"9", onuncu:"10", ilk:"1"};
    const word = /^(\p{L}+)\s+(?:baskı|basım)\.?$/iu.exec(value)?.[1]?.toLocaleLowerCase("tr");
    if (word && ordinals[word]) return { ...claim, value: ordinals[word] };
    const number = /^(?:([1-9]\d*)\.?\s*(?:baskı|basım|ed\.?|edition)?|([1-9]\d*)\s*(?:st|nd|rd|th)\s+ed(?:ition)?\.?)$/i.exec(value);
    return { ...claim, value: number?.[1] ?? number?.[2] ?? value };
  }
  if (claim.field === "format") {
    if (/^(paperback|softcover|karton kapak)$/i.test(value)) return { ...claim, value: "Paperback" };
    if (/^(hardcover|hardback|ciltli)$/i.test(value)) return { ...claim, value: "Hardcover" };
    if (/^(basılı|print|matbu|cilt)$/i.test(value)) return { ...claim, value: "Basılı" };
    if (/^epub$/i.test(value)) return { ...claim, value: "Epub" };
    if (/^pdf$/i.test(value)) return { ...claim, value: "PDF" };
  }
  return { ...claim, value };
}

/** Historical and foreign-language names of places inside today's Türkiye, used only as scope evidence. */
const HISTORICAL_TR_PLACES = new Set([
  "konstantinopel", "constantinopel", "constantinople", "konstantinopolis", "constantinopolis", "costantinopoli",
  "stambul", "istanbol", "dersaadet", "derseadet", "der i saadet", "der saadet", "dersaadet istanbul", "asitane", "dar ul hilafe", "darulhilafe", "darulhilafetilaliyye", "darulhilafetil aliyye", "dar ul hilafeti aliyye",
  "kostantiniyye", "kustantiniyye", "konstantiniyye", "galata", "pera", "uskudar", "kadikoy", "beyoglu",
  "smyrna", "smyrne", "angora", "adrianopel", "adrianople", "trapezunt", "trebizond", "brussa", "brousse",
  "turkiye", "turkey", "turkei", "turquie", "turchia", "turkiya", "turkiyä",
  "kostantiniye", "qostantiniye", "qustantiniye", "kustantiniye", "qostandina", "qonstantinopla", "konstantinupolis",
  "en smyrne", "en konstantinoupolei", "konstantinoupolis", "kostandiniye",
  // Armenian, Greek, Arabic and Western spellings of İstanbul and Ankara, and common misspellings.
  "istanpowl", "istanpol", "stanpowl", "istanpoul", "k polis", "kpolis", "en konstantinupolei", "konstantinupolis", "kostandnowpolis",
  "kostandnowpolis", "qustantiniyah", "qustantiniya", "al qustantiniyah", "al qustantiniya", "konstantinoplah", "konstantinopla",
  "stenbol", "stamboul", "constantinopoli", "istambul", "estambul", "jstanbul", "instanbul", "istanbul", "ist", "der i seadet",
  "anakara", "anqara", "ankyra", "engürü", "engurü", "enguru",
  // Towns that are not province names.
  "gebze", "adapazari", "antakya", "iskenderun", "bodrum", "tarsus", "alanya", "lalahan", "eregli", "bandirma", "polatli", "inegol",
  "akhisar", "nazilli", "fethiye", "odemis", "izmit", "golcuk", "corlu", "luleburgaz", "kusadasi", "marmaris", "didim", "silivri",
  "buyukada", "heybeliada", "kartal", "pendik", "bakirkoy", "eyup", "uskudar", "kadikoy", "beyoglu", "cagaloglu", "fatih", "sisli",
  "besiktas", "kizilay", "cankaya", "bornova", "karsiyaka", "mudanya", "gemlik", "safranbolu", "nusaybin", "midyat", "cizre", "silopi",
  "elbistan", "kozan", "ceyhan", "manavgat", "side", "iznik", "bergama", "tire", "urla", "cesme", "seferihisar",
  "carigrad", "konstantinupolei", "stanbol", "istanbu", "brusa", "antioche", "konja", "konija", "kunie", "eskiehir", "anakra", "ancara",
  "amed", "diyar bakr", "diyarbekir", "zmiwrnia", "izmirne", "dinar", "camdibi", "akcaabat", "tavsanli", "payas", "peyas",
]);
const placeKey = (value: string) => foldText(value).replace(/-/g, " ").replace(/\s+/g, " ").trim();
// Northern Cyprus (KKTC) uses Turkish ISBNs and appears in the İSNAD place list, but it is not Türkiye.
const KKTC_PLACES = new Set(["lefkosa", "lefkoşa", "gazimagusa", "magusa", "girne", "guzelyurt", "iskele", "lefke", "kktc", "kibris",
  "nicosia", "famagusta", "kyrenia", "north cyprus", "northern cyprus", "kuzey kibris", "kuzey kibris turk cumhuriyeti"]);
export const kktcPlace = (value: string) => value.split(/\s*[;,/]\s*|\s+-\s+/).some(p => KKTC_PLACES.has(placeKey(p.replace(/[[\]()]/g, ""))));
const turkishPart = (value: string) => !KKTC_PLACES.has(placeKey(value)) && (isTurkishPlace(value) || HISTORICAL_TR_PLACES.has(placeKey(value)));

/**
 * Whether an imprint place shows publication inside Türkiye. Accepts several
 * places ("Ankara ; Berlin", "İstanbul [u.a.]") when one of them is Turkish.
 * The selected place value and its İSNAD rendering are not changed.
 */
export function turkeyPlace(place: string): boolean {
  // "İst[anbul]", "Dersaadet [d.i. İstanbul]", "Der-i Saʻādet [i.e. İstanbul]": cataloguer additions in brackets.
  const notes = [...place.matchAll(/\[(?:=|d\.\s?i\.|i\.\s?e\.|that is)?\s*([^\]]+)\]/gi)].map(m => m[1]!);
  return [place, place.replace(/[[\]()]/g, ""), ...notes].some(candidate => turkeyPlaceText(candidate));
}

function turkeyPlaceText(place: string): boolean {
  const parts = place.replace(/\[?\b(?:u\.\s?a\.|usw\.|etc\.|vd\.|et al\.)\]?/gi, "")
    .split(/\s*[;|]\s*|\s+(?:und|and|ve|et)\s+/i).map(p => p.replace(/^\[|\]$/g, "").replace(/\s*:.*$/, "").trim()).filter(Boolean);
  // "Sarıyer/Istanbul", "Kadıköy-Istanbul", "Imak, Istanbul", "Beyoğlu İstanbul": district or publisher before the city.
  return parts.some(p => turkishPart(p) || p.split(/\s*[/,]\s*|\s+-\s+|(?<=\p{L})-(?=\p{Lu})/u).some(turkishPart) ||
    /\s/.test(p) && turkishPart(p.split(/\s+/).at(-1)!) && isTurkishPlace(p.split(/\s+/).at(-1)!));
}

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };
const ORDINAL_WORDS: Record<string, number> = { birinci: 1, ilk: 1, ikinci: 2, ucuncu: 3, dorduncu: 4, besinci: 5, altinci: 6,
  yedinci: 7, sekizinci: 8, dokuzuncu: 9, onuncu: 10, first: 1, second: 2, third: 3, fourth: 4, fifth: 5 };
const EDITION_WORD = "(?:bas(?:[ıi]m[ıi]?|k[ıi]|[ıi]l[ıi][şs][ıi]?|[ıi])?\\.?|bs\\.?|tab[ıi]|auf(?:l(?:age)?)?\\.?|ed(?:ition|ition\\.|\\.)?|éd(?:ition)?\\.?|printing|[çc]ap)(?![\\p{L}])";

/**
 * Edition number stated in a source's edition statement: "2", "2. baskı",
 * "Gözden geçirilmiş 2. baskı", "II. basım", "ikinci baskı", "3. Aufl.".
 * Anything else ("Çapa ewil", "Genişletilmiş baskı") stays unknown.
 */
export function parseEditionNumber(value: string): string | undefined {
  // Cataloguers' brackets and parentheses do not change the statement: "(2. bs.)", "[2.] … baskı", "<6. basım>".
  const text = value.replace(/[()[\]<>]/g, " ").replace(/\s+/g, " ").trim();
  if (/^\d+$/.test(text)) return String(Number(text));
  const digits = new RegExp(`(?:^|\\s)(\\d+)\\s*\\.?\\s*${EDITION_WORD}`, "iu").exec(text);
  if (digits) return String(Number(digits[1]));
  // "2., gözden geçirilmiş baskı", "2., erw. Aufl.", "2. Gözden geçirilmiş ve genişletilmiş baskı": the ordinal opens
  // the statement and an edition word closes it.
  const opening = new RegExp(`^(\\d+)\\s*\\.,?\\s+(?:[^\\d]*\\s)?${EDITION_WORD}`, "iu").exec(text);
  if (opening) return String(Number(opening[1]));
  const roman = new RegExp(`(?:^|\\s)([IVXLC]+)\\s*\\.\\s*${EDITION_WORD}`, "iu").exec(text);
  if (roman && roman[1] === roman[1]!.toUpperCase()) {
    const n = [...roman[1]!].reduce((sum, ch, i, all) => {
      const v = ROMAN[ch]!, next = ROMAN[all[i + 1] ?? ""] ?? 0;
      return sum + (v < next ? -v : v);
    }, 0);
    if (n > 0 && n < 200) return String(n);
  }
  const word = new RegExp(`(?:^|\\s)(\\p{L}+)\\s+${EDITION_WORD}`, "iu").exec(text);
  const ordinal = word ? ORDINAL_WORDS[foldText(word[1]!)] : undefined;
  return ordinal ? String(ordinal) : undefined;
}

const VOLUME_SUFFIX = /^(.+?)\.\s*(?:(?:cilt|c\.|band|bd\.|vol\.?|volume|kitap|kısım)\s*)?(\d{1,3}|[IVXLC]{1,6})(?=$|[\s:(])/iu;

/**
 * Two titles of one multi-volume set: the same base title with different
 * volume designations ("Masonluk Tarihimizde 1920-1924. Cilt 1" / "… Cilt 3",
 * "Rethinking Mosque Architecture. 01" / "… 02").
 */
/**
 * Title keys of one edition under one identifier: equal, or one is the other's main title
 * ("aziz mahmud hudayi" / "aziz mahmud hudayi hayati siirleri meclisleri"). The short form needs two
 * words, and the rest must not be a volume or part number, so sets and volumes stay apart.
 */
export function sameMainTitle(a: string, b: string): boolean {
  if (a === b) return true;
  const [short, long] = a.length < b.length ? [a, b] : [b, a];
  if (!short || short.split(" ").length < 2 || !long.startsWith(short + " ")) return false;
  const rest = long.slice(short.length + 1);
  return !/^(?:\d|[ivxlc]+\b|cilt\b|c\b|kitap\b|sayi\b|bolum\b|kisim\b|part\b|vol\b|volume\b|band\b|cuz\b)/.test(rest);
}

/**
 * The same title when one source records the volume in its own field and the other appends it to the title
 * ("Sefine-i Evliya" with volume 2 / "Sefîne-i Evliyâ. 2"). Only plain numeric volumes count; the records must
 * already share an identifier, and a differing volume field is still an imprint conflict.
 */
export function sameVolumeTitle(a: string, aVolume: string | undefined, b: string, bVolume: string | undefined): boolean {
  const number = (v?: string) => v && /^\d{1,3}$/.test(v.trim()) ? String(Number(v)) : undefined;
  const va = number(aVolume), vb = number(bVolume);
  const as = va ? [a, `${a} ${va}`] : [a], bs = vb ? [b, `${b} ${vb}`] : [b];
  return as.some(x => bs.some(y => sameMainTitle(x, y)));
}

/**
 * One title spelled two ways by two catalogues of the same identifier: the main title and subtitle swapped (the same
 * words, at least three), or a single typing slip (one letter added, dropped, changed or two letters swapped) in a key of
 * at least 12 characters. A slip that touches a number or a Roman numeral is never accepted, so "Cilt 1" / "Cilt 2" and
 * "VI" / "VII" stay apart. Only for records that already share an identifier and agree on the other imprint fields.
 */
export function sameTitleSpelling(a: string, b: string): boolean {
  if (a === b) return true;
  const wa = a.split(" "), wb = b.split(" ");
  if (wa.length >= 3 && wa.length === wb.length && [...wa].sort().join(" ") === [...wb].sort().join(" ")) return true;
  if (Math.min(a.length, b.length) < 12 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  let j = 0;
  while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++;
  const x = a.slice(i, a.length - j), y = b.slice(i, b.length - j);
  const slip = (x.length <= 1 && y.length <= 1) || (x.length === 2 && y.length === 2 && x[0] === y[1] && x[1] === y[0]);
  if (!slip) return false;
  // The words that hold the slip, on both sides.
  const words = (s: string) => {
    const start = i ? s.lastIndexOf(" ", i - 1) + 1 : 0, stop = s.indexOf(" ", Math.max(i, s.length - j));
    return s.slice(start, stop < 0 ? s.length : stop).split(" ");
  };
  const touched = [...words(a), ...words(b)];
  return !touched.some(w => /\d/.test(w) || /^[ivxlc]+$/.test(w));
}

export function otherVolume(a: string, b: string): boolean {
  const x = VOLUME_SUFFIX.exec(a.trim()), y = VOLUME_SUFFIX.exec(b.trim());
  if (!x || !y) return false;
  const number = (v: string) => /^\d+$/.test(v) ? String(Number(v)) : v.toUpperCase();
  return equivalent(x[1]!) === equivalent(y[1]!) && number(x[2]!) !== number(y[2]!);
}

/**
 * Pre-filter for wide sources: true when the record's own claims point to
 * Türkiye (or conflict about it). Records rejected here are not stored at all,
 * so they neither create editions nor fill the review queue.
 */
export function mayBeTurkish(input: RecordInput): boolean {
  const fields: Record<string, string> = {};
  let turkishCountry = false;
  for (const claim of input.fields.map(cleanClaim)) {
    if (!claim.value) continue;
    fields[claim.field] ??= claim.value;
    if (claim.field === "country" && claim.value === "TR") turkishCountry = true;
  }
  const scope = publicationScope(fields);
  return turkishCountry || scope === "TR" || scope === "conflict";
}

const GENERIC_PUBLISHER = new Set(["yayinlari", "yayinevi", "yayincilik", "yayin", "yayinlar", "yay", "yayinevleri", "neşriyat", "nesriyat",
  "kitabevi", "kitabevleri", "kitap", "kitaplari", "kitaplar", "basimevi", "matbaasi", "matbaa", "publishing", "publications", "publication",
  "publisher", "publishers", "press", "verlag", "ltd", "sti", "as", "tic", "san", "ve", "ltd sti", "a s", "co", "inc",
  // Company-form words: "Akçağ Basım Yayım Pazarlama A.Ş.", "Oğlak Yayıncılık ve Reklamcılık Ltd. Şti.".
  "basim", "yayim", "yayimcilik", "basin", "pazarlama", "dagitim", "reklamcilik", "matbaacilik", "limited", "sirketi",
  // State prefixes: "Türkiye İş Bankası" / "İş Bankası", "T.C. Kültür Bakanlığı" / "Kültür Bakanlığı".
  "turkiye", "tc"]);
const publisherWords = (value: string) => foldText(value.replace(/\bA\.\s*Ş\.?(?=\s|$)/gu, " "))
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim().split(" ").filter(Boolean);

/**
 * Whether two publisher statements name the same publisher once generic
 * words ("Yayınları", "yay.", "Verlag"), diacritics and initialisms ("YKY" /
 * "Yapı Kredi Yayınları") are set aside. Used for comparison only.
 */
export function samePublisher(a?: string, b?: string): boolean {
  if (!a || !b) return true;
  // A parenthesised initialism names the same body: "Marmara Üniversitesi İlahiyat Fakültesi Vakfı (İFAV)", "… (KURAMER)" / "Kuramer".
  const paren = /\s*\(([^()]*)\)\s*$/u;
  const pa = paren.exec(a), pb = paren.exec(b);
  if (pa && samePublisherPlain(a.replace(paren, ""), b)) return true;
  if (pb && samePublisherPlain(a, b.replace(paren, ""))) return true;
  if (pa && /^\p{Lu}{2,}$/u.test(pa[1]!) && samePublisherPlain(pa[1]!, b)) return true;
  if (pb && /^\p{Lu}{2,}$/u.test(pb[1]!) && samePublisherPlain(a, pb[1]!)) return true;
  return samePublisherPlain(a, b);
}

/**
 * One house under a longer imprint name: every distinctive word of the shorter name is in the longer one ("Timaş" /
 * "İlk Genç Timaş", "İş Bankası" / "İş Bankası Kültür", "Can" / "Can Sanat"). Only for records that already share an
 * identifier; on its own it does not join two publishers. A core under four letters ("na", "j j") is too weak.
 */
export function sameHouse(a?: string, b?: string): boolean {
  if (!a || !b) return true;
  const core = (v: string) => publisherWords(v).filter(w => !GENERIC_PUBLISHER.has(w));
  const ca = core(a), cb = core(b);
  const [short, long] = ca.length <= cb.length ? [ca, cb] : [cb, ca];
  return short.join("").length >= 4 && short.every(w => long.includes(w));
}

function samePublisherPlain(a: string, b: string): boolean {
  const wa = publisherWords(a), wb = publisherWords(b);
  if (wa.join(" ") === wb.join(" ")) return true;
  const ka = wa.filter(w => !GENERIC_PUBLISHER.has(w)).join(" "), kb = wb.filter(w => !GENERIC_PUBLISHER.has(w)).join(" ");
  if (ka && ka === kb) return true;
  const initials = (words: string[]) => words.map(w => w[0]).join("");
  const acronym = (one: string[], other: string[]) => one.length === 1 && one[0]!.length >= 2 && other.length >= 2 &&
    (one[0] === initials(other) || one[0] === initials(other.filter(w => !GENERIC_PUBLISHER.has(w))));
  return acronym(wa, wb) || acronym(wb, wa);
}

const FOREIGN_PLACES = new Set(["kahire", "cairo", "misir", "bulak", "paris", "berlin", "london", "leipzig", "tahran", "tihran", "teheran",
  "beyrut", "beirut", "sam", "dimask", "damascus", "bagdat", "baghdad", "halep", "aleppo", "kudus", "jerusalem", "selanik", "thessaloniki",
  "sofya", "sofia", "uskup", "skopje", "atina", "athens", "wien", "vienna", "roma", "rome", "new york", "moskva", "moscow", "baku", "bakü",
  "tiflis", "tbilisi", "taskent", "bonn", "munchen", "hamburg", "frankfurt", "frankfurt am main", "frankfurt a m", "koln", "stuttgart", "leiden", "oxford", "cambridge",
  "budapest", "bukres", "bucuresti", "venezia", "venedik", "mekke", "medine", "kum", "tebriz", "isfahan", "lahor", "delhi", "kabil",
  "kairo", "tunus", "tunis", "wiesbaden", "baki", "en petrupolei", "petersburg", "sankt peterburg", "kudus", "iskenderiye", "alexandria"]);
/** A place known to lie outside Türkiye (first part of the imprint place). */
function foreignPlace(place: string): boolean {
  const first = place.split(/\s*[;,/[(]\s*/)[0] ?? "";
  return FOREIGN_PLACES.has(placeKey(isnadPlace(first)));
}

export function publicationScope(fields: Record<string, string>): "TR" | "outside" | "unknown" | "conflict" {
  const turkish = turkeyPlace(fields.place ?? "") || turkeyPlace(fields.otherPlaces ?? "");
  if (fields.country === "TR" && !turkish && kktcPlace(fields.place ?? "")) return "conflict";
  // A country code of Türkiye with a place that is known to be elsewhere ("Kahire", "Paris", "Leipzig") needs review.
  if (fields.country === "TR" && !turkish && foreignPlace(fields.place ?? "")) return "conflict";
  if (fields.country === "TR") return "TR";
  if (fields.country && turkish) return "conflict";
  if (fields.country) return "outside";
  if (turkish) return "TR";
  // With no place or country, a Türkiye ISBN group (978-975, 978-605, 978-625) is scope evidence (user decision,
  // 9 December 2026). A written place always comes first; KKTC houses share the group, so rare stragglers are accepted.
  if (!fields.place && turkishIsbn(fields.ISBN)) return "TR";
  return "unknown";
}

/** Every valid ISBN in the statement is in a Türkiye group (978-975, 978-605, 978-625; ISBN-10 975, 605). */
export function turkishIsbn(value?: string): boolean {
  const isbns = (value ?? "").split(/[,;|]+|\s+(?=(?:ISBN\b|[0-9-]{10,}))/iu).map(validIsbn).filter((v): v is string => !!v);
  return isbns.length > 0 && isbns.every(i => /^978(?:975|605|625)/.test(i));
}

const NAME_PARTICLE = new Set(["el", "al", "b", "bin", "ibn", "dr", "prof", "doc"]);
/**
 * Two author keys that name the same people in the same order, a person's name differing only by the article "el",
 * "b." / "bin" / "ibn", a "Dr." / "Prof." title, or the family name written first ("İzmirli İsmail Hakkı"). Words are
 * never reordered otherwise, so "Muhammed b. Ahmed" and "Ahmed b. Muhammed" stay apart. Only for records that already
 * share an identifier.
 */
export function sameAuthorNames(a: string, b: string): boolean {
  if (a === b) return true;
  const people = (key: string) => key.split("|").map(person => person.split(" ").filter(Boolean));
  const x = people(a), y = people(b);
  const core = (p: string[]) => p.filter(w => !NAME_PARTICLE.has(w)).join(" ");
  // The family name moved to the front: one rotation of the whole name, particles kept in place.
  const rotated = (p: string[], other: string) => p.length > 1 &&
    ([...p.slice(1), p[0]].join(" ") === other || [p.at(-1), ...p.slice(0, -1)].join(" ") === other);
  const same = (p: string[], q: string[]) => !!core(p) && (core(p) === core(q) || rotated(p, q.join(" ")));
  return x.length === y.length && x.every((p, i) => same(p, y[i]!));
}

export function authorKey(creators: readonly Creator[]): string {
  return creators.filter(c => c.creatorType === "author").map(c => equivalent(creatorFull(c))).filter(Boolean).join("|");
}

/**
 * Publisher-site subject headings that name a theology field (user decision, 5 December 2026). Only headings whose
 * whole subject is religion are listed; children's books, general history ("Tarih", "History of Islamic Civilization")
 * and publisher-wide imprints ("Ankara Okulu Yayınları") are not, even when the publisher is a theology house.
 * Islamic philosophy and Islamic history are in, as fields of the ilahiyat faculties.
 */
export const PUBLISHER_THEOLOGY = new Set([
  "Din ve İlahiyat", "Din ve Toplum", "Dini Temel Eserler", "Kuran-ı Kerim ve Mealleri", "Risale-i Nur Külliyatı",
  "Bediüzzaman Araştırmaları", "Cevşen - Tesbihat", "Tasavvuf", "İslam Tarihi", "İslam Düşüncesi", "İslam Felsefesi",
  "İslam Klasikleri", "İslami İlimler", "İslam Düşüncesi Klasikleri", "Kelam Klasikleri", "Oryantalist Klasikler", "Çağdaş İslam Düşüncesi", "Studies on the Holy Quran",
]);

/**
 * Publishers whose whole list is counted as theology (user decision, 5 December 2026): the evidence is the house, not a
 * per-book subject. Only the named imprint counts; Ankara Okulu's other imprints (Araştırma, Otto, Elis, TISs) do not.
 * Presses that print academic books for a fee (Araştırma Yayınları, Hikmetevi and its imprints, Fecr, Sonçağ and the
 * like) publish every field, so they are never listed here (user decision): their books count only by per-book evidence.
 */
export const THEOLOGY_HOUSES = new Set(["Ankara Okulu Yayınları", "KURAMER"]);

/**
 * Theology and religious studies (ilahiyat, din bilimleri) by library classification:
 * BK 11.* (Theologie, Religionswissenschaft), RVK B*, SSG 0/1 (Religion, Theologie) and 6,22 (Islam), FID RELBI,
 * LCC BL–BX, DDC 2xx, DNB subject group 200/2xx, ISAM shelf class 2xx; and the publisher-site headings and houses above.
 */
export function isTheologyCode(code: string): boolean {
  const [scheme, value = ""] = code.split(/:(.*)/s);
  switch (scheme) {
    case "bkl": return /^11\./.test(value);
    case "rvk": return /^B[A-Z]\s/.test(value);
    case "ssgn": return ["0", "1", "6,22"].includes(value);
    case "fid": return /^RELBI/i.test(value);
    case "lcc": return /^B[L-X]/.test(value);
    case "ddc": case "sdnb": case "isam": return /^2\d\d/.test(value);
    case "isam-islam-hukuku": return /^3\d\d/.test(value);
    case "dergipark-tanitim": case "tanitim-ilahiyat": return value.length > 0;
    case "isam-islam-sinif": return /^(?:(?:3\d\d\.\d*297|347\.22)(?![\d])|181\.2|377\.8)/.test(value);
    case "yayinevi": return PUBLISHER_THEOLOGY.has(value);
    case "yayinevi-tum": return THEOLOGY_HOUSES.has(value);
    default: return false;
  }
}

