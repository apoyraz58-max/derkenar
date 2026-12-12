import { exportCardData } from "../../desktop/kutuphane/kart-verisi.js";
import { indexCardData, parseCardData } from "../../src/core/otorite/kart-verisi.js";
import { emptyItem } from "../../src/core/zotero.js";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { restoreInto } from "../../desktop/kutuphane/geri-yukle.js";
import { legacyWorkId } from "../../src/core/otorite/katalog.js";
import { LibraryService } from "../../desktop/kutuphane/servis.js";
import { emptyPerson } from "../../src/core/otorite/sahis.js";
import { deriveId, mintId } from "../../src/core/otorite/kimlik.js";
import { conflictList, resolveConflict } from "../../desktop/kutuphane/word-esitleme.js";
import { Hub, syncWithHub } from "../../desktop/veri/uzak-esitleme.js";
import { syncPair, isUid } from "../../desktop/veri/esitleme.js";
import type { WorkRecord } from "../../src/core/otorite/eser.js";

const open = new Set<LibraryService>();
function library(dir = mkdtempSync(join(tmpdir(), "kunye-otorite-"))) {
  const lib = new LibraryService({ dir });
  open.add(lib);
  return lib;
}
function close(lib: LibraryService) {
  lib.close();
  open.delete(lib);
}
afterEach(() => { for (const lib of open) close(lib); });

const person = () => emptyPerson(mintId("sahis"), "kullanici", "Yapay kişi");
const work = (): WorkRecord => ({
  id: mintId("eser"), titles: [{ type: "meshur", value: "Yapay eser" }],
  attributions: [], composed: [], subjects: [], relations: [], external: [], modified: "2026-12-11",
});

it("KP ve KE farklı zarflarda kalıcıdır, özel denetim karakterleri kaybolmaz", () => {
  const a = library();
  const p = person(), w = work();
  for (let i = 0; !/[*~$=U]$/.test(p.id); i++) p.id = deriveId("sahis", "test", String(i));
  const first = a.authority.save("person", p);
  const second = a.authority.save("work", w);
  expect(isUid(first.uid) && isUid(second.uid)).toBe(true);
  expect(first.key).toHaveLength(8);
  close(a);
  const b = library(a.dir);
  expect(b.authority.find("person", p.id)?.data).toEqual(p);
  expect(b.authority.find("work", w.id)?.data).toMatchObject(w);
  expect(b.docs.works()[0]).toMatchObject({ key: second.key, title: "Yapay eser" });
});

it("yanlış türü, bozuk kimliği, kaynaksız bilgiyi ve yinelenen ID'yi reddeder", () => {
  const a = library(), p = person();
  for (const id of [mintId("eser"), p.id + "X"]) expect(() => a.authority.save("person", { ...p, id })).toThrow(/ID/);
  for (const field of ["madhhab", "traditions"]) {
    expect(() => a.authority.save("person", { ...p, [field]: [{ value: "Yapay", sources: [] }] })).toThrow(/kaynaksız/);
  }
  const saved = a.authority.save("person", p);
  expect(() => a.authority.save("person", p)).toThrow(/kayıtlı/);
  expect(() => a.store.put("person", "YAPAY002", { ...p })).toThrow(/zarfta/);
  expect(() => a.store.put("person", saved.key, { ...person() })).toThrow(/değiştirilemez/);
  expect(a.store.count("person")).toBe(1);
});

it("eski kopyadan kaydetmek son düzenlemeyi ezmez", () => {
  const a = library(), p = person();
  const before = a.authority.save("person", p);
  const edited = a.authority.save("person", { ...p, description: "Yeni" }, before);
  expect(edited.uid).toBe(before.uid);
  expect(() => a.authority.save("person", p, before)).toThrow(/değişti/);
  expect(a.store.get(before.uid)?.data?.description).toBe("Yeni");
});

