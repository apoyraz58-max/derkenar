/**
 * Alfabeler ve yazım standartları arası ad arama (İş paketi 11H.2, 11H.3).
 *
 * Yalnız arama ve aday gösterme içindir: hiçbir eşleşme kaydı birleştirmez, kimlik ya da anahtar
 * üretmez, belgedeki adı değiştirmez. Özgün yazım hep korunur; buradaki anahtarlar yardımcıdır.
 *
 * Üç düzey:
 *  - "tam": hareke, harf işaretleri ve büyük/küçük harf dışında aynı yazım
 *    ("Gazzâlî" ~ "gazzali", "الغزالي" ~ "الْغَزَالِيّ", Farsça "غزالی" ~ "غزالي").
 *  - "yazim": aynı alfabede transkripsiyon farkı: harf-i tarif, ibn/bin/b., Ebû/Abū, çift harf,
 *    gh/kh/sh, e/a ve o/u farkı ("Ghazali" ~ "Gazzâlî", "İbn Teymiyye" ~ "Ibn Taymiyya").
 *  - "iskelet": Arap harfli yazımla Latin harfli yazım arasında ünsüz iskeleti
 *    ("أبو حامد الغزالي" ~ "Abū Ḥāmid al-Ghazālī"). Çok sayıda farklı şahıs aynı iskeleti
 *    taşıyabilir; bu düzey yalnız alfabeler farklıyken ve "aday" etiketiyle kullanılır.
 */
import { normalize } from "../../../vefeyat/src/core/normalize.js";
import { foldArabic, skeleton } from "./ad.js";

export type MatchLevel = "tam" | "yazim" | "iskelet";
export const MATCH_LABEL: Record<MatchLevel, string> = {
  tam: "aynı yazım",
  yazim: "yazım farkıyla",
  iskelet: "Arap/Latin harfli iskelet eşleşmesi · aday, doğrulayın",
};

const ARABIC = /[؀-ۿݐ-ݿﭐ-﷿ﹰ-﻿]/;
/** Yön ve birleştirme denetim karakterleri (RLM, LRM, ALM, yön gömmeleri, ZWJ/ZWNJ). */
const CONTROLS = /[​-‏؜‪-‮⁦-⁩﻿]/g;

/** Harfe eklenen işaretler: hareke, şedde, Kur'an işaretleri, tatvil, yön ve birleştirme denetimleri. */
const MARK = /[\u064B-\u065F\u0670\u06D6-\u06ED\u0640\u200b-\u200f\u061c\u202a-\u202e\u2066-\u2069\ufeff]/;
const LETTER = /[\u0621-\u063A\u0641-\u064A\u0671-\u06D3\u06FA-\u06FC\uFB50-\uFDFF\uFE70-\uFEFC]/;

const CONTROLS_ONE = /[\u200b-\u200f\u061c\u202a-\u202e\u2066-\u2069\ufeff]/;

export const isArabicScript = (s: string): boolean => ARABIC.test(s);

/** Arap harfli metni katlar: `foldArabic` + Farsça harfler ve yön işaretleri. */
export function foldScript(s: string): string {
  return foldArabic(
    s.normalize("NFKC")
      .replace(CONTROLS, "")
      .replace(/[کڪ]/g, "ك")
      .replace(/[یۍې]/g, "ي")
      .replace(/[ۀە]/g, "ه")
      .replace(/[؟،؛«»٪]/g, " "),
  );
}

/** Kendi başına sözcükken harf-i tarif sayılan biçimler (güneş harfleri dahil, ünsüzler katlanmış). */
const ARTICLES = new Set(["el", "al", "ul", "il", "es", "as", "us", "is", "en", "an", "un", "et", "at", "ut", "ed", "ad", "ud", "er", "ar", "ur", "ez", "az", "uz"]);
const IBN = new Set(["ibn", "bin", "b", "bn", "ibni", "bint", "bnt", "ibnu", "ibne"]);

function foldLatinWord(w: string): string {
  let x = w.replace(/gh/g, "g").replace(/kh/g, "h").replace(/sh/g, "s").replace(/th/g, "s").replace(/dh/g, "z").replace(/ch/g, "c").replace(/zh/g, "j");
  x = x.replace(/q/g, "k").replace(/j/g, "c").replace(/x/g, "h").replace(/w/g, "v").replace(/e/g, "a").replace(/o/g, "u").replace(/y/g, "y");
  return x.replace(/(.)\1+/g, "$1");
}

