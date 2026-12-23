import { describe, expect, it } from "vitest";
import { type ArticleRec, type BookRec, sortArticles, sortBooks, sortKey } from "../src/core/builtin.js";

// Yapay kayıtlar: [id, yazarlar, başlık, yayınevi, yer, yıl, …]
const book = (id: string, authors: string, title: string, date: string): BookRec => [id, authors, title, "", "", date, "", "", "", "", "", "", "", ""];
const article = (id: string, authors: string, title: string, year: number | null): ArticleRec => [id, authors, title, "Yapay Dergi", year, null, "", "", "", "", "", "", "", "", ""];

describe("katalog sonuçlarının sıralaması", () => {
  const books = [
    book("1", "Zeki|Ali|a", "Çağ ve Usul", "1999"),
    book("2", "el-Gazzâlî|Ebû Hâmid|a", "İhyâ", "2010"),
    book("3", "", "Yazarsız Kitap", ""),
    book("4", "Cevdet|Ahmet|a", "ʿİlel", "2010"),
    book("5", "Çelen|Mehmet|a", "Abece", "1987-1988"),
  ];

  it("ilgi sırası değişmez ve yeni dizi döner", () => {
    const out = sortBooks(books, "ilgi");
    expect(out.map((r) => r[0])).toEqual(["1", "2", "3", "4", "5"]);
    expect(out).not.toBe(books);
  });

  it("yazara göre: Türkçe alfabe (C < Ç), harf-i tarif sayılmaz, yazarsız sona", () => {
    expect(sortBooks(books, "yazar").map((r) => r[0])).toEqual(["4", "5", "2", "1", "3"]);
  });

  it("başlığa göre: ayn işareti sayılmaz (İhyâ < ʿİlel), Ç C'den sonra", () => {
    expect(sortBooks(books, "baslik").map((r) => r[2])).toEqual(["Abece", "Çağ ve Usul", "İhyâ", "ʿİlel", "Yazarsız Kitap"]);
  });

  it("yıla göre yeni önce; eşitlikte ilgi sırası, yılsız sona", () => {
    expect(sortBooks(books, "yil").map((r) => r[0])).toEqual(["2", "4", "1", "5", "3"]);
  });

  it("makaleler aynı ölçütle sıralanır", () => {
    const arts = [article("a", "Yılmaz|Ali", "Bir", 2001), article("b", "Akın|Can", "İki", null), article("c", "Öz|Deniz", "Üç", 2020)];
    expect(sortArticles(arts, "yazar").map((r) => r[0])).toEqual(["b", "c", "a"]);
    expect(sortArticles(arts, "yil").map((r) => r[0])).toEqual(["c", "a", "b"]);
  });

  it("sıra anahtarı baştaki tırnak ve harf-i tarifi atar", () => {
    expect(sortKey("el-Muğnî")).toBe("Muğnî");
    expect(sortKey("“eş-Şifâ”")).toBe("Şifâ”");
    expect(sortKey("Elmalılı")).toBe("Elmalılı");
  });
});
