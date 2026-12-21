import { describe, expect, it } from "vitest";
import { buildInventory, catalogLabel, followingDate, kunyeLines, kunyeSpans, spellingMatches, statusLabel, summarize, type Segment } from "../src/addin/inventory.js";
import { DEFAULT_SETTINGS, auditRows, mentionKey } from "../src/addin/logic.js";
import { bulkSuggestions } from "../src/addin/bulk.js";
import { Catalog, type Person, personKey } from "../src/core/index.js";

const DIA = "https://islamansiklopedisi.org.tr/";
const p = (shortName: string, fullName: string, deathDate: string, slug: string): Person => ({
  shortName,
  fullName,
  originalName: "",
  deathDate,
  description: "",
  source: DIA + slug,
});
const gazzali = p("Gazzâlî", "Ebû Hâmid Muhammed b. Muhammed el-Gazzâlî", "(ö. 505/1111)", "gazzali");
const catalog = new Catalog([
  gazzali,
  p("Fahreddin er-Râzî", "Ebû Abdillâh Fahreddîn Muhammed b. Ömer er-Râzî", "(ö. 606/1210)", "fahreddin-er-razi"),
  p("Ebû Bekir er-Râzî", "Ebû Bekir Muhammed b. Zekeriyyâ er-Râzî", "(ö. 313/925)", "razi-ebu-bekir"),
  p("Cüveynî", "Ebü'l-Meâlî Abdülmelik el-Cüveynî", "", "cuveyni"),
]);

const main = (anchor: number, text: string): Segment => ({ part: "main", anchor, order: 0, text });
const note = (anchor: number, order: number, text: string): Segment => ({ part: "note", anchor, order, text });

describe("followingDate", () => {
  it.each([
    [" (ö. 505/1111) bu", "(ö. 505/1111)"],
    [" (v. 606/1210).", "(v. 606/1210)"],
    [" (505/1111) der", "(505/1111)"],
    [" (12) bu", ""],
    [" bu görüşü", ""],
  ])("%j", (after, expected) => {
    expect(followingDate(after)).toBe(expected);
  });
});

describe("buildInventory", () => {
  const segments = [
    main(0, "Gazali bu görüşü savunur."),
    main(1, "Gazzâlî (ö. 505/1111) ise farklı düşünür. Râzî de katılır."),
    note(1, 1, "Gazzâlî, el-Müstasfâ, 2/34."),
    note(1, 2, "Bu konuda Cüveynî de durur."),
    main(2, "Sonra Gazzâlî'nin talebeleri gelir."),
  ];
  const rows = buildInventory(segments, catalog);

  it("lists mentions in reading order, footnotes after their paragraph", () => {
    expect(rows.map((r) => [r.text, r.part])).toEqual([
      ["Gazali", "main"],
      ["Gazzâlî", "main"],
      ["Râzî", "main"],
      ["Cüveynî", "note"],
      ["Gazzâlî'nin", "main"],
    ]);
  });
  it("skips a name inside a footnote citation", () => {
    expect(rows.some((r) => r.part === "note" && r.text === "Gazzâlî")).toBe(false);
  });
  it("a variant spelling is settled by the certain mention later in the document", () => {
    expect(rows[0]).toMatchObject({ status: "spelling", person: gazzali, first: true, resolved: "context" });
    expect(statusLabel(rows[0]!)).toContain("kimlik belgedeki diğer geçişlerden");
    const alone = buildInventory([main(0, "Gazali bu görüşü savunur.")], catalog);
    expect(alone[0]).toMatchObject({ status: "near", person: null, first: false });
    expect(catalogLabel(alone[0]!)).toBe("Gazzâlî (?)");
  });
  it("certain mention, its date and later mentions", () => {
    expect(rows[1]).toMatchObject({ status: "match", first: false, date: "(ö. 505/1111)", resolved: "catalog" });
    expect(rows[4]).toMatchObject({ status: "match", first: false, date: "" });
  });
  it("homonyms need a choice", () => {
    expect(rows[2]).toMatchObject({ status: "choose", person: null });
    expect(catalogLabel(rows[2]!)).toBe("2 aday; seçim gerekli");
  });
  it("status hints", () => {
    // A date at a repeat mention (the first one is elsewhere) is flagged.
    expect(statusLabel(rows[1]!)).toBe("Kaynak yazımıyla uyumlu · Uyarı: fazla tarih (ilk geçiş başka yerde)");
    expect(statusLabel(rows[3]!)).toBe("Kaynak yazımıyla uyumlu · Kaynakta tarih yok");
  });
  it("summary", () => {
    expect(summarize(rows)).toEqual({ mentions: 5, people: 2, firstWithoutDate: 1, spelling: 1, uncertain: 1, dateIssues: 0 });
  });
  it("first mention without date is reported", () => {
    const only = buildInventory([main(0, "Gazzâlî der ki.")], catalog);
    expect(statusLabel(only[0]!)).toBe("Kaynak yazımıyla uyumlu · İlk geçişte tarih yok");
    expect(summarize(only).firstWithoutDate).toBe(1);
  });
});

