/**
 * İlmî ilişkiler ve kronolojik tahkik (İş paketi 11E, ADR-0006).
 *
 * İlişki ancak bir kaynağa dayanarak kurulur; kaynaksız ilişki kaydedilmez. Aynı dönemde
 * yaşamış olmak görüşmenin kanıtı değildir: `contemporaneity` yalnız "mümkün/imkânsız" der,
 * hiçbir zaman ilişki üretmez. Kronoloji denetimi tarih aralıklarıyla yapılır; tarihler belirsiz
 * olduğunda "imkânsız" yalnız aralıklar hiçbir biçimde kesişmiyorsa söylenir.
 */
import type { Certainty, SourceRef } from "./kaynak.js";
import { type PersonRecord, displayName } from "./sahis.js";
import { type DateValue, type YearRange, overlaps } from "./tarih.js";
import type { WorkRecord } from "./eser.js";

export type PersonRelationType = "hoca-talebe" | "icazet" | "eser-okuma" | "mutalaa" | "munazara" | "serh-telifi" | "reddiye" | "ayni-kurum" | "seyahat" | "karsilasma";
export const PERSON_RELATION_LABEL: Record<PersonRelationType, string> = {
  "hoca-talebe": "hoca-talebe", icazet: "icâzet", "eser-okuma": "eser okuma", mutalaa: "birlikte mütalaa", munazara: "ilmî münazara",
  "serh-telifi": "şerh/hâşiye telifi", reddiye: "reddiye", "ayni-kurum": "aynı kurumda görev", seyahat: "seyahat", karsilasma: "belgelenmiş karşılaşma",
};
/** Şahısların aynı anda hayatta olmasını gerektiren ilişkiler. */
const NEEDS_MEETING: ReadonlySet<PersonRelationType> = new Set(["hoca-talebe", "icazet", "eser-okuma", "mutalaa", "munazara", "karsilasma", "seyahat"]);

export interface PersonRelation {
  type: PersonRelationType;
  /** Hoca-talebede hoca, icâzette icâzet veren, reddiyede reddiye yazan. */
  from: string;
  to: string;
  date?: DateValue;
  place?: string;
  /** Eser okumada okunan eser (KE). */
  work?: string;
  sources: SourceRef[];
  certainty: Certainty;
  note?: string;
}

/** Kaydetmeden önce: kaynaksız ilişki reddedilir. */
export function checkRelation(r: PersonRelation): string[] {
  const issues: string[] = [];
  if (!r.sources.length || r.sources.some((s) => !s.title.trim())) issues.push("İlişki kaynaksız kaydedilemez.");
  if (r.from === r.to) issues.push("Şahıs kendisiyle ilişkilendirilemez.");
  if (r.type === "eser-okuma" && !r.work) issues.push("Eser okumada okunan eser belirtilmeli.");
  return issues;
}

export type Verdict = "tutarli" | "supheli" | "imkansiz" | "denetlenemedi";
export interface Finding {
  verdict: Verdict;
  message: string;
}

/**
 * Bir tarih türündeki bütün geçerli (reddedilmemiş) rivayetlerin kapsadığı aralık. İhtilaflı
 * tarihlerde "imkânsız" hükmü yalnız her rivayette imkânsızsa verilir (AUDIT-ADIM-11 B-01):
 * bu yüzden en geniş aralık kullanılır; tek rivayete dayanan çelişki "şüpheli" kalır.
 */
function span(claims: PersonRecord["death"]): { min: number; max: number; narrowMin: number; narrowMax: number } | undefined {
  const ranges = claims.filter((c) => !c.rejected).flatMap((c) => c.value.range ? [c.value.range] : []);
  if (!ranges.length) return undefined;
  return {
    min: Math.min(...ranges.map((r) => r.min)), max: Math.max(...ranges.map((r) => r.max)),
    narrowMin: Math.max(...ranges.map((r) => r.min)), narrowMax: Math.min(...ranges.map((r) => r.max)),
  };
}
const deathSpan = (p: PersonRecord) => span(p.death);
const birthSpan = (p: PersonRecord) => span(p.birth);

/** Ömrün yıl aralığı: doğumun en erkeninden ölümün en geçine. Bilinmeyen uç açık kalır. */
function life(p: PersonRecord): { from?: number; to?: number; birthKnown: boolean } {
  const b = birthSpan(p), d = deathSpan(p);
  return { from: b?.min, to: d?.max, birthKnown: !!b };
}

/** Bir talebenin bir hocadan okuyabileceği en erken yaş (yıl). */
export const MIN_STUDENT_AGE = 5;

/**
 * İki şahsın aynı anda hayatta olabilmesi. Sonuç "mümkün" olsa bile bu bir görüşme kanıtı
 * değildir; yalnız imkânsızlığı göstermek için kullanılır.
 */
export function contemporaneity(a: PersonRecord, b: PersonRecord): Finding {
  const la = life(a), lb = life(b);
  if (la.to !== undefined && lb.from !== undefined && la.to < lb.from) return { verdict: "imkansiz", message: `${displayName(a)} öldüğünde ${displayName(b)} henüz doğmamıştı.` };
  if (lb.to !== undefined && la.from !== undefined && lb.to < la.from) return { verdict: "imkansiz", message: `${displayName(b)} öldüğünde ${displayName(a)} henüz doğmamıştı.` };
  const da = deathSpan(a), db = deathSpan(b);
  // Bir rivayete göre imkânsız, ötekine göre mümkün: hüküm verilmez, ihtilaf gösterilir.
  const ba = birthSpan(a), bb = birthSpan(b);
  if ((da && bb && da.narrowMax < bb.narrowMin) || (db && ba && db.narrowMax < ba.narrowMin)) {
    return { verdict: "supheli", message: "İhtilaflı tarihlerden birine göre aynı dönemde yaşamamışlar; rivayetleri karşılaştırın." };
  }
  if (!da || !db) return { verdict: "denetlenemedi", message: "Ölüm tarihlerinden biri bilinmiyor." };
  if (!la.birthKnown && !lb.birthKnown) return { verdict: "denetlenemedi", message: "Doğum tarihleri bilinmeden aynı dönemde yaşadıkları gösterilemez; yalnız ölüm tarihleri var." };
  return { verdict: "tutarli", message: "Aynı dönemde yaşamış olabilirler (bu, görüştüklerinin kanıtı değildir)." };
}

