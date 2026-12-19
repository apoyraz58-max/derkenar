/**
 * Künye Istılah (W3.05): terim sözlüğü ve belgede terim yazımının tutarlılığı.
 *
 * Sözlük yerleşik DİA kataloğundan türetilir (terimin kimliği DİA madde numarasıdır): DİA'nın kendi
 * kısa tanımında "terim", "tabir", "kavram" ya da "ilim" dediği maddeler; ayrıca tanımı bir ilmin
 * kavramını tarif eden maddeler ("aklî sezgi", "hadis çeşidi", "edebî sanat"; `basis: "tanim"`).
 * Disiplin başlıktan ve tanımdan okunur. Arapça ve İngilizce adlar yalnız Wikidata'nın bu DİA
 * maddesine bağladığı öğeden gelir (CC0; topluluk etiketi, EI3 ile denetlenmemiş); yoksa boş kalır.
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

/** İkinci ölçüt: tanımı bir ilmin kavramını tarif eden maddeler (DİA "terim" demese de). */
const CONCEPT_DESC = words(["anlamında", "ifade eden", "için kullanılan", "verilen ad", "denilen", "delil", "delille", "yöntem", "metot", "metotlarının", "sezgi", "ilkesi", "hükmü", "çeşidi", "türü", "sanat", "sanatı"]);
const CONCEPT_FIELD = stemsOf(["fıkıh", "fıkh", "hadis", "kelâm", "tasavvuf", "felsef", "mantık", "usûl", "tefsir", "Kur’an", "Kur’ân", "şer‘î", "aklî", "itikad", "ahlâk", "belâgat", "edebî sanat", "sûfî", "ibadet", "namaz", "oruç", "zekât", "hac"]);
/** Kişi (vefat tarihli), yer, eser, topluluk, kurum ve olay maddeleri. */
const NOT_CONCEPT = new RegExp(
  `^\\(|\\(\\s*ö\\.|\\(\\d{3,4}|${stemsOf(["eseri", "eserlerin", "sûresi", "dergi", "şehir", "kasaba", "hanedan", "devlet", "tarikat", "mezhe", "ekol", "kütüphane", "cami", "medrese", "kitap", "kitabı", "ailesi", "kabilesi", "bölge", "ülke", "nehir", "vilâyet", "kale", "saray", "vakıf", "cemiyet", "hareket", "teşkilât", "savaş", "antlaşma", "isyan", "benimseyen", "kabul eden", "topluluk", "halkı", "Araplar", "Osmanlı", "padişah", "enstitü", "takvim", "kandil", "Hz\\. Peygamber için", "Medine için", "Mekke için", "Tanrı"]).source}`,
  "iu",
);

/** Wikidata'nın bir DİA maddesine (P7314) bağladığı öğenin adları. */
export interface WikidataNames {
  q: string;
  ar?: string;
  en?: string;
  arAlt?: string[];
  enAlt?: string[];
}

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
  /** "terim": DİA tanımı terim/ilim diyor; "tanim": tanımı bir ilmin kavramını tarif ediyor. */
  basis: "terim" | "tanim";
  /** Arapça ve İngilizce adlar (Wikidata; EI3 ile denetlenmemiş). */
  names?: WikidataNames;
}

function termBasis(e: Pick<DiaEntry, "d" | "t">): Term["basis"] | null {
  const d = e.d ?? "";
  if (TERM_DESC.test(d) && !NOT_TERM.test(d)) return "terim";
  if (CONCEPT_DESC.test(d) && CONCEPT_FIELD.test(d) && !NOT_CONCEPT.test(d)) return "tanim";
  return null;
}

export function isTermEntry(e: Pick<DiaEntry, "d" | "t">): boolean {
  return termBasis(e) !== null;
}

export function disciplinesOf(definition: string): Discipline[] {
  const out: Discipline[] = [];
  for (const [re, d] of DISCIPLINE_WORDS) if (re.test(definition) && !out.includes(d)) out.push(d);
  // "Fıkıh usulü terimi" yalnız usûldür.
  if (out.includes("usûl") && !words(["fıkıh terimi", "fıkıh ve usûl"]).test(definition)) return out.filter((d) => d !== "fıkıh");
  return out;
}

