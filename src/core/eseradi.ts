/**
 * Kitap adları denetimi (W3.07): metinde geçen eser adları DİA'daki yazılışla karşılaştırılır
 * (Keşfüz-zunun → Keşfü’z-zunûn). Adlar DİA'nın eser maddelerinden, şahıs maddelerinin kısa tanımlarından,
 * Şamile ve OpenITI kataloğundan (DİA usulüne çevrilerek) ve kullanıcının kayıtlarından gelir.
 * Bunların hiçbirinde bulunmayan ad için öneri üretilmez.
 */
import type { DiaEntry } from "./builtin.js";
import { QUOTED, type Term, type TermIndex, phraseHits, phraseKey } from "./istilah.js";

export type TitleSource = "dia" | "samile" | "openiti" | "atif" | "kutuphane";

/** Kütüphaneden bir kayıt: adı ve belgede atıf yapılıp yapılmadığı. */
export interface TitleRecord {
  readonly key: string;
  readonly title: string;
  /** Kısa başlık: metinde çoğu zaman bu geçer. */
  readonly short?: string;
  readonly cited: boolean;
}

/** Katalogdaki eser: çeviri yazılı ad, müellif (DİA adıyla), OpenITI kaydı mı, klasik mi (müellifin vefatı biliniyor). */
export type CatalogTitle = readonly [title: string, author: string, openiti: 0 | 1, classical: 0 | 1];

interface Work {
  title: string;
  readonly source: TitleSource;
  readonly author?: string;
  /** Ad kısaltılmışsa katalogdaki tam ad ("Keşfü’z-zunûn an esâmi’l-kütüb ve’l-fünûn"). */
  readonly full?: string;
  /** Adın çeviri yazılı hâli, kaynakta varsa ("Fetḥu’l-ḳadîr"). */
  readonly raw?: string;
  /** DİA maddesinin tanımı: aynı adlı eserlerden hangisi olduğu müellifinden anlaşılır. */
  readonly about?: string;
}

export interface TitleIndex {
  readonly index: TermIndex;
  /** Harf-i tarifsiz adın anahtarı → bilinen yazılışlar, kaynak sırasıyla (DİA önce). */
  readonly works: Map<string, Work[]>;
  /** DİA'nın eser olmayan maddeleri (terim, şahıs): aynı adlı eser kesin sayılmaz ("el-Kelâm", "Kindî"). */
  readonly others: Set<string>;
}

/** DİA'nın eser maddesi: tanımın son sözü eserin türüdür ("… fıkıh usulüne dair eseri."). */
const KIND = /(?:^|\s)(?:eseri?|kitabı?|kitap|tefsiri?|d[iî]vanı|mesnevi(?:si)?|sözlü[kğ]ü?|risâle(?:si)?|şerhi?|hâşiyesi|muhtasarı|tezkire(?:si)?|seyahatnâmesi|mecmuası|külliyatı?|ansiklopedi(?:si)?|romanı|kaside(?:si)?|manzume(?:si)?|çalışması|derlemesi|tarihi|lugatı?|metin|metni|antolojisi|salnâmesi|müsnedi|hikâyesi|destanı)$/u;
/** Yapı, tür adı, tabir ve kutsal kitap maddeleri eser adı değildir. */
const NOT_WORK = /mimar|\bcami|külliye|minare|türbe|köprü|genel adı|\bterim|\btabir|için kullanılan|saz eseri|kutsal|bilim dalı|ilim dalı|Selçuklu eseri|saray|verilen ad|türü|yazılmış birer/u;
const NOT_TITLE = new Set(["Levh-i Mahfûz", "Mushaf", "Müstezad", "Hamse", "Kütüb-i Sitte", "Kütüb-i Erbaa", "Esahhu’l-Kütüb", "Iydiyye", "Taş Basması", "Sâkînâme", "Talmud"].map(phraseKey));
for (const k of ["kuran", "kuranikerim", "incil", "tevrat", "zebur", "kitab"]) NOT_TITLE.add(phraseKey(k));

const bareTitle = (t: string): string => t.replace(/\s*\([^)]*\)\s*$/, "").trim();

export function isWorkEntry(e: Pick<DiaEntry, "t" | "d">): boolean {
  const d = (e.d ?? "").replace(/\s*Bu maddenin yazımı güncellenmektedir\.?/u, "").replace(/\([^)]*\)/g, " ").replace(/[\s.]+$/, "");
  // Kişi maddesi "Soyad, Ad" biçimindedir ya da tanımı doğum-ölüm tarihiyle başlar.
  if (/^\s*\(/.test(e.d ?? "") || e.t.includes(",")) return false;
  return KIND.test(d) && !NOT_WORK.test(d) && !NOT_TITLE.has(phraseKey(bareTitle(e.t)));
}

