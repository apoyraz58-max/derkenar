/**
 * The article in the journal's own template (W6.02). The template is made here, in the shape of a
 * real one: own paper size, narrow abstracts, an Arabic abstract, a table, "*" notes, a first page
 * without number. Journals' files are not in the repository.
 */
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import { strFromU8, unzipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { journalById } from "../src/core/dergiler.js";
import { type Fitted, fitToTemplate } from "../src/addin/dergisablon.js";
import { ARTICLE, BODYTEXT, FRONT, TITLE, docx, p, t, template } from "./makale-docx.js";

const xml = {
  parse: (s: string) => new DOMParser().parseFromString(s, "text/xml") as unknown as Document,
  serialize: (d: Document) => new XMLSerializer().serializeToString(d as never),
};
const article = docx(ARTICLE);
const read = (r: Fitted) => {
  const files = unzipSync(r.bytes);
  const doc = xml.parse(strFromU8(files["word/document.xml"]!));
  const paras = Array.from(doc.getElementsByTagName("w:p"));
  const text = (e: Element) => Array.from(e.getElementsByTagName("w:t")).map((x) => x.textContent).join("");
  return { files, doc, paras, text, all: paras.map(text), find: (s: string) => paras.find((x) => text(x).startsWith(s))! };
};
const attr = (e: Element, tag: string, a: string) => e.getElementsByTagName(tag)[0]?.getAttribute(a) ?? null;

describe("şablonun kendisine yerleştirme", () => {
  const before = article.slice();
  const r = fitToTemplate(article, template(), xml);
  const o = read(r);

  it("bütün denetimlerden geçer ve makalenin aslına dokunmaz", () => {
    expect(r.checks.filter((c) => !c.ok)).toEqual([]);
    expect(article).toEqual(before);
  });

  it("kâğıt, kenar, üst ve alt yazı şablondandır; ilk sayfa ayrıdır", () => {
    const sections = Array.from(o.doc.getElementsByTagName("w:sectPr"));
    const last = sections[sections.length - 1]!;
    expect([attr(last, "w:pgSz", "w:w"), attr(last, "w:pgSz", "w:h"), attr(last, "w:pgMar", "w:left"), attr(last, "w:pgMar", "w:top")]).toEqual(["9072", "13325", "1134", "1418"]);
    expect(last.getElementsByTagName("w:titlePg")).toHaveLength(1);
    expect(Object.keys(o.files).filter((n) => /kunye\d+_(?:header|footer)/.test(n) && !n.includes("_rels"))).toHaveLength(2);
    expect(r.checks.find((c) => c.label === "Üst ve alt yazılar")?.detail).toContain("2 parça");
  });

  it("yatay kesim yatay kalır, kâğıdı şablonun kâğıdıdır", () => {
    const wide = Array.from(o.doc.getElementsByTagName("w:sectPr")).filter((s) => attr(s, "w:pgSz", "w:orient") === "landscape");
    expect(wide.map((s) => [attr(s, "w:pgSz", "w:w"), attr(s, "w:pgSz", "w:h")])).toEqual([["13325", "9072"]]);
  });

  it("öz, başlık ve yazar şablondaki yerine yazılır; örnek metin kalmaz", () => {
    const at = (s: string) => o.all.findIndex((x) => x.startsWith(s));
    const order = [TITLE, "Deneme Yazarı", "Öz", "Bu makale istihsan", "Anahtar Kelimeler: Fıkıh", "Istihsan in", "Abstract", "This article", "Key Words: Fiqh", "عنوان", "الملخص", "Giriş"].map(at);
    expect(order.every((x, i) => x >= 0 && (!i || x > order[i - 1]!))).toBe(true);
    expect(o.all.join("\n")).not.toMatch(/buraya yazılmalı|should be written|Makale Adını|Anahtar Kelime,/);
    expect(attr(o.find("Bu makale"), "w:ind", "w:left")).toBe("567");
    expect(attr(o.find("Bu makale"), "w:ind", "w:right")).toBe("567");
    expect(o.find("Bu makale").getElementsByTagName("w:i").length).toBe(1);
    // The template's "*" stays on the title and the author.
    expect(o.text(o.paras[0]!)).toBe(`${TITLE}*`);
  });

  it("Arapça öz bloğu gelir ve doldurulacağı söylenir", () => {
    const a = o.find("اكتب الملخص");
    expect(a.getElementsByTagName("w:bidi")).toHaveLength(1);
    expect(attr(a, "w:rFonts", "w:cs")).toBe("Traditional Arabic");
    expect(r.todo[0]).toContain("Arapça öz");
  });

  it("makalede Arapça öz varsa yerine yazılır", () => {
    const own = [...ARTICLE.slice(0, 8), p("الاستحسان في أصول الفقه"), p("الملخص: يتناول هذا البحث مفهوم الاستحسان"), ...ARTICLE.slice(8)];
    const x = fitToTemplate(docx(own), template(), xml);
    const y = read(x);
    expect(x.checks.filter((c) => !c.ok)).toEqual([]);
    expect(y.all.join("\n")).not.toContain("اكتب الملخص");
    expect(attr(y.find("يتناول هذا البحث").getElementsByTagName("w:r")[0]!, "w:szCs", "w:val")).toBe("18");
    expect(y.all).toContain("الاستحسان في أصول الفقه");
  });

  it("ana metin, başlık, kaynakça ve dipnot şablonun örneğiyle aynı düzendedir", () => {
    const b = o.find("Usul ilminin");
    expect([attr(b, "w:spacing", "w:line"), attr(b, "w:ind", "w:firstLine"), attr(b, "w:jc", "w:val"), attr(b, "w:sz", "w:val"), attr(b, "w:rFonts", "w:ascii")]).toEqual(["300", "567", "both", "21", "Times New Roman"]);
    const h = o.find("1.1. Kavramın");
    expect([attr(h, "w:pStyle", "w:val"), attr(h, "w:ind", "w:left"), attr(h, "w:sz", "w:val"), attr(h, "w:color", "w:val")]).toEqual(["Heading2", "567", "22", "auto"]);
    expect(attr(o.find("Topaloğlu, Bekir"), "w:ind", "w:hanging")).toBe("567");
    const notes = xml.parse(strFromU8(o.files["word/footnotes.xml"]!));
    const list = Array.from(notes.getElementsByTagName("w:footnote")).filter((e) => !e.getAttribute("w:type"));
    expect(list.map(o.text).map((s) => s.trim().slice(0, 6))).toEqual(["Tezden", "Unvan,", "Bekir "]);
    expect(attr(list[2]!, "w:sz", "w:val")).toBe("16");
    // Every reference has its note.
    const ids = new Set(list.map((e) => e.getAttribute("w:id")));
    expect(Array.from(o.doc.getElementsByTagName("w:footnoteReference")).map((e) => e.getAttribute("w:id")).every((i) => ids.has(i))).toBe(true);
  });

  it("Künye'nin atıfları, Arapça sözcükler ve tablo olduğu gibi kalır", () => {
    expect(Array.from(o.doc.getElementsByTagName("w:tag")).map((e) => e.getAttribute("w:val"))).toEqual(["DERKENAR:CITE:a1", "DERKENAR:BIBL"]);
    const run = Array.from(o.doc.getElementsByTagName("w:r")).find((e) => o.text(e) === "قال الشافعي")!;
    expect(run.getElementsByTagName("w:sz")).toHaveLength(0);
    expect(o.find("Hücre metni").getElementsByTagName("w:spacing")).toHaveLength(0);
    expect(attr(o.find("Alıntı metni"), "w:ind", "w:right")).toBe("567");
  });

  it("çift sayfa ayrımı ayarı doğru yere yazılır", () => {
    const x = read(fitToTemplate(article, template(undefined, "<w:evenAndOddHeaders/><w:compat/>"), xml));
    expect(strFromU8(x.files["word/settings.xml"]!)).toMatch(/<w:zoom[^>]*\/><w:evenAndOddHeaders\/><w:compat\/>/);
  });

  it("örnek metni olmayan şablonda derginin yazılı kuralları kullanılır, yoksa biçime dokunulmaz", () => {
    const with_ = fitToTemplate(article, template(FRONT), xml, journalById("usul"));
    expect(with_.checks.find((c) => c.label === "Makalenin metni")?.detail).toContain("derginin");
    const without = fitToTemplate(article, template(FRONT), xml);
    expect(without.checks.find((c) => c.label === "Makalenin metni")?.ok).toBe(false);
    expect(read(without).find("Usul ilminin").getElementsByTagName("w:ind")).toHaveLength(0);
  });

  it("yerini bulamayan satır atılmaz, bildirilir", () => {
    const x = fitToTemplate(docx([ARTICLE[0]!, ARTICLE[1]!, p("Bu çalışma bir bildiriden üretilmiştir."), ...ARTICLE.slice(2)]), template(), xml);
    expect(read(x).all).toContain("Bu çalışma bir bildiriden üretilmiştir.");
    expect(x.todo.join()).toContain("Bu çalışma bir bildiriden");
  });

  it("yanlış dosya, eski .doc ve ikinci kez yerleştirme açıklamayla durur", () => {
    expect(() => fitToTemplate(article, docx([p("Telif hakkı devir formu")]), xml)).toThrow(/makale şablonunu seçin/);
    expect(() => fitToTemplate(article, new Uint8Array([0xd0, 0xcf, 0x11, 0xe0]), xml)).toThrow(/\.docx olarak kaydedin/);
    expect(() => fitToTemplate(article, new Uint8Array([1, 2, 3]), xml)).toThrow(/okunamadı/);
    expect(() => fitToTemplate(r.bytes, template(), xml)).toThrow(/Özgün makalenizi/);
  });

  it("şablondaki dış bağlantılı resim ve gömülü nesne taşınmaz", () => {
    const bad = p('<w:r><w:object><o:OLEObject xmlns:o="urn:schemas-microsoft-com:office:office" r:id="rId77"/></w:object></w:r><w:r><w:drawing><a:blip xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" r:link="rId78"/></w:drawing></w:r>');
    const x = read(fitToTemplate(article, template([bad, ...FRONT, ...BODYTEXT]), xml));
    expect(strFromU8(x.files["word/document.xml"]!)).not.toMatch(/OLEObject|rId7[78]|a:blip/);
  });
});

describe("şablonun yazara notları, kapak ve anahtar kelimeler", () => {
  const red = (s: string) => p(t(s, '<w:color w:val="FF0000"/>'));
  const center = '<w:jc w:val="center"/>';
  // The shape of Cumhuriyet İlahiyat's template: a cover with the sample titles, no keywords.
  const cover = [
    red("Sn. Hocam,"), red("Makalenizi dergi şablonuna uyumlu hale getirebilirsiniz."),
    p("Örnek Bir Âlimin Hayatı ve Eserleri", center), p("The Life and Works of a Sample", center),
    red("Makale içerisinde yazarın kimliğini ifşa edecek hiçbir bilgi bulunmamalıdır."),
    p("The Life and Works of a Sample", center), p("Abstract:"), p(""),
    p("Örnek Bir Âlimin Hayatı ve Eserleri", center), p("Öz:"), p(""),
  ];
  const tail = [p(t("Extended Abstract", "<w:b/>")), p(""), red("Önemli Uyarılar"), p("Hacim 10.000 kelimeyi aşmamalıdır.")];
  const signed = docx([ARTICLE[0]!, p(t("Deneme Yazarı") + '<w:r><w:footnoteReference w:id="5"/></w:r>'), ...ARTICLE.slice(2)], {
    footnotes: `<w:footnote w:id="2">${p("Kaynak dipnotu.")}</w:footnote><w:footnote w:id="5">${p("Dr., Örnek Üniversitesi, ornek@example.org")}</w:footnote>`,
    extra: { "docProps/core.xml": { text: '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:creator>Deneme Yazarı</dc:creator><cp:lastModifiedBy>Deneme Yazarı</cp:lastModifiedBy></cp:coreProperties>', type: "application/vnd.openxmlformats-package.core-properties+xml" } },
  });
  const r = fitToTemplate(signed, template([...cover, ...BODYTEXT, ...tail]), xml);
  const o = read(r);
  const full = o.all.filter((x) => x.trim());

  it("kapaktaki ve özlerin üstündeki makale adları makalenin adlarıdır", () => {
    expect(r.checks.filter((c) => !c.ok)).toEqual([]);
    expect(full.slice(0, 10)).toEqual([TITLE, "Istihsan in Islamic Legal Theory", "Istihsan in Islamic Legal Theory", "Abstract:", "This article examines the concept of istihsan and discusses its results.", "Keywords: Fiqh, Usul, Istihsan", TITLE, "Öz:", "Bu makale istihsan kavramını inceler ve sonuçlarını tartışır.", "Anahtar Kelimeler: Fıkıh, Usul, İstihsan"]);
  });

  it("yazara yönelik kırmızı notlar ve sondaki uyarı listesi çıkar, söylenir; geniş özet başlığı kalır", () => {
    expect(full.join("\n")).not.toMatch(/Hocam|getirebilirsiniz|ifşa|Uyarılar|Hacim/);
    expect(full.at(-1)).toBe("Extended Abstract");
    expect(r.checks.find((c) => c.label === "Çıkarılan uyarılar")?.detail).toContain("5 açıklama satırı");
  });

  it("yazar kimliği istemeyen dergide ad, dipnotu ve dosya özelliği çıkar; öteki dipnot kalır", () => {
    const every = Object.entries(o.files).filter(([n]) => n.endsWith(".xml")).map(([, b]) => strFromU8(b)).join("\n");
    expect(every).not.toMatch(/Deneme Yazarı|ornek@example/);
    expect(every).toContain("Kaynak dipnotu.");
    expect(r.checks.find((c) => c.label === "Yazar bilgisi çıkarıldı")?.detail).toContain("“Deneme Yazarı” ve 1 dipnotu");
  });

  it("yazar yeri olan şablonda ad kalır; doldurulacak bölümün açıklaması silinmez", () => {
    const x = read(fitToTemplate(signed, template([...FRONT.slice(0, 5), p(t("Öne Çıkanlar", "<w:b/>")), red("En az dört cümle yazılmalıdır."), ...FRONT.slice(5), ...BODYTEXT]), xml));
    expect(x.all.join("\n")).toContain("Deneme Yazarı");
    expect(x.all).toContain("En az dört cümle yazılmalıdır.");
  });
});