describe("confirmations in the inventory", () => {
  it("a confirmed homonym counts as a certain person", () => {
    const text = "Bu konuda Râzî de katılır.";
    const ebuBekir = catalog.people[2]!;
    const key = mentionKey("Râzî", "Bu konuda ", " de katılır.");
    const rows = buildInventory([main(0, text)], catalog, undefined, { [key]: personKey(ebuBekir) });
    expect(rows[0]).toMatchObject({ person: ebuBekir, confirmed: true, first: true });
    expect(statusLabel(rows[0]!)).toContain("onaylı kimlik");
  });
});

describe("spellingMatches", () => {
  it("catalog spellings and their parts", () => {
    expect(spellingMatches(gazzali, "Gazzâlî'nin")).toBe(true);
    expect(spellingMatches(gazzali, "Gazali")).toBe(false);
  });
});

describe("document exclusions", () => {
  it("a phrase marked Şahıs değil is skipped with its endings", async () => {
    const { exclusionKey } = await import("../src/addin/logic.js");
    const rows = buildInventory([main(0, "Gazzâlî der ki. Gazzâlî'nin talebeleri.")], catalog, undefined, {}, [exclusionKey("Gazzâlî")]);
    expect(rows).toEqual([]);
  });
});

describe("identity from the document", () => {
  const ebuBekir = catalog.people[2]!;
  const fahreddin = catalog.people[1]!;
  it("the date written after the name picks the bearer", () => {
    const rows = buildInventory([main(0, "Râzî (ö. 313/925) bu görüşü savunur.")], catalog);
    expect(rows[0]).toMatchObject({ person: ebuBekir, resolved: "date" });
  });
  it("two bearers in the document: the last one named comes first, the choice stays open", () => {
    const rows = buildInventory(
      [main(0, "Ebû Bekir er-Râzî tıpta meşhurdur."), main(1, "Fahreddin er-Râzî tefsir yazdı."), main(2, "Râzî burada farklı düşünür.")],
      catalog,
    );
    expect(rows.map((r) => r.person?.shortName ?? null)).toEqual(["Ebû Bekir er-Râzî", "Fahreddin er-Râzî", null]);
    expect(rows[2]!.candidates[0]).toBe(fahreddin);
  });
});

describe("endnotes", () => {
  it("are read like footnotes, after them, and labelled Sonnot", async () => {
    const { ENDNOTE_BASE, placeOf } = await import("../src/addin/inventory.js");
    const segments: Segment[] = [main(0, "Giriş."), note(0, ENDNOTE_BASE + 1, "Cüveynî de bu görüştedir."), note(0, 1, "Gazzâlî de bu görüştedir.")];
    const rows = buildInventory(segments, catalog);
    expect(rows.map((r) => [r.text, placeOf(segments[r.segment])])).toEqual([
      ["Gazzâlî", "Dipnot"],
      ["Cüveynî", "Sonnot"],
    ]);
  });
});

describe("lookups ignore the Arabic article", () => {
  it("Ebû Bekir er-Râzî is the catalog's Râzî, Ebû Bekir", async () => {
    const { lookup } = await import("../src/addin/logic.js");
    const inverted = new Catalog([
      { shortName: "Râzî, Ebû Bekir", fullName: "Ebû Bekr Muhammed b. Zekeriyyâ er-Râzî", originalName: "", deathDate: "(ö. 313/925)", description: "", source: DIA + "razi-ebu-bekir" },
      { shortName: "Fahreddin er-Râzî", fullName: "", originalName: "", deathDate: "(ö. 606/1210)", description: "", source: DIA + "fahreddin" },
      { shortName: "İbn Sînâ", fullName: "Ebû Alî el-Hüseyn b. Abdillâh b. Sînâ", originalName: "", deathDate: "(ö. 428/1037)", description: "", source: DIA + "ibn-sina" },
      { shortName: "İbn Sinân Hafâcî", fullName: "", originalName: "", deathDate: "(ö. 466/1074)", description: "", source: DIA + "ibn-sinan" },
    ]);
    expect(lookup(inverted, "Ebû Bekir er-Râzî").automatic?.source).toBe(DIA + "razi-ebu-bekir");
    expect(lookup(inverted, "İbn Sînâ'nın").automatic?.source).toBe(DIA + "ibn-sina");
  });
});

