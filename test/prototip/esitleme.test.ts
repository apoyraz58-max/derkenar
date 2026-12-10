import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { MemoryStore, SCHEMA, SchemaError, isUid, mergeData, newUid, stable, syncPair } from "../../desktop/prototip/veri/esitleme.js";
// @ts-expect-error: düz JavaScript betiği
import { SURFACES, stripCode } from "../../scripts/core-boundary.mjs";

let n = 0;
const clock = () => new Date(Date.UTC(2026, 11, 10, 12, 0, n++)).toISOString();
const freshKey = () => "Z" + String(++n).padStart(7, "0");
const sync = (a: MemoryStore, b: MemoryStore, o: Partial<Parameters<typeof syncPair>[2]> = {}) => syncPair(a, b, { freshKey, ...o });

const item = (title: string, extra: Record<string, unknown> = {}) => ({
  key: "", itemType: "book", fields: { title, date: "2001" }, creators: [{ creatorType: "author", lastName: "Gazzâlî" }],
  tags: [], collections: [], relations: [], notes: [], dateAdded: "2026-01-01T00:00:00Z", dateModified: "2026-01-01T00:00:00Z", source: "manual", ...extra,
});

function pair() {
  const word = new MemoryStore("word-1", clock);
  const desk = new MemoryStore("masaustu", clock);
  return { word, desk };
}

const canon = (s: MemoryStore) => stable(s.all().map(({ changedAt, changedBy, ...e }) => ({ ...e, data: e.data && Object.fromEntries(Object.entries(e.data).filter(([k]) => !["dirty", "version", "localEdit"].includes(k))) })).sort((x, y) => (x.uid < y.uid ? -1 : 1)));

describe("kalıcı kimlik", () => {
  it("UUIDv7 üretir, zamana göre sıralanır, tekrar etmez", () => {
    const ids = Array.from({ length: 5000 }, (_, i) => newUid(1_700_000_000_000 + i));
    expect(ids.every(isUid)).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    expect([...ids].sort()).toEqual(ids);
  });
});

