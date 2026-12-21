/**
 * Word'de eser ilişkileri ve nispet rivayetleri (W3.04, AC-W3.04-8).
 *
 * Eser kimliği: Word'de soyut eser kaydı yoktur; aynı eserin baskılarını bir araya getiren eser
 * anahtarından (alt başlıksız başlık + ilk müellifin soyadı iskeleti, `core/baskilar.ts`)
 * belirlenimci bir Künye ID (KE) türetilir. Anahtar yalnız öneri için kullanılır; kayıtlar
 * birleştirilmez. Fiş, kayıt anındaki başlık ve müellifi de saklar ki anahtar bulunamasa da
 * okunabilsin.
 *
 * Kurallar (eser.ts ile aynı): ilişki ve nispet kaynaksız kaydedilmez; eser kendisiyle
 * ilişkilendirilemez; aynı iki eser arasında ters yönde aynı ilişki (döngü) kaydedilmez. Bir
 * eserin geçerli nispetleri birden çok şahsa gidiyorsa nispet "ihtilaflı" gösterilir; hiçbir
 * rivayet kendiliğinden seçilmez, reddedilen silinmez.
 *
 * Saklama: IndexedDB'nin mevcut meta deposunda iki değer (şema değişmez).
 */
import { type Certainty, type SourceRef, CERTAINTIES } from "./kaynak.js";
import { type WorkRelationType, WORK_RELATION_LABEL } from "./eser.js";
import { deriveId } from "./kimlik.js";
import { normalize } from "../../../vefeyat/src/core/normalize.js";

export const WORK_RELATIONS_KEY = "otorite:eser-iliskileri";
export const ATTRIBUTIONS_KEY = "otorite:nispetler";

/** Eser anahtarından Künye eser kimliği (KE). */
export const workIdOfKey = (key: string): string => deriveId("eser", "kunye-word", key);

/** Fişteki eser: kimlik, anahtar ve kayıt anındaki görünüş. */
export interface WorkRef {
  id: string;
  key: string;
  title: string;
  author: string;
}

export interface StoredWorkRelation {
  key: string;
  type: WorkRelationType;
  /** Şerh, hâşiye, ihtisar, reddiye, tercüme … olan eser. */
  from: WorkRef;
  /** Hedef: şerhte metin, hâşiyede şerh, tercümede asıl. */
  to: WorkRef;
  sources: SourceRef[];
  certainty: Certainty;
  note?: string;
  at: string;
}

export interface StoredAttribution {
  key: string;
  work: WorkRef;
  /** Nispet edilen şahsın adı, kaynağın yazdığı gibi. */
  person: string;
  sources: SourceRef[];
  certainty: Exclude<Certainty, "ihtilafli">;
  rejected?: boolean;
  note?: string;
  at: string;
}

/** Karttaki ad: eser ilişkinin kaynağıysa (şerh) ve hedefiyse (metin). */
const VIEW_LABEL: Record<WorkRelationType, { from: string; to: string }> = {
  serh: { from: "Şerh ettiği eser", to: "Şerhi" },
  hasiye: { from: "Hâşiye yazdığı eser", to: "Hâşiyesi" },
  talika: { from: "Ta‘lîka yazdığı eser", to: "Ta‘lîkası" },
  ihtisar: { from: "İhtisar ettiği eser", to: "İhtisarı" },
  reddiye: { from: "Reddiye yazdığı eser", to: "Reddiyesi" },
  tercume: { from: "Tercüme ettiği eser", to: "Tercümesi" },
  iktibas: { from: "İktibas ettiği eser", to: "Ondan iktibas eden" },
  nazm: { from: "Nazmettiği eser", to: "Manzum hâli" },
  zeyl: { from: "Zeyl yazdığı eser", to: "Zeyli" },
  tekmile: { from: "Tamamladığı eser", to: "Tekmilesi" },
};

