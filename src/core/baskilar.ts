/**
 * Künye ID Word yüzeyi (W3.04): bir eserin baskıları ve belgeye özgü baskı tercihi.
 *
 * - Eser anahtarı (alt başlıksız başlık + ilk müellifin soyadı iskeleti; "el-Gazzali" ile
 *   "Gazzâlî" aynı) yalnız öneri içindir:
 *   aynı anahtarlı baskılar "aynı eser olabilir" diye birlikte gösterilir, hiçbir kayıt
 *   birleştirilmez (AC-11D-2). Tercüme ve farklı başlıklı neşirler bu anahtarla yakalanmaz.
 * - Katalog kaydının baskı kimliği katalog numarasından belirlenimci türetilir (`manifestationIdOf`).
 * - Belgeye özgü tercih yalnız sonraki atıflarda öneri olarak kullanılır: var olan atıfların kaydı,
 *   cildi ve sayfası değişmez (AC-11C-3).
 *
 * Otorite çekirdeğini içe aktardığı için görev bölmesinde istek üzerine yüklenir.
 */
import { type BookRec, BOOK_VERIFIED_HOW, bookCreators, bookDisputes } from "./builtin.js";
import { nameKey, skeleton } from "./otorite/ad.js";
import { catalogIdOfItem, manifestationIdOf } from "./otorite/katalog.js";
import { type WorkRef, workIdOfKey } from "./otorite/eser-kayit.js";
import { type VersionRef, versionOf } from "./otorite/nusha-pasaj.js";
import { normalize } from "../../vefeyat/src/core/normalize.js";
import type { CiteRef } from "./types.js";
import { type Creator, type Item, titleOf, yearOf } from "./zotero.js";

/** Belgede eser anahtarı → tercih edilen baskının kütüphane kaydı. */
export type DocEditions = Record<string, { item: string; label: string; at: string }>;

export type EditionKind = "baski" | "tahkik" | "tercume";
export const EDITION_KIND_LABEL: Record<EditionKind, string> = { baski: "baskı", tahkik: "tahkik / neşir", tercume: "tercüme" };

export interface Edition {
  /** Kütüphane kaydının anahtarı ya da katalog numarası. */
  id: string;
  /** Kütüphanedeki kayıt (atıf buradan yapılır). */
  item?: Item;
  /** Yerleşik katalog kaydı (kütüphanede yoksa). */
  rec?: BookRec;
  /** Künye kitap kataloğu numarası (KTP…). */
  catalogId?: string;
  /** Künye baskı kimliği (katalog numarasından). */
  editionId?: string;
  /** Katalogdaki doğrulama yolu (iki, oclc, kutuphane, tek, ihtilaf). */
  how?: string;
  /** İki bağımsız kaynak, WorldCat ya da kütüphane kataloğuyla doğrulanmış katalog kaydı. */
  verified: boolean;
  disputed: boolean;
  kind: EditionKind;
  /** "İstanbul: Yayınevi, 2010, 3. bs., 2 cilt" */
  imprint: string;
  /** Muhakkik, hazırlayan ya da mütercim. */
  contributors: string;
}

const VERIFIED = new Set(["iki", "oclc", "kutuphane"]);
const EDITORS = new Set(["editor", "muhakkik", "hazirlayan", "seriesEditor"]);

const nameOf = (c: Creator) => c.name ?? [c.firstName, c.lastName].filter(Boolean).join(" ");

const ARTICLE = /^(?:el|al|eş|es|en|er|ed|ez|et|üs|ül|ul)[-\s‐]/i;

/** Müellifin soyadı (tek alanlı adda son sözcük), harf-i tarifsiz, ünsüz iskeleti. */
function authorKey(c: Creator | undefined): string {
  if (!c) return "";
  const family = c.lastName ?? (c.name ?? "").trim().split(/\s+/).at(-1) ?? "";
  return skeleton(family.replace(ARTICLE, ""));
}

