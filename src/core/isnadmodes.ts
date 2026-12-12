/**
 * İSNAD citation systems that are not "cilt/sayfa": hadith collections cited
 * by kitâb and bâb or hadith number, dictionaries cited by madde.
 */
import { BIBLE_BOOKS, SURES, SURES_EN } from "./scripture.js";
import { fold } from "./search.js";
import type { CiteRef } from "./types.js";
import type { Item } from "./zotero.js";

export type CiteMode = "normal" | "hadis-bab" | "hadis-no" | "hadis-cilt" | "sozluk" | "kuran" | "incil";

export const CITE_MODES: readonly (readonly [CiteMode, string])[] = [
  ["normal", "Cilt/sayfa (olağan)"],
  ["hadis-bab", "Hadis: “Kitâb”, Bâb no (Buhârî, Ebû Dâvûd, İbn Mâce, Tirmizî, Nesâî, Dârimî)"],
  ["hadis-no", "Hadis: “Kitâb”, Hadis no (Müslim, Muvatta)"],
  ["hadis-cilt", "Hadis: Cilt/sayfa (Müsned ve diğerleri)"],
  ["sozluk", "Sözlük: “Madde”, cilt/sayfa"],
  ["kuran", "Kur’ân meâli: Sûre no/Âyet (el-Enfâl 8/2)"],
  ["incil", "Kitâb-ı Mukaddes: Kitap kısaltması Bab:Cümle (Yar.1:12)"],
];

const BAB = ["buhari", "ebu davud", "ebu davud", "ibn mace", "ibni mace", "tirmizi", "nesai", "darimi"];
const NO = ["muslim", "imam malik", "malik"];
const CILT = ["ahmed b. hanbel", "ahmed b hanbel", "ibn hanbel"];

/**
 * A Kur’ân meâl: a book or a web page whose title says it is one ("Kur’ân-ı Kerîm Meâli",
 * "Kur’an Mesajı: Meal-Tefsir", "The Qur’an: A New Translation") or is only the Kur’ân's name.
 * An article, a thesis or a chapter about the Kur’ân ("Kur’an’da İnsan") is cited by its pages.
 */
function isMeal(type: string, t: string, online = false): boolean {
  if (type !== "book" && type !== "webpage") return false;
  const quran = /\b(kur ?an|kuran|qur ?an|quran|koran)\b/;
  if (/\b(meal|meali|mealler|tercume|tercumesi|terceme|cevirisi|translation|translated)\b/.test(t) && (quran.test(t) || /\bmeal/.test(t))) return true;
  if (/^(the |holy |al )*(kur ?an|kuran|qur ?an|quran|koran)( i| al)?( kerim| karim| majid| mecid)?$/.test(t.replace(/[.-]/g, " ").replace(/\s+/g, " ").trim())) return true;
  // a meâl site ("Kur’ân Yolu"), also when saved as a book with its web address
  return (type === "webpage" || online) && /^(kur ?an|kuran)\b/.test(t);
}