/** Bir ilişkinin kronolojik tutarlılığı. */
export function checkChronology(r: PersonRelation, get: (id: string) => PersonRecord | undefined): Finding[] {
  const a = get(r.from), b = get(r.to);
  if (!a || !b) return [{ verdict: "denetlenemedi", message: "İlişkinin taraflarından biri otoritede yok." }];
  const out: Finding[] = [];
  if (NEEDS_MEETING.has(r.type)) {
    const c = contemporaneity(a, b);
    if (c.verdict === "denetlenemedi" || c.verdict === "supheli") out.push(c);
    if (c.verdict === "imkansiz") out.push({ verdict: "imkansiz", message: `${PERSON_RELATION_LABEL[r.type]}: ${c.message}` });
    if (r.type === "hoca-talebe" || r.type === "icazet") {
      const teacherDeath = deathSpan(a), studentBirth = birthSpan(b);
      if (c.verdict !== "imkansiz" && teacherDeath && studentBirth && teacherDeath.max < studentBirth.min + MIN_STUDENT_AGE) {
        out.push({ verdict: "supheli", message: `${displayName(a)} öldüğünde ${displayName(b)} en çok ${teacherDeath.max - studentBirth.min} yaşındaydı.` });
      }
    }
  }
  if (r.date?.range) {
    for (const p of [a, b]) {
      const indirect = (r.type === "reddiye" || r.type === "serh-telifi") && p === b;
      const d = deathSpan(p), bi = birthSpan(p);
      if (!indirect && d && r.date.range.min > d.max) out.push({ verdict: "imkansiz", message: `İlişkinin tarihi ${displayName(p)}'nin ölümünden sonra.` });
      if (bi && r.date.range.max < bi.min) out.push({ verdict: "imkansiz", message: `İlişkinin tarihi ${displayName(p)}'nin doğumundan önce.` });
    }
  }
  if (r.type === "reddiye" || r.type === "serh-telifi") {
    const writer = deathSpan(a), targetBirth = birthSpan(b);
    if (writer && targetBirth && writer.max < targetBirth.min) out.push({ verdict: "imkansiz", message: `${displayName(a)}, ${displayName(b)} doğmadan ölmüş; ona ${PERSON_RELATION_LABEL[r.type]} yazamaz.` });
  }
  if (!out.length) out.push(r.sources.length ? { verdict: "tutarli", message: "Kronolojik çelişki bulunmadı." } : { verdict: "denetlenemedi", message: "Kaynaksız ilişki." });
  return out;
}

/**
 * Müellif-eser uyuşmazlıkları: telif tarihi müellifin ölümünden sonra, ya da şerh/hâşiye
 * yazarı metnin müellifinden önce ölmüş. `persons` ve `works` çözülmüş (yönlendirilmiş) kayıtlardır.
 */
export function checkWork(w: WorkRecord, persons: (id: string) => PersonRecord | undefined, works: (id: string) => WorkRecord | undefined): Finding[] {
  const out: Finding[] = [];
  const composed = w.composed.find((c) => !c.rejected)?.value.range;
  for (const a of w.attributions.filter((x) => !x.rejected)) {
    const p = persons(a.value);
    const d = p ? deathSpan(p) : undefined;
    if (p && d && composed && composed.min > d.max) out.push({ verdict: "imkansiz", message: `"${w.titles[0]?.value}" telif tarihi ${displayName(p)}'nin ölümünden sonra.` });
  }
  for (const r of w.relations) {
    if (!["serh", "hasiye", "talika", "ihtisar", "reddiye", "zeyl", "tekmile", "nazm"].includes(r.type)) continue;
    const base = works(r.target);
    if (!base) continue;
    const baseComposed = base.composed.find((c) => !c.rejected)?.value.range;
    if (composed && baseComposed && composed.max < baseComposed.min) out.push({ verdict: "imkansiz", message: `"${w.titles[0]?.value}" hedef aldığı "${base.titles[0]?.value}"den önce yazılmış görünüyor.` });
    for (const a of w.attributions.filter((x) => !x.rejected)) {
      for (const ba of base.attributions.filter((x) => !x.rejected)) {
        const pa = persons(a.value), pb = persons(ba.value);
        const da = pa ? deathSpan(pa) : undefined, bb = pb ? birthSpan(pb) : undefined, db = pb ? deathSpan(pb) : undefined;
        if (pa && pb && da && (bb ? da.max < bb.min : db ? da.max < db.min - 120 : false)) out.push({ verdict: "imkansiz", message: `${displayName(pa)}, ${displayName(pb)}'nin eserine ${r.type === "reddiye" ? "reddiye" : "şerh"} yazamaz: ondan önce ölmüş.` });
      }
    }
  }
  return out;
}

/** Bir zaman çizelgesinde gösterilecek aralık: kesinlik payı saklanmaz, ayrıca bildirilir. */
export function displayRange(d: DateValue | undefined): { range?: YearRange; approximate: boolean } {
  if (!d?.range) return { approximate: true };
  return { range: d.range, approximate: d.precision !== "yil" || !!d.doubtful || d.range.max - d.range.min > 1 };
}

export { overlaps };
