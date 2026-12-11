/**
 * Künye Connector'ın masaüstü tarafı (veri işçisinde çalışır): tarayıcı eklentisinin
 * gönderdiği adayı kütüphane ve yerleşik katalogla karşılaştırır, kullanıcı onayladıktan
 * sonra mükerrer açmadan kaydeder. Ağ isteği yapmaz (katalog parçaları dışında, o da
 * "çevrimiçi katalog" ayarına bağlıdır); PDF indirme ana süreçtedir.
 */
import { cleanBackupItem } from "../../src/core/exporters.js";
import { findDuplicates } from "../../src/core/library.js";
import { diaSlug } from "../../src/core/sayfa-kunye.js";
import { type Item, newKey, now } from "../../src/core/zotero.js";
import type { CatalogService } from "./katalog.js";
import { IdentityIndex } from "./kimlik-dizini.js";
import type { LibraryService } from "./servis.js";

export interface ConnectorCandidate {
  item: Item;
  doi?: string;
  isbn?: string[];
}

export interface Suggestion {
  /** "dia" | "makale" | "kitap": yerleşik katalogdaki eşi. */
  from: string;
  item: Item;
}

export interface CheckResult {
  /** Kütüphanede zaten olan kayıt: yeni kayıt açılmaz. */
  existing?: { key: string; title: string };
  /** Yerleşik katalogdaki eşleri (künyesi doğrulanmış); kullanıcı seçerse onun künyesi kaydedilir. */
  suggestions: Suggestion[];
}

const titleWords = (t: string) => t.split(/\s+/).slice(0, 8).join(" ");

/** Her kütüphane için tek dizin (veri işçisinde bir kütüphane açıktır). */
const indexes = new WeakMap<LibraryService, IdentityIndex>();
const indexOf = (lib: LibraryService) => {
  let i = indexes.get(lib);
  if (!i) indexes.set(lib, (i = new IdentityIndex(lib)));
  return i;
};

/** Aday kütüphanede var mı, yerleşik katalogda eşi var mı. */
export async function checkCandidate(lib: LibraryService, cat: CatalogService, c: ConnectorCandidate): Promise<CheckResult> {
  const suggestions: Suggestion[] = [];
  const url = c.item.fields.url ?? "";
  if (diaSlug(url)) {
    const path = decodeURIComponent(new URL(url).pathname.replace(/^\/+/, "")) + decodeURIComponent(new URL(url).hash);
    for (const h of cat.diaByWeb(path)) suggestions.push({ from: "dia", item: h.item });
  } else if (c.item.fields.title) {
    const hits = await cat.search(titleWords(c.item.fields.title), 10);
    for (const [from, list] of [["makale", hits.articles], ["kitap", hits.books]] as const) {
      for (const it of list) {
        const sameDoi = c.doi && it.fields.DOI && it.fields.DOI.toLowerCase() === c.doi.toLowerCase();
        if (sameDoi || findDuplicates([{ ...it, itemType: c.item.itemType }, c.item]).length) suggestions.push({ from, item: it });
      }
    }
  }
  const index = indexOf(lib);
  for (const p of [c.item, ...suggestions.map((s) => s.item)]) {
    const same = index.find(p);
    if (same) return { existing: { key: same.key, title: same.fields.title ?? "" }, suggestions };
  }
  return { suggestions };
}

export interface SaveResult {
  key: string;
  created: boolean;
  title: string;
}

/**
 * Kullanıcının onayladığı künyeyi kaydeder. Kütüphanede eşi varsa yeni kayıt açılmaz, var olan
 * döner (sayfa adresi bağlantı olarak eklenir). Anahtar yeniden üretilir; kaynak "connector".
 */
export function saveCandidate(lib: LibraryService, raw: Item, collection?: string): SaveResult {
  const item = cleanBackupItem({ ...raw, key: newKey(), dateAdded: now(), dateModified: now() });
  if (!item) throw new Error("Künye geçersiz.");
  item.source = raw.source === "yerlesik:makale" || raw.source === "yerlesik:kitap" || /^dia/.test(raw.source) ? raw.source : "connector";
  item.deleted = false;
  const same = indexOf(lib).find(item);
  if (same) {
    const url = item.fields.url;
    if (url && !(same.attachments ?? []).some((a) => a.url === url) && same.fields.url !== url) lib.addLink(same.key, url, "Kaynak sayfa");
    return { key: same.key, created: false, title: same.fields.title ?? "" };
  }
  if (collection) item.collections = [collection];
  const saved = lib.save(item);
  return { key: saved.key, created: true, title: saved.fields.title ?? "" };
}