/** Latin harfli yazımın transkripsiyondan bağımsız anahtarı ("abu hamid gazali"). */
export function spellingKey(name: string): string {
  const words = normalize(name.replace(/[ʿʾʼʻ`´'’‘]/g, "")).split(" ").filter(Boolean);
  const out: string[] = [];
  words.forEach((raw, i) => {
    const w = foldLatinWord(raw);
    // Harf-i tarif yalnız ardından ad geliyorsa düşer ("el-Âs"taki "Âs" ad olarak kalır).
    if (i < words.length - 1 && ARTICLES.has(w)) return;
    if (IBN.has(raw) || IBN.has(w)) { out.push(raw.startsWith("bint") || raw === "bnt" ? "bint" : "b"); return; }
    if (w) out.push(w);
  });
  return out.join(" ");
}

/** Sözcük içi ünlüleri düşürür, ilk harf kalır ("bakir" → "bkr", "bakr" → "bkr"). */
const consonants = (w: string) => w[0]! + w.slice(1).replace(/[aeiuy]/g, "");

/**
 * Kelime sınırında içerme: sorgu sözcükleri addaki ardışık sözcüklere uyar (sonuncusu başlangıç
 * olarak). Çok sözcüklü sorguda bir sözcük, yalnız ünlü farkıyla da uyabilir (Türkçedeki araya
 * giren ünlü: "Bekir" ~ "Bakr"); ama en az bir sözcük aynen uymalıdır.
 */
function containsWords(hay: string, needle: string): boolean {
  if (!needle) return false;
  const h = hay.split(" "), n = needle.split(" ");
  for (let i = 0; i + n.length <= h.length; i++) {
    let exact = 0;
    const ok = n.every((w, j) => {
      const x = h[i + j]!;
      if (x === w || (j === n.length - 1 && x.startsWith(w))) { exact++; return true; }
      return n.length > 1 && w.length >= 3 && consonants(x) === consonants(w);
    });
    if (ok && exact) return true;
  }
  return false;
}

/** Arama için önceden hesaplanan yardımcı anahtarlar (özgün yazım değişmez). */
export interface NameKeys { value: string; arabic: boolean; plain: string; spelling: string; skel: string }

export function keysOf(value: string): NameKeys {
  const arabic = isArabicScript(value);
  return { value, arabic, plain: arabic ? foldScript(value) : normalize(value), spelling: arabic ? "" : spellingKey(value), skel: skeleton(arabic ? foldScript(value) : value) };
}

/** Sorgunun bir ada uyma düzeyi; uymuyorsa null. */
export function matchLevel(query: string | NameKeys, name: string | NameKeys): MatchLevel | null {
  const q = typeof query === "string" ? keysOf(query) : query;
  const n = typeof name === "string" ? keysOf(name) : name;
  if (!q.plain) return null;
  if (q.arabic === n.arabic && n.plain.includes(q.plain)) return "tam";
  if (!q.arabic && !n.arabic && q.spelling.length >= 3 && (containsWords(n.spelling, q.spelling) || n.spelling.replace(/ /g, "").includes(q.spelling.replace(/ /g, "")))) return "yazim";
  if (q.arabic !== n.arabic && q.skel.replace(/ /g, "").length >= 3) {
    if (containsWords(n.skel, q.skel) || n.skel.replace(/ /g, "") === q.skel.replace(/ /g, "")) return "iskelet";
  }
  return null;
}

const RANK: Record<MatchLevel, number> = { tam: 3, yazim: 2, iskelet: 1 };

/** Bir şahsın adlarından en iyi eşleşme. */
export function bestMatch(query: string | NameKeys, names: readonly (string | NameKeys)[]): { level: MatchLevel; name: string } | null {
  let best: { level: MatchLevel; name: string } | null = null;
  for (const n of names) {
    const level = matchLevel(query, n);
    if (level && (!best || RANK[level] > RANK[best.level])) best = { level, name: typeof n === "string" ? n : n.value };
    if (best?.level === "tam") break;
  }
  return best;
}

export const rankOf = (level: MatchLevel | null | undefined): number => (level ? RANK[level] : 0);

/**
 * Arap harfli metinde bir adın geçtiği yerler (11H.3 pilotu). Hareke, tatvil, yön işaretleri,
 * hemze/elif ve ye/elif maksûre biçimleri, Farsça harfler ve noktalama yok sayılır. Dönen
 * aralıklar ÖZGÜN metindeki konumlardır (Word aralığı için). Metin değiştirilmez.
 * Ad, önünde و/ف/ب/ل bitişik ekiyle de bulunur; başka harfe bitişikse sayılmaz.
 */
export function findArabicName(text: string, name: string): { start: number; end: number }[] {
  const target = foldScript(name).replace(/ /g, "");
  if (target.length < 2) return [];
  // Katlanmış harfler ve her birinin özgün metindeki konumu.
  const letters: string[] = [], at: number[] = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]!;
    if (MARK.test(ch)) continue; // hareke, şedde, tatvil, yön işareti: harfin parçası sayılır
    const f = LETTER.test(ch) ? foldScript(ch) : "";
    if (!f) { letters.push(" "); at.push(i); continue; } // boşluk, noktalama, Latin harf
    for (const x of f) { letters.push(x); at.push(i); }
  }
  const folded = letters.join("");
  const out: { start: number; end: number }[] = [];
  const words = foldScript(name).split(" ").filter(Boolean);
  // Sözcük arası boşluk tek boşluk ya da hiç (ابو حامد / ابوحامد değil: yalnız boşluk farkı).
  const pattern = words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(" +");
  const re = new RegExp(`(^|[ وفبل])(${pattern})(?= |$)`, "g");
  for (const m of folded.matchAll(re)) {
    const from = m.index! + m[1]!.length;
    if (m[1] && m[1] !== " ") {
      // Bitişik ek: ekten önce sözcük sınırı olmalı.
      const prev = folded[m.index! - 1];
      if (m.index! > 0 && prev !== " ") continue;
    }
    const to = from + m[2]!.length - 1;
    let end = at[to]! + 1;
    // Son harfin hareke ve şeddesi aralığa dahil.
    while (end < text.length && MARK.test(text[end]!) && !CONTROLS_ONE.test(text[end]!)) end++;
    out.push({ start: at[from]!, end });
  }
  return out;
}
