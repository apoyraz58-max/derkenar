/**
 * Künye ID eser otoritesi (İş paketi 11C, ADR-0006).
 *
 * IFLA LRM eşlemesi: Eser (LRM-E2 Work) → Metin versiyonu (E3 Expression; tercüme de bir
 * versiyondur) → Baskı/neşir/tahkik (E4 Manifestation) ve Yazma nüsha (E5 Item). Pasaj bir
 * versiyonun belirli bir baskıdaki ya da nüshadaki yeridir. BIBFRAME'de Work/Instance/Item.
 *
 * Kişisel kütüphanedeki kayıtlar (atıf yapılan kaynaklar) baskıya `itemKeys` ile bağlanır;
 * kayıtlar ve anahtarları değişmez. Bu yüzden eserlerin birleştirilmesi dipnotları ve
 * kaynakçaları bozmaz: atıf yine aynı kayıttan, aynı cilt ve sayfayla yazılır.
 */
import { normalize } from "../../../vefeyat/src/core/normalize.js";
import { type Claim, type SourceRef, mergeClaims } from "./kaynak.js";
import { type ExternalId, isId } from "./kimlik.js";
import type { DateValue } from "./tarih.js";

export type TitleType = "meshur" | "tam" | "arapca" | "tr" | "en" | "kisa" | "varyant";
export interface Title {
  type: TitleType;
  value: string;
  lang?: string;
  sources?: SourceRef[];
}

/** Eserler arası ilişkiler: kaynak eser → hedef eser (ör. şerh → metin). */
export type WorkRelationType = "serh" | "hasiye" | "talika" | "ihtisar" | "reddiye" | "tercume" | "iktibas" | "nazm" | "zeyl" | "tekmile";
export const WORK_RELATION_LABEL: Record<WorkRelationType, string> = {
  serh: "şerhi", hasiye: "hâşiyesi", talika: "ta‘lîkası", ihtisar: "ihtisarı", reddiye: "reddiyesi", tercume: "tercümesi", iktibas: "iktibas ettiği", nazm: "manzum hâli", zeyl: "zeyli", tekmile: "tekmilesi",
};

export interface WorkRelation {
  type: WorkRelationType;
  /** Hedef eser (KE). Şerhte metin, hâşiyede şerh. */
  target: string;
  sources: SourceRef[];
  certainty: Claim<unknown>["certainty"];
  note?: string;
}

export interface WorkRecord {
  id: string;
  titles: Title[];
  /** Nispet: birden çok iddia olabilir (ihtilaflı nispet); değer şahıs kimliği (KP). */
  attributions: Claim<string>[];
  /** Telif tarihi. */
  composed: Claim<DateValue>[];
  language?: string;
  subjects: string[];
  relations: WorkRelation[];
  external: ExternalId[];
  mergedInto?: string;
  modified: string;
}

export type ExpressionType = "asil" | "tercume" | "tahrir" | "serh-metni";
export interface ExpressionRecord {
  id: string;
  work: string;
  type: ExpressionType;
  language?: string;
  title?: string;
  /** Tercümede mütercim (KP) iddiaları. */
  translators: Claim<string>[];
  mergedInto?: string;
  modified: string;
}

export type ManifestationType = "baski" | "tahkik" | "nesir" | "tipkibasim" | "dijital";
export interface ManifestationRecord {
  id: string;
  expression: string;
  type: ManifestationType;
  /** Muhakkik/nâşir (KP) iddiaları. */
  editors: Claim<string>[];
  publisher?: string;
  place?: string;
  year?: string;
  edition?: string;
  volumes?: number;
  /** Bu baskıya ait kişisel kütüphane kayıtları (cilt cilt ayrı kayıt olabilir). */
  itemKeys: string[];
  mergedInto?: string;
  modified: string;
}

export interface ManuscriptRecord {
  id: string;
  expression: string;
  library: string;
  shelfmark: string;
  copied?: Claim<DateValue>[];
  copyist?: Claim<string>[];
  folios?: string;
  itemKeys: string[];
  mergedInto?: string;
  modified: string;
}

/** Pasaj: baskıda cilt/sayfa ya da nüshada varak. Baskıya özgü bilgi baskıda kalır. */
export interface PassageRecord {
  id: string;
  work: string;
  at: { manifestation: string; volume?: string; page: string; endPage?: string } | { manuscript: string; folio: string; endFolio?: string };
  quote?: string;
  note?: string;
  modified: string;
}