describe("written dates in the text", () => {
  it("a date that differs from the catalog, or whose calendars disagree, is reported and audited", async () => {
    const { hasDateIssue } = await import("../src/addin/inventory.js");
    const { auditRows, DEFAULT_SETTINGS } = await import("../src/addin/logic.js");
    const rows = buildInventory([main(0, "Gazzâlî (ö. 505/1111) der. Sonra Gazzâlî (ö. 506/1112) yine der."), main(1, "Ebû Bekir er-Râzî (ö. 313/1025) hekimdi.")], catalog);
    expect(rows.map((r) => r.dateCheck)).toEqual(["ok", "different", "inconsistent"]);
    expect(statusLabel(rows[1]!)).toContain("metindeki tarih katalogdan farklı (katalog: (ö. 505/1111))");
    expect(statusLabel(rows[2]!)).toContain("hicrî ve milâdî yıl birbirini tutmuyor");
    expect(summarize(rows).dateIssues).toBe(2);
    expect(auditRows(rows, DEFAULT_SETTINGS).map((r) => r.text)).toEqual(["Gazzâlî", "Gazzâlî", "Ebû Bekir er-Râzî"]);
    expect(hasDateIssue(rows[0]!)).toBe(false);
  });
});

describe("homonyms by the subject of the sentence", () => {
  it("both bearers named: tefsir and tıp tell them apart; no subject keeps the choice", () => {
    const rows = buildInventory(
      [
        main(0, "Fahreddin er-Râzî tefsir yazdı. Ebû Bekir er-Râzî hekimdi."),
        main(1, "Râzî tefsirinde bu meseleyi tartışır."),
        main(2, "Râzî tıpta deneysel yöntemi kullanmıştır."),
        main(3, "Râzî burada farklı düşünür."),
      ],
      new Catalog([
        p("Fahreddin er-Râzî", "", "(ö. 606/1210)", "fahreddin-er-razi"),
        { ...p("Ebû Bekir er-Râzî", "", "(ö. 313/925)", "razi-ebu-bekir"), description: "Ünlü hekim ve filozof." },
      ].map((x, k) => (k === 0 ? { ...x, description: "Kelâm, felsefe, tefsir ve usûl-i fıkıh alanlarında Eş‘arî âlimi." } : x))),
    );
    expect(rows.slice(2).map((r) => [r.person?.shortName ?? null, r.resolved, r.topic ?? null])).toEqual([
      ["Fahreddin er-Râzî", "topic", "tefsir"],
      ["Ebû Bekir er-Râzî", "topic", "tıp"],
      [null, null, null],
    ]);
  });
});

describe("first mention per part", () => {
  it("the main text and the notes each have their own first mention", () => {
    const rows = buildInventory([note(0, 1, "Gazzâlî de böyle der."), main(0, "Gazzâlî der."), main(1, "Sonra Gazzâlî yine der."), note(1, 1, "Gazzâlî yine.")], catalog);
    expect(rows.map((r) => [r.part, r.first])).toEqual([
      ["main", true],
      ["note", true],
      ["main", false],
      ["note", false],
    ]);
  });
});

describe("Şahıs dökümü süzgeci", () => {
  it("filters by status and finds names regardless of spelling", async () => {
    const { filterRows, inFilter } = await import("../src/addin/inventory.js");
    const { Catalog } = await import("../src/core/index.js");
    const person = (shortName: string, deathDate: string) => ({ shortName, fullName: "", originalName: "", deathDate, description: "", source: "x" + shortName });
    const cat = new Catalog([person("Gazzâlî", "(ö. 505/1111)"), person("Cüveynî", "(ö. 478/1085)")]);
    const rows = buildInventory([{ part: "main", anchor: 0, order: 0, text: "Gazzâlî der. Gazali'nin eseri. Cüveynî (ö. 478/1085) der." }], cat);
    expect(filterRows(rows, "all").length).toBe(rows.length);
    expect(filterRows(rows, "undated").map((r) => r.text)).toEqual(["Gazzâlî"]);
    expect(filterRows(rows, "all", "gazali").map((r) => r.text)).toEqual(["Gazzâlî", "Gazali'nin"]);
    expect(filterRows(rows, "all", "CÜVEYNİ").map((r) => r.text)).toEqual(["Cüveynî"]);
    expect(rows.filter((r) => inFilter(r, "problems")).map((r) => r.text)).toContain("Gazzâlî");
    expect(rows.filter((r) => inFilter(r, "problems")).map((r) => r.text)).not.toContain("Cüveynî");
  });
});

