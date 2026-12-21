/**
 * Word ile dosya paketi eşitlemesi. Word tarafı, eklentinin dosyadan alma kuralının birebir
 * kopyasıyla taklit edilir (src/addin/pane/io.ts `importItems`): bu testler gerçek Word değildir.
 */
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { LibraryService } from "../../desktop/kutuphane/servis.js";
import { conflictList, packageForWord, receiveFromWord, resolveConflict } from "../../desktop/kutuphane/word-esitleme.js";
import { backup, parseBackup } from "../../src/core/exporters.js";
import { mergeReimport } from "../../src/core/importers.js";
import type { Collection, Item } from "../../src/core/zotero.js";

const open: LibraryService[] = [];
afterEach(() => {
  for (const s of open.splice(0)) s.close();
});
const desk = () => {
  const s = new LibraryService({ dir: mkdtempSync(join(tmpdir(), "kunye-word-")) });
  open.push(s);
  return s;
};

const later = (min: number) => new Date(Date.now() + min * 60_000).toISOString();

function item(key: string, title: string, extra: Partial<Item> = {}): Item {
  return {
    key, itemType: "book", fields: { title, date: "2001", publisher: "Yapay", place: "İstanbul" },
    creators: [{ creatorType: "author", lastName: "Yapay", firstName: "Yazar" }], tags: [], collections: [], relations: [], notes: [],
    dateAdded: "2026-01-01T00:00:00Z", dateModified: "2026-01-01T00:00:00Z", source: "manual", ...extra,
  };
}

/** Eklentinin IndexedDB kütüphanesinin taklidi. */
class FakeWord {
  items = new Map<string, Item>();
  collections: Collection[] = [];
  tombstones: Record<string, string> = {};
  /** Aktar → Tam yedek; `at`: yedeğin alındığı an (düzenlemelerden sonra). */
  exportFull(at = new Date().toISOString()): string {
    return JSON.stringify({ ...JSON.parse(backup([...this.items.values()], this.collections, { tombstones: this.tombstones })), exported: at });
  }
  /** Kullanıcının Word'de bir kaydı düzenlemesi (eklenti localEdit yazar). */
  edit(key: string, fields: Record<string, string>, at = later(1)) {
    const it = this.items.get(key)!;
    this.items.set(key, { ...it, fields: { ...it.fields, ...fields }, dateModified: at, localEdit: at });
  }
  /** Aktar → Dosyadan al: io.ts importItems ile aynı kural. */
  importFile(text: string): { added: number; updated: number; kept: number } {
    const b = parseBackup(text);
    let added = 0, updated = 0, kept = 0;
    const t = new Date().toISOString();
    for (const i of b.items) {
      const old = this.items.get(i.key);
      if (!old) {
        added++;
        this.items.set(i.key, i);
        continue;
      }
      if (old.localEdit && (!i.dateModified || old.localEdit > i.dateModified)) {
        kept++;
        continue;
      }
      updated++;
      this.items.set(i.key, { ...mergeReimport(i, old, false), dateAdded: old.dateAdded, dateModified: t, collections: [...new Set([...old.collections, ...i.collections])] });
    }
    for (const c of b.collections) if (!this.collections.some((x) => x.key === c.key)) this.collections.push(c);
    return { added, updated, kept };
  }
}

function seeded(): FakeWord {
  const w = new FakeWord();
  w.items.set("WORD0001", item("WORD0001", "İhyâ"));
  w.items.set("WORD0002", item("WORD0002", "Mukaddime"));
  w.items.set("WORD0003", item("WORD0003", "el-Muvâfakât"));
  w.collections.push({ key: "KOLWORD1", name: "Tez" });
  return w;
}

