/**
 * Derginin giriş sayfası (W6.02): the front matter a journal's template opens with (titles, author
 * and article details, Öz, Abstract, keywords) and the parts it wants after the text, as data that
 * Künye writes into the document. Order, headings and layout follow the journal's own template or
 * page; logos and texts only the editors fill in (volume, DOI, review statement) are left out.
 *
 * Parts already in the document are not written again and nothing in it is moved or replaced.
 */
import type { ParaRule } from "./dergiler.js";
import { ESCI } from "./dergi-esci.js";
import { TRDIZIN } from "./dergi-trdizin.js";
import { type FieldId, type Fields, type FrontMatter, type FrontPart, type Line, type PageLine, footer, header, section, title } from "./dergiparca.js";
import { type ParaInfo, type TextStyle, readParts, sectionOf } from "./dergiprofil.js";

export type { FieldId, Fields, FrontMatter, FrontPart, Line, PageLine } from "./dergiparca.js";

/** The form in the pane; an empty field leaves its hint in the document, in square brackets. */
export const FIELD_LABELS: Readonly<Record<FieldId, string>> = {
  baslik: "Makale başlığı", baslikEn: "Makale başlığı (İngilizce)", yazar: "Yazar adı soyadı", unvan: "Unvan",
  kurum: "Üniversite, Fakülte, Anabilim Dalı", kurumEn: "University, Faculty, Department", sehir: "Şehir, Ülke", eposta: "E-posta", orcid: "ORCID",
};
export const AUTHOR_FIELDS: readonly FieldId[] = ["yazar", "unvan", "kurum", "kurumEn", "sehir", "eposta", "orcid"];

const G: ParaRule = { font: "Gentium Plus", size: 9, line: 1, before: 0, after: 0, first: 0, left: 0, justify: true };
const M: ParaRule = { font: "Times New Roman", size: 9, line: 1, before: 6, after: 0, first: 0.5, left: 0, justify: true };
const MH: ParaRule = { font: "Times New Roman", size: 10, bold: true, line: 1, before: 12, after: 6, first: 0.5, left: 0, justify: true };
const MT: ParaRule = { font: "Times New Roman", size: 12, bold: true, line: 1, before: 12, after: 12, first: 0, left: 0 };
const V: ParaRule = { font: "Cambria", size: 9, line: 1.25, before: 0, after: 0, first: 0, left: 0, justify: true };
const VH: ParaRule = { font: "Cambria", size: 11, bold: true, line: 1.25, before: 6, after: 3, first: 0, left: 0, justify: true };
const VC: ParaRule = { font: "Cambria", size: 10, line: 1.25, before: 0, after: 0, first: 0, left: 0 };
const VB: ParaRule = { font: "Cambria", size: 10, line: 1.25, before: 0, after: 0, first: 0, left: 0, justify: true };
const T: ParaRule = { font: "Cambria", size: 10, line: 1, before: 0, after: 0, first: 0, left: 0, justify: true };
const TH: ParaRule = { font: "Cambria", size: 10, bold: true, line: 1, before: 12, after: 6, first: 0, left: 0 };
const TT: ParaRule = { font: "Cambria", size: 12, bold: true, line: 1, before: 24, after: 12, first: 0, left: 0 };
const TA: ParaRule = { font: "Cambria", size: 9, line: 1, before: 3, after: 3, first: 0, left: 0 };
const S: ParaRule = { font: "Book Antiqua", size: 10, line: 1, before: 6, after: 6, first: 0, left: 0, justify: true };
const SH: ParaRule = { font: "Book Antiqua", size: 11, bold: true, line: 1.25, before: 6, after: 6, first: 0, left: 0, justify: true };

