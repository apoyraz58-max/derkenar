/**
 * "Şahıslarım": Künye'nin Şahıslar tablosu ile Vefeyât'ın "Kendi şahıslarım"ı tek listede
 * (Adım 11, ADR-0006 §5). Arayüzün gösterdiği her şey burada hesaplanır; arayüz yalnız çizer.
 *
 * - Yalnız kullanıcının kendi kayıtları ve onlara bağlanan katalog kayıtları listelenir. Katalogun
 *   tamamı otoriteye çevrilmez: tablo ve yerel adlara ya da bağlantılara uyan satırlar seçilir.
 * - Kimlikler belirlenimcidir (DİA adresi ya da kaynak izi); kayıt defteri gerekmez.
 * - "Aynı kişi" kararı kaydı yönlendirerek birleştirir, "farklı kişiler" kararı öneriyi susturur.
 *   Kararlar yalnız kullanıcıdan gelir; ad benzerliği tek başına hiçbir şey birleştirmez.
 */
import { normalize } from "../../../vefeyat/src/core/normalize.js";
import { nameKey } from "./ad.js";
import { type AdditionField, type PersonAddition, type PersonAdditions, FIELD_LABEL, PLACE_ROLES, applyAdditions, sourceText } from "./ek.js";
import type { Claim } from "./kaynak.js";
import { externalUrl } from "./kimlik.js";
import {
  type CatalogRow,
  type NameStandard,
  type NameType,
  type LocalRow,
  type PersonRecord,
  type TableRow,
  displayName,
  externalFromUrl,
  idFromExternal,
  localKey,
  localExternal,
  mergeBlocker,
  mergePersons,
  ownIdOf,
  possibleDuplicates,
  tableKeys,
  resolvePerson,
  unify,
} from "./sahis.js";

export type DecisionVerdict = "ayni" | "farkli";

/** Kullanıcının iki kayıt hakkındaki kararı (Künye ID'leriyle). */
export interface PersonDecision {
  a: string;
  b: string;
  verdict: DecisionVerdict;
  at: string;
}

export interface DeathText {
  text: string;
  /** "DİA", "Şahıslar tablosu", "kendi kaydınız" … */
  from: string;
  disputed: boolean;
}

export interface Candidate {
  id: string;
  name: string;
  death: string;
  origin: string;
  url?: string;
  reason: string;
}

/** Kartta gösterilen bir yazım: özgün değer, türü, standardı ve kaynağı. Kaynaksız yazım doğrulanmış sayılmaz. */
export interface NameVariant {
  value: string;
  type: NameType;
  lang?: string;
  standard?: NameStandard;
  /** Kaynak künyesi; yoksa yazım kaynaksızdır. */
  source?: string;
}

export function variantsOf(p: PersonRecord): NameVariant[] {
  const seen = new Set<string>(), out: NameVariant[] = [];
  for (const n of p.names) {
    const value = n.value.trim();
    const key = `${n.type}|${n.standard ?? ""}|${value}`;
    if (!value || seen.has(key)) continue;
    seen.add(key);
    const sources = (n.sources ?? []).filter((s) => s.title.trim()).map(sourceText);
    out.push({ value, type: n.type, ...(n.lang ? { lang: n.lang } : {}), ...(n.standard ? { standard: n.standard } : {}), ...(sources.length ? { source: sources.join(" · ") } : {}) });
  }
  return out;
}

