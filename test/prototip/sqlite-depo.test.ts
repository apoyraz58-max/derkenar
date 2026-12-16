import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { MemoryStore, syncPair } from "../../desktop/veri/esitleme.js";
import { MIGRATIONS, SqliteStore } from "../../desktop/veri/sqlite-depo.js";
import { SearchIndex } from "../../src/core/search.js";
import type { Item } from "../../src/core/zotero.js";
import { library } from "../../bench/lib/corpus.js";

const dirs: string[] = [];
const tmp = () => { const d = mkdtempSync(join(tmpdir(), "kunye-sqlite-")); dirs.push(d); return d; };
afterEach(() => { for (const d of dirs.splice(0)) rmSync(d, { recursive: true, force: true }); });

const item = (key: string, title: string, last: string, extra: Partial<Item> = {}): Item => ({
  key, itemType: "book", fields: { title, date: "1982" }, creators: [{ creatorType: "author", lastName: last }], tags: [], collections: [], relations: [], notes: [],
  dateAdded: "2026-01-01T00:00:00Z", dateModified: "2026-01-01T00:00:00Z", source: "manual", ...extra,
});
const asData = (i: Item) => i as unknown as Record<string, unknown>;

/** Yalnız ilk şema: geçiş denemeleri v1'den başlar. */
const V1 = MIGRATIONS("unicode61").filter((m) => m.to === 1);

