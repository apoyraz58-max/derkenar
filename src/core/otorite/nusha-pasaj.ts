/**
 * Word'de metin versiyonu, yazma nüsha ve pasaj (W3.04, AC-W3.04-13; IFLA LRM, ADR-0006).
 *
 * - Versiyon (KV): saklanmaz, kayıttan belirlenimci türetilir: eser (KE) + tür (asıl/tercüme) +
 *   dil. Dil kayıtta yoksa "dil bilinmiyor" yazılır, tahmin edilmez.
 * - Nüsha (KN): kullanıcının fişi. Kütüphane ve demirbaş zorunlu; bilgi bir kataloğa/fihriste ya da
 *   kullanıcının kendi incelemesine dayanmalı ve hangisi olduğu ayrı tutulur ("katalog bilgisi"
 *   ile "nüsha incelendi" karıştırılmaz). Kimlik kütüphane + koleksiyon + demirbaştan türetilir:
 *   aynı mecmuadaki başka eser aynı nüsha kimliğini alır.
 * - Pasaj (KS): bir eserin belirli bir baskıdaki cilt/sayfası ya da bir nüshadaki varağı; kısa
 *   alıntı ve not. Baskıya özgü yer baskıda kalır.
 *
 * Fişler IndexedDB'nin mevcut meta deposunda (şema değişmez).
 */
import type { SourceRef } from "./kaynak.js";
import type { WorkRef } from "./eser-kayit.js";
import type { ExpressionType } from "./eser.js";
import { deriveId } from "./kimlik.js";
import { parseDate } from "./tarih.js";
import { normalize } from "../../../vefeyat/src/core/normalize.js";

export const MANUSCRIPTS_KEY = "otorite:nushalar";
export const PASSAGES_KEY = "otorite:pasajlar";

// ---------------------------------------------------------------- versiyon

const LANG: Record<string, string> = {
  tr: "tr", tur: "tr", turkce: "tr", turkish: "tr",
  ar: "ar", ara: "ar", arapca: "ar", arabic: "ar",
  fa: "fa", per: "fa", fas: "fa", farsca: "fa", persian: "fa",
  ota: "ota", osmanlica: "ota", "osmanli turkcesi": "ota", "ottoman turkish": "ota",
  en: "en", eng: "en", ingilizce: "en", english: "en",
  de: "de", ger: "de", deu: "de", almanca: "de", german: "de",
  fr: "fr", fre: "fr", fra: "fr", fransizca: "fr", french: "fr",
  ur: "ur", urd: "ur", urduca: "ur", urdu: "ur",
};
const LANG_LABEL: Record<string, string> = { tr: "Türkçe", ar: "Arapça", fa: "Farsça", ota: "Osmanlıca", en: "İngilizce", de: "Almanca", fr: "Fransızca", ur: "Urduca" };

/** Kayıttaki dil yazımı → kısa kod; tanınmazsa boş (tahmin edilmez). */
export function languageCode(raw: string | undefined): string {
  const k = normalize(raw ?? "").trim();
  // "en-US", "tr_TR": önce bütün yazım, sonra ilk parça.
  return LANG[k] ?? LANG[k.split(/[\s_-]/)[0] ?? ""] ?? "";
}

export interface VersionRef {
  id: string;
  type: Extract<ExpressionType, "asil" | "tercume">;
  language: string;
  label: string;
}

/** Bir baskının versiyonu: mütercimi olan tercüme, olmayan asıl; dil kaydın dil alanından. */
export function versionOf(work: WorkRef, translated: boolean, language: string | undefined): VersionRef {
  const type = translated ? "tercume" : "asil";
  const lang = languageCode(language);
  const label = `${lang ? `${LANG_LABEL[lang]} ` : ""}${type === "tercume" ? "tercüme" : "asıl"}${lang ? "" : " (dil bilinmiyor)"}`;
  return { id: deriveId("versiyon", "kunye-word", `${work.key}|${type}|${lang}`), type, language: lang, label };
}

// ---------------------------------------------------------------- nüsha

export interface StoredManuscript {
  key: string;
  /** KN: kütüphane + koleksiyon + demirbaştan. */
  id: string;
  work: WorkRef;
  library: string;
  collection?: string;
  shelfmark: string;
  /** "1b-85a" gibi. */
  folios?: string;
  copyist?: string;
  /** İstinsah tarihi, kaynağın yazdığı gibi (tarih olarak okunabilmeli). */
  copied?: string;
  /** Bilginin dayanağı: katalog/fihrist ve/veya kullanıcının kendi incelemesi. */
  source?: SourceRef;
  inspected: boolean;
  note?: string;
  at: string;
}

const clean = (s: string | undefined): string => (s ?? "").replace(/\s+/g, " ").trim();
const newKey = (at: string) => `${at}-${Math.random().toString(36).slice(2, 8)}`;

