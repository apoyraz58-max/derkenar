/**
 * Künye Komut (W2.01): one input for the pane's main work, opened from the keyboard.
 *
 * What is typed is read here, without Word and without the DOM, so that it can be tested:
 *   "tahrir 1/45"   a work and its place: cite it
 *   "45", "2/45"    a new place for the last cited work (dipnot hafızası, W2.02)
 *   "@ibn humam"    a person (Vefeyât)
 *   "#istihsan"     academic notes (fiş): not built yet, shown as unavailable
 *   "?umum sigalari" bibliographic search (library and catalogs), nothing is cited
 *   "!denetle"      checks
 *   ">kaynakca"     document commands
 *   "+fis", "+gorev" new things
 *
 * Commands of modules not yet built are listed with the reason and cannot be run.
 */
import { loosen, searchFold } from "./search.js";

export { arabicFold } from "./search.js";

export type KomutPrefix = "" | "@" | "#" | "?" | "!" | ">" | "+";

export const PREFIX_HELP: readonly (readonly [Exclude<KomutPrefix, "">, string])[] = [
  [">", "komutlar (kaynakça, güncelle, pusula …)"],
  ["!", "denetim"],
  ["+", "yeni: görev, kaynak, kısayol"],
  ["?", "bibliyografik arama (kütüphane ve kataloglar)"],
  ["@", "şahıs (Vefeyât)"],
  ["#", "akademik fişler (henüz yok)"],
];

export function parseInput(raw: string): { prefix: KomutPrefix; text: string } {
  const t = raw.trimStart();
  const p = t[0];
  if (p && "@#?!>+".includes(p)) return { prefix: p as KomutPrefix, text: t.slice(1).trim() };
  return { prefix: "", text: t.trim() };
}

/**
 * A place alone: "45", "1/45", "s. 45", "vr. 12b", "45-47". Read as a new place for the
 * last cited work. A four-digit number alone is a place here too (the user also sees the
 * works it finds as a year).
 */
export function placeOnly(text: string): { volume?: string; locator: string; label?: string } | null {
  const m = /^(s\.|ss\.|sayfa|vr\.|varak)?\s*(?:(\d{1,3})\/)?(\d{1,4}[ab]?(?:-\d{1,4}[ab]?)?)$/i.exec(text.trim());
  if (!m) return null;
  const folio = /^v/i.test(m[1] ?? "");
  return { ...(m[2] ? { volume: m[2] } : {}), locator: m[3]!, ...(folio ? { label: "folio" } : {}) };
}

export type KomutGroup = ">" | "!" | "+" | "#";

export interface KomutDef {
  readonly id: string;
  readonly prefix: KomutGroup;
  readonly title: string;
  /** More words it is found by (folded at match time). */
  readonly words?: string;
  /** Why it cannot run yet; absent when it can. */
  readonly unavailable?: string;
}

const NOT_YET_FIS = "Akademik fiş modülü henüz geliştirilmedi; modül tamamlanınca açılacak.";

