/**
 * Biyografik tarihler: hicrî/milâdî ifadeler kesinlik derecesiyle birlikte yıl aralığına
 * çevrilir (ADR-0006). Aralık her zaman milâdî yıllarladır; karşılaştırmalar (kronoloji
 * denetimi) aralıkla yapılır, tek bir yıla indirgenmez. Okunamayan ifade uydurulmaz:
 * `precision: "bilinmiyor"` döner ve aralık boş kalır.
 */

export type Precision = "yil" | "aralik" | "yaklasik" | "once" | "sonra" | "yuzyil" | "bilinmiyor";

export interface YearRange {
  min: number;
  max: number;
}

export interface DateValue {
  /** Kaynaktaki yazım ("505/1111", "y. 1100", "VI./XII. yüzyıl"). */
  text: string;
  precision: Precision;
  /** Milâdî yıl aralığı; bilinmiyorsa yok. */
  range?: YearRange;
  /** Hicrî aralık (kaynak hicrî verdiyse). */
  hijri?: YearRange;
  /** Kaynak "?" ile şüphe bildirdi. */
  doubtful?: boolean;
}

/** Takvimsiz yalın yılın milâdî sayıldığı alt sınır: bundan büyük hicrî yıl henüz yaşanmadı. */
export const LATEST_HIJRI = 1450;

/** "Yaklaşık" (y., civarı, ca.) için kabul edilen pay, yıl. */
export const CIRCA = 10;
/** "-den önce/sonra" için üst sınır payı: bir ömrün ötesine taşmaz. */
export const OPEN = 80;

/** Hicrî yılın kapsadığı milâdî yıllar (yaklaşık: 1 Muharrem 1 = 16 Temmuz 622). */
export function hijriToGregorian(h: number): YearRange {
  const start = 622.54 + (h - 1) * 0.970224;
  return { min: Math.floor(start), max: Math.floor(start + 0.970224) };
}

/** Milâdî yılı kapsayan hicrî yıllar. */
export function gregorianToHijri(g: number): YearRange {
  const a = Math.floor((g - 622.54) / 0.970224) + 1;
  const b = Math.floor((g + 1 - 622.54) / 0.970224) + 1;
  return { min: Math.max(1, a), max: Math.max(1, b) };
}

const ROMAN: Record<string, number> = { I: 1, V: 5, X: 10, L: 50, C: 100 };
function roman(s: string): number | null {
  if (!/^[IVXLC]+$/.test(s)) return null;
  let n = 0;
  for (let i = 0; i < s.length; i++) {
    const v = ROMAN[s[i]!]!, next = ROMAN[s[i + 1] ?? ""] ?? 0;
    n += v < next ? -v : v;
  }
  return n;
}
const num = (s: string): number | null => (/^\d+$/.test(s) ? Number(s) : roman(s.toUpperCase()));

const span = (a: YearRange, b: YearRange): YearRange => ({ min: Math.min(a.min, b.min), max: Math.max(a.max, b.max) });
function intersect(a: YearRange, b: YearRange): YearRange | null {
  const min = Math.max(a.min, b.min), max = Math.min(a.max, b.max);
  return min <= max ? { min, max } : null;
}

/** "505", "505-506" → hicrî ya da milâdî aralık. */
function yearsOf(s: string): YearRange | null {
  const m = /^(\d{1,4})(?:\s*[-–]\s*(\d{1,4}))?$/.exec(s.trim());
  if (!m) return null;
  const a = Number(m[1]);
  let b = m[2] ? Number(m[2]) : a;
  if (m[2] && m[2].length < m[1]!.length) b = Number(m[1]!.slice(0, m[1]!.length - m[2].length) + m[2]); // 1111-12
  return a <= b ? { min: a, max: b } : null;
}

/**
 * Bir tarih ifadesini okur. Tanınanlar: "505/1111", "(ö. 505/1111)", "505-506/1111-1112",
 * "h. 505", "m. 1111" (yalnız sayı: `bare` ile hangi takvim olduğu bildirilir), "y. 505/1111",
 * "505'ten sonra", "1111'den önce", "VI./XII. yüzyıl", "6./12. yy.", sonda "?" şüphe.
 */
