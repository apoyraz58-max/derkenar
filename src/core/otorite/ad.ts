/**
 * Alfabeler ve yazım standartları arası ad eşleştirme (İş paketi 11H).
 *
 * DİA ("Ebû Hâmid el-Gazzâlî"), EI3 ("Abū Ḥāmid al-Ghazālī"), IJMES ("Abu Hamid al-Ghazali")
 * ve Arapça ("أبو حامد الغزالي") yazımları ünsüz iskeletine indirgenir: harf-i tarif ve ünlüler
 * düşer, çift harf teke iner, transkripsiyon ikilileri (gh, kh, sh, dh, th) tek ünsüze çevrilir.
 * İskelet yalnız aday bulmak içindir: çok sayıda farklı şahıs aynı iskeleti taşıyabilir; karar
 * `teshis.ts`'deki kurallarla ve gerekirse kullanıcı onayıyla verilir.
 */
import { normalize } from "../../../vefeyat/src/core/normalize.js";

/** Arapça yazımı karşılaştırma için katlar: hareke, tatvil, elif/ye/te-i merbûta biçimleri. */
export function foldArabic(s: string): string {
  return s
    .normalize("NFC")
    .replace(/[ً-ٰٟۖ-ۭـ]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/\s+/g, " ")
    .trim();
}

const AR: Record<string, string> = {
  ب: "b", ت: "t", ث: "s", ج: "c", ح: "h", خ: "h", د: "d", ذ: "z", ر: "r", ز: "z", س: "s", ش: "s", ص: "s", ض: "z", ط: "t", ظ: "z",
  غ: "g", ف: "f", ق: "k", ك: "k", ل: "l", م: "m", ن: "n", ه: "h", پ: "p", چ: "c", گ: "g", ژ: "j",
};
const ARTICLE = /^(?:el|al|ul|il|es|as|us|en|an|un|et|at|ut|ed|ad|ud|er|ar|ur|ez|az|uz)$/;

function latinSkeleton(word: string): string {
  let w = normalize(word).replace(/ /g, "");
  w = w.replace(/gh/g, "g").replace(/kh/g, "h").replace(/sh/g, "s").replace(/dh/g, "z").replace(/th/g, "s").replace(/ch/g, "c").replace(/zh/g, "j");
  w = w.replace(/q/g, "k").replace(/j/g, "c").replace(/x/g, "h").replace(/[aeiouwy]/g, "");
  return w.replace(/(.)\1+/g, "$1");
}

function arabicSkeleton(word: string): string {
  let w = foldArabic(word);
  if (w.startsWith("ال") && w.length > 3) w = w.slice(2);
  let out = "";
  for (const ch of w) out += AR[ch] ?? "";
  return out.replace(/(.)\1+/g, "$1");
}

/** Ad anahtarı: Arapça yazım katlanır, Latin yazım Vefeyât'ın `normalize`'ıyla. */
export function nameKey(s: string): string {
  return /[\u0600-\u06FF]/.test(s) ? foldArabic(s) : normalize(s);
}

/** Bir adın ünsüz iskeleti ("gzl", "bhmd gzl"). Boş kalan sözcükler atlanır. */
export function skeleton(name: string): string {
  const arabic = /[؀-ۿ]/.test(name);
  const words = name.replace(/[-‐‑’'ʿʾ`´]/g, " ").split(/\s+/).filter(Boolean);
  const parts: string[] = [];
  for (const raw of words) {
    if (arabic) {
      const s = arabicSkeleton(raw);
      if (s) parts.push(s);
      continue;
    }
    if (ARTICLE.test(normalize(raw))) continue;
    const s = latinSkeleton(raw);
    if (s) parts.push(s);
  }
  return parts.join(" ");
}

/** İki yazım aynı ada işaret edebilir mi (aday düzeyinde). */
export const sameSkeleton = (a: string, b: string): boolean => {
  const x = skeleton(a), y = skeleton(b);
  return x.length >= 2 && x === y;
};