/** Çeviri yazının noktalı ve çizgili harfleri, bire bir düz karşılığıyla: metindeki yerler kaymaz. */
const PLAIN: Record<string, string> = { ḥ: "h", ḫ: "h", ẖ: "h", ṣ: "s", ṡ: "s", ś: "s", ẕ: "z", ż: "z", ẓ: "z", ź: "z", ṭ: "t", ṯ: "t", ḍ: "d", ḏ: "d", ḳ: "k", ġ: "g", ñ: "n", ā: "â", ī: "î", ū: "û" };
for (const [k, v] of Object.entries(PLAIN)) PLAIN[k.toLocaleUpperCase("tr")] = v.toLocaleUpperCase("tr");
const TRANSLIT = /[ʿʾḥḫẖṣṡśẕżẓźṭṯḍḏḳġñ\u0300-\u036f]/iu;
const plain = (s: string): string => s.replace(/[ḥḫẖṣṡśẕżẓźṭṯḍḏḳġñāīū]/giu, (c) => PLAIN[c] ?? c);

/** Harf-i tarif, başta: el-, eş-, et- … */
const ARTICLE = /^(e[lrstdnzş]|al)[-‐‑]\s?/iu;
const ARTICLE_BEFORE = /(?:^|[^\p{L}\p{M}’'‘-])((?:e[lrstdnzşṣżẓṭ]|al)[-‐‑]|e[lrstdzş] )$/iu;
const core = (t: string): string => t.replace(ARTICLE, "");

/** Kayda adla birlikte yazılmış yer: "et-Takrîr, 1/11", "el-Mebsût, c. 2, s. 45", "Usûl 1/20". Adın parçası değildir. */
const PLACE = /(?:\s*,\s*|\s+(?=\d+\s*\/)|\s+(?=(?:c|s|ss|cilt|vr)\.?\s*\d))(?:(?:c|s|ss|cilt|vr)\.?\s*)?\d[\d\s,./:–—-]*(?:(?:c|s|ss|cilt|vr)\.?\s*\d[\d\s,./–—-]*)*[ab]?\.?$/iu;

/** Kayıttaki adın aranan bölümü: iki noktadan önceki ana başlık. */
const mainTitle = (t: string): string => t.replace(PLACE, "").split(/\s*[:;]\s+|\.\s+/)[0]!.trim();

/**
 * Çeviri yazılı ad, DİA'nın madde başlığı usulünce: noktalı harfler düz (ḥ → h); k ve g'den sonraki uzun ünlü
 * kalın kalırsa çizgili (ḳâ → kā); iki ünlü arasındaki ve kelime başındaki ayın-hemze düşer (Câmiʿu → Câmiu).
 */
const BETWEEN = /(?<=[aeıioöuüâîûāīū])[ʿʾ](?=[aeıioöuüâîûāīū])/giu;
export function diaStyle(title: string): string {
  return title.normalize("NFC")
    .replace(/s̱/g, "s").replace(/S̱/g, "S")
    .replace(/([ḳġ])([âîû])/giu, (_, k: string, v: string) => k + { â: "ā", î: "ī", û: "ū" }[v as "â" | "î" | "û"])
    .replace(/[ḥḫẖṣṡśẕżẓźṭṯḍḏḳġñ]/giu, (c) => PLAIN[c] ?? c)
    .replace(/(^|[^\p{L}\p{M}’‘ʿʾ])[ʿʾ]/gu, "$1")
    .replace(BETWEEN, "")
    .replace(/(?<=[âîûāīū])ʾ(?![\p{L}])/giu, "")
    .replace(/ʿ/g, "‘").replace(/ʾ/g, "’");
}

/** Kısa tanımdaki "… adlı eseriyle", "… adlı sözlüğün müellifi" kalıplarında eserin adı. */
const LETTER = "[\\p{L}\\p{M}‘’'ʿʾ]";
const NAME = `(?:e[lrstdnzşṣżẓṭ]̱?-)?\\p{Lu}${LETTER}*(?:-${LETTER}+)*`;
const LINK = "(?:f[iî]|fi’\\S+|ve|ve’\\S+|il[aâ]|ila’\\S+|ʿal[aâe]|ʿale’\\S+|ʿan|min|mine’\\S+|li-?\\S+|bi-?\\S+|ü|b\\.)";
const CALLED = new RegExp(`((?:${NAME})(?:\\s(?:${LINK}|(?:e[lrstdnzşṣżẓṭ]̱?-)?${LETTER}*[ḥḫṣẕżẓṭḳġʿʾâîûāīū]${LETTER}*(?:-${LETTER}+)*|${NAME}))*)\\s{1,2}(?:adlı|isimli)\\s+((?:\\S+\\s+){0,3}?)(eser|kitab|sözlü|tefsir|mesnevi|risâle|hâtırat|tezkire|kaside|manzume|seyahatnâme|mecmua|tarih|antoloji|reddiye|ansiklopedi|tercüme|cüz|müsned|metin)(ler)?`, "gu");
const AUTHOR_OF = new RegExp(`(${NAME}(?:\\s${LETTER}*[âîûāīū]${LETTER}*(?:-${LETTER}+)*)?)’(?:n?[ıiuü]n) (?:müellifi|sahibi)`, "gu");

export function worksInText(definition: string): string[] {
  const d = definition.replace(/<\/?\s*[İIi]>/g, "");
  const out: string[] = [];
  for (const m of d.matchAll(CALLED)) {
    // "Zemahşerî’nin Muḳaddimetü’l-edeb", "… el-Belevî Sîretü Aḥmed": baştaki şahıs adı eserden değildir.
    let t = m[1]!.replace(/^.*’(?:n?[ıiuü]n|s[ıi]) (?:ve \S+’(?:n?[ıiuü]n) )?/u, "").replace(/^Şair ve /u, "");
    if (/ b\. /.test(t) && t.split(" ").length > 6) t = t.replace(/^.*î (?=(?:e[lrstdnzş]-)?\p{Lu})/u, "");
    out.push(...(m[4] ? t.split(/ ve (?=(?:e[lrstdnzşṣżẓṭ]̱?-)?\p{Lu})/u) : [t]));
  }
  for (const m of d.matchAll(AUTHOR_OF)) out.push(m[1]!);
  return out.map((t) => t.trim()).filter((t) => t.length > 3);
}

/** Uzun adın metinde çoğu zaman geçen başı: "Fethu’l-bârî bi-şerhi’l-Buhârî" → "Fethu’l-bârî". */
function shortName(title: string): string | null {
  const m = /^(.+?)\s(?:f[iî]|fi[’']\S+|li[-’']\S+|bi[-’']\S+|an|ani[’']\S+|al[aâ]|ale[’']\S+|il[aâ]|ila[’']\S+|min|mine[’']\S+|şerh[ui]\S*)(?:\s|$)/iu.exec(title);
  return m && (/[\s’'-]/.test(m[1]!)) ? m[1]! : null;
}

/** Katalogdaki alt başlıklardan eser adı olmayanlar: cilt, bölüm, inceleme açıklaması. */
const PART = /^(?:e[lrstdnzş]-)?(?:Kit[âa]b|Kısm|Dir[âa]se|S[ûu]re|Cüz|Arz|Bahs|Şüy[ûu]h|Dur[ûu]s|Tahk[îi]k)/u;

/** Arapça kuruluşlu ad: harf-i tarifle başlar ya da içinde harf-i tarif vardır; Farsça tamlama (Mir’ât-ı Kâinat) değildir. */
const ARABIC = (t: string): boolean => (ARTICLE.test(t) || /[’'‘](?:[lrstdnzşṣṭẓż]|s̱)[-‐‑]/iu.test(t)) && !/[-‐‑]y?[ıiuü](?:\s|$)/iu.test(t);

const KITAB = /^Kitâb[uü][’'‘]/iu;

/**
 * Metin içinde (DİA ve İSNAD) Arapça eser adının yalnız ilk kelimesi ve özel adlar büyük yazılır: Keşfü’z-zunûn,
 * Ahkâmü’l-Kur’ân. DİA'nın madde başlıklarında her kelime büyüktür; hangisinin özel ad olduğu katalogdaki
 * aynı addan, o yoksa kelimenin katalogdaki yaygın yazılışından anlaşılır.
 */
function textCase(works: Iterable<Work[]>): void {
  const exact = new Map<string, string>();
  const uses = new Map<string, number>();
  const all = [...works];
  const split = (t: string) => core(t).split(/([\s‐‑-]+)/);
  for (const l of all) for (const w of l) {
    if (w.source !== "samile" && w.source !== "openiti") continue;
    if (!exact.has(fold(core(w.title)))) exact.set(fold(core(w.title)), core(w.title));
    split(w.title).forEach((p, i) => { if (i && !(i % 2)) uses.set(fold(p), (uses.get(fold(p)) ?? 0) + (capital(p.replace(/^[‘’']/, "")) ? 1 : -1)); });
  }
  for (const l of all) for (const w of l) {
    if (w.source === "samile" || w.source === "openiti" || !ARABIC(w.title)) continue;
    // DİA'nın tanım metninde geçen ad zaten metin içindeki yazılışıyladır.
    if (w.source === "dia" && w.raw) continue;
    const head = w.title.slice(0, w.title.length - core(w.title).length);
    const known = exact.get(fold(core(w.title)));
    const parts = split(w.title);
    const cased = (p: string, i: number): string => {
      if (!i || i % 2) return p;
      // DİA "Kitâbü’l-Harâc" yazar: Kitâb'dan sonraki kelime de büyüktür.
      if (i === 2 && KITAB.test(w.title)) return setCase(p, true);
      const n = uses.get(fold(p)) ?? 0;
      // Katalogda hiç geçmeyen nisbe (…î) özel ad sayılır.
      return n < 0 || (n === 0 && !/î$/u.test(p) && /[’'‘]\p{L}̱?$/u.test(parts[i - 2] ?? "")) ? setCase(p, false) : p;
    };
    w.title = head + (known && !KITAB.test(w.title) && known.length === core(w.title).length
      ? [...core(w.title)].map((c, i) => (capital(known.charAt(i)) ? c.toLocaleUpperCase("tr") : c.toLocaleLowerCase("tr"))).join("")
      : parts.map(cased).join(""));
  }
}

export function buildTitles(dia: readonly DiaEntry[], records: readonly TitleRecord[], catalog: readonly CatalogTitle[] = []): TitleIndex {
  const works = new Map<string, Work[]>();
  const phrases = new Map<string, Term>();
  const others = new Set<string>();
  const add = (raw: string, source: TitleSource, more: Pick<Work, "author" | "full" | "about"> = {}, translit = "") => {
    const title = raw.normalize("NFC").replace(/\s+/g, " ").trim();
    const key = phraseKey(plain(core(title)));
    // Çok kısa ya da on dört kelimeden uzun ad metinde güvenle aranamaz.
    // Arama rakamı atlar: içinde rakam kalan ad, rakamsız adın yerine önerilmesin diye alınmaz.
    if (/\d/.test(title) || key.length < 3 || NOT_TITLE.has(key) || title.split(/[\s-]+/).length > MAX_WORDS) return;
    const l = works.get(key) ?? [];
    if (!l.some((w) => w.title === title && w.source === source && w.author === more.author && w.full === more.full)) l.push({ title, source, ...more, ...(TRANSLIT.test(translit) ? { raw: translit.normalize("NFC").replace(/\s+/g, " ").trim() } : {}) });
    works.set(key, l);
    // Eksi kimlik: tek kelimelik ad da aranır.
    if (!phrases.has(key)) phrases.set(key, { id: -1 - phrases.size, title: core(title), definition: "", disciplines: [], seeAlso: [], source: {}, basis: "madde" });
  };
  for (const e of dia) {
    const title = bareTitle(e.t);
    if (isWorkEntry(e)) add(TRANSLIT.test(title) ? diaStyle(title) : title, "dia", { about: e.d ?? "" });
    else others.add(phraseKey(plain(core(title.split(",")[0]!))));
    for (const w of worksInText(e.d ?? "")) add(diaStyle(w), "dia", { about: e.t }, w);
  }
  for (const [raw, author, openiti, classical] of catalog) {
    const source = openiti ? "openiti" : "samile";
    const parts = (s: string) => s.replace(/\s*\([^)]*\)/g, "").split(/:\s+/);
    const raws = parts(raw.normalize("NFC"));
    parts(diaStyle(raw)).forEach((name, i) => {
      if (i && (!classical || PART.test(name) || !CONSTRUCT.test(name))) return;
      add(name, source, { author }, raws[i]);
      const short = shortName(name);
      if (short && classical) add(short, source, { author, full: name }, raws[i]?.trim().split(/\s+/).slice(0, short.trim().split(/\s+/).length).join(" "));
    });
  }
  for (const cited of [true, false]) {
    for (const r of records) {
      if (r.cited !== cited) continue;
      for (const title of [mainTitle(r.title), r.short?.replace(PLACE, "").trim()]) if (title) add(TRANSLIT.test(title) ? diaStyle(title) : title, cited ? "atif" : "kutuphane", {}, title);
    }
  }
  textCase(works.values());
  return { index: { terms: new Map(), dropped: new Map(), spellings: new Map(), titles: new Map(), phrases }, works, others };
}

const MAX_WORDS = 14;

/** Yazılış karşılaştırması: büyük-küçük harf, kesme işaretinin biçimi ve ā/â farkı sayılmaz. */
const fold = (s: string): string => s.normalize("NFC").replace(/[āĀ]/g, "â").replace(/[īĪ]/g, "î").replace(/[ūŪ]/g, "û").toLocaleLowerCase("tr").replace(/[‘’'ʿʾ`´ʼ]/g, "'").replace(/[‐‑]/g, "-").replace(/\s+/g, " ").replace(/'$/, "");
const marks = (s: string): number => (fold(s).match(/[âîû']/g) ?? []).length;
const capital = (s: string): boolean => s.charAt(0) !== s.charAt(0).toLocaleLowerCase("tr");
const setCase = (s: string, up: boolean): string => {
  const at = s.search(/\p{L}/u);
  return at < 0 ? s : s.slice(0, at) + (up ? s.charAt(at).toLocaleUpperCase("tr") : s.charAt(at).toLocaleLowerCase("tr")) + s.slice(at + 1);
};

/** `fold`, büyük-küçük harf farkı kalarak. */
const cases = (s: string): string => s.normalize("NFC").replace(/[āĀīĪūŪ]/g, (c) => PLAIN[c] ?? c).replace(/[‘’'ʿʾ`´ʼ]/g, "'").replace(/[‐‑]/g, "-").replace(/\s+/g, " ").replace(/'$/, "");

/** Bilinen ad, kesme işaretinin metindeki biçimiyle. Arapça adın harfleri kurala göre, ötekilerin metindeki gibidir. */
function dressed(surface: string, title: string): string {
  let out: string;
  const letters = surface.replace(/[^\p{L}]/gu, "");
  if (letters.length > 3 && letters === letters.toLocaleUpperCase("tr")) out = title.toLocaleUpperCase("tr");
  else if (ARABIC(surface) || ARABIC(title)) out = capital(surface) ? setCase(title, true) : title;
  else {
    const a = surface.split(/[\s‐‑-]+/);
    const parts = title.split(/([\s-]+)/);
    // Baş harfi küçük yazılmış ad ("keşfüz zunun") kaydın harfleriyle yazılır.
    const first = ARTICLE.test(surface) ? 1 : 0;
    if (a.length === (parts.length + 1) / 2 && capital(a[first] ?? "")) out = parts.map((p, i) => (i % 2 ? p : setCase(p, capital(a[i / 2]!.replace(/^[‘’'ʿʾ]/, ""))))).join("");
    else out = capital(surface) ? setCase(title, true) : title;
  }
  return surface.includes("'") && !/[‘’]/.test(surface) ? out.replace(/[‘’]/g, "'") : out;
}

export type TitleDoubt = "harf" | "soz" | "ad" | "ayrinti" | "kaynakca" | "tirnak" | "kisa";

/** Metinde bir eser adının geçişi. */
export interface TitleHit {
  key: string;
  /** Ad, harf-i tarifiyle, eki olmadan. */
  surface: string;
  rest: string;
  at: number;
  article: boolean;
  /** Tek kelime mi (harf-i tarif dışında). */
  single: boolean;
  doubt?: TitleDoubt;
  /** Ardından gelen kelimeler adın süreceğini gösteriyor ("el-Vasît fi’l-Mezheb"). */
  longer: boolean;
}

const CUE_BEFORE = /[’'](?:n?[ıiuü]n)\s+["“«]?$/u;
const CUE_AFTER = /^["”»]?(?:[’']\p{L}+)?["”»]?\s+(?:adlı|isimli|başlıklı|adındaki|kitab|eser|risâle|tefsir)/u;
const GOES_ON = /^\s(?:f[iî]|li|‘?al[aâ]|il[aâ]|min|bi)(?:[’'\s-]|$)/iu;
const NAME_BEFORE = /(?:^|[^\p{L}])\p{Lu}[\p{L}\p{M}‘]*\s$/u;
/** Cümle başında büyük harfle yazılan, ad olmayan kelimeler: "Nitekim el-Hidâye’de …". */
const NOT_NAME = /(?:^|[^\p{L}])(?:Bu|Bunu|Bunun|Bunlar|Bunları|Onu|Onun|Şu|Burada|Orada|Şurada|Nitekim|Ayrıca|Örneğin|Meselâ|Mesela|Yine|Ancak|Fakat|Ama|Ve|Bk|Bkz|Önce|Sonra|Böylece|Böylelikle|Zira|Zirâ|Çünkü|Hem|Hatta|Hattâ|Keza|Kezâ|Aynı|Bir|Bizzat|Özellikle|Bilhassa|Daha|Eğer|Dolayısıyla|Hanefîler|Şâfiîler|Müellif|Müellifin|Yazar|Eserin)\s$/u;
const STARTS = /(?:^|[.!?:;\r\n…]\s*["“«(]?)$/u;
/** Arapça ya da Farsça kuruluşlu ad sıradan bir Türkçe söz öbeğiyle karışmaz. */
const CONSTRUCT = /[’'](?:[lrstdnzş]|ṣ|ṭ|ẓ|ż)[-‐‑]|-[ıiuü]\s|[-‐‑]y[ıiuü]\s|nâme$/iu;

/**
 * `wanted`: kullanıcının sorduğu adlar; tek kelimelik ve büyük harfle başlıyorsa kuşkulu sayılarak alınır.
 * `asked`: kullanıcı yalnız bu sözü seçip sordu; metnin tamamı bir eser adıysa kitap olduğu bellidir.
 */
export function titleHits(text: string, t: TitleIndex, asked = false, wanted: ReadonlySet<string> = new Set()): TitleHit[] {
  const flat = plain(text);
  const out: TitleHit[] = [];
  for (const p of phraseHits(flat, t.index, MAX_WORDS)) {
    const key = p.key.slice(1);
    const works = t.works.get(key);
    if (!works) continue;
    // Türkçe ekte düzeltme işareti olmaz: "el-Vâsıtî" nisbedir, "el-Vasît" + ek değil.
    if (/[âîûʿʾ]/iu.test(p.rest)) continue;
    // Tek kelimelik ad iki kelimede aranmaz: "Şam ile", Şâmil değildir.
    if (/\s/.test(p.surface) && works.every((w) => !/[\s’'-]/.test(core(w.title)))) continue;
    const before = flat.slice(Math.max(0, p.at - 40), p.at);
    const up = capital(p.surface.replace(/^[‘’'ʿʾ]/, ""));
    let art = ARTICLE_BEFORE.exec(before)?.[1] ?? "";
    if (/\s$/.test(art) && !up) art = "";
    const at = p.at - art.length;
    const lead = before.slice(0, before.length - art.length);
    const after = flat.slice(p.end, p.end + 40);
    // "Şerhu’l-Hidâye", "Hidâye-i": başka, daha uzun bir adın parçası.
    if (/[-‐‑]$/.test(lead) || /^[-‐‑]\p{L}/u.test(after)) continue;
    const surface = text.slice(at, p.at + p.surface.length);
    const rest = text.slice(p.at + p.surface.length, p.end);
    const single = !/[\s‐‑-]/.test(text.slice(p.at, p.at + p.surface.length));
    const whole = asked && !text.slice(0, at).trim() && !text.slice(p.end).replace(/[\s.,;:]+/g, "");
    const cue = whole || CUE_BEFORE.test(lead) || CUE_AFTER.test(after);
    let doubt: TitleDoubt | undefined;
    if (single && !art) {
      // "Burhan", "Tarif": tek kelime ancak kitap olduğu belli yerde, yine de işaretsiz.
      if (whole) doubt = undefined;
      else if (!up || key.length < 4 || !(cue || wanted.has(key) || (works.some((w) => w.source === "atif") && !STARTS.test(lead)))) continue;
      else doubt = "soz";
    } else if (single) {
      if (!up && !cue) continue;
      if (!cue && t.others.has(key)) doubt = "soz";
      else if (!cue && NAME_BEFORE.test(lead) && !NOT_NAME.test(lead)) doubt = "ad";
    } else if (!cue) {
      const construct = works.some((w) => CONSTRUCT.test(w.title));
      if (!construct && !up) continue;
      // "usûlü’d-dîn", "İlmü’l-kelâm": küçük harfli ya da terim de olan tamlama kesin değildir.
      if (!construct || !up || t.others.has(key)) doubt = "soz";
    }
    out.push({ key, surface, rest, at, article: Boolean(art), single, longer: GOES_ON.test(after), ...(doubt ? { doubt } : {}) });
  }
  return out;
}

export interface TitleOption {
  /** Yazılacak biçim, metindeki ekiyle. */
  text: string;
  source: TitleSource;
  /** Katalogdaki tam ad; `author` aynı adlı eserleri ayırır. */
  full?: boolean;
  author?: string;
  /** Ad başka sesle bitiyor: metindeki ek ("’da") ünlü uyumuna uymayabilir. */
  suffix?: boolean;
  /** Yazılışı doğru adın öbür biçimi: çeviri yazılı (Fetḥu’l-ḳadîr) ya da çeviri yazısız (Fethu’l-kadîr). */
  form?: "yazili" | "yazisiz";
}

/** Yazılışı uygun bulunan ad: neye göre uygun olduğu ve öbür biçimleri. */
export interface TitleRight {
  key: string;
  from: string;
  count: number;
  source: TitleSource;
  others: TitleOption[];
}

export interface TitleFinding {
  key: string;
  /** Metindeki hâli, ekiyle. */
  from: string;
  /** Önerilen yazılışlar; ilki varsayılan. */
  options: TitleOption[];
  count: number;
  doubt?: TitleDoubt;
}

/** İtalik olup olmadığı Word'den sorulacak yer: ek italik yazılmaz ("el-Hidâye’de"). */
export interface TitleForm {
  key: string;
  full: string;
  surface: string;
  count: number;
  doubt?: TitleDoubt;
}

export interface TitleReport {
  /** Metinde tanınan ayrı eser ve toplam geçiş. */
  works: number;
  places: number;
  findings: TitleFinding[];
  forms: TitleForm[];
  right: TitleRight[];
}

/** Türkçe ekin biçimini belirleyen son sesler: son ünlü, ünlüyle ya da sert ünsüzle bitiş. */
function ending(s: string): string {
  const low = fold(s).replace(/[^\p{L}]+$/u, "");
  const vowel = (low.match(/[aâeıiîoöuüû]/g) ?? []).at(-1) ?? "";
  const last = low.at(-1) ?? "";
  return `${/[aâı]/.test(vowel) ? "a" : /[eiî]/.test(vowel) ? "e" : /[oû]|u/.test(vowel) ? "o" : "ö"}${/[aâeıiîoöuüû]/.test(last) ? "v" : /[fstkçşhp]/.test(last) ? "s" : "c"}`;
}

/** Seçenek listesinde en çok bu kadar yazılış gösterilir. */
const MAX_OPTIONS = 6;

/** Aynı adlı eserlerden metindekine uyabilecek tam adlar: DİA maddesi varsa yalnız o maddenin müellifininkiler. */
function fullNames(known: readonly Work[]): Work[] {
  const full = known.filter((w) => w.full);
  const about = known.filter((w) => w.source === "dia").map((w) => w.about ?? "").join(" ");
  const his = about ? full.filter((w) => w.author && about.includes(w.author.split(",")[0]!)) : [];
  return his.length ? his : full;
}

/** `text`: Künye'nin yazdığı atıf ve kaynakça örtülmüş hâliyle (`ownTextMask`). `only`: yalnız bu adlar (`TitleHit.key`). */
export function checkTitles(text: string, t: TitleIndex, kept: readonly string[] = [], prefer: "dia" | "samile" = "dia", asked = false, only?: ReadonlySet<string>): TitleReport {
  const skip = new Set(kept);
  const hits = titleHits(text, t, asked, only).filter((h) => !skip.has(h.key) && (!only || only.has(h.key)));
  const quotes = [...text.matchAll(QUOTED)].map((m) => [m.index, m.index + m[0].length] as const);
  let q = 0;
  const findings = new Map<string, TitleFinding>();
  const forms = new Map<string, TitleForm>();
  const fine = new Map<string, TitleRight>();
  for (const h of hits) {
    while (q < quotes.length && quotes[q]![1] <= h.at) q++;
    const span = q < quotes.length && quotes[q]![0] <= h.at ? quotes[q]! : null;
    // Tırnak içinde yalnız eserin adı varsa alıntı değildir.
    const quoted = span !== null && span[1] - span[0] > h.surface.length + h.rest.length + 4;
    const full = h.surface + h.rest;
    if (!h.longer && (!h.single || h.article || asked)) {
      const f = forms.get(full) ?? { key: h.key, full, surface: h.surface, count: 0, ...(h.doubt ? { doubt: h.doubt } : {}) };
      f.count++;
      // Bir yerde kitap olduğu belliyse o yazılış için kuşku kalkar.
      if (!h.doubt) delete f.doubt;
      forms.set(full, f);
    }
    const seen = findings.get(full);
    if (seen) {
      seen.count++;
      if (!h.doubt && !quoted && (seen.doubt === "soz" || seen.doubt === "ad" || seen.doubt === "tirnak")) delete seen.doubt;
      continue;
    }
    const ok = fine.get(full);
    if (ok) { ok.count++; continue; }
    const known = t.works.get(h.key)!;
    // Ölçü DİA'dır; DİA'da yoksa katalog, orada da yoksa kullanıcının kaydı.
    const dia = known.filter((w) => w.source === "dia");
    const catalog = known.filter((w) => w.source === "samile" || w.source === "openiti");
    const rule = dia.length ? dia : catalog.length ? catalog : known;
    const as = (title: string) => (h.article ? title : core(title));
    const same = (w: Work) => fold(as(w.title)) === fold(h.surface) || (h.article && !ARTICLE.test(w.title) && fold(w.title) === fold(core(h.surface)));
    // Çeviri yazılı ad, ölçü olan adın çeviri yazılı hâliyle karşılaştırılır; kaynakta o hâli yoksa düz hâliyle.
    const translit = TRANSLIT.test(h.surface);
    const raws = known.filter((w) => w.raw && rule.some((r) => fold(core(r.title)) === fold(core(w.title))));
    const sameRaw = (w: Work) => fold(core(w.raw!)) === fold(core(h.surface));
    const flat = fold(core(diaStyle(h.surface)));
    const right = translit ? (raws.length ? raws.some(sameRaw) : rule.some((w) => fold(core(w.title)) === flat)) : rule.some(same);
    const longs = h.longer ? [] : fullNames(known);
    const article = h.article ? h.surface.slice(0, h.surface.length - core(h.surface).length) : "";
    const tail = h.rest && !/^[’'‘]/.test(h.rest) ? `’${h.rest}` : h.rest;
    const options: TitleOption[] = [];
    const offer = (title: string, w: Work, long: boolean) => {
      const to = (long ? (capital(h.surface) && (h.article || !ARTICLE.test(title)) ? setCase(title, true) : title) : dressed(h.surface, h.article && !ARTICLE.test(title) ? article + title : as(title))) + tail;
      if (fold(to) !== fold(full) && !options.some((o) => fold(o.text) === fold(to))) options.push({ text: to, source: w.source, ...(long ? { full: true, ...(w.author ? { author: w.author } : {}), ...(h.rest && ending(title) !== ending(h.surface) ? { suffix: true } : {}) } : {}) });
    };
    // Yalnız büyük-küçük harfi kurala uymayan Arapça ad: "Keşfü’z-Zunûn" → "Keşfü’z-zunûn".
    if (right && !KITAB.test(h.surface)) {
      const twins = translit ? raws.filter(sameRaw).map((w) => w.raw!) : rule.filter(same).map((w) => w.title);
      const fixed = twins.filter(ARABIC).map((x) => dressed(h.surface, h.article && !ARTICLE.test(x) ? h.surface.slice(0, h.surface.length - core(h.surface).length) + x : as(x)));
      if (fixed.length && fixed.length === twins.length && !fixed.some((x) => cases(x) === cases(h.surface))) {
        const w = translit ? raws.find(sameRaw)! : rule.find(same)!;
        findings.set(full, { key: h.key, from: full, options: [{ text: fixed[0]! + h.rest, source: rule.some((x) => x.source === "dia") ? "dia" : w.source }], count: 1, doubt: quoted ? "tirnak" : h.doubt ?? "harf" });
        continue;
      }
    }
    if (right && (prefer === "dia" || !longs.length || translit)) {
      const by = translit ? raws.find(sameRaw) ?? rule[0]! : rule.find(same)!;
      if (translit) offer(rule.find((w) => fold(core(w.title)) === flat)?.title ?? rule[0]!.title, rule[0]!, false);
      else for (const w of raws) offer(w.raw!, w, false);
      const others = options.map((o): TitleOption => ({ ...o, form: translit ? "yazisiz" : "yazili" }));
      fine.set(full, { key: h.key, from: full, count: 1, source: rule.some((w) => w.source === "dia") ? "dia" : by.source, others: others.slice(0, MAX_OPTIONS) });
      continue;
    }
    // Çeviri yazılı metne çeviri yazılı ad önerilir; tam adların çeviri yazısız hâli önerilmez.
    if (translit) for (const w of raws) offer(w.raw!, w, false);
    const spell = () => { if (!right) for (const w of [...rule, ...known]) offer(w.title, w, false); };
    if (prefer === "dia") spell();
    if (!translit) for (const w of longs) offer(w.full!, w, true);
    if (prefer === "samile") spell();
    if (!options.length) continue;
    options.length = Math.min(options.length, MAX_OPTIONS);
    const best = rule[0]!.title;
    const doubt: TitleDoubt | undefined = quoted ? "tirnak" : h.doubt ?? (right ? "kisa" : known.some((w) => !rule.includes(w) && same(w)) ? "kaynakca" : translit || marks(h.surface) > marks(as(best)) || TRANSLIT.test(best) ? "ayrinti" : options[0]!.full && longs.length > 1 ? "kisa" : undefined);
    findings.set(full, { key: h.key, from: full, options, count: 1, ...(doubt ? { doubt } : {}) });
  }
  return { works: new Set(hits.map((h) => h.key)).size, places: hits.length, findings: [...findings.values()], forms: [...forms.values()], right: [...fine.values()] };
}

/** Atıf yapılan kayıtlardan adı DİA'nın eser maddesinden farklı yazılmış olanlar. Kapaktaki ad esastır: yalnız bildirilir. */
export function recordTitles(records: readonly TitleRecord[], t: TitleIndex): { key: string; title: string; dia: string }[] {
  const out: { key: string; title: string; dia: string }[] = [];
  for (const r of records) {
    if (!r.cited) continue;
    const title = mainTitle(r.title);
    if (TRANSLIT.test(title)) continue;
    const dia = (t.works.get(phraseKey(plain(core(title)))) ?? []).filter((w) => w.source === "dia");
    if (dia.length && !dia.some((w) => fold(core(w.title)) === fold(core(title)))) out.push({ key: r.key, title, dia: dia[0]!.title });
  }
  return out;
}