export interface OwnEntry {
  id: string;
  name: string;
  /** Meşhur ad dışındaki adlar: tam ad, EI3 yazımı, Osmanlıca … */
  otherNames: string[];
  /** Bütün yazımlar (meşhur ad dahil), kaynaklarıyla. */
  variants: NameVariant[];
  deaths: DeathText[];
  /** Doğum tarihleri (kaynağın yazımıyla). */
  births: string[];
  disputed: boolean;
  /** "DİA", "Şahıslar tablosu", "kendi kaydı" */
  origins: string[];
  url?: string;
  description?: string;
  /** Vefeyât'ın yerel kaydıysa onun kısa adı (düzenle/kaldır için). */
  localName?: string;
  /** Bu kayda yönlendirilmiş (birleştirilmiş) kayıtların kimlikleri. */
  merged: string[];
  /** Kullanıcının "farklı kişiler" dediği kayıtlar (geri alınabilir). */
  keptApart: { id: string; name: string }[];
  candidates: Candidate[];
  /** Kaynaklı bilgiler (katalogdan ve kullanıcıdan): mezhep, disiplin, şehir, kurum, biyografik kaynak, dış kimlik. */
  facts: Fact[];
  /** Doğum ve ölüm rivayetleri, reddedilenler dahil. */
  rivayet: Rivayet[];
  /** Ekleri denetlemek için kayıt (kartta ve formda). */
  record: PersonRecord;
}

export interface Fact {
  field: AdditionField;
  label: string;
  value: string;
  sources: string[];
  certainty: string;
  /** Mezhep/gelenek kaynaksızsa uyarılır; öteki bilgiler için yalnız gösterilir. */
  unsourced: boolean;
  /** Kullanıcının eki ise anahtarı (kaldırılabilir). */
  additionKey?: string;
  url?: string;
}

export interface Rivayet {
  field: "death" | "birth";
  text: string;
  from: string;
  rejected: boolean;
  /** Reddi kullanıcı yaptıysa ekin anahtarı (geri almak için). */
  rejectKey?: string;
}

export interface OwnList {
  entries: OwnEntry[];
  /** "Farklı kişiler" denmiş tablo satırlarının DİA adları: Vefeyât bunları katalogdaki adaşlarının yanında ayrı kişi olarak tanır. */
  distinctTableNames: string[];
  /** Uygulanamayan kararlar (kayıt yok, birleştirme engelli): sebebiyle. */
  stale: { decision: PersonDecision; reason: string }[];
}

const ORIGIN_LABEL: Record<string, string> = { dia: "DİA", wikidata: "Wikidata", sahislar: "Şahıslar tablosu", "vefeyat-yerel": "kendi kaydı", kullanici: "kendi kaydı" };
const CLAIM_LABEL: Record<string, string> = { katalog: "katalog", sahislar: "Şahıslar tablosu", vefeyat: "kendi kaydınız", kullanici: "kendi kaydınız", aktarma: "aktarma" };

const isOwn = (p: PersonRecord): boolean => p.provenance.some((k) => k.startsWith("sahislar:") || k.startsWith("vefeyat-yerel:"));

function originsOf(p: PersonRecord): string[] {
  const out = new Set<string>();
  for (const k of p.provenance) {
    if (k.startsWith("dia:")) out.add("DİA");
    else if (k.startsWith("wikidata:")) out.add("Wikidata");
    else if (k.startsWith("sahislar:")) out.add("Şahıslar tablosu");
    else if (k.startsWith("vefeyat-yerel:")) out.add("kendi kaydı");
  }
  return [...out];
}

function deathTexts(p: PersonRecord): DeathText[] {
  return p.death
    .filter((c) => !c.rejected)
    .map((c) => ({ text: c.value.text, from: c.origin === "katalog" ? (c.sources[0]?.kind === "wikidata" ? "Wikidata" : "DİA") : CLAIM_LABEL[c.origin] ?? c.origin, disputed: c.certainty === "ihtilafli" }));
}

const urlOf = (p: PersonRecord): string | undefined => {
  const e = p.external.find((x) => x.scheme === "dia") ?? p.external[0];
  return e ? externalUrl(e) : undefined;
};

