import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, describe, expect, it } from "vitest";
import { loadAuthority } from "../src/catalog/authority.js";
import { renderEdition } from "../src/catalog/citation.js";
import { ingestFile } from "../src/catalog/ingest.js";
import { cleanClaim, equivalent, isbnTypo, isTheologyCode, otherVolume, parseEditionNumber, sameAuthorNames, sameHouse, sameMainTitle, sameTitleSpelling, sameVolumeTitle, publicationScope, samePublisher, withoutPlaceholder, type RecordInput, turkeyPlace, turkishIsbn, validIsbn } from "../src/catalog/model.js";
import { collectDnbQuery, collectK10plusQuery, collectOzgur, collectOzgurKbart } from "../src/catalog/sources/collect.js";
import { collectCrossref, crossrefFile, crossrefParts, personCase, publisherClaims } from "../src/catalog/sources/crossref.js";
import { itemRecord } from "../src/catalog/sources/files.js";
import { ozgurKbart } from "../src/catalog/sources/kbart.js";
import { marcDate, marcFile, statementOrder, titleWithoutStatement } from "../src/catalog/sources/marc.js";
import { Catalog, fullerPublisher } from "../src/catalog/store.js";
import { cslJson, formatAs } from "../src/core/exporters.js";
import { parseFile } from "../src/core/importers.js";
import { parseZoteroRdf } from "../src/core/rdf.js";
import { zoteroRdf } from "../src/core/zoteroexport.js";

const root = (file: string) => fileURLToPath(new URL(`../${file}`, import.meta.url));
const readStyle = (file: string) => readFileSync(root(`data/styles/${file}`), "utf8");
const temp = mkdtempSync(join(tmpdir(), "derkenar-catalog-"));
const databases: Catalog[] = [];
const catalog = (file = ":memory:") => {
  const c = new Catalog(file);
  databases.push(c);
  return c;
};
afterEach(() => {
  for (const c of databases.splice(0)) c.close();
});
process.once("exit", () => rmSync(temp, { recursive: true, force: true }));

