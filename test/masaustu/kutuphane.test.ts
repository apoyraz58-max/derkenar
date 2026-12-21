import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { LibraryService } from "../../desktop/kutuphane/servis.js";
import { MIGRATIONS, SqliteStore } from "../../desktop/veri/sqlite-depo.js";
import { backup } from "../../src/core/exporters.js";
import type { Collection, Item } from "../../src/core/zotero.js";

const STYLES = join(import.meta.dirname, "../../data/styles");
const open: LibraryService[] = [];
const tmp = () => mkdtempSync(join(tmpdir(), "kunye-masaustu-"));
const svc = (dir = tmp()) => {
  const s = new LibraryService({ dir, stylesDir: STYLES });
  open.push(s);
  return s;
};
afterEach(() => {
  for (const s of open.splice(0)) {
    try {
      s.close();
    } catch {
      /* kapalı */
    }
  }
});

/** Yapay kayıt (kullanıcı verisi değil). */
function item(key: string, title: string, last: string, extra: Partial<Item> = {}): Item {
  return {
    key, itemType: "book", fields: { title, date: "2001", place: "İstanbul", publisher: "Yapay Yayınları" },
    creators: [{ creatorType: "author", lastName: last, firstName: "Deneme" }], tags: [], collections: [], relations: [], notes: [],
    dateAdded: "2026-01-01T00:00:00Z", dateModified: "2026-01-01T00:00:00Z", source: "manual", ...extra,
  };
}

