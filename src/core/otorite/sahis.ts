/**
 * Şahıs otoritesi (İş paketi 11A, ADR-0006).
 *
 * - Her şahsın değişmez bir Künye ID'si (KP-…) vardır. DİA maddesi olan şahsın kimliği madde
 *   adresinden türetilir; kullanıcının eklediği şahsa rastgele kimlik verilir ve kullanıcının
 *   kendi otorite deposunda saklanır.
 * - Klasik şahıslar ad-soyad mantığına indirgenmez: ad parçaları türleriyle (ism, künye, lakap,
 *   nisbe, meşhur ad) saklanır. `family`/`given` yalnız çağdaş şahısta (`modern`) bulunur.
 * - Ad benzerliği tek başına birleştirme sebebi değildir. Otomatik birleştirme yalnız aynı güçlü
 *   dış kimlikle (DİA, Wikidata, VIAF, ISNI, ORCID) yapılır; çelişen dış kimlik ya da kesişmeyen
 *   ölüm tarihi birleştirmeyi engeller. Birleştirmede kimlik silinmez, hedefe yönlendirilir.
 */
import { localIdentity } from "../../../vefeyat/src/core/local-identity.js";
import { normalize } from "../../../vefeyat/src/core/normalize.js";
import { nameKey } from "./ad.js";
import { type Claim, type SourceRef, mergeClaims, preferred, sameSource } from "./kaynak.js";
import { type ExternalId, type ExternalScheme, deriveId, mintId, normalizeExternal } from "./kimlik.js";
import { type DateValue, overlaps, parseLifespan } from "./tarih.js";

export type NameType = "meshur" | "tam" | "ism" | "kunye" | "lakap" | "nisbe" | "nesep" | "arapca" | "tr" | "en" | "osmanli" | "varyant";
export type NameStandard = "DİA" | "EI3" | "IJMES" | "İSNAD";

/** Ad türlerinin arayüz adı. */
export const NAME_TYPE_LABEL: Record<NameType, string> = {
  meshur: "meşhur ad", tam: "tam ad", ism: "ism", kunye: "künye", lakap: "lakap", nisbe: "nisbe", nesep: "nesep",
  arapca: "Arapça", tr: "Türkçe akademik", en: "İngilizce akademik", osmanli: "Osmanlıca", varyant: "varyant",
};

export interface PersonName {
  type: NameType;
  value: string;
  /** "tr", "ar", "en", "ota" (Osmanlıca), "fa". */
  lang?: string;
  standard?: NameStandard;
  sources?: SourceRef[];
}

export type PlaceRole = "dogum" | "vefat" | "yasadi" | "tahsil" | "gorev" | "seyahat";
export interface PlaceValue {
  place: string;
  role: PlaceRole;
}
export interface InstitutionValue {
  name: string;
  role?: string;
  place?: string;
}

export type PersonOrigin = "dia" | "wikidata" | "sahislar" | "vefeyat-yerel" | "kullanici";

export interface PersonRecord {
  id: string;
  names: PersonName[];
  /** Çağdaş şahıs: ad-soyad ayrımı uygun (CSL family/given). Klasik şahısta yok. */
  modern?: { family: string; given?: string };
  birth: Claim<DateValue>[];
  death: Claim<DateValue>[];
  disciplines: Claim<string>[];
  /** Mezhep ve ilmî gelenek: kaynaklı olmalı (ADR-0006). */
  madhhab: Claim<string>[];
  traditions: Claim<string>[];
  places: Claim<PlaceValue>[];
  institutions: Claim<InstitutionValue>[];
  /** Terceme-i hâli bulunan biyografik kaynaklar (cilt/sayfa ile). */
  bioSources: SourceRef[];
  external: ExternalId[];
  description?: string;
  origin: PersonOrigin;
  /** Kaynak kayıtların izi ("dia:gazzali", "sahislar:gazzali|505/1111"): yeniden aktarım aynı kayda gelir. */
  provenance: string[];
  /** Birleştirildiyse hedef kimlik; kayıt silinmez. */
  mergedInto?: string;
  modified: string;
}

const now = (): string => new Date().toISOString();

