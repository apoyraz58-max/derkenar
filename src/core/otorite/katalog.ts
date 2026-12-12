/**
 * Otoritenin katalogla ve kişisel kütüphaneyle güvenli bütünleşmesi (ADR-0006).
 *
 * - Katalogdaki bir kitap kaydı bir baskıdır (Manifestation). Kimliği katalog kayıt
 *   numarasından türetilir: aynı katalog kaydı her zaman aynı KB kimliğini verir.
 * - Soyut eser katalogdan kendiliğinden kurulmaz: aynı başlık ve müellifli kayıtlar yalnız
 *   "aynı eserin baskıları olabilir" diye önerilir; eser kullanıcı onayıyla kurulur.
 * - Katkıda bulunan şahsa bağ yalnız tek ve tam ad eşleşmesinde önerilir ve "muhtemel"
 *   kesinlikle kaydedilir; ad benzerliği şahısları birleştirmez.
 * - Şahsın bibliyografyası: kendi eserleri (nispet ve katkı) ile başlığında adı geçen
 *   çalışmalar ayrı tutulur; ikincisi "hakkında" diye kesinleştirilmez.
 */
import { nameKey, skeleton } from "./ad.js";
import { type ExternalId, deriveId } from "./kimlik.js";
import type { Claim } from "./kaynak.js";
import { type PersonRecord, nameKeys } from "./sahis.js";
import type { ManifestationRecord, WorkRecord } from "./eser.js";

/** Katalog kaydının otoriteye gereken kısmı (src/core/builtin.ts BookRec'ten). */
export interface CatalogBook {
  /** Katalog kayıt numarası ("KTP26TUW3L4R6"). */
  id: string;
  title: string;
  creators: { family: string; given?: string; role: "author" | "editor" | "translator" }[];
  publisher?: string;
  place?: string;
  year?: string;
  edition?: string;
  volumes?: string;
  isbn?: string;
  doi?: string;
  language?: string;
}

/** BookRec dizisinden (yerleşik katalog biçimi). */
export function bookFromRec(r: readonly string[]): CatalogBook {
  const role = { a: "author", e: "editor", t: "translator" } as const;
  const creators = (r[1] ?? "").split(";").filter(Boolean).map((p) => {
    const [family = "", given = "", ro = "a"] = p.split("|");
    return { family, ...(given ? { given } : {}), role: role[ro as keyof typeof role] ?? "author" };
  });
  const v = (i: number) => (r[i] ? r[i] : undefined);
  return { id: r[0] ?? "", title: r[2] ?? "", creators, publisher: v(3), place: v(4), year: v(5), edition: v(6), volumes: v(7), isbn: v(9), doi: v(10), language: v(11) };
}

/** Katalog kaydından baskı kimliği (belirlenimci). */
const bookNumber = /^KTP[0-9A-Z]{10}$/;
export function manifestationIdOf(catalogId: string): string {
  if (!bookNumber.test(catalogId)) throw new Error("Geçersiz kitap kayıt numarası.");
  return deriveId("baski", "katalog", catalogId);
}

/**
 * Katalog kaydını baskı kaydına çevirir. Versiyon/eser bağı yoktur (`expression` boş):
 * kullanıcı onaylayınca kurulur. Kütüphanede bu katalog kaydından eklenmiş kayıtlar `itemKeys`'e girer.
 */
export function manifestationFromBook(b: CatalogBook, itemKeys: string[] = []): ManifestationRecord {
  return {
    id: manifestationIdOf(b.id),
    expression: "",
    type: "baski",
    editors: [],
    ...(b.publisher ? { publisher: b.publisher } : {}),
    ...(b.place ? { place: b.place } : {}),
    ...(b.year ? { year: b.year } : {}),
    ...(b.edition ? { edition: b.edition } : {}),
    ...(b.volumes && /^\d+$/.test(b.volumes) ? { volumes: Number(b.volumes) } : {}),
    itemKeys,
    modified: new Date().toISOString(),
  };
}

/** Kütüphane kaydının katalog kökeni: "Kaynak: Künye kitap kataloğu, kayıt no. KTP…" satırından. */
export function catalogIdOfItem(extra: string | undefined): string | null {
  const prefix = "Kaynak: Künye kitap kataloğu, kayıt no.";
  let id: string | null = null;
  for (const line of (extra ?? "").split(/\r?\n/)) {
    if (!line.trim().startsWith(prefix)) continue;
    const value = line.trim().slice(prefix.length).trim();
    if (!bookNumber.test(value) || (id && id !== value)) return null;
    id = value;
  }
  return id;
}

const display = (c: CatalogBook["creators"][number]): string => (c.given ? `${c.given} ${c.family}` : c.family);