/** Eser anahtarı: alt başlıksız başlık + ilk müellifin soyadı iskeleti; biri yoksa null. */
export function workKey(title: string, creators: readonly Creator[]): string | null {
  const t = nameKey(title.replace(/\s*[:;(].*$/, "")).replace(/^(?:el|al|the|a|an) /, "").trim();
  const a = authorKey(creators.find((c) => c.creatorType === "author" && (c.lastName || c.name)));
  return t && a ? `${t}|${a}` : null;
}

/** Kütüphane kaydının eser anahtarı; kitap değilse ya da başlık/müellif yoksa null. */
export function workKeyOfItem(item: Item): string | null {
  if (item.itemType !== "book" || item.deleted) return null;
  return workKey(item.fields.title ?? "", item.creators);
}

export function workKeyOfRec(r: BookRec): string | null {
  return workKey(r[2], bookCreators(r));
}

function kindOf(creators: readonly Creator[]): EditionKind {
  if (creators.some((c) => c.creatorType === "translator")) return "tercume";
  if (creators.some((c) => EDITORS.has(c.creatorType))) return "tahkik";
  return "baski";
}

function imprintOf(f: { place?: string; publisher?: string; date?: string; edition?: string; volumes?: string }): string {
  const pub = [f.place, f.publisher].filter(Boolean).join(": ");
  const ed = f.edition && /^\d+$/.test(f.edition) ? `${f.edition}. bs.` : f.edition;
  const vols = f.volumes && /^\d+$/.test(f.volumes) && Number(f.volumes) > 1 ? `${f.volumes} cilt` : "";
  return [pub, f.date, ed, vols].filter(Boolean).join(", ") || "basım bilgisi yok";
}

const contributorsOf = (creators: readonly Creator[]) =>
  creators
    .filter((c) => c.creatorType !== "author")
    .map((c) => `${{ translator: "trc.", muhakkik: "thk.", hazirlayan: "haz.", editor: "ed." }[c.creatorType] ?? c.creatorType} ${nameOf(c)}`)
    .join("; ");

function fromItem(item: Item): Edition {
  const catalogId = catalogIdOfItem(item.fields.extra) ?? undefined;
  const how = /^Doğrulama: (.+)$/m.exec(item.fields.extra ?? "")?.[1];
  const howKey = how ? Object.entries(BOOK_VERIFIED_HOW).find(([, v]) => v === how)?.[0] : undefined;
  return {
    id: item.key,
    item,
    ...(catalogId ? { catalogId, editionId: manifestationIdOf(catalogId) } : {}),
    ...(howKey ? { how: howKey } : {}),
    verified: howKey ? VERIFIED.has(howKey) : false,
    disputed: /^Kaynaklar arasında ihtilaf:/m.test(item.fields.extra ?? ""),
    kind: kindOf(item.creators),
    imprint: imprintOf({ place: item.fields.place, publisher: item.fields.publisher, date: item.fields.date, edition: item.fields.edition, volumes: item.fields.numberOfVolumes ?? item.fields.volume }),
    contributors: contributorsOf(item.creators),
  };
}

function fromRec(r: BookRec): Edition {
  const creators = bookCreators(r);
  return {
    id: r[0],
    rec: r,
    catalogId: r[0],
    editionId: manifestationIdOf(r[0]),
    how: r[12],
    verified: VERIFIED.has(r[12]),
    disputed: bookDisputes(r).length > 0 || r[12] === "ihtilaf",
    kind: kindOf(creators),
    imprint: imprintOf({ place: r[4], publisher: r[3], date: r[5], edition: r[6], volumes: r[7] }),
    contributors: contributorsOf(creators),
  };
}

const yearNum = (e: Edition) => Number(/\d{4}/.exec(e.item ? (e.item.fields.date ?? "") : (e.rec?.[5] ?? ""))?.[0] ?? 9999);

/**
 * Bir eserin bilinen baskıları: kütüphanedeki aynı anahtarlı kitaplar ve katalogda olup kütüphaneye
 * alınmamış kayıtlar. Sıra: kütüphanedekiler, doğrulanmış katalog kayıtları, ötekiler; her grupta yıla göre.
 */
export function editionsFor(key: string, library: readonly Item[], recs: readonly BookRec[]): Edition[] {
  const own = library.filter((i) => workKeyOfItem(i) === key).map(fromItem);
  const have = new Set(own.map((e) => e.catalogId).filter(Boolean));
  const seen = new Set<string>();
  const cat = recs.filter((r) => !have.has(r[0]) && !seen.has(r[0]) && seen.add(r[0]) && workKeyOfRec(r) === key).map(fromRec);
  const rank = (e: Edition) => (e.item ? 0 : e.verified ? 1 : 2);
  return [...own, ...cat].sort((a, b) => rank(a) - rank(b) || yearNum(a) - yearNum(b));
}

/**
 * Baskıları katalogda aramak için sorgu: başlığın (alt başlıksız) ilk anlamlı sözcükleri. Müellif
 * sorguya girmez (katalogda adı farklı yazılmış olabilir); eser anahtarı müellifi ayrıca denetler.
 */
export function editionQuery(item: Item): string {
  const title = (item.fields.title ?? "").replace(/\s*[:;(].*$/, "");
  return (title.match(/[\p{L}\p{N}]{2,}/gu) ?? []).filter((w) => !/^(el|al|the)$/i.test(w)).slice(0, 4).join(" ");
}

export function editionLabel(item: Item): string {
  const e = fromItem(item);
  return `${titleOf(item)} (${e.imprint}${e.contributors ? `; ${e.contributors}` : ""})`;
}

/** Belgede bu kaydın eseri için başka bir baskı tercih edilmişse o tercih. */
export function preferredOther(editions: DocEditions | undefined, item: Item): { key: string; item: string; label: string } | null {
  if (!editions) return null;
  const key = workKeyOfItem(item);
  const p = key ? editions[key] : undefined;
  return p && p.item !== item.key ? { key: key!, ...p } : null;
}

export function setPreferred(editions: DocEditions | undefined, item: Item, at = new Date().toISOString()): DocEditions {
  const key = workKeyOfItem(item);
  if (!key) return { ...editions };
  return { ...editions, [key]: { item: item.key, label: editionLabel(item), at } };
}

export function clearPreferred(editions: DocEditions | undefined, key: string): DocEditions {
  const next = { ...editions };
  delete next[key];
  return next;
}

export interface MixedEditions {
  key: string;
  title: string;
  /** Atıf yapılan baskılar ve her birinden kaç atıf. */
  uses: { item: Item; count: number; preferred: boolean }[];
}

/**
 * Belgede aynı eser olabilecek birden çok baskıya atıf yapılmış mı; ya da tercih edilen baskıdan
 * başkasına atıf var mı. Yalnız bildirir; atıfları değiştirmez.
 */
export function mixedEditions(refs: readonly CiteRef[], lookup: (key: string) => Item | undefined, editions?: DocEditions): MixedEditions[] {
  const by = new Map<string, Map<string, { item: Item; count: number }>>();
  for (const r of refs) {
    const item = lookup(r.id);
    const key = item && workKeyOfItem(item);
    if (!item || !key) continue;
    const m = by.get(key) ?? new Map();
    const u = m.get(item.key) ?? { item, count: 0 };
    u.count++;
    m.set(item.key, u);
    by.set(key, m);
  }
  const out: MixedEditions[] = [];
  for (const [key, m] of by) {
    const pref = editions?.[key]?.item;
    const uses = [...m.values()].map((u) => ({ ...u, preferred: u.item.key === pref }));
    if (uses.length > 1 || (pref && uses.some((u) => !u.preferred))) {
      uses.sort((a, b) => b.count - a.count || (yearOf(a.item) ?? "").localeCompare(yearOf(b.item) ?? ""));
      out.push({ key, title: titleOf(uses[0]!.item), uses });
    }
  }
  return out;
}

/** Kütüphane kaydının eseri (W3.04 eser ilişkileri): eser anahtarından türetilen KE. */
export function workRefOfItem(item: Item): WorkRef | null {
  const key = workKeyOfItem(item);
  if (!key) return null;
  const a = item.creators.find((c) => c.creatorType === "author" && (c.lastName || c.name));
  return { id: workIdOfKey(key), key, title: titleOf(item).replace(/\s*[:;].*$/, "").trim(), author: a ? (a.lastName ?? a.name ?? "") : "" };
}

/**
 * İlişkinin karşı tarafı için kütüphanedeki eserler: yazılan sözcüklerin hepsi başlıkta ya da
 * müellifte; aynı eserin baskıları tek satır. `except` açık eserin kimliği.
 */
export function findLibraryWorks(items: readonly Item[], q: string, except: string, limit = 8): WorkRef[] {
  const words = normalize(q).split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return [];
  const seen = new Set<string>([except]);
  const out: WorkRef[] = [];
  for (const it of items) {
    if (it.deleted || it.itemType !== "book") continue;
    // Boşluksuz karşılaştırma: "Kitâbü'l-Metin" (kitabu l metin) "kitabul" ile de bulunur.
    const hay = normalize(`${it.fields.title ?? ""} ${it.creators.map((c) => c.lastName ?? c.name ?? "").join(" ")}`).replace(/ /g, "");
    if (!words.every((w) => hay.includes(w))) continue;
    const ref = workRefOfItem(it);
    if (!ref || seen.has(ref.id)) continue;
    seen.add(ref.id);
    out.push(ref);
    if (out.length >= limit) break;
  }
  return out;
}

export const workRefLabel = (w: WorkRef): string => `${w.title}${w.author ? ` — ${w.author}` : ""}`;

/** Baskının metin versiyonu (KV): tercümesi olan tercüme; dil kaydın ya da katalog kaydının dili. */
export function editionVersion(e: Edition, work: WorkRef): VersionRef {
  return versionOf(work, e.kind === "tercume", e.item ? e.item.fields.language : e.rec?.[11]);
}