export const manuscriptIdOf = (library: string, collection: string | undefined, shelfmark: string): string =>
  deriveId("nusha", "kunye-word", [library, collection ?? "", shelfmark].map((x) => normalize(x)).join("|"));

export interface ManuscriptDraft {
  work: WorkRef;
  library: string;
  collection?: string;
  shelfmark: string;
  folios?: string;
  copyist?: string;
  copied?: string;
  source?: SourceRef;
  inspected: boolean;
  note?: string;
}

export function draftManuscript(d: ManuscriptDraft): { ok: true; manuscript: Omit<StoredManuscript, "key" | "at"> } | { ok: false; reason: string } {
  const library = clean(d.library), shelfmark = clean(d.shelfmark), collection = clean(d.collection);
  if (!library) return { ok: false, reason: "Nüshanın bulunduğu kütüphaneyi yazın." };
  if (!shelfmark) return { ok: false, reason: "Nüshanın demirbaş (arşiv) numarasını yazın." };
  for (const [label, v] of [["Kütüphane", library], ["Koleksiyon", collection], ["Demirbaş", shelfmark], ["Varak", d.folios], ["Müstensih", d.copyist], ["Not", d.note]] as const)
    if (clean(v).length > 300) return { ok: false, reason: `${label} çok uzun (en çok 300 harf).` };
  const folios = clean(d.folios);
  if (folios && !/^\d+\s*[ab]?\s*(?:[-–]\s*\d+\s*[ab]?)?$/i.test(folios)) return { ok: false, reason: `Varak aralığı anlaşılamadı: ${folios} (ör. 1b-85a).` };
  const copied = clean(d.copied);
  if (copied && !parseDate(copied).range) return { ok: false, reason: `İstinsah tarihi anlaşılamadı: ${copied}. Takvimi belirtin (ör. 890/1485 ya da h. 890).` };
  const title = clean(d.source?.title);
  if (!title && !d.inspected) return { ok: false, reason: "Nüsha bilgisi bir kataloğa ya da fihriste veya kendi incelemenize dayanmalı: kaynağı yazın ya da \"Nüshayı kendim inceledim\"i işaretleyin." };
  const source = title && d.source ? { ...d.source, title, volume: clean(d.source.volume) || undefined, page: clean(d.source.page) || undefined } : undefined;
  return {
    ok: true,
    manuscript: {
      id: manuscriptIdOf(library, collection, shelfmark), work: d.work, library, shelfmark, inspected: d.inspected,
      ...(collection ? { collection } : {}), ...(folios ? { folios: folios.replace(/\s+/g, "") } : {}), ...(clean(d.copyist) ? { copyist: clean(d.copyist) } : {}),
      ...(copied ? { copied } : {}), ...(source ? { source } : {}), ...(clean(d.note) ? { note: clean(d.note) } : {}),
    },
  };
}

/** Aynı eser + aynı nüsha kimliği: yeni fiş eskisinin yerine geçer (bilgi güncellenir). */
export function addManuscript(list: readonly StoredManuscript[], m: Omit<StoredManuscript, "key" | "at">, at = new Date().toISOString()): StoredManuscript[] {
  return [...list.filter((x) => !(x.id === m.id && x.work.id === m.work.id)), { ...m, key: newKey(at), at }];
}

export const manuscriptLabel = (m: Pick<StoredManuscript, "library" | "collection" | "shelfmark">): string =>
  [m.library, m.collection, m.shelfmark].filter(Boolean).join(", ");

export const manuscriptsOfWork = (list: readonly StoredManuscript[], workId: string): StoredManuscript[] => list.filter((m) => m.work.id === workId);

/** Aynı nüshada (mecmua) kayıtlı başka eserler. */
export const sameVolume = (list: readonly StoredManuscript[], m: StoredManuscript): StoredManuscript[] => list.filter((x) => x.id === m.id && x.work.id !== m.work.id);

// ---------------------------------------------------------------- pasaj

export type PassageAt =
  | { edition: string; label: string; volume?: string; page: string; endPage?: string }
  | { manuscript: string; label: string; folio: string; endFolio?: string };

export interface StoredPassage {
  key: string;
  /** KS: eser + yerden. */
  id: string;
  work: WorkRef;
  at: PassageAt;
  quote?: string;
  note?: string;
  saved: string;
}

const FOLIO = /^\d+\s*[ab]$/i;

/** Pasaj yerinin okunur hâli: "Dâru'l-Kütübi'l-ʿİlmiyye 1993, 2/45-47" ya da "Süleymaniye, Fatih 1234, vr. 12a-13b". */
export function passageLocation(p: PassageAt): string {
  if ("edition" in p) return `${p.label}, ${p.volume ? `${p.volume}/` : ""}${p.page}${p.endPage ? `-${p.endPage}` : ""}`;
  return `${p.label}, vr. ${p.folio}${p.endFolio ? `-${p.endFolio}` : ""}`;
}

