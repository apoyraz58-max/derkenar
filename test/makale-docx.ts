/** A small article as a .docx, the way Word writes one: styles, notes, Künye's controls, a wide section. */
import { strToU8, zipSync } from "fflate";

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
export const t = (text: string, rPr = "") => `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ""}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;
export const p = (inner: string, pPr = "") => `<w:p>${pPr ? `<w:pPr>${pPr}</w:pPr>` : ""}${inner.startsWith("<") ? inner : inner ? t(inner) : ""}</w:p>`;
const h = (level: number, text: string) => p(text, `<w:pStyle w:val="Heading${level}"/>`);
const note = (id: number) => `<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteReference w:id="${id}"/></w:r>`;
const LONG = "Usul ilminin teşekkülü hakkında yapılan çalışmalar, erken dönem metinlerinin tasnifi ve bu metinlerdeki kavramların gelişimi etrafında yoğunlaşmıştır. ";
const cc = (tag: string, inner: string) => `<w:sdt><w:sdtPr><w:tag w:val="${tag}"/></w:sdtPr><w:sdtContent>${inner}</w:sdtContent></w:sdt>`;

const PORTRAIT = '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/>';

export const TITLE = "Fıkıh Usulünde İstihsan";
export const ARTICLE: readonly string[] = [
  p(TITLE, '<w:jc w:val="center"/>'),
  p("Deneme Yazarı"),
  p("Öz", '<w:pStyle w:val="Heading1"/>'),
  p(t("Bu makale ") + t("istihsan", "<w:i/>") + t(" kavramını inceler ve sonuçlarını tartışır.")),
  p("Anahtar Kelimeler: Fıkıh, Usul, İstihsan"),
  p("Istihsan in Islamic Legal Theory", '<w:jc w:val="center"/>'),
  p("Abstract: This article examines the concept of istihsan and discusses its results."),
  p("Keywords: Fiqh, Usul, Istihsan"),
  h(1, "Giriş"),
  p(t(LONG.repeat(4)) + cc("DERKENAR:CITE:a1", note(2)) + t(" Sonraki cümle.")),
  p(t(LONG.repeat(3)) + t("قال الشافعي", '<w:rFonts w:cs="Traditional Arabic"/><w:rtl/>') + t(" sözü."), '<w:spacing w:line="480" w:lineRule="auto"/>'),
  h(2, "1.1. Kavramın Gelişimi"),
  p(LONG.repeat(5)),
  p(LONG, `<w:sectPr>${PORTRAIT}</w:sectPr>`),
  p("Alıntı metni burada, iki yandan içeridedir.", '<w:ind w:left="567" w:right="567"/>'),
  `<w:tbl><w:tblPr><w:tblW w:w="0" w:type="auto"/></w:tblPr><w:tblGrid><w:gridCol w:w="4000"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="4000" w:type="dxa"/></w:tcPr>${p("Hücre metni")}</w:tc></w:tr></w:tbl>`,
  p(LONG.repeat(2) , '<w:sectPr><w:pgSz w:w="16838" w:h="11906" w:orient="landscape"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr>'),
  h(1, "Sonuç"),
  p(LONG.repeat(3)),
  h(1, "Kaynakça"),
  cc("DERKENAR:BIBL", p("Topaloğlu, Bekir. Kelâm Terimleri Sözlüğü. İstanbul: İSAM Yayınları, 2010.") + p("Yazır, Elmalılı Muhammed Hamdi. Hak Dini Kur’an Dili. İstanbul: Eser Neşriyat, 1979.")),
];

const REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const CT = "application/vnd.openxmlformats-officedocument.wordprocessingml";
const STYLES = `<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Arial"/><w:sz w:val="22"/><w:szCs w:val="22"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="259" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style>${[1, 2, 3].map((n) => `<w:style w:type="paragraph" w:styleId="Heading${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:spacing w:before="240"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:color w:val="2F5496"/><w:sz w:val="32"/></w:rPr></w:style>`).join("")}<w:style w:type="paragraph" w:styleId="FootnoteText"><w:name w:val="footnote text"/><w:basedOn w:val="Normal"/><w:rPr><w:sz w:val="20"/></w:rPr></w:style></w:styles>`;
const X = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';

export interface Parts {
  readonly styles?: string;
  readonly footnotes?: string;
  readonly section?: string;
  /** Extra parts: path → [text, content type]; a relationship is made when `rel` is given. */
  readonly extra?: Readonly<Record<string, { readonly text: string; readonly type?: string; readonly rel?: string; readonly id?: string }>>;
  readonly settings?: string;
}

export function docx(blocks: readonly string[], parts: Parts = {}): Uint8Array {
  const extra = Object.entries(parts.extra ?? {});
  const files: Record<string, string> = {
    "[Content_Types].xml": `${X}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="${CT}.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="${CT}.styles+xml"/><Override PartName="/word/footnotes.xml" ContentType="${CT}.footnotes+xml"/><Override PartName="/word/settings.xml" ContentType="${CT}.settings+xml"/>${extra.filter(([, x]) => x.type).map(([k, x]) => `<Override PartName="/${k}" ContentType="${x.type}"/>`).join("")}</Types>`,
    "_rels/.rels": `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`,
    "word/_rels/document.xml.rels": `${X}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/styles" Target="styles.xml"/><Relationship Id="rId2" Type="${REL}/footnotes" Target="footnotes.xml"/><Relationship Id="rId3" Type="${REL}/settings" Target="settings.xml"/>${extra.filter(([, x]) => x.rel).map(([k, x]) => `<Relationship Id="${x.id}" Type="${REL}/${x.rel}" Target="${k.replace(/^word\//, "")}"/>`).join("")}</Relationships>`,
    "word/document.xml": `${X}<w:document ${W}><w:body>${blocks.join("")}<w:sectPr>${parts.section ?? PORTRAIT}</w:sectPr></w:body></w:document>`,
    "word/styles.xml": X + (parts.styles ?? STYLES),
    "word/settings.xml": `${X}<w:settings ${W}>${parts.settings ?? '<w:zoom w:percent="100"/><w:compat/>'}</w:settings>`,
    "word/footnotes.xml": `${X}<w:footnotes ${W}><w:footnote w:type="separator" w:id="-1"><w:p><w:r><w:separator/></w:r></w:p></w:footnote><w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>${parts.footnotes ?? `<w:footnote w:id="2">${p('<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteRef/></w:r>' + t(" Bekir Topaloğlu, Kelâm Terimleri Sözlüğü (İstanbul: İSAM, 2010), 45."), '<w:pStyle w:val="FootnoteText"/>')}</w:footnote>`}</w:footnotes>`,
    ...Object.fromEntries(extra.map(([k, x]) => [k, x.text])),
  };
  return zipSync(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, strToU8(v)])));
}

