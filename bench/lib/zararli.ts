/**
 * Sentetik zararlı kaynakça (W1.08 güvenlik denetimi). Hiçbir gerçek kayıt
 * değildir: alanlara betik, olay özniteliği, tehlikeli URL, denetim ve yön
 * karakterleri, aşırı uzun metin ve citeproc biçim etiketleri konur.
 * Birim testi (`test/zararli-veri.test.ts`) bunları içe aktarıp işler; gerçek
 * Word paketi aynı dosyaları elle denemek için taşır.
 */

/** Görünmesi gereken ama çalışmaması gereken metinler. */
export const PAYLOADS = {
  script: `<script>alert("künye")</script>`,
  img: `<img src=x onerror="alert(1)">`,
  svg: `<svg onload="alert(2)"><a xlink:href="javascript:alert(3)">x</a></svg>`,
  link: `<a href="javascript:alert(4)">tıkla</a>`,
  /** Görünmez yön çevirme (U+202E) ve sıfır genişlikli birleştirici. */
  bidi: "Ters\u202Ectxe.exe\u200D",
  /** Word metnine girmemesi gereken denetim karakterleri (NUL, dikey sekme, form besleme). */
  control: "Denetim\u0000\u000B\u000Ckarakteri",
  /** 200.000 karakterlik başlık: arayüz donmamalı, içe aktarma bitmeli. */
  long: "Uzun ".repeat(40_000),
} as const;

/** Biçimlendirme olmadan bırakılması gereken URL'ler. */
export const BAD_URLS = ["javascript:alert(5)", " JaVaScRiPt:alert(6)", "java\tscript:alert(7)", "data:text/html,<script>alert(8)</script>", "vbscript:msgbox(9)", "file:///C:/Windows/win.ini"] as const;

interface Rec {
  id: string;
  title: string;
  family: string;
  given: string;
  url: string;
  publisher: string;
}

const RECS: Rec[] = [
  { id: "ZARARLI1", title: `Betikli Başlık ${PAYLOADS.script}`, family: `Müellif${PAYLOADS.img}`, given: "Ali", url: BAD_URLS[0], publisher: PAYLOADS.link },
  { id: "ZARARLI2", title: `SVG Başlık ${PAYLOADS.svg}`, family: "Yazar", given: `Veli${PAYLOADS.script}`, url: BAD_URLS[1], publisher: "Yayınevi" },
  { id: "ZARARLI3", title: PAYLOADS.bidi, family: "Yön", given: "Deneme", url: BAD_URLS[2], publisher: PAYLOADS.control },
  { id: "ZARARLI4", title: "Veri adresli eser", family: "Adres", given: "Deneme", url: BAD_URLS[3], publisher: "Yayınevi" },
  { id: "ZARARLI5", title: "VBScript adresli eser", family: "Adres", given: "İkinci", url: BAD_URLS[4], publisher: "Yayınevi" },
  { id: "ZARARLI6", title: PAYLOADS.long, family: "Uzun", given: "Deneme", url: BAD_URLS[5], publisher: "Yayınevi" },
];

/** CSL JSON (içe aktarma: CSL JSON). */
export function zararliCslJson(): string {
  return JSON.stringify(
    RECS.map((r) => ({
      id: r.id,
      type: "book",
      title: r.title,
      author: [{ family: r.family, given: r.given }],
      publisher: r.publisher,
      "publisher-place": "İstanbul",
      issued: { "date-parts": [[2001]] },
      URL: r.url,
      note: `Not: ${PAYLOADS.script}`,
    })),
    null,
    2,
  );
}

/** RIS (içe aktarma: RIS). Satır sonu karakteri içermeyen alanlar kullanılır. */
export function zararliRis(): string {
  const one = (r: Rec) => ["TY  - BOOK", `TI  - ${r.title}`, `AU  - ${r.family}, ${r.given}`, `PB  - ${r.publisher}`, "CY  - İstanbul", "PY  - 2001", `UR  - ${r.url}`, `N1  - ${PAYLOADS.img}`, "ER  - "].join("\r\n");
  return RECS.map(one).join("\r\n\r\n") + "\r\n";
}

/** BibTeX (içe aktarma: BibTeX). Süslü parantez ve ters bölü dengesini bozmayan yükler. */
export function zararliBibtex(): string {
  const esc = (s: string) => s.replace(/[{}\\]/g, "");
  return RECS.slice(0, 5)
    .map((r) => `@book{${r.id.toLowerCase()},\n  title = {${esc(r.title)}},\n  author = {${esc(r.family)}, ${esc(r.given)}},\n  publisher = {${esc(r.publisher)}},\n  address = {İstanbul},\n  year = {2001},\n  url = {${esc(r.url)}}\n}`)
    .join("\n\n");
}
