/**
 * PDF'nin fiziksel sayfası (1'den başlayan dosya sırası) ile eserin basılı sayfa numarası ayrı
 * tutulur. Eşleme bölümlerden oluşur: "fiziksel 15. sayfadan başlayarak 1, 2, 3…", "ön sözde
 * i, ii, iii…", "levhalarda numara yok". PDF'nin kendi sayfa etiketleri (PageLabels) varsa
 * eşleme oradan kurulur; yoksa ya da kullanıcı düzeltirse kullanıcının bölümleri geçerlidir.
 *
 * Atıfta yalnız basılı sayfa kullanılır. Basılı sayfası bilinmeyen (numarasız) sayfa için boş
 * dize döner: uydurulmaz, çağıran "fiziksel sayfa" diye ayrıca belirtir.
 */

export type LabelStyle = "arabic" | "roman" | "Roman" | "alpha" | "Alpha" | "none";

export interface PageSegment {
  /** Bölümün başladığı fiziksel sayfa (1 tabanlı). */
  from: number;
  style: LabelStyle;
  /** Bölümün ilk sayfasının numarası (varsayılan 1). */
  start?: number;
  /** Numaranın önüne gelen metin (ör. "A-"). */
  prefix?: string;
}

export interface PageMap {
  /** "pdf": dosyanın kendi etiketlerinden; "user": kullanıcı düzeltti; "identity": eşleme yok. */
  source: "pdf" | "user" | "identity";
  segments: PageSegment[];
}

export const IDENTITY: PageMap = { source: "identity", segments: [{ from: 1, style: "arabic", start: 1 }] };

