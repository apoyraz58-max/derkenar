/**
 * Yerleşik katalogdaki kayıtların bilim alanı (W3.01): kullanıcı isterse ilgilenmediği alanları gizler.
 *
 * Kayıtlarda konu bilgisi yoktur; alan derlemede çıkarılır (scripts/alan.ts) ve kayıt başına bir harf olarak
 * `<katalog>/alan.json` dosyasına yazılır. Alanı güvenle belirlenemeyen kayıt "-" alır ve hiç gizlenmez.
 * Bu bir tahmindir: künyeye, kayda ya da atıfa yazılmaz, yalnız sonuç listesini süzer.
 */
import { foldKey } from "./builtin.js";

export const FIELDS = {
  i: "İlahiyat ve din bilimleri",
  t: "Tarih, sanat tarihi, arkeoloji",
  e: "Dil, edebiyat, folklor",
  f: "Felsefe, psikoloji, sosyoloji",
  g: "Eğitim",
  h: "Hukuk ve siyaset",
  k: "İktisat ve işletme",
  s: "Tıp ve sağlık",
  m: "Fen, matematik, mühendislik",
  z: "Tarım, veterinerlik, çevre",
} as const;
export type Field = keyof typeof FIELDS;
export const UNKNOWN = "-";
export const FIELD_KEYS = Object.keys(FIELDS) as Field[];

/** "İlahiyat ve beşerî bilimler" hazır seçimi: bu alanlar gizlenir. */
export const NOT_HUMANITIES: readonly Field[] = ["s", "m", "z"];

/** Dergi ya da yayınevi adında alanı söyleyen sözler (foldKey yazımıyla, sözcük başından). */
const CUES: Record<Exclude<Field, "i">, RegExp> = {
  t: / (?:tarih(?!ce)|histor|arkeolo|archaeolo|archeolo|adalya|belleten |sanat tarih|art histor|muzecilik|eskicag|osmanli|ottoman|ataturk arastirma|vakiflar dergisi)/,
  e: / (?:edebiyat|literature|literary|dilbilim|linguisti|dil arastirma|turk dili|turkoloji|folklor|halk kultur|halkbilim|ceviribilim|translation|philolog|filoloji|language|dil ve edebiyat|milli folklor)/,
  f: / (?:felsefe|philosoph|psikoloj|psycholog|sosyoloj|sociolog|antropoloj|anthropolog)/,
  g: / (?:egitim|education|ogretim|teaching|ogretmen|teacher|pedagog|maarif|learning|instruction)/,
  h: / (?:hukuk|law|barolar|baro |adalet|yargi|siyasal|siyaset|political|politics|uluslararasi iliski|international relations|anayasa|mulkiye|kamu yonetimi)/,
  k: / (?:iktisa|ekonomi|econom|isletme|business|finans|finance|financial|muhasebe|accounting|vergi|maliye|bankacilik|banking|pazarlama|marketing|turizm|tourism|management|yonetim|sigorta|ticaret)/,
  s: / (?:tip |tibbi|tibbiye|medic|surg|cerrahi|hastane|hospital|saglik|health|hemsire|nurs|dent|dis hek|eczac|pharm|kardiyo|cardio|neuro|noro|onkolo|oncolo|pediatr|psikiyatr|psychiatr|oftalmo|ophthalm|retina|gastro|hepato|hemato|haemato|orthop|ortoped|travma|trauma|uroloj|urolog|radyolo|radiolo|anest|anaest|dermato|allerg|alerji|immuno|enfeksiyon|infecti|mikrobiyol|microbiol|jinekol|gynec|gynaec|obstet|perinat|tuberkul|toraks|thorac|respirat|diabet|endokrin|endocrin|nefrol|nephrol|romatol|rheumat|klinik|clinic|patoloj|patholog|anatom|fizyoterapi|physiotherap|physical therap|rehabilit|beslenme|nutrition|diyetisyen|cancer|kanser|transplant|toxicol|epilep|algoloji|pain |sleep |uyku|stroke|vascular|laparo|endosk|geriatr|biyokimya|biochem|obesi|fertil|ureme|adli tip)/,
  m: / (?:muhendis|engineer|matemati|mathemat|fizik |physic(?:s|al scien)|kimya|chem|bilgisayar|computer|elektrik|elektron|electr|makine|machine|mekanik|mechan|malzeme|material|insaat|civil |structur|metalurji|metal|maden|mining|jeolo|geolo|earth|yerbilim|jeofizik|geophys|energy|enerji|teknoloj|technolog|algebra|statisti|istatisti|astronom|nuclear|nanotech|robot|uzay|havacilik|aviation|aerospace|polimer|polymer|tekstil|textile|mimarlik|architect|fen bilim|natural and applied|science and tech|yazilim|software|informat|bilisim|harita|geomat|geodes|cement|cimento|deniz bilim|biyolo|biolog|botan|zoolo|genetik|genetic)/,
  z: / (?:ziraat|tarim|agric|veterin|hayvan|animal|orman|forest|gida|food|su urunleri|fisher|aquat|bahce|horticult|bitki|plant|toprak|soil|bagcilik|tavukcul|poultry|cevre|environment|ecolog|ekoloji|entomol|aricilik|bee )/,
};

/** Adı tek bir alanı gösteren dergi ya da yayınevi; birden çok alanı andıran ("Tıp Eğitimi") ya da hiç andırmayan için null. */
export function fieldOfVenue(venue: string): Field | null {
  const v = ` ${foldKey(venue)} `;
  const hits = (Object.keys(CUES) as Exclude<Field, "i">[]).filter((f) => CUES[f].test(v));
  return hits.length === 1 ? hits[0]! : null;
}

/** Bir kataloğun alan dizisi: `f` içinde kayıt numarasına göre bir harf. */
export interface FieldMap {
  count: number;
  f: string;
}

/** Gizlenecek mi: yalnız alanı bilinen ve gizli alanlardan biri olan kayıt. */
export const hiddenBy = (map: FieldMap, hidden: ReadonlySet<string>) => (id: number): boolean => hidden.has(map.f[id] ?? UNKNOWN);

/** Saklanan seçim ("smz") → geçerli alanlar. */
export const readHidden = (s: string | null | undefined): Set<Field> => new Set(FIELD_KEYS.filter((k) => (s ?? "").includes(k)));
