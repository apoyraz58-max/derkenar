/**
 * Kullanıcının şahıs kaydına eklediği kaynaklı bilgiler (Adım 11A, ADR-0006 §3).
 *
 * Otorite kaydı her açılışta katalogdan ve tablolardan yeniden kurulur; kullanıcının ekledikleri
 * bunun üstüne uygulanan ayrı bir katmandır (Künye ID → ekler). Böylece:
 * - katalog güncellenince kullanıcının bilgisi kaybolmaz, katalogun bilgisi de ezilmez;
 * - her ek kimin, ne zaman, hangi kaynakla eklediğini taşır;
 * - bir rivayeti reddetmek onu silmez, "reddedildi" işaretler (geri alınabilir).
 *
 * Kurallar: mezhep ve ilmî gelenek kaynaksız eklenemez; dış kimlik denetim hanesiyle doğrulanır;
 * aynı türde ikinci, farklı dış kimlik eklenemez.
 */
import { type Certainty, type SourceRef, mergeClaims } from "./kaynak.js";
import { type ExternalScheme, normalizeExternal } from "./kimlik.js";
import { normalize } from "../../../vefeyat/src/core/normalize.js";
import type { PersonRecord, PlaceRole } from "./sahis.js";

export type AdditionField = "madhhab" | "traditions" | "disciplines" | "places" | "institutions" | "bioSources" | "external" | "reject";

export interface PersonAddition {
  /** Ekin kendi kimliği (silmek için). */
  key: string;
  field: AdditionField;
  /** Değer: mezhep, disiplin, şehir, kurum adı, dış kimlik numarası; "reject" için reddedilen tarih yazımı. */
  value: string;
  /** Şehrin rolü (places) ya da dış kimliğin türü (external) ya da reddedilen bilgi (reject: "death" | "birth"). */
  role?: string;
  source?: SourceRef;
  certainty: Exclude<Certainty, "ihtilafli">;
  note?: string;
  at: string;
}

/** Künye ID → o şahsa eklenenler. */
export type PersonAdditions = Record<string, PersonAddition[]>;

export const FIELD_LABEL: Record<AdditionField, string> = {
  madhhab: "Mezhep",
  traditions: "İlmî gelenek",
  disciplines: "Disiplin",
  places: "Şehir",
  institutions: "Kurum",
  bioSources: "Biyografik kaynak",
  external: "Dış kimlik",
  reject: "Reddedilen rivayet",
};

export const PLACE_ROLES: Record<PlaceRole, string> = { dogum: "doğum yeri", vefat: "vefat yeri", yasadi: "yaşadığı yer", tahsil: "tahsil", gorev: "görev", seyahat: "seyahat" };
export const SCHEMES: readonly ExternalScheme[] = ["wikidata", "viaf", "isni", "orcid", "dia"];

const clean = (s: string | undefined): string => (s ?? "").replace(/\s+/g, " ").trim();

/** Bir eki denetler; geçerse temizlenmiş ek, geçmezse sebep. */
export function checkAddition(a: Omit<PersonAddition, "key" | "at">, current?: PersonRecord): { ok: true; addition: Omit<PersonAddition, "key" | "at"> } | { ok: false; reason: string } {
  const value = clean(a.value);
  if (!value) return { ok: false, reason: "Değer boş." };
  if (value.length > 300) return { ok: false, reason: "Değer çok uzun (en çok 300 harf)." };
  const source = a.source && clean(a.source.title) ? { ...a.source, title: clean(a.source.title), volume: clean(a.source.volume) || undefined, page: clean(a.source.page) || undefined, url: safeUrl(a.source.url) } : undefined;
  if (a.source?.url && !source?.url) return { ok: false, reason: "Kaynak adresi https:// ile başlamalı." };
  if ((a.field === "madhhab" || a.field === "traditions") && !source) return { ok: false, reason: `${FIELD_LABEL[a.field]} bilgisi kaynaksız eklenemez: kaynağın adını (ve mümkünse cilt/sayfa) yazın.` };
  if (a.field === "bioSources" && !source) return { ok: false, reason: "Biyografik kaynağın adı gerekli." };
  if (a.field === "places" && !(a.role && a.role in PLACE_ROLES)) return { ok: false, reason: "Şehrin rolünü seçin (doğum, vefat, tahsil …)." };
  if (a.field === "reject" && a.role !== "death" && a.role !== "birth") return { ok: false, reason: "Reddedilen bilgi doğum ya da ölüm tarihi olmalı." };
  if (a.field === "external") {
    const scheme = a.role as ExternalScheme;
    if (!SCHEMES.includes(scheme)) return { ok: false, reason: "Dış kimliğin türünü seçin." };
    const norm = normalizeExternal(scheme, value);
    if (!norm) return { ok: false, reason: `Geçersiz ${scheme.toUpperCase()} kimliği: ${value}` };
    const have = current?.external.find((e) => e.scheme === scheme);
    if (have && have.value !== norm) return { ok: false, reason: `Bu şahsın ${scheme.toUpperCase()} kimliği zaten ${have.value}.` };
    return { ok: true, addition: { ...a, value: norm, source, note: clean(a.note) || undefined } };
  }
  return { ok: true, addition: { ...a, value, source, note: clean(a.note) || undefined } };
}

