/**
 * Word ile dosya paketi üzerinden güvenli kütüphane eşitlemesi (MASAUSTU-MIMARI §7 aşama 4).
 *
 * Eklentide değişiklik gerektirmez; Word Online dahil her yerde çalışır. İki adım:
 *
 *  1. **Word'den al**: Word'deki Künye'den alınan tam yedek (Aktar → Tam yedek) masaüstüne alınır.
 *     Her kayıt, iki tarafın son anlaştığı hâle (taban, eş "word") göre üç yönlü birleştirilir
 *     (desktop/veri/esitleme.ts `mergeData`): yalnız bir tarafta değişen alan alınır; iki tarafta
 *     farklı değiştirilen alan çakışma kaydına iki değeriyle yazılır ve kullanıcıya sorulur.
 *     Word'de kalıcı silinen kayıt masaüstünde yalnız çöpe taşınır (masaüstünde sonradan
 *     düzenlenmişse taşınmaz, sorulur). Hiçbir kayıt kalıcı silinmez. Önce otomatik yedek alınır.
 *  2. **Word'e ver**: masaüstündeki kayıtlardan Word'deki hâlinden (taban) farklı olanlar eklentinin
 *     okuduğu Künye yedeği biçiminde yazılır; kullanıcı eklentide Aktar → Dosyadan al ile alır.
 *     Kayıtların `dateModified` değeri Word yedeğinin alındığı ana eşitlenir: eklenti, o andan
 *     sonra Word'de düzenlenmiş kaydı (`localEdit` daha yeni) ezmez, korur; o değişiklik bir
 *     sonraki "Word'den al"da birleştirilir.
 *
 * Taban yalnız Word'den alınan hâlle ilerler: "Word'e ver" dosyası Word'e hiç alınmasa da bir
 * sonraki alışta masaüstündeki değişiklik Word'ün eski hâline yenilmez.
 */
import { displayName, type PersonRecord } from "../../src/core/otorite/sahis.js";
import { type BackupExtra, backup, isBackup, parseBackup } from "../../src/core/exporters.js";
import type { SavedSearch } from "../../src/core/searchquery.js";
import { type Collection, type Item, now } from "../../src/core/zotero.js";
import { type Conflict, type Envelope, mergeData, newUid, SCHEMA, shared, stable } from "../veri/esitleme.js";
import { parseAdditions } from "../../src/core/otorite/ek.js";
import type { LibraryService } from "./servis.js";

export const WORD_PEER = "word";
/** Word'den alınan şahıs eklerinin (otorite:ekler) salt okunur kopyası. */
export const WORD_ADDITIONS = "word_person_additions";

export interface WordReceiveReport {
  received: number;
  added: number;
  updated: number;
  unchanged: number;
  conflicts: number;
  trashed: number;
  collections: number;
  searches: number;
  skipped: number;
  /** Alıştan önce alınan otomatik yedek. */
  backup: string;
  /** Word yedeğinin alındığı an. */
  exported: string;
}

export interface WordSendResult {
  text: string;
  items: number;
  collections: number;
}

const same = (a: unknown, b: unknown) => stable(a) === stable(b);

/** Karşılaştırılan içerik: kopyaya özgü alanlar ve değişiklik zamanı dışarıda (eklenti alırken zamanı yeniler). */
function content(d: Record<string, unknown> | null | undefined): Record<string, unknown> {
  const { dateModified: _d, ...rest } = shared(d ?? {}) ?? {};
  return rest;
}

