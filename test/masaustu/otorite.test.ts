import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
import { restoreInto } from "../../desktop/kutuphane/geri-yukle.js";
import { legacyWorkId } from "../../src/core/otorite/katalog.js";
import { LibraryService } from "../../desktop/kutuphane/servis.js";
import { emptyPerson } from "../../src/core/otorite/sahis.js";
import { deriveId, mintId } from "../../src/core/otorite/kimlik.js";
import { isUid } from "../../desktop/veri/esitleme.js";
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