// ---------------------------------------------------------------- the template

const F = (n: number, cs = n) => `<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Traditional Arabic"/><w:sz w:val="${n}"/><w:szCs w:val="${cs}"/>`;
const NARROW = '<w:spacing w:before="0" w:after="0" w:line="240" w:lineRule="auto"/><w:ind w:left="567" w:right="567"/><w:jc w:val="both"/>';
const CENTER = '<w:spacing w:before="240" w:after="240" w:line="360" w:lineRule="auto"/><w:jc w:val="center"/>';
const HEAD = '<w:spacing w:before="240" w:after="120" w:line="240" w:lineRule="auto"/><w:ind w:left="567"/>';
const BODY = '<w:spacing w:before="120" w:after="120" w:line="300" w:lineRule="auto"/><w:ind w:firstLine="567"/><w:jc w:val="both"/>';
const star = (id: number) => `<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteReference w:customMarkFollows="1" w:id="${id}"/><w:t>*</w:t></w:r>`;
export const FRONT = [
  p(t("Makale Adını Buraya Yazınız", `<w:b/>${F(26)}`) + star(1), CENTER),
  p(t("Yazar Ad Soyad", F(24)) + star(2), '<w:jc w:val="right"/>'),
  p(t("Öz", `<w:b/>${F(18)}`), NARROW),
  p(t("Özet buraya yazılmalı-yapıştırılmalı. Özet buraya yazılmalı.", F(18)), NARROW),
  p(t("Anahtar Kelimeler: ", `<w:b/>${F(18)}`) + t("Anahtar Kelime, Anahtar Kelime", F(18)), NARROW),
  p(t("Manuscript Title", `<w:b/>${F(26)}`), CENTER),
  p(t("Abstract", `<w:b/>${F(18)}`), NARROW),
  p(t("The abstract should be written and pasted here.", F(18)), NARROW),
  p(t("Key Words: ", `<w:b/>${F(18)}`) + t("Keyword, Keyword", F(18)), NARROW),
  p(t("عنوان", `<w:bCs/>${F(26)}<w:rtl/>`), `<w:bidi/>${CENTER}`),
  p(t("الملخص", `<w:bCs/>${F(18)}<w:rtl/>`), `<w:bidi/>${NARROW}`),
  p(t("اكتب الملخص هنا اكتب الملخص هنا", `${F(18)}<w:rtl/>`), `<w:bidi/>${NARROW}`),
  p(t("الكلمات المفتاحية : ", `${F(18)}<w:rtl/>`) + t("الكلمات", `${F(18)}<w:rtl/>`), `<w:bidi/>${NARROW}`),
  `<w:tbl><w:tblPr><w:tblStyle w:val="Kutu"/><w:tblW w:w="0" w:type="auto"/></w:tblPr><w:tblGrid><w:gridCol w:w="3000"/></w:tblGrid><w:tr><w:tc><w:tcPr><w:tcW w:w="3000" w:type="dxa"/></w:tcPr>${p(t("Geliş Tarihi: xx.xx.202x", F(16)))}</w:tc></w:tr></w:tbl>`,
  p('<w:r><w:br w:type="page"/></w:r>'),
];
const SAMPLE = "Makale metni buraya yazılacak ya da yapıştırılacak. Makale metni buraya yazılacak ya da yapıştırılacak. ";
export const BODYTEXT = [
  p(t("Giriş", `<w:b/>${F(22)}`), HEAD),
  p(t(SAMPLE, F(21)) + '<w:r><w:rPr><w:vertAlign w:val="superscript"/></w:rPr><w:footnoteReference w:id="3"/></w:r>', BODY),
  p(t("Kaynakça", `<w:b/>${F(22)}`), HEAD),
  p(t("Soyad, Ad. Eser Adı. Basım Yeri: Yayınevi, Yıl.", F(18)), '<w:spacing w:before="120" w:after="120"/><w:ind w:left="567" w:hanging="567"/>'),
];
const templateNote = (id: number, text: string) => `<w:footnote w:id="${id}">${p(t(text, F(16)), '<w:spacing w:after="0" w:line="240" w:lineRule="auto"/>')}</w:footnote>`;
const CTW = "application/vnd.openxmlformats-officedocument.wordprocessingml";
/** A journal's template in the shape of a real one. */
export const template = (blocks = [...FRONT, ...BODYTEXT], settings?: string) => docx(blocks, {
  footnotes: templateNote(1, "Tezden türetilmiş ise belirtilmelidir.") + templateNote(2, "Unvan, Üniversite, ORCID.") + templateNote(3, "Dipnotlar İSNAD Atıf Sistemine göre verilmelidir."),
  styles: `<w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:sz w:val="24"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="table" w:styleId="Kutu"><w:name w:val="Kutu"/><w:tblPr/></w:style></w:styles>`,
  section: '<w:headerReference w:type="default" r:id="rId8"/><w:footerReference w:type="default" r:id="rId9"/><w:pgSz w:w="9072" w:h="13325"/><w:pgMar w:top="1418" w:right="1134" w:bottom="1134" w:left="1134" w:header="1134" w:footer="567" w:gutter="0"/><w:titlePg/>',
  settings,
  extra: {
    "word/header1.xml": { text: `${X}<w:hdr ${W}>${p(t("Usul Örnek Dergisi 1 (2026)", F(16)), '<w:jc w:val="right"/>')}</w:hdr>`, type: `${CTW}.header+xml`, rel: "header", id: "rId8" },
    "word/footer1.xml": { text: `${X}<w:ftr ${W}><w:p><w:fldSimple w:instr="PAGE"><w:r><w:t>7</w:t></w:r></w:fldSimple></w:p></w:ftr>`, type: `${CTW}.footer+xml`, rel: "footer", id: "rId9" },
  },
});