describe("names inside Künye citations", () => {
  // A Künye citation in the text, without a page number: Vefeyât's own citation islands miss it.
  const cite = "Yılmaz, Gazzâlî'de Akıl ve İman, İstanbul: Dergâh.";
  const first = `Bu konuda bkz. ${cite}`;
  const segments: Segment[] = [
    { ...main(0, first), citations: kunyeSpans(first, kunyeLines([cite])) },
    main(1, "Gazzâlî bunu açıkça yazar."),
  ];
  const rows = buildInventory(segments, catalog);

  it("finds the lines of Künye controls in a segment", () => {
    expect(kunyeLines(["Kaynakça\rGazzâlî, el-Müstasfâ.\r\r", "ab"])).toEqual(new Set(["Kaynakça", "Gazzâlî, el-Müstasfâ."]));
    expect(kunyeSpans(first, [cite])).toEqual([[15, 15 + cite.length]]);
  });
  it("counts the name but does not make it the first mention", () => {
    expect(rows.map((r) => [r.text, Boolean(r.citation), r.first])).toEqual([
      ["Gazzâlî'de", true, false],
      ["Gazzâlî", false, true],
    ]);
    expect(statusLabel(rows[0]!)).toContain("Künye atıfında");
    expect(statusLabel(rows[0]!)).not.toContain("tarih yok");
  });
  it("the audit and the bulk correction leave it alone", () => {
    const settings = { ...DEFAULT_SETTINGS, scope: "all" as const };
    expect(auditRows(rows, settings).map((r) => r.segment)).toEqual([1]);
    expect(bulkSuggestions(rows, settings).map((s) => s.row.segment)).toEqual([1]);
  });
});

describe("gerçek Word denemesinde bulunanlar (2026-12-20)", () => {
  const p = (shortName: string, deathDate: string, source: string, fullName = ""): Person => ({ shortName, fullName, originalName: "", deathDate, description: "", source });
  const dia = (slug: string) => `https://islamansiklopedisi.org.tr/${slug}`;
  const gazzali = p("Gazzâlî", "(ö. 505/1111)", dia("gazzali"), "Ebû Hâmid Muhammed b. Muhammed el-Gazzâlî et-Tûsî");
  const politician = p("Seyyid Ahmed Gazâlî", "(1937-2025)", "https://www.wikidata.org/wiki/Q327010#16", "Seyyid Ahmed Gazâli | Sayyid Ahmed Ghazali");
  const esari = p("Eş‘arî, Ebü’l-Hasan", "(ö. 324/935-36)", dia("esari-ebul-hasan"));
  const maturidi = p("Mâtürîdî", "(ö. 333/944)", dia("maturidi"));
  const askalani = p("İbn Hacer el-Askalânî", "(ö. 852/1449)", dia("ibn-hacer-el-askalani"));
  const heytemi = p("İbn Hacer el-Heytemî", "(ö. 974/1567)", dia("ibn-hacer-el-heytemi"));
  const catalog = new Catalog([gazzali, politician, esari, maturidi, askalani, heytemi]);
  const rows = (text: string) => buildInventory([{ part: "main", anchor: 0, order: 0, text }], catalog);

  it("\"Gazali\" yalnız soyadı tutan Wikidata kaydına bağlanmaz", () => {
    const row = rows("Bu konuda Gazali farklı düşünür.")[0]!;
    expect(row.person).toBeNull();
    expect(row.status).toBe("choose");
    expect(row.candidates.map((c) => c.shortName)).toContain("Gazzâlî");
    // Named for certain elsewhere, Gazzâlî is meant.
    expect(rows("Gazzâlî bunu savunur. Bu konuda Gazali farklı düşünür.").map((r) => r.person?.shortName)).toEqual(["Gazzâlî", "Gazzâlî"]);
    // The politician's own full name still finds him.
    expect(rows("Seyyid Ahmed Gazâlî istifa etti.")[0]!.person?.shortName).toBe("Seyyid Ahmed Gazâlî");
  });
  it("tarihi yazılı Eş‘arî bir mezhep adından sonra da şahıstır", () => {
    const found = rows("Mâtürîdî (ö. 333/944) ve Eş‘arî (ö. 324/935-36) kelâmın iki büyük ismidir.");
    expect(found.map((r) => [r.person?.shortName, r.date])).toEqual([["Mâtürîdî", "(ö. 333/944)"], ["Eş‘arî, Ebü’l-Hasan", "(ö. 324/935-36)"]]);
    expect(rows("Onlardan sonra Eş‘arî (324/935-36) yeni bir yol açtı.")).toHaveLength(1);
    // A school stays a school.
    expect(rows("Eş‘arî mezhebi ve Mâtürîdî mezhebi yaygındır.")).toEqual([]);
  });
  it("İbn Hacer nisbesiz de bulunur; kim olduğu sorulur, yazılı tarih ayırır", () => {
    const row = rows("Aynı rivayeti sonradan İbn Hacer sahih sayar.")[0]!;
    expect([row.text, row.person, row.status, row.candidates.length]).toEqual(["İbn Hacer", null, "choose", 2]);
    expect(rows("Aynı görüşü İbn Hacer (ö. 974/1567) de söyler.")[0]!.person?.shortName).toBe("İbn Hacer el-Heytemî");
  });
});