const FIRST_FIVE: Readonly<Record<string, FrontMatter>> = {
  cuid: {
    note: "Derginin Word şablonundaki sıra: başlık sayfası, sonra Abstract, Öz ve metin. Makalede yazar bilgisi bulunmaz; o bilgiler derginin ayrı Yazar Bilgi Formu'na yazılır.",
    parts: [
      title("kapak", "Başlık sayfası (Türkçe ve İngilizce başlık)", [
        { ...G, text: "{baslik}", size: 10, bold: true, center: true, line: 1.5, before: 3, after: 3, justify: false },
        { ...G, text: "{baslikEn}", size: 10, italic: true, center: true, line: 1.5, before: 3, after: 36, justify: false, pageBreak: true },
      ]),
      section("abstract", "İngilizce başlık ve Abstract", [
        { ...G, text: "{baslikEn}", size: 10, bold: true, center: true, after: 6, justify: false },
        { ...G, text: "Abstract:", bold: true },
        { ...G, text: "[Abstract: 200–250 words, one paragraph]" },
      ]),
      section("oz", "Türkçe başlık ve Öz", [
        { ...G, text: "{baslik}", size: 10, bold: true, center: true, before: 15, after: 6, justify: false },
        { ...G, text: "Öz:", bold: true },
        { ...G, text: "[Öz: 200–250 kelime, tek paragraf]" },
      ]),
      section("extended", "Extended (Structured) Abstract (kaynakçadan sonra)", [
        { ...G, text: "Extended (Structured) Abstract", heading: true, size: 10, bold: true, before: 15, after: 6, first: 1 },
        { ...G, text: "[Extended abstract: 750–1000 words]", before: 3, after: 3, first: 1 },
      ], "end"),
    ],
  },
  milel: {
    note: "Derginin Word şablonundaki sıra ve makale bilgileri tablosu. Geliş, kabul ve yayım tarihlerini dergi doldurur; Etik Beyan'da size uymayan cümleleri silin.",
    parts: [
      title("kapak", "Başlık", [{ ...MT, text: "{baslik}", center: true }]),
      title("yazar", "Yazar bilgileri", [
        { ...M, text: "{yazar} | {orcid} | {eposta}", center: true, first: 0, after: 6, justify: false },
        { ...M, text: "{kurum}, {sehir}", center: true, first: 0, after: 6, justify: false },
        { ...M, text: "{kurumEn}", center: true, first: 0, after: 6, justify: false },
        { ...M, text: "ROR ID (varsa):", center: true, first: 0, after: 6, justify: false },
      ]),
      section("oz", "Öz", [{ ...MH, text: "Öz" }, { ...M, text: "[Öz: en çok 200 kelime]" }]),
      section("anahtar", "Anahtar Kelimeler", [{ ...MH, text: "Anahtar Kelimeler:" }, { ...M, text: "[3–5 anahtar kelime, virgülle]" }]),
      section("abstract", "İngilizce başlık ve Abstract", [{ ...MT, text: "{baslikEn}", center: true }, { ...MH, text: "Abstract" }, { ...M, text: "[Abstract: at most 200 words]" }]),
      section("keywords", "Keywords", [{ ...MH, text: "Keywords" }, { ...M, text: "[3–5 keywords, separated by commas]" }]),
      title("bilgi", "Makale bilgileri tablosu (tarihler, etik beyan, çıkar çatışması, finansman, lisans)", [
        { font: "Times New Roman", size: 8, text: "", table: [
          ["Geliş Tarihi", ""], ["Kabul Tarihi", ""], ["Yayım Tarihi", ""], ["Değerlendirme", ""],
          ["Etik Beyan", "Bu makale, … Sempozyumu’nda sözlü olarak sunulan ancak tam metni yayımlanmayan “…” adlı tebliğin içeriği geliştirilerek ve kısmen değiştirilerek üretilmiş hâlidir. / Bu çalışma … danışmanlığında … tarihinde tamamladığımız “…” başlıklı yüksek lisans/doktora tezi esas alınarak hazırlanmıştır. / Bu çalışmanın hazırlanma sürecinde bilimsel ve etik ilkelere uyulduğu ve yararlanılan tüm çalışmaların kaynakçada belirtildiği beyan olunur."],
          ["Benzerlik Taraması", ""], ["Çıkar Çatışması", ""], ["Finansman", ""],
          ["Telif Hakkı & Lisans", "Yazarlar dergide yayınlanan çalışmalarının telif hakkına sahiptirler ve çalışmaları CC BY-NC 4.0 lisansı altında yayımlanmaktadır."],
        ] },
      ]),
    ],
  },
  vanid: {
    note: "Derginin Başlık Sayfası ve Makale şablonlarındaki sıra. Logo ve derginin dolduracağı atıf ve hakemlik metni eklenmez; dergi başlık sayfasını ayrı dosya olarak veriyor, gönderirken ayırmanız istenebilir. Dergi üst ve alt yazı eklenmemesini istiyor; şablondaki üst yazıyı kendisi yazar.",
    parts: [
      title("yazar", "Başlık sayfası (başlıklar, yazar ve makale bilgisi)", [
        { ...VC, text: "Araştırma Makalesi | Research Article", center: true, after: 36 },
        { ...VC, text: "{baslik}", size: 14, bold: true, center: true },
        { ...VC, text: "{baslikEn}", size: 12, italic: true, center: true, after: 24 },
        { ...VC, text: "{yazar}", size: 12, bold: true, center: true, after: 12 },
        { ...VC, text: "{unvan}, {kurum}", center: true },
        { ...VC, text: "{kurumEn}", center: true },
        { ...VC, text: "{sehir}", center: true },
        { ...VC, text: "E-mail: {eposta}", center: true },
        { ...VC, text: "ORCID ID: {orcid}", center: true, after: 24 },
        { ...VC, text: "Makale Bilgisi | Article Information", size: 12, bold: true, center: true, after: 12 },
        { ...VC, text: "Geliş Tarihi | Received:", center: true },
        { ...VC, text: "Kabul Tarihi | Accepted:", center: true },
        { ...VC, text: "Yayın Tarihi | Published:", center: true, after: 12 },
        { ...VC, text: "[Çalışma bir lisansüstü tez, proje ya da bildiriden üretildiyse yazın; değilse bu satırı silin]", center: true, pageBreak: true },
      ]),
      section("oz", "Türkçe başlık ve Öz", [{ ...VH, text: "{baslik}", center: true, justify: false, before: 6, after: 6 }, { ...VH, text: "Öz", heading: true }, { ...V, text: "[Öz: 250–500 kelime]" }]),
      section("anahtar", "Anahtar Kelimeler", [{ ...V, text: "Anahtar Kelimeler: [ilki bilim dalı olmak üzere 5 kelime]" }]),
      section("abstract", "İngilizce başlık ve Abstract", [{ ...VH, text: "{baslikEn}", center: true, justify: false, before: 6, after: 6 }, { ...VH, text: "Abstract", heading: true }, { ...V, text: "[Abstract: 250–500 words]" }]),
      section("keywords", "Keywords", [{ ...V, text: "Keywords: [5 keywords, the discipline first]" }]),
      section("beyanname", "Beyanname (kaynakçadan önce)", [
        { ...VH, text: "Beyanname", heading: true },
        ...["1. Finans/Teşvik: [Fon veya teşvik sağlayan kişi ya da kurum; yoksa belirtin]", "2. Çıkar Çatışması: [Varsa yazın; yoksa belirtin]", "3. Etik Beyan: [Araştırma ve yayın etiğine uyulduğu; gerekiyorsa etik kurul kararı]", "4. Yazar Katkısı: [Çok yazarlıysa her yazarın katkısı]", "5. Yapay Zekâ Kullanımı: [Kullanıldıysa araç ve aşama; kullanılmadıysa belirtin]", "6. Teşekkür: [Varsa]"].map((text) => ({ ...VB, text })),
      ], "beforeBibliography"),
      section("extended", "Extended Abstract", [{ ...VH, text: "Extended Abstract", heading: true }, { ...V, text: "[Extended abstract: 250–500 words]" }], "end"),
    ],
  },
  takrir: {
    note: "Derginin Türkçe makale şablonundaki sıra: Türkçe giriş sayfası, İngilizce giriş sayfası, metin. Tarihleri, cilt ve sayfayı dergi doldurur; beyanları siz yazın, uymayan seçeneği silin. Şablonda giriş sayfaları ile metnin üst yazısı ayrıdır; Künye metnin üst yazısını (makale adı ve sayfa numarası) ekler, ilk sayfaya dergi satırını koyar.",
    pageLines: [
      header({ font: "Cambria", size: 8 }, "Takrir [Cilt/Sayı] ([Ay Yıl]), [İlk Sayfa-Son Sayfa] | Araştırma Makalesi", "first", { italic: true }),
      footer({ font: "Cambria", size: 8 }, "Takrir | ISSN: [ISSN]", "first"),
      header({ font: "Cambria", size: 8 }, "{baslik} • {sayfa}", "all", { right: true }),
      header({ font: "Cambria", size: 8 }, "{sayfa} • {baslikEn}", "even"),
    ],
    parts: [
      title("kapak", "Türkçe başlık", [{ ...TT, text: "{baslik}", center: true }]),
      title("yazar", "Yazar bilgileri", [
        { ...TA, text: "{yazar} | https://orcid.org/{orcid} | {eposta}", center: true },
        { ...TA, text: "{kurum}, {sehir}", center: true },
        { ...TA, text: "https://ror.org/[ROR]", center: true },
      ]),
      section("oz", "Öz", [{ ...TH, text: "Öz", heading: true }, { ...T, text: "[Öz: 250–300 kelime, tek paragraf]" }]),
      section("anahtar", "Anahtar Kelimeler", [{ ...TH, text: "Anahtar Kelimeler", heading: true }, { ...T, text: "[5 anahtar kelime, ilki bilim dalı, sonunda nokta]" }]),
      title("bilgi", "Atıf bilgisi ve makale bilgileri tablosu", [
        { ...TH, size: 9, text: "Atıf Bilgisi" },
        { ...T, size: 9, text: "[Yazar Soyadı, Adı]. “{baslik}”. Takrir X/X ([Dönem Yıl]), [İlk Sayfa-Son Sayfa]. https://doi.org/" },
        { ...TH, size: 9, text: "Makale Bilgileri" },
        { font: "Cambria", size: 9, text: "", table: [
          ["Geliş Tarihi", ""], ["Kabul Tarihi", ""], ["Yayım Tarihi", ""], ["Değerlendirme", "İki Dış Hakem / Çift Taraflı Körleme"],
          ["Etik Beyan", "[Tezden üretildiyse danışman, tez adı, üniversite; etik kurul izni varsa kurul, tarih ve sayı; gerekmiyorsa bunu yazın]"],
          ["Yapay Zekâ Kullanımı", "[Kullanıldıysa araç ve aşama; kullanılmadıysa belirtin]"], ["Benzerlik Taraması", ""],
          ["Yazar Katkıları", "[Çok yazarlıysa yüzdeler]"], ["Çıkar Çatışması", "[Varsa yazın; yoksa belirtin]"], ["Finansman", "[Varsa fon; yoksa belirtin]"],
          ["Telif Hakkı & Lisans", "Yazarlar dergide yayınlanan çalışmalarının telif hakkına sahiptirler ve çalışmaları CC BY-NC 4.0 lisansı altında yayımlanmaktadır."],
        ] },
        { ...T, text: "", pageBreak: true },
      ]),
      section("abstract", "İngilizce başlık, yazar bilgileri ve Abstract", [
        { ...TT, text: "{baslikEn}", center: true },
        { ...TA, text: "{yazar} | https://orcid.org/{orcid} | {eposta}", center: true },
        { ...TA, text: "{kurumEn}", center: true },
        { ...TA, text: "https://ror.org/[ROR]", center: true },
        { ...TH, text: "Abstract", heading: true }, { ...T, text: "[Abstract: 250–300 words, one paragraph]" },
      ]),
      section("keywords", "Keywords", [{ ...TH, text: "Keywords", heading: true }, { ...T, text: "[5 keywords, the discipline first, ending with a full stop]" }]),
      title("bilgiEn", "Citation ve Article Information tablosu", [
        { ...TH, size: 9, text: "Citation" },
        { ...T, size: 9, text: "[Author Last Name, First Name]. “{baslikEn}”. Takrir X/X ([Period Year]), [First page-last page]. https://doi.org/" },
        { ...TH, size: 9, text: "Article Information" },
        { font: "Cambria", size: 9, text: "", table: [
          ["Date of Submission", ""], ["Date of Acceptance", ""], ["Date of Publication", ""], ["Peer-Review", "Two External - Double anonymized"],
          ["Ethical Statement", "[Thesis, supervisor and university; ethics committee, date and number; or say that no approval was needed]"],
          ["Use of AI", "[Tool and stage; or say that none was used]"], ["Plagiarism Checks", ""], ["Author Contributions", "[Percentages, if several authors]"],
          ["Conflicts of Interest", "[State them, or that there are none]"], ["Grant Support", "[Funding, or that there was none]"],
          ["Copyright & License", "Authors publishing with the journal retain the copyright to their work licensed under the CC BY-NC 4.0."],
        ] },
        { ...T, text: "", pageBreak: true },
      ]),
    ],
  },
  samer: {
    note: "Dergi şablon yayımlamıyor; yazım kuralları sayfasına göre hazırlandı, bölümlerin sırası sayfada yazmıyor. Yazar bilgisi makaleye eklenmez.",
    parts: [
      title("kapak", "Başlık", [{ ...SH, text: "{baslik}", size: 12, center: true, justify: false }]),
      section("oz", "Öz", [{ ...SH, text: "Öz", heading: true }, { ...S, text: "[Öz]" }]),
      section("abstract", "İngilizce başlık ve Abstract", [{ ...SH, text: "{baslikEn}", size: 12, center: true, justify: false }, { ...SH, text: "Abstract", heading: true }, { ...S, text: "[Abstract]" }]),
    ],
  },
};