function safeUrl(url: string | undefined): string | undefined {
  const u = clean(url);
  return /^https:\/\/[^\s<>"]+$/.test(u) ? u : undefined;
}

/** Yeni ek; aynı alan ve değerin aynı kaynaklı eski hâli yerine geçer. */
export function addAddition(all: PersonAdditions, personId: string, a: Omit<PersonAddition, "key" | "at">, at = new Date().toISOString()): PersonAdditions {
  const list = all[personId] ?? [];
  const same = (x: PersonAddition) => x.field === a.field && normalize(x.value) === normalize(a.value) && (x.role ?? "") === (a.role ?? "") && (x.source?.title ?? "") === (a.source?.title ?? "") && (x.source?.volume ?? "") === (a.source?.volume ?? "") && (x.source?.page ?? "") === (a.source?.page ?? "");
  const key = `${at}-${Math.random().toString(36).slice(2, 8)}`;
  return { ...all, [personId]: [...list.filter((x) => !same(x)), { ...a, key, at }] };
}

export function removeAddition(all: PersonAdditions, personId: string, key: string): PersonAdditions {
  const list = (all[personId] ?? []).filter((x) => x.key !== key);
  const out = { ...all };
  if (list.length) out[personId] = list;
  else delete out[personId];
  return out;
}

/** Ekleri kayda uygular (kopya döner). Kayıt yönlendirilmişse ekler hedefe uygulanmalıdır (çağıran çözer). */
export function applyAdditions(p: PersonRecord, adds: readonly PersonAddition[]): PersonRecord {
  if (!adds.length) return p;
  const r = structuredClone(p);
  const claim = <T>(value: T, a: PersonAddition) => [{ value, sources: a.source ? [a.source] : [], certainty: a.certainty, origin: "kullanici" as const, ...(a.note ? { note: a.note } : {}) }];
  for (const a of adds) {
    switch (a.field) {
      case "madhhab": r.madhhab = mergeClaims(r.madhhab, claim(a.value, a), normalize); break;
      case "traditions": r.traditions = mergeClaims(r.traditions, claim(a.value, a), normalize); break;
      case "disciplines": r.disciplines = mergeClaims(r.disciplines, claim(a.value, a), normalize); break;
      case "places": r.places = mergeClaims(r.places, claim({ place: a.value, role: a.role as PlaceRole }, a), (v) => `${v.role}:${normalize(v.place)}`); break;
      case "institutions": r.institutions = mergeClaims(r.institutions, claim({ name: a.value }, a), (v) => normalize(v.name)); break;
      case "bioSources":
        if (a.source && !r.bioSources.some((s) => s.title === a.source!.title && s.volume === a.source!.volume && s.page === a.source!.page)) r.bioSources.push(a.source);
        break;
      case "external": {
        const scheme = a.role as ExternalScheme;
        if (!r.external.some((e) => e.scheme === scheme)) r.external.push({ scheme, value: a.value });
        break;
      }
      case "reject": {
        const list = a.role === "birth" ? r.birth : r.death;
        for (const c of list) if (c.value.text === a.value) c.rejected = true;
        // Reddedilen rivayet ihtilafı da kaldırabilir: kalanlar tek değerse ihtilaflı değildir.
        const live = list.filter((c) => !c.rejected);
        const keys = new Set(live.map((c) => (c.value.range ? `${c.value.range.min}-${c.value.range.max}` : c.value.text)));
        if (keys.size <= 1) for (const c of live) if (c.certainty === "ihtilafli") c.certainty = c.origin === "katalog" ? "kuvvetli" : "muhtemel";
        break;
      }
    }
  }
  return r;
}

/** Depodan okunan değer (bozuk ekler sessizce düşer). */
export function parseAdditions(value: unknown): PersonAdditions {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const out: PersonAdditions = {};
  for (const [id, list] of Object.entries(value as Record<string, unknown>)) {
    if (!/^KP-/.test(id) || !Array.isArray(list)) continue;
    const ok = list.filter((a): a is PersonAddition => !!a && typeof a === "object" && typeof a.key === "string" && typeof a.value === "string" && typeof a.at === "string" && a.field in FIELD_LABEL && ["kesin", "kuvvetli", "muhtemel", "zayif"].includes(a.certainty));
    if (ok.length) out[id] = ok.slice(0, 500);
  }
  return out;
}

/** Bir kaynağın okunur hâli: "el-Cevâhirü'l-mudıyye, II, 45". */
export function sourceText(s: SourceRef): string {
  return [s.title, s.volume, s.page].filter(Boolean).join(", ");
}