describe("eşitleme turu", () => {
  it("iki tarafta oluşturulan kayıtlar iki tarafa da geçer; ikinci tur hiçbir şey yazmaz", () => {
    const { word, desk } = pair();
    word.put("item", "AAAA0001", item("İhyâ"));
    desk.put("item", "BBBB0001", item("el-Munkız"));
    const r1 = sync(word, desk);
    expect(r1.written).toEqual({ a: 1, b: 1 });
    expect(canon(word)).toBe(canon(desk));
    const r2 = sync(word, desk);
    expect(r2.written).toEqual({ a: 0, b: 0 });
    expect(r2.sentChanges + r2.receivedChanges).toBeGreaterThanOrEqual(0);
    expect(r2.conflicts).toEqual([]);
  });

  it("aynı kaydın farklı alanlarındaki değişiklikler çakışmasız birleşir", () => {
    const { word, desk } = pair();
    const e = word.put("item", "AAAA0001", item("İhyâ"));
    sync(word, desk);
    word.put("item", "AAAA0001", { ...e.data!, fields: { title: "İhyâʾü ʿulûmi'd-dîn", date: "2001" } });
    desk.put("item", "AAAA0001", { ...e.data!, fields: { title: "İhyâ", date: "2005" } }, e.uid);
    const r = sync(word, desk);
    expect(r.conflicts).toEqual([]);
    expect((word.get(e.uid)!.data!.fields as Record<string, string>)).toEqual({ title: "İhyâʾü ʿulûmi'd-dîn", date: "2005" });
    expect(canon(word)).toBe(canon(desk));
  });

  it("aynı alan iki tarafta farklı değiştirilirse iki değer de çakışma kaydında saklanır", () => {
    const { word, desk } = pair();
    const e = word.put("item", "AAAA0001", item("İhyâ"));
    sync(word, desk);
    word.put("item", "AAAA0001", { ...e.data!, fields: { title: "Word başlığı", date: "2001" } });
    desk.put("item", "AAAA0001", { ...e.data!, fields: { title: "Masaüstü başlığı", date: "2001" } }, e.uid);
    const r = sync(word, desk);
    expect(r.conflicts).toHaveLength(1);
    const c = r.conflicts[0]!;
    expect(c).toMatchObject({ kind: "alan", path: "fields.title", local: "Word başlığı", remote: "Masaüstü başlığı" });
    expect(["Word başlığı", "Masaüstü başlığı"]).toContain(c.chosen);
    expect(canon(word)).toBe(canon(desk));
    expect(word.conflicts).toHaveLength(1);
    expect(desk.conflicts).toHaveLength(1);
  });

  it("aynı alan iki tarafta aynı değere getirilirse çakışma yoktur", () => {
    const { word, desk } = pair();
    const e = word.put("item", "AAAA0001", item("İhyâ"));
    sync(word, desk);
    word.put("item", "AAAA0001", { ...e.data!, fields: { title: "Aynı", date: "2001" } });
    desk.put("item", "AAAA0001", { ...e.data!, fields: { title: "Aynı", date: "2001" } }, e.uid);
    expect(sync(word, desk).conflicts).toEqual([]);
  });

  it("etiketler ve koleksiyonlar küme olarak birleşir", () => {
    const { word, desk } = pair();
    const e = word.put("item", "AAAA0001", item("İhyâ", { tags: [{ tag: "ahlâk" }, { tag: "tasavvuf" }], collections: ["K1"] }));
    sync(word, desk);
    word.put("item", "AAAA0001", { ...e.data!, tags: [{ tag: "ahlâk" }, { tag: "tasavvuf" }, { tag: "kelâm" }], collections: [] });
    desk.put("item", "AAAA0001", { ...e.data!, tags: [{ tag: "ahlâk" }], collections: ["K1", "K2"] }, e.uid);
    const r = sync(word, desk);
    expect(r.conflicts).toEqual([]);
    const d = word.get(e.uid)!.data!;
    expect((d.tags as { tag: string }[]).map((t) => t.tag).sort()).toEqual(["ahlâk", "kelâm"]);
    expect(d.collections).toEqual(["K2"]);
  });

  it("notlar anahtara göre birleşir; birinin sildiği öteki tarafta değişmemişse silinir", () => {
    const { word, desk } = pair();
    const n1 = { key: "N1", note: "<p>bir</p>", dateModified: "x" };
    const n2 = { key: "N2", note: "<p>iki</p>", dateModified: "x" };
    const e = word.put("item", "AAAA0001", item("İhyâ", { notes: [n1, n2] }));
    sync(word, desk);
    word.put("item", "AAAA0001", { ...e.data!, notes: [n1] });
    desk.put("item", "AAAA0001", { ...e.data!, notes: [n1, n2, { key: "N3", note: "<p>üç</p>", dateModified: "y" }] }, e.uid);
    const r = sync(word, desk);
    expect(r.conflicts).toEqual([]);
    expect((word.get(e.uid)!.data!.notes as { key: string }[]).map((x) => x.key)).toEqual(["N1", "N3"]);
  });

  it("silinen kayıt öteki tarafta değişmemişse iki tarafta silinir (mezar taşı)", () => {
    const { word, desk } = pair();
    const e = word.put("item", "AAAA0001", item("İhyâ"));
    sync(word, desk);
    desk.purge(e.uid);
    const r = sync(word, desk);
    expect(r.conflicts).toEqual([]);
    expect(word.get(e.uid)!.data).toBeNull();
    expect(word.live()).toHaveLength(0);
  });

  it("bir tarafta silinip öteki tarafta düzenlenen kayıt korunur ve sorulur", () => {
    const { word, desk } = pair();
    const e = word.put("item", "AAAA0001", item("İhyâ"));
    sync(word, desk);
    desk.purge(e.uid);
    word.put("item", "AAAA0001", { ...e.data!, fields: { title: "İhyâ (düzeltildi)", date: "2001" } });
    const r = sync(word, desk);
    expect(r.conflicts.map((c) => c.kind)).toEqual(["silme-duzenleme"]);
    expect(desk.get(e.uid)!.data).not.toBeNull();
    expect(canon(word)).toBe(canon(desk));
  });

  it("çöp kutusu (deleted alanı) sıradan alan gibi eşitlenir, kalıcı silme değildir", () => {
    const { word, desk } = pair();
    const e = word.put("item", "AAAA0001", item("İhyâ"));
    sync(word, desk);
    word.put("item", "AAAA0001", { ...e.data!, deleted: true });
    sync(word, desk);
    expect(desk.get(e.uid)!.data!.deleted).toBe(true);
  });

  it("çevrimdışı birikmiş çok sayıda değişiklik tek turda geçer", () => {
    const { word, desk } = pair();
    const keys: string[] = [];
    for (let i = 0; i < 300; i++) keys.push(word.put("item", `K${String(i).padStart(7, "0")}`, item(`Eser ${i}`)).uid);
    sync(word, desk);
    // Masaüstü kapalıyken (çevrimdışı) 200 düzenleme, 20 silme, 50 yeni kayıt
    for (let i = 0; i < 200; i++) { const e = word.get(keys[i]!)!; word.put("item", e.key, { ...e.data!, fields: { title: `Eser ${i} rev`, date: "2001" } }); }
    for (let i = 280; i < 300; i++) word.purge(keys[i]!);
    for (let i = 0; i < 50; i++) word.put("item", `Y${String(i).padStart(7, "0")}`, item(`Yeni ${i}`));
    const r = sync(word, desk);
    expect(r.conflicts).toEqual([]);
    expect(desk.live()).toHaveLength(330);
    expect(canon(word)).toBe(canon(desk));
  });

  it("bağımsız oluşturulan iki kayıt aynı anahtarı taşırsa biri yeniden anahtarlanır, takma ad kalır", () => {
    const { word, desk } = pair();
    const a = word.put("item", "SAME0001", item("Word'deki eser"));
    const b = desk.put("item", "SAME0001", item("Masaüstündeki eser"));
    const r = sync(word, desk);
    expect(r.rekeyed).toHaveLength(1);
    const moved = r.rekeyed[0]!;
    expect(moved.uid).toBe(a.uid > b.uid ? a.uid : b.uid);
    expect(word.live()).toHaveLength(2);
    expect(new Set(word.live().map((e) => e.key)).size).toBe(2);
    expect(word.aliases.get("item:SAME0001")).toBe(moved.uid);
    expect(r.conflicts.some((c) => c.kind === "anahtar")).toBe(true);
    expect(canon(word)).toBe(canon(desk));
  });

  it("yarıda kesilen tur veri kaybettirmez; sonraki tur aynı sonuca varır", () => {
    const { word, desk } = pair();
    const e = word.put("item", "AAAA0001", item("İhyâ"));
    sync(word, desk);
    word.put("item", "AAAA0001", { ...e.data!, fields: { title: "Word", date: "2001" } });
    desk.put("item", "AAAA0001", { ...e.data!, fields: { title: "İhyâ", date: "1999" } }, e.uid);
    expect(() => sync(word, desk, { failAfterApplyA: true })).toThrow();
    const r = sync(word, desk);
    expect(r.conflicts).toEqual([]);
    expect(word.get(e.uid)!.data!.fields).toEqual({ title: "Word", date: "1999" });
    expect(canon(word)).toBe(canon(desk));
  });

  it("daha yeni şemayla yazılmış kayıt eski sürümde eşitlemeyi durdurur, hiçbir şey yazılmaz", () => {
    const { word, desk } = pair();
    word.put("item", "AAAA0001", item("İhyâ"));
    const e = desk.put("item", "BBBB0001", item("Yeni şema"));
    desk.applyMerged([{ ...e, schema: SCHEMA + 1 }]);
    expect(() => sync(word, desk)).toThrow(SchemaError);
    expect(word.live()).toHaveLength(1);
    expect(desk.live()).toHaveLength(1);
  });

  it("tanınmayan alanlar birleşimde korunur (ileri uyumluluk)", () => {
    const m = mergeData({ a: 1 }, { a: 1, yeniAlan: { x: 1 } }, { a: 2 });
    expect(m.value).toEqual({ a: 2, yeniAlan: { x: 1 } });
  });

  it("yerel-only alanlar (dış kütüphane eşitleme durumu) karşı tarafa geçmez", () => {
    const { word, desk } = pair();
    word.put("item", "AAAA0001", item("İhyâ", { dirty: true, version: 7 }));
    sync(word, desk);
    const d = desk.live()[0]!.data!;
    expect(d.dirty).toBeUndefined();
    expect(d.version).toBeUndefined();
  });

  it("üç kopya (Word masaüstü, Word Online, masaüstü uygulaması) yıldız düzeninde yakınsar", () => {
    const wd = new MemoryStore("word-win", clock);
    const wo = new MemoryStore("word-online", clock);
    const hub = new MemoryStore("masaustu", clock);
    const e = wd.put("item", "AAAA0001", item("İhyâ"));
    sync(wd, hub); sync(wo, hub);
    wo.put("item", "AAAA0001", { ...wo.get(e.uid)!.data!, fields: { title: "İhyâ", date: "2010" } }, e.uid);
    wd.put("item", "AAAA0001", { ...wd.get(e.uid)!.data!, tags: [{ tag: "ahlâk" }] });
    hub.put("item", "CCCC0001", item("Masaüstünde eklenen"));
    for (let i = 0; i < 2; i++) { sync(wd, hub); sync(wo, hub); }
    expect(canon(wd)).toBe(canon(hub));
    expect(canon(wo)).toBe(canon(hub));
    const d = hub.get(e.uid)!.data!;
    expect((d.fields as Record<string, string>).date).toBe("2010");
    expect(d.tags).toEqual([{ tag: "ahlâk" }]);
    expect(hub.conflicts).toEqual([]);
  });
});

describe("platform bağımsızlığı", () => {
  it("eşitleme modülü Office, DOM, IndexedDB ve ağ kullanmaz", () => {
    const code = stripCode(readFileSync(new URL("../../desktop/prototip/veri/esitleme.ts", import.meta.url), "utf8"));
    for (const [name, re] of Object.entries(SURFACES as Record<string, RegExp>)) expect(re.test(code), name).toBe(false);
  });
});