export function termFromDia(e: DiaEntry, names?: WikidataNames): Term {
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
    basis: termBasis(e) ?? "terim",
    ...(names && (names.ar || names.en) ? { names } : {}),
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
const VOWEL = /^[aeıioöuüâîû]/;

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
  /**
   * Ses düşmesi: ünlüyle başlayan ek alınca son hecenin ünlüsü düşen kökler ("fıkıh" → "fıkhı",
   * "ilim" → "ilmi", "hüküm" → "hükmü"). Düşmüş anahtar → asıl anahtar ve düşen ünlü.
   */
  readonly dropped: Map<string, { key: string; vowel: string }>;
  /** Anahtar → DİA'nın bütün başlıklarında (kişi ve eser dahil) bu anahtarla yazılmış ayrı yazılışlar. */
  readonly spellings: Map<string, Set<string>>;
}

function stems(title: string): string[] {
  // "Usûl-i Fıkıh" → Usûl, Fıkıh; izafet ekleri ("-i", "-ı", "-ü") ve kısa parçalar alınmaz.
  return title.split(/[\s-]+/).map((w) => w.replace(/[’'].*$/, "")).filter((w) => spellingKey(w).length >= MIN_STEM && /^\p{L}/u.test(w));
}

/**
 * Kısa ünlülü iki heceli kök, ünsüz + [ıiuü] + ünsüzle biter: son ünlü, ünlüyle başlayan ekte
 * düşebilir. Uzun ünlülü kökler (âmil, vâhid) düşmez: yazılış (anahtar değil) denetlenir.
 */
const DROPPING = /^[^aeıioöuüâîû]*[aeıioöuü][^aeıioöuüâîû]([ıiuü])[^aeıioöuüâîû]$/;

export function buildIndex(entries: readonly DiaEntry[], names: Readonly<Record<string, WikidataNames>> = {}): TermIndex {
  const terms = new Map<string, Term[]>();
  const spellings = new Map<string, Set<string>>();
  const dropped = new Map<string, { key: string; vowel: string }>();
  for (const e of entries) {
    const title = e.t.replace(/\s*\([^)]*\)\s*$/, "");
    for (const w of stems(title)) {
      const k = spellingKey(w);
      const s = spellings.get(k) ?? new Set<string>();
      s.add(w.toLocaleLowerCase("tr"));
      spellings.set(k, s);
    }
    if (!isTermEntry(e)) continue;
    const t = termFromDia(e, names[e.n]);
    for (const w of stems(t.title)) {
      const k = spellingKey(w);
      const l = terms.get(k) ?? [];
      if (!l.some((x) => x.id === t.id)) l.push(t);
      terms.set(k, l);
      const d = DROPPING.exec(w.toLocaleLowerCase("tr").replace(/[‘’'ʿʾ]/g, ""));
      if (d) dropped.set(k.slice(0, -2) + k.slice(-1), { key: k, vowel: d[1]! });
    }
  }
  // Düşmüş biçim başka bir terimin kendi anahtarıysa (ör. "hads") o terim önce gelir.
  for (const k of [...dropped.keys()]) if (terms.has(k)) dropped.delete(k);
  return { terms, dropped, spellings };
}

/** Kullanıcının bu belge için seçtikleri: anahtar → tercih edilen yazılış; yok sayılan anahtarlar. */
export interface DocTerms {
  prefer?: Record<string, string>;
  ignore?: string[];
}

/** Belgede bir terim kökünün bir geçişi. */
export interface TermHit {
  key: string;
  /** Kökün yazılışı, küçük harfle; ses düşmesinde düşen ünlü yerine konmuş ("fıkhı" → "fıkıh"). */
  spelling: string;
  /** Belgedeki kelimenin tamamı, olduğu gibi ("Usûl’ün"). */
  token: string;
  /** Kelimedeki kök, olduğu gibi (ses düşmesinde düşmüş hâliyle: "fıkh"). */
  stem: string;
  droppedVowel: boolean;
}

/**
 * Belgedeki terim geçişleri. Yalnız sözlükteki terimlerin kökleri sayılır; kök bir kelimenin
 * başındaysa ve ardından en çok yedi harflik bitişik ek ya da kesme işaretli ek geliyorsa.
 * Ses düşmesi ünlüyle başlayan bitişik ekte tanınır ("fıkhın", "ilmî", "hükmü").
 */
export function termHits(text: string, index: TermIndex): TermHit[] {
  const out: TermHit[] = [];
  let maxKey = 0;
  for (const k of index.terms.keys()) maxKey = Math.max(maxKey, k.length);
  for (const m of text.matchAll(WORD)) {
    const token = m[0];
    const tk = spellingKey(token);
    if (tk.length < MIN_STEM - 1) continue;
    // En uzun eşleşen kök: "kelâmcı" önce "kelamci" (yoksa) sonra "kelam".
    for (let n = Math.min(tk.length, maxKey); n >= MIN_STEM - 1; n--) {
      const k = tk.slice(0, n);
      const direct = n >= MIN_STEM && index.terms.has(k);
      const drop = direct ? undefined : index.dropped.get(k);
      if (!direct && !drop) continue;
      const surface = stemSurface(token, k);
      if (!surface) break;
      const rest = token.slice(surface.length);
      if (drop && !VOWEL.test(rest.toLocaleLowerCase("tr"))) continue;
      if (rest && !/^[’']/.test(rest) && spellingKey(rest).length > MAX_SUFFIX) break;
      const low = surface.toLocaleLowerCase("tr");
      // Düşen ünlü son ünsüzden önce yerine konur: yazılışlar tam kök üzerinden karşılaştırılır.
      if (drop) out.push({ key: drop.key, spelling: low.slice(0, -1) + drop.vowel + low.slice(-1), token, stem: surface, droppedVowel: true });
      else out.push({ key: k, spelling: low, token, stem: surface, droppedVowel: false });
      break;
    }
  }
  return out;
}

/** Anahtar → yazılış → sayı. */
export function termUsage(text: string, index: TermIndex): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  for (const h of termHits(text, index)) {
    const u = out.get(h.key) ?? new Map<string, number>();
    u.set(h.spelling, (u.get(h.spelling) ?? 0) + 1);
    out.set(h.key, u);
  }
  return out;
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
 * Terim yazımı bulguları. `exclude`: sayılmayacak metin (atıflar ve kaynakça: eser adları kaynağın
 * yazımıyla kalır); oradaki geçişler belgenin sayısından düşülür.
 */
export function termFindings(text: string, index: TermIndex, doc: DocTerms = {}, exclude = ""): TermFinding[] {
  const ignore = new Set(doc.ignore ?? []);
  const usage = termUsage(text, index);
  for (const [key, uses] of exclude ? termUsage(exclude, index) : []) {
    const u = usage.get(key);
    if (!u) continue;
    for (const [s, n] of uses) {
      const left = (u.get(s) ?? 0) - n;
      if (left > 0) u.set(s, left);
      else u.delete(s);
    }
    if (!u.size) usage.delete(key);
  }
  const out: TermFinding[] = [];
  for (const [key, uses] of usage) {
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

/** Kelimenin ilk harfinin büyüklüğü `like`'tan alınır ("Usul" → "Usûl"). */
function caseLike(like: string, s: string): string {
  const first = like.charAt(0);
  return first && first !== first.toLocaleLowerCase("tr") ? s.charAt(0).toLocaleUpperCase("tr") + s.slice(1) : s;
}

/**
 * Hepsini bir yazılışa çevirmek için kelime kelime değişiklikler: metinde geçen her kelime, kökü
 * `target` yazılışıyla. Ses düşmüş biçimler ("fıkhı") ve zaten hedefle yazılmış olanlar alınmaz.
 */
export function replacements(text: string, index: TermIndex, key: string, target: string): { from: string; to: string; count: number }[] {
  const out = new Map<string, { from: string; to: string; count: number }>();
  for (const h of termHits(text, index)) {
    if (h.key !== key || h.droppedVowel || h.spelling === target) continue;
    const to = caseLike(h.stem, target) + h.token.slice(h.stem.length);
    if (to === h.token) continue;
    const r = out.get(h.token) ?? { from: h.token, to, count: 0 };
    r.count++;
    out.set(h.token, r);
  }
  return [...out.values()];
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
