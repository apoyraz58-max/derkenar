import { readFileSync } from "node:fs";
import { gunzipSync, strFromU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { emptyState, planRefresh, putCitation } from "../src/core/docstate.js";
import { Renderer } from "../src/core/engine.js";
import { htmlToText } from "../src/core/html.js";
import { catalogItem, catalogSource, searchCatalog, shamelaPage, type CatalogEntry } from "../src/core/shamela.js";
import { plainTranscription } from "../src/core/transcription.js";

const styles = new URL("../data/styles/", import.meta.url);
const locales = (l: string) => {
  try {
    return readFileSync(new URL(`locales-${l}.xml`, styles), "utf8");
  } catch {
    return undefined;
  }
};

describe("transkripsiyonsuz yazım", () => {
  it("drops the marks; ayn is always kept, as ʿ", () => {
    expect(plainTranscription("el-Câmiʿu’ṣ-ṣaḥîḥ")).toBe("el-Câmiʿu’s-sahîh");
    expect(plainTranscription("Aʿyânü’l-ʿaṣr ve aʿvânü’n-naṣr")).toBe("Aʿyânü’l-ʿasr ve aʿvânü’n-nasr");
    expect(plainTranscription("İġās̱etü’l-lehfân fî meṣâyidi’ş-şeyṭân")).toBe("İğâsetü’l-lehfân fî mesâyidi’ş-şeytân");
    expect(plainTranscription("Mecmaʿu’z-zevâʾid ve menbaʿu’l-fevâʾid")).toBe("Mecmaʿu’z-zevâid ve menbaʿu’l-fevâid");
    expect(plainTranscription("Aḥkâmü’l-Ḳurʾân")).toBe("Ahkâmü’l-Kur’ân");
    expect(plainTranscription("eṭ-Ṭabaḳātü’l-kübrâ")).toBe("et-Tabakâtü’l-kübrâ");
    expect(plainTranscription("el-ʿİlel")).toBe("el-ʿİlel");
    expect(plainTranscription("Merâtibü’l-icmâʿ")).toBe("Merâtibü’l-icmâʿ");
    // Ayn is kept everywhere (KI-090): at a word's start, after a long vowel, before the article's case ending.
    expect(plainTranscription("ʿUyûnü’l-aḫbâr")).toBe("ʿUyûnü’l-ahbâr");
    expect(plainTranscription("Şerîʿa")).toBe("Şerîʿa");
    expect(plainTranscription("Bedâʾiʿu’ṣ-ṣanâʾiʿ")).toBe("Bedâiʿu’s-sanâiʿ");
    expect(plainTranscription("Fevâʾid")).toBe("Fevâid");
    // An ayn the record wrote ‘ after a letter takes the transcription's sign; an opening quote ‘ stays.
    expect(plainTranscription("A‘yânü’l-ʿaṣr")).toBe("Aʿyânü’l-ʿasr");
    expect(plainTranscription("Risâle fî ‘ḥaḳîḳa’")).toBe("Risâle fî ‘hakîka’");
    expect(plainTranscription("Esmâʾü’r-ricâl ve’l-esmâʾ")).toBe("Esmâü’r-ricâl ve’l-esmâ");
    // Only a capital marked letter in it.
    expect(plainTranscription("el-Ḳader")).toBe("el-Kader");
    expect(plainTranscription("Tefsîrü’l-Ḥaddâd")).toBe("Tefsîrü’l-Haddâd");
    // A title not transcribed is left alone (a Turkish apostrophe included).
    expect(plainTranscription("Kur’an’da Ahlak")).toBe("Kur’an’da Ahlak");
  });
});

const entry: CatalogEntry = {
  id: 5756,
  ar: "عمدة القاري شرح صحيح البخاري",
  title: "ʿUmdetü’l-ḳārî şerḥu Ṣaḥîḥi’l-Buḫârî",
  plain: "Umdetü’l-kârî şerhu Sahîhi’l-Buhârî",
  authors: [{ dia: "Aynî, Bedreddin", diaFull: "Ebû Muhammed (Ebü’s-Senâ) Bedrüddîn Mahmûd b. Ahmed b. Mûsâ b. Ahmed el-Aynî", group: "Arap", shamela: "بدر الدين العيني", death: 855, match: "kesin" }],
};

describe("Şamile kataloğu", () => {
  it("an entry becomes an İSNAD record that says where it came from", () => {
    const it = catalogItem(entry);
    expect(it).toMatchObject({ itemType: "book", source: "samile", fields: { title: entry.title, language: "ar", libraryCatalog: "el-Mektebetü’ş-Şâmile" } });
    // DİA's full name up to the famous name; DİA's second kunya in brackets is left out.
    expect(it.creators[0]).toEqual({ creatorType: "author", lastName: "Aynî", firstName: "Ebû Muhammed Bedrüddîn Mahmûd b. Ahmed b. Mûsâ b. Ahmed el-" });
    expect(catalogSource(it)).toEqual({ catalog: "el-Mektebetü’ş-Şâmile", id: "5756" });
    expect(it.fields.extra).toContain("Transkripsiyonsuz başlık: Umdetü’l-kârî şerhu Sahîhi’l-Buhârî");
  });
  it("the document chooses the transcribed or the plain title; the record stays the same", () => {
    const it = { ...catalogItem(entry), key: "UMDE" };
    const render = (plain: boolean) => {
      const st = emptyState();
      st.plainTitles = plain;
      putCitation(st, "a", [{ id: "UMDE", locator: "12" }], { UMDE: it });
      const p = planRefresh(st, [{ id: "a", noteIndex: 1, text: "" }], new Renderer(readFileSync(new URL("isnad-dipnotlu.csl", styles), "utf8"), locales));
      return { note: htmlToText(p.updates.get("a")!), bib: htmlToText(p.bibliography!.entries[0]!.html) };
    };
    const t = render(false);
    const p = render(true);
    expect(t.note).toContain("ʿUmdetü’l-ḳārî şerḥu Ṣaḥîḥi’l-Buḫârî");
    expect(p.note).toContain("ʿUmdetü’l-kârî şerhu Sahîhi’l-Buhârî");
    // The source program is not printed.
    expect(`${t.note} ${t.bib}`).not.toContain("Şâmile");
    expect(it.fields.title).toBe(entry.title);
  });
});

describe("the book card", () => {
  it("brings the print's place, publisher, year, edition and the muhakkiks; the first edition is not written", () => {
    const it = catalogItem({ ...entry, thk: "Muḥammed Fuâd ʿAbdülbâḳī; Muḥibbüddîn el-Ḫaṭîb", ed: "Dârü’l-maʿrife", place: "Beyrut", date: "1379/1959", edition: 1, volumes: 25 });
    expect(it.fields).toMatchObject({ publisher: "Dârü’l-maʿrife", place: "Beyrut", date: "1379/1959", numberOfVolumes: "25" });
    expect(it.fields.edition).toBeUndefined();
    expect(it.creators.filter((c) => c.creatorType === "muhakkik").map((c) => c.name)).toEqual(["Muḥammed Fuâd ʿAbdülbâḳī", "Muḥibbüddîn el-Ḫaṭîb"]);
    expect(catalogItem({ ...entry, edition: 3 }).fields.edition).toBe("3");
  });
  it("a thesis on the card becomes a thesis: university and degree, no publisher", () => {
    const it = catalogItem({ ...entry, university: "Câmiʿatü’l-İmâm Muḥammed b. Suʿûd el-İslâmiyye", thesisType: "Yüksek Lisans Tezi", place: "Riyad", date: "1438/2017", ed: "x" });
    expect(it.itemType).toBe("thesis");
    expect(it.fields).toMatchObject({ university: "Câmiʿatü’l-İmâm Muḥammed b. Suʿûd el-İslâmiyye", thesisType: "Yüksek Lisans Tezi", place: "Riyad" });
    expect(it.fields.publisher).toBeUndefined();
  });
  it("an entry from another source keeps its own source and identifier", () => {
    const it = catalogItem({ ...entry, id: 900001, catalog: "OpenITI", ref: "0255Jahiz.Bayan" });
    expect(it.fields.libraryCatalog).toBe("OpenITI");
    expect(catalogSource(it)).toEqual({ catalog: "OpenITI", id: "0255Jahiz.Bayan" });
  });
  it("an article in a journal issue becomes an article: the journal, its volume and issue, no publisher or place", () => {
    const it = catalogItem({ ...entry, journal: "Mecelletü’l-Câmiati’l-İslâmiyye", volume: "34", issue: "115", place: "Medine", date: "1422/2002", ed: "x" });
    expect(it.itemType).toBe("journalArticle");
    expect(it.fields).toMatchObject({ publicationTitle: "Mecelletü’l-Câmiati’l-İslâmiyye", volume: "34", issue: "115", date: "1422/2002" });
    expect(it.fields.publisher).toBeUndefined();
    expect(it.fields.place).toBeUndefined();
  });
});

describe("searching the catalog", () => {
  const catalog = { name: "el-Mektebetü’ş-Şâmile", source: "test", entries: [entry, { ...entry, id: 1, ar: "المصنف", title: "el-Muṣannef", plain: "el-Musannef", authors: [{ dia: "Abdürrezzâk es-San‘ânî", shamela: "عبد الرزاق الصنعاني", death: 211 }] }] };
  it("finds a book by its title with or without marks, by its author, or in Arabic", () => {
    const ids = (q: string) => searchCatalog(q, catalog).map((e) => e.id);
    expect(ids("umdetul kari")).toEqual([5756]);
    expect(ids("ʿUmdetü’l-ḳārî")).toEqual([5756]);
    expect(ids("Aynî umde")).toEqual([5756]);
    expect(ids("عمدة القاري")).toEqual([5756]);
    expect(ids("musannef")).toEqual([1]);
    expect(ids("musanef abdurrezak")).toEqual([1]);
    expect(ids("xyz")).toEqual([]);
  });
});

describe("Şamile sitesindeki sayfa", () => {
  it("links a Şamile book to its page and nothing else", () => {
    expect(shamelaPage("el-Mektebetü’ş-Şâmile", 21605)?.url).toBe("https://shamela.ws/book/21605");
    expect(shamelaPage("Şamile", "5756")?.label).toBe("Şamile");
    expect(shamelaPage("OpenITI", 21605)).toBeNull();
    expect(shamelaPage("el-Mektebetü’ş-Şâmile", "0255Jahiz.Bayan")).toBeNull();
  });
});

describe("the catalog that comes with the add-in", () => {
  const c = JSON.parse(strFromU8(gunzipSync(readFileSync(new URL("../data/catalog/catalog.json.gz", import.meta.url))))) as { name: string; entries: CatalogEntry[] };
  it("holds the reviewed entries only, each with a number and a title", () => {
    expect(c.entries.length).toBeGreaterThan(10000);
    expect(c.entries.every((e) => typeof e.id === "number" && typeof e.title === "string" && !e.review?.length)).toBe(true);
    expect(new Set(c.entries.map((e) => e.id)).size).toBe(c.entries.length);
  });
  it("finds a Şamile book and an OpenITI one, each with its own source", () => {
    const fut = searchCatalog("fütuhatül mekkiyye", c)[0]!;
    expect(catalogItem(fut, c.name).fields.libraryCatalog).toBe("OpenITI");
    const umde = searchCatalog("umdetul kari", c)[0]!;
    expect(catalogItem(umde, c.name).fields.libraryCatalog).toBe("el-Mektebetü’ş-Şâmile");
  });
  it("puts the book itself first and takes the Turkish ways of writing a title", () => {
    const first = (q: string) => searchCatalog(q, c)[0]!;
    expect(first("buhari").title).toBe("Ṣaḥîḥu’l-Buḫârî");
    expect(first("sahihi buhari").title).toBe("Ṣaḥîḥu’l-Buḫârî");
    expect(first("sahih-i müslim").title).toBe("Ṣaḥîḥu Müslim");
    expect(first("kurtubi").title).toMatch(/^Tefsîrü’l-Ḳurṭubî/);
    expect(first("ihya ulumiddin").title).toBe("İḥyâʾü ʿulûmi’d-dîn");
    expect(first("fütuhat mekkiye").title).toMatch(/^el-Fütûḥâtü’l-Mekkiyye/);
    expect(first("ibni haldun").authors[0]!.dia).toBe("İbn Haldûn");
    expect(first("muvatta").title).toBe("Muvaṭṭaʾü Mâlik");
    expect(first("el mebsut serahsi").title).toBe("el-Mebsûṭ");
    expect(first("el bidaye ven nihaye").title).toBe("el-Bidâye ve’n-nihâye");
    expect(first("ruhul maani").title).toMatch(/Rûḥu’l-meʿânî/);
    // an OpenITI work its metadata had no Arabic title for, titled by hand
    expect(first("avarifül mearif").authors[0]!.dia).toBe("Sühreverdî, Şehâbeddin");
  });
  it("keeps the print the Şamile card names (Bulak, not only the year)", () => {
    const takrir = searchCatalog("takrir ve tahbir", c).find((e) => e.id === 21605)!;
    const f = catalogItem(takrir, c.name).fields;
    expect([f.place, f.publisher, f.date, f.numberOfVolumes]).toEqual(["Bulak", "el-Matbaatü’l-Kübra’l-Emîriyye", "1318/1900", "3"]);
  });
});

describe("Şamile kataloğu: müellif adı DİA tam adıyla", () => {
  const isnad = readFileSync(new URL("isnad-dipnotlu.csl", styles), "utf8");
  const cite = (item: ReturnType<typeof catalogItem>) => {
    const st = emptyState();
    putCitation(st, "a", [{ id: "K", locator: "12" }], { K: { ...item, key: "K" } });
    putCitation(st, "b", [{ id: "K", locator: "13" }], { K: { ...item, key: "K" } });
    const p = planRefresh(st, [{ id: "a", noteIndex: 1, text: "" }, { id: "b", noteIndex: 2, text: "" }], new Renderer(isnad, locales));
    return { first: htmlToText(p.updates.get("a")!).split(", ʿUmdetü")[0]!, next: htmlToText(p.updates.get("b")!).split(", ʿUmdetü")[0]!, bib: htmlToText(p.bibliography!.entries[0]!.html).split(". ʿUmdetü")[0]! };
  };
  const arab = (dia: string, diaFull?: string): CatalogEntry["authors"][number] => ({ dia, diaFull, group: "Arap", shamela: "x", match: "kesin" });
  const forms = (a: CatalogEntry["authors"][number]) => {
    const item = catalogItem({ ...entry, authors: [a] });
    return { creator: item.creators[0], ...cite(item) };
  };
  const IBN_FARIS = "Ebü’l-Hüseyn Ahmed b. Fâris b. Zekeriyyâ b. Muhammed er-Râzî el-Kazvînî el-Hemedânî";

  it("İbn Fâris: full name with the famous name last in the first note, the famous name later, famous name first in the bibliography", () => {
    expect(forms(arab("İbn Fâris", IBN_FARIS))).toEqual({
      creator: { creatorType: "author", lastName: "İbn Fâris", firstName: IBN_FARIS },
      first: `${IBN_FARIS} İbn Fâris`,
      next: "İbn Fâris",
      bib: `İbn Fâris, ${IBN_FARIS}`,
    });
  });
  it("Gazzâlî: the full name up to the famous nisbe; what follows it is left out", () => {
    const f = forms(arab("Gazzâlî", "Hüccetü’l-İslâm Ebû Hâmid Muhammed b. Muhammed b. Muhammed b. Ahmed el-Gazzâlî et-Tûsî"));
    expect(f.first).toBe("Hüccetü’l-İslâm Ebû Hâmid Muhammed b. Muhammed b. Muhammed b. Ahmed el-Gazzâlî");
    expect(f.next).toBe("Gazzâlî");
    expect(f.bib).toBe("Gazzâlî, Hüccetü’l-İslâm Ebû Hâmid Muhammed b. Muhammed b. Muhammed b. Ahmed");
  });
  it("an İbn name stays whole as the famous name; its nisbe is not written twice", () => {
    const f = forms(arab("İbn Hacer el-Askalânî", "Ebü’l-Fazl Şihâbüddîn Ahmed b. Alî b. Muhammed el-Askalânî"));
    expect(f.first).toBe("Ebü’l-Fazl Şihâbüddîn Ahmed b. Alî b. Muhammed İbn Hacer el-Askalânî");
    expect(f.next).toBe("İbn Hacer el-Askalânî");
    expect(forms(arab("İbn Kayyim el-Cevziyye", "Ebû Abdillâh Şemsüddîn Muhammed b. Ebî Bekr b. Eyyûb ez-Züraî ed-Dımaşkī el-Hanbelî")).next).toBe("İbn Kayyim el-Cevziyye");
  });
  it("a famous name the full name begins with, and a person without a full name, stay as they were", () => {
    expect(forms(arab("Ebû Hanîfe", "Ebû Hanîfe Nu‘mân b. Sâbit b. Zûtâ b. Mâh")).first).toBe("Ebû Hanîfe");
    expect(forms({ ...arab("Kâtib Çelebi"), group: "Osmanlı / Türk" }).first).toBe("Kâtib Çelebi");
  });
  it("the name shortened by hand in the record is what the citation writes", () => {
    const item = catalogItem({ ...entry, authors: [arab("İbn Fâris", IBN_FARIS)] });
    item.creators = [{ creatorType: "author", lastName: "İbn Fâris", firstName: "Ebü’l-Hüseyn Ahmed b. Fâris" }];
    expect(cite(item)).toEqual({ first: "Ebü’l-Hüseyn Ahmed b. Fâris İbn Fâris", next: "İbn Fâris", bib: "İbn Fâris, Ebü’l-Hüseyn Ahmed b. Fâris" });
  });
});