/** Katalogdan yalnız kullanıcının kayıtlarına ad ya da bağlantıyla dokunan satırlar. */
export function relevantCatalog(catalog: readonly CatalogRow[], table: readonly TableRow[], local: readonly LocalRow[]): CatalogRow[] {
  const keys = new Set<string>();
  const links = new Set<string>();
  const add = (s: string | undefined) => {
    const k = nameKey(s ?? "");
    if (k.length > 1) keys.add(k);
  };
  for (const r of table) {
    add(r.dia);
    add(r.diaFull);
    const e = r.link ? externalFromUrl(r.link) : null;
    if (e) links.add(`${e.scheme}:${e.value}`);
  }
  for (const r of local) {
    const ext = localExternal(r);
    if (ext) links.add(ext.scheme + ":" + ext.value);
    add(r.shortName);
    add(r.fullName);
  }
  if (!keys.size && !links.size) return [];
  return catalog.filter((c) => {
    if (keys.has(nameKey(c.shortName)) || (c.fullName && keys.has(nameKey(c.fullName)))) return true;
    const e = externalFromUrl(c.source);
    return !!e && links.has(`${e.scheme}:${e.value}`);
  });
}

/**
 * Şahıslarım listesi. `catalog` Vefeyât'ın katalog satırlarıdır (DİA ve ek kataloglar; tablo ve
 * yerel kayıtlar hariç). Saf ve belirlenimci: aynı girdi aynı listeyi verir.
 */
export interface ListInput {
  catalog: readonly CatalogRow[];
  table: readonly TableRow[];
  local: readonly LocalRow[];
  decisions?: readonly PersonDecision[];
  additions?: PersonAdditions;
}

export function ownPersons(input: ListInput): OwnList {
  const { byId, live, entryOf, stale, decisions } = build(input, relevantCatalog(input.catalog, input.table, input.local));
  const entries = live.filter((p) => !p.mergedInto && isOwn(p)).map(entryOf);
  entries.sort((x, y) => x.name.localeCompare(y.name, "tr"));

  const distinct = new Set<string>();
  const apart = decisions.filter((d) => d.verdict === "farkli");
  if (apart.length) {
    // Tablo satırı → kimlik bir kez hesaplanır (karar sayısı × satır sayısı kadar SHA-256 yapılmaz).
    const rowOf = new Map([...tableKeys(input.table)].map(([row, key]) => [ownIdOf(key), row]));
    for (const d of apart) {
      for (const [mine, other] of [[d.a, d.b], [d.b, d.a]] as const) {
        const row = rowOf.get(mine), o = byId.get(other);
        if (row && o?.external.length) distinct.add(row.dia);
      }
    }
  }
  return { entries, distinctTableNames: [...distinct], stale };
}

// İlk kartta bütün kataloğun ikinci bir dizinini kurma. Yalnız istenen ad ve
// bağlantıların satırlarını sakla. Yeni salt okunur dizi yeni dizinle başlar.
function rowLookup<T>(match: (row: T, near: (name?: string) => boolean, linked: (url?: string) => boolean) => boolean) {
  const indexes = new WeakMap<readonly T[], Map<string, T[]>>();
  return (rows: readonly T[], names: ReadonlySet<string>, links: ReadonlySet<string>): T[] => {
    if (!rows.length) return [];
    let index = indexes.get(rows);
    if (!index) {
      index = new Map();
      indexes.set(rows, index);
    }
    const key = JSON.stringify([[...names], [...links]]);
    const hits = index.get(key);
    if (hits) return hits.slice();
    const near = (name?: string) => !!name && names.has(nameKey(name));
    // URL çözümlemesini yalnız ilgili madde adını veya Q numarasını içeren
    // bağlantılar için yap. Benzer son ekler yine tam kimlikle denetlenir.
    const fragments = [...links].map((link) => link.slice(link.startsWith("wikidata:") ? "wikidata:Q".length : "dia:".length));
    const first = fragments[0];
    const linked = (url?: string) => {
      if (!url || !first) return false;
      if (!url.includes(first) && fragments.length === 1) return false;
      const ext = externalFromUrl(url);
      return !!ext && links.has(ext.scheme + ":" + ext.value);
    };
    const found = rows.filter((row) => match(row, near, linked));
    if (index.size >= 32) index.delete(index.keys().next().value!);
    index.set(key, found);
    return found.slice();
  };
}