export interface PassageDraft {
  work: WorkRef;
  /** Baskı (kütüphane kaydı) ya da nüsha. */
  place: { edition: string; label: string } | { manuscript: string; label: string };
  volume?: string;
  start: string;
  end?: string;
  quote?: string;
  note?: string;
}

export function draftPassage(d: PassageDraft): { ok: true; passage: Omit<StoredPassage, "key" | "saved"> } | { ok: false; reason: string } {
  const start = clean(d.start).replace(/\s+/g, ""), end = clean(d.end).replace(/\s+/g, ""), volume = clean(d.volume);
  if (clean(d.quote).length > 1000) return { ok: false, reason: "Alıntı çok uzun (en çok 1.000 harf); pasajın yerini ve kısa bir alıntıyı yazın." };
  if (clean(d.note).length > 300) return { ok: false, reason: "Not çok uzun (en çok 300 harf)." };
  let at: PassageAt;
  if ("edition" in d.place) {
    if (!/^[0-9ivxlcdm]+$/i.test(start)) return { ok: false, reason: "Pasajın sayfasını yazın (ör. 45)." };
    if (end && !/^[0-9ivxlcdm]+$/i.test(end)) return { ok: false, reason: `Bitiş sayfası anlaşılamadı: ${end}.` };
    if (volume && !/^[0-9ivxlcdm]+$/i.test(volume)) return { ok: false, reason: `Cilt anlaşılamadı: ${volume}.` };
    at = { edition: d.place.edition, label: d.place.label, page: start, ...(volume ? { volume } : {}), ...(end && end !== start ? { endPage: end } : {}) };
  } else {
    if (!FOLIO.test(start)) return { ok: false, reason: "Varağı yüzüyle yazın (ör. 12a ya da 12b)." };
    if (end && !FOLIO.test(end)) return { ok: false, reason: `Bitiş varağı anlaşılamadı: ${end} (ör. 13b).` };
    at = { manuscript: d.place.manuscript, label: d.place.label, folio: start.toLowerCase(), ...(end && end !== start ? { endFolio: end.toLowerCase() } : {}) };
  }
  const where = "edition" in at ? `b:${at.edition}|${at.volume ?? ""}|${at.page}|${at.endPage ?? ""}` : `n:${at.manuscript}|${at.folio}|${at.endFolio ?? ""}`;
  return { ok: true, passage: { id: deriveId("pasaj", "kunye-word", `${d.work.key}|${where}`), work: d.work, at, ...(clean(d.quote) ? { quote: clean(d.quote) } : {}), ...(clean(d.note) ? { note: clean(d.note) } : {}) } };
}

/** Aynı yer (aynı KS): yeni fiş eskisinin yerine geçer. */
export function addPassage(list: readonly StoredPassage[], p: Omit<StoredPassage, "key" | "saved">, at = new Date().toISOString()): StoredPassage[] {
  return [...list.filter((x) => x.id !== p.id), { ...p, key: newKey(at), saved: at }];
}

export const passagesOfWork = (list: readonly StoredPassage[], workId: string): StoredPassage[] => list.filter((p) => p.work.id === workId);

// ---------------------------------------------------------------- depodan okuma

const isStr = (v: unknown): v is string => typeof v === "string";
const isWork = (v: unknown): v is WorkRef => !!v && typeof v === "object" && /^KE-/.test(String((v as WorkRef).id)) && isStr((v as WorkRef).key) && isStr((v as WorkRef).title) && isStr((v as WorkRef).author);

export function parseManuscripts(value: unknown): StoredManuscript[] {
  if (!Array.isArray(value)) return [];
  return value.filter((m): m is StoredManuscript => !!m && typeof m === "object" && isStr(m.key) && isStr(m.at) && /^KN-/.test(String(m.id)) && isWork(m.work)
    && isStr(m.library) && !!m.library.trim() && isStr(m.shelfmark) && !!m.shelfmark.trim() && typeof m.inspected === "boolean"
    && (m.inspected || (!!m.source && isStr(m.source.title) && !!m.source.title.trim()))).slice(0, 5000);
}

export function parsePassages(value: unknown): StoredPassage[] {
  if (!Array.isArray(value)) return [];
  return value.filter((p): p is StoredPassage => {
    if (!p || typeof p !== "object" || !isStr(p.key) || !isStr(p.saved) || !/^KS-/.test(String(p.id)) || !isWork(p.work) || !p.at || typeof p.at !== "object" || !isStr(p.at.label)) return false;
    return "edition" in p.at ? isStr(p.at.edition) && isStr(p.at.page) && !!p.at.page : "manuscript" in p.at && /^KN-/.test(String(p.at.manuscript)) && isStr(p.at.folio) && FOLIO.test(p.at.folio);
  }).slice(0, 5000);
}