export type AnyWorkEntity = WorkRecord | ExpressionRecord | ManifestationRecord | ManuscriptRecord | PassageRecord;

function resolve<T extends { id: string; mergedInto?: string }>(records: ReadonlyMap<string, T>, id: string): T | undefined {
  let row = records.get(id);
  if (!row?.mergedInto) return row;
  const seen = new Set<string>();
  while (row?.mergedInto) {
    if (seen.has(row.id)) return undefined;
    seen.add(row.id);
    row = records.get(row.mergedInto);
  }
  return row;
}

/** Otoritenin bellekteki görünümü; depolama katmanı bunu kalıcı kılar. */
export class WorkAuthority {
  readonly works = new Map<string, WorkRecord>();
  readonly expressions = new Map<string, ExpressionRecord>();
  readonly manifestations = new Map<string, ManifestationRecord>();
  readonly manuscripts = new Map<string, ManuscriptRecord>();
  readonly passages = new Map<string, PassageRecord>();
  private readonly byItem = new Map<string, string>();

  put(e: AnyWorkEntity): void {
    const kind = "titles" in e ? "eser" : "translators" in e ? "versiyon" :
      "editors" in e ? "baski" : "shelfmark" in e ? "nusha" : "pasaj";
    if (!isId(e.id, kind) || ("mergedInto" in e && e.mergedInto && !isId(e.mergedInto, kind))) {
      throw new Error("Geçersiz eser varlığı kimliği: " + e.id);
    }
    if ("itemKeys" in e) {
      for (const key of e.itemKeys) {
        const owner = this.byItem.get(key);
        if (!key.trim() || (owner && owner !== e.id)) throw new Error("Geçersiz veya başka baskıya bağlı kütüphane anahtarı: " + key);
      }
      const old = this.manifestations.get(e.id) ?? this.manuscripts.get(e.id);
      for (const key of old?.itemKeys ?? []) this.byItem.delete(key);
      for (const key of e.itemKeys) this.byItem.set(key, e.id);
    }
    if ("titles" in e) this.works.set(e.id, e);
    else if ("translators" in e) this.expressions.set(e.id, e);
    else if ("editors" in e) this.manifestations.set(e.id, { ...e, itemKeys: [...e.itemKeys] });
    else if ("shelfmark" in e) this.manuscripts.set(e.id, { ...e, itemKeys: [...e.itemKeys] });
    else this.passages.set(e.id, e);
  }

  /** Yönlendirmeleri izleyerek geçerli eseri bulur. */
  work(id: string): WorkRecord | undefined {
    return resolve(this.works, id);
  }

  /** Bir kütüphane kaydının bağlı olduğu baskı/nüsha → versiyon → eser zinciri. */
  chainOfItem(itemKey: string): { work?: WorkRecord; expression?: ExpressionRecord; manifestation?: ManifestationRecord; manuscript?: ManuscriptRecord } {
    const id = this.byItem.get(itemKey);
    if (!id) return {};
    const manifestation = resolve(this.manifestations, id);
    const manuscript = resolve(this.manuscripts, id);
    const expression = resolve(this.expressions, (manifestation ?? manuscript)?.expression ?? "");
    return { manifestation, manuscript, expression, work: expression ? this.work(expression.work) : undefined };
  }

  /** Bir eserin bütün versiyonları, baskıları ve nüshaları (birleştirilmiş eserlerinkiler dahil). */
  family(workId: string): { work: WorkRecord; expressions: ExpressionRecord[]; manifestations: ManifestationRecord[]; manuscripts: ManuscriptRecord[] } | undefined {
    const work = this.work(workId);
    if (!work) return undefined;
    const expressions = [...this.expressions.values()].filter((e) => !e.mergedInto && this.work(e.work)?.id === work.id);
    const ids = new Set(expressions.map((e) => e.id));
    return {
      work,
      expressions,
      manifestations: [...this.manifestations.values()].filter((m) => !m.mergedInto && ids.has(resolve(this.expressions, m.expression)?.id ?? "")),
      manuscripts: [...this.manuscripts.values()].filter((m) => !m.mergedInto && ids.has(resolve(this.expressions, m.expression)?.id ?? "")),
    };
  }