/** Match the work itself, not a study mentioning it. Ignore edition and subtitle. */
function dictionaryTitle(title: string): boolean {
  const main = title.split(/[:：(（]/, 1)[0]!;
  const t = fold(main.replace(/[ـ\u064b-\u065f\u0670]/g, "")).replace(/[.\s-]+$/, "");
  if (/(?:^|[ -])(?:sozluk|sozlugu|lugati?|kamusu?)$/.test(t)) return true;
  const key = t.replace(/[ .-]/g, "");
  return /^(?:lisanu?(?:a|e)?larab|ta[cj]u?(?:a|e)?larus|(?:el|al)?kamus[uae]?lmuhit|(?:el|al)?mu(?:cem|jam)[uae]?l[wv]asit|لسانالعرب|تاجالعروس|القاموسالمحيط|المعجمالوسيط)$/.test(key);
}

export function isDictionary(item: Item | undefined): boolean {
  if (!item) return false;
  if (item.citeMode) return item.citeMode === "sozluk";
  return item.itemType === "dictionaryEntry" || (item.itemType === "book" &&
    (dictionaryTitle(item.fields.title ?? "") || (!!item.fields.shortTitle && dictionaryTitle(item.fields.shortTitle))));
}

/** The item's citation system: as set in the editor, else recognised from the author and type. */
export function citeMode(item: Item | undefined): CiteMode {
  if (!item) return "normal";
  if (item.citeMode) return item.citeMode as CiteMode;
  if (isDictionary(item)) return "sozluk";
  const t = fold(`${item.fields.title ?? ""} ${item.fields.shortTitle ?? ""}`);
  if (isMeal(item.itemType, t, Boolean(item.fields.url?.trim()) && !item.creators.some((c) => c.creatorType === "author"))) return "kuran";
  if (/mukaddes|kutsal kitap|\bbible\b|\bincil\b|\btevrat\b/.test(t)) return "incil";
  if (item.itemType !== "book") return "normal";
  const author = fold(item.creators.find((c) => c.creatorType === "author")?.lastName ?? item.creators.find((c) => c.creatorType === "author")?.name ?? "").replace(/-/g, " ");
  const title = fold(item.fields.title ?? "");
  if (BAB.some((a) => author === a || author.endsWith(` ${a}`))) return "hadis-bab";
  if (NO.some((a) => author === a) || title.includes("muvatta")) return "hadis-no";
  if (CILT.some((a) => author === a) && title.includes("musned")) return "hadis-cilt";
  // The surname box holds another part of the name ("Müslim b. el-Haccâc" as Haccâc): a ṣaḥîḥ or sünen by Müslim, Ebû Dâvûd … all the same.
  if (/\b(sahih|sunen|camiu|cami)\b/.test(title)) {
    const a = item.creators.find((c) => c.creatorType === "author");
    const full = ` ${fold(`${a?.firstName ?? ""} ${a?.lastName ?? a?.name ?? ""}`).replace(/-/g, " ")} `;
    if (BAB.some((x) => full.includes(` ${x} `))) return "hadis-bab";
    if (NO.some((x) => full.includes(` ${x} `))) return "hadis-no";
  }
  return "normal";
}

/**
 * The locator İSNAD prints, from the parts typed in the citation pane.
 * Hadith kitâb/bâb uses CSL's "book" label: the İSNAD style then drops the
 * work's title in later notes ("Buhârî, “Menâḳıb”, 24").
 */
export function composeLocator(r: CiteRef, lang = "tr-TR"): { locator?: string; label?: string } | null {
  // Kur’ân and the Bible: CSL "verse" — the İSNAD style then prints only the place in later notes ("el-Enfâl 8/6.").
  if (r.sure) {
    const s = SURES.find(([n]) => String(n) === r.sure);
    const ayet = r.ayet?.trim();
    // A work written in English uses the English names of the same İSNAD table ("al-Baqara 2/4").
    const name = s ? (/^en/.test(lang) ? SURES_EN[s[0]] ?? s[2] : s[2]) : r.sure;
    return { locator: `${name} ${s ? s[0] : ""}${ayet ? `/${ayet}` : ""}`.replace(/\s+/g, " ").replace(" /", "/").trim(), label: "verse" };
  }
  if (r.kitap?.trim()) {
    const bab = r.bab?.trim();
    const cumle = r.cumle?.trim();
    // English works: the English abbreviation of the same table ("Gen.1:12" for "Yar.1:12").
    const book = BIBLE_BOOKS.find((b) => b[1] === r.kitap!.trim());
    const abbr = book && /^en/.test(lang) ? book[3] : r.kitap.trim();
    return { locator: `${abbr}${bab ?? ""}${cumle ? `:${cumle}` : ""}`, label: "verse" };
  }
  const vp = (vol?: string, page?: string) => (vol && page ? `${vol}/${page}` : (page ?? vol ?? ""));
  if (r.kitab?.trim()) {
    const n = r.bab?.trim();
    const tail = r.hadisNo?.trim() ? ` (No. ${r.hadisNo.trim()})` : r.paren?.trim() ? ` (${r.paren.trim()})` : "";
    return { locator: `“${r.kitab.trim()}”${n ? `, ${n}` : ""}${tail}`, label: "book" };
  }
  if (r.madde?.trim()) {
    const where = vp(r.volume?.trim(), r.locator?.trim());
    const name = r.madde.trim().replace(/^(?:“(.+)”|"(.+)")$/u, "$1$2").trim();
    return { locator: `“${name}”${where ? `, ${where}` : ""}`, label: "page" };
  }
  if (r.hadisNo?.trim()) {
    const where = vp(r.volume?.trim(), r.locator?.trim());
    return { locator: `${where}${where ? " " : ""}(No. ${r.hadisNo.trim()})`, label: "page" };
  }
  return null;
}
