import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { bibliographyOf, bookFromRec, catalogIdOfItem, editionGroups, fromLegacyWork, legacyWorkId, linkCreators, manifestationFromBook, manifestationIdOf, workGroupKey } from "../../src/core/otorite/katalog.js";
import { NameIndex } from "../../src/core/otorite/dizin.js";
import { isId } from "../../src/core/otorite/kimlik.js";
import { emptyPerson } from "../../src/core/otorite/sahis.js";
import { bookItem, type BookRec } from "../../src/core/builtin.js";

const rec = (id: string, creators: string, title: string, year = "2000"): BookRec => [id, creators, title, "Yapay Yayınevi", "İstanbul", year, "", "", "", "", "", "tr", "iki", "deneme"];

describe("katalog bütünleşmesi", () => {
  it("katalog kaydı belirlenimci baskı kimliği alır; kütüphane kaydından katalog no okunur", () => {
    const b = bookFromRec(rec("KTPDENEME0001", "Yılmaz|Ahmet|a;Kaya|Ayşe|e", "Yapay Eser: Bir İnceleme"));
    expect(b.creators).toEqual([{ family: "Yılmaz", given: "Ahmet", role: "author" }, { family: "Kaya", given: "Ayşe", role: "editor" }]);
    const m = manifestationFromBook(b, ["ITEM0001"]);
    expect(m.id).toBe(manifestationIdOf("KTPDENEME0001"));
    expect(isId(m.id, "baski")).toBe(true);
    expect(m.expression).toBe(""); // eser bağı kendiliğinden kurulmaz
    const item = bookItem(rec("KTPDENEME0001", "Yılmaz|Ahmet|a", "Yapay Eser"));
    expect(catalogIdOfItem(item.fields.extra)).toBe("KTPDENEME0001");
  });

  it("aynı eserin baskıları yalnız önerilir", () => {
    const books = [rec("K1", "Yılmaz|Ahmet|a", "Yapay Eser: Birinci Baskı", "1990"), rec("K2", "Yılmaz|Ahmet|a", "Yapay Eser", "2005"), rec("K3", "Kaya|Ayşe|a", "Yapay Eser", "2005")].map(bookFromRec);
    const g = editionGroups(books);
    expect(g).toHaveLength(1);
    expect(g[0]!.books.map((b) => b.id)).toEqual(["K1", "K2"]);
    expect(workGroupKey(books[2]!)).not.toBe(workGroupKey(books[1]!));
  });

  it("katkıda bulunan yalnız tek ve tam ad eşleşmesinde bağlanır, 'muhtemel' kesinlikle", () => {
    const tek = emptyPerson("KP-TEST0000001", "kullanici", "Ahmet Yılmaz");
    const ad1 = emptyPerson("KP-TEST0000002", "kullanici", "Mehmet Kaya");
    const ad2 = emptyPerson("KP-TEST0000003", "kullanici", "Mehmet Kaya");
    const idx = new NameIndex([tek, ad1, ad2]);
    const links = linkCreators(bookFromRec(rec("K9", "Yılmaz|Ahmet|a;Kaya|Mehmet|a;Gazzâlî||a", "X")), (n) => idx.find(n));
    expect(links[0]!.person).toBe(tek.id);
    expect(links[0]!.claim?.certainty).toBe("muhtemel");
    expect(links[1]!.person).toBeUndefined();
    expect(links[1]!.candidates).toHaveLength(2);
    expect(links[2]!.candidates).toEqual([]);
  });

  it("yaşayan bibliyografya: kendi eserleri ile başlığında adı geçenler ayrı", () => {
    const p = emptyPerson("KP-TEST0000004", "dia", "Yapay Müellif");
    p.names.push({ type: "tam", value: "Ebû Yapay el-Müellif" });
    const entries = [
      { id: "A1", title: "Yapay Müellif'in Usul Anlayışı", type: "makale" as const, year: "2010", creators: ["Biri"] },
      { id: "T1", title: "Ebû Yapay el-Müellif ve Fıkıh", type: "tez" as const, year: "2015", creators: ["Öteki"] },
      { id: "B1", title: "Kendi Kitabı", type: "kitap" as const, year: "2001", creators: ["Yapay Müellif"] },
      { id: "X1", title: "İlgisiz Bir Çalışma", type: "makale" as const, creators: [] },
    ];
    const work = { id: "KE-X", titles: [{ type: "meshur" as const, value: "el-Yapay" }], attributions: [{ value: p.id, sources: [], certainty: "kesin" as const, origin: "kullanici" as const }], composed: [], subjects: [], relations: [], external: [], modified: "" };
    const r = bibliographyOf(p, entries, new Set(["B1"]), [work]);
    expect(r.own.map((w) => w.id)).toEqual(["KE-X"]);
    expect(r.authored.map((e) => e.id)).toEqual(["B1"]);
    expect(r.mentioned.makale.map((e) => e.id)).toEqual(["A1"]);
    expect(r.mentioned.tez.map((e) => e.id)).toEqual(["T1"]);
  });

  it("eski masaüstü eseri silinmeden aynı kimliğe taşınır", () => {
    const w = fromLegacyWork({ key: "ABCD1234", title: "el-Hidâye", creator: "Merginânî", dateModified: "2026-12-01T00:00:00Z" });
    expect(w.id).toBe(legacyWorkId("ABCD1234"));
    expect(isId(w.id, "eser")).toBe(true);
    expect(w.attributions).toEqual([]); // metin olarak kalan müellif şahsa kendiliğinden bağlanmaz
    expect(w.legacy.creator).toBe("Merginânî");
  });

  it("yerleşik kitap kataloğunun gerçek bir parçası okunur ve baskı kimlikleri tekrarsız", () => {
    const lines = gunzipSync(readFileSync("data/builtin/kitap-1.jsonl.gz")).toString("utf8").split("\n").filter(Boolean).slice(0, 5000);
    const books = lines.map((l) => bookFromRec(JSON.parse(l) as string[]));
    const ids = new Set(books.map((b) => manifestationIdOf(b.id)));
    expect(ids.size).toBe(books.length);
  });
});

it("bozuk ve çelişkili katalog numaralarına baskı bağlamaz", () => {
  const marker = "Kaynak: Künye kitap kataloğu, kayıt no. ";
  const first = marker + "KTPDENEME0001";
  expect(catalogIdOfItem(first + "\r\n" + first)).toBe("KTPDENEME0001");
  expect(catalogIdOfItem(first + "\n" + marker + "KTPDENEME0002")).toBeNull();
  expect(catalogIdOfItem(marker + "KTP?")).toBeNull();
  expect(() => manifestationIdOf("")).toThrow();
});

it("tek yakın ad, eksik müellif ya da tekrarlanan satır öneri için yeterli değildir", () => {
  const book = bookFromRec(rec("K1", "Yılmaz|Ali|a", "Deneme"));
  const other = emptyPerson("KP-test", "kullanici", "Ali Yılmazer");
  expect(linkCreators(book, () => [other])[0]!.person).toBeUndefined();
  expect(editionGroups([book, book])).toEqual([]);
  expect(editionGroups([book, { ...book, id: "K2" }].map((b) => ({ ...b, creators: [] })))).toEqual([]);
});