function legacy(lib: LibraryService, key = "ESKI0001") {
  return lib.store.put("work", key, {
    key, title: "Yapay başlık", creator: "Yapay müellif", note: "", dateModified: "2026-12-01", özel: { sakla: true },
  });
}

it("onaylı taşıma UID, tüm alanlar ve PDF bağını korur; yedekten eski biçime dönülür", () => {
  const a = library(), old = legacy(a);
  const doc = a.store.put("document", "PDF00001", { workKey: old.key, volume: "II" });
  const removed = legacy(a, "ESKI0002");
  a.store.purge(removed.uid);
  expect(a.authority.legacyCount()).toBe(1);
  expect(() => a.authority.migrateWorks(2)).toThrow(/onay/);
  expect(a.backups()).toHaveLength(0);
  const { count, backup } = a.authority.migrateWorks(1);
  expect(count).toBe(1);
  const id = legacyWorkId(old.key);
  expect(a.authority.find("work", id)).toMatchObject({ uid: old.uid, key: old.key, data: { ...old.data, id, attributions: [] } });
  expect(a.docs.workDocuments(old.key)).toEqual([doc.data]);
  expect(a.store.get(removed.uid)?.data).toBeNull();
  const seq = a.store.seq();
  expect(a.authority.migrateWorks(0)).toEqual({ count: 0 });
  expect(a.store.seq()).toBe(seq);
  expect(a.backups()).toHaveLength(1);
  a.docs.saveWork({ key: old.key, title: "Düzeltme" });
  expect(a.authority.find("work", id)?.data.titles[0]?.value).toBe("Düzeltme");
  close(a);
  restoreInto(a.dir, backup!);
  const restored = library(a.dir);
  expect(restored.store.get(old.uid)).toEqual(old);
  expect(restored.store.get(doc.uid)).toEqual(doc);
});

it("yedek alınamazsa veya ikinci eser çakışırsa ilk eser de değişmez", () => {
  const a = library(), first = legacy(a), second = legacy(a, "ESKI0002");
  a.authority.save("work", { ...work(), id: legacyWorkId(second.key) });
  const seq = a.store.seq();
  const dir = a.store.opts.backupDir!;
  a.store.opts.backupDir = join(dir, "yok");
  expect(() => a.authority.migrateWorks(2)).toThrow();
  expect(a.store.get(first.uid)).toEqual(first);
  a.store.opts.backupDir = dir;
  expect(() => a.authority.migrateWorks(2)).toThrow(/zarfta/);
  expect(a.store.seq()).toBe(seq);
  expect(a.store.get(first.uid)).toEqual(first);
  expect(a.store.get(second.uid)).toEqual(second);
  expect(a.backups()).toHaveLength(1);
});

it("okuyucunun yeni eserine hemen KE verir, düzenleme diğer başlıkları korur", () => {
  const a = library(), w = a.docs.saveWork({ title: "Yapay", creator: "Yapay ad" });
  const env = a.store.byKey("work", w.key)!;
  expect(env.data?.id).toMatch(/^KE-/);
  const old = a.authority.find("work", String(env.data?.id))!;
  a.authority.save("work", { ...old.data, titles: [...old.data.titles, { type: "varyant", value: "Başka" }] }, old);
  a.docs.saveWork({ ...w, title: "Yeni" });
  expect(a.authority.find("work", old.data.id)?.data.titles.map((t) => t.value)).toEqual(["Yeni", "Başka"]);
  expect(a.authority.legacyCount()).toBe(0);
});

