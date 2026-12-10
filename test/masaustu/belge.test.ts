import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { LibraryService } from "../../desktop/kutuphane/servis.js";
import { MIGRATIONS, SqliteStore } from "../../desktop/veri/sqlite-depo.js";
import { setPrintedFrom, IDENTITY } from "../../src/core/pagemap.js";
import type { Item } from "../../src/core/zotero.js";

const STYLES = join(import.meta.dirname, "../../data/styles");
const open: LibraryService[] = [];
const tmp = () => mkdtempSync(join(tmpdir(), "kunye-belge-"));
afterEach(() => {
  for (const s of open.splice(0)) {
    try {
      s.close();
    } catch {
      /* kapalı */
    }
  }
});

/** Yapay kayıt ve yapay PDF (kullanıcı verisi değil). */
function item(key: string, title: string): Item {
  return {
    key, itemType: "book", fields: { title, date: "2001", place: "İstanbul", publisher: "Yapay Yayınları" },
    creators: [{ creatorType: "author", lastName: "Gazzâlî", firstName: "Ebû Hâmid" }], tags: [], collections: [], relations: [], notes: [],
    dateAdded: "2026-01-01T00:00:00Z", dateModified: "2026-01-01T00:00:00Z", source: "manual",
  };
}

function setup(dir = tmp()) {
  const s = new LibraryService({ dir, stylesDir: STYLES });
  open.push(s);
  s.save(item("ESER0001", "İhyâü ulûmi'd-dîn"));
  const files = tmp();
  const pdf = (n: string) => {
    const p = join(files, n);
    writeFileSync(p, `%PDF-1.4\n% yapay ${n}\n%%EOF\n`);
    return p;
  };
  const c2 = s.addFile("ESER0001", pdf("cilt-2.pdf"), "Cilt 2");
  const c1 = s.addFile("ESER0001", pdf("cilt-1.pdf"), "Cilt 1");
  return { s, d: s.docs, c1: c1.key, c2: c2.key, dir };
}

const rect: [number, number, number, number] = [72, 700, 300, 712];

