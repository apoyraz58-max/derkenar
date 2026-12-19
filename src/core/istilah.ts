/**
 * Künye Istılah (W3.05): terim sözlüğü ve belgede terim yazımının tutarlılığı.
 *
 * Sözlük yerleşik DİA kataloğundan türetilir (ayrı veri dosyası yok; terimin kimliği DİA madde
 * numarasıdır): DİA'nın kendi kısa tanımında "terim", "tabir", "kavram" ya da "ilim" dediği maddeler.
 * Disiplin de o tanımdan okunur ("… fıkıh terimi"). Arapça aslı ve İngilizce karşılık DİA verisinde
 * olmadığından boş kalır; uydurulmaz.
 *
 * Tutarlılık denetimi bir terimin belgede farklı yazılışlarını (usul / usûl, istihsan / istihsân)
 * bildirir. Hiçbir şeyi kendiliğinden değiştirmez. Yazılışları aynı anahtara düşen farklı kavramlar
 * birleştirilmez: DİA aynı anahtar için birden çok yazılış kullanıyorsa (Usul, mûsiki ve miras terimi;
 * Usûl-i Fıkıh) tek bir yazım önerilmez, anlamlar gösterilir ve karar kullanıcıya kalır.
 */
import type { DiaEntry } from "./builtin.js";

export const DISCIPLINES = ["fıkıh", "usûl", "kelâm", "hadis", "tefsir", "felsefe", "mantık", "tasavvuf", "ahlâk", "belâgat", "tarih"] as const;
export type Discipline = (typeof DISCIPLINES)[number];

/** Bütün kelime olarak (JavaScript'in `\b` sınırı "ı", "â" gibi harflerde çalışmaz). */
const words = (alts: readonly string[]): RegExp => new RegExp(`(?<![\\p{L}])(?:${alts.join("|")})(?![\\p{L}])`, "iu");

/** Kelime başı olarak: ekli biçimler de ("Fıkıhta", "tasavvufta"). */
const stemsOf = (alts: readonly string[]): RegExp => new RegExp(`(?<![\\p{L}])(?:${alts.join("|")})`, "iu");

/** DİA tanımındaki sözcükler → disiplin. "Fıkıh usulü" ve "usûl-i fıkıh" usûldür, fıkıh değil. */
const DISCIPLINE_WORDS: readonly [RegExp, Discipline][] = [
  [stemsOf(["usûl-i fıkıh", "usul-i fıkıh", "fıkıh usulü", "fıkıh usûlü"]), "usûl"],
  [stemsOf(["fıkıh", "fıkhî", "fıkhın", "İslâm hukuku", "hukuk"]), "fıkıh"],
  [stemsOf(["kelâm", "kelam", "akaid"]), "kelâm"],
  [stemsOf(["hadis", "hadisçi"]), "hadis"],
  [stemsOf(["tefsir", "Kur’an ilimleri", "Kur’ân ilimleri", "kıraat", "ulûmü’l-Kur’ân"]), "tefsir"],
  [stemsOf(["felsefe", "felsefî"]), "felsefe"],
  [stemsOf(["mantık", "mantıkî"]), "mantık"],
  [stemsOf(["tasavvuf", "tasavvufî", "sûfî"]), "tasavvuf"],
  [stemsOf(["ahlâk", "ahlâkî"]), "ahlâk"],
  [stemsOf(["belâgat", "meânî", "bedî", "beyân"]), "belâgat"],
  [stemsOf(["tarih", "tarihî"]), "tarih"],
];

const TERM_DESC = words(["terim", "terimi", "terimidir", "terimleri", "tabir", "tabiri", "tabirdir", "kavram", "kavramı", "ilim", "ilmi", "ilim dalı", "bilim dalı", "şer‘î delil"]);
/** Kişi, eser, yer, sûre, kurum maddeleri: tanımında "terim" geçse de terim maddesi değildir. */
const NOT_TERM = new RegExp(`^\\(|${words(["eseri", "sûresi", "dergi", "dergisi", "şehir", "şehri", "kasaba", "kasabası", "hanedan", "hanedanı", "devlet", "devleti", "tarikat", "tarikatı", "mezhep", "mezhebi", "kütüphane", "kütüphanesi", "cami", "camii", "medrese", "medresesi", "kitap", "kitabı"]).source}`, "iu");

export interface Term {
  /** DİA madde numarası: terimin Künye kimliği (Vefeyât ve katalogla aynı kaynak). */
  id: number;
  /** DİA'daki başlık, yayın yazımıyla ("Usûl-i Fıkıh"). */
  title: string;
  /** Başlıktaki ayırt edici ek ("Fıkıh", "Arap Dili"): aynı başlıklı maddeler. */
  qualifier?: string;
  /** DİA'nın kısa tanımı. */
  definition: string;
  disciplines: Discipline[];
  /** DİA'da "bk." göndermesiyle bu maddeye yönlenen başlıklar (eş anlamlı sayılmaz). */
  seeAlso: string[];
  /** Kaynak: DİA cilt, sayfa, yıl, web adresi. */
  source: { volume?: string; pages?: string; year?: string; web?: string };
}