it("iki yerel kopyanın farklı eser ilişkilerini tam sürümleriyle sorar, seçimi KE olarak kaydeder", () => {
  const a = library(), b = library(), w = work();
  const saved = a.authority.save("work", w);
  syncPair(a.store, b.store);
  for (const [lib, label] of [[a, "Bir"], [b, "İki"]] as const) {
    const current = lib.authority.find("work", w.id)!;
    lib.authority.save("work", { ...current.data, relations: [1, 2].map((n) => ({
      target: mintId("eser"), type: "serh", sources: [{ kind: "kitap", title: label + n }], certainty: "kuvvetli",
    })) }, current);
  }
  const left = a.store.get(saved.uid)!.data, right = b.store.get(saved.uid)!.data;
  expect(syncPair(a.store, b.store).conflicts).toHaveLength(1);
  const c = conflictList(b)[0]!;
  expect(c).toMatchObject({ authority: true, local: right, remote: left });
  resolveConflict(b, c.id, "remote");
  expect(b.store.get(saved.uid)).toMatchObject({ kind: "work", data: left });
  expect(b.store.count("item")).toBe(0);
  expect(conflictList(b)).toHaveLength(0);
  expect(syncPair(a.store, b.store).conflicts).toEqual([]);
  expect(a.store.get(saved.uid)?.data).toEqual(left);
});

it("silme ve düzenleme çakışmasında kullanıcı iki yönde de seçebilir", () => {
  const a = library(), b = library(), p = person();
  const before = a.authority.save("person", p);
  syncPair(a.store, b.store);
  a.store.purge(before.uid);
  b.authority.save("person", { ...p, description: "Düzeltme" }, before);
  syncPair(a.store, b.store);
  expect(conflictList(a)[0]).toMatchObject({ local: null, remote: { description: "Düzeltme" } });
  resolveConflict(a, conflictList(a)[0]!.id, "remote");
  expect(a.store.get(before.uid)?.data?.description).toBe("Düzeltme");
  resolveConflict(b, conflictList(b)[0]!.id, "remote");
  expect(b.store.get(before.uid)?.data).toBeNull();
});

it("onay beklerken gelen düzenlemeyi eski bir çakışma kararı ezemez", () => {
  const a = library(), b = library(), p = person();
  const e = a.authority.save("person", p);
  syncPair(a.store, b.store);
  a.authority.save("person", { ...p, description: "A" }, e);
  b.authority.save("person", { ...p, description: "B" }, e);
  syncPair(a.store, b.store);
  a.authority.save("person", { ...p, description: "C" }, a.store.get(e.uid));
  expect(() => resolveConflict(a, conflictList(a)[0]!.id, "remote")).toThrow(/yeniden değişmiş/);
  expect(conflictList(a)[0]?.current).toMatchObject({ description: "C" });
  resolveConflict(a, conflictList(a)[0]!.id, "chosen");
  expect(conflictList(a)).toHaveLength(0);
  expect(a.store.get(e.uid)?.data?.description).toBe("C");
});

it("merkez ve uç her iki türü taşır, yanıt ile onay arasındaki değişiklik sonraki turda gelir", async () => {
  const a = library(), b = library(), p = person(), w = work();
  const center = new Hub(b.store, () => "YEDEK001", () => "tur");
  const edge = Object.assign(a.store, {
    hubCursor: (id: string) => a.store.cursor(id).sent,
    setHubCursor: (id: string, seq: number) => a.store.setCursor(id, { sent: seq, received: 0 }),
  });
  const e = a.authority.save("person", p);
  b.authority.save("work", w);
  b.store.put("setting", "OZEL0001", { note: "yerel" });
  let first = true;
  const run = () => syncWithHub(edge, {
    start: async (r) => center.start(r, ["person", "work"]),
    finish: async (r) => center.finish(r),
    ack: async (session, skipped) => {
      if (first) {
        first = false;
        b.authority.save("person", { ...p, description: "Arada" }, e);
      }
      center.ack(session, skipped);
    },
  }, b.store.replicaId);
  await run();
  expect(edge.count("setting")).toBe(0);
  expect(a.authority.find("work", w.id)?.data).toMatchObject(w);
  await run();
  expect(edge.get(e.uid)?.data?.description).toBe("Arada");
  a.authority.save("person", { ...p, description: "Uç" }, edge.get(e.uid));
  b.authority.save("person", { ...p, description: "Merkez" }, b.store.get(e.uid));
  const result = await run();
  expect(result.conflicts).toHaveLength(1);
  expect(conflictList(b)[0]).toMatchObject({ local: { description: "Merkez" }, remote: { description: "Uç" } });
  resolveConflict(b, conflictList(b)[0]!.id, "local");
  await run();
  expect(edge.get(e.uid)?.data?.description).toBe("Merkez");
});