describe("SQLite deposu", () => {
  it("güncel şema kurulur, yeniden açılışta kopya kimliği ve sıra korunur", () => {
    const d = tmp();
    const s = new SqliteStore({ path: join(d, "k.sqlite"), replicaId: "masaustu" });
    expect(s.schemaVersion).toBe(MIGRATIONS("unicode61").length);
    s.put("item", "AAAA0001", asData(item("AAAA0001", "İhyâ", "Gazzâlî")));
    const seq = s.seq();
    s.close();
    const t = new SqliteStore({ path: join(d, "k.sqlite"), replicaId: "baska" });
    expect(t.replicaId).toBe("masaustu");
    expect(t.seq()).toBe(seq);
    expect(t.count()).toBe(1);
    t.close();
  });

  it("Türkçe ve Arapça transkripsiyonda arama eklentiyle aynı normalleştirmeyi kullanır", () => {
    const s = new SqliteStore({ path: join(tmp(), "k.sqlite") });
    s.putMany([
      { kind: "item", key: "A1", data: asData(item("A1", "İhyâʾü ʿulûmi'd-dîn", "Gazzâlî")) },
      { kind: "item", key: "A2", data: asData(item("A2", "el-Munkız mine'd-dalâl", "Gazzâlî")) },
      { kind: "item", key: "A3", data: asData(item("A3", "Iṣlâḥu'l-manṭıḳ", "İbnü's-Sikkît")) },
      { kind: "item", key: "A4", data: asData(item("A4", "Kitâbü't-Tevhîd", "Mâtürîdî")) },
    ]);
    expect(s.search("gazzali ihya").map((i) => i.key)).toEqual(["A1"]);
    expect(s.search("ISLAHU").map((i) => i.key)).toEqual(["A3"]);
    expect(s.search("ibnu").map((i) => i.key)).toEqual(["A3"]);
    expect(s.search("maturidi tevhid").map((i) => i.key)).toEqual(["A4"]);
    expect(s.search("munkiz").map((i) => i.key)).toEqual(["A2"]);
    s.close();
  });

  it("FTS5 adayları + çekirdek puanlaması, çekirdek SearchIndex ile aynı ilk sonucu verir (önek sorguları)", () => {
    const s = new SqliteStore({ path: join(tmp(), "k.sqlite") });
    const lib = library(2000, 7);
    s.putMany(lib.map((i) => ({ kind: "item" as const, key: i.key, data: asData(i) })));
    const core = new SearchIndex(lib);
    for (const q of ["maturidi", "ihya", "yilmaz kelam", "tefsir", "mustafa", "nesefi tevhid", "isam yayinlari"]) {
      const a = core.search(q, 10).map((h) => h.item.key);
      const b = s.search(q, 10).map((i) => i.key);
      expect(a.length, q).toBeGreaterThan(0);
      expect(b, q).toEqual(a);
    }
    s.close();
  });

  it("silinen kaydın arama dizini girdisi de silinir; anahtar takma adı çözülür", () => {
    const s = new SqliteStore({ path: join(tmp(), "k.sqlite") });
    const e = s.put("item", "A1", asData(item("A1", "İhyâ", "Gazzâlî")));
    s.purge(e.uid);
    expect(s.search("ihya")).toEqual([]);
    const f = s.put("item", "B2", asData(item("B2", "Tehâfüt", "Gazzâlî")));
    s.addKeyAlias("item", "B1", f.uid);
    expect(s.resolveKey("item", "B1")?.uid).toBe(f.uid);
    s.close();
  });

  it("IndexedDB kopyası (bellek taklidi) ile SQLite arasında eşitleme iki yönlü çalışır", () => {
    const word = new MemoryStore("word-1");
    const desk = new SqliteStore({ path: join(tmp(), "k.sqlite"), replicaId: "masaustu" });
    const a = word.put("item", "A1", asData(item("A1", "İhyâ", "Gazzâlî")));
    desk.put("item", "B1", asData(item("B1", "Tevhîd", "Mâtürîdî")));
    let n = 0;
    syncPair(word, desk, { freshKey: () => `Z${++n}` });
    expect(desk.count()).toBe(2);
    expect(word.live()).toHaveLength(2);
    word.put("item", "A1", { ...a.data!, fields: { title: "İhyâ", date: "2005" } });
    desk.put("item", "A1", { ...desk.get(a.uid)!.data!, fields: { title: "İhyâʾü ʿulûmi'd-dîn", date: "1982" } }, a.uid);
    const r = syncPair(word, desk, { freshKey: () => `Z${++n}` });
    expect(r.conflicts).toEqual([]);
    expect(desk.get(a.uid)!.data!.fields).toEqual({ title: "İhyâʾü ʿulûmi'd-dîn", date: "2005" });
    expect(word.get(a.uid)!.data!.fields).toEqual({ title: "İhyâʾü ʿulûmi'd-dîn", date: "2005" });
    expect(syncPair(word, desk, { freshKey: () => "" }).written).toEqual({ a: 0, b: 0 });
    desk.close();
  });

  it("çakışmalar veri tabanında kalıcı tutulur", () => {
    const word = new MemoryStore("word-1");
    const desk = new SqliteStore({ path: join(tmp(), "k.sqlite"), replicaId: "masaustu" });
    const a = word.put("item", "A1", asData(item("A1", "İhyâ", "Gazzâlî")));
    syncPair(word, desk, { freshKey: () => "" });
    word.put("item", "A1", { ...a.data!, fields: { title: "Bir", date: "1982" } });
    desk.put("item", "A1", { ...a.data!, fields: { title: "İki", date: "1982" } }, a.uid);
    syncPair(word, desk, { freshKey: () => "" });
    expect(desk.openConflicts()).toMatchObject([{ kind: "alan", path: "fields.title", local: "Bir", remote: "İki" }]);
    desk.close();
  });

  it("başarısız şema geçişi veri tabanını değiştirmez; geçiş öncesi kopya alınır ve geri yüklenebilir", () => {
    const d = tmp();
    const path = join(d, "k.sqlite");
    const s = new SqliteStore({ path, backupDir: d, migrations: V1 });
    s.put("item", "A1", asData(item("A1", "İhyâ", "Gazzâlî")));
    s.close();
    const bad = [...V1, { to: 2, name: "bozuk", up: (db: import("node:sqlite").DatabaseSync) => { db.exec("ALTER TABLE records ADD COLUMN yeni TEXT"); throw new Error("deneme hatası"); } }];
    expect(() => new SqliteStore({ path, backupDir: d, migrations: bad })).toThrow(/değiştirilmedi/);
    const again = new SqliteStore({ path, backupDir: d, migrations: V1 });
    expect(again.schemaVersion).toBe(1);
    expect(again.count()).toBe(1);
    const cols = (again.db.prepare("PRAGMA table_info(records)").all() as { name: string }[]).map((c) => c.name);
    expect(cols).not.toContain("yeni");
    again.close();
    expect(readdirSync(d).some((f) => f.startsWith("kunye-gecis-oncesi-v1-"))).toBe(true);
  });

  it("başarılı geçiş sonrası kopyadan eski şemaya geri dönülür", () => {
    const d = tmp();
    const path = join(d, "k.sqlite");
    const s = new SqliteStore({ path, backupDir: d, migrations: V1 });
    s.put("item", "A1", asData(item("A1", "İhyâ", "Gazzâlî")));
    s.close();
    const v2 = [...V1, { to: 2, name: "fiş tablosu", up: (db: import("node:sqlite").DatabaseSync) => db.exec("CREATE TABLE fis_ek(uid TEXT PRIMARY KEY)") }];
    const t = new SqliteStore({ path, backupDir: d, migrations: v2 });
    expect(t.schemaVersion).toBe(2);
    const backup = t.meta("gecis_oncesi_v1")!;
    t.close();
    SqliteStore.restore(backup, path);
    const u = new SqliteStore({ path, backupDir: d, migrations: V1 });
    expect(u.schemaVersion).toBe(1);
    expect(u.count()).toBe(1);
    u.close();
  });

  it("dönen yedek en yeni N kopyayı tutar", () => {
    const d = tmp();
    const s = new SqliteStore({ path: join(d, "k.sqlite") });
    s.put("item", "A1", asData(item("A1", "İhyâ", "Gazzâlî")));
    const bdir = mkdtempSync(join(d, "yedek-"));
    for (let i = 0; i < 7; i++) s.rotateBackup(bdir, 3, new Date(Date.UTC(2026, 0, 1 + i)));
    expect(readdirSync(bdir)).toHaveLength(3);
    const copy = new SqliteStore({ path: join(bdir, readdirSync(bdir).sort().pop()!) });
    expect(copy.count()).toBe(1);
    copy.close();
    s.close();
  });

  it("mezar taşları ancak bütün eşler gördükten ve süre dolduktan sonra temizlenir", () => {
    const word = new MemoryStore("word-1");
    const desk = new SqliteStore({ path: join(tmp(), "k.sqlite"), replicaId: "masaustu" });
    const e = desk.put("item", "A1", asData(item("A1", "İhyâ", "Gazzâlî")));
    desk.purge(e.uid);
    const later = new Date(Date.now() + 200 * 86_400_000);
    expect(desk.pruneTombstones(90, later)).toBe(0); // eş henüz görmedi
    syncPair(word, desk, { freshKey: () => "" });
    expect(desk.pruneTombstones(90, new Date())).toBe(0); // süre dolmadı
    expect(desk.pruneTombstones(90, later)).toBe(1);
    desk.close();
  });
});
