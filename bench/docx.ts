/**
 * Test documents for real Word: theses of an estimated page count with footnote citations.
 *
 *   npm run bench:docx                     every page profile (s100 … s1500-yogun)
 *   npm run bench:docx -- --profile=s300   one profile
 *   npm run bench:docx -- --citations=1000 a citation-count document (pages from seven a page)
 *   npm run bench:docx -- --profile=s700-5000 --beklenen
 *                                          also the expected footnote texts of the guide's steps
 *
 * Yellow ⟦K…⟧ marker paragraphs show where each real-Word scenario step is done
 * (bench/lib/realword.ts, docs/GERCEK-WORD-PERFORMANS.md).
 *
 * Output: dist/bench-docs/<profile>.docx (generated, not committed: the same seed gives the
 * same document on every machine).
 *
 * The citations are fields in the footnotes in the widely used reference-manager format
 * (ADDIN ZOTERO_ITEM CSL_CITATION with itemData; a ZOTERO_BIBL field at the end), the
 * format Künye converts with "Künye atıflarına çevir". This avoids writing Künye's document
 * settings by hand: the converted document is then a real Künye document, built by Künye in
 * Word. Body text is dense Turkish prose with Arabic quotations (one in five paragraphs).
 *
 * Page counts are an estimate (bench/lib/corpus.ts, WORDS_PER_PAGE). Word's own pagination
 * (status bar, after the document has been laid out) is what the measurement record states.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { strToU8, zipSync } from "fflate";
import { execSync } from "node:child_process";
import { PAGE_PROFILES, type PageProfile } from "./lib/corpus.js";
import { zararliBibtex, zararliCslJson, zararliRis } from "./lib/zararli.js";
import { expectations, expectationsMarkdown, freshWorksJson, layout, plan, type Layout, type Plan } from "./lib/realword.js";

/** Real-Word profiles beyond the page profiles: the 700-page thesis with 5.000 citations (Adım 6). */
const EXTRA_PROFILES: readonly PageProfile[] = [{ id: "s700-5000", pages: 700, citations: 5000 }];

const args = new Map(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=") as [string, string?]).map(([k, v]) => [k, v ?? "1"]));
const profiles: PageProfile[] = args.get("citations")
  ? [{ id: `a${args.get("citations")}`, citations: Number(args.get("citations")), pages: Math.round(Number(args.get("citations")) / 7) }]
  : args.get("profile")
    ? [...PAGE_PROFILES, ...EXTRA_PROFILES].filter((p) => p.id === args.get("profile"))
    : [...PAGE_PROFILES, ...EXTRA_PROFILES];
if (!profiles.length) throw new Error("Bilinmeyen profil.");

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const run = (text: string, rPr = "") => `<w:r>${rPr ? `<w:rPr>${rPr}</w:rPr>` : ""}<w:t xml:space="preserve">${esc(text)}</w:t></w:r>`;

/** A complex field: instruction in chunks (Word's own fields split it too), then the shown text. */
function field(instr: string, shown: string, rPr = ""): string {
  const r = rPr ? `<w:rPr>${rPr}</w:rPr>` : "";
  const parts: string[] = [];
  for (let i = 0; i < instr.length; i += 200) parts.push(`<w:r>${r}<w:instrText xml:space="preserve">${esc(instr.slice(i, i + 200))}</w:instrText></w:r>`);
  return `<w:r>${r}<w:fldChar w:fldCharType="begin"/></w:r>${parts.join("")}<w:r>${r}<w:fldChar w:fldCharType="separate"/></w:r>${run(shown, rPr)}<w:r>${r}<w:fldChar w:fldCharType="end"/></w:r>`;
}

const W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

function build(p: PageProfile): { bytes: Uint8Array; words: number; refs: number; works: number; layout: Layout; plan: Plan } {
  const L = layout(p);
  const P = plan(L);
  const t = L.thesis;

  // Footnotes: one citation field each.
  const notes = L.codes.map((code, i) => `<w:footnote w:id="${i + 1}"><w:p><w:pPr><w:pStyle w:val="FootnoteText"/></w:pPr><w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteRef/></w:r>${run(" ")}${field(code, L.shown[i]!)}</w:p></w:footnote>`);

  // Body: the layout's paragraphs, a heading every forty, the scenario markers (yellow) before theirs.
  const marker = (text: string) => `<w:p><w:pPr><w:keepNext/></w:pPr>${run(text, '<w:b/><w:highlight w:val="yellow"/>')}</w:p>`;
  const markersAt = new Map<number, string[]>();
  for (const m of P.markers) markersAt.set(m.beforePara, [...(markersAt.get(m.beforePara) ?? []), m.text]);
  const body: string[] = [
    `<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr>${run(`Performans deneme belgesi ${p.id}`)}</w:p>`,
    `<w:p>${run(`Yapay metin: ≈${p.pages} sayfa (tahmin), ${p.citations} dipnot. Gerçek sayfa sayısı Word'ün durum çubuğundan okunur. Sarı ⟦K…⟧ satırları ölçüm adımlarının yeridir (Ctrl+F ile ⟦K aratın); adımların sırası ve ayrıntısı kılavuzdadır.`)}</w:p>`,
  ];
  L.paras.forEach((para, i) => {
    if (i % 40 === 0) body.push(`<w:p><w:pPr><w:pStyle w:val="Heading2"/></w:pPr>${run(`Bölüm ${i / 40 + 1}`)}</w:p>`);
    for (const m of markersAt.get(i) ?? []) body.push(marker(m));
    const parts = para.pieces.map((x) => ("note" in x ? `<w:r><w:rPr><w:rStyle w:val="FootnoteReference"/></w:rPr><w:footnoteReference w:id="${x.note}"/></w:r>` : run(x.text)));
    body.push(`<w:p><w:pPr><w:jc w:val="both"/></w:pPr>${parts.join("")}</w:p>`);
  });
  for (const m of markersAt.get(L.paras.length) ?? []) body.push(marker(m));
  const words = L.words;
  body.push(`<w:p><w:pPr><w:pStyle w:val="Heading1"/></w:pPr>${run("Kaynakça")}</w:p>`);
  body.push(`<w:p>${field('ADDIN ZOTERO_BIBL {"uncited":[],"omitted":[],"custom":[]} CSL_BIBLIOGRAPHY', "Kaynakça Künye ile oluşturulacak.")}</w:p>`);

  const files: Record<string, Uint8Array> = {
    "[Content_Types].xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/><Override PartName="/word/footnotes.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footnotes+xml"/><Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/></Types>`),
    "_rels/.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`),
    "word/_rels/document.xml.rels": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footnotes" Target="footnotes.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/></Relationships>`),
    "word/settings.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:settings ${W}><w:footnotePr><w:footnote w:id="-1"/><w:footnote w:id="0"/></w:footnotePr><w:defaultTabStop w:val="708"/><w:themeFontLang w:val="tr-TR" w:bidi="ar-SA"/></w:settings>`),
    // A4, 2,5 cm margins, Times New Roman 12 pt, 1,5 line spacing; footnotes 10 pt single.
    "word/styles.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:styles ${W}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Times New Roman"/><w:sz w:val="24"/><w:szCs w:val="24"/><w:lang w:val="tr-TR" w:bidi="ar-SA"/></w:rPr></w:rPrDefault><w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="360" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style><w:style w:type="paragraph" w:styleId="Heading1"><w:name w:val="heading 1"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:outlineLvl w:val="0"/></w:pPr><w:rPr><w:b/><w:sz w:val="28"/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="Heading2"><w:name w:val="heading 2"/><w:basedOn w:val="Normal"/><w:pPr><w:keepNext/><w:outlineLvl w:val="1"/></w:pPr><w:rPr><w:b/></w:rPr></w:style><w:style w:type="paragraph" w:styleId="FootnoteText"><w:name w:val="footnote text"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/><w:jc w:val="both"/></w:pPr><w:rPr><w:sz w:val="20"/><w:szCs w:val="20"/></w:rPr></w:style><w:style w:type="character" w:styleId="FootnoteReference"><w:name w:val="footnote reference"/><w:rPr><w:vertAlign w:val="superscript"/></w:rPr></w:style></w:styles>`),
    "word/footnotes.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:footnotes ${W}><w:footnote w:type="separator" w:id="-1"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:separator/></w:r></w:p></w:footnote><w:footnote w:type="continuationSeparator" w:id="0"><w:p><w:pPr><w:spacing w:after="0" w:line="240" w:lineRule="auto"/></w:pPr><w:r><w:continuationSeparator/></w:r></w:p></w:footnote>${notes.join("")}</w:footnotes>`),
    "word/document.xml": strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document ${W}><w:body>${body.join("")}<w:sectPr><w:footnotePr><w:numFmt w:val="decimal"/></w:footnotePr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1418" w:bottom="1418" w:left="1418" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>`),
  };
  return { bytes: zipSync(files, { level: 6 }), words, refs: t.refs, works: t.works.length, layout: L, plan: P };
}