/** Formdaki seçenekler: "tür:yön"; yön, açık eserin ilişkideki yeri. */
export const WORK_RELATION_CHOICES: readonly { value: string; label: string }[] = (Object.keys(VIEW_LABEL) as WorkRelationType[]).flatMap((t) => [
  { value: `${t}:from`, label: `Bu eser şunun ${WORK_RELATION_LABEL[t]}` },
  { value: `${t}:to`, label: `Şu eser bunun ${WORK_RELATION_LABEL[t]}` },
]);

export function viewLabel(r: StoredWorkRelation, workId: string): string {
  return r.from.id === workId ? VIEW_LABEL[r.type].from : VIEW_LABEL[r.type].to;
}
export const otherWork = (r: StoredWorkRelation, workId: string): WorkRef => (r.from.id === workId ? r.to : r.from);

const clean = (s: string | undefined): string => (s ?? "").replace(/\s+/g, " ").trim();

function cleanSource(s: SourceRef): SourceRef | null {
  const title = clean(s.title);
  if (!title) return null;
  return { ...s, title, volume: clean(s.volume) || undefined, page: clean(s.page) || undefined };
}

export interface WorkRelationDraft {
  choice: string;
  self: WorkRef;
  other: WorkRef;
  source: SourceRef;
  certainty: Certainty;
  note?: string;
}

export function draftWorkRelation(d: WorkRelationDraft, existing: readonly StoredWorkRelation[]): { ok: true; relation: Omit<StoredWorkRelation, "key" | "at"> } | { ok: false; reason: string } {
  const [type, side] = d.choice.split(":");
  if (!type || !(type in WORK_RELATION_LABEL) || (side !== "from" && side !== "to")) return { ok: false, reason: "İlişki türünü seçin." };
  if (!CERTAINTIES.includes(d.certainty)) return { ok: false, reason: "Kesinliği seçin." };
  if (d.self.id === d.other.id) return { ok: false, reason: "Eser kendisiyle ilişkilendirilemez (aynı eserin baskıları Baskılar listesinde)." };
  const source = cleanSource(d.source);
  if (!source) return { ok: false, reason: "İlişki kaynaksız kaydedilemez: kaynağın adını (ve mümkünse cilt/sayfa) yazın." };
  if (clean(d.note).length > 300 || source.title.length > 300) return { ok: false, reason: "Kaynak ya da not çok uzun (en çok 300 harf)." };
  const [from, to] = side === "from" ? [d.self, d.other] : [d.other, d.self];
  const t = type as WorkRelationType;
  if (existing.some((r) => r.type === t && r.from.id === to.id && r.to.id === from.id))
    return { ok: false, reason: `Ters yönde aynı ilişki kayıtlı ("${to.title}", "${from.title}" eserinin ${WORK_RELATION_LABEL[t]}). Önce onu kaldırın.` };
  return { ok: true, relation: { type: t, from, to, sources: [source], certainty: d.certainty, ...(clean(d.note) ? { note: clean(d.note) } : {}) } };
}

const sameSource = (a: SourceRef | undefined, b: SourceRef | undefined) => a?.title === b?.title && (a?.volume ?? "") === (b?.volume ?? "") && (a?.page ?? "") === (b?.page ?? "");
const newKey = (at: string) => `${at}-${Math.random().toString(36).slice(2, 8)}`;

/** Yeni fiş; aynı tür, yön ve kaynaklı eskisinin yerine geçer. */
export function addWorkRelation(list: readonly StoredWorkRelation[], r: Omit<StoredWorkRelation, "key" | "at">, at = new Date().toISOString()): StoredWorkRelation[] {
  return [...list.filter((x) => !(x.type === r.type && x.from.id === r.from.id && x.to.id === r.to.id && sameSource(x.sources[0], r.sources[0]))), { ...r, key: newKey(at), at }];
}

export const removeByKey = <T extends { key: string }>(list: readonly T[], key: string): T[] => list.filter((x) => x.key !== key);

export const relationsOfWork = (list: readonly StoredWorkRelation[], workId: string): StoredWorkRelation[] =>
  list.filter((r) => r.from.id === workId || r.to.id === workId);