const tableRowsFor = rowLookup<TableRow>((r, near, linked) => near(r.dia) || near(r.diaFull) || linked(r.link));
const catalogRowsFor = rowLookup<CatalogRow>((r, near, linked) => near(r.shortName) || near(r.fullName) || linked(r.source));

/**
 * Tek bir şahsın girdisi (Word'deki şahıs kartı için): Vefeyât'ın seçtiği katalog satırı
 * (DİA, ek katalog, Şahıslar tablosu ya da kendi kaydı) ve onunla aynı adı taşıyan kayıtlar.
 * Kararlar ve ekler Şahıslarım'dakiyle aynıdır. Bulunamazsa null.
 */
export function personEntry(input: ListInput, person: CatalogRow): OwnEntry | null {
  const keys = new Set([person.shortName, person.fullName].map((x) => nameKey(x ?? "")).filter((k) => k.length > 1));
  const near = (s: string | undefined) => keys.has(nameKey(s ?? ""));
  const ext = externalFromUrl(person.source);
  const local = input.local.filter((r) => near(r.shortName) || near(r.fullName) || (ext?.scheme === "wikidata" && localExternal(r)?.value === ext.value));
  const links = new Set<string>();
  if (ext) links.add(ext.scheme + ":" + ext.value);
  for (const row of local) {
    const link = localExternal(row);
    if (link) links.add(link.scheme + ":" + link.value);
  }
  const table = tableRowsFor(input.table, keys, links);
  const catalog = catalogRowsFor(input.catalog, keys, links);
  if (ext && !catalog.some((c) => c.source === person.source)) catalog.push(person);
  const { byId, entryOf } = build({ ...input, table, local }, catalog);
  let id: string | undefined = ext ? idFromExternal([ext]) ?? undefined : undefined;
  if (!id) {
    const date = (s: string) => s.replace(/[()\s]/g, "").replace(/^ö\./, "");
    const matches = (name: string, full?: string, death?: string) =>
      normalize(name) === normalize(person.shortName) &&
      (!person.fullName || normalize(full ?? "") === normalize(person.fullName)) &&
      (!person.deathDate || date(death ?? "") === date(person.deathDate));
    const ids = person.source.startsWith("vefeyat:yerel:")
      ? local.filter((r) => matches(r.shortName, r.fullName, r.deathDate)).map((r) => {
          const link = localExternal(r);
          return link ? idFromExternal([link])! : ownIdOf(localKey(r));
        })
      : [...tableKeys(table)].filter(([r]) => !externalFromUrl(r.link ?? "") && matches(r.dia, r.diaFull, r.death))
        .map(([, key]) => ownIdOf(key));
    if (new Set(ids).size !== 1) return null;
    id = ids[0];
  }
  const p = id ? follow(byId, id) : undefined;
  return p ? entryOf(p) : null;
}

