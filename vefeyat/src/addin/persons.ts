import { localIdentity, newLocalIdentity } from "../core/local-identity.js";
/**
 * Kendi şahıslarım: people the DİA catalog lacks (modern authors, scholars
 * without an article), kept in the document and used like catalog entries.
 */
import { Catalog, type Person, deathYears, isValidAlias, normalize } from "../core/index.js";

export const LOCAL_SOURCE = "vefeyat:yerel:";
export const LOCAL_LIMIT = 500;

export interface LocalPerson {
  readonly identity?: string;
  readonly shortName: string;
  readonly fullName: string;
  readonly deathDate: string;
  readonly description: string;
}

export function isLocal(person: Pick<Person, "source">): boolean {
  return person.source.startsWith(LOCAL_SOURCE);
}

/** Source of a person taken from Künye's Şahıslar table that has no link of its own. */
export const TABLE_SOURCE = "kunye:sahislar:";
export const TABLE_LABEL = "Şahıslar tablosu";

export function isTable(person: Pick<Person, "source">): boolean {
  return person.source.startsWith(TABLE_SOURCE);
}

/** Where an entry comes from when it is not a catalog link: "kendi kaydı", "Şahıslar tablosu" or null. */
export function ownOrigin(person: Pick<Person, "source">): string | null {
  return isLocal(person) ? "kendi kaydı" : isTable(person) ? TABLE_LABEL : null;
}

/** A row of Künye's Şahıslar table (src/core/persons.ts), as much as Vefeyât needs. */
export interface TableRow {
  readonly dia: string;
  readonly diaFull?: string;
  readonly death?: string;
  readonly group?: string;
  readonly link?: string;
}

/**
 * Künye's Şahıslar table as catalog entries: only persons with a death date the
 * catalog does not already have under the same name (a second "Gazzâlî" would
 * make every mention ambiguous). A name in `distinct` (the user said this row is
 * not the catalog person of that name) is taken all the same: both are offered.
 */
