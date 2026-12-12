/**
 * Akıllı şahıs teşhisi (İş paketi 11B, ADR-0006): metinde geçen bir adın hangi şahıs olduğunu
 * bağlamdan, belirlenimci kurallarla tartar. Yapay zekâ kullanmaz; her puanın gerekçesi
 * kullanıcıya gösterilir.
 *
 * İhtiyat ilkesi: yanlış teşhis akademik bir hatadır. Kendiliğinden karar ("otomatik") yalnız
 * tek aday kaldığında ya da güçlü ve çelişkisiz bir kanıt (aynı belgede önceki onay, adayın
 * eseri) farkı açtığında verilir. Aksi hâlde karar kullanıcıya bırakılır ("onay").
 */
import { normalize } from "../../../vefeyat/src/core/normalize.js";
import { nameKey } from "./ad.js";
import { preferred } from "./kaynak.js";
import { type PersonRecord, deathOf, birthOf, nameKeys } from "./sahis.js";
import { type YearRange, parseDate, overlaps } from "./tarih.js";

export interface MentionContext {
  /** Adın geçtiği cümle/paragraf ve yakın dipnotların metni. */
  text: string;
  /** Yakında geçen eser adlarından tanınan eserlerin müellifleri: eser adı → şahıs kimlikleri. */
  worksNearby?: { title: string; authors: string[] }[];
  /** Metinde geçen tarihlerin aralıkları ("V./XI. yüzyıl", "ö. 505"). */
  datesNearby?: YearRange[];
  /** Yakında teşhis edilmiş diğer şahıslar. */
  personsNearby?: string[];
  /** Şahıslar arasındaki kaynaklı ilişkiler (kimlik çiftleri). */
  related?: (a: string, b: string) => boolean;
  /** Bu belgede aynı yazımın daha önce onaylandığı şahıs. */
  confirmedInDocument?: string;
  /** Araştırmacının başka belgelerdeki onayları: şahıs kimliği → onay sayısı. */
  confirmedElsewhere?: Record<string, number>;
  /** Araştırmacının bu yazım için reddettiği şahıslar. */
  rejected?: string[];
}

export interface Evidence {
  points: number;
  reason: string;
}

export interface Scored {
  person: PersonRecord;
  score: number;
  evidence: Evidence[];
  /** Adaya karşı en az bir kanıt var. */
  contradicted: boolean;
}

export interface Resolution {
  decision: "otomatik" | "onay" | "yok";
  ranked: Scored[];
  /** Kararın gerekçesi (arayüzde gösterilir). */
  why: string;
}

/** Puanlar (belgelenmiş; değiştirilirse ADR-0006 ve testler güncellenir). */
export const WEIGHTS = {
  confirmedInDocument: 100,
  confirmedElsewhere: 15,
  confirmedElsewhereMax: 30,
  ownWork: 50,
  otherCandidatesWork: -40,
  dateInLife: 15,
  dateAfterDeath: -30,
  madhhab: 10,
  discipline: 8,
  relatedPerson: 12,
  relatedPersonMax: 36,
  fullNameInText: 20,
  rejected: -1000,
} as const;
export const AUTO_SCORE = 50;
export const AUTO_MARGIN = 40;

const MADHHAB_WORDS: Record<string, string[]> = {
  hanefi: ["hanefi", "hanefiyye", "ebu hanife"], safii: ["safii", "safiiyye"], maliki: ["maliki", "malikiyye"], hanbeli: ["hanbeli", "hanabile"],
  eşari: ["esari", "esariyye"], maturidi: ["maturidi", "maturidiyye"], mutezili: ["mutezile", "mutezili"], caferi: ["caferi", "imamiyye", "isna asheri"],
};
const DISCIPLINE_WORDS: Record<string, string[]> = {
  fikih: ["fikih", "fakih", "fukaha"], usul: ["usul", "usulcu", "usulu fikih"], kelam: ["kelam", "kelamci", "mutekellim"], hadis: ["hadis", "muhaddis"],
  tefsir: ["tefsir", "mufessir"], tasavvuf: ["tasavvuf", "sufi", "mutasavvif"], felsefe: ["felsefe", "filozof", "feylesof"], nahiv: ["nahiv", "nahivci"], tarih: ["tarih", "muarrih", "tarihci"],
};