export interface AttributionDraft {
  work: WorkRef;
  person: string;
  source: SourceRef;
  certainty: Exclude<Certainty, "ihtilafli">;
  note?: string;
}

export function draftAttribution(d: AttributionDraft): { ok: true; attribution: Omit<StoredAttribution, "key" | "at"> } | { ok: false; reason: string } {
  const person = clean(d.person);
  if (!person) return { ok: false, reason: "Eserin nispet edildiği şahsın adını yazın." };
  if (person.length > 200) return { ok: false, reason: "Ad çok uzun." };
  if (!["kesin", "kuvvetli", "muhtemel", "zayif"].includes(d.certainty)) return { ok: false, reason: "Kesinliği seçin." };
  const source = cleanSource(d.source);
  if (!source) return { ok: false, reason: "Nispet kaynaksız kaydedilemez: hangi kaynağın bu şahsa nispet ettiğini yazın." };
  return { ok: true, attribution: { work: d.work, person, sources: [source], certainty: d.certainty, ...(clean(d.note) ? { note: clean(d.note) } : {}) } };
}

export function addAttribution(list: readonly StoredAttribution[], a: Omit<StoredAttribution, "key" | "at">, at = new Date().toISOString()): StoredAttribution[] {
  return [...list.filter((x) => !(x.work.id === a.work.id && normalize(x.person) === normalize(a.person) && sameSource(x.sources[0], a.sources[0]))), { ...a, key: newKey(at), at }];
}

/** Reddetmek silmez; geri alınabilir. */
export const setRejected = (list: readonly StoredAttribution[], key: string, rejected: boolean): StoredAttribution[] =>
  list.map((x) => (x.key === key ? (rejected ? { ...x, rejected: true } : (({ rejected: _r, ...rest }) => rest)(x)) : x));

/**
 * Bir eserin nispet durumu: geçerli rivayetlerin şahısları (ad yazımı farkı gözetilmeden).
 * Birden çok şahıs varsa ihtilaflı; tek rivayet "kesin" sayılmaz, kesinliği kendi kesinliğidir.
 */
export function attributionStatus(list: readonly StoredAttribution[], workId: string): { claims: StoredAttribution[]; persons: string[]; disputed: boolean } {
  const claims = list.filter((a) => a.work.id === workId);
  const persons = new Map<string, string>();
  for (const a of claims) if (!a.rejected && !persons.has(normalize(a.person))) persons.set(normalize(a.person), a.person);
  return { claims, persons: [...persons.values()], disputed: persons.size > 1 };
}

const isStr = (v: unknown): v is string => typeof v === "string";
const isWork = (v: unknown): v is WorkRef => !!v && typeof v === "object" && /^KE-/.test(String((v as WorkRef).id)) && isStr((v as WorkRef).key) && isStr((v as WorkRef).title) && isStr((v as WorkRef).author);
const okSources = (v: unknown): v is SourceRef[] => Array.isArray(v) && v.length > 0 && v.every((s) => s && isStr(s.title) && s.title.trim());

/** Depodan ya da yedekten: bozuk ve kaynaksız fişler düşer. */
export function parseWorkRelations(value: unknown): StoredWorkRelation[] {
  if (!Array.isArray(value)) return [];
  return value.filter((r): r is StoredWorkRelation => !!r && typeof r === "object" && isStr(r.key) && isStr(r.at) && r.type in WORK_RELATION_LABEL
    && isWork(r.from) && isWork(r.to) && r.from.id !== r.to.id && okSources(r.sources) && CERTAINTIES.includes(r.certainty)).slice(0, 5000);
}

export function parseAttributions(value: unknown): StoredAttribution[] {
  if (!Array.isArray(value)) return [];
  return value.filter((a): a is StoredAttribution => !!a && typeof a === "object" && isStr(a.key) && isStr(a.at) && isWork(a.work)
    && isStr(a.person) && !!a.person.trim() && okSources(a.sources) && ["kesin", "kuvvetli", "muhtemel", "zayif"].includes(a.certainty)).slice(0, 5000);
}