export function tablePeople(rows: readonly TableRow[], base: Catalog, distinct: readonly string[] = []): Person[] {
  if (rows.length === 0) return [];
  const known = new Set<string>();
  for (const p of base.people) {
    known.add(normalize(p.shortName));
    if (p.fullName) known.add(normalize(p.fullName));
  }
  const apart = new Set(distinct.map(normalize));
  const out: Person[] = [];
  const seen = new Map<string, Set<string>>();
  for (const row of rows) {
    const shortName = (row.dia ?? "").trim().replace(/\s+/g, " ");
    if (!isValidAlias(shortName) || shortName.length < 2) continue;
    const deathDate = normalizeDate(row.death ?? "");
    if (!deathDate) continue;
    const key = normalize(shortName);
    const full = (row.diaFull ?? "").trim().replace(/\s+/g, " ");
    if (!apart.has(key) && (known.has(key) || (full && known.has(normalize(full))))) continue;
    // A shared short name alone cannot suppress a second identity.
    const identity = row.link?.match(/^https:\/\/(?:www\.)?(?:islamansiklopedisi\.org\.tr|wikidata\.org)\/[^?#]+/)?.[0];
    const bucket = identity ?? key + "|" + deathDate;
    const previous = seen.get(bucket) ?? new Set<string>();
    if (previous.size && (identity || !full || previous.has(full))) continue;
    previous.add(full);
    seen.set(bucket, previous);
    // A row with its DİA (or other) link keeps it, for "DİA maddesini aç".
    const link = row.link && /^https:\/\//.test(row.link) ? row.link : TABLE_SOURCE + key.replace(/ /g, "-");
    out.push({ shortName, fullName: full, originalName: "", deathDate, description: [TABLE_LABEL, row.group].filter(Boolean).join(" · "), source: link });
  }
  return out;
}

/** A stable source for the record: its normalized short name. */
export function localSource(shortName: string): string {
  return LOCAL_SOURCE + normalize(shortName).replace(/ /g, "-");
}

export function toPerson(local: LocalPerson): Person {
  return { shortName: local.shortName, fullName: local.fullName, originalName: "", deathDate: local.deathDate, description: local.description, source: localSource(local.shortName) };
}

/**
 * The date as Vefeyât writes it: "1950" → "(ö. 1950)", "1890-1950" →
 * "(1890-1950)", "ö. 505/1111" → "(ö. 505/1111)"; a date already in
 * parentheses is kept. Null when no year can be read.
 */
export function normalizeDate(input: string): string | null {
  const value = input.trim().replace(/\s+/g, " ");
  if (!value) return "";
  if (!deathYears(value)) return null;
  if (value.startsWith("(") && value.endsWith(")")) return value;
  if (/^(ö|öl|v|d|m\.\s?ö)\./i.test(value)) return `(${value})`;
  if (/^\d{3,4}\s*-\s*\d{2,4}$/.test(value)) return `(${value.replace(/\s/g, "")})`;
  return `(ö. ${value})`;
}

/** Checks one record; returns the cleaned record or the reason it is refused. */
export function validateLocal(input: LocalPerson): { ok: true; person: LocalPerson } | { ok: false; reason: string } {
  const shortName = input.shortName.trim().replace(/\s+/g, " ");
  if (!isValidAlias(shortName) || shortName.length < 2) return { ok: false, reason: "Kısa ad geçerli değil (en az iki harf, tek satır)." };
  const deathDate = normalizeDate(input.deathDate);
  if (deathDate === null) return { ok: false, reason: "Ölüm tarihinde yıl okunamadı. Örnek: 1950, ö. 505/1111 ya da 1890-1950." };
  return {
    ok: true,
    person: { ...(input.identity ? { identity: input.identity } : {}), shortName, fullName: input.fullName.trim().replace(/\s+/g, " "), deathDate, description: input.description.trim().slice(0, 300) },
  };
}

export function parseLocalPersons(stored: unknown): LocalPerson[] {
  if (typeof stored !== "string") return [];
  try {
    const value: unknown = JSON.parse(stored);
    if (!Array.isArray(value)) return [];
    const out: LocalPerson[] = [];
    for (const item of value.slice(0, LOCAL_LIMIT)) {
      if (!item || typeof item !== "object") continue;
      const r = item as Record<string, unknown>;
      const checked = validateLocal({
        ...(typeof r.identity === "string" && /^(?:id:[a-f0-9]{32}|wd:Q[1-9]\d{0,11}|[^\r\n|]+\|[^\r\n|]*)$/.test(r.identity) ? { identity: r.identity } : {}),
        shortName: String(r.shortName ?? ""),
        fullName: String(r.fullName ?? ""),
        deathDate: String(r.deathDate ?? ""),
        description: String(r.description ?? ""),
      });
      if (checked.ok) out.push(checked.person);
    }
    return out;
  } catch {
    return [];
  }
}

/** New records get a persistent seed. Only an explicit edit may rename a record. */
export function upsertLocal(list: readonly LocalPerson[], person: LocalPerson, editing?: LocalPerson): LocalPerson[] {
  const key = localSource(person.shortName);
  const previous = editing
    ? list.find((p) => localIdentity(p) === localIdentity(editing))
    : list.find((p) => localSource(p.shortName) === key);
  if (editing && (!previous || JSON.stringify(previous) !== JSON.stringify(editing))) {
    throw new Error("Şahıs kaydı değişti. Yeniden açın.");
  }
  if (!previous && list.length >= LOCAL_LIMIT) throw new Error("Kendi şahıslarım kayıt sınırına ulaşıldı.");
  const identity = previous ? localIdentity(previous) : person.identity ?? newLocalIdentity();
  if ((previous && person.identity && identity !== person.identity) ||
      list.some((p) => p !== previous && (localSource(p.shortName) === key || localIdentity(p) === identity))) {
    throw new Error("Aynı kısa ad veya kimlik başka bir kayıtta var. Kayıtlar değiştirilmedi.");
  }
  return [...list.filter((p) => p !== previous), { ...person, identity }];
}

/** The catalog with the document's own people added. */
export function withLocal(base: Catalog, locals: readonly LocalPerson[]): Catalog {
  return locals.length === 0 ? base : Catalog.combine([base], locals.map(toPerson));
}
