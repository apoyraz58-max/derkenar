import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { CatalogService } from "../../desktop/kutuphane/katalog.js";
import { type ArticleRec, encodePostings } from "../../src/core/builtin.js";

const tmp = () => mkdtempSync(join(tmpdir(), "kunye-katalog-"));
const w = (dir: string, p: string, v: unknown) => {
  mkdirSync(join(dir, p, ".."), { recursive: true });
  writeFileSync(join(dir, p), typeof v === "string" ? v : JSON.stringify(v));
};

/** Yapay makale kaydı (gerçek katalog kaydı değil). */
const rec = (n: number, author: string, title: string): ArticleRec => [`M${n}`, author, title, "Yapay Dergi", 2020, null, "1", "2", "10", "20", "", "", "", "tr", "y"];

/** İki parçalı yapay makale kataloğu: parça başına 2 kayıt. */
function articles(dir: string) {
  w(dir, "makale/meta.json", { name: "yapay", source: "test", count: 4, per: 2, shards: ["gaz", "ihy", "kel"] });
  w(dir, "makale/t/gaz.json", { gazzali: encodePostings([0, 3]) });
  w(dir, "makale/t/ihy.json", { ihya: encodePostings([0]) });
  w(dir, "makale/t/kel.json", { kelam: encodePostings([1, 2, 3]) });
  w(dir, "makale/r/0.json", [rec(0, "Yılmaz|Ali", "Gazzâlî'nin İhyâ'sı"), rec(1, "Kaya|Veli", "Kelâm tarihi")]);
  w(dir, "makale/r/1.json", [rec(2, "Demir|Can", "Kelâm ve felsefe"), rec(3, "Ak|Ece", "Gazzâlî ve kelâm")]);
}

describe("masaüstü yerleşik katalog", () => {
  it("parçalı makale kataloğu yerelden okunur; yalnız gereken parçalar yüklenir", async () => {
    const bundled = tmp();
    articles(bundled);
    const c = new CatalogService({ bundledDir: bundled, cacheDir: tmp(), remote: null });
    const r = await c.search("gazzali kelam");
    expect(r.articles.map((i) => i.fields.title)).toEqual(["Gazzâlî ve kelâm"]);
    expect(r.articleTotal).toBe(1);
    expect(r.offline).toEqual(["kitap"]);
    const yalniz = new CatalogService({ bundledDir: bundled, cacheDir: tmp(), remote: null });
    await yalniz.search("ihya");
    expect(yalniz.held().makale).toBe(1);
  });

  it("eksik parça ağdan bir kez indirilir ve önbellekten çevrimdışı okunur", async () => {
    const remote = tmp();
    articles(remote);
    const cache = tmp();
    const calls: string[] = [];
    const fetchFn = (async (u: string) => {
      calls.push(String(u));
      const p = join(remote, String(u).replace("https://ornek.invalid/data/", ""));
      return existsSync(p) ? new Response(await import("node:fs").then((f) => f.readFileSync(p, "utf8"))) : new Response("", { status: 404 });
    }) as typeof fetch;
    const c = new CatalogService({ bundledDir: tmp(), cacheDir: cache, remote: "https://ornek.invalid/data/", fetchFn });
    expect((await c.search("ihya")).articles).toHaveLength(1);
    expect(calls.every((u) => !/gazzali|ihya\b/.test(u.replace(/t\/ihy\.json/, "")))).toBe(true);
    expect(existsSync(join(cache, "makale/t/ihy.json"))).toBe(true);
    const n = calls.length;
    const off = new CatalogService({ bundledDir: tmp(), cacheDir: cache, remote: null });
    expect((await off.search("ihya")).articles).toHaveLength(1);
    expect(calls.length).toBe(n);
  });

  it("bellekte tutulan kayıt parçası sınırlıdır", async () => {
    const bundled = tmp();
    articles(bundled);
    const c = new CatalogService({ bundledDir: bundled, cacheDir: tmp(), remote: null, maxChunks: 1 });
    await c.search("kelam");
    expect(c.held().makale).toBe(1);
  });

  it("katalog yolu klasör dışına çıkamaz", async () => {
    const c = new CatalogService({ bundledDir: tmp(), cacheDir: tmp(), remote: null });
    await expect((c as unknown as { load(p: string): Promise<unknown> }).load("makale/../../gizli.json")).rejects.toThrow(/geçersiz/);
  });

  it("DİA ve Vefeyât uygulamayla gelen dosyalardan çevrimdışı aranır", async () => {
    const bundled = tmp();
    w(bundled, "dia.json", { name: "DİA", source: "test", entries: [{ n: 1, t: "GAZZÂLÎ", a: [["Yapay", "Yazar"]], v: "13", y: "1996", p: "İstanbul", pg: "489-505" }] });
    w(bundled, "vefeyat/catalog.csv", "Kısa Ad;Tam Ad;Orijinal Ad;Vefat Tarihi;Tanıtım;Kaynak Link\nYapay Kişi;Yapay Kişi b. Deneme;;1100;yapay tanıtım;\n");
    const c = new CatalogService({ bundledDir: bundled, cacheDir: tmp(), remote: null });
    const r = await c.search("gazzali");
    expect(r.dia[0]!.item.itemType).toBe("encyclopediaArticle");
    expect(c.vefeyatSearch("yapay kişi")[0]!.shortName).toBe("Yapay Kişi");
    expect(c.vefeyatSize()).toBe(1);
  });
});

it("PDF bul yalnız eşleşen makalenin bağlantısını döndürür, kaydı değiştirmez", async () => {
  const bundled = tmp();
  articles(bundled);
  const record = rec(3, "Ak|Ece", "Gazzâlî ve kelâm");
  record[15] = "p:12345";
  w(bundled, "makale/r/1.json", [rec(2, "Demir|Can", "Kelâm ve felsefe"), record]);
  const c = new CatalogService({ bundledDir: bundled, cacheDir: tmp(), remote: null });
  const [item] = (await c.search("gazzali kelam")).articles;
  const old = { ...item!, fields: { title: record[2], date: "2020" }, attachments: [] };
  expect(await c.articlePdf(old)).toMatchObject({ pdf: true, url: "https://dergipark.org.tr/tr/download/article-file/12345" });
  expect(old.attachments).toEqual([]);
  expect(await c.articlePdf({ ...old, fields: { ...old.fields, date: "1990" } })).toBeNull();
  expect(await c.articlePdf({ ...old, itemType: "book" })).toBeNull();
  expect(await c.articlePdf({ ...old, deleted: true })).toBeNull();
  expect(c.downloaded).toBe(0);
});