export const FRONT: Readonly<Record<string, FrontMatter>> = {
  ...FIRST_FIVE,
  ...Object.fromEntries([...ESCI, ...TRDIZIN].flatMap((x) => (x.front ? [[x.journal.id, x.front]] : []))),
};

/** The fields a journal's front matter uses. */
export function fieldsOf(f: FrontMatter): FieldId[] {
  const text = JSON.stringify([f.parts, f.pageLines ?? []]);
  return (Object.keys(FIELD_LABELS) as FieldId[]).filter((k) => text.includes(`{${k}}`));
}

export const fillLine = (text: string, fields: Fields): string =>
  text.replace(/\{(\w+)\}/g, (_, k: FieldId) => (k === "orcid" ? fields[k]?.replace(/^\s*(?:https?:\/\/)?(?:www\.)?orcid\.org\//i, "") : fields[k])?.trim() || `[${FIELD_LABELS[k]}]`);

export interface FrontStatus {
  readonly part: FrontPart;
  /** The document seems to have it: offered unticked. */
  readonly present: boolean;
}

/** Text before the first known part; empty when no part is known (the whole text would be "front"). */
function opening(paras: readonly ParaInfo[], p = readParts(paras)): number[] {
  const first = p.inSection.findIndex((s) => s !== null);
  return first < 0 ? [] : paras.slice(0, first).flatMap((x, i) => (x.text.trim() ? [i] : []));
}

export function frontStatus(f: FrontMatter, paras: readonly ParaInfo[]): FrontStatus[] {
  const p = readParts(paras);
  const open = opening(paras, p);
  const hasAuthor = open.some((i) => /@|orcid|\d{4}-\d{4}-\d{4}-\d{3}[\dX]/i.test(paras[i]!.text));
  const hasTable = (part: FrontPart) => part.lines.some((l) => l.table && paras.some((x) => x.inTable && x.text.trim().startsWith(l.table![0]![0])));
  return f.parts.map((part) => ({
    part,
    present: part.section ? p.found.has(part.section) : part.id === "yazar" ? hasAuthor : part.lines.some((l) => l.table) ? hasTable(part) : open.length > 0,
  }));
}

export interface Insertion {
  /** Written before this paragraph; `paras.length`: at the end. */
  readonly before: number;
  readonly lines: readonly Line[];
}

/** The text of Öz, Abstract and the keywords; their headings and titles keep their own layout. */
function styleFor(part: FrontPart, l: Line): { style?: TextStyle } {
  if (!part.section || part.ownLayout || part.section === "beyanname" || l.center || l.heading || sectionOf(l.text)?.rest === "") return {};
  return { style: part.section === "oz" || part.section === "anahtar" ? "oz" : "abstract" };
}

/** Where each chosen part goes, keeping the journal's order around the parts already there. */
export function planInsertions(f: FrontMatter, paras: readonly ParaInfo[], chosen: ReadonlySet<string>, fields: Fields): Insertion[] {
  const p = readParts(paras);
  const open = opening(paras, p);
  const out: { before: number; lines: Line[] }[] = [];
  let at = 0;
  for (const part of f.parts) {
    const lines = part.lines.map((l) => ({ ...l, text: fillLine(l.text, fields), ...styleFor(part, l) }));
    if (!chosen.has(part.id)) {
      // An existing part: what follows it in the template goes after it.
      if (part.place !== "front") continue;
      const last = part.section ? p.inSection.lastIndexOf(part.section) : open.length ? open[open.length - 1]! : -1;
      if (last >= 0) at = Math.max(at, last + 1);
      continue;
    }
    const bib = p.inSection.indexOf("kaynakca");
    const before = part.place === "front" ? at : part.place === "end" || bib < 0 ? paras.length : bib;
    const same = out.find((x) => x.before === before);
    if (same) same.lines.push(...lines);
    else out.push({ before, lines });
  }
  return out;
}

/** The header and footer lines with the fields filled in; `{sayfa}` stays for Word's field. */
export const fillPageLines = (f: FrontMatter, fields: Fields): PageLine[] =>
  (f.pageLines ?? []).map((l) => ({ ...l, text: l.text.split("{sayfa}").map((x) => fillLine(x, fields)).join("{sayfa}") }));

/** What Künye wrote as front matter, kept in the document so that it can be taken out again. */
export interface FrontRecord {
  readonly journal: string;
  /** Each run of paragraphs: its hidden bookmark, its paragraphs and its table cells. */
  readonly blocks: readonly { readonly mark: string; readonly texts: readonly string[] }[];
  readonly pageLines?: readonly { readonly where: PageLine["where"]; readonly pages: PageLine["pages"]; readonly text: string }[];
}

const plain = (s: string) => s.replace(/[\s\f\v\u0007]+/g, " ").trim();

/** The texts in a block that Künye did not write: the user's, never deleted without asking. */
export function ownWords(texts: readonly string[], block: { readonly texts: readonly string[] }): boolean[] {
  const ours = new Set(block.texts.map(plain));
  return texts.map((t) => plain(t) !== "" && !ours.has(plain(t)));
}

/** A header still as Künye wrote it; Word shows a number where `{sayfa}` was. */
export function samePageLine(now: string, text: string): boolean {
  const [a, ...rest] = plain(text).split("{sayfa}");
  const n = plain(now);
  if (!rest.length) return n === a;
  const b = rest.join("");
  return n.startsWith(a!.trimEnd()) && n.endsWith(b.trimStart()) && /^\s*(?:\d*|PAGE.*)\s*$/.test(n.slice(a!.trimEnd().length, n.length - b.trimStart().length));
}
