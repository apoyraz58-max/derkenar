import { describe, expect, it } from "vitest";
import { type BookRec, bookItem } from "../src/core/builtin.js";
import { docItem } from "../src/core/docstate.js";
import { documentOnly, looksLikeReference, originOf, sameOrigin, titleRank } from "../src/core/hizliatif.js";
import { emptyItem } from "../src/core/zotero.js";

const rec = (id: string): BookRec => [id, "Deneme|Ali|a", "Yapay Kitap", "Yayınevi", "İstanbul", "2010", "", "", "", "", "", "tr", "iki", "k10plus,dnb"];

describe("hızlı atıf: aynı katalog kaydı", () => {
  it("belgede saklanan kopya katalog kaydını tanır (belge yeniden açılınca da)", () => {
    const a = bookItem(rec("KTP1"));
    const saved = docItem(a);
    expect(originOf(saved)).toBe(originOf(a));
    expect(sameOrigin(bookItem(rec("KTP1")), [], [saved])?.key).toBe(a.key);
  });

  it("aynı adlı öteki baskıyı aynı eser saymaz", () => {
    expect(sameOrigin(bookItem(rec("KTP2")), [bookItem(rec("KTP1"))], [])).toBeNull();
  });

  it("kütüphane belgeden önce gelir, çöpteki kayıt sayılmaz", () => {
    const lib = bookItem(rec("KTP1"));
    const inDoc = docItem(bookItem(rec("KTP1")));
    expect(sameOrigin(bookItem(rec("KTP1")), [lib], [inDoc])?.key).toBe(lib.key);
    expect(sameOrigin(bookItem(rec("KTP1")), [{ ...lib, deleted: true }], [inDoc])?.key).toBe(inDoc.key);
  });

  it("katalogdan gelmeyen kayıt eşlenmez", () => {
    const own = emptyItem("book", "manual");
    expect(originOf(own)).toBeNull();
    expect(sameOrigin(own, [own], [own])).toBeNull();
  });

  it("yalnız belgede olan eserleri verir", () => {
    const a = bookItem(rec("KTP1"));
    const b = bookItem(rec("KTP2"));
    expect(documentOnly({ [a.key]: a, [b.key]: b }, (k) => k === a.key).map((i) => i.key)).toEqual([b.key]);
  });
});

it("arama sözcüklerini künye sanmaz", () => {
  expect(looksLikeReference("umdetü'l-kari 1/45")).toBe(false);
  expect(looksLikeReference("Ali Deneme, Yapay Kitap Adı (İstanbul: Yayınevi, 2010), 45.")).toBe(true);
});

it("adı yazılan eser, o eser hakkındaki incelemeden önce gelir", () => {
  const q = "umdetül kari";
  const book = titleRank("ʿUmdetü’l-ḳārî şerhu Ṣaḥîḥi’l-Buḫârî", q);
  const study = titleRank("Hadis’in Kur’an ile Tefsiri: (Umdetu’l-kari örneği)", q);
  expect(titleRank("Umdetü’l-kârî", q)).toBe(0);
  expect(book).toBe(1);
  expect(study).toBe(3);
  expect(titleRank("Aynî ve Umdetü’l-kârî’si", q)).toBe(2);
});
