/**
 * Deneme PDF'leri üretir (kullanıcı verisi değil). Yalnız standart Helvetica yazı tipi
 * kullanılır; Türkçe harfler (ş, ğ, ı, İ…) özel kodlamayla (Differences) yazılır, böylece pdf.js
 * metni doğru Unicode ile çıkarır. Sayfa etiketleri (PageLabels), içindekiler (Outlines) ve
 * yalnız görüntüden oluşan (taranmış) sayfalar desteklenir.
 *
 * Node 22 bu dosyayı tür bilgisini atarak doğrudan çalıştırır (uçtan uca denemeler de kullanır).
 */

export interface YapayPage {
  /** Satırlar; boş dizi: metinsiz sayfa. */
  lines?: string[];
  /** Yalnız görüntü (taranmış sayfa): JPEG baytları ve piksel boyutu. */
  jpeg?: { bytes: Uint8Array; width: number; height: number };
}

export interface YapayPdfOptions {
  pages: YapayPage[];
  /** PDF sayfa etiketleri: { fiziksel sayfa (0 tabanlı): { style: "D" | "r" | "R", start?, prefix? } } */
  labels?: Record<number, { style?: "D" | "r" | "R"; start?: number; prefix?: string }>;
  /** İçindekiler: başlık ve 0 tabanlı sayfa. */
  outline?: { title: string; page: number }[];
  title?: string;
}

// WinAnsi dışındaki Türkçe harfler 128–135 kodlarına yerleştirilir.
const EXTRA: [string, string][] = [["ş", "scedilla"], ["Ş", "Scedilla"], ["ğ", "gbreve"], ["Ğ", "Gbreve"], ["ı", "dotlessi"], ["İ", "Idotaccent"], ["â", "acircumflex"], ["î", "icircumflex"]];
const CODE = new Map<string, number>(EXTRA.map(([c], i) => [c, 128 + i]));
// Latin-1 karşılığı olan harfler (ç, ö, ü, û…) WinAnsi'de aynı koddadır.

function encodeText(s: string): string {
  let out = "";
  for (const ch of s) {
    const code = CODE.get(ch) ?? ch.charCodeAt(0);
    if (code > 255) out += "?";
    else if (ch === "(" || ch === ")" || ch === "\\") out += `\\${ch}`;
    else if (code < 32 || code > 126) out += `\\${code.toString(8).padStart(3, "0")}`;
    else out += ch;
  }
  return out;
}

/** UTF-16BE metin dizesi (başlık, içindekiler). */
function pdfString(s: string): string {
  let hex = "FEFF";
  for (const ch of s) {
    const c = ch.codePointAt(0)!;
    if (c > 0xffff) continue;
    hex += c.toString(16).padStart(4, "0").toUpperCase();
  }
  return `<${hex}>`;
}

