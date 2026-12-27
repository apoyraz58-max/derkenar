// Katalog kayıtlarının bilim alanı ve isteğe bağlı süzgeç (yapay kayıtlar).
import { describe, expect, it } from "vitest";
import { NOT_HUMANITIES, fieldOfVenue, hiddenBy, readHidden } from "../src/core/alan.js";
import type { ArticleRec, BookRec } from "../src/core/builtin.js";
import { rankArticles } from "../src/core/builtin.js";
import { ShardedCatalog, shardedSearch } from "../src/core/sharded.js";
import { articleFields, bookFields, train } from "../scripts/alan.js";
import { articleShards } from "../scripts/builtin.js";

let n = 0;
const art = (title: string, venue: string): ArticleRec => [`DKR${String(n++).padStart(7, "0")}`, "Yılmaz|Ali", title, venue, 2010, 0, "1", "1", "1", "10", "", "", "", "tr", "iki", ""] as unknown as ArticleRec;
const book = (title: string, publisher: string, sources = "k10plus"): BookRec => [`KTP${n++}`, "Yılmaz|Ali|a", title, publisher, "Ankara", "2001", "", "", "", "", "", "tr", "tek", sources] as unknown as BookRec;
const rep = (titles: string[], venue: string) => Array.from({ length: 24 }, () => titles.map((t) => art(t, venue))).flat();

const known = [
  ...rep(["Kronik böbrek hastalarında hipertansiyon tedavisi", "Akut miyokard infarktüsü olgu sunumu", "Kalp yetmezliği hastalarında ilaç tedavisi", "Diyabet hastalarında böbrek ağrısı"], "Yapay Tıp Fakültesi Dergisi"),
  ...rep(["Betonarme kirişlerin deneysel analizi", "Çelik alaşım kaynak dayanımı", "Betonarme yapıların deprem dayanımı"], "Yapay Mühendislik Dergisi"),
  ...rep(["Osmanlı arşiv belgelerinde vakıf defterleri", "Selçuklu devrinde şehir hayatı", "Osmanlı tıbbında hekim hayatı"], "Yapay Tarih Dergisi"),
  ...rep(["Tanzimat romanında kahraman", "Divan şiirinde mazmun", "Çağdaş romanda ağrı ve hayat"], "Yapay Edebiyat Dergisi"),
  // The other fields too: the model compares each title with all ten.
  ...rep(["Fıkıh usulünde icmâ delili", "Kelâm ilminde nübüvvet meselesi", "Hadis râvilerinin cerh ve tadili"], "Yapay İlahiyat Dergisi"),
  ...rep(["Kant ahlâkında ödev kavramı", "Varoluşçulukta özgürlük kavramı", "Descartes metafiziğinde töz"], "Yapay Felsefe Dergisi"),
  ...rep(["İlkokul öğrencilerinin okuma becerisi", "Sınıf yönetiminde aday görüşleri", "Lise öğrencilerinin sınav kaygısı"], "Yapay Eğitim Dergisi"),
  ...rep(["Kira sözleşmesinin feshi", "Haksız fiilde zamanaşımı", "Ceza muhakemesinde delil yasakları"], "Yapay Hukuk Dergisi"),
  ...rep(["Enflasyon ve döviz kuru ilişkisi", "Bankaların kârlılık oranları", "Borsa getirilerinde oynaklık"], "Yapay Ekonomi Dergisi"),
  ...rep(["Buğday çeşitlerinde tane verimi", "Koyunlarda süt verimi", "Domates seralarında gübre kullanımı"], "Yapay Ziraat Dergisi"),
];

describe("alan: dergi adı", () => {
  it.each([
    ["Ankara Üniversitesi Tıp Fakültesi Mecmuası", "s"], ["Turkish Neurosurgery", "s"], ["Marmara Medical Journal", "s"], ["Türk Kardiyoloji Derneği Arşivi", "s"], ["Atatürk Üniversitesi Diş Hekimliği Fakültesi Dergisi", "s"],
    ["Turkish Journal of Mathematics", "m"], ["Ege Üniversitesi Ziraat Fakültesi Dergisi", "z"], ["Terazi Hukuk Dergisi", "h"], ["Milli Eğitim Dergisi", "g"], ["Vergi Dünyası Dergisi", "k"], ["Osmanlı Araştırmaları", "t"],
    ["Selçuk Üniversitesi Sosyal Bilimler Enstitüsü Dergisi", null], ["Tıp Eğitimi Dünyası", null], ["Belleten", "t"], ["Mediterranean Studies", null],
  ] as const)("%s → %s", (v, f) => {
    expect(fieldOfVenue(v)).toBe(f);
  });
});