function mentions(text: string, words: readonly string[]): boolean {
  const t = ` ${text} `;
  return words.some((w) => t.includes(` ${w} `) || t.includes(` ${w}`));
}

function lifeRange(p: PersonRecord): YearRange | null {
  const d = deathOf(p)?.range;
  if (!d) return null;
  const b = birthOf(p)?.range;
  return { min: b ? b.min : d.min - 100, max: d.max };
}

/** Bir adayı bağlama göre puanlar. */
export function scoreCandidate(p: PersonRecord, ctx: MentionContext, all: readonly PersonRecord[]): Scored {
  const ev: Evidence[] = [];
  const text = normalize(ctx.text);
  if (ctx.rejected?.includes(p.id)) ev.push({ points: WEIGHTS.rejected, reason: "araştırmacı bu yazım için bu şahsı reddetmiş" });
  if (ctx.confirmedInDocument === p.id) ev.push({ points: WEIGHTS.confirmedInDocument, reason: "bu belgede aynı yazım bu şahıs olarak onaylanmış" });
  else if (ctx.confirmedInDocument) ev.push({ points: -WEIGHTS.confirmedInDocument / 2, reason: "bu belgede aynı yazım başka bir şahıs olarak onaylanmış" });
  const elsewhere = ctx.confirmedElsewhere?.[p.id];
  if (elsewhere) ev.push({ points: Math.min(WEIGHTS.confirmedElsewhereMax, elsewhere * WEIGHTS.confirmedElsewhere), reason: `başka belgelerde ${elsewhere} kez onaylanmış` });

  for (const w of ctx.worksNearby ?? []) {
    if (w.authors.includes(p.id)) ev.push({ points: WEIGHTS.ownWork, reason: `yakında eseri geçiyor: ${w.title}` });
    else if (w.authors.some((a) => all.some((c) => c.id === a))) ev.push({ points: WEIGHTS.otherCandidatesWork, reason: `yakında geçen "${w.title}" başka bir adayın eseri` });
  }

  const lr = lifeRange(p);
  if (lr) {
    for (const d of ctx.datesNearby ?? []) {
      if (overlaps(d, lr)) ev.push({ points: WEIGHTS.dateInLife, reason: `metindeki tarih (${d.min}–${d.max}) ömrüne uyuyor` });
      else if (d.min > lr.max + 30 || d.max < lr.min - 30) ev.push({ points: WEIGHTS.dateAfterDeath, reason: `metindeki tarih (${d.min}–${d.max}) ömrünün dışında` });
    }
  }

  for (const [key, words] of Object.entries(MADHHAB_WORDS)) {
    if (!mentions(text, words)) continue;
    const m = preferred(p.madhhab.filter((c) => normalize(c.value).startsWith(normalize(key).slice(0, 4))));
    if (m && m.sources.length) ev.push({ points: WEIGHTS.madhhab, reason: `metinde ${key} geçiyor; kaynaklı mezhep bilgisi uyuyor` });
    else if (p.madhhab.some((c) => c.sources.length && !c.rejected)) ev.push({ points: -WEIGHTS.madhhab, reason: `metinde ${key} geçiyor; kaynaklı mezhep bilgisi farklı` });
  }
  for (const [key, words] of Object.entries(DISCIPLINE_WORDS)) {
    if (mentions(text, words) && p.disciplines.some((c) => !c.rejected && normalize(c.value).startsWith(key.slice(0, 4)))) ev.push({ points: WEIGHTS.discipline, reason: `metinde ${key} geçiyor; ilmî disiplini uyuyor` });
  }

  if (ctx.related && ctx.personsNearby?.length) {
    let pts = 0;
    const names: string[] = [];
    for (const other of ctx.personsNearby) if (other !== p.id && ctx.related(p.id, other)) { pts += WEIGHTS.relatedPerson; names.push(other); }
    if (pts) ev.push({ points: Math.min(WEIGHTS.relatedPersonMax, pts), reason: `yakında kaynaklı ilişkisi olan şahıslar geçiyor (${names.length})` });
  }

  const full = p.names.filter((n) => n.type === "tam" || n.type === "arapca").map((n) => normalize(n.value)).filter((k) => k.split(" ").length >= 3);
  if (full.some((k) => text.includes(k))) ev.push({ points: WEIGHTS.fullNameInText, reason: "tam adı metinde geçiyor" });

  return { person: p, score: ev.reduce((s, e) => s + e.points, 0), evidence: ev, contradicted: ev.some((e) => e.points < 0) };
}