mkdirSync("dist/bench-docs", { recursive: true });
// Güvenlik denetimi G8 (docs/GERCEK-WORD-KONTROL.md): sentetik zararlı kaynakça dosyaları.
writeFileSync("dist/bench-docs/zararli.json", zararliCslJson());
writeFileSync("dist/bench-docs/zararli.ris", zararliRis());
writeFileSync("dist/bench-docs/zararli.bib", zararliBibtex());
for (const p of profiles) {
  const t0 = performance.now();
  const d = build(p);
  const out = `dist/bench-docs/${p.id}.docx`;
  writeFileSync(out, d.bytes);
  console.log(`${out}: ≈${p.pages} sayfa (tahmin, ${d.words} sözcük), ${p.citations} dipnot, ${d.refs} kaynak gösterimi, ${d.works} eser, ${(d.bytes.length / 2 ** 20).toFixed(1)} MB, ${Math.round(performance.now() - t0)} ms`);
  if (args.has("beklenen")) {
    // The footnote texts each guide step should give in Künye (bench/lib/realword.ts).
    const t1 = performance.now();
    const styles = new URL("data/styles/", `file://${process.cwd()}/`);
    const locales = (l: string) => {
      try {
        return readFileSync(new URL(`locales-${l}.xml`, styles), "utf8");
      } catch {
        return undefined;
      }
    };
    const commit = (() => {
      try {
        return execSync("git rev-parse --short HEAD", { encoding: "utf8" }).trim();
      } catch {
        return "?";
      }
    })();
    const E = expectations(d.layout, d.plan, readFileSync(new URL("isnad-dipnotlu.csl", styles), "utf8"), locales);
    writeFileSync(`dist/bench-docs/beklenen-${p.id}.md`, expectationsMarkdown(d.layout, E, commit));
    writeFileSync(`dist/bench-docs/ek-kaynaklar-${p.id}.json`, freshWorksJson(d.plan));
    writeFileSync(`dist/bench-docs/beklenen-${p.id}.json`, JSON.stringify(E.map((e) => ({ id: e.step.id, totalNotes: e.totalNotes, changed: e.changed, bibliography: e.bibliography })), null, 1));
    console.log(`  beklenen-${p.id}.md: ${E.length} adım, ${Math.round(performance.now() - t1)} ms`);
  }
}