/** Tabansız ilk karşılaşmada çakışan alanlarda geçici değer: daha yeni düzenlenen tarafınki. */
function preferNewer(value: Record<string, unknown>, conflicts: Omit<Conflict, "uid">[], localNewer: boolean): void {
  for (const c of conflicts) {
    if (c.kind !== "alan") continue;
    const v = localNewer ? c.local : c.remote;
    c.chosen = v;
    const m = /^fields\.(.+)$/.exec(c.path);
    if (m) {
      const f = { ...((value.fields as Record<string, unknown>) ?? {}) };
      if (v === undefined) delete f[m[1]!];
      else f[m[1]!] = v;
      value.fields = f;
    } else if (!/[.[]/.test(c.path)) {
      if (v === undefined) delete value[c.path];
      else value[c.path] = v;
    }
  }
}

const editedAt = (d: Record<string, unknown> | null | undefined) => String(d?.localEdit ?? d?.dateModified ?? "");

export function receiveFromWord(lib: LibraryService, text: string): WordReceiveReport {
  if (!isBackup(text)) throw new Error("Word'deki Künye'den alınmış tam yedek bekleniyor (Aktar → Tam yedek).");
  const b = parseBackup(text);
  const store = lib.store;
  const report: WordReceiveReport = { received: b.items.length, added: 0, updated: 0, unchanged: 0, conflicts: 0, trashed: 0, collections: 0, searches: 0, skipped: b.skipped, backup: lib.autoBackup(), exported: b.exported };
  const at = now();
  const writes: Envelope[] = [];
  const bases: Envelope[] = [];
  const conflicts: Conflict[] = [];
  const env = (uid: string, key: string, data: Record<string, unknown>): Envelope => ({ uid, kind: "item", key, schema: SCHEMA, data, changedAt: at, changedBy: store.replicaId });

  for (const remote of b.items) {
    const r = remote as unknown as Record<string, unknown>;
    const local = store.byKey("item", remote.key);
    if (!local?.data) {
      const e = env(newUid(), remote.key, r);
      writes.push(e);
      bases.push(e);
      report.added++;
      continue;
    }
    bases.push(env(local.uid, local.key, r));
    if (same(content(local.data), content(r))) {
      report.unchanged++;
      continue;
    }
    const base = store.base(WORD_PEER, local.uid);
    const m = mergeData(base?.data ?? null, local.data, r);
    const value = m.value as Record<string, unknown>;
    if (!base) preferNewer(value, m.conflicts, editedAt(local.data) >= editedAt(r));
    for (const c of m.conflicts) conflicts.push({ ...c, uid: local.uid });
    if (!same(content(value), content(local.data))) {
      writes.push(env(local.uid, local.key, value));
      report.updated++;
    } else report.unchanged++;
  }

  // Word'de kalıcı silinenler: daha önce eşitlenmiş ve masaüstünde o zamandan beri değişmemişse çöpe.
  const incoming = new Set(b.items.map((i) => i.key));
  for (const key of Object.keys(b.extra?.tombstones ?? {})) {
    if (incoming.has(key)) continue;
    const local = store.byKey("item", key);
    if (!local?.data || (local.data as unknown as Item).deleted) continue;
    const base = store.base(WORD_PEER, local.uid);
    if (!base) continue; // Word bu kaydı hiç görmedi: masaüstüne ait, dokunulmaz.
    if (same(content(local.data), content(base.data))) {
      writes.push(env(local.uid, key, { ...local.data, deleted: true, dateModified: at }));
      report.trashed++;
    } else conflicts.push({ uid: local.uid, kind: "silme-duzenleme", path: key, local: local.data, remote: null, chosen: local.data });
  }

  store.applyMerged(writes);
  store.setBase(WORD_PEER, bases);
  if (conflicts.length) store.addConflicts(conflicts);
  report.conflicts = conflicts.length;

  const haveColl = new Set(lib.collections().map((c) => c.key));
  const newColls = b.collections.filter((c) => !haveColl.has(c.key));
  store.putMany(newColls.map((c) => ({ kind: "collection" as const, key: c.key, data: c as unknown as Record<string, unknown> })));
  report.collections = newColls.length;
  const haveSearch = new Set(lib.searches().map((s) => s.key));
  const newSearches = ((b.extra?.searches ?? []) as SavedSearch[]).filter((s) => s && typeof s.key === "string" && Array.isArray(s.conditions) && !haveSearch.has(s.key));
  store.putMany(newSearches.map((s) => ({ kind: "search" as const, key: s.key, data: s as unknown as Record<string, unknown> })));
  report.searches = newSearches.length;

  // Şahıslarım'daki kaynaklı ekler (mezhep, disiplin, kurum, yer …) Word'ün malıdır: masaüstünde
  // birleştirilmez, yalnız Atlas'ta okunmak üzere Word'deki son hâliyle saklanır.
  if (b.extra && "personAdditions" in b.extra) store.setMeta(WORD_ADDITIONS, JSON.stringify(parseAdditions(b.extra.personAdditions)));
  store.setMeta("word_exported", b.exported);
  store.setMeta("word_received_at", at);
  return report;
}

/** Word'e verilecek paket: Word'deki hâlinden farklı kayıtlar, eklentinin okuduğu yedek biçiminde. */
export function packageForWord(lib: LibraryService): WordSendResult {
  const store = lib.store;
  const exported = store.meta("word_exported");
  if (!exported) throw new Error("Önce Word'deki kütüphaneyi alın (Word'den al): Word'deki kayıtlar bilinmeden paket hazırlanmaz.");
  const items: Item[] = [];
  for (const { item } of lib.iterateItems(true)) {
    const e = store.byKey("item", item.key)!;
    const base = store.base(WORD_PEER, e.uid);
    if (base && same(content(e.data), content(base.data))) continue;
    const out = shared(e.data) as unknown as Item;
    items.push({ ...out, dateModified: exported });
  }
  const colls: Collection[] = lib.collections();
  const extra: BackupExtra = { searches: lib.searches() };
  return { text: backup(items, colls, extra), items: items.length, collections: colls.length };
}

/** Açık çakışmalar, kaydın anahtarı ve başlığıyla. */
export function conflictList(lib: LibraryService): (Conflict & { id: number; at: string; key: string; title: string; authority: boolean; current?: unknown })[] {
  return lib.store.conflictRows().map((c) => {
    const e = lib.store.get(c.uid);
    const it = e?.data as unknown as Item | undefined;
    const authority = e?.kind === "person" || e?.kind === "work";
    const title = e?.kind === "person" && e.data ? displayName(e.data as unknown as PersonRecord)
      : e?.kind === "work" ? String(e.data?.title ?? "") : String(it?.fields?.title ?? "");
    const stale = authority && stable(e.data) !== stable(c.chosen);
    return { ...c, key: e?.key ?? "", title, authority, ...(stale ? { current: e.data } : {}) };
  });
}

/** Çakışmayı çözer: seçilen değer kayda yazılır (alan çakışmasında), çakışma kapanır. */
export function resolveConflict(lib: LibraryService, id: number, take: "local" | "remote" | "chosen"): void {
  const c = lib.store.conflictRows().find((x) => x.id === id);
  if (!c) return;
  const e = lib.store.get(c.uid);
  if (e?.kind === "person" || e?.kind === "work") {
    if (c.path !== "") throw new Error("Bu çakışma otorite kaydının tamamını içermiyor.");
    if (take !== "chosen") {
      const value = c[take];
      if (stable(e.data) !== stable(c.chosen) && stable(e.data) !== stable(value)) {
        throw new Error("Kayıt yeniden değişmiş. Güncel kaydı denetleyin.");
      }
      if (value === null) lib.store.purge(c.uid);
      else lib.store.put(e.kind, e.key, value as Record<string, unknown>, e.uid);
    }
  } else if (c.kind === "alan" && e?.data) {
    const v = take === "local" ? c.local : take === "remote" ? c.remote : c.chosen;
    const data = { ...e.data } as Record<string, unknown>;
    const m = /^fields\.(.+)$/.exec(c.path);
    if (m) {
      const f = { ...(data.fields as Record<string, unknown>) };
      if (v === undefined || v === null) delete f[m[1]!];
      else f[m[1]!] = v;
      data.fields = f;
    } else if (!/[.[]/.test(c.path)) {
      if (v === undefined || v === null) delete data[c.path];
      else data[c.path] = v;
    }
    data.dateModified = now();
    data.localEdit = data.dateModified;
    lib.store.put("item", e.key, data, e.uid);
  } else if (c.kind === "silme-duzenleme" && take === "remote" && e?.data) {
    // Word'deki silme kabul edilir: kayıt çöpe (kalıcı silinmez).
    lib.trash([e.key]);
  }
  lib.store.resolveConflict(id);
}