export function toRoman(n: number): string {
  if (!Number.isInteger(n) || n <= 0 || n >= 4000) return String(n);
  const t: [number, string][] = [[1000, "m"], [900, "cm"], [500, "d"], [400, "cd"], [100, "c"], [90, "xc"], [50, "l"], [40, "xl"], [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"]];
  let out = "";
  for (const [v, s] of t) while (n >= v) { out += s; n -= v; }
  return out;
}

export function fromRoman(s: string): number | null {
  const v: Record<string, number> = { i: 1, v: 5, x: 10, l: 50, c: 100, d: 500, m: 1000 };
  const t = s.toLowerCase();
  if (!/^[ivxlcdm]+$/.test(t)) return null;
  let n = 0;
  for (let i = 0; i < t.length; i++) {
    const a = v[t[i]!]!, b = v[t[i + 1] ?? ""] ?? 0;
    n += a < b ? -a : a;
  }
  return toRoman(n) === t ? n : null;
}

/** PDF şartnamesindeki harf numarası: a…z, aa…zz, aaa… */
function toAlpha(n: number): string {
  const letter = String.fromCharCode(97 + ((n - 1) % 26));
  return letter.repeat(Math.floor((n - 1) / 26) + 1);
}

function label(seg: PageSegment, offset: number): string {
  const n = (seg.start ?? 1) + offset;
  const p = seg.prefix ?? "";
  switch (seg.style) {
    case "none": return p;
    case "roman": return p + toRoman(n);
    case "Roman": return p + toRoman(n).toUpperCase();
    case "alpha": return p + toAlpha(n);
    case "Alpha": return p + toAlpha(n).toUpperCase();
    default: return p + String(n);
  }
}

/** Bölümler fiziksel sayfaya göre sıralı ve geçerli mi; değilse temizlenmiş kopya. */
export function normalizeMap(map: PageMap): PageMap {
  const segs = map.segments
    .filter((s) => Number.isInteger(s.from) && s.from >= 1)
    .map((s) => ({ from: s.from, style: s.style, ...(s.start !== undefined && Number.isInteger(s.start) ? { start: s.start } : {}), ...(s.prefix ? { prefix: s.prefix } : {}) }))
    .sort((a, b) => a.from - b.from)
    .filter((s, i, all) => i === all.length - 1 || all[i + 1]!.from !== s.from);
  if (!segs.length || segs[0]!.from !== 1) segs.unshift({ from: 1, style: "arabic", start: 1 });
  return { source: map.source, segments: segs };
}

function segmentOf(map: PageMap, physical: number): PageSegment {
  let seg = map.segments[0]!;
  for (const s of map.segments) if (s.from <= physical) seg = s;
  return seg;
}

/** Fiziksel sayfanın basılı numarası; numarasız sayfada "" (uydurulmaz). */
export function printedPage(map: PageMap, physical: number): string {
  if (!map.segments.length) return String(physical);
  const seg = segmentOf(map, physical);
  return label(seg, physical - seg.from);
}

/** Basılı numaradan fiziksel sayfa(lar). Aynı numara iki bölümde geçebilir (ör. iki "1"). */
export function physicalPages(map: PageMap, printed: string, pageCount: number): number[] {
  const want = printed.trim().toLowerCase();
  if (!want) return [];
  const out: number[] = [];
  for (let i = 0; i < map.segments.length; i++) {
    const seg = map.segments[i]!;
    const end = (map.segments[i + 1]?.from ?? pageCount + 1) - 1;
    if (seg.style === "none") continue;
    const p = seg.prefix?.toLowerCase() ?? "";
    if (p && !want.startsWith(p)) continue;
    const body = want.slice(p.length);
    let n: number | null = null;
    if (seg.style === "arabic") n = /^\d+$/.test(body) ? Number(body) : null;
    else if (seg.style === "roman" || seg.style === "Roman") n = fromRoman(body);
    else if (/^[a-z]+$/.test(body) && new Set(body).size === 1) n = (body.length - 1) * 26 + (body.charCodeAt(0) - 96);
    if (n === null) continue;
    const phys = seg.from + n - (seg.start ?? 1);
    if (phys >= seg.from && phys <= end && phys >= 1 && phys <= pageCount) out.push(phys);
  }
  return out;
}

/**
 * pdf.js `getPageLabels()` çıktısından (her fiziksel sayfa için bir etiket, ya da null) eşleme
 * kurar. Ardışık numaralar tek bölüm olur; tanınmayan etiketler "none" + önek olarak tek sayfalık
 * bölüm sayılır.
 */
export function fromPdfLabels(labels: readonly string[] | null | undefined): PageMap {
  if (!labels?.length) return IDENTITY;
  const parse = (l: string): PageSegment => {
    const m = /^(.*?)(\d+)$/.exec(l);
    if (m) return { from: 0, style: "arabic", start: Number(m[2]), ...(m[1] ? { prefix: m[1] } : {}) };
    const r = /^(.*?)([ivxlcdm]+)$/i.exec(l);
    if (r && fromRoman(r[2]!) !== null) return { from: 0, style: r[2] === r[2]!.toLowerCase() ? "roman" : "Roman", start: fromRoman(r[2]!)!, ...(r[1] ? { prefix: r[1] } : {}) };
    return { from: 0, style: "none", ...(l ? { prefix: l } : {}) };
  };
  const segs: PageSegment[] = [];
  labels.forEach((l, i) => {
    const phys = i + 1;
    const cand = parse(l);
    const last = segs[segs.length - 1];
    if (last && last.style === cand.style && (last.prefix ?? "") === (cand.prefix ?? "") && last.style !== "none" && (last.start ?? 1) + (phys - last.from) === cand.start) return;
    segs.push({ ...cand, from: phys });
  });
  const map: PageMap = { source: "pdf", segments: segs };
  // Etiketler fiziksel sırayla aynıysa (1, 2, 3…) PDF'de gerçek bir etiket yoktur.
  if (segs.length === 1 && segs[0]!.style === "arabic" && (segs[0]!.start ?? 1) === 1 && !segs[0]!.prefix) return IDENTITY;
  return map;
}

/** Kullanıcının "fiziksel X. sayfa basılı Y'dir" düzeltmesi: o sayfadan sonrası yeni bölüm. */
export function setPrintedFrom(map: PageMap, physical: number, start: number | null, style: LabelStyle = "arabic", prefix = ""): PageMap {
  const segs = map.segments.filter((s) => s.from !== physical);
  const p = prefix.trim() ? { prefix: prefix.trim() } : {};
  segs.push(start === null ? { from: physical, style: "none", ...p } : { from: physical, style, start, ...p });
  return normalizeMap({ source: "user", segments: segs });
}