  /** Bir eseri hedef alan ilişkiler (şerhleri, hâşiyeleri…) ve eserin kendi ilişkileri. */
  relationsOf(workId: string): { incoming: { from: WorkRecord; relation: WorkRelation }[]; outgoing: WorkRelation[] } {
    const w = this.work(workId);
    if (!w) return { incoming: [], outgoing: [] };
    const incoming: { from: WorkRecord; relation: WorkRelation }[] = [];
    for (const other of this.works.values()) {
      if (other.mergedInto) continue;
      for (const r of other.relations) if (this.work(r.target)?.id === w.id) incoming.push({ from: other, relation: r });
    }
    return { incoming, outgoing: w.relations };
  }

  /** Bir şahsa nispet edilen eserler; ihtilaflı nispetler ayrıca işaretlenir. */
  worksOf(personId: string): { work: WorkRecord; disputed: boolean }[] {
    const out: { work: WorkRecord; disputed: boolean }[] = [];
    for (const w of this.works.values()) {
      if (w.mergedInto) continue;
      const live = w.attributions.filter((a) => !a.rejected);
      if (!live.some((a) => a.value === personId)) continue;
      out.push({ work: w, disputed: live.length > 1 || live.some((a) => a.certainty === "ihtilafli") });
    }
    return out;
  }

  /**
   * İki eseri birleştirir (kullanıcı onayıyla). `other` silinmez, `into`'ya yönlendirilir;
   * versiyonları, baskıları, kütüphane kayıtlarına bağları ve pasajları olduğu gibi kalır,
   * zincir yönlendirmeyle hedefe varır. Kütüphane kayıtları ve atıflar değişmez.
   */
  mergeWorks(intoId: string, otherId: string, opts: { confirmed: true }): WorkRecord {
    if (!opts.confirmed) throw new Error("Eser birleştirme kullanıcı onayı ister.");
    const into = this.work(intoId), other = this.work(otherId);
    if (!into || !other) throw new Error("Eser bulunamadı.");
    if (into.id === other.id) throw new Error("Aynı eser.");
    for (const ea of into.external) {
      const eb = other.external.find((x) => x.scheme === ea.scheme);
      if (eb && eb.value !== ea.value) throw new Error(`Birleştirilemez: farklı ${ea.scheme} kimlikleri.`);
    }
    if (into.relations.some((r) => this.work(r.target)?.id === other.id) || other.relations.some((r) => this.work(r.target)?.id === into.id)) {
      throw new Error("Birleştirilemez: biri ötekinin şerhi, hâşiyesi ya da başka bir ilişkili eseri.");
    }
    const t = new Date().toISOString();
    const merged: WorkRecord = {
      ...into,
      titles: [...into.titles, ...other.titles.filter((x) => !into.titles.some((y) => y.value === x.value))],
      attributions: mergeClaims(into.attributions, other.attributions, (v) => v, true),
      composed: mergeClaims(into.composed, other.composed, (d) => d.text, true),
      subjects: [...new Set([...into.subjects, ...other.subjects])],
      relations: [...into.relations, ...other.relations.filter((r) => !into.relations.some((x) => JSON.stringify(x) === JSON.stringify(r)))],
      external: [...into.external, ...other.external.filter((e) => !into.external.some((x) => x.scheme === e.scheme))],
      modified: t,
    };
    this.works.set(merged.id, merged);
    this.works.set(other.id, { ...other, mergedInto: merged.id, modified: t });
    return merged;
  }
}

/** Eser kaydının tutarlılığı. */
export function validateWork(w: WorkRecord, personExists: (id: string) => boolean): string[] {
  const issues: string[] = [];
  if (!w.titles.some((t) => t.value.trim())) issues.push("eser adı yok");
  if (!isId(w.id, "eser")) issues.push(`geçersiz eser kimliği: ${w.id}`);
  for (const a of w.attributions) {
    if (!isId(a.value, "sahis")) issues.push(`nispet şahıs kimliği değil: ${a.value}`);
    else if (!personExists(a.value)) issues.push(`nispet edilen şahıs otoritede yok: ${a.value}`);
  }
  const live = w.attributions.filter((a) => !a.rejected);
  if (live.length > 1 && live.some((a) => a.certainty !== "ihtilafli")) issues.push("birden çok nispet var ama ihtilaflı işaretlenmemiş");
  for (const r of w.relations) {
    if (r.target === w.id) issues.push("eser kendisiyle ilişkilendirilmiş");
    if (!r.sources.length) issues.push(`kaynaksız ilişki: ${WORK_RELATION_LABEL[r.type]}`);
  }
  return issues;
}

/** Eser adlarının arama anahtarları. */
export const titleKeys = (w: WorkRecord): string[] => [...new Set(w.titles.map((t) => normalize(t.value)).filter(Boolean))];