it("aynı KP ve farklı UID durumunda iki kişinin bilgileri birbirini ezmez", () => {
  const a = library(), b = library(), p = person();
  const one = a.authority.save("person", p);
  const two = b.authority.save("person", { ...p, description: "Ayrı" });
  // KI-107 (AUDIT-ADIM-11 B-02): çakışan iki zarf karantinaya alınır; eşitleme durmaz.
  const other = a.authority.save("work", work());
  const report = syncPair(a.store, b.store);
  expect(report.blocked).toEqual([{ id: p.id, uids: [one.uid, two.uid].sort() }]);
  expect(a.store.get(one.uid)).toEqual(one);
  expect(b.store.get(two.uid)).toEqual(two);
  expect(a.store.get(two.uid)).toBeUndefined();
  expect(b.store.get(one.uid)).toBeUndefined();
  expect(b.store.get(other.uid)?.data).toEqual(other.data);
  // İmleç ilerlemez: kayıtlar sonraki turda yeniden karşılaştırılır, kaybolmaz.
  expect(a.store.cursor(b.store.replicaId).sent).toBe(0);
  expect(syncPair(a.store, b.store).blocked).toHaveLength(1);
});

it("iki bilgisayar merkez üzerinden aynı KP'yi ayrı zarfla gönderirse kayıtlar karışmaz, öteki kayıtlar geçer", async () => {
  const hubLib = library(), one = library(), two = library(), p = person();
  let n = 0;
  const hub = new Hub(hubLib.store, () => "ANAHTAR1", () => "tur" + n++);
  const transport = { start: async (r: never) => hub.start(r), finish: async (r: never) => hub.finish(r), ack: async (s: string, k: readonly string[]) => hub.ack(s, k) };
  const spoke = (lib: LibraryService) => Object.assign(lib.store, {
    hubCursor: (id: string) => lib.store.cursor(id).sent,
    setHubCursor: (id: string, seq: number) => lib.store.setCursor(id, { sent: seq, received: 0 }),
  });
  const first = one.authority.save("person", p);
  const second = two.authority.save("person", { ...p, description: "İkinci bilgisayar" });
  const shared = two.authority.save("work", work());
  await syncWithHub(spoke(one) as never, transport as never, hubLib.store.replicaId);
  const r = await syncWithHub(spoke(two) as never, transport as never, hubLib.store.replicaId);
  expect(r.blocked?.map((x) => x.id)).toEqual([p.id]);
  expect(hubLib.store.get(first.uid)?.data).toEqual(first.data);
  expect(hubLib.store.get(second.uid)).toBeUndefined();
  expect(hubLib.store.get(shared.uid)?.data).toEqual(shared.data);
  expect(two.store.get(second.uid)?.data).toEqual(second.data);
  expect(two.store.get(first.uid)).toBeUndefined();
  // Sonraki turda yeniden bildirilir; sessizce kaybolmaz.
  const again = await syncWithHub(spoke(two) as never, transport as never, hubLib.store.replicaId);
  expect(again.blocked?.map((x) => x.id)).toEqual([p.id]);
});

it("uzaktan gelen yalın KE okuyucuda açılır, bozuk zarf sıralamayı bozmaz", () => {
  const a = library(), w = work();
  a.docs.saveWork({ title: "Öteki" });
  a.store.put("work", "UZAK0001", { ...w });
  expect(a.docs.works()).toContainEqual(expect.objectContaining({ key: "UZAK0001", title: "Yapay eser" }));
  expect(() => a.store.put("work", "BOZUK001", { ...work() }, "bozuk")).toThrow(/UUID/);
  expect(() => a.store.put("work", "BOZUK002", {})).toThrow(/Geçersiz/);
  expect(a.docs.works()).toHaveLength(2);
});