export function emptyPerson(id: string, origin: PersonOrigin, meshur: string): PersonRecord {
  return { id, names: [{ type: "meshur", value: meshur }], birth: [], death: [], disciplines: [], madhhab: [], traditions: [], places: [], institutions: [], bioSources: [], external: [], origin, provenance: [], modified: now() };
}

export const displayName = (p: PersonRecord): string => p.names.find((n) => n.type === "meshur")?.value ?? p.names[0]?.value ?? p.id;

/** Şahsın arama için bütün adları (normalize edilmiş, tekrarsız). */
export function nameKeys(p: PersonRecord): string[] {
  return [...new Set(p.names.map((n) => nameKey(n.value)).filter((k) => k.length > 1))];
}

export const deathOf = (p: PersonRecord): DateValue | undefined => preferred(p.death)?.value;
export const birthOf = (p: PersonRecord): DateValue | undefined => preferred(p.birth)?.value;

// ---------------------------------------------------------------- katalog ve tablolardan

/** Vefeyât kataloğunun bir satırı (vefeyat/src/core/catalog.ts `Person`). */
export interface CatalogRow {
  shortName: string;
  fullName: string;
  originalName: string;
  deathDate: string;
  description: string;
  source: string;
}

/** Künye'nin Şahıslar tablosunun bir satırı (src/core/persons.ts `Person`). */
export interface TableRow {
  recordId?: string;
  dia: string;
  diaFull?: string;
  death?: string;
  ei3: string;
  ei3Full?: string;
  otto?: string;
  group: string;
  unsure?: boolean;
  link?: string;
}

/** Vefeyât'ın belgedeki "Kendi şahıslarım" kaydı. */
export interface LocalRow {
  identity?: string;
  shortName: string;
  fullName: string;
  deathDate: string;
  description: string;
}

const clean = (s: string | undefined): string => (s ?? "").replace(/\s+/g, " ").trim().replace(/^-+$/, "");

/** Bir adresten güçlü dış kimlik (DİA ya da Wikidata). */
export function externalFromUrl(url: string): ExternalId | null {
  const dia = /islamansiklopedisi\.org\.tr\//.test(url) ? normalizeExternal("dia", url.replace(/[#?].*$/, "")) : null;
  if (dia) return { scheme: "dia", value: dia };
  const wd = /wikidata\.org\//.test(url) ? normalizeExternal("wikidata", url) : null;
  return wd ? { scheme: "wikidata", value: wd } : null;
}

/** Güçlü dış kimlikten türetilen Künye ID (DİA önce gelir). */
export function idFromExternal(ext: readonly ExternalId[]): string | null {
  const dia = ext.find((e) => e.scheme === "dia");
  if (dia) return deriveId("sahis", "dia", dia.value);
  const wd = ext.find((e) => e.scheme === "wikidata");
  return wd ? deriveId("sahis", "wikidata", wd.value) : null;
}

// Aynı satırla tekrar liste açıldığında SHA-256 hesabını yineleme.
// Kaynak izi değişirse eski kimlik kullanılamaz. Satır bırakılınca giriş de bırakılır.
const derived = new WeakMap<object, { key: string; id: string }>();
function rowId(row: object, key: string, derive: () => string): string {
  const previous = derived.get(row);
  if (previous?.key === key) return previous.id;
  const id = derive();
  derived.set(row, { key, id });
  return id;
}