/** Bir yazıma uyan adaylar (ad anahtarlarının tam eşleşmesi). */
export function candidatesFor(mention: string, records: Iterable<PersonRecord>): PersonRecord[] {
  const key = nameKey(mention);
  const out: PersonRecord[] = [];
  for (const p of records) if (!p.mergedInto && nameKeys(p).includes(key)) out.push(p);
  return out;
}

/** Metinde geçen bir adı teşhis eder. */
export function resolveMention(mention: string, candidates: readonly PersonRecord[], ctx: MentionContext): Resolution {
  const live = candidates.filter((c) => !c.mergedInto);
  if (!live.length) return { decision: "yok", ranked: [], why: `"${mention}" otoritede yok.` };
  const ranked = live.map((c) => scoreCandidate(c, ctx, live)).filter((s) => s.score > WEIGHTS.rejected / 2).sort((a, b) => b.score - a.score || a.person.id.localeCompare(b.person.id));
  if (!ranked.length) return { decision: "onay", ranked, why: "Bütün adaylar reddedilmiş; yeni bir şahıs gerekebilir." };
  const [top, second] = ranked as [Scored, Scored | undefined];
  if (!second) {
    if (top.contradicted) return { decision: "onay", ranked, why: "Tek aday var ama bağlam ona karşı bir kanıt içeriyor." };
    return { decision: "otomatik", ranked, why: "Bu yazıma uyan tek şahıs." };
  }
  const strong = top.evidence.some((e) => e.points >= WEIGHTS.ownWork);
  if (strong && !top.contradicted && top.score >= AUTO_SCORE && top.score - second.score >= AUTO_MARGIN) {
    return { decision: "otomatik", ranked, why: `Güçlü kanıt: ${top.evidence.filter((e) => e.points >= WEIGHTS.ownWork).map((e) => e.reason).join("; ")}.` };
  }
  return { decision: "onay", ranked, why: `${ranked.length} aday var; bağlam kesin karar için yeterli değil.` };
}

/** Yayın yıllarını ömür tarihi sayma. Yalnız seçili adın hemen yanındaki vefat kaydını al. */
export function noteContext(alias: string, text: string, claims: readonly {
  title: string; person: string; sources: string[]; certainty: string;
}[]): MentionContext {
  const context = " " + normalize(text) + " ";
  const titles = new Map<string, { title: string; authors: string[] }>();
  for (const c of claims) {
    if (!["kesin", "kuvvetli"].includes(c.certainty) || !c.sources.some((s) => s.trim())) continue;
    const key = normalize(c.title);
    if (key.length < 5 || !context.includes(" " + key + " ")) continue;
    const work = titles.get(key) ?? { title: c.title, authors: [] as string[] };
    if (!work.authors.includes(c.person)) work.authors.push(c.person);
    titles.set(key, work);
  }
  const dates = new Map<string, YearRange>();
  for (const match of text.matchAll(/\(ö\.\s*(\d{1,4}(?:\/\d{1,4})?)\s*\)/gi)) {
    const before = text.slice(Math.max(0, match.index! - alias.length - 12), match.index).split("\n").pop()!;
    if (!(" " + normalize(before)).endsWith(" " + normalize(alias))) continue;
    const range = parseDate(match[1]!).range;
    if (range) dates.set(range.min + ":" + range.max, range);
  }
  return { text, worksNearby: [...titles.values()], datesNearby: [...dates.values()] };
}