export function parseDate(input: string, bare: "hicri" | "miladi" | null = null): DateValue {
  const text = input.trim();
  let t = text.replace(/^\(|\)$/g, "").trim();
  t = t.replace(/^(?:ö\.|öl\.|v\.|d\.|doğ\.|b\.)\s*/i, "").trim();
  const doubtful = /\?\s*\]?$/.test(t) || /\[\?\]/.test(t);
  t = t.replace(/\s*\[?\?\]?\s*$/, "").replace(/\[\?\]/g, "").trim();
  const out = (v: Omit<DateValue, "text">): DateValue => ({ text, ...v, ...(doubtful ? { doubtful: true } : {}) });
  if (!t) return out({ precision: "bilinmiyor" });

  // Yüzyıl: "VI./XII. yüzyıl", "6./12. yy.", "XII. yüzyıl" (milâdî), "VI. yüzyıl (h.)".
  const cent = /^([0-9IVXLC]+)\.?\s*(?:\/\s*([0-9IVXLC]+)\.?)?\s*(?:yüzyıl|yy\.?|asır)(?:\s*\((h|m)\.?\))?$/i.exec(t);
  if (cent) {
    const first = num(cent[1]!), second = cent[2] ? num(cent[2]) : null;
    if (first) {
      const toG = (c: number): YearRange => ({ min: (c - 1) * 100 + 1, max: c * 100 });
      if (second) {
        const h: YearRange = { min: (first - 1) * 100 + 1, max: first * 100 };
        const g = intersect(span(hijriToGregorian(h.min), hijriToGregorian(h.max)), toG(second)) ?? toG(second);
        return out({ precision: "yuzyil", range: g, hijri: h });
      }
      if (cent[3]?.toLowerCase() === "h") {
        const h: YearRange = { min: (first - 1) * 100 + 1, max: first * 100 };
        return out({ precision: "yuzyil", range: span(hijriToGregorian(h.min), hijriToGregorian(h.max)), hijri: h });
      }
      return out({ precision: "yuzyil", range: toG(first) });
    }
  }

  let precision: Precision = "yil";
  const circa = /^(?:y\.|yak\.|ca\.|c\.|yaklaşık|civarı)\s*/i;
  if (circa.test(t)) { precision = "yaklasik"; t = t.replace(circa, ""); }
  if (/\s*(?:civarı|civarında|sularında)$/i.test(t)) { precision = "yaklasik"; t = t.replace(/\s*(?:civarı|civarında|sularında)$/i, ""); }
  let open: "once" | "sonra" | null = null;
  const after = /\s*(?:['’]?(?:[dt][ae]n|[dt]an|[dt]en)\s+sonra|\s+sonrası)$/i, before = /\s*(?:['’]?(?:[dt][ae]n|[dt]an|[dt]en)\s+önce|\s+öncesi)$/i;
  if (after.test(t)) { open = "sonra"; t = t.replace(after, ""); } else if (before.test(t)) { open = "once"; t = t.replace(before, ""); }
  let cal: "hicri" | "miladi" | null = null;
  const calm = /^(h|m)\.\s*/i.exec(t);
  if (calm) { cal = calm[1]!.toLowerCase() === "h" ? "hicri" : "miladi"; t = t.slice(calm[0].length); }

  let range: YearRange | null = null, hijri: YearRange | undefined;
  const slash = t.split("/");
  if (slash.length === 2) {
    const h = yearsOf(slash[0]!), g = yearsOf(slash[1]!);
    if (!h || !g) return out({ precision: "bilinmiyor" });
    hijri = h;
    const fromH = span(hijriToGregorian(h.min), hijriToGregorian(h.max));
    range = intersect(fromH, g) ?? g; // kaynak ikisini verdiyse milâdî esas, çelişki aralığı daraltmaz
    if (h.min !== h.max || g.min !== g.max) precision = precision === "yil" ? "aralik" : precision;
  } else if (slash.length === 1) {
    const y = yearsOf(t);
    // Takvim yazılmamışsa: bugünden ileri bir hicrî yıl olamaz (h. 1450 ≈ 2028), daha büyük yıl milâdîdir.
    const which = cal ?? bare ?? (y && y.min > LATEST_HIJRI ? "miladi" : null);
    if (!y || !which) return out({ precision: "bilinmiyor" });
    if (which === "hicri") { hijri = y; range = span(hijriToGregorian(y.min), hijriToGregorian(y.max)); } else range = y;
    if (y.min !== y.max && precision === "yil") precision = "aralik";
  } else return out({ precision: "bilinmiyor" });

  if (precision === "yaklasik") range = { min: range.min - CIRCA, max: range.max + CIRCA };
  if (open === "sonra") { precision = "sonra"; range = { min: range.min, max: range.max + OPEN }; }
  if (open === "once") { precision = "once"; range = { min: range.min - OPEN, max: range.max }; }
  return out({ precision, range, ...(hijri ? { hijri } : {}) });
}

/**
 * Katalogdaki ömür yazımları: "(ö. 505/1111)" → ölüm; "(1879-1955)" → doğum ve ölüm (milâdî);
 * "(450-505/1058-1111)" → doğum ve ölüm (hicrî/milâdî).
 */
export function parseLifespan(input: string): { birth?: DateValue; death?: DateValue } {
  const t = input.trim().replace(/^\(|\)$/g, "").trim();
  if (!t) return {};
  if (/^(?:ö\.|öl\.|v\.)/i.test(t)) return { death: parseDate(t) };
  const both = /^(\d{1,4})\s*[-–]\s*(\d{1,4})\s*\/\s*(\d{1,4})\s*[-–]\s*(\d{1,4})$/.exec(t);
  if (both) return { birth: parseDate(`${both[1]}/${both[3]}`), death: parseDate(`${both[2]}/${both[4]}`) };
  const greg = /^(\d{3,4})\s*[-–]\s*(\d{3,4})$/.exec(t);
  if (greg && Number(greg[1]) <= Number(greg[2]) && Number(greg[2]) - Number(greg[1]) < 130) return { birth: parseDate(greg[1]!, "miladi"), death: parseDate(greg[2]!, "miladi") };
  const d = parseDate(t);
  return d.precision === "bilinmiyor" ? {} : { death: d };
}

/** İki aralık en az bir yılda kesişiyor mu (kesinlik payı dahil). */
export const overlaps = (a: YearRange, b: YearRange): boolean => a.min <= b.max && b.min <= a.max;
