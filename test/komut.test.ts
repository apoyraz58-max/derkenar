import { describe, expect, it } from "vitest";
import { KOMUTLAR, commandScore, parseInput, placeOnly, rankCommands, rememberCommand, toggleFavorite } from "../src/core/komut.js";
import { SearchIndex, arabicFold, fold, loosen, searchFold } from "../src/core/search.js";
import { emptyItem } from "../src/core/zotero.js";

describe("Künye Komut girdisi", () => {
  it("öneki ve metni ayırır", () => {
    expect(parseInput("  >kaynakca")).toEqual({ prefix: ">", text: "kaynakca" });
    expect(parseInput("@ibn humam")).toEqual({ prefix: "@", text: "ibn humam" });
    expect(parseInput("?umum sigalari")).toEqual({ prefix: "?", text: "umum sigalari" });
    expect(parseInput("tahrir 1/45")).toEqual({ prefix: "", text: "tahrir 1/45" });
    expect(parseInput("")).toEqual({ prefix: "", text: "" });
  });

  it("yalnız yer yazılınca yeri okur, eser adını yer saymaz", () => {
    expect(placeOnly("45")).toEqual({ locator: "45" });
    expect(placeOnly("1/45")).toEqual({ volume: "1", locator: "45" });
    expect(placeOnly("s. 45-47")).toEqual({ locator: "45-47" });
    expect(placeOnly("vr. 12b")).toEqual({ locator: "12b", label: "folio" });
    expect(placeOnly("tahrir 45")).toBeNull();
    expect(placeOnly("1/")).toBeNull();
  });
});

describe("komut eşleme", () => {
  it("Türkçe harfleri ve şapkayı katlar; kelime başından eşler", () => {
    const def = KOMUTLAR.find((d) => d.id === "kaynakca")!;
    expect(commandScore(def, "kaynakça")).toBe(3);
    expect(commandScore(def, "kayn")).toBe(2);
    expect(commandScore(def, "xyz")).toBeNull();
  });

  it("çift harf hatasına daha düşük puanla tahammül eder", () => {
    const def = KOMUTLAR.find((d) => d.id === "guncelle")!;
    expect(commandScore(def, "guncellle")).toBe(1);
  });

  it("önek grubunu süzer; > bütün komutları listeler", () => {
    expect(rankCommands("!", "").every((d) => d.prefix === "!")).toBe(true);
    expect(rankCommands(">", "").length).toBe(KOMUTLAR.length);
    expect(rankCommands("!", "denetle")[0]!.id).toBe("denetle");
  });

  it("eşit puanda favori, sonra son kullanılan önce gelir", () => {
    const ids = rankCommands("!", "denetle", ["denetle-ic"], ["denetle-gorev"]).map((d) => d.id);
    expect(ids.indexOf("denetle-gorev")).toBeLessThan(ids.indexOf("denetle-ic"));
    expect(ids.indexOf("denetle-ic")).toBeLessThan(ids.indexOf("denetle-atif"));
  });

  it("yapılmamış modülün komutu çalışır görünmez", () => {
    const fis = KOMUTLAR.filter((d) => /fis/.test(d.id));
    expect(fis.length).toBeGreaterThan(0);
    for (const d of fis) expect(d.unavailable).toMatch(/henüz/);
    expect(rankCommands("#", "")).toHaveLength(1);
    expect(rankCommands("#", "")[0]!.unavailable).toBeTruthy();
  });

  it("son komutlar en yeni başta, tekrarsız ve en çok on; favori açılıp kapanır", () => {
    let r: string[] = [];
    for (let i = 0; i < 12; i++) r = rememberCommand(r, `k${i}`);
    r = rememberCommand(r, "k5");
    expect(r[0]).toBe("k5");
    expect(r).toHaveLength(10);
    expect(new Set(r).size).toBe(10);
    expect(toggleFavorite(toggleFavorite([], "a"), "a")).toEqual([]);
  });
});

describe("Arapça ve varyant toleranslı arama", () => {
  it("hareke, tatvil ve elif/ye/te-merbuta biçimlerini katlar", () => {
    expect(arabicFold("إِحْيَاء")).toBe("احياء");
    expect(arabicFold("مـــصطفى")).toBe("مصطفي");
    expect(arabicFold("رسالة")).toBe("رساله");
    expect(searchFold("أُصُول الفِقْه")).toBe(searchFold("اصول الفقه"));
    // fold itself keeps the letter forms the İSNAD type rules read.
    expect(fold("اللغة")).toBe("اللغة");
  });

  it("Latin katlama eskisi gibi kalır", () => {
    expect(fold("İhyâü ‘Ulûmi’d-Dîn")).toBe("ihyau ulumid-din");
  });

  it("çift harf farkını gevşek aramada bulur", () => {
    expect(loosen("tahrrir")).toBe("tahrir");
    const it1 = { ...emptyItem(), key: "t1", fields: { title: "et-Tahrîr fî uṣûli’l-fıḳh" }, creators: [{ creatorType: "author", lastName: "İbnü’l-Hümâm" }] };
    const idx = new SearchIndex([it1]);
    expect(idx.search("tahrrir")).toHaveLength(0);
    expect(idx.searchLoose("tahrrir").map((h) => h.item.key)).toEqual(["t1"]);
    expect(idx.searchLoose("humam").map((h) => h.item.key)).toEqual(["t1"]);
  });

  it("Arapça başlığı harekesiz yazımla bulur", () => {
    const ar = { ...emptyItem(), key: "a1", fields: { title: "إِحْيَاءُ عُلُومِ الدِّين" }, creators: [] };
    const idx = new SearchIndex([ar]);
    expect(idx.search("احياء علوم").map((h) => h.item.key)).toEqual(["a1"]);
  });
});
