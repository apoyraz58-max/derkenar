import { describe, expect, it } from "vitest";
import { bookDisputes, bookItem, disputeText, initialMatch, rankArticles, type ArticleRec, type BookRec } from "../src/core/builtin.js";
import { ShardedCatalog, shardedSearch, shardsFor } from "../src/core/sharded.js";
import { articleShards, splitShards } from "../scripts/builtin.js";

// Yapay makaleler: "tur" önekli sözcükler (Türk, Türkiye, Türkçe, turuncu) bir parçada yığılsın.
const words = ["Türk", "Türkiye", "Türkçe", "Turuncu", "Turizm", "Tarih", "Fıkıh", "Hadis", "Kelam", "Tefsir"];
const names = [["Yılmaz", "Ali"], ["Kaya", "Ayşe"], ["Demir", "Hasan"], ["Turan", "Zeynep"]];
const lines = Array.from({ length: 400 }, (_, i) => {
  const t = `${words[i % words.length]} ${words[(i * 7 + 3) % words.length]} üzerine ${i}`;
  const [l, f] = names[i % names.length]!;
  const rec: ArticleRec = [`DKR${String(i).padStart(7, "0")}`, `${l}|${f}`, t, "Yapay Dergi", 2000 + (i % 20), 0, "1", "1", "1", "10", "", "", "", "tr", "iki", ""];
  return JSON.stringify(rec);
});

function catalogOf(built: ReturnType<typeof articleShards>, staleMeta?: unknown) {
  const files = new Map<string, unknown>([["k/meta.json", staleMeta ?? built.meta]]);
  for (const [s, sh] of built.shards) files.set(`k/t/${s}.json`, sh);
  built.chunks.forEach((c, i) => files.set(`k/${built.meta.records ?? "r"}/${i}.json`, c));
  const asked: string[] = [];
  const cat = new ShardedCatalog<ArticleRec>("k", async <T>(p: string) => {
    asked.push(p);
    if (!files.has(p)) throw new Error(`yok: ${p}`);
    return structuredClone(files.get(p)) as T;
  });
  return { cat, asked };
}

describe("katalog parçaları: bölme (W3.01)", () => {
  const old = articleShards(lines, 250, Infinity, Infinity);
  const neu = articleShards(lines, 7, Infinity, 300);

  it("büyük dizin parçası bölünür, sözcük ve postalama kaybolmaz", () => {
    expect(old.meta.split).toBeUndefined();
    expect(neu.meta.split).toContain("tur");
    const all = (m: Map<string, Record<string, string>>) => Object.assign({}, ...m.values()) as Record<string, string>;
    // Kayıt sırası aynı olduğundan kimlikler de aynı: postalamalar birebir eşit.
    expect(all(neu.shards)).toEqual(all(old.shards));
    for (const s of neu.meta.split!) expect(neu.meta.shards.filter((x) => x.startsWith(s)).length).toBeGreaterThan(1);
  });

  it("bölünmüş parça sözcüğün uzun önekinden bulunur; önekin kendisi bütün alt parçaları ister", () => {
    const m = neu.meta;
    const leaf = shardsFor("turkiye", m);
    expect(leaf).toHaveLength(1);
    expect(leaf[0]!.length).toBeGreaterThan(3);
    expect("turkiye".startsWith(leaf[0]!)).toBe(true);
    expect(neu.shards.get(leaf[0]!)!["turkiye"]).toBe(old.shards.get("tur")!["turkiye"]);
    const turk = shardsFor("turk", m);
    expect(turk.length).toBeGreaterThan(0);
    expect(shardsFor("tur", m).length).toBeGreaterThan(turk.length);
    expect(shardsFor("zzz", m)).toEqual([]);
    // Eski yayın (split yok): tek, üç harflik parça.
    expect(shardsFor("turkiye", old.meta)).toEqual(["tur"]);
  });

  it("arama sonuçları ve toplamlar eski düzenle aynı", async () => {
    for (const q of ["tur", "türk", "türkiye tarih", "turan ali", "turan zeynep", "kelam hadis", "fıkıh 12", "yok sözcük"]) {
      const a = await shardedSearch(catalogOf(old).cat, rankArticles, q, 15, initialMatch);
      const b = await shardedSearch(catalogOf(neu).cat, rankArticles, q, 15, initialMatch);
      expect(b.recs.map((r) => r[0]), q).toEqual(a.recs.map((r) => r[0]));
      expect(b.total, q).toBe(a.total);
    }
  });

  it("küçük kayıt parçası daha az bayt indirir", async () => {
    const size = async (built: ReturnType<typeof articleShards>) => {
      const { cat, asked } = catalogOf(built);
      await shardedSearch(cat, rankArticles, "türkiye", 15, initialMatch);
      return asked.filter((p) => /\/r\d*\//.test(p)).reduce((n, p) => n + JSON.stringify(built.chunks[+/(\d+)\.json$/.exec(p)![1]!]).length, 0);
    };
    expect(await size(neu)).toBeLessThan(await size(old));
  });

  it("parça boyutu değişince kayıtlar ayrı klasörde; eski meta yeni dosyada başka kayıt okuyamaz", async () => {
    expect(old.meta.records).toBeUndefined();
    expect(neu.meta.records).toBe("r7");
    // Önbellekte kalmış eski meta + yeni dosyalar: eski "r/" klasörü yok, sonuç boş (yanlış kayıt değil).
    const { cat, asked } = catalogOf(neu, old.meta);
    const got = await shardedSearch(cat, rankArticles, "kelam", 15, initialMatch);
    expect(got.recs).toEqual([]);
    expect(asked.some((p) => p.startsWith("k/r/"))).toBe(true);
  });

  it("splitShards tek sözcüklük ya da küçük parçaya dokunmaz", () => {
    const m = new Map([["abc", { abc: "1" }], ["xyz", { xyz: "2", xyza: "3" }]]);
    expect(splitShards(m, 1)).toEqual(["xyz"]);
    expect([...m.keys()].sort()).toEqual(["abc", "xyz", "xyza"]);
    expect(m.get("xyz")).toEqual({ xyz: "2" });
  });
});

describe("ihtilaflı kitap kaydı (W3.01)", () => {
  const base: BookRec = ["KTP0000000001", "Kaya|Ali|a", "Ortak Kitap", "Yayınevi", "Ankara", "2001", "", "", "", "", "", "tr", "ihtilaf", "dnb,k10plus"];

  it("ihtilaflı alanlar ve her kaynağın değeri kayda yazılır; ihtilafsız eski kayıt aynı kalır", () => {
    const rec: BookRec = [...base.slice(0, 14), [["date", [["2001", "k10plus"], ["2003", "dnb"]]]]] as BookRec;
    expect(bookDisputes(rec)).toHaveLength(1);
    expect(disputeText(bookDisputes(rec)[0]!)).toBe("Yıl: 2001 (k10plus) / 2003 (dnb)");
    const item = bookItem(rec);
    expect(item.fields.date).toBe("2001");
    expect(item.fields.extra).toContain("Kaynaklar arasında ihtilaf: Yıl: 2001 (k10plus) / 2003 (dnb)");
    expect(item.fields.extra).toContain("Doğrulama: en az iki bağımsız kaynakta var, ama bazı alanlarda ayrılıyorlar");
    const old: BookRec = [...base.slice(0, 12), "iki", "dnb,k10plus"] as BookRec;
    expect(bookDisputes(old)).toEqual([]);
    expect(bookItem(old).fields.extra).not.toContain("ihtilaf");
  });
});
