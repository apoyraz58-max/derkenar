import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, it } from "vitest";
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