export function yapayPdf(o: YapayPdfOptions): Uint8Array {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (b: Uint8Array | string) => {
    const u = typeof b === "string" ? enc.encode(b) : b;
    chunks.push(u);
    length += u.length;
  };
  // Latin-1 baytlarını bozmadan yazmak için ikili dize.
  const bin = (s: string) => Uint8Array.from(s, (c) => c.charCodeAt(0) & 0xff);
  const objs: (string | { dict: string; stream: Uint8Array })[] = [];
  /** Nesne ekler, nesne numarasını döndürür (1 tabanlı). */
  const add = (o: string | { dict: string; stream: Uint8Array }) => objs.push(o);

  const catalog = add("");
  const pagesObj = add("");
  const font = add(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding << /Type /Encoding /BaseEncoding /WinAnsiEncoding /Differences [128 ${EXTRA.map(([, g]) => `/${g}`).join(" ")}] >> >>`);
  const pageIds: number[] = [];
  // Gerçek PDF yazıcıları gibi dengeli sayfa ağacı: 16'dan çok sayfada 16 sayfalık ara düğümler.
  // (Düz ve çok uzun bir /Kids dizisinde pdf.js son sayfaya ulaşmak için bütün sayfa nesnelerini
  // okur; bu, parça parça okuma ölçümünü bozar.) Ara düğümler, PDF yazıcılarının yaptığı gibi
  // dosyada bir arada durur: pdf.js son sayfayı denetlerken her düğümün /Count'unu okur.
  const FAN = 16;
  const flat = o.pages.length <= FAN;
  const leaves: { id: number; kids: number[] }[] = flat ? [] : Array.from({ length: Math.ceil(o.pages.length / FAN) }, () => ({ id: add(""), kids: [] }));
  for (const [i, p] of o.pages.entries()) {
    const parent = flat ? pagesObj : leaves[Math.floor(i / FAN)]!.id;
    let content = "";
    let res = `/Font << /F1 ${font} 0 R >>`;
    if (p.jpeg) {
      const img = add({ dict: `<< /Type /XObject /Subtype /Image /Width ${p.jpeg.width} /Height ${p.jpeg.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.bytes.length} >>`, stream: p.jpeg.bytes });
      res += ` /XObject << /Im1 ${img} 0 R >>`;
      content += "q 595 0 0 842 0 0 cm /Im1 Do Q\n";
    }
    if (p.lines?.length) {
      content += "BT /F1 12 Tf 72 770 Td 16 TL\n";
      for (const l of p.lines) content += `(${encodeText(l)}) Tj T*\n`;
      content += "ET\n";
    }
    const stream = bin(content);
    const c = add({ dict: `<< /Length ${stream.length} >>`, stream });
    pageIds.push(add(`<< /Type /Page /Parent ${parent} 0 R /MediaBox [0 0 595 842] /Resources << ${res} >> /Contents ${c} 0 R >>`));
    if (!flat) leaves[Math.floor(i / FAN)]!.kids.push(pageIds[pageIds.length - 1]!);
  }
  for (const l of leaves) objs[l.id - 1] = `<< /Type /Pages /Parent ${pagesObj} 0 R /Kids [${l.kids.map((i) => `${i} 0 R`).join(" ")}] /Count ${l.kids.length} >>`;
  const top = flat ? pageIds : leaves.map((l) => l.id);
  objs[pagesObj - 1] = `<< /Type /Pages /Kids [${top.map((i) => `${i} 0 R`).join(" ")}] /Count ${pageIds.length} >>`;

  let extra = "";
  if (o.labels) {
    const nums = Object.entries(o.labels).sort((a, b) => Number(a[0]) - Number(b[0]))
      .map(([i, l]) => `${i} << ${l.style ? `/S /${l.style}` : ""} ${l.start ? `/St ${l.start}` : ""} ${l.prefix ? `/P ${pdfString(l.prefix)}` : ""} >>`).join(" ");
    extra += ` /PageLabels << /Nums [${nums}] >>`;
  }
  if (o.outline?.length) {
    const root = add("");
    const ids = o.outline.map(() => add(""));
    o.outline.forEach((e, i) => {
      objs[ids[i]! - 1] = `<< /Title ${pdfString(e.title)} /Parent ${root} 0 R ${i ? `/Prev ${ids[i - 1]} 0 R` : ""} ${i < ids.length - 1 ? `/Next ${ids[i + 1]} 0 R` : ""} /Dest [${pageIds[e.page]} 0 R /XYZ 0 842 0] >>`;
    });
    objs[root - 1] = `<< /Type /Outlines /First ${ids[0]} 0 R /Last ${ids[ids.length - 1]} 0 R /Count ${ids.length} >>`;
    extra += ` /Outlines ${root} 0 R /PageMode /UseOutlines`;
  }
  objs[catalog - 1] = `<< /Type /Catalog /Pages ${pagesObj} 0 R${extra} >>`;
  const info = o.title ? add(`<< /Title ${pdfString(o.title)} /Producer (Kunye deneme) >>`) : 0;

  push("%PDF-1.7\n%\xe2\xe3\xcf\xd3\n".replace(/[\x80-\xff]/g, "x"));
  objs.forEach((ob, i) => {
    offsets.push(length);
    push(`${i + 1} 0 obj\n`);
    if (typeof ob === "string") push(`${ob}\nendobj\n`);
    else {
      push(`${ob.dict}\nstream\n`);
      push(ob.stream);
      push("\nendstream\nendobj\n");
    }
  });
  const xref = length;
  push(`xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`);
  for (const off of offsets) push(`${String(off).padStart(10, "0")} 00000 n \n`);
  push(`trailer\n<< /Size ${objs.length + 1} /Root ${catalog} 0 R${info ? ` /Info ${info} 0 R` : ""} >>\nstartxref\n${xref}\n%%EOF\n`);
  const out = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) {
    out.set(c, at);
    at += c.length;
  }
  return out;
}

/** n sayfalık, her sayfasında sayfa numarası geçen metinli deneme kitabı. */
export function yapayKitap(n: number, lines = 40): Uint8Array {
  const pages: YapayPage[] = [];
  for (let i = 0; i < n; i++) {
    const l: string[] = [`Yapay kitap fiziksel sayfa ${i + 1}`];
    for (let j = 1; j < lines; j++) l.push(`Satır ${j}: ilim, amel ve ihlâs üzerine deneme cümlesi; kelime${(i * 31 + j) % 997}.`);
    pages.push({ lines: l });
  }
  return yapayPdf({ pages, labels: { 0: { style: "r" }, 4: { style: "D", start: 1 } }, outline: [{ title: "Önsöz", page: 0 }, { title: "Birinci bölüm", page: Math.min(4, n - 1) }] });
}