export function isTermEntry(e: Pick<DiaEntry, "d" | "t">): boolean {
  const d = e.d ?? "";
  return TERM_DESC.test(d) && !NOT_TERM.test(d);
}

export function disciplinesOf(definition: string): Discipline[] {
  const out: Discipline[] = [];
  for (const [re, d] of DISCIPLINE_WORDS) if (re.test(definition) && !out.includes(d)) out.push(d);
  // "Fıkıh usulü terimi" yalnız usûldür.
  if (out.includes("usûl") && !/\bfıkıh terimi|fıkıh ve usûl/i.test(definition)) return out.filter((d) => d !== "fıkıh");
  return out;
}

export function termFromDia(e: DiaEntry): Term {
  const m = /^(.*?)\s*\(([^)]+)\)\s*$/.exec(e.t);
  return {
    id: e.n,
    title: m ? m[1]! : e.t,
    ...(m ? { qualifier: m[2]! } : {}),
    definition: e.d ?? "",
    // Başlık da disipline işaret eder ("Usûl-i Fıkıh", "Kelâm"); geri kalanı DİA'nın tanımından.
    disciplines: disciplinesOf(`${m ? m[1]! : e.t} — ${m ? `${m[2]!} — ` : ""}${e.d ?? ""}`),
    seeAlso: e.al ?? [],
    source: { ...(e.v ? { volume: e.v } : {}), ...(e.pg ? { pages: e.pg } : {}), ...(e.y ? { year: e.y } : {}), ...(e.web ? { web: e.web } : {}) },
  };
}

/**
 * Yazım anahtarı: büyük-küçük harf, düzeltme işareti (â î û), ayın/hemze ve kesme işaretleri
 * yok sayılır. ı/i, ö/o, ü/u, ş/s ayrı kalır: Türkçede ayrı harflerdir.
 */
