/**
 * Word'de ilmî ilişki fişleri (W3.03): şahıs kartından kaynaklı hoca-talebe, icâzet, reddiye …
 *
 * Masaüstündeki ilişki fişlerinin (desktop/kutuphane/iliskiler.ts) Word karşılığıdır; aynı
 * çekirdek kuralları (`checkRelation`, `checkChronology`) kullanır:
 * - kaynaksız ilişki kaydedilmez;
 * - kronolojik olarak imkânsız ilişki kaydedilmez (sebebi söylenir);
 * - şüpheli ve denetlenemeyen ilişki kaydedilir, hükmü kartta görünür;
 * - ilişki iki şahsı birleştirmez, teşhis yapmaz: yalnız seçilen iki kimliği bağlar.
 *
 * Fişler IndexedDB'nin mevcut meta deposunda tek değer olarak durur (`otorite:iliskiler`);
 * şema değişmez. Karşı tarafın tarihleri kayıt anındaki hâliyle saklanır ki kronoloji, karşı
 * tarafın kaydı bulunamadığında da denetlenebilsin.
 */
import { type Certainty, type SourceRef, CERTAINTIES } from "./kaynak.js";
import { type PersonRecord, displayName, emptyPerson } from "./sahis.js";
import { parseDate } from "./tarih.js";
import { normalize } from "../../../vefeyat/src/core/normalize.js";
import type { Person } from "../../../vefeyat/src/core/catalog.js";
import { type Finding, type PersonRelation, type PersonRelationType, PERSON_RELATION_LABEL, checkChronology, checkRelation } from "./iliski.js";

export const RELATIONS_KEY = "otorite:iliskiler";

/** Bir tarafın kayıt anındaki özeti: ad ve geçerli (reddedilmemiş) tarih rivayetleri. */
export interface PartyRef {
  id: string;
  name: string;
  death: string[];
  birth: string[];
}

export interface StoredRelation {
  key: string;
  relation: PersonRelation;
  parties: Record<string, PartyRef>;
  at: string;
}

/** Karşı tarafın ilişkideki yeri: "from" hoca, icâzet veren, reddiye/şerh yazan; "to" öteki. */
export type Side = "from" | "to";

/** Yönlü ilişkilerde karşı tarafın karttaki adı; yönsüz ilişkilerde tek ad. */
const OTHER_LABEL: Record<PersonRelationType, Record<Side, string> | string> = {
  "hoca-talebe": { from: "Hocası", to: "Talebesi" },
  icazet: { from: "İcâzet aldığı", to: "İcâzet verdiği" },
  "eser-okuma": { from: "Eser okuduğu", to: "Eser okuttuğu" },
  "serh-telifi": { from: "Eserine şerh/hâşiye yazan", to: "Eserine şerh/hâşiye yazdığı" },
  reddiye: { from: "Ona reddiye yazan", to: "Reddiye yazdığı" },
  mutalaa: "Birlikte mütalaa ettiği",
  munazara: "Münazara ettiği",
  "ayni-kurum": "Aynı kurumda görev yaptığı",
  seyahat: "Birlikte seyahat ettiği",
  karsilasma: "Belgelenmiş karşılaşma",
};

/** Formdaki seçenekler: değer "tür:yön" (yönsüzde yön "from"). */
export const RELATION_CHOICES: readonly { value: string; label: string }[] = (Object.keys(OTHER_LABEL) as PersonRelationType[]).flatMap((type) => {
  const l = OTHER_LABEL[type];
  return typeof l === "string" ? [{ value: `${type}:from`, label: l }] : (["from", "to"] as const).map((side) => ({ value: `${type}:${side}`, label: l[side] }));
});

export function parseChoice(value: string): { type: PersonRelationType; side: Side } | null {
  const [type, side] = value.split(":");
  if (!type || !(type in PERSON_RELATION_LABEL) || (side !== "from" && side !== "to")) return null;
  return { type: type as PersonRelationType, side };
}

/** Karşı tarafın, kartın şahsına göre adı ("Hocası", "Talebesi" …). */
export function otherLabel(r: PersonRelation, selfIds: ReadonlySet<string>): string {
  const l = OTHER_LABEL[r.type];
  if (typeof l === "string") return l;
  return selfIds.has(r.to) ? l.from : l.to;
}

export const partyOf = (p: PersonRecord): PartyRef => ({
  id: p.id,
  name: displayName(p),
  death: p.death.filter((c) => !c.rejected).map((c) => c.value.text),
  birth: p.birth.filter((c) => !c.rejected).map((c) => c.value.text),
});

