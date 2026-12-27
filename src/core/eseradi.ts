/**
 * Kitap adları denetimi (W3.07): metinde geçen eser adları, belgede atıf yapılan kayıtlardaki, kütüphanedeki
 * ve DİA'nın eser maddelerindeki yazılışla karşılaştırılır (Keşfüz-zunun → Keşfü’z-Zunûn).
 * Yalnız bu üç yerden birinde bulunan ad tanınır; bilinmeyen ad için öneri üretilmez.
 */
import type { DiaEntry } from "./builtin.js";
import { QUOTED, type Term, type TermIndex, phraseHits, phraseKey } from "./istilah.js";

export type TitleSource = "atif" | "kutuphane" | "dia";

/** Kütüphaneden bir kayıt: adı ve belgede atıf yapılıp yapılmadığı. */
export interface TitleRecord {
  readonly key: string;
  readonly title: string;
  /** Kısa başlık: metinde çoğu zaman bu geçer. */
  readonly short?: string;
  readonly cited: boolean;
}

interface Work {
  readonly title: string;
  readonly source: TitleSource;
}

export interface TitleIndex {
  readonly index: TermIndex;
  /** Harf-i tarifsiz adın anahtarı → bilinen yazılışlar; atıf yapılan kayıt önce, DİA sonra. */
  readonly works: Map<string, Work[]>;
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

/** Kayıttaki adın aranan bölümü: iki noktadan önceki ana başlık. */
const mainTitle = (t: string): string => t.split(/\s*[:;]\s+|\.\s+/)[0]!.trim();

export function buildTitles(dia: readonly DiaEntry[], records: readonly TitleRecord[]): TitleIndex {
  const works = new Map<string, Work[]>();
  const phrases = new Map<string, Term>();
  const add = (raw: string, source: TitleSource) => {
    const title = raw.normalize("NFC").replace(/\s+/g, " ").trim();
    const key = phraseKey(plain(core(title)));
    // Çok kısa ya da on dört kelimeden uzun ad metinde güvenle aranamaz.
    if (key.length < 3 || NOT_TITLE.has(key) || title.split(/[\s-]+/).length > MAX_WORDS) return;
    const l = works.get(key) ?? [];
    if (!l.some((w) => w.title === title)) l.push({ title, source });
    works.set(key, l);
    // Eksi kimlik: tek kelimelik ad da aranır.
    if (!phrases.has(key)) phrases.set(key, { id: -1 - phrases.size, title: core(title), definition: "", disciplines: [], seeAlso: [], source: {}, basis: "madde" });
  };
  for (const cited of [true, false]) {
    for (const r of records) {
      if (r.cited !== cited) continue;
      for (const title of [mainTitle(r.title), r.short]) if (title) add(title, cited ? "atif" : "kutuphane");
    }
  }
  for (const e of dia) if (isWorkEntry(e)) add(bareTitle(e.t), "dia");
  return { index: { terms: new Map(), dropped: new Map(), spellings: new Map(), titles: new Map(), phrases }, works };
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

/** Bilinen ad, metindeki büyük-küçük harf düzeni ve kesme işaretinin biçimiyle. */
function dressed(surface: string, title: string): string {
  let out: string;
  const letters = surface.replace(/[^\p{L}]/gu, "");
  if (letters.length > 3 && letters === letters.toLocaleUpperCase("tr")) out = title.toLocaleUpperCase("tr");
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

export type TitleDoubt = "soz" | "ad" | "ayrinti" | "kaynakca" | "tirnak";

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
const NOT_NAME = /(?:^|[^\p{L}])(?:Bu|Şu|Burada|Orada|Şurada|Nitekim|Ayrıca|Örneğin|Meselâ|Mesela|Yine|Ancak|Fakat|Ama|Ve|Bk|Bkz|Önce|Sonra|Böylece|Böylelikle|Zira|Zirâ|Çünkü|Hem|Hatta|Hattâ|Keza|Kezâ|Aynı|Bir|Bizzat|Özellikle|Bilhassa|Daha|Eğer|Dolayısıyla|Hanefîler|Şâfiîler|Müellif|Müellifin|Yazar|Eserin)\s$/u;
const STARTS = /(?:^|[.!?:;\r\n…]\s*["“«(]?)$/u;
/** Arapça ya da Farsça kuruluşlu ad sıradan bir Türkçe söz öbeğiyle karışmaz. */
const CONSTRUCT = /[’'](?:[lrstdnzş]|ṣ|ṭ|ẓ|ż)[-‐‑]|-[ıiuü]\s|[-‐‑]y[ıiuü]\s|nâme$/iu;

export function titleHits(text: string, t: TitleIndex): TitleHit[] {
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
    const cue = CUE_BEFORE.test(lead) || CUE_AFTER.test(after);
    let doubt: TitleDoubt | undefined;
    if (single && !art) {
      // "Burhan", "Tarif": tek kelime ancak kitap olduğu belli yerde, yine de işaretsiz.
      if (!up || key.length < 4 || !(cue || (works[0]!.source === "atif" && !STARTS.test(lead)))) continue;
      doubt = "soz";
    } else if (single) {
      if (!cue && NAME_BEFORE.test(lead) && !NOT_NAME.test(lead)) doubt = "ad";
    } else if (!works.some((w) => CONSTRUCT.test(w.title))) {
      if (!up) continue;
      if (!cue) doubt = "soz";
    }
    out.push({ key, surface, rest, at, article: Boolean(art), single, longer: GOES_ON.test(after), ...(doubt ? { doubt } : {}) });
  }
  return out;
}

export interface TitleOption {
  /** Yazılacak biçim, metindeki ekiyle. */
  text: string;
  source: TitleSource;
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
}

/** `text`: Künye'nin yazdığı atıf ve kaynakça örtülmüş hâliyle (`ownTextMask`). */
export function checkTitles(text: string, t: TitleIndex, kept: readonly string[] = []): TitleReport {
  const skip = new Set(kept);
  const hits = titleHits(text, t).filter((h) => !skip.has(h.key));
  const quotes = [...text.matchAll(QUOTED)].map((m) => [m.index, m.index + m[0].length] as const);
  let q = 0;
  const findings = new Map<string, TitleFinding>();
  const forms = new Map<string, TitleForm>();
  for (const h of hits) {
    while (q < quotes.length && quotes[q]![1] <= h.at) q++;
    const span = q < quotes.length && quotes[q]![0] <= h.at ? quotes[q]! : null;
    // Tırnak içinde yalnız eserin adı varsa alıntı değildir.
    const quoted = span !== null && span[1] - span[0] > h.surface.length + h.rest.length + 4;
    const full = h.surface + h.rest;
    if (!h.longer && (!h.single || h.article)) {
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
    const known = t.works.get(h.key)!;
    const cited = known.filter((w) => w.source === "atif");
    const as = (w: Work) => (h.article ? w.title : core(w.title));
    const same = (w: Work) => fold(h.article ? as(w) : core(as(w))) === fold(h.surface) || (h.article && !ARTICLE.test(w.title) && fold(w.title) === fold(core(h.surface)));
    if ((cited.length ? cited : known).some(same)) continue;
    // Çeviri yazılı ad, çeviri yazısız kayda uydurulmaz.
    if (TRANSLIT.test(h.surface) && !known.some((w) => TRANSLIT.test(w.title))) continue;
    const article = h.article ? h.surface.slice(0, h.surface.length - core(h.surface).length) : "";
    const tail = h.rest && !/^[’'‘]/.test(h.rest) ? `’${h.rest}` : h.rest;
    const options: TitleOption[] = [];
    for (const w of known) {
      const title = h.article && !ARTICLE.test(w.title) ? article + w.title : as(w);
      const to = dressed(h.surface, title) + tail;
      if (to !== full && !options.some((o) => fold(o.text) === fold(to)) && fold(title) !== fold(h.surface)) options.push({ text: to, source: w.source });
    }
    if (!options.length) continue;
    const best = known[0]!.title;
    const doubt: TitleDoubt | undefined = quoted ? "tirnak" : h.doubt ?? (known.some((w) => w.source !== "atif" && same(w)) ? "kaynakca" : marks(h.surface) > marks(as(known[0]!)) || TRANSLIT.test(best) ? "ayrinti" : undefined);
    findings.set(full, { key: h.key, from: full, options, count: 1, ...(doubt ? { doubt } : {}) });
  }
  return { works: new Set(hits.map((h) => h.key)).size, places: hits.length, findings: [...findings.values()], forms: [...forms.values()] };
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