function build(input: ListInput, catalogRows: readonly CatalogRow[]) {
  const decisions = latestDecisions(input.decisions ?? []);
  // Aday çiftlerini yalnız kararlar ve ekler uygulandıktan sonra hesapla.
  const { records } = unify({ deferCandidates: true, catalog: catalogRows, table: input.table, local: input.local, idOf: ownIdOf });
  const byId = new Map(records.map((p) => [p.id, p]));
  const stale: OwnList["stale"] = [];

  // "Aynı kişi": dış kimliği olan kayıt hedeftir (DİA kimliği korunur); öteki yönlendirilir.
  for (const d of decisions) {
    if (d.verdict !== "ayni") continue;
    let a = follow(byId, d.a), b = follow(byId, d.b);
    if (!a || !b) { stale.push({ decision: d, reason: "kayıtlardan biri artık yok (tablo satırı değişmiş ya da silinmiş olabilir)" }); continue; }
    if (a.id === b.id) continue;
    if (!a.external.length && b.external.length) [a, b] = [b, a];
    const blocker = mergeBlocker(a, b);
    if (blocker) { stale.push({ decision: d, reason: blocker }); continue; }
    const { target, redirected } = mergePersons(a, b, { confirmed: true });
    byId.set(target.id, target);
    byId.set(redirected.id, redirected);
  }

  // Kullanıcının ekledikleri: birleştirilmiş kayda eklenenler hedefe uygulanır.
  const addsOf = new Map<string, PersonAddition[]>();
  for (const [id, adds] of Object.entries(input.additions ?? {})) {
    const target = follow(byId, id);
    if (target) addsOf.set(target.id, [...(addsOf.get(target.id) ?? []), ...adds]);
  }
  for (const [id, adds] of addsOf) byId.set(id, applyAdditions(byId.get(id)!, adds));

  const live = [...byId.values()];
  const decided = new Set(decisions.map((d) => pairKey(d.a, d.b)));
  const pairs = possibleDuplicates(live).filter((c) => !decided.has(pairKey(c.a, c.b)));

  // Girdi başına bütün listeyi taramamak için öneriler, yönlendirmeler ve "farklı" kararları önceden eşlenir.
  const pairsOf = new Map<string, { other: string; reason: string }[]>();
  for (const c of pairs) {
    for (const [x, y] of [[c.a, c.b], [c.b, c.a]] as const) {
      const l = pairsOf.get(x) ?? [];
      l.push({ other: y, reason: c.reason });
      pairsOf.set(x, l);
    }
  }
  const mergedBy = new Map<string, string[]>();
  for (const x of live) if (x.mergedInto) mergedBy.set(x.mergedInto, [...(mergedBy.get(x.mergedInto) ?? []), x.id]);
  const apartOf = new Map<string, string[]>();
  for (const d of decisions) {
    if (d.verdict !== "farkli") continue;
    apartOf.set(d.a, [...(apartOf.get(d.a) ?? []), d.b]);
    apartOf.set(d.b, [...(apartOf.get(d.b) ?? []), d.a]);
  }

  const entryOf = (p: PersonRecord): OwnEntry => {
    const deaths = deathTexts(p);
    const candidates: Candidate[] = [];
    for (const c of pairsOf.get(p.id) ?? []) {
      const other = byId.get(c.other);
      if (!other) continue;
      // İki kendi kaydı arasındaki öneri bir kez, alfabetik olarak ilk kayıtta gösterilir.
      if (isOwn(other) && other.id < p.id) continue;
      candidates.push({ id: other.id, name: displayName(other), death: deathTexts(other).map((x) => x.text).join(" · "), origin: originsOf(other).join(", ") || (ORIGIN_LABEL[other.origin] ?? other.origin), url: urlOf(other), reason: c.reason });
    }
    const name = displayName(p);
    return {
      id: p.id,
      name,
      otherNames: [...new Set(p.names.filter((n) => n.value !== name).map((n) => n.value))],
      variants: variantsOf(p),
      deaths,
      births: p.birth.filter((c) => !c.rejected).map((c) => c.value.text),
      disputed: deaths.some((x) => x.disputed),
      origins: originsOf(p),
      url: urlOf(p),
      description: p.description,
      localName: p.provenance.some((k) => k.startsWith("vefeyat-yerel:")) ? localNameOf(p, input.local) : undefined,
      merged: mergedBy.get(p.id) ?? [],
      keptApart: (apartOf.get(p.id) ?? []).map((other) => {
        const o = byId.get(other);
        return { id: other, name: o ? displayName(o) : other };
      }),
      candidates,
      facts: factsOf(p, addsOf.get(p.id) ?? []),
      rivayet: rivayetOf(p, addsOf.get(p.id) ?? []),
      record: p,
    };
  };
  return { byId, live, entryOf, stale, decisions };
}

function localNameOf(p: PersonRecord, local: readonly LocalRow[]): string | undefined {
  return local.find((r) => p.provenance.includes(localKey(r)))?.shortName;
}

function follow(byId: ReadonlyMap<string, PersonRecord>, id: string): PersonRecord | undefined {
  return resolvePerson(id, (key) => byId.get(key));
}

const pairKey = (a: string, b: string): string => [a, b].sort().join("|");