/** Saklanan özetten kronoloji denetimine yetecek kayıt. */
export function partyRecord(ref: PartyRef): PersonRecord {
  const p = emptyPerson(ref.id, "kullanici", ref.name);
  const claim = (text: string) => ({ value: parseDate(text), sources: [], certainty: "kuvvetli" as const, origin: "katalog" as const });
  p.death = ref.death.map(claim);
  p.birth = ref.birth.map(claim);
  return p;
}

/** Tarih yazımına önek: kaynak "ö." ya da "1858-1917" yazdıysa olduğu gibi. */
export function datedText(text: string, mark: "ö." | "d."): string {
  const t = text.trim();
  return /^(?:ö\.|öl\.|v\.|d\.|doğ\.)|^\(|\d\s*[-–]\s*\d/i.test(t) ? t : `${mark} ${t}`;
}

export interface RelationDraft {
  choice: string;
  self: PersonRecord;
  other: PersonRecord;
  source: SourceRef;
  certainty: Certainty;
  date?: string;
  place?: string;
  work?: string;
  note?: string;
}

const clean = (s: string | undefined): string => (s ?? "").replace(/\s+/g, " ").trim();

/** Formdan ilişki: denetler, kronolojiyi yoklar. İmkânsız ilişki kaydedilmez. */
export function draftRelation(d: RelationDraft): { ok: true; stored: Omit<StoredRelation, "key" | "at">; findings: Finding[] } | { ok: false; reason: string } {
  const choice = parseChoice(d.choice);
  if (!choice) return { ok: false, reason: "İlişki türünü seçin." };
  if (!CERTAINTIES.includes(d.certainty)) return { ok: false, reason: "Kesinliği seçin." };
  const dateText = clean(d.date);
  const date = dateText ? parseDate(dateText) : undefined;
  if (date && !date.range) return { ok: false, reason: `Tarih anlaşılamadı: ${dateText}. Takvimi belirtin (ör. 480/1087 ya da h. 480).` };
  for (const [label, v] of [["Kaynak", d.source.title], ["Yer", d.place], ["Eser", d.work], ["Not", d.note]] as const) {
    if (clean(v).length > 300) return { ok: false, reason: `${label} çok uzun (en çok 300 harf).` };
  }
  const source: SourceRef = { ...d.source, title: clean(d.source.title), volume: clean(d.source.volume) || undefined, page: clean(d.source.page) || undefined };
  const [from, to] = choice.side === "from" ? [d.other, d.self] : [d.self, d.other];
  const relation: PersonRelation = {
    type: choice.type, from: from.id, to: to.id, sources: source.title ? [source] : [], certainty: d.certainty,
    ...(date ? { date } : {}), ...(clean(d.place) ? { place: clean(d.place) } : {}), ...(clean(d.work) ? { work: clean(d.work) } : {}), ...(clean(d.note) ? { note: clean(d.note) } : {}),
  };
  const issues = checkRelation(relation);
  if (issues.length) return { ok: false, reason: issues.join(" ") };
  const findings = checkChronology(relation, (id) => (id === d.self.id ? d.self : id === d.other.id ? d.other : undefined));
  const impossible = findings.find((f) => f.verdict === "imkansiz");
  if (impossible) return { ok: false, reason: `Kronolojik olarak imkânsız, kaydedilmedi: ${impossible.message}` };
  return { ok: true, stored: { relation, parties: { [d.self.id]: partyOf(d.self), [d.other.id]: partyOf(d.other) } }, findings };
}

const sameRelation = (a: PersonRelation, b: PersonRelation): boolean => {
  const s = (r: PersonRelation) => r.sources[0];
  return a.type === b.type && a.from === b.from && a.to === b.to && s(a)?.title === s(b)?.title && (s(a)?.volume ?? "") === (s(b)?.volume ?? "") && (s(a)?.page ?? "") === (s(b)?.page ?? "");
};

/** Yeni fiş; aynı tür, yön ve kaynaklı eski fişin yerine geçer. */
export function addRelation(list: readonly StoredRelation[], s: Omit<StoredRelation, "key" | "at">, at = new Date().toISOString()): StoredRelation[] {
  const key = `${at}-${Math.random().toString(36).slice(2, 8)}`;
  return [...list.filter((x) => !sameRelation(x.relation, s.relation)), { ...s, key, at }];
}

export const removeRelation = (list: readonly StoredRelation[], key: string): StoredRelation[] => list.filter((x) => x.key !== key);

/** Kartın şahsına (ve ona yönlendirilmiş kimliklere) ait fişler. */
export const relationsOf = (list: readonly StoredRelation[], ids: ReadonlySet<string>): StoredRelation[] =>
  list.filter((s) => ids.has(s.relation.from) || ids.has(s.relation.to));

/**
 * Kartta gösterilecek kronoloji hükmü: kartın şahsı güncel kaydıyla (reddedilen rivayetler
 * düşmüş), karşı taraf kayıt anındaki özetiyle denetlenir.
 */
export function relationFindings(s: StoredRelation, self: PersonRecord, selfIds: ReadonlySet<string>): Finding[] {
  const r = { ...s.relation, from: selfIds.has(s.relation.from) ? self.id : s.relation.from, to: selfIds.has(s.relation.to) ? self.id : s.relation.to };
  return checkChronology(r, (id) => (id === self.id ? self : s.parties[id] ? partyRecord(s.parties[id]!) : undefined));
}

/** Karşı tarafın özeti. */
export function otherParty(s: StoredRelation, selfIds: ReadonlySet<string>): PartyRef | undefined {
  const id = selfIds.has(s.relation.from) ? s.relation.to : s.relation.from;
  return s.parties[id];
}

const isStr = (v: unknown): v is string => typeof v === "string";
const isParty = (v: unknown): v is PartyRef => !!v && typeof v === "object" && isStr((v as PartyRef).id) && isStr((v as PartyRef).name)
  && Array.isArray((v as PartyRef).death) && (v as PartyRef).death.every(isStr) && Array.isArray((v as PartyRef).birth) && (v as PartyRef).birth.every(isStr);

/** Depodan ya da yedekten okunan değer: bozuk ve kaynaksız fişler sessizce düşer. */
export function parseRelations(value: unknown): StoredRelation[] {
  if (!Array.isArray(value)) return [];
  const out: StoredRelation[] = [];
  for (const v of value) {
    if (!v || typeof v !== "object") continue;
    const s = v as StoredRelation;
    const r = s.relation;
    if (!isStr(s.key) || !isStr(s.at) || !r || typeof r !== "object" || !(r.type in PERSON_RELATION_LABEL) || !isStr(r.from) || !isStr(r.to) || !/^KP-/.test(r.from) || !/^KP-/.test(r.to)) continue;
    if (!CERTAINTIES.includes(r.certainty) || !Array.isArray(r.sources) || !r.sources.length || !r.sources.every((x) => x && isStr(x.title) && x.title.trim())) continue;
    if (!s.parties || typeof s.parties !== "object" || !isParty(s.parties[r.from]) || !isParty(s.parties[r.to])) continue;
    out.push(s);
    if (out.length >= 5000) break;
  }
  return out;
}

// ---------------------------------------------------------------- karşı tarafı katalogdan seçme

export const labelOf = (p: Person): string => `${p.shortName}${p.deathDate ? ` (${p.deathDate.replace(/^\(|\)$/g, "")})` : ""}`;

/** Katalogun aranabilir anahtarları: bir kez, ilk yazışta. */
const keyCache = new WeakMap<readonly Person[], string[]>();
function keysOf(catalog: readonly Person[]): string[] {
  let keys = keyCache.get(catalog);
  if (!keys) {
    keys = catalog.map((p) => normalize(`${p.shortName} ${p.fullName}`).replace(/ /g, ""));
    keyCache.set(catalog, keys);
  }
  return keys;
}

/** Yazılan sözcüklerin hepsini içeren ilk sekiz katalog satırı. */
export function findPersons(catalog: readonly Person[], q: string, limit = 8): Person[] {
  const words = normalize(q).split(/\s+/).filter((w) => w.length > 1);
  if (!words.length) return [];
  const keys = keysOf(catalog);
  const out: Person[] = [];
  for (let i = 0; i < catalog.length && out.length < limit; i++) if (words.every((w) => keys[i]!.includes(w))) out.push(catalog[i]!);
  return out;
}

/** Aynı ad ve tarihli satırlar kaynaklarıyla ayrılır (DİA, Wikidata Q…): biri öbürüne katılmaz. */
export function offeredLabels(found: readonly Person[]): Map<string, Person[]> {
  const byLabel = new Map<string, Person[]>();
  for (const p of found) byLabel.set(labelOf(p), [...(byLabel.get(labelOf(p)) ?? []), p]);
  const out = new Map<string, Person[]>();
  for (const [label, rows] of byLabel) {
    if (rows.length === 1) { out.set(label, rows); continue; }
    rows.forEach((p, i) => {
      const origin = /islamansiklopedisi\.org\.tr/.test(p.source) ? "DİA" : /wikidata\.org\/wiki\/(Q\d+)/.exec(p.source)?.[1] ? `Wikidata ${/wikidata\.org\/wiki\/(Q\d+)/.exec(p.source)![1]}` : `kayıt ${i + 1}`;
      const key = `${label} · ${origin}`;
      out.set(key, [...(out.get(key) ?? []), p]);
    });
  }
  return out;
}