/** Eser gruplama anahtarı: başlık + ilk müellifin ad iskeleti. Yalnız öneri içindir. */
export function workGroupKey(b: CatalogBook): string {
  const author = b.creators.find((c) => c.role === "author");
  const title = nameKey(b.title.replace(/\s*[:;(].*$/, "")).replace(/^(?:el|al|the|a|an) /, "");
  return `${title}|${author ? skeleton(display(author)) : ""}`;
}

/** "Aynı eserin farklı baskıları olabilir" önerileri (iki ve daha çok kayıt). */
export function editionGroups(books: Iterable<CatalogBook>): { key: string; books: CatalogBook[] }[] {
  const by = new Map<string, CatalogBook[]>();
  for (const b of books) {
    const k = workGroupKey(b);
    if (k.startsWith("|") || k.endsWith("|")) continue;
    const list = by.get(k) ?? [];
    if (!list.some((book) => book.id === b.id)) list.push(b);
    by.set(k, list);
  }
  return [...by].filter(([, l]) => l.length > 1).map(([key, books]) => ({ key, books }));
}

export interface CreatorLink {
  creator: CatalogBook["creators"][number];
  /** Önerilen şahıs; yoksa adaylar. */
  person?: string;
  candidates: string[];
  claim?: Claim<string>;
}

/**
 * Katkıda bulunanları otoritedeki şahıslara bağlar. Bağ yalnız tek adayda ve en az iki sözcüklü
 * tam ad eşleşmesinde önerilir; aksi hâlde adaylar kullanıcıya bırakılır.
 */
export function linkCreators(b: CatalogBook, find: (name: string) => readonly PersonRecord[]): CreatorLink[] {
  return b.creators.map((c) => {
    const forms = c.given ? [`${c.given} ${c.family}`, `${c.family}, ${c.given}`] : [c.family];
    const seen = new Map<string, PersonRecord>();
    for (const f of forms) for (const p of find(f)) if (!p.mergedInto) seen.set(p.id, p);
    const candidates = [...seen.keys()];
    const multiWord = forms[0]!.trim().split(/\s+/).length >= 2;
    if (candidates.length === 1 && multiWord && forms.some((f) => nameKeys(seen.get(candidates[0]!)!).includes(nameKey(f)))) {
      const person = candidates[0]!;
      return { creator: c, person, candidates, claim: { value: person, sources: [{ kind: "katalog", title: "Künye kitap kataloğu", note: `kayıt no. ${b.id}` }], certainty: "muhtemel", origin: "katalog", note: "ad eşleşmesiyle önerildi; doğrulanmadı" } };
    }
    return { creator: c, candidates };
  });
}

export interface BibEntry {
  id: string;
  title: string;
  type: "kitap" | "makale" | "tez" | "madde";
  year?: string;
  creators: string[];
}

/**
 * Şahsın yaşayan bibliyografyası: kendi eserleri (otoritedeki nispetler ve katkıda bulunan
 * olarak bağlandığı kayıtlar) ve başlığında adı geçen çalışmalar (makale, tez, kitap, ayrı ayrı).
 * "Başlığında adı geçen" bir çalışmanın şahıs hakkında olduğu kesinleştirilmez.
 */
export function bibliographyOf(p: PersonRecord, entries: Iterable<BibEntry>, authoredIds: ReadonlySet<string>, works: readonly WorkRecord[]): {
  own: WorkRecord[];
  authored: BibEntry[];
  mentioned: Record<BibEntry["type"], BibEntry[]>;
} {
  const keys = nameKeys(p).filter((k) => k.split(" ").length >= 2 || k.length >= 6);
  const mentioned: Record<BibEntry["type"], BibEntry[]> = { kitap: [], makale: [], tez: [], madde: [] };
  const authored: BibEntry[] = [];
  for (const e of entries) {
    if (authoredIds.has(e.id)) { authored.push(e); continue; }
    const t = ` ${nameKey(e.title)} `;
    if (keys.some((k) => t.includes(` ${k} `))) mentioned[e.type].push(e);
  }
  const own = works.filter((w) => !w.mergedInto && w.attributions.some((a) => a.value === p.id && !a.rejected));
  const byYear = (a: BibEntry, b: BibEntry) => (b.year ?? "").localeCompare(a.year ?? "");
  for (const list of Object.values(mentioned)) list.sort(byYear);
  return { own, authored: authored.sort(byYear), mentioned };
}

// ---------------------------------------------------------------- eski masaüstü eserleri

/** Adım 9A'nın masaüstü eser kaydı (`desktop/kutuphane/belge.ts` Work). */
export interface LegacyWork {
  key: string;
  title: string;
  creator?: string;
  note?: string;
  dateModified: string;
}

/**
 * Eski eser kaydını otorite kaydına çevirir. Kimlik eski anahtardan türetilir: belgelerdeki
 * `workKey` bağları `legacyWorkId(key)` ile aynı esere varır, eski kayıt silinmeden okunur.
 * Eski kayıttaki müellif yalnız metindir; şahsa bağ kurulmaz (kullanıcı onayı gerekir).
 */
export const legacyWorkId = (key: string): string => deriveId("eser", "kunye-masaustu", key);

export function fromLegacyWork(w: LegacyWork): WorkRecord & { legacy: { key: string; creator?: string; note?: string } } {
  return {
    id: legacyWorkId(w.key),
    titles: [{ type: "meshur", value: w.title }],
    attributions: [],
    composed: [],
    subjects: [],
    relations: [],
    external: [] as ExternalId[],
    modified: w.dateModified,
    legacy: { key: w.key, ...(w.creator ? { creator: w.creator } : {}), ...(w.note ? { note: w.note } : {}) },
  };
}