describe("bibliyografik katalog", () => {
  it("ISBN-10 ve ISBN-13'ü denetler; biçimsel olarak yanlış numarayı reddeder", () => {
    expect(validIsbn("0-8044-2957-X")).toBe("9780804429573");
    expect(validIsbn("978-975-16-0443-9")).toBe("9789751604439");
    expect(validIsbn("9789751604438")).toBeNull();
    expect(validIsbn("8111111111111")).toBeNull();
    expect(validIsbn("0/8044/2957/X")).toBeNull();
  });

  it("baskı numarasını baskı ifadesinden okur", () => {
    const cases: [string, string | undefined][] = [["2", "2"], ["02", "2"], ["2. baskı", "2"], ["Gözden geçirilmiş 2. baskı", "2"],
      ["II. basım", "2"], ["IV. Baskı", "4"], ["ikinci baskı", "2"], ["Üçüncü Basım", "3"], ["3. Aufl.", "3"], ["2nd ed.", undefined],
      ["2. ed.", "2"], ["1. tab'ı", undefined], ["Çapa ewil", undefined], ["Genişletilmiş baskı", undefined], ["2 Editör", undefined],
      ["1. basımevi", undefined], ["", undefined], ["7. bas", "7"], ["1. bas.", "1"], ["1. Auf", "1"], ["1. Auflage", "1"],
      ["4. Basim", "4"], ["2 bastı", undefined], ["10. bası", "10"], ["11. Bası", "11"], ["3. bs", "3"], ["1. bs.", "1"], ["2. basılış", "2"], ["3 bsk", undefined],
      ["(2. bs.)", "2"], ["<6. basım>", "6"], ["2. [Aufl.]", "2"], ["[2.] Gözden geçirilmiş ve genişletilmiş yeni baskı", "2"],
      ["2., gözden geçirilmiş baskı", "2"], ["2., erw. Aufl.", "2"], ["2. basılışı", "2"], ["Birinci basımı", "1"],
      ["İkinci [2.] basılış", "2"], ["3. éd", "3"], ["1. printing", "1"], ["First printing", "1"],
      ["3. cilt, 2. baskı", "2"], ["2. defa", undefined], ["Revised new edition", undefined], ["2. Gözden geçirilmiş", undefined]];
    for (const [value, expected] of cases) expect(parseEditionNumber(value), value).toBe(expected);
  });

  it("aynı ISBN'li ve baskı ifadesi farklı kaydı ayrı baskı olarak tutar", () => {
    const db = catalog();
    const make = (id: string, edition: string, date: string): RecordInput => ({
      id, raw: id, url: `https://example.org/${id}`, creators: [],
      fields: Object.entries({ title: "Ok, Tüfek ve At", ISBN: "9789751604439", place: "Ankara", publisher: "Türk Tarih Kurumu", edition, date })
        .map(([field, value]) => ({ field, value, path: field })),
    });
    db.job("k10plus", "e", "e");
    db.batch("k10plus", "e", 0, [make("a", "1", "2023"), make("b", "Gözden geçirilmiş 2. baskı", "2026"), make("c", "2. baskı", "2026")], true);
    expect(db.stats().counts.editions).toBe(2);
    expect(db.review(0, 10)).not.toContainEqual(expect.objectContaining({ code: "identifier-conflict" }));
    expect(db.details(2)?.validation).toContainEqual(expect.objectContaining({ code: "shared-identifier" }));
  });

  it("ortak ISBN'li takımın farklı ciltlerini ayrı baskı olarak tutar", () => {
    expect(sameMainTitle("aziz mahmud hudayi", "aziz mahmud hudayi hayati siirleri meclisleri")).toBe(true);
    expect(sameMainTitle("icimizden gecen irmak mustafa kutlu ile erzincan", "icimizden gecen irmak")).toBe(true);
    expect(sameMainTitle("mesnevi", "mesnevi serhi")).toBe(false);
    expect(sameMainTitle("anadolu irfaninin yildizlari", "anadolu irfaninin yildizlari 3")).toBe(false);
    expect(sameMainTitle("islam tarihi", "islam tarihi cilt 2")).toBe(false);
    expect(sameMainTitle("din felsefesi", "din felsefesine giris")).toBe(false);
    expect(otherVolume("Masonluk Tarihimizde 1920-1924. Cilt 1", "Masonluk Tarihimizde 1920-1924. Cilt 3")).toBe(true);
    expect(otherVolume("Rethinking Mosque Architecture. 01", "Rethinking Mosque Architecture. 02")).toBe(true);
    expect(otherVolume("Sürgünde Muhalefet. 1 (1868-1869)", "Sürgünde Muhalefet. 2 (1869-1870)")).toBe(true);
    expect(otherVolume("Kitap. 01", "Kitap. 1")).toBe(false);
    expect(otherVolume("Bir Kitap. 1", "Başka Kitap. 2")).toBe(false);
    expect(otherVolume("Ok, Tüfek ve At", "Ok, Tüfek ve At")).toBe(false);
    const db = catalog();
    const make = (id: string, title: string): RecordInput => ({ id, raw: id, url: `https://example.org/${id}`, creators: [],
      fields: Object.entries({ title, ISBN: "9789751604439", place: "Ankara", publisher: "TTK" }).map(([field, value]) => ({ field, value, path: field })) });
    db.job("k10plus", "v", "v");
    db.batch("k10plus", "v", 0, [make("a", "Takım. Cilt 1"), make("b", "Takım. Cilt 2"), make("c", "Takım. Cilt 2")], true);
    expect(db.stats().counts.editions).toBe(2);
    expect(db.review(0, 10)).not.toContainEqual(expect.objectContaining({ code: "identifier-conflict" }));
  });

  it("cildi ayrı alanda yazan kaydı cildi başlığa ekleyen aynı ISBN'li baskıya bağlar", () => {
    expect(sameVolumeTitle("sefine i evliya", "2", "sefine i evliya 2", undefined)).toBe(true);
    expect(sameVolumeTitle("sefine i evliya", "02", "sefine i evliya 2", undefined)).toBe(true);
    expect(sameVolumeTitle("laik duzende dini yasamak", "3", "laik duzende dini yasamak 3 butun eserleri dizisi", undefined)).toBe(true);
    expect(sameVolumeTitle("sefine i evliya", "3", "sefine i evliya 2", undefined)).toBe(false);
    expect(sameVolumeTitle("sefine i evliya", undefined, "sefine i evliya 2", undefined)).toBe(false);
    expect(sameVolumeTitle("islam tarihi", "2", "islam tarihi cilt 2", undefined)).toBe(false);
    expect(sameVolumeTitle("sefine i evliya", "II", "sefine i evliya 2", undefined)).toBe(false);
    const db = catalog();
    const make = (id: string, title: string, volume = ""): RecordInput => ({ id, raw: id, url: `https://example.org/${id}`,
      creators: [{ creator: { creatorType: "author", lastName: "Vassaf", firstName: "Hüseyin" }, path: "100" }],
      fields: Object.entries({ title, volume, ISBN: "9789751604439", place: "İstanbul", publisher: "Kitabevi", date: "2006" })
        .filter(([, value]) => value).map(([field, value]) => ({ field, value, path: field })) });
    db.job("k10plus", "k", "k");
    db.batch("k10plus", "k", 0, [make("k1", "Sefîne-i Evliyâ. 2")], true);
    db.job("isam", "i", "i");
    db.batch("isam", "i", 0, [make("i1", "Sefine-i Evliya", "2"), make("i2", "Sefine-i Evliya", "3")], true);
    expect(db.stats().counts.editions).toBe(1);
    const review = db.review(0, 10);
    expect(review).not.toContainEqual(expect.objectContaining({ external_id: "i1" }));
    expect(review).toContainEqual(expect.objectContaining({ external_id: "i2", code: "identifier-conflict" }));
    // The volume written in the title on one side and in its own field on the other is no title conflict.
    expect(db.details(1)?.validation).not.toContainEqual(expect.objectContaining({ code: "field-conflict" }));
  });

  it("ortak ISBN'li kayıtta yalnız ad sırası, el/b./bin/ibn ya da unvanla ayrılan yazarı aynı sayar", () => {
    expect(sameAuthorNames("ismail hakki izmirli", "izmirli ismail hakki")).toBe(true);
    expect(sameAuthorNames("mehmed bin yahya marasi satirzade", "satirzade mehmed bin yahya marasi")).toBe(true);
    expect(sameAuthorNames("seyyid ebul ala el mevdudi", "seyyid ebul ala mevdudi")).toBe(true);
    expect(sameAuthorNames("ahmed b hemdem suheyli", "ahmed bin hemdem suheyli")).toBe(true);
    expect(sameAuthorNames("omer celik|ali kaya", "dr omer celik|ali kaya")).toBe(true);
    expect(sameAuthorNames("muhammed b ahmed", "ahmed b muhammed")).toBe(false);
    expect(sameAuthorNames("izzet er", "izzet erksal")).toBe(false);
    expect(sameAuthorNames("fw hasluck", "frederick william hasluck")).toBe(false);
    expect(sameAuthorNames("omer celik|ali kaya", "ali kaya|omer celik")).toBe(false);
    expect(sameAuthorNames("omer celik", "omer celik|ali kaya")).toBe(false);
    const db = catalog();
    const make = (id: string, lastName: string, firstName: string): RecordInput => ({ id, raw: id, url: `https://example.org/${id}`,
      creators: [{ creator: { creatorType: "author", lastName, firstName }, path: "100" }],
      fields: Object.entries({ title: "Anglikan Kilisesine Cevap", ISBN: "9789751604439", place: "Ankara", publisher: "Türkiye Diyanet Vakfı", date: "1995" })
        .map(([field, value]) => ({ field, value, path: field })) });
    db.job("k10plus", "k", "k");
    db.batch("k10plus", "k", 0, [make("k1", "Hakkı", "İzmirli İsmail")], true);
    db.job("isam", "i", "i");
    db.batch("isam", "i", 0, [make("i1", "İzmirli", "İsmail Hakkı"), make("i2", "Erksal", "İsmail")], true);
    expect(db.stats().counts.editions).toBe(1);
    const review = db.review(0, 10);
    expect(review).not.toContainEqual(expect.objectContaining({ external_id: "i1" }));
    expect(review).toContainEqual(expect.objectContaining({ external_id: "i2", code: "identifier-conflict" }));
  });

  it("ortak ISBN'li kayıtta yer değiştirmiş alt başlığı ve tek harflik yazım hatasını aynı başlık sayar", () => {
    expect(sameTitleSpelling("kral tanri allahin kralligi", "allahin kralligi kral tanri")).toBe(true);
    expect(sameTitleSpelling("musluman aile ve toplum", "musulman aile ve toplum")).toBe(true);
    expect(sameTitleSpelling("tarihten gunumuze bektasilik", "tahrihten gunumuze bektasilik")).toBe(true);
    expect(sameTitleSpelling("yeni dini hareketler sosyolojisi", "yeni dini hareketler sosyolojsii")).toBe(true);
    expect(sameTitleSpelling("islam tarihi cilt 1", "islam tarihi cilt 2")).toBe(false);
    expect(sameTitleSpelling("toplumbilim yazilari vi", "toplumbilim yazilari vii")).toBe(false);
    expect(sameTitleSpelling("16 yuzyilda dualar ve vaazlar", "17 yuzyilda dualar ve vaazlar")).toBe(false);
    expect(sameTitleSpelling("aile", "aila")).toBe(false);
    expect(sameTitleSpelling("ahlak ve din", "din ve ahlak felsefesi")).toBe(false);
    expect(sameTitleSpelling("islam hukuk tarihi", "islam hukuku tarihleri")).toBe(false);
    const db = catalog();
    const make = (id: string, title: string): RecordInput => ({ id, raw: id, url: `https://example.org/${id}`,
      creators: [{ creator: { creatorType: "author", lastName: "Kaya", firstName: "Ali" }, path: "100" }],
      fields: Object.entries({ title, ISBN: "9789751604439", place: "Ankara", publisher: "Yayınevi", date: "2004" })
        .map(([field, value]) => ({ field, value, path: field })) });
    db.job("k10plus", "k", "k");
    db.batch("k10plus", "k", 0, [make("k1", "Allah'ın Krallığı: Kral Tanrı")], true);
    db.job("isam", "i", "i");
    db.batch("isam", "i", 0, [make("i1", "Kral Tanrı: Allah'ın Krallığı"), make("i2", "Allah'ın Hükümranlığı: Kral Tanrı")], true);
    expect(db.stats().counts.editions).toBe(1);
    const review = db.review(0, 10);
    expect(review).not.toContainEqual(expect.objectContaining({ external_id: "i1" }));
    expect(review).toContainEqual(expect.objectContaining({ external_id: "i2", code: "identifier-conflict" }));
    expect(db.details(1)?.validation).not.toContainEqual(expect.objectContaining({ code: "field-conflict" }));
    expect(db.details(1)?.validation).toContainEqual(expect.objectContaining({ code: "title-spelling", level: "info" }));
    // An earlier hand decision for a pair the rule now matches is already satisfied, so a rebuild replays it safely.
    expect(db.approveTitleVariant(2, 1, "Kural eşleştirmeden önce verilmiş karar")).toEqual({ raw: 2, edition: 1, changed: false });
  });

  it("aynı kayıttaki ISBN-10'un önüne 979 konmuş biçimini ikinci baskı saymaz", () => {
    const db = catalog();
    const make = (id: string, isbns: string[]): RecordInput => ({ id, raw: id, url: `https://example.org/${id}`,
      creators: [{ creator: { creatorType: "author", lastName: "Kaya", firstName: "Ali" }, path: "100" }],
      fields: [...Object.entries({ title: "Bir Kitap", place: "İstanbul", publisher: "Yayınevi", date: "1998" }),
        ...isbns.map(v => ["ISBN", v] as const)].map(([field, value]) => ({ field, value, path: field })) });
    db.job("k10plus", "k", "k");
    db.batch("k10plus", "k", 0, [make("a", ["9752634788", "9799752634786"]), make("b", ["9789752634787"]),
      make("c", ["9786258431827", "9786258431834"])], true);
    expect(db.stats().counts.editions).toBe(1);
    const review = db.review(0, 10);
    expect(review).not.toContainEqual(expect.objectContaining({ external_id: "a" }));
    expect(review).not.toContainEqual(expect.objectContaining({ external_id: "b" }));
    // Two different cores are two ISBNs of the record (hardcover/paperback, set/volume): still not guessed.
    expect(review).toContainEqual(expect.objectContaining({ external_id: "c", code: "multiple-isbn" }));
  });

  it("kimliksiz kaydı yıl, yer ve sayfa sayısı da birebir uyuşan tek baskıya bağlar; farklı yer ya da sayfayı incelemede bırakır", () => {
    const db = catalog();
    const make = (id: string, extra: Record<string, string> = {}): RecordInput => ({ id, raw: id, url: `https://example.org/${id}`,
      creators: [{ creator: { creatorType: "author", lastName: "Kaya", firstName: "Ali" }, path: "100" }],
      fields: Object.entries({ title: "Din Üstüne", place: "Ankara", publisher: "Kültür Bakanlığı", date: "1979", numPages: "201", ...extra })
        .filter(([, value]) => value).map(([field, value]) => ({ field, value, path: field })) });
    db.job("k10plus", "k", "k");
    db.batch("k10plus", "k", 0, [make("k1", { publisher: "Kültür Bakanlığı Yayınları" }), make("k2", { title: "Başka Kitap" }),
      make("k3", { title: "Üçüncü Kitap", place: "İstanbul; Ankara" })], true);
    db.job("isam", "i", "i");
    db.batch("isam", "i", 0, [make("i1"), make("i2", { title: "Başka Kitap", numPages: "207" }),
      make("i3", { title: "Üçüncü Kitap", place: "İstanbul" })], true);
    expect(db.stats().counts.editions).toBe(3);
    const review = db.review(0, 10);
    expect(review).not.toContainEqual(expect.objectContaining({ external_id: "i1" }));
    expect(db.details(1)?.validation).toContainEqual(expect.objectContaining({ code: "unidentified-match", level: "info" }));
    expect(review).toContainEqual(expect.objectContaining({ external_id: "i2", code: "possible-duplicate" }));
    expect(review).toContainEqual(expect.objectContaining({ external_id: "i3", code: "possible-duplicate" }));
  });

  it("kimliksiz kaydı sayfa sayısı en çok %2 ve 5 sayfa ayrılan tek baskıya bağlar; yayınevi eksik, cilt farklı ya da fark büyükse incelemede bırakır", () => {
    const db = catalog();
    const make = (id: string, extra: Record<string, string> = {}): RecordInput => ({ id, raw: id, url: `https://example.org/${id}`,
      creators: [{ creator: { creatorType: "author", lastName: "Tanyu", firstName: "Hikmet" }, path: "100" }],
      fields: Object.entries({ title: "Tek Tanrı İnancı", place: "İstanbul", publisher: "Boğaziçi Yayınları", date: "1986", numPages: "233", ...extra })
        .filter(([, value]) => value).map(([field, value]) => ({ field, value, path: field })) });
    db.job("k10plus", "k", "k");
    db.batch("k10plus", "k", 0, [make("k1"), make("k2", { title: "Yayınevsiz Kitap", publisher: "" }), make("k3", { title: "Büyük Kitap", numPages: "600" }),
      make("k4", { title: "Ciltli Kitap", volume: "1" }), make("k5", { title: "Kalın Kitap", numPages: "400" }),
      make("k6", { title: "İnce Kitap", numPages: "100" })], true);
    db.job("isam", "i", "i");
    // User decision, 23 December 2026: 233 / 234 is one edition counted two ways.
    db.batch("isam", "i", 0, [make("i1", { numPages: "234" }), make("i1b", { numPages: "234" }), make("i2", { title: "Yayınevsiz Kitap", publisher: "", numPages: "234" }),
      make("i3", { title: "Büyük Kitap", numPages: "606" }), make("i4", { title: "Ciltli Kitap", volume: "2", numPages: "234" }),
      make("i5", { title: "Kalın Kitap", numPages: "407" }),
      make("i6", { title: "İnce Kitap", numPages: "103" })], true);
    const review = db.review(0, 20).map(r => r.external_id);
    expect(review).not.toContain("i1");
    expect(review).not.toContain("i1b");
    expect(db.details(1)?.validation).toContainEqual(expect.objectContaining({ code: "unidentified-page-match", level: "info" }));
    // The gap is the note itself, not a field conflict that would hold the edition back.
    expect(db.details(1)?.validation).not.toContainEqual(expect.objectContaining({ code: "field-conflict", detail: "numPages" }));
    // No publisher on either side, more than 5 pages though within 2% (606 / 600, 407 / 400), or 3 pages that are 3%: review.
    expect(review).toEqual(expect.arrayContaining(["i2", "i3", "i5", "i6"]));
    expect(db.details(4)?.validation.map(v => (v as { code: string }).code) ?? []).not.toContain("unidentified-page-match");
    expect(db.stats().counts.editions).toBeGreaterThanOrEqual(6);
  });

  it("aynı kaynaktaki harfi harfine aynı künyeyi (başka nüsha) aynı baskıya bağlar; tarihsiz ya da farklı olanı incelemede bırakır", () => {
    const db = catalog();
    const make = (id: string, extra: Record<string, string> = {}): RecordInput => ({ id, raw: id, url: `https://example.org/${id}`,
      creators: [{ creator: { creatorType: "author", lastName: "Kaya", firstName: "Ali" }, path: "100" }],
      fields: Object.entries({ title: "Nüshalı Kitap", place: "İstanbul", publisher: "Yayınevi", date: "1976", numPages: "200", ...extra })
        .filter(([, value]) => value).map(([field, value]) => ({ field, value, path: field })) });
    db.job("isam", "n", "n");
    db.batch("isam", "n", 0, [make("a"), make("b"), make("c", { numPages: "210" }),
      make("t1", { title: "Tarihsiz Kitap", date: "" }), make("t2", { title: "Tarihsiz Kitap", date: "" })], true);
    expect(db.stats().counts.editions).toBe(2);
    expect(db.details(1)?.validation).toContainEqual(expect.objectContaining({ code: "same-record-copy" }));
    const review = db.review(0, 10).map(r => r.external_id);
    expect(review).toContain("c");
    expect(review).toContain("t2");
    expect(review).not.toContain("b");
  });

  it("ISBN'siz çift kaydı yalnız ortak OCLC numarası ve uyuşan künyeyle birleştirir", () => {
    const db = catalog();
    const make = (id: string, oclc: string, extra: Record<string, string> = {}): RecordInput => ({ id, raw: id, url: `https://example.org/${id}`,
      creators: [{ creator: { creatorType: "author", lastName: "Kaya", firstName: "Ali" }, path: "100" }],
      fields: Object.entries({ title: "ISBN'siz Kitap", place: "Ankara", publisher: "Yayınevi", date: "1976", OCLC: oclc, ...extra })
        .map(([field, value]) => ({ field, value, path: field })) });
    db.job("k10plus", "o", "o");
    db.batch("k10plus", "o", 0, [make("a", "123"), make("b", "123"), make("c", "999"), make("d", "123", { date: "1980" })], true);
    expect(db.stats().counts.editions).toBe(2);
    expect(db.details(1)?.validation).toContainEqual(expect.objectContaining({ code: "oclc-match" }));
    const review = db.review(0, 10);
    expect(review).toContainEqual(expect.objectContaining({ external_id: "c", code: "possible-duplicate" }));
    expect(review.filter(r => (r as { external_id: string }).external_id === "b")).toEqual([]);
  });

  it("tek tuş hatalı ISBN'yi yalnız künyesi uyuşan tek adayın ISBN'iyle birleştirir", () => {
    expect(isbnTypo("97654730849", "9789754730845")).toBe(true);
    expect(isbnTypo("9759754735246", "9789754735246")).toBe(true);
    expect(isbnTypo("97860859316881", "9786085931688")).toBe(false);
    expect(isbnTypo("9789754730845", "9789754730845")).toBe(false);
    expect(isbnTypo("9751604436", "9789751604439")).toBe(true);
    expect(isbnTypo("9751604436", "9789751604415")).toBe(false);
    const db = catalog();
    const make = (id: string, isbn: string, extra: Record<string, string> = {}): RecordInput => ({ id, raw: id, url: `https://example.org/${id}`,
      creators: [{ creator: { creatorType: "author", lastName: "Kaya", firstName: "Ali" }, path: "100" }],
      fields: Object.entries({ title: "Asr-ı Saadet", place: "İstanbul", publisher: "Yayınevi", date: "1994", ISBN: isbn, ...extra })
        .map(([field, value]) => ({ field, value, path: field })) });
    db.job("k10plus", "k", "k");
    db.batch("k10plus", "k", 0, [make("a", "9789754730845")], true);
    db.job("isam", "i", "i");
    db.batch("isam", "i", 0, [make("b", "97654730849"), make("c", "97654730849", { date: "1996" }), make("d", "9789754730000")], true);
    expect(db.stats().counts.editions).toBe(2);
    expect(db.details(1)?.validation).toContainEqual(expect.objectContaining({ code: "isbn-typo-match" }));
    const review = db.review(0, 10) as { external_id: string; code: string }[];
    expect(review.filter(r => r.external_id === "b")).toEqual([]);
    expect(review).toContainEqual(expect.objectContaining({ external_id: "d", code: "possible-duplicate" }));
  });

  it("aynı takımın farklı ciltlerini olası kopya saymaz", () => {
    const db = catalog();
    const make = (id: string, volume: string, numPages = "300"): RecordInput => ({ id, raw: id, url: `https://example.org/${id}`,
      creators: [{ creator: { creatorType: "author", lastName: "Kaya", firstName: "Ali" }, path: "100" }],
      fields: Object.entries({ title: "Tefsir", place: "Ankara", publisher: "TDV", date: "2009", volume, numPages })
        .map(([field, value]) => ({ field, value, path: field })) });
    db.job("isam", "v", "v");
    db.batch("isam", "v", 0, [make("a", "1"), make("b", "2"), make("c", "2", "310")], true);
    const review = db.review(0, 10) as { external_id: string; code: string }[];
    expect(review.filter(r => r.external_id === "b")).toEqual([]);
    expect(review).toContainEqual(expect.objectContaining({ external_id: "c", code: "possible-duplicate" }));
  });

  it("aynı yayınevinin iki yazımından tam ve Türkçe harfli olanı kaynak önceliğinden bağımsız seçer", () => {
    expect(fullerPublisher("Yapı Kredi Yayınları", "Yapi Kredi Yayinlari")).toBe(1);
    expect(fullerPublisher("Türk Dil Kurumu yayınları", "Türk Dil Kurumu Yayınları")).toBe(-1);
    expect(fullerPublisher("Timaş Yayınları", "Timaş")).toBe(1);
    expect(fullerPublisher("Timaş", "Timaş Neşriyat")).toBe(-1);
    expect(fullerPublisher("Fecr", "Fecr Yayınevi")).toBe(-1);
    expect(fullerPublisher("Akçağ", "Akçağ Basım Yayım Pazarlama")).toBe(0);
    expect(fullerPublisher("İz", "İz")).toBe(0);
    const db = catalog();
    const make = (id: string, publisher: string): RecordInput => ({ id, raw: id, url: `https://example.org/${id}`, creators: [],
      fields: Object.entries({ title: "Metis Kitabı", ISBN: "9789751604439", place: "İstanbul", date: "2016", publisher }).map(([field, value]) => ({ field, value, path: field })) });
    db.job("isam", "p", "p");
    db.batch("isam", "p", 0, [make("a", "Metis Yayınları")], true);
    db.job("k10plus", "p", "p");
    db.batch("k10plus", "p", 0, [make("b", "Metis")], true);
    expect(db.stats().counts.editions).toBe(1);
    expect(db.item(1)?.fields.publisher).toBe("Metis Yayınları");
  });

  it("eşleşen baskıda yayınevi ve tarih yazım varyantlarını alan çakışması saymaz", () => {
    const db = catalog();
    const make = (id: string, extra: Record<string, string>): RecordInput => ({ id, raw: id, url: `https://example.org/${id}`, creators: [],
      fields: Object.entries({ title: "Fetvalar", ISBN: "9789751604439", place: "Ankara", ...extra }).map(([field, value]) => ({ field, value, path: field })) });
    db.job("k10plus", "f", "f");
    db.batch("k10plus", "f", 0, [make("a", { publisher: "Fecr Yayınları", date: "Mayıs 2016", numPages: "100", edition: "1" }),
      make("b", { publisher: "Fecr", date: "2016", numPages: "105", edition: "1. Aufl." })], true);
    const issues = (db.details(1)?.validation ?? []) as { code: string; detail: string }[];
    expect(issues.filter(i => i.code === "field-conflict").map(i => i.detail)).toEqual(["numPages"]);
  });

  it("yer tutucuları kanıt saymaz, yıl yazım farklarını aynı yıl sayar", () => {
    const cases: [string, string][] = [["Verlag nicht ermittelbar", ""], ["Erscheinungsort nicht ermittelbar", ""], ["[s.n.]", ""], ["s.n", ""],
      ["publisher not identified", ""], ["y.y.", ""], ["Adana [s.n.]", "Adana"], ["[s.n.]: Halk Kitabhanesi", "Halk Kitabhanesi"],
      ["$n[Verlag nicht ermittelbar]", ""], ["Kitabevi", "Kitabevi"], ["Usns. Yayınları", "Usns. Yayınları"]];
    for (const [value, expected] of cases) expect(withoutPlaceholder(value), value).toBe(expected);
    const db = catalog();
    const make = (id: string, extra: Record<string, string>): RecordInput => ({ id, raw: id, url: `https://example.org/${id}`,
      creators: [{ creator: { creatorType: "author", lastName: "Kaya", firstName: "Ali" }, path: "100" }],
      fields: Object.entries({ title: "Yıllı Kitap", place: "Ankara", OCLC: "77", ...extra }).map(([field, value]) => ({ field, value, path: field })) });
    db.job("k10plus", "y", "y");
    db.batch("k10plus", "y", 0, [make("a", { date: "1976", publisher: "Yayınevi" }), make("b", { date: "(1976)", publisher: "Verlag nicht ermittelbar" }),
      make("c", { date: "1413/1993", publisher: "Yayınevi" })], true);
    expect(db.stats().counts.editions).toBe(2);
    expect(db.item(1)?.fields.publisher).toBe("Yayınevi");
    expect(db.details(1)?.validation).toContainEqual(expect.objectContaining({ code: "oclc-match" }));
  });

  it("yayınevi adlarını genel ekler, harf farkları ve baş harf kısaltmalarından bağımsız karşılaştırır", () => {
    const same: [string, string][] = [["İletişim", "İletişim Yayınları"], ["Ayrıntı", "Ayrinti"], ["İletişim yay.", "İletişim Yayınları"],
      ["YKY", "Yapı Kredi Yayınları"], ["Yetkin Hukuk Yayınları", "Yetkin Hukuk"], ["Kolektif Kitap", "Kolektif"], ["Timaş", "Timas"], ["Yayınevi", "Yayınevi"], ["İş Bankası Kültür Yayınları", "Türkiye İş Bankası Kültür Yayınları"],
      ["T.C. Kültür Bakanlığı", "Kültür Bakanlığı"], ["Akçağ Basım Yayım Pazarlama A.Ş.", "Akçağ"], ["Oğlak Yayıncılık", "Oğlak Yayıncılık ve Reklamcılık Ltd. Şti."],
      ["Marmara Üniversitesi İlahiyat Fakültesi Vakfı (İFAV)", "Marmara Üniversitesi İlâhiyat Fakültesi Vakfı"], ["İstanbul 29 Mayıs Üniversitesi Kur'an Araştırmaları Merkezi (KURAMER)", "Kuramer"],
      ["Akademi Titiz Yayınları (ATİ)", "Akademi Titiz Yayınları"], ["Nesil Basım-Yayın", "Nesil"]];
    for (const [a, b] of same) expect(samePublisher(a, b), `${a} / ${b}`).toBe(true);
    const differentPublishers: [string, string][] = [["İletişim", "Ayrıntı"], ["Nobel Akademik", "Nobel Tıp"], ["YKY", "İletişim Yayınları"],
      ["Türk Tarih Kurumu", "Türk Dil Kurumu"], ["Yayınevi", "Kitabevi"], ["Türkiye Yayınevi", "Kültür Yayınevi"],
      ["Türkiye Diyanet Vakfı İslâm Araştırmaları Merkezi (İSAM)", "Türkiye Diyanet Vakfı"], ["Basım Yayım", "Pazarlama"], ["Nobel (NB)", "Nobel Tıp"]];
    for (const [a, b] of differentPublishers) expect(samePublisher(a, b), `${a} / ${b}`).toBe(false);
    const db = catalog();
    const make = (id: string, publisher: string, edition: string, date: string): RecordInput => ({ id, raw: id, url: `https://example.org/${id}`, creators: [],
      fields: Object.entries({ title: "Kalecinin Endişesi", ISBN: "9789751604439", place: "İstanbul", publisher, edition, date }).map(([field, value]) => ({ field, value, path: field })) });
    db.job("k10plus", "p", "p");
    db.batch("k10plus", "p", 0, [make("a", "Ayrıntı Yayınları", "1", "1995"), make("b", "Ayrinti", "7. bas", "2022"), make("c", "Ayrıntı", "1. bas", "1995")], true);
    expect(db.stats().counts.editions).toBe(2);
    expect(db.review(0, 10)).not.toContainEqual(expect.objectContaining({ code: "identifier-conflict" }));
  });

  it("aynı ISBN'li kayıtta yayınevinin marka adını aynı yayınevi sayar", () => {
    expect(sameHouse("Timaş", "İlk Genç Timaş")).toBe(true);
    expect(sameHouse("İş Bankası", "İş Bankası Kültür Yayınları")).toBe(true);
    expect(sameHouse("Timaş İnanç", "Timaş Tarih")).toBe(false);
    expect(sameHouse("NA", "Wesanen NA")).toBe(false);
    const db = catalog();
    const make = (id: string, publisher: string): RecordInput => ({ id, raw: id, url: `https://example.org/${id}`, creators: [],
      fields: Object.entries({ title: "Yiğit Mustafa", ISBN: "9789751604439", place: "İstanbul", publisher, date: "2017" }).map(([field, value]) => ({ field, value, path: field })) });
    db.job("k10plus", "p", "p");
    db.batch("k10plus", "p", 0, [make("a", "Timaş"), make("b", "İlk Genç Timaş")], true);
    expect(db.stats().counts.editions).toBe(1);
    expect(db.review(0, 10)).not.toContainEqual(expect.objectContaining({ code: "identifier-conflict" }));
  });

  it("yerleşik veritabanına baskıları kalıcı numarayla, ihtilaflı alanlarıyla aktarır", () => {
    const make = (id: string, extra: Record<string, string>): RecordInput => ({ id, raw: id, url: `https://example.org/${id}`,
      creators: [{ creator: { creatorType: "author", lastName: "Kaya", firstName: "Ali" }, path: "100" }, { creator: { creatorType: "translator", lastName: "Ak", firstName: "Can" }, path: "700" }],
      fields: Object.entries({ place: "Ankara", publisher: "Yayınevi", date: "2001", ...extra }).map(([field, value]) => ({ field, value, path: field })) });
    const build = () => {
      const db = catalog();
      db.job("k10plus", "x", "x");
      db.batch("k10plus", "x", 0, [make("a", { title: "Birinci Kitap", ISBN: "9789751604439" }), make("b", { title: "İkinci Kitap", ISBN: "9786054791712", language: "tr" })], true);
      db.job("dnb", "y", "y");
      db.batch("dnb", "y", 0, [make("c", { title: "Birinci Kitap", ISBN: "9789751604439" }), make("d", { title: "İkinci Kitap", ISBN: "9786054791712", language: "en" })], true);
      return db.builtinBooks(0, 100);
    };
    const first = build();
    // Dili kaynaklarda ayrılan "İkinci Kitap" de alınır; ihtilafı ve her kaynağın değeri kayıtta.
    expect(first.recs).toHaveLength(2);
    expect(first.skipped).toBe(0);
    const second = first.recs[1]!;
    expect([second[2], second[11], second[12]]).toEqual(["İkinci Kitap", second[14]![0]![1][0]![0], "ihtilaf"]);
    expect(second[14]).toEqual([["language", expect.arrayContaining([["tr", "k10plus"], ["en", "dnb"]])]]);
    expect(second[14]![0]![1]).toHaveLength(2);
    expect(first.recs[0]![14]).toBeUndefined();
    const [key, creators, title, publisher, place, date, , , , isbn, , , how, sources] = first.recs[0]!;
    expect({ creators, title, publisher, place, date, isbn, how, sources }).toEqual({ creators: "Kaya|Ali|a;Ak|Can|t", title: "Birinci Kitap",
      publisher: "Yayınevi", place: "Ankara", date: "2001", isbn: "9789751604439", how: "iki", sources: "dnb,k10plus" });
    expect(key).toMatch(/^KTP[0-9A-Z]{10}$/);
    expect(build().recs[0]![0]).toBe(key);
    const single = catalog();
    single.job("k10plus", "z", "z");
    single.batch("k10plus", "z", 0, [make("e", { title: "Kütüphane Kitabı" })], true);
    single.job("crossref", "w", "w");
    single.batch("crossref", "w", 0, [make("f", { title: "Yayınevi Kitabı" })], true);
    expect(single.builtinBooks(0, 10).recs.map(r => [r[2], r[12]])).toEqual([["Kütüphane Kitabı", "kutuphane"], ["Yayınevi Kitabı", "tek"]]);
  });

  it("çevirmeni kaynaklarda ayrılan baskıda her kaynağın çevirmeni kayda yazılır", () => {
    const make = (id: string, translator: string): RecordInput => ({ id, raw: id, url: `https://example.org/${id}`,
      creators: [{ creator: { creatorType: "author", lastName: "Kaya", firstName: "Ali" }, path: "100" },
        { creator: { creatorType: "translator", lastName: translator, firstName: "Can" }, path: "700" }],
      fields: Object.entries({ title: "Ortak Kitap", ISBN: "9789751604439", place: "Ankara", publisher: "Yayınevi", date: "2001" }).map(([field, value]) => ({ field, value, path: field })) });
    const db = catalog();
    db.job("k10plus", "x", "x");
    db.batch("k10plus", "x", 0, [make("a", "Ak")], true);
    db.job("dnb", "y", "y");
    db.batch("dnb", "y", 0, [make("b", "Ok")], true);
    const recs = db.builtinBooks(0, 10).recs;
    expect(recs).toHaveLength(1);
    const d = recs[0]![14]!;
    expect(d.map((x) => x[0])).toEqual(["creators:translator"]);
    // Kayıtta gösterilen çevirmen ilk değer; iki kaynağın değeri de kaynağıyla.
    const shown = recs[0]![1].split(";").filter((p) => p.endsWith("|t")).map((p) => p.split("|").slice(0, 2).join(", ")).join("; ");
    expect(d[0]![1][0]![0]).toBe(shown);
    expect(d[0]![1]).toEqual(expect.arrayContaining([["Ak, Can", "k10plus"], ["Ok, Can", "dnb"]]));
    expect(recs[0]![12]).toBe("ihtilaf");
  });

  it("tarihî ve çok yerli yayın yeri yazımlarında Türkiye kapsamını tanır", () => {
    for (const place of ["Konstantinopel", "Constantinople", "Dersaadet", "Der-i Saadet", "Smyrna", "Angora", "İstanbul [u.a.]",
      "Ankara ; Berlin", "Istanbul : Selbstverl.", "Eskişehir", "Istanbul, Turkiye", "Sarıyer/Istanbul", "Kadıköy-Istanbul",
      "Kızılay, Ankara", "Istanbul - Türkiyä", "Imak, Istanbul", "İst[anbul]", "Dersaʿādet (=Der-i Saʿādet) [=İstanbul]",
      "Dersaadet [d.i. İstanbul]", "(Ankara [usw.]", "[Ḳosṭanṭinīye", "Qusṭanṭinīye", "Qośṭandina [Konstantinopel]", "En Smyrnē", "Derseadet",
      "Ist'anpowl", "En Kōnstantinupolei", "K. Polis", "Qusṭanṭīnīyah", "Stenbol", "Gebze", "Beyoğlu İstanbul", "Anakara", "Cağaloğlu, İst.", "Dârülhilâfetilaliyye"]) expect(turkeyPlace(place), place).toBe(true);
    for (const place of ["Berlin", "Wien [u.a.]", "London ; New York", "Kahire", "Paris", "Frankfurt am Main", "Barcelona, Spain", "Garmisch-Partenkirchen", "Van Nuys, Calif.",
      "Nea Smyrnē", "[Chicago:] Field Mus. of Natural History", "Los Angeles", "Lefkoşa", "Gazimağusa", "Üsküp"]) expect(turkeyPlace(place), place).toBe(false);
    expect(publicationScope({ place: "Konstantinopel" })).toBe("TR");
    expect(publicationScope({ place: "Berlin ; İstanbul", country: "gw" })).toBe("conflict");
    expect(publicationScope({ place: "Imak, Istanbul", country: "gw" })).toBe("conflict");
    expect(publicationScope({ place: "Berlin", otherPlaces: "İstanbul" })).toBe("TR");
    expect(publicationScope({ place: "Berlin", otherPlaces: "İstanbul", country: "gw" })).toBe("conflict");
    expect(publicationScope({ place: "Berlin", otherPlaces: "Wien" })).toBe("unknown");
    expect(publicationScope({ place: "Lefkoşa" })).toBe("unknown");
    expect(publicationScope({ place: "Lefkoşa", country: "TR" })).toBe("conflict");
    expect(publicationScope({ place: "Lefkoşa ; İstanbul", country: "TR" })).toBe("TR");
    expect(publicationScope({ place: "Kahire", country: "TR" })).toBe("conflict");
    expect(publicationScope({ place: "Frankfurt am Main", country: "TR" })).toBe("conflict");
    expect(publicationScope({ place: "Ouagadougou", country: "TR" })).toBe("TR");
    expect(publicationScope({ place: "Paris ; İstanbul", country: "TR" })).toBe("TR");
  });

  it("pilot anlık görüntüsüne kaldığı satırdan devam eder ve tekrar aktarmaz", async () => {
    const db = catalog(join(temp, "pilot.sqlite"));
    const file = root("data/catalog/pilot/ttk.jsonl");
    expect(await ingestFile(db, "ttk", file, { limit: 2 })).toEqual({ cursor: 2, state: "paused" });
    expect(await ingestFile(db, "ttk", file)).toEqual({ cursor: 7, state: "completed" });
    expect(await ingestFile(db, "ttk", file)).toEqual({ cursor: 7, state: "completed" });
    await ingestFile(db, "asbu", root("data/catalog/pilot/asbu.jsonl"));
    expect(db.stats().counts).toMatchObject({ raw: 8, editions: 7, works: 6 });
    const [six, seven] = db.ids(0, 2);
    expect(six!.work_id).toBe(seven!.work_id);
    expect(db.item(six!.id)?.fields).toMatchObject({ ISBN: "9789751604439", edition: "6", date: "2018", numPages: "117" });
    expect(db.item(seven!.id)?.fields).toMatchObject({ ISBN: "9789751604439", edition: "7", date: "2020" });
    expect(db.details(six!.id)?.evidence).toContainEqual(expect.objectContaining({ field: "numPages", source: "asbu", path: "Tanım / sayfa", selected: 1 }));
  });

  it("ISBN çakışmalarını ve kanıtsız Türkiye kapsamını incelemeye ayırır", () => {
    const db = catalog();
    const make = (id: string, title: string, isbn: string, place = "Ankara"): RecordInput => ({
      id, raw: JSON.stringify({ id, title, isbn, place }), url: `https://example.org/${id}`, creators: [],
      fields: Object.entries({ title, ISBN: isbn, place, date: "2018" }).map(([field, value]) => ({ field, value, path: field })),
    });
    db.job("exchange", "test", "test");
    db.batch("exchange", "test", 0, [
      make("1", "Başlık", "9789751604439"),
      make("2", "Ayrı Eser", "9789751604439"),
      make("3", "Başka Eser", "9789751604438", ""),
    ], true);
    expect(db.stats().counts.editions).toBe(1);
    expect(db.review(0, 25)).toEqual(expect.arrayContaining([
      expect.objectContaining({ code: "identifier-conflict", target_id: 1 }),
      expect.objectContaining({ code: "scope-unknown" }),
      expect.objectContaining({ code: "invalid-isbn" }),
    ]));
    expect(() => db.batch("exchange", "test", 0, [], true)).toThrow("değiştirildi");
  });

  it("bağımsız MARC adaptörlerinde yayın yeri ve katkı rollerini korur", async () => {
    const xml = readFileSync(root("test/fixtures/k10plus-9786054791712.xml"), "utf8");
    const file = join(temp, "doab.xml");
    const record = xml.match(/<record xmlns=[\s\S]+?<\/record>/)?.[0]!;
    writeFileSync(file, `<collection xmlns="http://www.loc.gov/MARC21/slim">${record}</collection>`);
    const db = catalog();
    await ingestFile(db, "k10plus", root("test/fixtures/k10plus-9786054791712.xml"));
    const entries = [];
    for await (const entry of marcFile(file, "doab")) entries.push(entry);
    expect(entries).toHaveLength(1);
    expect(db.item(1)?.fields).toMatchObject({ place: "İstanbul", ISBN: "9786054791712", edition: "1" });
    expect(db.item(1)?.creators.map(c => c.creatorType)).toEqual(expect.arrayContaining(["author", "translator", "editor"]));
  });

  it("MARC ortak yayınında sonraki yayın yerlerini kapsam kanıtı olarak saklar", async () => {
    const xml = `<collection xmlns="http://www.loc.gov/MARC21/slim"><record><leader>00000nam a2200000 i 4500</leader>
      <controlfield tag="001">ortak-1</controlfield><controlfield tag="008">261124s2026    gw            000 0 ger d</controlfield>
      <datafield tag="020" ind1=" " ind2=" "><subfield code="a">9789751604439</subfield></datafield>
      <datafield tag="245" ind1="1" ind2="0"><subfield code="a">Ortak Kitap</subfield></datafield>
      <datafield tag="264" ind1=" " ind2="1"><subfield code="a">Berlin</subfield><subfield code="a">İstanbul</subfield><subfield code="b">Verlag</subfield><subfield code="c">2026</subfield></datafield>
    </record><record><leader>00000nam a2200000 i 4500</leader>
      <controlfield tag="001">ortak-2</controlfield><controlfield tag="008">261124s2026    xx            000 0 tur d</controlfield>
      <datafield tag="245" ind1="1" ind2="0"><subfield code="a">İkinci Ortak Kitap</subfield></datafield>
      <datafield tag="264" ind1=" " ind2="1"><subfield code="a">Wien</subfield><subfield code="b">A</subfield><subfield code="c">2025</subfield></datafield>
      <datafield tag="264" ind1=" " ind2="1"><subfield code="a">Ankara</subfield><subfield code="b">B</subfield></datafield>
    </record></collection>`;
    const file = join(temp, "ortak.xml");
    writeFileSync(file, xml);
    const db = catalog();
    await ingestFile(db, "k10plus", file);
    expect(db.review(0, 10)).toContainEqual(expect.objectContaining({ external_id: "ortak-1", code: "scope-conflict" }));
    expect(db.stats().counts.editions).toBe(1);
    expect(db.item(1)?.fields).toMatchObject({ title: "İkinci Ortak Kitap", place: "Wien" });
    expect(db.details(1)?.evidence).toContainEqual(expect.objectContaining({ field: "otherPlaces", observed: "Ankara", path: "264$a[1…]" }));
  });

  it("245$b paralel başlığını seçili başlıktan ayırır, alt başlığı korur", async () => {
    const rec = (id: string, b: string) => `<record><leader>00000nam a2200000 i 4500</leader><controlfield tag="001">${id}</controlfield>
      <controlfield tag="008">261124s2021    tu            000 0 tur d</controlfield>
      <datafield tag="245" ind1="1" ind2="0"><subfield code="a">Kamusallığın Yapısal Dönüşümü :</subfield><subfield code="b">${b}</subfield></datafield>
      <datafield tag="264" ind1=" " ind2="1"><subfield code="a">İstanbul</subfield><subfield code="b">İletişim</subfield><subfield code="c">2021</subfield></datafield></record>`;
    const file = join(temp, "paralel.xml");
    writeFileSync(file, `<collection xmlns="http://www.loc.gov/MARC21/slim">${rec("p1", "= Strukturwandel der Öffentlichkeit")}${rec("p2", "Burjuva Toplumu = Strukturwandel")}</collection>`);
    const entries = [];
    for await (const entry of marcFile(file, "k10plus")) entries.push(entry);
    const field = (i: number, name: string) => entries[i]!.fields.find(f => f.field === name)?.value;
    expect(field(0, "title")).toBe("Kamusallığın Yapısal Dönüşümü");
    expect(field(0, "parallelTitle")).toBe("Strukturwandel der Öffentlichkeit");
    expect(field(1, "title")).toBe("Kamusallığın Yapısal Dönüşümü: Burjuva Toplumu");
    expect(field(1, "parallelTitle")).toBe("Strukturwandel");
  });

  it("264$c tarihini İSNAD biçimine getirir; belirsiz ve uyuşmayan tarihleri olduğu gibi bırakır", async () => {
    expect(marcDate("Ekim 2026")).toBe("2026");
    expect(marcDate("ekim 2022")).toBe("2022");
    expect(marcDate("Mayis 2025")).toBe("2025");
    expect(marcDate("3. März 2019")).toBe("2019");
    expect(marcDate("December 2025")).toBe("2025");
    expect(marcDate("c2014")).toBe("2014");
    expect(marcDate("c 2015")).toBe("2015");
    expect(marcDate("1430 h. [2009]")).toBe("1430/2009");
    expect(marcDate("[1913] = 1331 h")).toBe("1331/1913");
    expect(marcDate("1445h = 2024")).toBe("1445/2024");
    expect(marcDate("2013 = 1434 h")).toBe("1434/2013");
    expect(marcDate("1317 [h.=1900]")).toBe("1317/1900");
    expect(marcDate("1415 [1995]")).toBe("1415/1995");
    expect(marcDate("Haziran, Temmuz, Ağustos 2026")).toBe("2026");
    expect(marcDate("Eylül/September 2025")).toBe("2025");
    expect(marcDate("Eylül 2022 [September 2022]")).toBe("2022");
    expect(marcDate("Mayıs-Ağustos 2018")).toBe("2018");
    expect(marcDate("2024 Ocak")).toBe("2024");
    expect(marcDate("Ekım 2025")).toBe("2025");
    expect(marcDate("Aǧustos 2025")).toBe("2025");
    expect(marcDate("Septembre 2025")).toBe("2025");
    expect(marcDate("Mart2021")).toBe("2021");
    expect(marcDate("1444 = 2022")).toBe("1444/2022");
    expect(marcDate("[1339] 1920")).toBe("1339/1920");
    expect(marcDate("1322 1904")).toBe("1322/1904");
    // Two Gregorian years, Rumi/mali years and a Hijri label that does not fit the Gregorian year stay for review.
    expect(marcDate("1989 [1990]")).toBe("1989 [1990]");
    expect(marcDate("1340 [māl]")).toBe("1340 [māl]");
    expect(marcDate("[1922] = 1338 h.s̆")).toBe("[1922] = 1338 h.s̆");
    expect(marcDate("[1922] = 1338 h")).toBe("[1922] = 1338 h");
    expect(marcDate("ca. 2018")).toBe("ca. 2018");
    expect(marcDate("2024?")).toBe("2024?");
    expect(marcDate("2026-")).toBe("2026-");
    expect(marcDate("h1346")).toBe("h1346");
    expect(marcDate("Ekim")).toBe("Ekim");
    expect(marcDate("Ekim 2020-")).toBe("Ekim 2020-");
    expect(marcDate("Mayıs 2018 - Ağustos 2019")).toBe("Mayıs 2018 - Ağustos 2019");
    expect(marcDate("2017 [erschienen] 2018")).toBe("2017 [erschienen] 2018");
    expect(marcDate("[1923] = 1339 m")).toBe("[1923] = 1339 m");
    // Rumi 1341 is 1925; Hijri 1341 is 1922/23: the pair is not Hijri/Gregorian.
    expect(marcDate("[1341] 1925")).toBe("[1341] 1925");
    expect(marcDate("1371 [1992]")).toBe("1371 [1992]");
    expect(marcDate("1344 [1925/26]")).toBe("1344 [1925/26]");
    expect(marcDate("2021-yili fewral")).toBe("2021-yili fewral");
    const file = join(temp, "tarih.xml");
    writeFileSync(file, `<collection xmlns="http://www.loc.gov/MARC21/slim"><record><leader>00000nam a2200000 i 4500</leader><controlfield tag="001">t1</controlfield>
      <controlfield tag="008">261124s2026    tu            000 0 tur d</controlfield>
      <datafield tag="245" ind1="1" ind2="0"><subfield code="a">Tefsir Usulü</subfield></datafield>
      <datafield tag="264" ind1=" " ind2="1"><subfield code="a">İstanbul</subfield><subfield code="b">Yayınevi</subfield><subfield code="c">Ekim 2026</subfield></datafield></record></collection>`);
    const entries = [];
    for await (const entry of marcFile(file, "k10plus")) entries.push(entry);
    expect(entries[0]!.fields.find(f => f.field === "date")).toMatchObject({ value: "2026", path: "264$c" });
  });

  it("cilt başlığındaki sorumluluk bildirimini yalnız kaydın kendi katkıcılarını sayıyorsa ayıklar", async () => {
    const yilmaz = [{ lastName: "Yılmaz", firstName: "Süleyman" }];
    expect(titleWithoutStatement("Medeni Hukuk. Cilt 5 Eşya Hukuku / Süleyman Yılmaz", yilmaz)).toBe("Medeni Hukuk. Cilt 5 Eşya Hukuku");
    expect(titleWithoutStatement("Side Antik Kenti. 2 / Editörler Prof. Dr. Hüseyin Sabri Alanyalı, Doç. Dr. Serap Akca",
      [{ lastName: "Alanyalı", firstName: "Hüseyin Sabri" }, { lastName: "Akca", firstName: "Serap" }])).toBe("Side Antik Kenti. 2");
    expect(titleWithoutStatement("Osmanlı Devletinde Kim Kimdi?. 1 Osmanoğulları / Hazırlıyan Gültekin Oransay",
      [{ lastName: "Oransay", firstName: "Gültekin" }])).toBe("Osmanlı Devletinde Kim Kimdi?. 1 Osmanoğulları");
    // Slashes of the title itself, statements naming someone who is not a creator, and records without creators stay.
    expect(titleWithoutStatement("Güneydoğu Günlükleri: Siyah / Beyaz Anılar (1970-2006)", [{ lastName: "Değertekin", firstName: "Halil" }]))
      .toBe("Güneydoğu Günlükleri: Siyah / Beyaz Anılar (1970-2006)");
    expect(titleWithoutStatement("Sicil (H. 1279-1280 / M. 1862-1863)", [{ lastName: "Tuğ", firstName: "Ramazan" }])).toBe("Sicil (H. 1279-1280 / M. 1862-1863)");
    expect(titleWithoutStatement("Aleviler ve Alevilik. 1 / Editörler Şükrü Aslan, Çiğdem Boz, Cemal Salman",
      [{ lastName: "Aslan", firstName: "Şükrü" }, { lastName: "Bozdağ", firstName: "Çiğdem" }, { lastName: "Salman", firstName: "Cemal" }]))
      .toBe("Aleviler ve Alevilik. 1 / Editörler Şükrü Aslan, Çiğdem Boz, Cemal Salman");
    expect(titleWithoutStatement("Sevimli Canavarlar. Kitap 9 / Çeviren: Ayşe Selen ; Resimleyen: Bernhard Förth", [{ lastName: "Selen", firstName: "Ayşe" }]))
      .toBe("Sevimli Canavarlar. Kitap 9 / Çeviren: Ayşe Selen ; Resimleyen: Bernhard Förth");
    expect(titleWithoutStatement("İskender Pala Bütün Eserleri. 44 Şahane Gazeller / Hazırlayan İskender Pala", []))
      .toBe("İskender Pala Bütün Eserleri. 44 Şahane Gazeller / Hazırlayan İskender Pala");
    const file = join(temp, "cilt.xml");
    writeFileSync(file, `<collection xmlns="http://www.loc.gov/MARC21/slim"><record><leader>00000nam a2200000 i 4500</leader><controlfield tag="001">c1</controlfield>
      <controlfield tag="008">261124s2020    tu            000 0 tur d</controlfield>
      <datafield tag="100" ind1="1" ind2=" "><subfield code="a">Yılmaz, Süleyman</subfield><subfield code="4">aut</subfield></datafield>
      <datafield tag="245" ind1="1" ind2="0"><subfield code="a">Medeni Hukuk</subfield><subfield code="n">Cilt 5</subfield><subfield code="p">Eşya Hukuku / Süleyman Yılmaz</subfield></datafield>
      <datafield tag="264" ind1=" " ind2="1"><subfield code="a">İstanbul</subfield><subfield code="b">Yayınevi</subfield><subfield code="c">2020</subfield></datafield></record></collection>`);
    const entries = [];
    for await (const entry of marcFile(file, "k10plus")) entries.push(entry);
    expect(entries[0]!.fields.find(f => f.field === "title")).toMatchObject({ value: "Medeni Hukuk. Cilt 5 Eşya Hukuku" });
    expect(entries[0]!.creators).toContainEqual(expect.objectContaining({ creator: expect.objectContaining({ lastName: "Yılmaz" }) }));
  });

  it("toplantı adını (111/711) yazar saymaz, kanıt olarak saklar", async () => {
    const file = join(temp, "toplanti.xml");
    writeFileSync(file, `<collection xmlns="http://www.loc.gov/MARC21/slim"><record><leader>00000nam a2200000 i 4500</leader>
      <controlfield tag="001">t1</controlfield><controlfield tag="008">261124s2024    tu            100 0 tur d</controlfield>
      <datafield tag="111" ind1="2" ind2=" "><subfield code="a">Sorumluluk Hukuku Sempozyumu</subfield></datafield>
      <datafield tag="245" ind1="1" ind2="0"><subfield code="a">Sorumluluk Hukuku Sempozyumu - III</subfield></datafield>
      <datafield tag="264" ind1=" " ind2="1"><subfield code="a">Ankara</subfield><subfield code="b">Yayınevi</subfield><subfield code="c">2024</subfield></datafield>
      <datafield tag="700" ind1="1" ind2=" "><subfield code="a">Kaya, Ali</subfield><subfield code="4">edt</subfield></datafield>
    </record></collection>`);
    const entries = [];
    for await (const entry of marcFile(file, "k10plus")) entries.push(entry);
    expect(entries[0]!.creators.map(c => c.creator.creatorType)).toEqual(["editor"]);
    expect(entries[0]!.fields).toContainEqual(expect.objectContaining({ field: "meetingName", value: "Sorumluluk Hukuku Sempozyumu", path: "111[0]$a" }));
  });

  it("kaynak metne gömülü alt alan işaretlerini temizler", async () => {
    const file = join(temp, "isaret.xml");
    writeFileSync(file, `<collection xmlns="http://www.loc.gov/MARC21/slim"><record><leader>00000nam a2200000 i 4500</leader>
      <controlfield tag="001">i1</controlfield><controlfield tag="008">261124s1919    tu            000 0 tur d</controlfield>
      <datafield tag="245" ind1="1" ind2="0"><subfield code="a">Izmir Vilayetinde Yunan Vahşeti$bMayıs 1919'dan Temmuz 1919'a Kadar$dSelim Erdoğan</subfield></datafield>
      <datafield tag="264" ind1=" " ind2="1"><subfield code="a">İstanbul</subfield><subfield code="b">$nBarış Kitap</subfield><subfield code="c">1919</subfield></datafield>
    </record></collection>`);
    const entries = [];
    for await (const entry of marcFile(file, "k10plus")) entries.push(entry);
    const field = (name: string) => entries[0]!.fields.find(f => f.field === name)?.value;
    expect(field("title")).toBe("Izmir Vilayetinde Yunan Vahşeti: Mayıs 1919'dan Temmuz 1919'a Kadar");
    expect(field("publisher")).toBe("Barış Kitap");
  });

  it("kesik takvim notunu onarır, yalnız ülke adı olan yeri ülke kanıtı sayar", async () => {
    expect(cleanClaim({ field: "date", value: "1343 [h", path: "264$c" }).value).toBe("1343 [h]");
    expect(cleanClaim({ field: "date", value: "1341 ([māl.]", path: "264$c" }).value).toBe("1341 [māl.]");
    expect(cleanClaim({ field: "date", value: "1293 [1876]", path: "264$c" }).value).toBe("1293 [1876]");
    // Hebrew calendar (Jewish prints of Istanbul, Salonika, İzmir): the cataloguer's Gregorian year, or the two it spans.
    expect(cleanClaim({ field: "date", value: "5688 [1928]", path: "264$c" }).value).toBe("1928");
    expect(cleanClaim({ field: "date", value: "5420 [1659 oder 1660]", path: "264$c" }).value).toBe("1659/1660");
    expect(cleanClaim({ field: "date", value: "5297 [1536-37]", path: "264$c" }).value).toBe("1536/1537");
    expect(cleanClaim({ field: "date", value: "5615 = 1855", path: "264$c" }).value).toBe("1855");
    expect(cleanClaim({ field: "date", value: "5722", path: "264$c" }).value).toBe("1961/1962");
    expect(cleanClaim({ field: "date", value: "5658 [1913]", path: "264$c" }).value).toBe("5658 [1913]");
    expect(cleanClaim({ field: "date", value: "5145", path: "264$c" }).value).toBe("5145");
    for (const unknown of ["19XX-", "20XX", "18XX-", "197X"]) expect(cleanClaim({ field: "date", value: unknown, path: "264$c" }).value).toBe("");
    for (const known of ["1997-", "ca. 1970", "2003"]) expect(cleanClaim({ field: "date", value: known, path: "264$c" }).value).toBe(known);
    for (const unknown of ["s.a", "o.J", "o. J.", "n.d.", "[s.a.]"]) expect(cleanClaim({ field: "date", value: unknown, path: "264$c" }).value, unknown).toBe("");
    expect(cleanClaim({ field: "date", value: "(1983)", path: "264$c" }).value).toBe("1983");
    expect(cleanClaim({ field: "publisher", value: "Dost Kitabevi [u.a.]", path: "264$b" }).value).toBe("Dost Kitabevi");
    expect(cleanClaim({ field: "publisher", value: "Usas Yayınları", path: "264$b" }).value).toBe("Usas Yayınları");
    const file = join(temp, "ulke.xml");
    writeFileSync(file, `<collection xmlns="http://www.loc.gov/MARC21/slim"><record><leader>00000nam a2200000 i 4500</leader>
      <controlfield tag="001">u1</controlfield><controlfield tag="008">261124s1959    xx            000 0 tur d</controlfield>
      <datafield tag="245" ind1="1" ind2="0"><subfield code="a">Hatıralar</subfield></datafield>
      <datafield tag="264" ind1=" " ind2="1"><subfield code="a">Turkey</subfield><subfield code="b">Selek</subfield><subfield code="c">1959</subfield></datafield>
    </record></collection>`);
    const db = catalog();
    await ingestFile(db, "k10plus", file);
    expect(db.item(1)?.fields.place).toBeUndefined();
    expect(db.details(1)?.evidence).toContainEqual(expect.objectContaining({ field: "country", value: "TR", path: "264$a" }));
  });

  it("başlıktan katalogcu cilt notunu çıkarır, sorumluluk bildirimini korur", async () => {
    const file = join(temp, "not.xml");
    writeFileSync(file, `<collection xmlns="http://www.loc.gov/MARC21/slim"><record><leader>00000nam a2200000 i 4500</leader>
      <controlfield tag="001">n1</controlfield><controlfield tag="008">261124s1998    tu            000 0 tur d</controlfield>
      <datafield tag="245" ind1="1" ind2="0"><subfield code="a">Din Kültürü ve Ahlâk Bilgisi</subfield><subfield code="n">2, [Schülerbd.] / Yazan: Ali Kaya</subfield></datafield>
      <datafield tag="264" ind1=" " ind2="1"><subfield code="a">İstanbul</subfield><subfield code="b">Salan</subfield><subfield code="c">1998</subfield></datafield>
    </record></collection>`);
    const entries = [];
    for await (const entry of marcFile(file, "k10plus")) entries.push(entry);
    expect(entries[0]!.fields.find(f => f.field === "title")?.value).toBe("Din Kültürü ve Ahlâk Bilgisi. 2 / Yazan: Ali Kaya");
  });

  it("DOAB'ın sabit leader ve 008 ülke kodunu kanıt saymadan yayın yerine göre ayırır", async () => {
    const db = catalog();
    await ingestFile(db, "doab", root("test/fixtures/doab-sample.xml"));
    expect(db.stats().counts).toMatchObject({ raw: 2, editions: 1 });
    const turkish = db.item(1)!;
    expect(turkish.fields).toMatchObject({ title: "Current Issues in Archival Science", place: "İstanbul",
      publisher: "Istanbul University Press", ISBN: "9786050717839", numPages: "104", language: "en" });
    expect(turkish.fields.country).toBeUndefined();
    expect(db.details(1)?.evidence).toContainEqual(expect.objectContaining({ field: "place", source: "doab", observed: "Istanbul, Turkiye", path: "260$a" }));
    expect(db.review(0, 10)).toContainEqual(expect.objectContaining({ code: "scope-unknown" }));
  });

  it("Türkiye ön süzgeciyle yalnız Türkiye kanıtlı kayıtları saklar ve devamda aynı konumdan sürer", async () => {
    const db = catalog();
    expect(await ingestFile(db, "doab", root("test/fixtures/doab-sample.xml"), { onlyTurkey: true, limit: 1 })).toEqual({ cursor: 1, state: "paused" });
    expect(db.stats().counts).toMatchObject({ raw: 0, editions: 0 });
    expect(await ingestFile(db, "doab", root("test/fixtures/doab-sample.xml"), { onlyTurkey: true })).toEqual({ cursor: 2, state: "completed" });
    expect(db.stats().counts).toMatchObject({ raw: 1, editions: 1 });
    expect(db.item(1)?.fields.title).toBe("Current Issues in Archival Science");
    expect(db.review(0, 10)).toEqual([]);
  });

  it("yayınevi MARC dosyasını ayrı kaynak olarak toplar ve kaydın bağlantısını saklar", async () => {
    const sample = readFileSync(root("test/fixtures/k10plus-9786054791712.xml"), "utf8");
    const record = sample.match(/<record xmlns=[\s\S]+?<\/record>/)?.[0]!;
    const link = "https://www.ozguryayinlari.com/book/example";
    const xml = record.replace("</record>", `<datafield tag="856"><subfield code="u">${link}</subfield></datafield></record>`);
    const file = join(temp, "publisher.xml");
    const mock: typeof fetch = async url => {
      expect(String(url)).toBe("https://www.ozguryayinlari.com/site/libraryFiles/downloadPublic/15");
      return new Response(xml, { headers: { "Content-Type": "text/xml" } });
    };
    await collectOzgur(file, mock);
    const db = catalog();
    await ingestFile(db, "ozgur", file);
    expect(db.stats().sources).toContainEqual(expect.objectContaining({ id: "ozgur", raw: 1, editions: 1 }));
    expect(db.details(1)?.evidence).toContainEqual(expect.objectContaining({ source: "ozgur", url: link }));
  });

  it("K10plus sorgusunu sayfalayarak tek MARCXML koleksiyonuna yazar", async () => {
    const sample = readFileSync(root("test/fixtures/k10plus-9786054791712.xml"), "utf8");
    const record = sample.match(/<record xmlns=[\s\S]+?<\/record>/)?.[0]!;
    const starts: string[] = [];
    let failures = 1;
    const mock: typeof fetch = async url => {
      const params = new URL(String(url)).searchParams;
      expect(params.get("query")).toBe("pica.lcd=XB-TR and pica.mat=B");
      if (failures-- > 0) return new Response("busy", { status: 503 });
      starts.push(params.get("startRecord")!);
      const n = Number(params.get("maximumRecords"));
      const body = Array.from({ length: n }, (_, i) =>
        `<zs:record><zs:recordData>${record.replace(/(<controlfield tag="001">)[^<]*/, `$1TEST${params.get("startRecord")}-${i}`)}</zs:recordData></zs:record>`).join("");
      return new Response(`<zs:searchRetrieveResponse xmlns:zs="http://www.loc.gov/zing/srw/"><zs:numberOfRecords>5</zs:numberOfRecords><zs:records>${body}</zs:records></zs:searchRetrieveResponse>`,
        { headers: { "Content-Type": "text/xml" } });
    };
    const file = join(temp, "k10plus-query.xml");
    expect(await collectK10plusQuery("pica.lcd=XB-TR and pica.mat=B", file, { pageSize: 2, limit: 3 }, mock))
      .toEqual({ query: "pica.lcd=XB-TR and pica.mat=B", total: 5, written: 3 });
    expect(starts).toEqual(["1", "3"]);
    const entries = [];
    for await (const entry of marcFile(file, "k10plus")) entries.push(entry.id);
    expect(entries).toEqual(["TEST1-0", "TEST1-1", "TEST3-0"]);
  }, 20_000);

  it("Crossref Türkiye üyelerinin kitaplarını toplar, taşıyıcılara ayırır ve konumu kapsam kanıtı saymaz", async () => {
    const works = [
      { DOI: "10.1234/Kitap.1", type: "monograph", title: ["Bir Kitap"], subtitle: ["Alt Başlık"], publisher: "Örnek Yayınları",
        "publisher-location": "Ankara", "isbn-type": [{ value: "9789751604439", type: "print" }, { value: "9786054791712", type: "electronic" }],
        "published-print": { "date-parts": [[2020]] }, issued: { "date-parts": [[2020, 5]] }, "edition-number": "2",
        author: [{ given: "Ayşe", family: "YILMAZ", sequence: "additional" }, { given: "Ali", family: "Kaya", sequence: "first" }],
        editor: [{ name: "Örnek Enstitüsü", sequence: "first" }], translator: [{ given: "Deniz", family: "Ak", sequence: "first" }],
        reference: [{ key: "atılmalı" }] },
      { DOI: "10.1234/kitap.2", type: "book", title: ["Yersiz Kitap"], publisher: "Örnek Yayınları", ISBN: ["9780306406157"],
        issued: { "date-parts": [[2019]] }, author: [{ given: "Can", family: "Demir", sequence: "first" }] },
      { DOI: "10.1234/bolum", type: "book-chapter", title: ["Bölüm"] },
    ];
    const urls: string[] = [];
    const mock: typeof fetch = async url => {
      urls.push(String(url));
      const u = new URL(String(url));
      if (u.pathname === "/members") {
        const cursor = u.searchParams.get("cursor");
        const items = cursor === "*" ? [
          { id: 7, "primary-name": "Örnek", location: "Ankara, Turkey", "counts-type": { all: { monograph: 1, book: 1 } } },
          { id: 8, "primary-name": "Başka", location: "Berlin, Germany", "counts-type": { all: { book: 9 } } },
          { id: 9, "primary-name": "Dergi", location: "Türkiye", "counts-type": { all: { "journal-article": 9 } } },
        ] : [];
        return Response.json({ message: { items, "next-cursor": "c2" } });
      }
      expect(u.pathname).toBe("/members/7/works");
      expect(u.searchParams.get("filter")).toContain("type:edited-book");
      return Response.json({ message: { items: u.searchParams.get("cursor") === "*" ? works : [], "next-cursor": "n2" } });
    };
    const file = join(temp, "crossref.jsonl");
    expect(await collectCrossref(file, {}, mock)).toEqual({ members: 1, written: 3 });
    const db = catalog();
    await ingestFile(db, "crossref", file);
    expect(db.stats().counts).toMatchObject({ raw: 3, editions: 2 });
    const print = db.item(1)!;
    expect(print.fields).toMatchObject({ title: "Bir Kitap: Alt Başlık", ISBN: "9789751604439", date: "2020", edition: "2", place: "Ankara" });
    expect(db.details(1)?.evidence).toContainEqual(expect.objectContaining({ field: "format", source: "crossref", observed: "Basılı", selected: 1 }));
    expect(print.fields.DOI).toBeUndefined();
    expect(print.creators.map(c => [c.creatorType, c.lastName ?? c.name])).toEqual([["author", "Kaya"], ["author", "YILMAZ"], ["editor", "Örnek Enstitüsü"], ["translator", "Ak"]]);
    expect(readFileSync(file, "utf8")).not.toContain("atılmalı");
    expect(db.item(2)?.fields).toMatchObject({ ISBN: "9786054791712" });
    expect(db.details(2)?.evidence).toContainEqual(expect.objectContaining({ field: "format", observed: "Elektronik", selected: 1 }));
    expect(db.details(1)?.evidence).toContainEqual(expect.objectContaining({ field: "place", source: "crossref", path: "publisher-location" }));
    expect(db.review(0, 10)).toContainEqual(expect.objectContaining({ external_id: "10.1234/kitap.2", code: "scope-unknown" }));
  });

  it("Crossref yayınevi alanındaki Türkiye yerini yer sayar; web adresini yayınevi saymaz", () => {
    const pick = (claims: { field: string; value: string; path: string }[]) => Object.fromEntries(claims.map(c => [c.field, [c.value, c.path]]));
    expect(pick(publisherClaims({ publisher: "Ankara:Pegem Akademi Yayıncılık" }))).toEqual({ publisher: ["Pegem Akademi Yayıncılık", "publisher"], place: ["Ankara", "publisher"] });
    expect(pick(publisherClaims({ publisher: "ankara: Pegem Akademi" }))).toMatchObject({ place: ["Ankara", "publisher"] });
    expect(pick(publisherClaims({ publisher: "Ankara: Pegem", "publisher-location": "Ankara, Türkiye" }))).toMatchObject({ place: ["Ankara, Türkiye", "publisher-location"] });
    expect(pick(publisherClaims({ publisher: "İstanbul University–Cerrahpaşa Press Serial Number: 88" }))).toMatchObject({ publisher: ["İstanbul University–Cerrahpaşa Press Serial Number: 88", "publisher"] });
    expect(pick(publisherClaims({ publisher: "Studies: A Press" }))).toMatchObject({ publisher: ["Studies: A Press", "publisher"], place: ["", "publisher-location"] });
    expect(pick(publisherClaims({ publisher: "https://www.pegem.net/kitabevi/1-kitabi.aspx" }))).toMatchObject({ publisher: ["", "publisher"] });
  });

  it("Crossref'te büyük harfle yazılmış kişi adını İSNAD biçimine çevirir; belirsiz I harfine dokunmaz", () => {
    expect(personCase("KİBAR", "FİLİZ")).toEqual(["Kibar", "Filiz"]);
    expect(personCase("ARIK", "ÇAĞDAŞ")).toEqual(["Arık", "Çağdaş"]);
    expect(personCase("GÜRÇKAYA", "SILA NUR")).toEqual(["Gürçkaya", "Sıla Nur"]);
    expect(personCase("MÜLLER", "INGRID")).toEqual(["MÜLLER", "INGRID"]);
    expect(personCase("ISIK", "ALI")).toEqual(["ISIK", "ALI"]);
    expect(personCase("BROWN", "ANNA")).toEqual(["Brown", "Anna"]);
    expect(personCase("Kaya", "Ali")).toEqual(["Kaya", "Ali"]);
    expect(personCase("YILMAZ", "")).toEqual(["YILMAZ", ""]);
  });

  it("Crossref derleme kitabında bölüm yazarlarını kitap yazarı saymaz; editörle atıf yapılır", async () => {
    const people = (n: number) => Array.from({ length: n }, (_, i) => ({ given: "Ad", family: `Yazar${i + 1}`, sequence: i ? "additional" : "first" }));
    const works = [
      { DOI: "10.1234/derleme", type: "book", title: ["Derleme"], ISBN: ["9789751604439"], author: people(4), editor: [{ given: "Ed", family: "Editör", sequence: "first" }] },
      { DOI: "10.1234/telif", type: "book", title: ["Telif"], ISBN: ["9786054791712"], author: people(1), editor: [{ given: "Ed", family: "Editör", sequence: "first" }] },
    ];
    const file = join(temp, "crossref-derleme.jsonl");
    writeFileSync(file, works.map(w => JSON.stringify(w)).join("\n"));
    const roles: string[][] = [];
    for await (const record of crossrefFile(file)) roles.push(record.creators.map(c => c.creator.creatorType));
    expect(roles).toEqual([["contributor", "contributor", "contributor", "contributor", "editor"], ["author", "editor"]]);
  });

  it("ilahiyat ve din bilimleri kitaplarını kütüphane sınıflamasından tanır", () => {
    for (const code of ["bkl:11.84", "bkl:11.83", "rvk:BE 8510", "ssgn:6,22", "ssgn:1", "lcc:BP173.5", "lcc:BL80", "ddc:297.1", "sdnb:200", "fid:RELBI"]) expect(isTheologyCode(code)).toBe(true);
    for (const code of ["bkl:15.68", "rvk:PJ 3590", "ssgn:6,23", "lcc:DR486", "ddc:956.1", "lcc:B765"]) expect(isTheologyCode(code)).toBe(false);
  });

  it("MARC adının ön ad sırasını 245$c başlık sayfası aktarımından alır", () => {
    expect(statementOrder("Tiryaki", "Bilgin Kübra", "editör Ömer Türker & Kübra Bilgin Tiryaki")).toBe("Kübra Bilgin");
    expect(statementOrder("Yakut İpekoğlu", "Hilal Ayşe", "Ayşe Hilal Yakut İpekoğlu")).toBe("Ayşe Hilal");
    expect(statementOrder("Türker", "Ömer", "editör Ömer Türker")).toBeNull();
    expect(statementOrder("Yılmaz", "Ahmet Mehmet", "Ahmet Mehmet Yılmaz")).toBeNull();
    expect(statementOrder("Yılmaz", "Ahmet Mehmet", "Mehmet Kaya ve Ahmet Yılmaz")).toBeNull();
  });

  it("Crossref kitap bölümlerini baskı saymadan saklar ve tek baskıya ISBN ile bağlar", async () => {
    const chapters = [
      { DOI: "10.1234/Bolum.1", type: "book-chapter", title: ["Birinci Bölüm"], page: "1-20", "container-title": ["Ortak Kitap"],
        "isbn-type": [{ value: "978-975-160-443-9", type: "print" }], author: [{ given: "Ece", family: "Kılıç", sequence: "first" }] },
      { DOI: "10.1234/bolum.2", type: "book-chapter", title: ["Sonradan Bağlanan"], ISBN: ["9786054791712"], page: "21-40" },
      { DOI: "10.1234/bolum.3", type: "book-chapter", title: ["İki Baskılı"], ISBN: ["9789753381086"] },
      { DOI: "10.1234/kitap", type: "book", title: ["Kitap Atlanır"] },
    ];
    const mock: typeof fetch = async url => {
      const u = new URL(String(url));
      expect(u.searchParams.get("filter")).toBe("type:book-chapter,type:book-section,type:book-part");
      return Response.json({ message: { items: u.searchParams.get("cursor") === "*" ? chapters : [], "next-cursor": "x" } });
    };
    const file = join(temp, "crossref-bolum.jsonl");
    expect(await collectCrossref(file, { members: ["7"], parts: true }, mock)).toEqual({ members: 1, written: 4 });
    const db = catalog();
    const book = (id: string, isbn: string, extra: Record<string, string> = {}): RecordInput => ({ id, raw: id, url: `https://example.org/${id}`, creators: [],
      fields: Object.entries({ title: `Kitap ${id}`, ISBN: isbn, place: "Ankara", ...extra }).map(([field, value]) => ({ field, value, path: field })) });
    db.job("k10plus", "b", "b");
    db.batch("k10plus", "b", 0, [book("a", "9789751604439"), book("c1", "9789753381086", { edition: "1" }), book("c2", "9789753381086", { title: "Kitap c1", edition: "2" })], true);
    const parts = [];
    for await (const part of crossrefParts(file)) parts.push(part);
    expect(parts).toHaveLength(3);
    expect(db.addParts("crossref", parts)).toEqual({ parts: 3, linked: 1 });
    expect(db.addParts("crossref", parts)).toEqual({ parts: 3, linked: 1 });
    expect(db.stats().counts).toMatchObject({ editions: 3, parts: 3, linkedParts: 1 });
    expect(db.details(1)?.parts).toEqual([expect.objectContaining({ doi: "10.1234/bolum.1", title: "Birinci Bölüm", pages: "1-20",
      creators: [expect.objectContaining({ creatorType: "author", lastName: "Kılıç" })] })]);
    db.job("k10plus", "d", "d");
    db.batch("k10plus", "d", 0, [book("d", "9786054791712")], true);
    expect(db.relinkParts()).toEqual({ linked: 1 });
    expect(db.stats().counts).toMatchObject({ parts: 3, linkedParts: 2 });
  });

  it("DNB sorgusunu 100'lük sayfalarla toplar ve kayıtları DNB kaynağıyla bağlar", async () => {
    const sample = readFileSync(root("test/fixtures/k10plus-9786054791712.xml"), "utf8");
    const record = sample.match(/<record xmlns=[\s\S]+?<\/record>/)?.[0]!
      .replace('<record xmlns="http://www.loc.gov/MARC21/slim">', '<record xmlns="http://www.loc.gov/MARC21/slim" type="Bibliographic">');
    const sizes: string[] = [];
    const mock: typeof fetch = async url => {
      const params = new URL(String(url)).searchParams;
      expect(new URL(String(url)).host).toBe("services.dnb.de");
      expect(params.get("recordSchema")).toBe("MARC21-xml");
      sizes.push(params.get("maximumRecords")!);
      return new Response(`<searchRetrieveResponse><numberOfRecords>1</numberOfRecords><records><record><recordData>${record}</recordData></record></records></searchRetrieveResponse>`,
        { headers: { "Content-Type": "text/xml" } });
    };
    const file = join(temp, "dnb.xml");
    expect(await collectDnbQuery("spr=tur and mat=books", file, {}, mock)).toEqual({ query: "spr=tur and mat=books", total: 1, written: 1 });
    expect(sizes).toEqual(["100"]);
    const db = catalog();
    await ingestFile(db, "dnb", file);
    expect(db.details(1)?.evidence).toContainEqual(expect.objectContaining({ source: "dnb", url: expect.stringMatching(/^https:\/\/d-nb\.info\//) }));
  });

  it("KBART satırını taşıyıcılarına ayırır ve yayın yeri kanıtı yoksa incelemeye alır", async () => {
    const columns = ["publication_type", "publication_title", "publisher_name", "title_url", "title_id",
      "print_identifier", "online_identifier", "date_monograph_published_print", "date_monograph_published_online",
      "monograph_volume", "monograph_edition", "first_author", "first_editor"];
    const row = ["monograph", "Kitap", "Özgür Yayınları", "https://www.ozguryayinlari.com/site/catalog/book/1",
      "10.1111/example", "9780306406157", "9783161484100", "2018", "2026", "", "", "Yazar Soyadı", "Editör Soyadı"];
    const tsv = [columns, row].map(cells => cells.join("\t")).join("\n");
    const file = join(temp, "publisher.tsv");
    const mock: typeof fetch = async url => {
      expect(String(url)).toBe("https://www.ozguryayinlari.com/site/tr/libraryFiles/downloadPublic/16");
      return new Response(tsv, { headers: { "Content-Type": "text/plain" } });
    };
    await collectOzgurKbart(file, mock);
    const records = [];
    for await (const record of ozgurKbart(file)) records.push(record);
    expect(records.map(r => r.id)).toEqual(["10.1111/example:online", "10.1111/example:print"]);
    expect(records[0]?.fields).toContainEqual({ field: "firstEditor", value: "Editör Soyadı", path: "first_editor" });
    expect(records[0]?.fields).toContainEqual({ field: "workDOI", value: "10.1111/example", path: "title_id" });
    expect(records[0]?.creators).toEqual([]);
    const db = catalog();
    await ingestFile(db, "ozgur-kbart", file);
    expect(db.stats().counts).toMatchObject({ raw: 2, editions: 0 });
    expect(db.review(0, 25).map(x => (x as { code: string }).code)).toEqual(["scope-unknown", "scope-unknown"]);
  });

  it("yayın yeri yoksa Türkiye ISBN grubunu kapsam kanıtı sayar; yazılı yer önce gelir", () => {
    expect(turkishIsbn("9789751604439")).toBe(true);
    expect(turkishIsbn("975-16-0443-5")).toBe(true);
    expect(turkishIsbn("9786054791712, 9780306406157")).toBe(false);
    expect(turkishIsbn("not-an-isbn")).toBe(false);
    expect(publicationScope({ ISBN: "9786054791712" })).toBe("TR");
    expect(publicationScope({ ISBN: "9780306406157" })).toBe("unknown");
    expect(publicationScope({ ISBN: "9789751604439", place: "Lefkoşa" })).not.toBe("TR");
    expect(publicationScope({ ISBN: "9789751604439", place: "Kahire" })).toBe("unknown");
    expect(publicationScope({ ISBN: "9789751604439", country: "DE" })).toBe("outside");
  });

  it("kapsamı kanıtlanan ham kaydı kaynağıyla bağlar ve ISBN çelişkisini korur", () => {
    const db = catalog();
    const record = (id: string, fields: Record<string, string>): RecordInput => ({
      id, raw: JSON.stringify(fields), url: `https://example.org/${id}`, creators: [],
      fields: Object.entries({ title: "Bir Kitap", ...fields }).map(([field, value]) => ({ field, value, path: field })),
    });
    const doi = "10.1111/example";
    const isbn = "9780306406157";
    db.job("ozgur-kbart", "sample", "sample");
    db.batch("ozgur-kbart", "sample", 0, [
      record("verified", { DOI: doi, ISBN: isbn, publisher: "Özgür Yayınları" }),
      record("different-isbn", { DOI: doi, ISBN: "9783161484100" }),
      record("unknown", { DOI: "10.1111/other", ISBN: "not-an-isbn" }),
    ], true);
    db.job("ozgur-kunye", "proof", "proof");
    db.batch("ozgur-kunye", "proof", 0, [record("proof", { DOI: doi, ISBN: isbn, place: "Gaziantep" })], true);
    expect(db.recheckScope("ozgur-kbart", 0, 2)).toEqual({ examined: 2, matched: 1, stillUnknown: 0, changedIssue: 1, after: 2 });
    expect(db.recheckScope("ozgur-kbart", 2, 2)).toEqual({ examined: 1, matched: 0, stillUnknown: 1, changedIssue: 0, after: 3 });
    expect(db.recheckScope("ozgur-kbart", 0, 5).matched).toBe(0);
    expect(db.stats().counts).toMatchObject({ raw: 4, editions: 1 });
    expect(db.item(1)?.fields).toMatchObject({ ISBN: isbn, place: "Gaziantep", publisher: "Özgür Yayınları" });
    expect(db.details(1)?.evidence).toContainEqual(expect.objectContaining({ field: "publisher", source: "ozgur-kbart", selected: 1 }));
    db.job("ttk", "page", "page");
    db.batch("ttk", "page", 0, ["https://example.org/sayfa-a", "https://example.org/sayfa-b"].map((url, i) =>
      record(`page-${i}`, { DOI: doi, ISBN: isbn, place: "Gaziantep", url })), true);
    expect(db.details(1)?.validation).not.toContainEqual(expect.objectContaining({ code: "field-conflict", detail: "url" }));
    const review = db.review(0, 25);
    expect(review).toContainEqual(expect.objectContaining({ external_id: "different-isbn", code: "identifier-conflict" }));
    expect(review.filter(r => (r as { code: string }).code === "invalid-isbn")).toHaveLength(1);
  });

  it("aynı ISBN'le başka yılda yapılan basımı ayrı baskı açar; yer de farklıysa incelemede bırakır", () => {
    const db = catalog();
    const make = (id: string, fields: Record<string, string>): RecordInput => ({
      id, raw: id, url: `https://example.org/${id}`,
      creators: [{ creator: { creatorType: "author", firstName: "Ahmet", lastName: "Yazar" }, path: "100", kind: "person" as const }],
      fields: Object.entries({ title: "Din Üzerine", publisher: "Sol Yayınları", ISBN: "9789751604439", ...fields })
        .map(([field, value]) => ({ field, value, path: field })),
    });
    db.job("k10plus", "a", "a");
    db.batch("k10plus", "a", 0, [make("2008", { date: "2008", place: "Ankara" })], true);
    db.job("isam", "b", "b");
    db.batch("isam", "b", 0, [make("1995", { date: "1995", place: "Ankara" }), make("1990", { date: "1990", place: "İstanbul" })], true);
    expect(db.stats().counts).toMatchObject({ editions: 2 });
    const codes = db.review(0, 25).map(x => (x as { external_id: string; code: string })).map(x => `${x.external_id}:${x.code}`);
    expect(codes).toContain("1990:identifier-conflict");
    expect(codes).not.toContain("1995:identifier-conflict");
  });

  it("miladî yılla birlikte verilen hicrî yılı ('2021/1442') aynı yayın yılı sayar", () => {
    const db = catalog();
    const make = (id: string, fields: Record<string, string>): RecordInput => ({
      id, raw: id, url: `https://example.org/${id}`,
      creators: [{ creator: { creatorType: "author", firstName: "Ahmet", lastName: "Yazar" }, path: "100", kind: "person" as const }],
      fields: Object.entries({ title: "Din Üzerine", publisher: "Sol Yayınları", ISBN: "9789751604439", place: "Ankara", ...fields })
        .map(([field, value]) => ({ field, value, path: field })),
    });
    db.job("k10plus", "a", "a");
    db.batch("k10plus", "a", 0, [make("miladi", { date: "2021" })], true);
    db.job("isam", "b", "b");
    db.batch("isam", "b", 0, [make("cift", { date: "2021/1442" }), make("ters", { date: "1442/2021" }), make("iki-hicri", { date: "1340/1342" })], true);
    const codes = db.review(0, 25).map(x => (x as { external_id: string; code: string })).map(x => `${x.external_id}:${x.code}`);
    expect(codes.filter(c => c.startsWith("cift:") || c.startsWith("ters:"))).toEqual([]);
    expect(db.stats().counts.editions).toBe(2);
  });

  it("bağlı harfleri, baştaki sıfırları ve 'Hz.' kısaltmasını aynı yazım sayar", () => {
    expect(equivalent("Au cœur du Bektachisme")).toBe(equivalent("Au coeur du Bektachisme"));
    expect(equivalent("Kur'an Sempozyumu: 02 - 04 Şubat 1996")).toBe(equivalent("Kur'an Sempozyumu: 2-4 Şubat 1996"));
    expect(equivalent("Hz. Muhammed'in Hayatı")).toBe(equivalent("Hazreti Muhammed'in Hayatı"));
    expect(equivalent("1000 Soru")).toBe("1000 soru");
    expect(equivalent("Ahzab")).toBe("ahzab");
  });

  it("ilahiyat sınıflı eserin sınıfsız diğer baskılarını eser kanıtıyla sayar", () => {
    const db = catalog();
    const make = (id: string, title: string, fields: Record<string, string>): RecordInput => ({
      id, raw: id, url: `https://example.org/${id}`,
      creators: [{ creator: { creatorType: "author", firstName: "Ahmet", lastName: "Yazar" }, path: "100", kind: "person" as const }],
      fields: Object.entries({ title, place: "İstanbul", ...fields }).map(([field, value]) => ({ field, value, path: field })),
    });
    db.job("k10plus", "a", "a");
    db.batch("k10plus", "a", 0, [
      make("2007", "Makâlât", { date: "2007", publisher: "Türkiye Diyanet Vakfı", ISBN: "9789751604439", subject: "bkl:11.83" }),
      make("2013", "Makâlât", { date: "2013", publisher: "Türkiye Diyanet Vakfı", ISBN: "9786054791712" }),
      make("roman", "Başka Bir Kitap", { date: "2013", publisher: "Türkiye Diyanet Vakfı" }),
    ], true);
    expect(db.stats().counts).toMatchObject({ editions: 3, works: 2 });
    expect(db.stats()).toMatchObject({ theology: 2, theologyDirect: 1, theologyByWork: 1 });
  });

  it("katkı adlarını alan sırasından bağımsız karşılaştırır, aksanı not sayar, başka adı incelemeye bırakır", () => {
    const db = catalog();
    const make = (id: string, creators: string[]): RecordInput => ({
      id, raw: id, url: `https://example.org/${id}`,
      creators: creators.map(value => ({ creator: JSON.parse(value), path: "100", kind: "person" as const })),
      fields: Object.entries({ title: "Bir Kitap", ISBN: "9789751604439", place: "Gaziantep", date: "2026" })
        .map(([field, value]) => ({ field, value, path: field })),
    });
    db.job("ozgur-kunye", "a", "a");
    db.batch("ozgur-kunye", "a", 0, [make("a", ['{"creatorType":"author","firstName":"Ozan Ekin","lastName":"Derin"}'])], true);
    db.job("ozgur", "b", "b");
    db.batch("ozgur", "b", 0, [make("b", ['{"creatorType":"author","lastName":"Derin","firstName":"Ozan Ekin"}'])], true);
    expect(db.details(1)?.validation.map(v => (v as { code: string }).code)).not.toContain("contributor-conflict");
    db.job("ttk", "c", "c");
    // Accents alone are a spelling note (user decision, 20 December 2026).
    db.batch("ttk", "c", 0, [make("c", ['{"creatorType":"author","lastName":"Dérin","firstName":"Ozan Ekin"}'])], true);
    expect(db.details(1)?.validation).toContainEqual(expect.objectContaining({ code: "contributor-spelling", detail: "author" }));
    expect(db.details(1)?.validation.map(v => (v as { code: string }).code)).not.toContain("contributor-conflict");
    // Another letter is another name: the shared ISBN no longer confirms the edition, so the record waits in review.
    db.job("dnb", "d", "d");
    db.batch("dnb", "d", 0, [make("d", ['{"creatorType":"author","lastName":"Darin","firstName":"Ozan Ekin"}'])], true);
    expect(db.review(0, 10)).toContainEqual(expect.objectContaining({ external_id: "d", code: "identifier-conflict" }));
  });

  it("aynı kişilerin bir kısmını yazan katkı listesini not sayar, dolu listeyi korur, başka adı çakışma bırakır", () => {
    const db = catalog();
    const author = '{"creatorType":"author","lastName":"Zeh","firstName":"Juli"}';
    const make = (id: string, translators: string[]): RecordInput => ({
      id, raw: id, url: `https://example.org/${id}`,
      creators: [author, ...translators.map(lastName => JSON.stringify({ creatorType: "translator", lastName, firstName: "Ayşe" }))]
        .map(value => ({ creator: JSON.parse(value), path: "700", kind: "person" as const })),
      fields: Object.entries({ title: "Bir Kitap", ISBN: "9789751604439", place: "İstanbul", date: "2010" })
        .map(([field, value]) => ({ field, value, path: field })),
    });
    const codes = () => db.details(1)?.validation.map(v => (v as { code: string }).code) ?? [];
    const translators = () => db.item(1)!.creators.filter(c => c.creatorType === "translator").map(c => c.lastName);
    db.job("ozgur-kunye", "a", "a");
    db.batch("ozgur-kunye", "a", 0, [make("a", ["Sarısayın"])], true);
    db.job("ozgur", "b", "b");
    db.batch("ozgur", "b", 0, [make("b", ["Sarısayın", "Kayaoğlu"])], true);
    // User decision, 21 December 2026: a list that omits some of the same people is a note; the fuller list is kept.
    expect(db.details(1)?.validation).toContainEqual(expect.objectContaining({ code: "contributor-subset", detail: "translator", level: "info" }));
    expect(translators()).toEqual(["Sarısayın", "Kayaoğlu"]);
    db.job("ttk", "c", "c");
    db.batch("ttk", "c", 0, [make("c", ["Kayaoğlu"])], true);
    expect(translators()).toEqual(["Sarısayın", "Kayaoğlu"]);
    expect(codes()).not.toContain("contributor-conflict");
    db.job("dnb", "d", "d");
    db.batch("dnb", "d", 0, [make("d", ["Altınçekiç"])], true);
    expect(codes()).toContain("contributor-conflict");
    expect(translators()).toEqual(["Sarısayın", "Kayaoğlu"]);
  });

  it("yalnız ad sırası, alan bölünüşü ya da aksanla ayrılan katkıyı bilgi notu sayar, başka harfi çakışma bırakır", () => {
    const db = catalog();
    const make = (id: string, creator: string): RecordInput => ({
      id, raw: id, url: `https://example.org/${id}`,
      creators: [{ creator: JSON.parse(creator), path: "100", kind: "person" as const }],
      fields: Object.entries({ title: "Bir Kitap", ISBN: "9789751604439", place: "İstanbul", date: "1970" })
        .map(([field, value]) => ({ field, value, path: field })),
    });
    db.job("ozgur-kunye", "a", "a");
    db.batch("ozgur-kunye", "a", 0, [make("a", '{"creatorType":"author","lastName":"Kemal","firstName":"Yaşar"}')], true);
    db.job("ozgur", "b", "b");
    db.batch("ozgur", "b", 0, [make("b", '{"creatorType":"author","name":"Yaşar Kemal"}')], true);
    expect(db.details(1)?.validation).toContainEqual(expect.objectContaining({ code: "contributor-spelling", detail: "author", level: "info" }));
    expect(db.details(1)?.validation.map(v => (v as { code: string }).code)).not.toContain("contributor-conflict");
    db.job("ttk", "c", "c");
    db.batch("ttk", "c", 0, [make("c", '{"creatorType":"author","lastName":"Kemâl","firstName":"Yaşar"}')], true);
    expect(db.details(1)?.validation.map(v => (v as { code: string }).code)).not.toContain("contributor-conflict");
    db.job("dnb", "d", "d");
    db.batch("dnb", "d", 0, [make("d", '{"creatorType":"author","lastName":"Kamal","firstName":"Yaşar"}')], true);
    expect(db.review(0, 10)).toContainEqual(expect.objectContaining({ external_id: "d", code: "identifier-conflict" }));
  });

  it("ISBN ve DOI ayrı baskıları gösteriyorsa kaydı tek baskıya bağlamaz", () => {
    const db = catalog();
    const record = (id: string, fields: Record<string, string>): RecordInput => ({
      id, raw: JSON.stringify(fields), url: `https://example.org/${id}`, creators: [],
      fields: Object.entries({ place: "Ankara", ...fields }).map(([field, value]) => ({ field, value, path: field })),
    });
    const isbn = "9789751604439";
    const doi = "10.1111/example";
    db.job("exchange", "identity", "identity");
    db.batch("exchange", "identity", 0, [
      record("a", { title: "Bir Kitap", ISBN: isbn }),
      record("b", { title: "Başka Kitap", DOI: doi }),
      record("conflict", { title: "Bir Kitap", ISBN: isbn, DOI: doi }),
    ], true);
    expect(db.stats().counts.editions).toBe(2);
    expect(db.item(1)?.fields.DOI).toBeUndefined();
    expect(db.review(0, 10)).toContainEqual(expect.objectContaining({ external_id: "conflict", code: "identifier-conflict" }));
  });

  it("iki kimliği ortak olan başlık varyantını gerekçeyle bağlar ve seçili künye değerlerini korur", () => {
    const db = catalog();
    const make = (id: string, fields: Record<string, string>): RecordInput => ({
      id, raw: JSON.stringify(fields), url: `https://example.org/${id}`, creators: [],
      fields: Object.entries({ date: "2026", format: "PDF", ...fields }).map(([field, value]) => ({ field, value, path: field })),
    });
    const isbn = "9789751604439";
    const doi = "10.1111/example";
    db.job("exchange", "target", "target");
    db.batch("exchange", "target", 0, [make("target", { title: "Sayı", ISBN: isbn, DOI: doi, place: "Gaziantep", publisher: "Publisher" })], true);
    db.job("ttk", "variants", "variants");
    db.batch("ttk", "variants", 0, [
      make("variant", { title: "Sayılar", ISBN: isbn, DOI: doi, publisher: "Yayınevi" }),
      make("incorrect", { title: "Sayılar", ISBN: "9786054791712", DOI: doi }),
      make("date-conflict", { title: "Sayılar", ISBN: isbn, DOI: doi, date: "2024" }),
    ], true);
    expect(() => db.approveTitleVariant(3, 1, "Yanlış ISBN")).toThrow(/ISBN ve DOI/);
    expect(() => db.approveTitleVariant(4, 1, "Farklı tarih")).toThrow(/Yayın ve katkı/);
    expect(db.approveTitleVariant(2, 1, "İki kayıtta da aynı ISBN ve DOI görüldü.")).toEqual({ raw: 2, edition: 1, changed: true });
    expect(db.approveTitleVariant(2, 1, "Yeniden deneme")).toEqual({ raw: 2, edition: 1, changed: false });
    expect(db.item(1)?.fields).toMatchObject({ title: "Sayı", publisher: "Publisher", place: "Gaziantep" });
    expect(db.details(1)?.evidence).toContainEqual(expect.objectContaining({ field: "title", source: "ttk", observed: "Sayılar", selected: 0 }));
    expect(db.details(1)?.validation).toContainEqual(expect.objectContaining({ code: "review:title-variant", detail: "İki kayıtta da aynı ISBN ve DOI görüldü." }));
    expect(db.review(0, 25)).not.toContainEqual(expect.objectContaining({ external_id: "variant" }));
  });

  it("Vefeyât yazımını kaynak kişi bağlantısıyla saklar", async () => {
    const file = join(temp, "vefeyat.csv");
    writeFileSync(file, "\uFEFFKısa Ad;Tam Ad;Orijinal Ad;Vefat Tarihi;Tanıtım;Kaynak Link\r\nİbn Haldûn;---;---;---;;https://islamansiklopedisi.org.tr/ibn-haldun\r\n");
    const db = catalog();
    await ingestFile(db, "ttk", root("data/catalog/pilot/ttk.jsonl"), { authority: loadAuthority(file) });
    expect(db.item(3)?.creators).toContainEqual({ creatorType: "author", name: "İbn Haldûn" });
    const evidence = db.details(3)?.evidence.find(r => (r as { field: string }).field === "creator:author") as { authority: string; observed: string };
    expect(JSON.parse(evidence.authority)).toMatchObject({ url: "https://islamansiklopedisi.org.tr/ibn-haldun", path: "Kısa Ad" });
    expect(evidence.observed).toContain("İbn Haldun");
  });

  it("CSL-JSON, BibTeX, RIS ve Zotero RDF ile kitap alışverişi yapar", async () => {
    const db = catalog();
    await ingestFile(db, "ttk", root("data/catalog/pilot/ttk.jsonl"));
    const item = db.item(4)!;
    const anonymous = db.item(7)!;
    expect(anonymous.creators.map(c => c.creatorType)).toEqual(["hazirlayan", "nasir"]);
    const zotero = await parseFile(zoteroRdf([anonymous], []), "anonim.rdf");
    expect(zotero.items[0]?.creators.map(c => c.creatorType)).toEqual(["hazirlayan", "nasir"]);
    const formats = [
      ["test.json", cslJson([item])],
      ["test.bib", await formatAs([item], "bibtex")],
      ["test.ris", await formatAs([item], "ris")],
      ["test.rdf", zoteroRdf([item], [])],
    ] as const;
    for (const [filename, raw] of formats) {
      const { items } = await parseFile(raw, filename);
      expect(items[0]?.fields.title, filename).toBe(item.fields.title);
      if (filename === "test.rdf" || filename === "test.json") {
        expect(items[0]?.creators.map(c => c.creatorType)).toEqual(expect.arrayContaining(["author", "translator", "muhakkik"]));
      }
    }
  });

  it.each([
    { section: "2.4", marker: "İslam’da İnanç Esasları", first: "25", later: "36" },
    { section: "2.3", marker: "Düşünceleriyle Atatürk", first: "54-58", later: "62" },
    { section: "2.5", marker: "1950’li Yılları", first: "7", later: "7" },
  ])("İSNAD $section için katalogdan ilk dipnot, sonraki dipnot ve kaynakça üretir", ({ section, marker, first, later }) => {
    const { items } = parseZoteroRdf(readFileSync(root("test/fixtures/isnad/isnad2-eserler.rdf"), "utf8"), "file:isnad");
    const example = items.find(i => i.fields.title?.replaceAll("'", "’").includes(marker))!;
    const examples = JSON.parse(readFileSync(root("test/fixtures/isnad/guide-examples.json"), "utf8")) as {
      no: string; first: string[]; later: string[]; bib: string[];
    }[];
    const expected = examples.find(e => e.no === section)!;
    const db = catalog();
    const raw = itemRecord(example, JSON.stringify(example), `isnad-${section}`, "https://www.isnadsistemi.org/guide/isnad2/isnad-dipnotlu/2-kitap/");
    db.job("exchange", "guide", "guide");
    db.batch("exchange", "guide", 0, [raw], true);
    expect(renderEdition(db.item(1)!, readStyle, { first, later })).toEqual({
      first: expected.first.find(x => x.includes(marker)),
      later: expected.later.find(x => x.includes(marker)),
      bibliography: [expected.bib.find(x => x.includes(marker))],
    });
  });
});