describe("masaüstü kütüphane servisi", () => {
  it("kaynak oluşturur, düzenler; liste sayfalı ve sıralı gelir", () => {
    const s = svc();
    for (let i = 0; i < 250; i++) s.save(item(`K${String(i).padStart(7, "0")}`, `Başlık ${String(249 - i).padStart(3, "0")}`, `Yazar${i % 7}`));
    const p = s.list({ view: { kind: "all" }, sort: "title", offset: 100, limit: 50 });
    expect(p.total).toBe(250);
    expect(p.rows).toHaveLength(50);
    expect(p.rows[0]!.title).toBe("Başlık 100");
    const d = s.list({ view: { kind: "all" }, sort: "title", desc: true, limit: 1 });
    expect(d.rows[0]!.title).toBe("Başlık 249");
    const it = s.get("K0000000")!;
    s.save({ ...it, fields: { ...it.fields, title: "Aaa ilk sıraya" } });
    expect(s.list({ view: { kind: "all" }, sort: "title", limit: 1 }).rows[0]!.key).toBe("K0000000");
    expect(s.get("K0000000")!.localEdit).toBeTruthy();
    expect(s.get("K0000000")!.dateAdded).toBe("2026-01-01T00:00:00Z");
  });

  it("geçersiz kayıt yazılmaz", () => {
    const s = svc();
    expect(() => s.save({ key: "", itemType: "book" } as Item)).toThrow(/geçersiz/);
  });

  it("arama Türkçe/Arapça normalleştirmeyle çalışır ve görünümle süzülür", () => {
    const s = svc();
    s.save(item("A1", "İhyâü ulûmi'd-dîn", "Gazzâlî", { collections: ["C1"] }));
    s.save(item("A2", "el-Munkız mine'd-dalâl", "Gazzâlî"));
    s.save(item("A3", "Mukaddime", "İbn Haldûn"));
    s.saveCollection({ key: "C1", name: "Tasavvuf" });
    expect(s.list({ view: { kind: "all" }, query: "gazzali" }).total).toBe(2);
    expect(s.list({ view: { kind: "all" }, query: "ihya" }).rows[0]!.key).toBe("A1");
    expect(s.list({ view: { kind: "collection", key: "C1" }, query: "gazzali" }).total).toBe(1);
    expect(s.list({ view: { kind: "all" }, query: "ibn haldun", sort: "title" }).rows.map((r) => r.key)).toEqual(["A3"]);
  });

  it("koleksiyon ve alt koleksiyonlar: derin görünüm, döngü engeli, silmede kaynak korunur", () => {
    const s = svc();
    const ust = s.saveCollection({ name: "Kelâm" });
    const alt = s.saveCollection({ name: "Mâtürîdiyye", parentKey: ust.key });
    s.save(item("B1", "Kitâbü't-Tevhîd", "Mâtürîdî", { collections: [alt.key] }));
    s.save(item("B2", "Bağımsız", "Yazar"));
    expect(s.list({ view: { kind: "collection", key: ust.key } }).total).toBe(0);
    expect(s.list({ view: { kind: "collection", key: ust.key, deep: true } }).total).toBe(1);
    expect(s.list({ view: { kind: "unfiled" } }).rows.map((r) => r.key)).toEqual(["B2"]);
    expect(() => s.saveCollection({ ...ust, parentKey: alt.key })).toThrow(/alt koleksiyonuna/);
    expect(s.overview().collections.find((c) => c.key === alt.key)!.count).toBe(1);
    s.deleteCollection(ust.key);
    expect(s.collections()).toHaveLength(0);
    expect(s.get("B1")!.collections).toEqual([]);
    expect(s.overview().items).toBe(2);
  });

  it("etiketler: ekleme, sayım, görünüm, yeniden adlandırma", () => {
    const s = svc();
    s.save(item("T1", "Bir", "A"));
    s.save(item("T2", "İki", "B"));
    expect(s.setTag(["T1", "T2"], "fıkıh", true)).toBe(2);
    s.setTag(["T2"], "usûl", true);
    expect(s.overview().tags).toEqual([{ tag: "fıkıh", count: 2, automatic: false }, { tag: "usûl", count: 1, automatic: false }]);
    expect(s.list({ view: { kind: "tag", tag: "usûl" } }).rows.map((r) => r.key)).toEqual(["T2"]);
    s.renameTag("fıkıh", "fıkıh usûlü");
    expect(s.overview().tags.map((t) => t.tag)).toEqual(["fıkıh usûlü", "usûl"]);
  });

  it("kayıtlı arama görünümü ve değişince yeniden hesaplanır", () => {
    const s = svc();
    s.save(item("S1", "Risâle", "Kuşeyrî"));
    s.save(item("S2", "Başka", "Yazar"));
    const ara = s.saveSearch({ key: "", name: "Kuşeyrî", mode: "all", conditions: [{ field: "creator", op: "contains", value: "kuşeyrî" }] });
    expect(s.list({ view: { kind: "search", key: ara.key } }).rows.map((r) => r.key)).toEqual(["S1"]);
    s.save(item("S3", "Letâifü'l-işârât", "Kuşeyrî"));
    expect(s.list({ view: { kind: "search", key: ara.key } }).total).toBe(2);
  });

  it("mükerrer denetimi ve birleştirme (öteki kayıt çöpe)", () => {
    const s = svc();
    s.save(item("D1", "el-Muvâfakât", "Şâtıbî", { tags: [{ tag: "usûl" }] }));
    s.save(item("D2", "el-Muvâfakât", "Şâtıbî", { notes: [{ key: "N1", note: "<p>yapay not</p>", dateModified: "2026-01-01T00:00:00Z" }] }));
    s.save(item("D3", "Başka eser", "Yazar"));
    expect(s.duplicates()).toEqual([expect.arrayContaining(["D1", "D2"])]);
    expect(s.list({ view: { kind: "duplicates" } }).total).toBe(2);
    const m = s.merge("D1", ["D2"]);
    expect(m.notes).toHaveLength(1);
    expect(s.get("D2")!.deleted).toBe(true);
    expect(s.duplicates()).toEqual([]);
  });

  it("çöp: geri alma ve yalnız çöpteki kayıtların kalıcı silinmesi", () => {
    const s = svc();
    s.save(item("X1", "Bir", "A"));
    s.save(item("X2", "İki", "B"));
    expect(s.purge(["X1"])).toBe(0);
    s.trash(["X1"]);
    expect(s.overview()).toMatchObject({ items: 1, trash: 1 });
    s.trash(["X1"], false);
    expect(s.get("X1")!.deleted).toBeUndefined();
    s.trash(["X1"]);
    expect(s.emptyTrash()).toBe(1);
    expect(s.get("X1")).toBeNull();
    expect(s.overview()).toMatchObject({ items: 1, trash: 0 });
  });

  it("eklenti kütüphanesinin taşınması: Künye yedeği anahtarlar ve içerikle birebir alınır", async () => {
    const colls: Collection[] = [{ key: "KOL00001", name: "Tez" }, { key: "KOL00002", name: "Bölüm 1", parentKey: "KOL00001" }];
    const items = [
      item("ESKI0001", "İhyâ", "Gazzâlî", { collections: ["KOL00002"], tags: [{ tag: "tasavvuf" }], notes: [{ key: "NOT00001", note: "<p>yapay</p>", dateModified: "2026-01-01T00:00:00Z" }], localEdit: "2026-02-01T00:00:00Z" }),
      item("ESKI0002", "Mukaddime", "İbn Haldûn", { deleted: true }),
      { ...item("ESKI0003", "el-Kâmûs", "Fîrûzâbâdî"), itemType: "dictionaryEntry", fields: { title: "Kmş", dictionaryTitle: "el-Kâmûsü'l-muhît", pages: "12" } },
    ];
    const text = backup(items, colls, { searches: [{ key: "ARA00001", name: "Tasavvuf", mode: "all", conditions: [{ field: "tag", op: "is", value: "tasavvuf" }] }], persons: { satirlar: [["Yapay", "Yapay Kişi"]] } });
    const s = svc();
    const r = await s.importText(text, "kunye-yedek.json");
    expect(r).toMatchObject({ format: "kunye", added: 3, collections: 2, searches: 1, skipped: 0 });
    expect(r.settings).toContain("Şahıslar tablosu");
    expect(s.verifyBackup(text)).toEqual({ total: 3, same: 3, missing: [], different: [] });
    expect(s.overview()).toMatchObject({ items: 2, trash: 1 });
    expect(s.list({ view: { kind: "collection", key: "KOL00001", deep: true } }).rows.map((x) => x.key)).toEqual(["ESKI0001"]);
    // Yeniden almak hiçbir şeyi çoğaltmaz ve buradaki yeni düzenlemeyi ezmez.
    const it = s.get("ESKI0001")!;
    s.save({ ...it, fields: { ...it.fields, volume: "2" } });
    const again = await s.importText(text, "kunye-yedek.json");
    expect(again.added).toBe(0);
    expect(again.kept).toBeGreaterThanOrEqual(1);
    expect(s.get("ESKI0001")!.fields.volume).toBe("2");
    expect(s.overview().items).toBe(2);
    // Geri: masaüstünden alınan Künye yedeği eklentinin okuduğu biçimde.
    const out = await s.exportAs("kunye");
    expect(out).toMatch(/^\{\s*"derkenar": 1/);
    expect(JSON.parse(out).items).toHaveLength(3);
  });

  it("dış kütüphane aktarımı: RDF dışa aktarılıp başka kütüphaneye alınınca kaynaklar ve koleksiyonlar korunur", async () => {
    const a = svc();
    const k = a.saveCollection({ key: "RDFKOL01", name: "Kaynaklar" });
    a.save(item("RDF00001", "Kitâbü'l-Ümm", "Şâfiî", { collections: [k.key], tags: [{ tag: "fıkıh" }] }));
    a.save({ ...item("RDF00002", "Hadis rivayetinde metod", "Yapay"), itemType: "journalArticle", fields: { title: "Hadis rivayetinde metod", publicationTitle: "Yapay Dergi", volume: "3", pages: "10-20", date: "2020" } });
    const rdf = await a.exportAs("zotero-rdf");
    const b = svc();
    const r = await b.importText(rdf, "kutuphane.rdf");
    expect(r).toMatchObject({ format: "zotero-rdf", added: 2 });
    // RDF'te anahtar taşınmaz (dış kütüphane kendi kimliğini verir): kayıt başlığıyla bulunur.
    const byTitle = (t: string) => b.get(b.list({ view: { kind: "all" }, query: t }).rows[0]!.key)!;
    const x = byTitle("Kitâbü'l-Ümm");
    expect(x.fields.title).toBe("Kitâbü'l-Ümm");
    expect(x.creators[0]).toMatchObject({ lastName: "Şâfiî" });
    expect(x.tags.map((t) => t.tag)).toEqual(["fıkıh"]);
    expect(b.list({ view: { kind: "collection", key: x.collections[0]! } }).total).toBe(1);
    expect(byTitle("Hadis rivayetinde metod").fields).toMatchObject({ publicationTitle: "Yapay Dergi", pages: "10-20" });
    for (const f of ["csl-json", "ris", "bibtex", "biblatex", "csv"] as const) expect((await a.exportAs(f, ["RDF00001"])).length).toBeGreaterThan(20);
    expect(await a.exportAs("ris", ["RDF00001"])).toMatch(/Kitâbü'l-Ümm/);
  });

  it("BibTeX ve RIS içe aktarılır; tanınmayan dosya reddedilir", async () => {
    const s = svc();
    const r = await s.importText("@book{x, title={Yapay Başlık}, author={Deneme, Ali}, year={1999}, publisher={Yapay}}", "x.bib");
    expect(r).toMatchObject({ format: "bibtex", added: 1 });
    const t = await s.importText("TY  - JOUR\nTI  - Yapay makale\nAU  - Deneme, Veli\nPY  - 2010\nER  - \n", "y.ris");
    expect(t).toMatchObject({ format: "ris", added: 1 });
    await expect(s.importText("rastgele metin", "z.txt")).rejects.toThrow(/tanınmadı/);
  });

  it("yedek ve geri yükleme: tam yedek klasörü geri yüklenir, öncesi kopyalanır", () => {
    const dir = tmp();
    const s = svc(dir);
    s.save(item("Y1", "Yedeklenen", "A"));
    const src = join(tmp(), "makale.pdf");
    writeFileSync(src, "%PDF-1.4 yapay");
    const att = s.addFile("Y1", src);
    const target = tmp();
    const full = s.fullBackup(target);
    expect(existsSync(join(full, "kunye.sqlite"))).toBe(true);
    expect(existsSync(join(full, "ekler", att.key, "makale.pdf"))).toBe(true);
    s.save(item("Y2", "Yedekten sonra", "B"));
    s.trash(["Y1"]);
    s.emptyTrash();
    expect(s.attachmentPath("Y1", att.key)).toBeNull();
    s.close();
    expect(LibraryService.checkBackup(join(full, "kunye.sqlite")).items).toBe(1);
    const { previous } = LibraryService.restoreInto(dir, full);
    expect(existsSync(previous)).toBe(true);
    const t = svc(dir);
    expect(t.get("Y1")).not.toBeNull();
    expect(t.get("Y2")).toBeNull();
    expect(readFileSync(t.attachmentPath("Y1", att.key)!, "utf8")).toMatch(/PDF/);
    // Geri yükleme öncesi kopya da açılabilir (geri dönüş).
    expect(LibraryService.checkBackup(previous).items).toBe(1);
  });

  it("Künye veri tabanı olmayan dosya geri yüklenmez", () => {
    const dir = tmp();
    const bad = join(dir, "bozuk.sqlite");
    writeFileSync(bad, "bu bir veri tabanı değil");
    expect(() => LibraryService.restoreInto(tmp(), bad)).toThrow();
  });

  it("dönen otomatik yedekler sınırlı sayıda tutulur", () => {
    const s = svc();
    s.save(item("R1", "Bir", "A"));
    for (let i = 0; i < 4; i++) s.store.rotateBackup(s.backupDir, 2, new Date(Date.UTC(2026, 0, 1 + i)));
    expect(s.backups().filter((b) => /kunye-yedek-/.test(b.file))).toHaveLength(2);
  });

  it("ekler: dosya ve bağlantı; yol ekler klasörünün dışına çıkamaz", () => {
    const s = svc();
    s.save(item("E1", "Ekli", "A"));
    const src = join(tmp(), "metin.pdf");
    writeFileSync(src, "%PDF yapay");
    const a = s.addFile("E1", src);
    expect(a).toMatchObject({ kind: "file", contentType: "application/pdf", fileName: "metin.pdf" });
    expect(s.attachmentPath("E1", a.key)).toContain(join("ekler", a.key));
    expect(() => s.addLink("E1", "javascript:alert(1)")).toThrow(/http/);
    s.addLink("E1", "https://example.org/x", "Bağlantı");
    const it = s.get("E1")!;
    s.save({ ...it, attachments: [{ ...it.attachments![0]!, fileName: "../../kunye.sqlite" }, it.attachments![1]!] });
    expect(s.attachmentPath("E1", a.key)).toBeNull();
    expect(s.list({ view: { kind: "all" } }).rows[0]!.files).toBe(2);
    s.removeAttachment("E1", it.attachments![1]!.key);
    expect(s.get("E1")!.attachments).toHaveLength(1);
  });

  it("atıf ve kaynakça önizlemesi İSNAD ile; ölüm tarihi ve a.g.e. üretilmez", () => {
    const s = svc();
    s.save(item("P1", "Kitâbü'l-Ümm", "Şâfiî"));
    const p = s.preview(["P1"]);
    expect(p.first[0]).toMatch(/Şâfiî/);
    expect(p.first[0]).toMatch(/Ümm/);
    expect(p.subsequent[0]!.length).toBeLessThanOrEqual(p.first[0]!.length);
    expect(p.bibliography[0]).toMatch(/Yapay Yayınları/);
    expect(p.first.join(" ") + p.subsequent.join(" ")).not.toMatch(/a\.g\.e\./i);
    expect(() => s.preview(["P1"], "../gizli")).toThrow(/Geçersiz/);
    expect(s.preview(["P1"], "apa", "en-US").bibliography[0]).toMatch(/2001/);
  });

  it("şema v1 veri tabanı açılınca v2 dizinleri eski kayıtlarla kurulur ve son şemaya geçilir", () => {
    const dir = tmp();
    const v1 = new SqliteStore({ path: join(dir, "kunye.sqlite"), migrations: MIGRATIONS("unicode61").filter((m) => m.to === 1) });
    v1.put("item", "V1000001", item("V1000001", "Eski kayıt", "Yazar", { tags: [{ tag: "eski" }] }) as unknown as Record<string, unknown>);
    v1.close();
    const s = svc(dir);
    expect(s.store.schemaVersion).toBe(MIGRATIONS("unicode61").length);
    expect(s.overview()).toMatchObject({ items: 1, tags: [{ tag: "eski", count: 1, automatic: false }] });
    expect(s.backups().some((b) => /gecis-oncesi-v1/.test(b.file))).toBe(true);
  });
});