/** Katalog satırı → şahıs kaydı. Kalıcı adresi olmayan satır null (kimliksiz kayıt üretilmez). */
export function fromCatalog(row: CatalogRow): PersonRecord | null {
  const ext = externalFromUrl(row.source);
  if (!ext) return null;
  const id = rowId(row, ext.scheme + ":" + ext.value, () => idFromExternal([ext])!);
  const src: SourceRef = ext.scheme === "dia" ? { kind: "dia", title: `DİA, "${clean(row.shortName)}" maddesi`, url: row.source.replace(/#.*$/, "") } : { kind: "wikidata", title: `Wikidata ${ext.value}`, url: `https://www.wikidata.org/wiki/${ext.value}` };
  const p = emptyPerson(id, ext.scheme === "dia" ? "dia" : "wikidata", clean(row.shortName));
  p.names[0]!.standard = ext.scheme === "dia" ? "DİA" : undefined;
  p.names[0]!.sources = [src];
  if (clean(row.fullName)) p.names.push({ type: "tam", value: clean(row.fullName), lang: "tr", standard: "DİA", sources: [src] });
  if (clean(row.originalName)) p.names.push({ type: "arapca", value: clean(row.originalName), lang: "ar", sources: [src] });
  const life = parseLifespan(row.deathDate);
  if (life.death) p.death.push({ value: life.death, sources: [src], certainty: "kuvvetli", origin: "katalog" });
  if (life.birth) p.birth.push({ value: life.birth, sources: [src], certainty: "kuvvetli", origin: "katalog" });
  if (clean(row.description)) p.description = clean(row.description);
  p.external.push(ext);
  p.bioSources.push(src);
  p.provenance.push(`${ext.scheme}:${ext.value}`);
  return p;
}

export const tableKey = (r: TableRow): string => r.recordId ? `sahislar:id:${r.recordId}` : `sahislar:${normalize(r.dia)}|${clean(r.death)}`;
export function localExternal(row: LocalRow): ExternalId | null {
  return row.identity && /^wd:Q[1-9]\d{0,11}$/.test(row.identity)
    ? { scheme: "wikidata", value: row.identity.slice(3) } : null;
}

export const localKey = (r: LocalRow): string => `vefeyat-yerel:${localIdentity(r)}`;

/** Eski tekil izleri koru. Adaşlarda satır sırası kimlik belirlemez. */
export function tableKeys(rows: readonly TableRow[]): Map<TableRow, string> {
  const first = new Map<string, string>();
  const ambiguous = new Set<string>();
  const keys = new Map<TableRow, string>();
  for (const row of rows) {
    const key = tableKey(row);
    keys.set(row, key);
    if (row.link && externalFromUrl(row.link)) continue;
    const full = clean(row.diaFull);
    const known = first.get(key);
    if (known === undefined) first.set(key, full);
    else if (known !== full) ambiguous.add(key);
  }
  if (!ambiguous.size) return keys;
  for (const [row, key] of keys) {
    if (ambiguous.has(key) && !(row.link && externalFromUrl(row.link))) {
      keys.set(row, key + "|tam:" + clean(row.diaFull));
    }
  }
  return keys;
}

function tablePerson(r: TableRow, id: string, key: string): PersonRecord {
  const src: SourceRef = { kind: "kullanici", title: "Şahıslar tablosu" };
  const p = emptyPerson(id, "sahislar", clean(r.dia));
  p.names[0]!.standard = "DİA";
  p.names[0]!.sources = [src];
  tableNames(r, p, src);
  const d = parseLifespan(clean(r.death));
  if (d.death) p.death.push({ value: d.death, sources: [src], certainty: "muhtemel", origin: "sahislar" });
  if (d.birth) p.birth.push({ value: d.birth, sources: [src], certainty: "muhtemel", origin: "sahislar" });
  if (r.group) p.description = r.group;
  const ext = r.link ? externalFromUrl(r.link) : null;
  if (ext) p.external.push(ext);
  p.provenance.push(key);
  return p;
}

function tableNames(r: TableRow, p: PersonRecord, src: SourceRef): void {
  const add = (n: PersonName) => {
    if (n.value && !p.names.some((x) => x.type === n.type && x.value === n.value)) p.names.push({ ...n, sources: [src] });
  };
  add({ type: "tam", value: clean(r.diaFull), lang: "tr", standard: "DİA" });
  add({ type: "en", value: clean(r.ei3), lang: "en", standard: "EI3" });
  add({ type: "en", value: clean(r.ei3Full), lang: "en", standard: "EI3" });
  add({ type: "osmanli", value: clean(r.otto), lang: "ota", standard: "EI3" });
}

export interface UnifyResult {
  /** Bütün kayıtlar (var olanlar güncellenmiş, yenileri eklenmiş). */
  records: PersonRecord[];
  /** Ad ve tarih bakımından aynı olabilecek, ama güçlü kimliği olmadığı için birleştirilmeyen çiftler. */
  candidates: { a: string; b: string; reason: string }[];
  added: number;
  updated: number;
}

/** Kaynak izinden belirlenimci şahıs kimliği: aynı tablo satırı her bilgisayarda aynı kimliği alır. */
export const ownIdOf = (provenance: string): string => deriveId("sahis", "kunye-kendi", provenance);

/**
 * Katalog, Şahıslar tablosu ve Vefeyât'ın yerel şahıslarını tek otoritede toplar.
 * - Var olan kayda yalnız aynı kaynak izi (provenance) ya da aynı güçlü dış kimlikle eklenir.
 * - Kalıcı adresi olmayan tablo ve yerel satırlar ayrı kayıt olur; adı ve ölüm tarihi bir
 *   katalog kaydına uyuyorsa yalnız "aday" olarak bildirilir, birleştirilmez.
 * İşlem belirlenimcidir: aynı girdi iki kez verilirse ikinci sefer kayıt eklemez.
 */
export function unify(input: { deferCandidates?: boolean; existing?: readonly PersonRecord[]; catalog?: readonly CatalogRow[]; table?: readonly TableRow[]; local?: readonly LocalRow[]; mint?: () => string; idOf?: (provenance: string) => string }): UnifyResult {
  const mint = input.mint ?? (() => mintId("sahis"));
  /** Dış kimliği olmayan tablo ve yerel satırın kimliği: verilmişse kaynak izinden türetilir (ADR-0006 §2). */
  const own = (key: string): string => input.idOf?.(key) ?? mint();
  const byId = new Map<string, PersonRecord>();
  const byProv = new Map<string, PersonRecord>();
  const byExt = new Map<string, PersonRecord>();
  const extKey = (e: ExternalId) => `${e.scheme}:${e.value}`;
  const index = (p: PersonRecord) => {
    byId.set(p.id, p);
    if (p.mergedInto) return;
    for (const k of p.provenance) {
      if (p.external.length && k.startsWith("sahislar:")) continue;
      byProv.set(k, p);
    }
    for (const e of p.external) byExt.set(extKey(e), p);
  };
  for (const p of input.existing ?? []) {
    if (byId.has(p.id)) throw new Error("Şahıs kimliği birden fazla kayıtta var.");
    if (!p.mergedInto && p.external.some((e) => byExt.has(extKey(e)))) {
      throw new Error("Dış kimlik birden fazla şahsa bağlı.");
    }
    index(structuredClone(p));
  }
  let added = 0, updated = 0;

  for (const row of input.catalog ?? []) {
    const p = fromCatalog(row);
    if (!p) continue;
    const have = byExt.get(extKey(p.external[0]!)) ?? resolvePerson(p.id, (id) => byId.get(id));
    if (byId.has(p.id) && (!have || !have.external.some((e) => extKey(e) === extKey(p.external[0]!)))) {
      throw new Error("Katalog kimliği mevcut şahısla uyuşmuyor.");
    }
    if (!have) { index(p); added++; continue; }
    if (absorb(have, p)) updated++;
    index(have);
  }

  for (const [row, key] of tableKeys(input.table ?? [])) {
    if (!clean(row.dia)) continue;
    const ext = row.link ? externalFromUrl(row.link) : null;
    const have = ext ? byExt.get(extKey(ext)) : byProv.get(key);
    const id = have?.id ?? (ext ? idFromExternal([ext])! :
      input.idOf === ownIdOf ? rowId(row, key, () => ownIdOf(key)) : own(key));
    const p = tablePerson(row, id, key);
    if (!have) {
      if (byId.has(id)) throw new Error("Şahıs kimliği başka bir kayda ait.");
      index(p);
      added++;
    } else {
      if (absorb(have, p)) updated++;
      index(have);
    }
  }

  for (const row of input.local ?? []) {
    if (!clean(row.shortName)) continue;
    if (byProv.get(localKey(row))) continue;
    const ext = localExternal(row);
    const have = ext && byExt.get(extKey(ext));
    const id = have?.id ?? (ext ? idFromExternal([ext])! : own(localKey(row)));
    const p = emptyPerson(id, "vefeyat-yerel", clean(row.shortName));
    if (ext) p.external.push(ext);
    const src: SourceRef = { kind: "kullanici", title: "Vefeyât, kendi şahıslarım" };
    p.names[0]!.sources = [src];
    if (clean(row.fullName)) p.names.push({ type: "tam", value: clean(row.fullName), sources: [src] });
    const d = parseLifespan(clean(row.deathDate));
    if (d.death) p.death.push({ value: d.death, sources: [src], certainty: "muhtemel", origin: "vefeyat" });
    if (d.birth) p.birth.push({ value: d.birth, sources: [src], certainty: "muhtemel", origin: "vefeyat" });
    if (clean(row.description)) p.description = clean(row.description);
    p.provenance.push(localKey(row));
    if (have) {
      if (absorb(have, p)) updated++;
      index(have);
      continue;
    }
    if (byId.has(id)) throw new Error("Yerel şahıs kimliği başka bir kayda ait.");
    index(p);
    added++;
  }

  const records = [...byId.values()];
  return { records, candidates: input.deferCandidates ? [] : possibleDuplicates(records), added, updated };
}

const dateKey = (d: DateValue): string => (d.range ? `${d.range.min}-${d.range.max}` : d.text);

/** `from`'daki bilgiyi `into`'ya ekler (adlar, iddialar, kaynaklar). Değişiklik olduysa true. */
function absorb(into: PersonRecord, from: PersonRecord): boolean {
  const before = JSON.stringify(into);
  for (const n of from.names) {
    const known = into.names.find((x) => x.type === n.type && x.value === n.value);
    if (!known) into.names.push(n);
    else for (const src of n.sources ?? []) {
      const sources = known.sources ??= [];
      if (!sources.some((x) => sameSource(x, src))) sources.push(src);
    }
  }
  into.birth = mergeClaims(into.birth, from.birth, dateKey, true);
  into.death = mergeClaims(into.death, from.death, dateKey, true);
  into.disciplines = mergeClaims(into.disciplines, from.disciplines, normalize);
  into.madhhab = mergeClaims(into.madhhab, from.madhhab, normalize);
  into.traditions = mergeClaims(into.traditions, from.traditions, normalize);
  into.places = mergeClaims(into.places, from.places, (v) => `${v.role}:${normalize(v.place)}`);
  into.institutions = mergeClaims(into.institutions, from.institutions, (v) => normalize(v.name));
  for (const s of from.bioSources) if (!into.bioSources.some((x) => x.title === s.title && x.volume === s.volume && x.page === s.page)) into.bioSources.push(s);
  for (const e of from.external) if (!into.external.some((x) => x.scheme === e.scheme && x.value === e.value)) into.external.push(e);
  for (const k of from.provenance) if (!into.provenance.includes(k)) into.provenance.push(k);
  if (!into.description && from.description) into.description = from.description;
  if (!into.modern && from.modern) into.modern = from.modern;
  const changed = JSON.stringify(into) !== before;
  if (changed) into.modified = now();
  return changed;
}

/** Aynı adı taşıyan ve ölüm tarihleri çelişmeyen, güçlü kimliği ortak olmayan çiftler. */
export function possibleDuplicates(records: readonly PersonRecord[]): { a: string; b: string; reason: string }[] {
  const byName = new Map<string, PersonRecord[]>();
  for (const p of records) {
    if (p.mergedInto) continue;
    for (const k of nameKeys(p)) {
      const list = byName.get(k) ?? [];
      if (!list.includes(p)) list.push(p);
      byName.set(k, list);
    }
  }
  const out: { a: string; b: string; reason: string }[] = [];
  const seen = new Set<string>();
  for (const [k, list] of byName) {
    if (list.length < 2 || list.length > 20) continue;
    for (let i = 0; i < list.length; i++) for (let j = i + 1; j < list.length; j++) {
      const a = list[i]!, b = list[j]!;
      const pair = [a.id, b.id].sort().join("|");
      if (seen.has(pair) || mergeBlocker(a, b)) continue;
      // İki katalog kaydı (iki ayrı DİA maddesi) aynı adı taşısa da iki kişidir.
      if (a.external.length && b.external.length) continue;
      seen.add(pair);
      out.push({ a: a.id, b: b.id, reason: `aynı ad: "${k}"` });
    }
  }
  return out;
}

/** Birleştirmeyi engelleyen sebep; yoksa null. */
export function mergeBlocker(a: PersonRecord, b: PersonRecord): string | null {
  if (a.id === b.id) return "aynı kayıt";
  for (const ea of a.external) {
    const eb = b.external.find((x) => x.scheme === ea.scheme);
    if (eb && eb.value !== ea.value) return `farklı ${ea.scheme} kimlikleri (${ea.value} / ${eb.value})`;
  }
  const da = deathOf(a)?.range, db = deathOf(b)?.range;
  if (da && db && !overlaps(da, db)) return "ölüm tarihleri kesişmiyor";
  return null;
}

/**
 * İki şahıs kaydını kullanıcının onayıyla birleştirir. Hedef kimlik korunur (DİA kimliği olan
 * ya da `into` olarak verilen); öteki kayıt `mergedInto` ile yönlendirilir, silinmez. Engel
 * varsa (çelişen dış kimlik, kesişmeyen ölüm tarihi) hata verir.
 */
export function mergePersons(into: PersonRecord, other: PersonRecord, opts: { confirmed: true }): { target: PersonRecord; redirected: PersonRecord } {
  if (!opts.confirmed) throw new Error("Şahıs birleştirme kullanıcı onayı ister.");
  if (into.mergedInto || other.mergedInto) throw new Error("Yönlendirilmiş bir kayıt birleştirilemez; hedefini kullanın.");
  const blocker = mergeBlocker(into, other);
  if (blocker) throw new Error(`Birleştirilemez: ${blocker}.`);
  const target = structuredClone(into);
  absorb(target, other);
  const redirected: PersonRecord = { ...structuredClone(other), mergedInto: target.id, modified: now() };
  return { target, redirected };
}

/** Yönlendirmeleri izleyerek geçerli kaydı bulur (döngüye karşı korumalı). */
export function resolvePerson(id: string, get: (id: string) => PersonRecord | undefined): PersonRecord | undefined {
  let p = get(id);
  const seen = new Set<string>();
  while (p?.mergedInto) {
    if (seen.has(p.id)) return undefined;
    seen.add(p.id);
    p = get(p.mergedInto);
  }
  return p;
}

/** Dış kimlik ekler (doğrulayarak). Aynı türde farklı bir kimlik varsa hata. */
export function addExternal(p: PersonRecord, scheme: ExternalScheme, raw: string): PersonRecord {
  const value = normalizeExternal(scheme, raw);
  if (!value) throw new Error(`Geçersiz ${scheme} kimliği: ${raw}`);
  const have = p.external.find((e) => e.scheme === scheme);
  if (have && have.value !== value) throw new Error(`Bu şahsın ${scheme} kimliği zaten ${have.value}.`);
  return have ? p : { ...p, external: [...p.external, { scheme, value }], modified: now() };
}

/** Kayıt tutarlılık denetimi: kaydedilmeden önce. */
export function validatePerson(p: PersonRecord): string[] {
  const issues: string[] = [];
  if (!p.names.some((n) => n.type === "meshur" && n.value.trim())) issues.push("meşhur ad yok");
  for (const c of p.madhhab) if (!c.sources.length && !c.rejected) issues.push(`mezhep bilgisi kaynaksız: ${c.value}`);
  for (const c of p.traditions) if (!c.sources.length && !c.rejected) issues.push(`ilmî gelenek bilgisi kaynaksız: ${c.value}`);
  const schemes = p.external.map((e) => e.scheme);
  if (new Set(schemes).size !== schemes.length) issues.push("aynı türde birden çok dış kimlik");
  for (const e of p.external) if (normalizeExternal(e.scheme, e.value) !== e.value) issues.push(`geçersiz ${e.scheme} kimliği: ${e.value}`);
  return issues;
}
