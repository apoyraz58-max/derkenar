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
import { nameKey } from "./ad.js";
import { externalUrl } from "./kimlik.js";
import {
  type CatalogRow,
  type LocalRow,
  type PersonRecord,
  type TableRow,
  displayName,
  externalFromUrl,
  localKey,
  mergeBlocker,
  mergePersons,
  ownIdOf,
  possibleDuplicates,
  tableKey,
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

export interface OwnEntry {
  id: string;
  name: string;
  /** Meşhur ad dışındaki adlar: tam ad, EI3 yazımı, Osmanlıca … */
  otherNames: string[];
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
export function ownPersons(input: { catalog: readonly CatalogRow[]; table: readonly TableRow[]; local: readonly LocalRow[]; decisions?: readonly PersonDecision[] }): OwnList {
  const decisions = latestDecisions(input.decisions ?? []);
  const { records } = unify({ catalog: relevantCatalog(input.catalog, input.table, input.local), table: input.table, local: input.local, idOf: ownIdOf });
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

  const entries: OwnEntry[] = [];
  for (const p of live) {
    if (p.mergedInto || !isOwn(p)) continue;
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
    entries.push({
      id: p.id,
      name,
      otherNames: [...new Set(p.names.filter((n) => n.value !== name).map((n) => n.value))],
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
    });
  }
  entries.sort((x, y) => x.name.localeCompare(y.name, "tr"));

  const distinct = new Set<string>();
  const apart = decisions.filter((d) => d.verdict === "farkli");
  if (apart.length) {
    // Tablo satırı → kimlik bir kez hesaplanır (karar sayısı × satır sayısı kadar SHA-256 yapılmaz).
    const rowOf = new Map(input.table.map((row) => [ownIdOf(tableKey(row)), row]));
    for (const d of apart) {
      for (const [mine, other] of [[d.a, d.b], [d.b, d.a]] as const) {
        const row = rowOf.get(mine), o = byId.get(other);
        if (row && o?.external.length) distinct.add(row.dia);
      }
    }
  }
  return { entries, distinctTableNames: [...distinct], stale };
}

function localNameOf(p: PersonRecord, local: readonly LocalRow[]): string | undefined {
  return local.find((r) => p.provenance.includes(localKey(r)))?.shortName;
}

function follow(byId: ReadonlyMap<string, PersonRecord>, id: string): PersonRecord | undefined {
  let p = byId.get(id);
  const seen = new Set<string>();
  while (p?.mergedInto && !seen.has(p.id)) {
    seen.add(p.id);
    p = byId.get(p.mergedInto);
  }
  return p;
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
