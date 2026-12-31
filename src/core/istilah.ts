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
  /** "terim": DİA tanımı terim/ilim diyor; "tanim": tanımı bir ilmin kavramını tarif ediyor; "madde": yalnız aramada bulunur, yazımı denetlenmez. */
  basis: "terim" | "tanim" | "madde";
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

/** DİA'nın tanımlarında cümle içinde küçük harfle geçen kelimeler: "Zihnin" küçülür, "İslâm" küçülmez. */
export function commonWords(entries: readonly Pick<DiaEntry, "d">[]): Set<string> {
  const out = new Set<string>();
  for (const e of entries) for (const m of (e.d ?? "").matchAll(/(?<![\p{L}’'-])\p{Ll}[\p{L}‘ʿʾ]*/gu)) out.add(m[0]);
  return out;
}

/**
 * Tanımlı dipnotun atıftan önceki sözü: İstiare, “…” olarak tanımlanır. Ayrıntılı bilgi için bk.
 * Tanım DİA'nın kısa tanımıdır, kelimesi kelimesine ve tırnak içinde; yalnız ilk harfi cümleye uyar ve
 * son noktası düşer. Birden çok cümleli tanım olduğu gibi verilir. DİA'da tanım yoksa null (tanım üretilmez).
 */
export function definitionPrefix(t: Pick<Term, "title" | "definition">, common: ReadonlySet<string> = new Set()): string | null {
  const d = t.definition
    .replace(/<\/?[^>]*>/g, "")
    .replace(/\s*Bu madde(?:nin yazımı güncellenmektedir| matbu nüshada .*? yer almıştır)\.?/gu, "")
    .replace(/\s+/g, " ").trim();
  if (!/\p{L}{2}/u.test(d)) return null;
  // Alıntı içindeki tırnak tek tırnak olur.
  const inner = d.replace(/“([^”]*)”/g, "‘$1’").replace(/"([^"]*)"/g, "‘$1’").replace(/\.$/, "");
  const more = "Ayrıntılı bilgi için bk.";
  if (/\p{Ll}{3,}[.!?] \p{Lu}/u.test(inner)) return `${t.title} şöyle tanımlanır: “${inner}.” ${more}`;
  const text = inner.replace(/^(‘?)(\p{Lu}[\p{L}‘ʿʾ]*)(?![\p{L}‘ʿʾ’'])/u, (all, q: string, w: string) => {
    const low = w.charAt(0).toLocaleLowerCase("tr") + w.slice(1);
    // Çekimli kelimenin kökü de yeter ("Sayıların": sayı); nisbe (Mâlikî) ancak kendisi küçük geçiyorsa küçülür.
    let known = common.has(low);
    for (let n = low.length - 1; !known && n >= 4 && !low.endsWith("î"); n--) known = common.has(low.slice(0, n)) && SUFFIX.test(spellingKey(low.slice(n)));
    return known ? q + low : all;
  });
  return `${t.title}, “${text}” olarak tanımlanır. ${more}`;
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
  /** Tamlama ve çok kelimeli terimler: `phraseKey` → terim. */
  readonly phrases: Map<string, Term>;
  /** Başlığın tamamının anahtarı → maddeler (kişi ve eser dışında hepsi; "bey‘", "re’y"): aramada kullanılır. */
  readonly titles: Map<string, Term[]>;
}

/**
 * Sonu şeddeli kısa terimler. Yalın hâlde ve ünsüzle başlayan ekte tek ünsüzle yazılır (DİA: Âm, Has,
 * Nas), ünlüyle başlayan ekte şedde görünür ("âmmı", "nassın"): o yazılış fark sayılmaz.
 */
const GEMINATE = ["am", "has", "nas", "had", "zan", "hac", "sır", "şaz", "red", "şek", "med"] as const;

/**
 * Tamlamanın anahtarı: boşluk, kısa çizgi, kesme ve düzeltme işareti yok sayılır; ı/i, u/ü, o/ö ile
 * kelime sonundaki sertleşme (vücûd/vücut, kitâb/kitap) birleşir. "umumül belva" = "Umûmü’l-Belvâ".
 */
export function phraseKey(s: string): string {
  return spellingKey(s).replace(/[^\p{L}]/gu, "").replace(/ı/g, "i").replace(/ü/g, "u").replace(/ö/g, "o").replace(/p/g, "b").replace(/t/g, "d").replace(/ç/g, "c");
}

/**
 * Başlıktaki kelime, Türkçe eki olmadan ("Osmanlılar’da" → Osmanlılar). Kelimenin içindeki hemze ek
 * ayırmaz: "Te’vil", "Me’haz", "Cüz’î". Baştaki en çok üç harften sonra ya da ardından ek gelmiyorsa hemzedir.
 */
function bare(w: string): string {
  const m = /^(\p{L}+)[’'](\p{L}.*)$/u.exec(w);
  if (!m || !(m[1]!.length <= 3 || !isSuffix(m[2]!.replace(/[’'].*$/, "")))) return w.replace(/[’'].*$/, "");
  return `${m[1]}’${m[2]!.replace(/[’'].*$/, "")}`;
}

/** Terim olarak aranmaz: DİA'nın hemen her başlığında ve tanımında geçer, iki yazılışı da (Kur’an, Kur’ân) doğrudur. */
const NOT_STEM = new Set(["kuran"]);

function stems(title: string): string[] {
  // "Usûl-i Fıkıh" → Usûl, Fıkıh; izafet ekleri ("-i", "-ı", "-ü") ve kısa parçalar alınmaz.
  // "Umûmü’l-Belvâ" → Umûm, Belvâ: tamlamadaki hâl ünlüsü ve harf-i tarif kökten değildir; iki ünsüzle
  // kalan parça ("Fıkh") kendi başına kelime olmadığından alınmaz.
  return title.replace(/(\p{L}+)[üuiıae][’']\p{L}{1,2}-/gu, (_, w: string) => (/[^aeıioöuüâîû]{2}$/i.test(w) ? " " : `${w} `)).replace(/[’']\p{L}{1,2}-/gu, " ").split(/[\s-]+/).map(bare).filter((w) => spellingKey(w).length >= MIN_STEM && !NOT_STEM.has(spellingKey(w)) && /^\p{L}/u.test(w));
}

/**
 * Kısa ünlülü iki heceli kök, ünsüz + [ıiuü] + ünsüzle biter: son ünlü, ünlüyle başlayan ekte
 * düşebilir. Uzun ünlülü kökler (âmil, vâhid) düşmez: yazılış (anahtar değil) denetlenir.
 */
const DROPPING = /^[^aeıioöuüâîû]*[aeıioöuü][^aeıioöuüâîû]([ıiuü])[^aeıioöuüâîû]$/;

/** Kişi ve eser maddeleri aramada çıkmaz. */
const NOT_LOOKED_UP = /^\(|\(\s*ö\.|\beseri?\b/iu;

export function buildIndex(entries: readonly DiaEntry[], names: Readonly<Record<string, WikidataNames>> = {}): TermIndex {
  const terms = new Map<string, Term[]>();
  const spellings = new Map<string, Set<string>>();
  const dropped = new Map<string, { key: string; vowel: string }>();
  const phrases = new Map<string, Term>();
  const titles = new Map<string, Term[]>();
  const twice = new Set<string>();
  for (const e of entries) {
    const title = e.t.replace(/\s*\([^)]*\)\s*$/, "");
    for (const w of stems(title)) {
      const k = spellingKey(w);
      const s = spellings.get(k) ?? new Set<string>();
      s.add(w.toLocaleLowerCase("tr"));
      spellings.set(k, s);
    }
    // Kısa terimler listelidir; DİA'nın kısa tanımı "terim" demese ya da boş olsa da alınır (Nas, Zan).
    const whole = spellingKey(title);
    const short = (GEMINATE as readonly string[]).includes(whole);
    const isTerm = short || isTermEntry(e);
    if (!isTerm && NOT_LOOKED_UP.test(e.d ?? "")) continue;
    const t = termFromDia(e, names[e.n]);
    titles.set(whole, [...(titles.get(whole) ?? []), isTerm ? t : { ...t, basis: "madde" }]);
    if (!isTerm) continue;
    if (short) {
      terms.set(whole, [...(terms.get(whole) ?? []), t]);
      spellings.set(whole, (spellings.get(whole) ?? new Set<string>()).add(t.title.toLocaleLowerCase("tr")));
    }
    if (/[\s-]/.test(t.title) && !t.title.includes(",")) {
      const p = phraseKey(t.title);
      const other = phrases.get(p);
      // Aynı tamlamanın DİA'da iki yazılışı varsa öneri yapılmaz.
      if (other && other.title !== t.title) twice.add(p);
      else if (!other && p.length >= 7) phrases.set(p, t);
    }
    for (const w of stems(t.title)) {
      const k = spellingKey(w);
      const l = terms.get(k) ?? [];
      if (!l.some((x) => x.id === t.id)) l.push(t);
      terms.set(k, l);
      const d = /[’']/.test(w) ? null : DROPPING.exec(w.toLocaleLowerCase("tr").replace(/[‘’'ʿʾ]/g, ""));
      if (d) dropped.set(k.slice(0, -2) + k.slice(-1), { key: k, vowel: d[1]! });
    }
  }
  // Düşmüş biçim başka bir terimin kendi anahtarıysa (ör. "hads") o terim önce gelir.
  for (const k of [...dropped.keys()]) if (terms.has(k)) dropped.delete(k);
  for (const p of twice) phrases.delete(p);
  // Aynı başlıklı bir terim varsa öteki madde aramayı kalabalıklaştırmaz (Kelâm: ilim; ilâhî sıfat).
  for (const [k, list] of titles) titles.set(k, list.filter((t) => t.basis !== "madde" || !list.some((x) => x.basis !== "madde" && sameMark(x.title) === sameMark(t.title))));
  return { terms, dropped, spellings, phrases, titles };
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
  /** Kelimenin metindeki yeri. */
  at: number;
}

/**
 * Belgedeki terim geçişleri. Yalnız sözlükteki terimlerin kökleri sayılır; kök bir kelimenin
 * başındaysa ve ardından en çok yedi harflik bitişik ek ya da kesme işaretli ek geliyorsa.
 * Ses düşmesi ünlüyle başlayan bitişik ekte tanınır ("fıkhın", "ilmî", "hükmü").
 */
/** Dizinin değişmeyen ölçüleri: paragraf paragraf aramada her seferinde yeniden çıkarılmaz. */
const measured = new WeakMap<TermIndex, { maxKey: number; starts: Set<string>; longest: number }>();
function lengths(index: TermIndex): { maxKey: number; starts: Set<string>; longest: number } {
  let m = measured.get(index);
  if (!m) {
    m = { maxKey: 0, starts: new Set(), longest: MAX_SUFFIX };
    for (const k of index.terms.keys()) m.maxKey = Math.max(m.maxKey, k.length);
    for (const k of index.phrases.keys()) {
      m.starts.add(k.slice(0, 3));
      m.longest = Math.max(m.longest, k.length + MAX_SUFFIX);
    }
    measured.set(index, m);
  }
  return m;
}

export function termHits(text: string, index: TermIndex): TermHit[] {
  const out: TermHit[] = [];
  const { maxKey } = lengths(index);
  // Uzun metinde kelimeler tekrar eder: her ayrı kelime bir kez çözülür.
  const seen = new Map<string, Omit<TermHit, "at"> | null>();
  for (const m of text.matchAll(WORD)) {
    let hit = seen.get(m[0]);
    if (hit === undefined) seen.set(m[0], (hit = hitOf(m[0], index, maxKey)));
    if (hit) out.push({ ...hit, at: m.index });
  }
  return out;
}

function hitOf(token: string, index: TermIndex, maxKey: number): Omit<TermHit, "at"> | null {
  const tk = spellingKey(token);
  const short = geminateHit(token, tk, index);
  if (short) return short;
  if (tk.length < MIN_STEM - 1) return null;
  // En uzun eşleşen kök: "kelâmcı" önce "kelamci" (yoksa) sonra "kelam".
  for (let n = Math.min(tk.length, maxKey); n >= MIN_STEM - 1; n--) {
    const k = tk.slice(0, n);
    const direct = n >= MIN_STEM && index.terms.has(k);
    const drop = direct ? undefined : index.dropped.get(k);
    if (!direct && !drop) continue;
    const surface = stemSurface(token, k);
    if (!surface) return null;
    const rest = token.slice(surface.length);
    if (drop && !VOWEL.test(rest.toLocaleLowerCase("tr"))) continue;
    if (rest && !/^[’']/.test(rest) && spellingKey(rest).length > MAX_SUFFIX) return null;
    const low = surface.toLocaleLowerCase("tr");
    // Düşen ünlü son ünsüzden önce yerine konur: yazılışlar tam kök üzerinden karşılaştırılır.
    if (drop) return { key: drop.key, spelling: low.slice(0, -1) + drop.vowel + low.slice(-1), token, stem: surface, droppedVowel: true };
    return { key: k, spelling: low, token, stem: surface, droppedVowel: false };
  }
  return null;
}

/** "âm", "âmm", "nasslar", "âmmı". */
function geminateHit(token: string, tk: string, index: TermIndex): Omit<TermHit, "at"> | null {
  // "Amman", "amma", "Ammûye" başka kelimelerdir.
  if (/^amm(?:a$|an)/.test(tk)) return null;
  for (const b of GEMINATE) {
    if (!tk.startsWith(b) || !index.terms.has(b)) continue;
    const twice = tk.startsWith(b + b.slice(-1));
    const surface = stemSurface(token, twice ? b + b.slice(-1) : b);
    if (!surface) continue;
    const rest = token.slice(surface.length);
    const tail = spellingKey(rest);
    const low = surface.toLocaleLowerCase("tr");
    if (twice && /^[aeıiuü]/.test(rest.toLocaleLowerCase("tr"))) {
      // Şedde ekten gelir: yazılış tek ünsüzle sayılır.
      if (SUFFIX.test(tail)) return { key: b, spelling: low.slice(0, -1), token, stem: surface, droppedVowel: true };
    } else if (!tail || /^l[ae]r/.test(tail) && SUFFIX.test(tail)) return { key: b, spelling: low, token, stem: surface, droppedVowel: false };
  }
  return null;
}

/** Kalıntı bir Türkçe ek dizisi mi (boş da olur). */
export const isSuffix = (rest: string): boolean => SUFFIX.test(spellingKey(rest));

/** Belgede bir tamlamanın geçişi. */
export interface PhraseHit {
  term: Term;
  key: string;
  /** Metindeki hâli, eki dışında ("umumül belva"). */
  surface: string;
  /** Son kelimedeki ek. */
  rest: string;
  at: number;
  end: number;
}

/** Tamlamalar ve çok kelimeli terimler; en uzunu alınır. Yalnız harf-i tarifli olanlar bitişik de tanınır. */
export function phraseHits(text: string, index: TermIndex, maxWords = 7): PhraseHit[] {
  const out: PhraseHit[] = [];
  if (!index.phrases.size) return out;
  const { starts, longest } = lengths(index);
  // Kelimenin başındaki kesme işareti tırnaktır.
  const tokens = [...text.matchAll(WORD)].map((m) => ({ s: m[0].replace(/^[’']+/, ""), at: m.index + m[0].length - m[0].replace(/^[’']+/, "").length })).filter((t) => t.s);
  const keys = new Map<string, string>();
  const keyOf = (s: string) => keys.get(s) ?? (keys.set(s, phraseKey(s)), keys.get(s)!);
  for (let i = 0; i < tokens.length; i++) {
    const first = keyOf(tokens[i]!.s);
    if (first.length >= 3 ? !starts.has(first.slice(0, 3)) : !index.phrases.size) continue;
    let acc = "";
    let best: PhraseHit | null = null;
    let last = i;
    for (let j = i; j < Math.min(tokens.length, i + maxWords); j++) {
      const w = tokens[j]!;
      if (j > i) {
        const before = tokens[j - 1]!;
        if (!/^(?:[ \u00A0]|[ \u00A0]?[-‐‑][ \u00A0]?)$/.test(text.slice(before.at + before.s.length, w.at))) break;
      }
      const prefix = acc;
      acc += keyOf(w.s);
      if (acc.length > longest) break;
      // Ek yalnız son kelimededir: kök o kelimenin içinde biter.
      for (let n = acc.length; n > prefix.length; n--) {
        const term = index.phrases.get(acc.slice(0, n));
        if (!term || (j === i && term.id >= 0 && !/[’']/.test(term.title))) continue;
        const need = n - prefix.length;
        let cut = 0;
        while (cut < w.s.length && phraseKey(w.s.slice(0, cut)).length < need) cut++;
        while (cut < w.s.length && /[‘ʿʾ]/.test(w.s[cut]!)) cut++;
        const rest = w.s.slice(cut);
        if (!SUFFIX.test(spellingKey(rest))) continue;
        best = { term, key: `~${acc.slice(0, n)}`, surface: text.slice(tokens[i]!.at, w.at + cut), rest, at: tokens[i]!.at, end: w.at + w.s.length };
        last = j;
        break;
      }
    }
    if (best) {
      out.push(best);
      i = last;
    }
  }
  return out;
}

const PROPER = /^(?:kur[’']ân|arab|islâm|osmâniyye|nebî)$/iu;

/** DİA'nın başlığı, belgedeki büyük-küçük harf düzeniyle. */
function phraseCase(surface: string, title: string): string {
  const parts = surface.split(/[\s-]+/);
  if (capital(surface) && parts.slice(1).some((p) => p.length > 2 && capital(p.replace(/^\p{L}{1,2}[’']/u, "")))) return title;
  const low = title.replace(/\p{L}[\p{L}‘’']*/gu, (w) => (PROPER.test(w) ? w : w.toLocaleLowerCase("tr")));
  return capital(surface) ? low.charAt(0).toLocaleUpperCase("tr") + low.slice(1) : low;
}

/** Artan sırayla sorulan yerler için: `at` aralıklardan birinin içinde mi. */
function within(spans: readonly (readonly [number, number])[]): (at: number) => boolean {
  let i = 0;
  return (at) => {
    while (i < spans.length && spans[i]![1] <= at) i++;
    return i < spans.length && spans[i]![0] <= at;
  };
}

/** Anahtar → yazılış → sayı. */
export function termUsage(text: string, index: TermIndex): Map<string, Map<string, number>> {
  const out = new Map<string, Map<string, number>>();
  const inside = within(phraseHits(text, index).map((p) => [p.at, p.end] as const));
  for (const h of termHits(text, index)) {
    if (inside(h.at)) continue;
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
  if (like.length > 1 && like === like.toLocaleUpperCase("tr") && like !== like.toLocaleLowerCase("tr")) return s.toLocaleUpperCase("tr");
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

// ---------------------------------------------------------------- DİA yazımına uymayan kelimeler

/** Kesme işaretinin ve ayının türü (’ ' ‘) yazım farkı sayılmaz; DİA'da ayın varsa eksikliği sayılır. */
const sameMark = (s: string): string => s.toLocaleLowerCase("tr").replace(/[‘’'ʿʾ`´]/g, "'");

/**
 * İsim köküne gelen Türkçe ekler. Ek zinciri buna uymuyorsa kelime o terim değildir
 * ("külliye" küllî'nin, "nesir" nesî'nin, "metafizik" metâ'nın ekli biçimi değildir).
 */
const SUFFIX = new RegExp(`^(?:${[
  "l[ae]r", "l[ıiuü]", "s[ıiuü]z", "l[ıiuü][kğ]", "[cç][ıiuü]", "c[ae]", "[dt][ae]", "[dt][ae]n", "ki", "n[ıiuü]n", "[ıiuü]n", "y?[ae]", "y?[ıiuü]", "s[ıiuü]", "n[dt][ae]", "n[dt][ae]n", "n[ae]", "n[ıiuü]", "[ıiuü]?m[ıiuü]z", "[ıiuü]?n[ıiuü]z", "y?l[ae]", "[dt][ıiuü]r", "y[dt][ıiuü]",
].join("|")}){0,5}$`, "u");

/** Terim kökleriyle aynı harflerle yazılan gündelik kelimeler: DİA'nın kısa tanımlarında geçmese de önerilmez. */
const EVERYDAY = new Set(["şura", "hala", "meta", "gazali", "adet", "alem", "aşık", "hakim", "varis", "katil", "nasıl", "mani", "tabi", "vakıf", "hasıl", "şahıs", "kadir", "nazım", "naşir", "batın", "hali", "ahi", "ama", "yara", "sema", "kaza"]);

/** DİA'nın kendi metninde (başlıklar ve kısa tanımlar) kelimelerin yazılışı. */
export interface TermCorpus {
  /** Kök anahtarı → kökün yazılışı → sayı. */
  readonly stems: Map<string, Map<string, number>>;
  /** DİA'nın tanım cümlelerinde küçük harfle geçen yazılışlar: "anahtar yazılış". Başlıktaki yazılış (Ma‘rifetü’s-Sahâbe) buraya girmez. */
  readonly running: Set<string>;
  /** Kelimenin tamamının anahtarı → yazılışı → sayı ("islami" → "islâmî"). */
  readonly words: Map<string, Map<string, number>>;
  /** DİA'da kişi maddesi başlığında geçen kökler ("Sâlih", "Mansûr"). */
  readonly names: Set<string>;
}

const bump = (m: Map<string, Map<string, number>>, k: string, s: string): void => {
  const u = m.get(k) ?? m.set(k, new Map()).get(k)!;
  u.set(s, (u.get(s) ?? 0) + 1);
};

export function buildCorpus(entries: readonly DiaEntry[], index: TermIndex): TermCorpus {
  const stemsUsed = new Map<string, Map<string, number>>();
  const wordsUsed = new Map<string, Map<string, number>>();
  const text = entries.map((e) => `${e.t}\n${e.d ?? ""}`).join("\n");
  for (const h of termHits(text, index)) {
    const rest = h.token.slice(h.stem.length).toLocaleLowerCase("tr").replace(/^[’']/, "");
    if (SUFFIX.test(spellingKey(rest))) bump(stemsUsed, h.key, sameMark(h.spelling));
    bump(wordsUsed, spellingKey(h.token), h.token.toLocaleLowerCase("tr"));
  }
  const running = new Set<string>();
  // "maʿrifeti’z-ziyârât": ʿ ve ʾ çeviri yazılı eser adındandır, DİA'nın Türkçe yazımı değildir.
  for (const h of termHits(entries.map((e) => (e.d ?? "").replace(/<i>.*?<\/i>/gs, " ")).join("\n"), index)) if (!capital(h.token) && !/[ʿʾ]/.test(h.token)) running.add(`${h.key} ${sameMark(h.spelling)}`);
  const names = new Set<string>();
  // "Bâkıllânî’nin (ö. 403/1013) … eseri" bir kişi değil, eser maddesidir.
  for (const e of entries) if (/\(ö\.|^\(/.test(e.d ?? "") && !/[’'][nyıiuü]+n?\s*\(/.test(e.d ?? "") && !/[’']/.test(e.t)) for (const w of stems(e.t.replace(/\s*\([^)]*\)\s*$/, ""))) names.add(spellingKey(w));
  names.delete("islam");
  return { stems: stemsUsed, words: wordsUsed, running, names };
}

/** Bir yazılış ötekilerin toplamının on katından çoksa odur; değilse DİA'nın yazımı tek değildir. */
function dominant(uses: Map<string, number> | undefined): string | undefined {
  if (!uses) return undefined;
  const [best, ...others] = [...uses].sort((a, b) => b[1] - a[1]);
  return best && best[1] >= 3 && best[1] > 10 * others.reduce((n, o) => n + o[1], 0) ? best[0] : undefined;
}

/** DİA yazımına (ya da bu belge için seçilen yazılışa) çevrilebilecek bir kelime. */
export interface TermFix {
  from: string;
  to: string;
  count: number;
  /** Bunların kaçı çift tırnak içinde: doğrudan alıntıda kaynağın yazımı korunur. */
  quoted: number;
  key: string;
  /** "belge": DİA'da olmayan kelime belgede iki türlü yazılmış; `to` çoğunluğun yazılışı. */
  reason: "dia" | "tercih" | "belge";
  /**
   * Emin olunamayan yer: "ad", büyük harfle yazılmış ve kişi adı da olabilir ("Salih"); "ek", sondaki
   * -i nispet mi (resmî) hâl ya da iyelik eki mi (resmi) belli değil; "kelime", düzeltme işareti
   * olmadan başka bir kelime ("am"); "ayrinti", belgedeki yazılış DİA'dakinden ayrıntılı, ayın ya da
   * hemzesi yazılmış ("ta‘rîf", DİA: tarif): çoğunlukla bilinçli bir tercihtir.
   */
  doubt?: "ad" | "ek" | "kelime" | "ayrinti";
}

/** Sondaki i → î dışında fark yok ve önceki ünlü ince: "cinsi" hem "cinsî" hem "cins + i" olabilir. */
const EITHER = /[eiî][^aeıioöuüâîû]+i$/;
const marks = (s: string): number => (s.match(/[‘’'ʿʾ`´]/g) ?? []).length;
const capital = (s: string): boolean => s.charAt(0) !== s.charAt(0).toLocaleLowerCase("tr");

/** Ayınlı ya da hemzeli yazılış, düz yazılanın ayrıntılısı değil, başka bir kelime. */
function otherWord(h: TermHit, to: string, index: TermIndex, corpus: TermCorpus): boolean {
  // Kesme işareti ek ayırıyor: "Hâfî’ye" hafiye değildir.
  const cut = /^\p{L}{4,}[’'](\p{L}+)$/u.exec(h.token);
  if (cut && isSuffix(cut[1]!)) return true;
  // DİA'nın bu yazılışla ayrı bir maddesi var: Câmi‘ (cami değil), İstisnâ‘ (istisna değil).
  if ((index.titles.get(h.key) ?? []).some((t) => sameMark(t.title) === sameMark(h.spelling))) return true;
  // DİA iki yazılışı da cümle içinde kullanıyor ve düz olanın ünlüsü uzun: i‘câz ile îcâz ayrı terimlerdir.
  // Yalnız başlıkta kalan ayınlı yazılış (Ma‘rifetü’s-Sahâbe) ayrı kelime değildir: ma‘rifet, mârifet.
  const long = (s: string) => (s.match(/[âîû]/giu) ?? []).length;
  const first = (s: string) => /^[âîû]/iu.test(s);
  return corpus.running.has(`${h.key} ${sameMark(h.spelling)}`) && (long(to) > long(h.token) || (first(to) && !first(h.token)));
}

export const QUOTED = /“[^“”]{1,1500}”|«[^«»]{1,1500}»|"[^"\n]{1,1500}"/gu;

/**
 * Yazımı uymayan kelimeler: belge sözlüğündeki tercihe, yoksa DİA'nın tek yazılışına göre. Belgede
 * baştan sona aynı biçimde yazılmış olsa da bulunur. DİA'nın birden çok yazılış kullandığı ya da
 * kendi metninde böyle de yazdığı kelimeler ("beyan", "dahil") bildirilmez.
 */
export function termFixes(text: string, index: TermIndex, corpus: TermCorpus, doc: DocTerms = {}, exclude = ""): TermFix[] {
  const ignore = new Set(doc.ignore ?? []);
  // Tırnaktaki tek kelime (“ma‘rifet”) alıntı değil, anılan terimdir.
  const quotes = [...text.matchAll(QUOTED)].filter((m) => /\s/.test(m[0].slice(1, -1).trim())).map((m) => [m.index, m.index + m[0].length] as const);
  const quoted = within(quotes);
  const out = new Map<string, TermFix>();
  const add = (at: number, from: string, make: () => TermFix) => {
    const f = out.get(from) ?? out.set(from, make()).get(from)!;
    f.count++;
    if (quoted(at)) f.quoted++;
  };
  const phrases = phraseHits(text, index);
  const inside = within(phrases.map((p) => [p.at, p.end] as const));
  for (const p of phrases) {
    if (ignore.has(p.key)) continue;
    const to = phraseCase(p.surface, p.term.title);
    const same = (s: string) => sameMark(s).replace(/[‐‑]/g, "-").replace(/\u00A0/g, " ");
    if (same(to) === same(p.surface) || marks(p.surface) > marks(to) + 1) continue;
    add(p.at, p.surface + p.rest, () => ({ from: p.surface + p.rest, to: to + p.rest, count: 0, quoted: 0, key: p.key, reason: "dia" }));
  }
  const quotedWord = within(quotes);
  for (const h of termHits(text, index)) {
    if (ignore.has(h.key) || inside(h.at)) continue;
    // "nass-ı", "hadd-i": tamlamada şedde yerindedir.
    if (h.key.length < MIN_STEM && text[h.at + h.token.length] === "-") continue;
    const rest = h.token.slice(h.stem.length);
    const apart = /^[’']/.test(rest);
    const tail = spellingKey(rest);
    if (!SUFFIX.test(tail)) continue;
    const tokenKey = spellingKey(h.token);
    const prefer = doc.prefer?.[h.key];
    let to: string | undefined;
    if (h.key.length < MIN_STEM) {
      const target = prefer ?? [...(index.spellings.get(h.key) ?? [])][0];
      if (!target) continue;
      if (!h.droppedVowel) to = h.spelling === target ? undefined : caseLike(h.stem, target) + rest;
      else {
        const base = target.slice(0, h.key.length);
        to = h.spelling === base ? undefined : caseLike(h.stem, base + base.slice(-1)) + rest;
      }
    } else if (prefer) {
      if (!h.droppedVowel && h.spelling !== prefer) to = caseLike(h.stem, prefer) + rest;
    } else {
      // Kelime, DİA'da başlığı olan daha uzun bir kelimeyle başlıyorsa ("külliye") bu terim değildir.
      let longer = false;
      if (!apart) for (let n = tokenKey.length; n > h.key.length && !longer; n--) longer = index.spellings.has(tokenKey.slice(0, n)) && !index.terms.has(tokenKey.slice(0, n));
      if (longer || EVERYDAY.has(spellingKey(h.stem))) continue;
      const own = new Set((index.titles.get(h.key) ?? []).filter((t) => t.basis !== "madde").map((t) => t.title.toLocaleLowerCase("tr")));
      // Hemzeli terimin kendi maddesi varsa yazılışı odur: Te’vil (eser adındaki "Te’vîl" değil).
      const dia = own.size === 1 && [...own][0]!.includes("’") ? [...own] : [...(index.spellings.get(h.key) ?? [])];
      const whole = apart ? undefined : dominant(corpus.words.get(tokenKey));
      if (whole) to = sameMark(whole) === sameMark(h.token) ? undefined : caseLike(h.token, whole);
      else if (!h.droppedVowel && dia.length === 1 && sameMark(dia[0]!) !== sameMark(h.spelling)) {
        const uses = corpus.stems.get(h.key);
        const mine = uses?.get(sameMark(h.spelling)) ?? 0;
        const theirs = uses?.get(sameMark(dia[0]!)) ?? 0;
        if (mine * 10 <= theirs) to = caseLike(h.stem, dia[0]!) + rest;
      }
      // DİA eser adlarında "Ta‘rîf" de yazar; kelimenin kendi terim maddesi "Tarif"tir.
      if (!to && !h.droppedVowel && own.size === 1 && marks(h.spelling) > marks([...own][0]!)) to = caseLike(h.stem, [...own][0]!) + rest;
    }
    if (!to || to === h.token) continue;
    // Belgede ayın ya da hemze DİA'dakinden ayrıntılı: söylenir ama işaretlenmez. Baştaki işaret tırnak olabilir.
    const finer = marks(h.token) > marks(to);
    if (finer && (/^[‘’'ʿʾ]/.test(h.token) || otherWord(h, to, index, corpus))) continue;
    let f = out.get(h.token);
    if (!f) {
      const low = h.token.toLocaleLowerCase("tr");
      const doubt = finer ? "ayrinti" as const : capital(h.token) && corpus.names.has(h.key) ? "ad" as const
        : h.key === "am" && /^am/.test(low) ? "kelime" as const
        : EITHER.test(low) && to.toLocaleLowerCase("tr") === `${low.slice(0, -1)}î` ? "ek" as const : undefined;
      f = { from: h.token, to, count: 0, quoted: 0, key: h.key, reason: prefer ? "tercih" : "dia", ...(doubt ? { doubt } : {}) };
    }
    f.count++;
    if (quotedWord(h.at)) f.quoted++;
    out.set(h.token, f);
  }
  if (exclude && out.size) for (const from of [...termHits(exclude, index).map((h) => h.token), ...phraseHits(exclude, index).map((p) => p.surface + p.rest)]) {
    const f = out.get(from);
    if (f) (f.count--, (f.quoted = Math.min(f.quoted, f.count)));
  }
  const finer = (f: TermFix) => Number(f.doubt === "ayrinti");
  return [...out.values()].filter((f) => f.count > 0).sort((a, b) => finer(a) - finer(b) || b.count - a.count || a.from.localeCompare(b.from, "tr"));
}

/** Sözlükte arama: başlık anahtarı sorgu anahtarıyla başlayan terimler, tam tutan önce. */
export function searchTerms(q: string, index: TermIndex, limit = 20): Term[] {
  const k = spellingKey(q.trim());
  if (k.length < 2) return [];
  const seen = new Map<number, { t: Term; rank: number }>((index.titles.get(k) ?? []).map((t) => [t.id, { t, rank: t.basis === "madde" ? 0.5 : 0 }]));
  for (const [key, ts] of index.terms) {
    if (!key.startsWith(k)) continue;
    for (const t of ts) {
      const rank = spellingKey(t.title) === k ? 0 : key === k ? 1 : 2;
      const prev = seen.get(t.id);
      if (!prev || rank < prev.rank) seen.set(t.id, { t, rank });
    }
  }
  // Terim olmayan maddeler de (ilim, müessese, yer) atıf için bulunur, terimlerden sonra.
  if (k.length > 2) for (const [key, ts] of index.titles) if (key.startsWith(k)) for (const t of ts) if (!seen.has(t.id)) seen.set(t.id, { t, rank: 3 });
  return [...seen.values()].sort((a, b) => a.rank - b.rank || a.t.title.localeCompare(b.t.title, "tr")).slice(0, limit).map((x) => x.t);
}

/** Seçilen sözün DİA maddeleri, terim olmasa da ve çekimliyse de ("nahivde" → Nahiv). En uzun başlık alınır. */
export function articlesOf(selected: string, index: TermIndex): Term[] {
  const k = spellingKey(selected.trim());
  for (let n = k.length; n >= Math.min(MIN_STEM, k.length); n--) {
    const found = index.titles.get(k.slice(0, n));
    if (found?.length && (n === k.length || SUFFIX.test(k.slice(n)))) return found;
  }
  return [];
}

/** Kısa tanımında bu kelime geçen terim maddeleri: kendi maddesi olmayan kavram için ("nekre"). */
export function definedWith(selected: string, index: TermIndex, limit = 6): Term[] {
  const k = spellingKey(selected.trim());
  if (/\s/.test(k) || k.length < MIN_STEM) return [];
  const stem = k.length > MIN_STEM + 1 ? k.replace(/(?:y?[aeıiuü]|n[ıiuü]n)$/, "") : k;
  const out = new Map<number, Term>();
  for (const l of index.titles.values()) for (const t of l) {
    if (t.basis === "madde" || out.has(t.id)) continue;
    if ([...t.definition.matchAll(WORD)].some((m) => { const w = spellingKey(m[0]); return w.startsWith(stem) && (w === stem || SUFFIX.test(w.slice(stem.length))); })) out.set(t.id, t);
  }
  return [...out.values()].sort((a, b) => a.title.localeCompare(b.title, "tr")).slice(0, limit);
}

/** Seçilen sözdeki terimlerin anahtarları (`TermFix.key` ile aynı). */
export function keysIn(text: string, index: TermIndex): string[] {
  const phrases = phraseHits(text, index);
  const inside = within(phrases.map((p) => [p.at, p.end] as const));
  return [...new Set([...phrases.map((p) => p.key), ...termHits(text, index).filter((h) => !inside(h.at) && SUFFIX.test(spellingKey(h.token.slice(h.stem.length)))).map((h) => h.key)])];
}

export interface TermEverywhere {
  /** Belgede bu terimlerin bütün geçişleri, doğru yazılanlar dahil (atıflar ve kaynakça hariç). */
  total: number;
  /** Yazımı uymayanlar; kelimenin her çekimi ayrı satırdır. */
  fixes: TermFix[];
}

/** Bir ya da birkaç terimin bütün belgedeki geçişleri ve düzeltilecek yazılışları. */
export function everywhere(text: string, index: TermIndex, corpus: TermCorpus, doc: DocTerms, exclude: string, keys: readonly string[]): TermEverywhere {
  const want = new Set(keys);
  const count = (t: string): number => {
    const phrases = phraseHits(t, index);
    const inside = within(phrases.map((p) => [p.at, p.end] as const));
    let n = phrases.filter((p) => want.has(p.key)).length;
    for (const h of termHits(t, index)) if (!inside(h.at) && want.has(h.key) && SUFFIX.test(spellingKey(h.token.slice(h.stem.length)))) n++;
    return n;
  };
  return { total: Math.max(0, count(text) - (exclude ? count(exclude) : 0)), fixes: termFixes(text, index, corpus, doc, exclude).filter((f) => want.has(f.key) && f.count > 0) };
}

/** Düzeltme işareti ya da ayınla başka bir kelime olanlar: iki yazılışı da doğrudur. */
const PAIRS = new Set(("adem adet aciz ala alem ali ama ari asli asik askar atif batin dahi dar dava hak hakim hal hala haya hayal ilmi kar katil mani nar nasir rahim resmi sahi sair sadik sura tabi tabii uzman vakif varis yad yar zati").split(" "));

/**
 * DİA'nın maddesi olmayan kelimelerde belge içi tutarsızlık ("umumi / umûmî", "müteahhirin /
 * müteahhirîn"): listeye bağlı değildir. Aynı harfler yalnız düzeltme işareti ya da ayın/hemzeyle
 * ayrılıyorsa belgede çoğunlukta olan yazılış önerilir. Yalnız sondaki -i / -î farkı nispet mi ek mi
 * belli olmadığından, hep büyük harfle yazılan (ad olabilecek: Süleyman, Süleymân) kelime ise iki ayrı
 * kişi olabileceğinden bildirilmez; eşitlikte öneri yapılmaz.
 */
export function mixedSpellings(text: string, index: TermIndex, doc: DocTerms = {}, exclude?: string): TermFix[] {
  const count = (t: string) => {
    const m = new Map<string, number>();
    for (const x of t.matchAll(WORD)) {
      const w = x[0].replace(/^[‘’']+|[’']+$/g, "").replace(/[’'](?=\p{Ll}{1,6}$)[\p{Ll}]+$/u, "");
      if (w.length >= 5) m.set(w, (m.get(w) ?? 0) + 1);
    }
    return m;
  };
  const words = count(text);
  if (exclude) for (const [w, n] of count(exclude)) if (words.has(w)) words.set(w, words.get(w)! - n);
  const groups = new Map<string, Map<string, { n: number; forms: Map<string, number> }>>();
  for (const [w, n] of words) {
    if (n <= 0) continue;
    const low = sameMark(w.toLocaleLowerCase("tr"));
    const g = groups.get(spellingKey(w)) ?? groups.set(spellingKey(w), new Map()).get(spellingKey(w))!;
    const v = g.get(low) ?? g.set(low, { n: 0, forms: new Map() }).get(low)!;
    v.n += n;
    v.forms.set(w, n);
  }
  const ignore = new Set(doc.ignore ?? []);
  const out: TermFix[] = [];
  for (const [key, g] of groups) {
    if (g.size < 2 || ignore.has(key) || PAIRS.has(key.replace(/ı/g, "i").replace(/ş/g, "s"))) continue;
    // Kendi maddesi olan kelimeye yukarıdaki denetim bakar; yalnız tamlama içinde geçen ("umûm") buraya kalır.
    if ([...g.keys()].some((v) => termHits(v, index).some((x) => (index.terms.get(x.key) ?? []).some((t) => spellingKey(t.title) === x.key)))) continue;
    if (![...g.values()].some((v) => [...v.forms.keys()].some((w) => !capital(w)))) continue;
    const ranked = [...g].sort((a, b) => b[1].n - a[1].n);
    const [target, top] = ranked[0]!;
    const written = [...top.forms].sort((a, b) => b[1] - a[1])[0]![0].toLocaleLowerCase("tr");
    for (const [v, x] of ranked.slice(1)) {
      if (x.n === top.n || v.replace(/î$/, "i") === target.replace(/î$/, "i")) continue;
      for (const [from, n] of x.forms) out.push({ from, to: caseLike(from, written), count: n, quoted: 0, key, reason: "belge" });
    }
  }
  return out.sort((a, b) => b.count - a.count || a.from.localeCompare(b.from, "tr"));
}