describe("alan: başlıktan öğrenme", () => {
  const recs = [
    ...known,
    art("Hipertansiyon hastalarında böbrek tedavisi", "Yapay Bilimler Dergisi"),
    art("Betonarme kirişlerin kaynak dayanımı", "Yapay Araştırmalar"),
    art("Kur’ân’da hastalık ve tedavi", "Yapay Tıp Fakültesi Dergisi"),
    art("Osmanlı devrinde hekim hayatı", "Yapay Tıp Fakültesi Dergisi"),
    art("Bambaşka sözler", "Yapay Araştırmalar"),
  ];
  const f = articleFields(recs).slice(known.length);
  it("adı alanı söylemeyen dergideki makale başlıktan tanınır; hiçbir şey söylemeyen başlık belirsiz kalır", () => {
    expect(f[0]).toBe("s");
    expect(f[1]).toBe("m");
    expect(f[4]).toBe("-");
  });
  it("tıp dergisindeki ilahiyat konulu makale ilahiyattır, tıp tarihi gizlenecek alana girmez", () => {
    expect(f[2]).toBe("i");
    expect(NOT_HUMANITIES as readonly string[]).not.toContain(f[3]);
  });
  it("kitap: iki sözcüklük roman adı tıp sayılmaz; ISAM kaydı ilahiyattır", () => {
    const b = bookFields([book("Kalp Ağrısı", "Yapay Yayınevi"), book("Böbrek hastalarında hipertansiyon ve kalp yetmezliği tedavisi", "Yapay Yayınevi"), book("Seçme yazılar", "Yapay Yayınevi", "isam")], train(known).model);
    expect(b).toBe("-si");
  });
});

describe("alan süzgeci", () => {
  // 60 tıp makalesi önde, 5 tarih makalesi arkada: süzgeç ilk 40 adaydan önce uygulanmazsa tarih hiç görünmez.
  const lines = [...Array.from({ length: 60 }, (_, i) => art(`Hastane ${i}`, "Yapay Tıp Dergisi")), ...Array.from({ length: 5 }, (_, i) => art(`Hastane vakfiyesi ${i}`, "Yapay Tarih Dergisi"))].map((r) => JSON.stringify(r));
  const built = articleShards(lines);
  const files = new Map<string, unknown>([["k/meta.json", built.meta]]);
  for (const [s, sh] of built.shards) files.set(`k/t/${s}.json`, sh);
  built.chunks.forEach((c, i) => files.set(`k/${built.meta.records ?? "r"}/${i}.json`, c));
  const cat = new ShardedCatalog<ArticleRec>("k", async <T>(p: string) => files.get(p) as T);
  const map = { count: 65, f: "s".repeat(60) + "t".repeat(3) + "-".repeat(2) };

  it("gizlenen alan yerini sıradaki kayıtlara bırakır; belirsiz kayıt görünür; gizlenen sayılır", async () => {
    const r = await shardedSearch(cat, rankArticles, "hastane", 15, undefined, hiddenBy(map, readHidden("sm")));
    expect(r.recs.map((x) => x[3])).toEqual(Array(5).fill("Yapay Tarih Dergisi"));
    expect([r.total, r.hidden]).toEqual([5, 60]);
  });
  it("süzgeç yokken sonuç eskisi gibidir", async () => {
    const r = await shardedSearch(cat, rankArticles, "hastane", 15);
    expect([r.recs.length, r.total, r.hidden]).toEqual([15, 65, 0]);
  });
  it("saklanan seçimde tanınmayan harf yok sayılır", () => expect([...readHidden("s?x-m")].sort()).toEqual(["m", "s"]));
});