describe("Word ile dosya paketi eşitlemesi", () => {
  it("ilk alış: Word kütüphanesi anahtarlarıyla taşınır, önce yedek alınır", () => {
    const w = seeded();
    const d = desk();
    const r = receiveFromWord(d, w.exportFull());
    expect(r).toMatchObject({ received: 3, added: 3, updated: 0, conflicts: 0 });
    expect(r.backup).toMatch(/kunye-yedek-/);
    expect(d.get("WORD0002")!.fields.title).toBe("Mukaddime");
    expect(d.collections().map((c) => c.key)).toEqual(["KOLWORD1"]);
    // Değişmeyen ikinci alış hiçbir şey yazmaz.
    expect(receiveFromWord(d, w.exportFull())).toMatchObject({ added: 0, updated: 0, unchanged: 3 });
  });

  it("Word'den almadan paket hazırlanmaz", () => {
    expect(() => packageForWord(desk())).toThrow(/Önce Word/);
  });

  it("iki tarafta farklı alanlardaki değişiklikler kaybolmadan birleşir (paket alınmasa bile)", () => {
    const w = seeded();
    const d = desk();
    receiveFromWord(d, w.exportFull());
    // Masaüstünde başlık, Word'de sayfa değişir.
    const a = d.get("WORD0001")!;
    d.save({ ...a, fields: { ...a.fields, title: "İhyâü ulûmi'd-dîn" } });
    w.edit("WORD0001", { numPages: "1200" });
    // Masaüstünün paketi Word'e alınır: Word'deki yeni düzenleme ezilmez.
    const p = packageForWord(d);
    expect(p.items).toBe(1);
    expect(w.importFile(p.text)).toMatchObject({ kept: 1 });
    expect(w.items.get("WORD0001")!.fields.numPages).toBe("1200");
    // Sonraki tur (Word'deki düzenlemeden sonra alınan yedek): iki değişiklik de iki tarafta.
    const r = receiveFromWord(d, w.exportFull(later(2)));
    expect(r).toMatchObject({ updated: 1, conflicts: 0 });
    expect(d.get("WORD0001")!.fields).toMatchObject({ title: "İhyâü ulûmi'd-dîn", numPages: "1200" });
    expect(w.importFile(packageForWord(d).text)).toMatchObject({ updated: 1, kept: 0 });
    expect(w.items.get("WORD0001")!.fields).toMatchObject({ title: "İhyâü ulûmi'd-dîn", numPages: "1200" });
    // Artık iki taraf aynı: paket boş.
    receiveFromWord(d, w.exportFull());
    expect(packageForWord(d).items).toBe(0);
  });

  it("paket Word'e hiç alınmasa da masaüstü değişikliği Word'ün eski hâline yenilmez", () => {
    const w = seeded();
    const d = desk();
    receiveFromWord(d, w.exportFull());
    const a = d.get("WORD0002")!;
    d.save({ ...a, fields: { ...a.fields, title: "Mukaddime (yeni)" } });
    packageForWord(d); // kullanıcı dosyayı Word'e almadı
    receiveFromWord(d, w.exportFull());
    expect(d.get("WORD0002")!.fields.title).toBe("Mukaddime (yeni)");
  });

  it("aynı alan iki tarafta farklı değiştirilirse iki değer de çakışma kaydında saklanır ve sorulur", () => {
    const w = seeded();
    const d = desk();
    receiveFromWord(d, w.exportFull());
    const a = d.get("WORD0003")!;
    d.save({ ...a, fields: { ...a.fields, place: "Kahire" } });
    w.edit("WORD0003", { place: "Beyrut" });
    const r = receiveFromWord(d, w.exportFull());
    expect(r.conflicts).toBe(1);
    const c = conflictList(d);
    expect(c[0]).toMatchObject({ key: "WORD0003", path: "fields.place", local: "Kahire", remote: "Beyrut" });
    resolveConflict(d, c[0]!.id, "remote");
    expect(d.get("WORD0003")!.fields.place).toBe("Beyrut");
    expect(conflictList(d)).toHaveLength(0);
  });

  it("Word'de kalıcı silinen kayıt masaüstünde yalnız çöpe taşınır; masaüstünde düzenlenmişse sorulur", () => {
    const w = seeded();
    const d = desk();
    receiveFromWord(d, w.exportFull());
    const b = d.get("WORD0002")!;
    d.save({ ...b, fields: { ...b.fields, volume: "3" } });
    for (const k of ["WORD0001", "WORD0002"]) {
      w.items.delete(k);
      w.tombstones[k] = later(1);
    }
    const r = receiveFromWord(d, w.exportFull());
    expect(r.trashed).toBe(1);
    expect(d.get("WORD0001")!.deleted).toBe(true);
    expect(d.get("WORD0002")!.deleted).toBeUndefined();
    expect(conflictList(d).map((c) => c.kind)).toEqual(["silme-duzenleme"]);
  });

  it("masaüstünde eklenen kaynak ve koleksiyon Word'e eklenir", () => {
    const w = seeded();
    const d = desk();
    receiveFromWord(d, w.exportFull());
    const k = d.saveCollection({ name: "Masaüstü koleksiyonu" });
    d.save(item("MASA0001", "Yeni kaynak", { collections: [k.key] }));
    const p = packageForWord(d);
    expect(p.items).toBe(1);
    expect(w.importFile(p.text)).toMatchObject({ added: 1 });
    expect(w.items.get("MASA0001")!.collections).toEqual([k.key]);
    expect(w.collections.some((c) => c.key === k.key)).toBe(true);
  });
});

describe("Word'deki Şahıslarım ekleri Atlas'a ulaşır", () => {
  it("kaynaklı mezhep ve disiplin Atlas süzgecinde görünür, kaynaksız ek görünmez, kayıt yazılmaz", async () => {
    const { atlasSnapshot } = await import("../../desktop/kutuphane/iliskiler.js");
    const { atlas } = await import("../../desktop/kutuphane/atlas.js");
    const { fromCatalog } = await import("../../src/core/otorite/sahis.js");
    const row = { shortName: "Yapay", fullName: "", originalName: "", deathDate: "(1800-1880)", description: "", source: "https://islamansiklopedisi.org.tr/yapay-1" };
    const id = fromCatalog(row)!.id;
    const at = "2026-01-01T00:00:00Z";
    const personAdditions = { [id]: [
      { key: "a", at, field: "madhhab", value: "Yapay mezhep", certainty: "kesin", source: { kind: "kitap", title: "Yapay tabakat" } },
      { key: "b", at, field: "disciplines", value: "Yapay ilim", certainty: "kesin", source: { kind: "kitap", title: "Yapay tabakat" } },
      { key: "c", at, field: "disciplines", value: "Kaynaksız ilim", certainty: "kesin" },
    ] };
    const d = desk();
    const w = new FakeWord();
    w.items.set("WORD0001", item("WORD0001", "Yapay"));
    const full = JSON.parse(w.exportFull());
    full.extra = { ...full.extra, personAdditions };
    receiveFromWord(d, JSON.stringify(full));
    const snap = atlasSnapshot(d);
    expect(snap.people).toEqual([]); // ekler şahıs kaydı olarak yazılmaz
    const facts = atlas(snap, [row]).nodes.get(id)!.facts.map((f) => [f.kind, f.value]);
    expect(facts).toEqual([["discipline", "Yapay ilim"], ["school", "Yapay mezhep"]]);
    // Eksiz yeni Word yedeği (eski eklenti) son hâli silmez; ek alanı olan yedek onu yeniler.
    receiveFromWord(d, w.exportFull());
    expect(Object.keys(atlasSnapshot(d).additions ?? {})).toEqual([id]);
    full.extra.personAdditions = {};
    receiveFromWord(d, JSON.stringify(full));
    expect(atlasSnapshot(d).additions).toEqual({});
  });
});