/** Every command the palette knows. The pane gives each id its action. */
export const KOMUTLAR: readonly KomutDef[] = [
  { id: "kaynakca", prefix: ">", title: "Kaynakçayı ekle / güncelle", words: "kaynakca bibliyografya bibliography" },
  { id: "guncelle", prefix: ">", title: "Nihai denetim: bütün atıfları güncelle", words: "guncelle yenile refresh" },
  { id: "kisaltmalar", prefix: ">", title: "Kısaltmalar listesi ekle / güncelle", words: "kisaltma abbreviations" },
  { id: "kaynakca-duzenle", prefix: ">", title: "Kaynakçayı düzenle (eser çıkar, atıfsız eser ekle)", words: "kaynakca disla ekle" },
  { id: "pusula", prefix: ">", title: "Atıf pusulası: eserlerin bu belgedeki kullanımı", words: "pusula harita kullanim eser" },
  { id: "onceki", prefix: ">", title: "Önceki dipnottaki kaynağı sepete al", words: "onceki dipnot son kaynak" },
  { id: "ic-gonderme", prefix: ">", title: "İç gönderme ekle (bölüm, dipnot, tablo, şekil, sayfa)", words: "ic gonderme capraz basvuru bk yukarida" },
  { id: "ic-guncelle", prefix: ">", title: "İç göndermeleri güncelle ve doğrula", words: "ic gonderme guncelle dogrula" },
  { id: "gorevler", prefix: ">", title: "Kaynaklandırma görevleri", words: "gorev yapilacak" },
  { id: "kutuphane", prefix: ">", title: "Kütüphaneyi aç", words: "kutuphane library" },
  { id: "tercihler", prefix: ">", title: "Belge tercihleri ve stil", words: "stil tercih ayar" },
  { id: "dergi", prefix: ">", title: "Dergi şablonuna uydur", words: "dergi sablon makale yazim kurallari format" },
  { id: "duz-metin", prefix: ">", title: "Düz metne çevir (teslim kopyası)", words: "teslim duz metin unlink" },
  { id: "denetle", prefix: "!", title: "Belgeyi denetle (İSNAD)", words: "denetle kontrol" },
  { id: "denetle-atif", prefix: "!", title: "İmleçteki atıfın eserlerini denetle", words: "denetle dipnot atif imlec" },
  { id: "denetle-ic", prefix: "!", title: "İç göndermeleri doğrula", words: "denetle ic gonderme" },
  { id: "denetle-gorev", prefix: "!", title: "Açık görevleri raporla", words: "denetle gorev teslim rapor" },
  { id: "yeni-kaynak", prefix: "+", title: "Yeni kaynak", words: "kaynak eser kayit" },
  { id: "yeni-gorev", prefix: "+", title: "Görev ekle (imlecin olduğu yere)", words: "gorev" },
  { id: "kisayol", prefix: "+", title: "Sepetteki esere kısayol ver", words: "kisayol alias" },
  { id: "favori", prefix: "+", title: "Sepetteki eseri belgenin favorilerine ekle / çıkar", words: "favori yildiz" },
  { id: "fis", prefix: "+", title: "Yeni akademik fiş", words: "fis not", unavailable: NOT_YET_FIS },
  { id: "fis-ara", prefix: "#", title: "Akademik fişlerde ara", words: "fis", unavailable: NOT_YET_FIS },
];

/** Folding for matching: Turkish and transliteration marks and Arabic letter forms (fold). */
export const matchKey = searchFold;


/**
 * How well a command matches (null: not at all). Every typed word must begin a word of the title
 * or of its extra words; an exact word scores more. A looser try (doubled letters) scores less.
 */
export function commandScore(def: KomutDef, query: string): number | null {
  const words = matchKey(query).split(" ").filter(Boolean);
  if (!words.length) return 0;
  const hay = matchKey(`${def.title} ${def.words ?? ""}`).split(/[\s-]+/).filter(Boolean);
  const score = (hayWords: string[], qWords: string[]) => {
    let s = 0;
    for (const w of qWords) {
      if (hayWords.includes(w)) s += 3;
      else if (hayWords.some((h) => h.startsWith(w))) s += 2;
      else return null;
    }
    return s;
  };
  return score(hay, words) ?? (score(hay.map(loosen), words.map(loosen)) !== null ? 1 : null);
}

/**
 * The commands of a prefix (">" also lists "!" and "+": all commands), best match first; among
 * equals the user's favorites, then the recent ones, then the list order.
 */
export function rankCommands(prefix: KomutPrefix, query: string, recent: readonly string[] = [], favorites: readonly string[] = []): KomutDef[] {
  const pool = KOMUTLAR.filter((d) => (prefix === ">" || prefix === "" ? true : d.prefix === prefix));
  const scored = pool.map((d, i) => ({ d, i, s: commandScore(d, query) })).filter((x) => x.s !== null) as { d: KomutDef; i: number; s: number }[];
  const fav = (id: string) => (favorites.includes(id) ? 0 : 1);
  const rec = (id: string) => {
    const r = recent.indexOf(id);
    return r < 0 ? recent.length + 1 : r;
  };
  return scored.sort((a, b) => b.s - a.s || fav(a.d.id) - fav(b.d.id) || rec(a.d.id) - rec(b.d.id) || a.i - b.i).map((x) => x.d);
}

/** Recent commands: the newest first, each once, at most ten. */
export function rememberCommand(recent: readonly string[], id: string): string[] {
  return [id, ...recent.filter((x) => x !== id)].slice(0, 10);
}

export function toggleFavorite(favorites: readonly string[], id: string): string[] {
  return favorites.includes(id) ? favorites.filter((x) => x !== id) : [...favorites, id];
}