describe("PDF belgesi, işaret ve fiş kayıtları", () => {
  it("belge bilgisi: varsayılan eşlemesiz; cilt, sayfa eşlemesi ve özet saklanır", () => {
    const { d, c1 } = setup();
    expect(d.document("ESER0001", c1)).toMatchObject({ itemKey: "ESER0001", attachmentKey: c1, pageMap: IDENTITY });
    const map = setPrintedFrom(IDENTITY, 11, 1);
    const doc = d.saveDocument("ESER0001", c1, { volume: " 1 ", pageMap: map, pages: 420, sha256: "a".repeat(64) });
    expect(doc).toMatchObject({ volume: "1", pages: 420, sha256: "a".repeat(64) });
    expect(doc.pageMap.source).toBe("user");
    // PDF'nin kendi etiketleri kullanıcının düzeltmesini ezmez.
    const again = d.saveDocument("ESER0001", c1, { pageMap: { source: "pdf", segments: [{ from: 1, style: "roman", start: 1 }] } });
    expect(again.pageMap).toEqual(doc.pageMap);
    expect(() => d.saveDocument("ESER0001", "YOKYOK01", {})).toThrow(/Ek bulunamadı/);
    expect(() => d.document("../x", c1)).toThrow(/Geçersiz/);
  });

  it("çok ciltli eser: her cilt ayrı dosya, cilt sırasıyla listelenir", () => {
    const { d, c1, c2 } = setup();
    d.saveDocument("ESER0001", c2, { volume: "2" });
    d.saveDocument("ESER0001", c1, { volume: "1" });
    expect(d.volumes("ESER0001").map((v) => [v.attachmentKey, v.volume])).toEqual([[c1, "1"], [c2, "2"]]);
  });

  it("işaretler: tür, konum ve sayfa denetlenir; belgeye göre bulunur, silinir", () => {
    const { d, c1, c2 } = setup();
    const a = d.saveAnnotation({ itemKey: "ESER0001", attachmentKey: c1, type: "highlight", color: "yesil", page: 12, rects: [rect], text: "el-ilmü ve'l-amel", comment: "Arapça yorum: العلم والعمل" });
    d.saveAnnotation({ itemKey: "ESER0001", attachmentKey: c1, type: "underline", page: 3, rects: [rect] });
    d.saveAnnotation({ itemKey: "ESER0001", attachmentKey: c1, type: "note", page: 5, rects: [], comment: "Sayfa açıklaması" });
    d.saveAnnotation({ itemKey: "ESER0001", attachmentKey: c2, type: "bookmark", page: 1, rects: [] });
    expect(d.annotations(c1).map((x) => [x.type, x.page])).toEqual([["underline", 3], ["note", 5], ["highlight", 12]]);
    expect(d.annotations(c1).find((x) => x.type === "underline")!.color).toBe("sari");
    expect(a.comment).toContain("العلم");
    expect(() => d.saveAnnotation({ itemKey: "ESER0001", attachmentKey: c1, type: "highlight", page: 1, rects: [] })).toThrow(/konumu yok/);
    expect(() => d.saveAnnotation({ itemKey: "ESER0001", attachmentKey: c1, type: "script" as never, page: 1, rects: [rect] })).toThrow(/türü/);
    expect(() => d.saveAnnotation({ itemKey: "ESER0001", attachmentKey: c1, type: "note", page: 0, rects: [] })).toThrow(/sayfa/);
    expect(() => d.saveAnnotation({ key: a.key, itemKey: "ESER0001", attachmentKey: c2, type: "note", page: 1, rects: [] })).toThrow(/başka/);
    const edited = d.saveAnnotation({ ...a, comment: "düzeltildi" });
    expect(edited.dateAdded).toBe(a.dateAdded);
    d.deleteAnnotation(a.key);
    expect(d.annotations(c1)).toHaveLength(2);
  });

  it("fiş: basılı sayfa eşlemeden, cilt belgeden; atıf cilt/sayfa ile, a.g.e. yok", () => {
    const { s, d, c2 } = setup();
    d.saveDocument("ESER0001", c2, { volume: "2", pageMap: setPrintedFrom(IDENTITY, 11, 1) });
    const f = d.saveFis({ itemKey: "ESER0001", attachmentKey: c2, quote: "  İlim amelsiz, amel ilimsiz olmaz.  ", physicalPage: 55, tags: ["ilim", "ilim", " amel "] });
    expect(f).toMatchObject({ page: "45", physicalPage: 55, volume: "2", quote: "İlim amelsiz, amel ilimsiz olmaz.", tags: ["ilim", "amel"] });
    // Numarasız sayfa: basılı sayfa uydurulmaz.
    const g = d.saveFis({ itemKey: "ESER0001", attachmentKey: c2, quote: "Kapak yazısı", physicalPage: 1 });
    expect(g.page).toBe("1");
    const front = d.saveDocument("ESER0001", c2, { pageMap: setPrintedFrom(setPrintedFrom(IDENTITY, 1, null), 11, 1) });
    expect(front.pageMap.segments[0]!.style).toBe("none");
    expect(d.saveFis({ itemKey: "ESER0001", attachmentKey: c2, quote: "Kapak", physicalPage: 2 }).page).toBe("");
    const cite = d.fisCitation(f.key);
    expect(cite).toMatch(/2\/45/);
    expect(cite).not.toMatch(/a\.g\.e\./i);
    expect(d.fisler({ itemKey: "ESER0001" })).toHaveLength(3);
    expect(() => d.saveFis({ itemKey: "ESER0001", quote: "   " })).toThrow(/boş/);
    expect(() => d.saveFis({ itemKey: "YOK00001", quote: "x" })).toThrow(/Kaynak/);
    expect(s.cite("ESER0001", { locator: "7" })).toMatch(/7/);
  });

  it("eser ve baskı: PDF bir esere bağlanır, eserin bütün PDF'leri bulunur", () => {
    const { s, d, c1, c2 } = setup();
    const w = d.saveWork({ title: "İhyâ (eser)", creator: "Gazzâlî" });
    s.save(item("BASKI002", "İhyâü ulûmi'd-dîn (Beyrut baskısı)"));
    d.saveDocument("ESER0001", c1, { workKey: w.key, volume: "1" });
    d.saveDocument("ESER0001", c2, { workKey: w.key, volume: "2" });
    expect(d.workDocuments(w.key).map((x) => x.volume).sort()).toEqual(["1", "2"]);
    expect(d.saveDocument("ESER0001", c1, { workKey: "YOKESER1" }).workKey).toBeUndefined();
    expect(d.works()).toHaveLength(1);
  });

  it("ek kaldırılınca işaretleri silinir, fiş pasajıyla kalır", () => {
    const { s, d, c1 } = setup();
    d.saveAnnotation({ itemKey: "ESER0001", attachmentKey: c1, type: "highlight", page: 2, rects: [rect], text: "pasaj" });
    const f = d.saveFis({ itemKey: "ESER0001", attachmentKey: c1, quote: "pasaj", physicalPage: 2 });
    s.removeAttachment("ESER0001", c1);
    expect(d.annotations(c1)).toEqual([]);
    const kept = d.fisler({ itemKey: "ESER0001" }).find((x) => x.key === f.key)!;
    expect(kept.quote).toBe("pasaj");
    expect(kept.attachmentKey).toBeUndefined();
  });

  it("taşınabilir işaret dosyası: gidiş-dönüş; başka PDF'nin dosyası onaysız alınmaz", () => {
    const a = setup();
    a.d.saveDocument("ESER0001", a.c1, { sha256: "b".repeat(64), pageMap: setPrintedFrom(IDENTITY, 3, 1) });
    a.d.saveAnnotation({ itemKey: "ESER0001", attachmentKey: a.c1, type: "highlight", color: "mavi", page: 4, rects: [rect], text: "metin" });
    a.d.saveFis({ itemKey: "ESER0001", attachmentKey: a.c1, quote: "metin", physicalPage: 4 });
    const file = JSON.parse(JSON.stringify(a.d.exportAnnotations("ESER0001", a.c1)));
    expect(file).toMatchObject({ format: "kunye-isaretler", version: 1, item: { key: "ESER0001" } });

    const b = setup();
    const r = b.d.importAnnotations("ESER0001", b.c1, file);
    expect(r).toMatchObject({ added: 1, updated: 0, fisler: 1, mismatch: false });
    expect(b.d.annotations(b.c1)[0]).toMatchObject({ color: "mavi", page: 4, text: "metin" });
    expect(b.d.document("ESER0001", b.c1).pageMap.segments).toEqual(file.document.pageMap.segments);
    expect(b.d.fisler({ attachmentKey: b.c1 })[0]!.page).toBe("2");

    b.d.saveDocument("ESER0001", b.c2, { sha256: "c".repeat(64) });
    expect(() => b.d.importAnnotations("ESER0001", b.c2, file)).toThrow(/başka bir PDF/);
    expect(b.d.importAnnotations("ESER0001", b.c2, file, true).mismatch).toBe(true);
    expect(() => b.d.importAnnotations("ESER0001", b.c1, { format: "baska" })).toThrow(/işaret dosyası değil/);
  });

  it("kalıcı silinen kaynağın belge ve işaretleri de silinir", () => {
    const { s, d, c1 } = setup();
    d.saveDocument("ESER0001", c1, { volume: "1" });
    d.saveAnnotation({ itemKey: "ESER0001", attachmentKey: c1, type: "bookmark", page: 1, rects: [] });
    s.trash(["ESER0001"]);
    s.purge(["ESER0001"]);
    expect(s.store.byKey("document", c1)).toBeUndefined();
    expect(d.annotations(c1)).toEqual([]);
  });

  it("şema 2 veri tabanı açılınca başvuru dizinleri kurulur (geçiş öncesi kopya alınır)", () => {
    const dir = tmp();
    const v2 = new SqliteStore({ path: join(dir, "kunye.sqlite"), migrations: MIGRATIONS("unicode61").filter((m) => m.to <= 2) });
    v2.put("item", "ESKI0001", item("ESKI0001", "Eski") as unknown as Record<string, unknown>);
    v2.close();
    const s = new LibraryService({ dir, stylesDir: STYLES });
    open.push(s);
    expect(s.store.schemaVersion).toBe(3);
    const plan = s.store.db.prepare("EXPLAIN QUERY PLAN SELECT rowid FROM records WHERE kind='annotation' AND json_extract(data, '$.attachmentKey')='X' AND data IS NOT NULL").all() as { detail: string }[];
    expect(plan.map((p) => p.detail).join(" ")).toMatch(/records_attachment/);
    expect(s.backups().some((b) => /gecis-oncesi-v2/.test(b.file))).toBe(true);
  });
});