it("kart aktarımı yönlendirmeyi izler, reddedilen ve kaynaksız nispetleri almaz", () => {
  const lib = library(), p = person(), q = person(), w = work();
  const alias = person();
  lib.authority.save("person", p);
  lib.authority.save("person", { ...alias, mergedInto: p.id });
  const key = "TEST0001";
  lib.store.put("item", key, { ...emptyItem(), key, fields: { title: "Yapay baskı", extra: "Kaynak: Künye kitap kataloğu, kayıt no. KTPDENEME0001" } });
  const claim = { value: alias.id, certainty: "ihtilafli", origin: "katalog", sources: [{ title: "Yapay kaynak", kind: "kitap", volume: "II", page: "23" }] } as const;
  w.attributions = [{ ...claim, sources: [...claim.sources] }, { ...claim, value: q.id, sources: [...claim.sources], rejected: true }, { ...claim, value: q.id, sources: [] }];
  lib.authority.save("work", w);
  const old = lib.authority.save("work", { ...work(), mergedInto: w.id });
  lib.store.put("document", "DOC00001", { workKey: old.key, itemKey: key, path: "gizli.pdf" });
  lib.docs.saveFis({ itemKey: key, quote: "Eser fişi" });
  lib.docs.saveFis({ itemKey: key, quote: "Etiketli fiş", tags: [q.id] });
  const raw = JSON.stringify(exportCardData(lib));
  expect(raw).not.toContain("gizli.pdf");
  const data = parseCardData(raw);
  expect(data.claims).toMatchObject([{ person: p.id, work: w.id, certainty: "ihtilafli", editions: [{ catalog: "KTPDENEME0001" }] }]);
  expect(data.claims[0]?.sources[0]).toMatch(/Yapay kaynak.*II.*23/);
  const lookup = indexCardData(data);
  expect(lookup([p.id], []).slips.map((s) => s.quote)).toEqual(["Eser fişi"]);
  expect(lookup([q.id], data.claims[0]!.editions).slips.map((s) => s.quote)).toEqual(["Etiketli fiş"]);
  lib.trash([key]);
  expect(exportCardData(lib).slips).toEqual([]);
});

it("kart dosyasında geçersiz kimlik, boş kaynak ve bilinmeyen sürüm reddedilir", () => {
  const data = exportCardData(library());
  const c = { person: person().id, work: work().id, certainty: "kesin", title: "Yapay", sources: ["Deneme"], editions: [] };
  for (const bad of [{ version: 2 }, { claims: [{ ...c, sources: [] }] }, { claims: [{ ...c, person: "KP-yanlış" }] }]) {
    expect(() => parseCardData(JSON.stringify({ ...data, ...bad }))).toThrow(/geçersiz/);
  }
});

it("ikinci kopyadaki değişmemiş DİA kaydıyla KP çakışması ilk kopyaya yazmadan saptanır", () => {
  const a = library(), b = library();
  const p = emptyPerson(deriveId("sahis", "dia", "yapay-deneme"), "dia", "Yapay Deneme");
  b.authority.save("person", p);
  b.store.setCursor(a.store.replicaId, { sent: b.store.seq(), received: 0 });
  b.authority.save("work", work());
  a.authority.save("person", { ...p, description: "Yerel not" });
  const bPerson = b.authority.find("person", p.id)!;
  // KI-107 karantinası: çakışan şahıs hiçbir tarafa yazılmaz, eser yine geçer.
  const report = syncPair(a.store, b.store);
  expect(report.blocked.map((x) => x.id)).toEqual([p.id]);
  expect(a.authority.find("person", p.id)?.data.description).toBe("Yerel not");
  expect(a.store.get(bPerson.uid)).toBeUndefined();
  expect(b.authority.find("person", p.id)).toEqual(bPerson);
  expect(a.store.ofKind("work")).toHaveLength(1);
});