/** Aynı çift için yalnız son karar geçerlidir; "geri al" kararı (verdict yok) eski kararı siler. */
export function latestDecisions(list: readonly PersonDecision[]): PersonDecision[] {
  const last = new Map<string, PersonDecision>();
  for (const d of list) last.set(pairKey(d.a, d.b), d);
  return [...last.values()].filter((d) => d.verdict === "ayni" || d.verdict === "farkli");
}

/** Karar listesine yeni karar ekler (aynı çiftin eskisi yerine); null karar çiftin kararını kaldırır. */
export function decide(list: readonly PersonDecision[], a: string, b: string, verdict: DecisionVerdict | null, at = new Date().toISOString()): PersonDecision[] {
  const rest = list.filter((d) => pairKey(d.a, d.b) !== pairKey(a, b));
  return verdict ? [...rest, { a, b, verdict, at }] : rest;
}

/** Depodan okunan değerin karar listesi olduğundan emin olur (bozuk kayıt sessizce düşer). */
export function parseDecisions(value: unknown): PersonDecision[] {
  if (!Array.isArray(value)) return [];
  return value.filter((d): d is PersonDecision => !!d && typeof d === "object" && typeof d.a === "string" && typeof d.b === "string" && (d.verdict === "ayni" || d.verdict === "farkli") && typeof d.at === "string").slice(-5000);
}

const claimFrom = (c: Claim<unknown>): string => (c.origin === "katalog" ? (c.sources[0]?.kind === "wikidata" ? "Wikidata" : "DİA") : CLAIM_LABEL[c.origin] ?? c.origin);

function factsOf(p: PersonRecord, adds: readonly PersonAddition[]): Fact[] {
  const keyOf = (field: AdditionField, value: string, sources: readonly { title: string; volume?: string; page?: string }[]) =>
    adds.find((a) => a.field === field && a.value === value && (!a.source || sources.some((s) => s.title === a.source!.title && s.volume === a.source!.volume && s.page === a.source!.page)))?.key;
  const out: Fact[] = [];
  const push = <T>(field: AdditionField, claims: readonly Claim<T>[], show: (v: T) => string, raw: (v: T) => string = show) => {
    for (const c of claims) {
      if (c.rejected) continue;
      out.push({ field, label: FIELD_LABEL[field], value: show(c.value), sources: c.sources.map(sourceText), certainty: c.certainty, unsourced: !c.sources.length, additionKey: c.origin === "kullanici" ? keyOf(field, raw(c.value), c.sources) : undefined });
    }
  };
  push("madhhab", p.madhhab, (v) => v);
  push("traditions", p.traditions, (v) => v);
  push("disciplines", p.disciplines, (v) => v);
  push("places", p.places, (v) => `${v.place} (${PLACE_ROLES[v.role] ?? v.role})`, (v) => v.place);
  push("institutions", p.institutions, (v) => v.name);
  for (const s of p.bioSources) {
    const add = adds.find((a) => a.field === "bioSources" && a.source?.title === s.title && a.source?.volume === s.volume && a.source?.page === s.page);
    out.push({ field: "bioSources", label: FIELD_LABEL.bioSources, value: sourceText(s), sources: [], certainty: "", unsourced: false, additionKey: add?.key, url: s.url });
  }
  for (const e of p.external) {
    const add = adds.find((a) => a.field === "external" && a.role === e.scheme);
    out.push({ field: "external", label: e.scheme === "dia" ? "DİA" : e.scheme.toUpperCase(), value: e.value, sources: [], certainty: "", unsourced: false, additionKey: add?.key, url: externalUrl(e) });
  }
  return out;
}

function rivayetOf(p: PersonRecord, adds: readonly PersonAddition[]): Rivayet[] {
  const list = (field: "death" | "birth", claims: PersonRecord["death"]) =>
    claims.map((c) => ({ field, text: c.value.text, from: claimFrom(c), rejected: !!c.rejected, rejectKey: adds.find((a) => a.field === "reject" && a.role === field && a.value === c.value.text)?.key }));
  return [...list("birth", p.birth), ...list("death", p.death)];
}
