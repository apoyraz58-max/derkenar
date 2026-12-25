/**
 * Aynı dipnottaki iki kaynağın arasındaki işaret: nokta mı, noktalı virgül mü (W2.06).
 *
 * İSNAD kaynakları noktalı virgülle ayırır. Ön ek yeni bir cümle açıyorsa ("Ayrıca bk.", "Geniş bilgi
 * için bk.") önüne nokta gelir ve büyük harfle başlar; ön ek önceki kaynağın sözünü sürdürüyorsa
 * ("nakleden", "Bk. A; ayrıca bk. B") noktalı virgül kalır. Bu ayrım Künye'nin kuralıdır; İSNAD
 * kılavuzunda ayrıca yazılı değildir, bu yüzden kullanıcı her kaynakta kendisi de seçebilir.
 */
import type { CiteRef } from "./types.js";

export type Joiner = "." | ";";

/** Okuru başka kaynağa gönderen söz, ön ekin sonunda: "bk.", "ayrıca bk.", "krş.", "see also". */
const POINTS = /(?:^|\s)(?:bk|bkz|bakınız|bakılabilir|krş|karş|karşılaştır(?:ınız|ın)?|see|see also|cf|compare|vgl|siehe|انظر|ينظر|راجع|قارن)\.?\s*[:,]?$/iu;
/** Önceki kaynağa bağlı söz: aktarma zinciri ya da bağlaç. */
const CONTINUES = /^(?:nakleden|naklen|aktaran|akt\.|zikreden|alıntılayan|quoted in|cited in|qtd\. in|ve|veya|yahut|ya da|ile|and|or)(?![\p{L}])|(?:^|\s)(?:naklen|nakleden|aktaran)\s*[:,]?$/iu;
/** Ön ekin sonundaki "a.mlf." müellif adının yerini tutar; ön ekin sözü değildir: "bk. a.mlf.,". */
const SAME_AUTHOR = /(?:^|\s+)(?:a\.\s?mlf\.?|aynı müellif|id\.)\s*,?\s*$/iu;

/** Ön ek, sonundaki "a.mlf." olmadan. `same`: kullanıcı ya da Künye onu yazmış. */
export function splitSameAuthor(prefix: string | undefined): { words: string; same: boolean } {
  const p = prefix?.trim() ?? "";
  return { words: p.replace(SAME_AUTHOR, ""), same: SAME_AUTHOR.test(p) };
}

/** Cümle başında büyük harfle yazılabilen olağan sözler; bunların dışındaki büyük harfli söz bir ad sayılır. */
const ORDINARY = /^(?:Bu|Şu|Daha|Geniş|Ayrıca|Yine|Özellikle|Bk|Bkz|Bakınız|Krş|Karş|Karşılaştırınız|Mesela|Meselâ|Örnek|Örneğin|Nakleden|Naklen|Aktaran|Akt|Benzer|Konu|Konuyla|Bilgi|Detaylı|Ayrıntılı|Farklı|Aksi|İlgili|See|Cf|For|Compare|Vgl|Quoted|Cited|Also)$/u;

/** Ön ekte başka bir kişinin adı geçiyor olabilir ("Kara’nın eleştirisi için bk."): "a.mlf." onu gösterir sanılırdı. */
export function mayNameSomeone(words: string): boolean {
  return words.split(/[\s.,:;()]+/u).some((w) => startsCapital(w) && !ORDINARY.test(w));
}

/** Gönderme sözünün önünde tek başına cümle kurmayan sözler: "ayrıca bk.". */
const LIGHT = /^(?:ayrıca|yine|bir de|keza|özellikle|also|especially)$/iu;

const startsCapital = (s: string): boolean => /^\p{Lu}/u.test(s);

/** `led`: bu cümlede önceki bir kaynak zaten bir gönderme sözüyle ("Bk.") anılmış. */
function automatic(prefix: string, led: boolean): Joiner {
  if (CONTINUES.test(prefix)) return startsCapital(prefix) && CONTINUES.test(prefix.split(/\s/)[0]!) ? "." : ";";
  // Kullanıcı büyük harfle yazmışsa cümle başıdır.
  if (startsCapital(prefix)) return ".";
  const pointing = POINTS.exec(prefix);
  if (pointing) {
    const before = prefix.slice(0, pointing.index).trim();
    // "geniş bilgi için bk." kendi başına bir cümledir; yalın "bk.", "ayrıca bk." önceki "Bk."yi sürdürür.
    return before && !LIGHT.test(before) ? "." : led ? ";" : ".";
  }
  // "bu görüşün eleştirisi:", "farklı bir değerlendirme için": yazarın kendi cümlesi. "ayrıca", "benzer şekilde": bağlayıcı.
  return /:$/.test(prefix) || /(?:^|\s)(?:için|for)$/iu.test(prefix) || prefix.split(/\s+/).length >= 3 ? "." : ";";
}

/** Her kaynağın önündeki işaret; ilkinde anlamı yoktur. `before` alanı olmayan (eski) atıflar noktalı virgüllüdür. */
export function joiners(refs: readonly CiteRef[]): Joiner[] {
  let led = false;
  return refs.map((r, i) => {
    const prefix = splitSameAuthor(r.prefix).words;
    const chosen = r.before;
    const j: Joiner = i === 0 || !r.prefix?.trim() || !chosen ? ";" : chosen !== "auto" ? chosen : prefix ? automatic(prefix, led) : ";";
    if (j === ".") led = false;
    if (POINTS.test(prefix)) led = true;
    return j;
  });
}

/** Ön ekin başına konan im: biçimleyicinin yazdığı ayıracın yerini gösterir, çıktıda kalmaz. */
export const SENTENCE = "\uE0F1";

/** İmli yerlerde "; " → ". "; önceki kaynak zaten noktayla bitiyorsa ("45 vd.") ikinci nokta konmaz. */
export function writeJoiners(html: string): string {
  if (!html.includes(SENTENCE)) return html;
  return html
    .replace(new RegExp(`([.!?…]?)((?:</[^>]+>|”)*)[;,]?(?:\\s|&#160;)*((?:<[^/][^>]*>)*)${SENTENCE}`, "gu"), (_, end: string, close: string, open: string, at: number) =>
      at === 0 && !end && !close ? open : `${end}${close}${end && !close.includes("”") ? "" : "."} ${open}`)
    .split(SENTENCE).join("");
}