export function spellingKey(s: string): string {
  return s
    .toLocaleLowerCase("tr")
    .normalize("NFC")
    .replace(/â/g, "a")
    .replace(/î/g, "i")
    .replace(/û/g, "u")
    .replace(/[‘’'ʿʾ`´]/g, "");
}

/** Kelimelerin harf dizileri (kısa çizgi ve boşlukta ayrılır; kesme işareti kelimenin içinde kalır). */
const WORD = /[\p{L}\p{M}‘’'ʿʾ]+/gu;
const MIN_STEM = 4;
/** Kökten sonra bitişik yazılabilecek en uzun ek (kesme işaretsiz): "usûlün", "kelâmcıların". */
const MAX_SUFFIX = 7;

/** Bir kelimenin kökü olarak sayılan yazılış: anahtarı `key` olan baştaki harfler. */
function stemSurface(token: string, key: string): string | null {
  for (let i = 1; i <= token.length; i++) {
    const acc = spellingKey(token.slice(0, i));
    if (acc === key) {
      // Kökün sonundaki ayın ("Şer‘") anahtara katılmaz ama kökün parçasıdır; kesme işareti ekindir.
      let j = i;
      while (j < token.length && /[‘ʿʾ]/.test(token[j]!)) j++;
      return token.slice(0, j);
    }
    if (acc.length > key.length) return null;
  }
  return null;
}

export interface TermIndex {
  /** Anahtar → o kökü başlığında taşıyan terimler. */
  readonly terms: Map<string, Term[]>;
  /** Anahtar → DİA'nın bütün başlıklarında (kişi ve eser dahil) bu anahtarla yazılmış ayrı yazılışlar. */
  readonly spellings: Map<string, Set<string>>;
}

function stems(title: string): string[] {
  // "Usûl-i Fıkıh" → Usûl, Fıkıh; izafet ekleri ("-i", "-ı", "-ü") ve kısa parçalar alınmaz.
  return title.split(/[\s-]+/).map((w) => w.replace(/[’'].*$/, "")).filter((w) => spellingKey(w).length >= MIN_STEM && /^\p{L}/u.test(w));
}

export function buildIndex(entries: readonly DiaEntry[]): TermIndex {
  const terms = new Map<string, Term[]>();
  const spellings = new Map<string, Set<string>>();
  for (const e of entries) {
    const title = e.t.replace(/\s*\([^)]*\)\s*$/, "");
    for (const w of stems(title)) {
      const k = spellingKey(w);
      const s = spellings.get(k) ?? new Set<string>();
      s.add(w.toLocaleLowerCase("tr"));
      spellings.set(k, s);
    }
    if (!isTermEntry(e)) continue;
    const t = termFromDia(e);
    for (const w of stems(t.title)) {
      const k = spellingKey(w);
      const l = terms.get(k) ?? [];
      if (!l.some((x) => x.id === t.id)) l.push(t);
      terms.set(k, l);
    }
  }
  return { terms, spellings };
}

/** Kullanıcının bu belge için seçtikleri: anahtar → tercih edilen yazılış; yok sayılan anahtarlar. */
export interface DocTerms {
  prefer?: Record<string, string>;
  ignore?: string[];
}

export interface TermFinding {
  key: string;
  /** Belgedeki yazılışlar ve sayıları, çoktan aza. */
  used: { text: string; count: number }[];
  /** DİA'daki yazılışlar (bütün başlıklardan). */
  dia: string[];
  terms: Term[];
  /** "karisik": belgede birden çok yazılış; "tercih-disi": belge sözlüğündeki tercihten başka yazılış. */
  kind: "karisik" | "tercih-disi";
  /** Önerilecek yazılış: belge sözlüğündeki tercih ya da DİA'nın tek yazılışı. DİA'da birden çok yazılış varsa yok. */
  suggest?: string;
  /** DİA aynı anahtar için birden çok yazılış kullanıyor: farklı kavramlar olabilir. */
  homograph: boolean;
}

/**
 * Belgedeki terim yazılışları. Yalnız sözlükteki terimlerin kökleri sayılır; kök bir kelimenin
 * başındaysa ve ardından en çok yedi harflik bitişik ek ya da kesme işaretli ek geliyorsa.
 */
export function termUsage(text: string, index: TermIndex): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  let maxKey = 0;
  for (const k of index.terms.keys()) maxKey = Math.max(maxKey, k.length);
  for (const m of text.matchAll(WORD)) {
    const token = m[0];
    const tk = spellingKey(token);
    if (tk.length < MIN_STEM) continue;
    // En uzun eşleşen kök: "kelâmcı" önce "kelamci" (yoksa) sonra "kelam".
    for (let n = Math.min(tk.length, maxKey); n >= MIN_STEM; n--) {
      const k = tk.slice(0, n);
      if (!index.terms.has(k)) continue;
      const surface = stemSurface(token, k);
      if (!surface) break;
      const rest = token.slice(surface.length);
      if (rest && !/^[’']/.test(rest) && spellingKey(rest).length > MAX_SUFFIX) break;
      const s = surface.toLocaleLowerCase("tr");
      const u = out.get(k) ?? new Map<string, number>();
      u.set(s, (u.get(s) ?? 0) + 1);
      out.set(k, u);
      break;
    }
  }
  return out;
}

export function termFindings(text: string, index: TermIndex, doc: DocTerms = {}): TermFinding[] {
  const ignore = new Set(doc.ignore ?? []);
  const out: TermFinding[] = [];
  for (const [key, uses] of termUsage(text, index)) {
    if (ignore.has(key)) continue;
    const used = [...uses].map(([t, count]) => ({ text: t, count })).sort((a, b) => b.count - a.count || a.text.localeCompare(b.text, "tr"));
    const dia = [...(index.spellings.get(key) ?? [])].sort((a, b) => a.localeCompare(b, "tr"));
    const prefer = doc.prefer?.[key];
    const homograph = dia.length > 1;
    let kind: TermFinding["kind"] | null = null;
    if (prefer) kind = used.some((u) => u.text !== prefer) ? "tercih-disi" : null;
    else if (used.length > 1) kind = "karisik";
    if (!kind) continue;
    const suggest = prefer ?? (dia.length === 1 ? dia[0] : undefined);
    out.push({ key, used, dia, terms: index.terms.get(key) ?? [], kind, homograph, ...(suggest ? { suggest } : {}) });
  }
  return out.sort((a, b) => b.used.reduce((n, u) => n + u.count, 0) - a.used.reduce((n, u) => n + u.count, 0));
}

/** Sözlükte arama: başlık anahtarı sorgu anahtarıyla başlayan terimler, tam tutan önce. */
export function searchTerms(q: string, index: TermIndex, limit = 20): Term[] {
  const k = spellingKey(q.trim());
  if (k.length < 2) return [];
  const seen = new Map<number, { t: Term; rank: number }>();
  for (const [key, ts] of index.terms) {
    if (!key.startsWith(k)) continue;
    for (const t of ts) {
      const rank = spellingKey(t.title) === k ? 0 : key === k ? 1 : 2;
      const prev = seen.get(t.id);
      if (!prev || rank < prev.rank) seen.set(t.id, { t, rank });
    }
  }
  return [...seen.values()].sort((a, b) => a.rank - b.rank || a.t.title.localeCompare(b.t.title, "tr")).slice(0, limit).map((x) => x.t);
}

