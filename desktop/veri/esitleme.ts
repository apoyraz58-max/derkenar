/**
 * Eşitleme çekirdeği (PROTOTİP, ADR-0004): Word eklentisinin IndexedDB kütüphanesi ile masaüstü
 * veri tabanı arasında kayıt düzeyinde, aktarım yolundan bağımsız eşitleme.
 *
 * Platformdan bağımsızdır (yalnız `crypto.getRandomValues`): eklentide, Electron'da ve Tauri
 * web görünümünde aynı kod çalışır. Saat güvenilmez sayılır; karar saatle değil, iki tarafın
 * son anlaştığı sürüme (taban) göre üç yönlü birleştirmeyle verilir:
 *
 *  - Yalnız bir tarafta değişen alan otomatik alınır.
 *  - İki tarafta aynı değere getirilen alan çakışma değildir.
 *  - İki tarafta farklı değere getirilen alan çakışmadır: değer sessizce kaybolmaz. Birleşik
 *    kayda belirlenimci bir geçici değer yazılır, iki değer de çakışma kaydında saklanır ve
 *    kullanıcıya sorulur.
 *  - Etiket, koleksiyon ve ilişki listeleri küme olarak birleştirilir (ekleme/çıkarma ayrı ayrı).
 *  - Silme (mezar taşı) ile düzenleme çakışırsa kayıt korunur ve sorulur.
 */

/** Eşitlenen kayıt türleri. "item" bugünkü kütüphane kaydıdır; "document" (PDF belgesi: baskı, cilt,
 * sayfa eşlemesi), "annotation" (işaret) ve "fis" Adım 9'da; şahıs ve eser otoritesi Adım 11'de. */
export type Kind = "item" | "collection" | "search" | "person" | "work" | "fis" | "setting" | "document" | "annotation";

/** Eşitleme protokolünün ve mantıksal veri şemasının sürümü. */
export const PROTOCOL = 1;
export const SCHEMA = 1;

/** Aktarımda ve iki depoda aynı biçimde tutulan kayıt zarfı. */
export interface Envelope {
  /** Kalıcı küresel kimlik (UUIDv7). Hiç değişmez, iki kayıt aynı uid'i taşımaz. */
  uid: string;
  kind: Kind;
  /** Belgelerde ve dış kütüphane uyumunda kullanılan 8 karakterlik anahtar (değişebilir: çakışma). */
  key: string;
  /** Kaydı yazan mantıksal şema sürümü. */
  schema: number;
  /** null: kalıcı olarak silindi (mezar taşı). */
  data: Record<string, unknown> | null;
  /** Bilgi amaçlı: son değişiklik zamanı ve onu yapan kopya. Karar için kullanılmaz. */
  changedAt: string;
  changedBy: string;
}

export type ConflictKind = "alan" | "silme-duzenleme" | "anahtar";

export interface Conflict {
  uid: string;
  kind: ConflictKind;
  /** "fields.title" gibi alan yolu; anahtar çakışmasında eski anahtar. */
  path: string;
  local: unknown;
  remote: unknown;
  /** Birleşik kayda geçici olarak yazılan değer. */
  chosen: unknown;
}

// ------------------------------------------------------------------ kimlik

const HEX = (b: number) => b.toString(16).padStart(2, "0");

/** RFC 9562 UUIDv7: 48 bit milisaniye + 74 bit rastgele. Zamana göre sıralanır, çakışma ihtimali ihmal edilir. */
export function newUid(nowMs = Date.now()): string {
  const r = crypto.getRandomValues(new Uint8Array(16));
  let t = nowMs;
  for (let i = 5; i >= 0; i--) {
    r[i] = t % 256;
    t = Math.floor(t / 256);
  }
  r[6] = (r[6]! & 0x0f) | 0x70;
  r[8] = (r[8]! & 0x3f) | 0x80;
  const h = Array.from(r, HEX).join("");
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

export const isUid = (s: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(s);

// ------------------------------------------------------------------ yardımcılar

/** Anahtar sırası gözetmeyen kararlı JSON: eşitlik ve belirlenimci seçim için. */
export function stable(v: unknown): string {
  if (v === undefined) return "undefined";
  if (v === null || typeof v !== "object") return JSON.stringify(v);
  if (Array.isArray(v)) return "[" + v.map(stable).join(",") + "]";
  const o = v as Record<string, unknown>;
  return "{" + Object.keys(o).filter((k) => o[k] !== undefined).sort().map((k) => JSON.stringify(k) + ":" + stable(o[k])).join(",") + "}";
}

const same = (a: unknown, b: unknown) => stable(a) === stable(b);

/** Her kopyanın yalnız kendinde tuttuğu alanlar: eşitlenmez (dış kütüphane eşitleme durumu). */
const LOCAL_ONLY = new Set(["dirty", "version", "localEdit"]);
/** Küme gibi birleştirilen listeler ve öğe kimliği. */
const SETS: Record<string, (x: unknown) => string> = {
  tags: (x) => String((x as { tag?: string }).tag ?? stable(x)),
  collections: (x) => String(x),
  relations: (x) => String(x),
};
/** Anahtarlı öğe listeleri: öğe başına birleştirilir. */
const KEYED = new Set(["notes", "attachments"]);
/** Alt alanları tek tek birleştirilen nesneler. */
const MAPS = new Set(["fields"]);

interface MergeOut {
  value: unknown;
  conflicts: Omit<Conflict, "uid">[];
}

/** Çakışmada geçici değer: belirlenimci, iki tarafta aynı sonucu verir (kararlı JSON'u büyük olan). */
function tieBreak(a: unknown, b: unknown): unknown {
  return stable(a) >= stable(b) ? a : b;
}

function mergeScalar(path: string, base: unknown, a: unknown, b: unknown): MergeOut {
  if (same(a, b)) return { value: a, conflicts: [] };
  if (same(a, base)) return { value: b, conflicts: [] };
  if (same(b, base)) return { value: a, conflicts: [] };
  const chosen = tieBreak(a, b);
  return { value: chosen, conflicts: [{ kind: "alan", path, local: a, remote: b, chosen }] };
}

function mergeSet(base: unknown, a: unknown, b: unknown, id: (x: unknown) => string): unknown[] {
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  const byId = (v: unknown) => new Map(arr(v).map((x) => [id(x), x] as const));
  const B = byId(base), A = byId(a), C = byId(b);
  const out = new Map<string, unknown>();
  // Bir tarafın tabanda bulunup sildiği öğe çıkar; tabanda olmayan eklenen öğe girer.
  for (const [k, v] of A) if (B.has(k) ? C.has(k) : true) out.set(k, v);
  for (const [k, v] of C) if (!out.has(k) && (B.has(k) ? A.has(k) : true)) out.set(k, v);
  // Sıra: önce yerel sıra, sonra uzaktan gelen yeniler (iki tarafta aynı sonuç için kimliğe göre).
  const order = [...arr(a).map(id), ...[...C.keys()].filter((k) => !A.has(k)).sort()];
  return order.filter((k) => out.has(k)).map((k) => out.get(k));
}

function mergeKeyed(path: string, base: unknown, a: unknown, b: unknown): MergeOut {
  const key = (x: unknown) => String((x as { key?: string }).key ?? stable(x));
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);
  const byId = (v: unknown) => new Map(arr(v).map((x) => [key(x), x] as const));
  const B = byId(base), A = byId(a), C = byId(b);
  const conflicts: MergeOut["conflicts"] = [];
  const keys = [...new Set([...A.keys(), ...C.keys(), ...B.keys()])];
  const out: unknown[] = [];
  for (const k of keys) {
    const inA = A.has(k), inC = C.has(k), inB = B.has(k);
    if (inA && inC) {
      const m = mergeScalar(`${path}[${k}]`, B.get(k), A.get(k), C.get(k));
      conflicts.push(...m.conflicts);
      out.push(m.value);
    } else if (inA || inC) {
      const v = inA ? A.get(k) : C.get(k);
      if (!inB) out.push(v); // yeni öğe
      else if (!same(v, B.get(k))) {
        // Bir tarafta silinmiş, öteki tarafta değiştirilmiş: öğe korunur, sorulur.
        conflicts.push({ kind: "silme-duzenleme", path: `${path}[${k}]`, local: inA ? v : null, remote: inC ? v : null, chosen: v });
        out.push(v);
      } // değişmeden silinmiş: çıkar
    }
  }
  const order = (x: unknown) => { const i = arr(a).findIndex((y) => key(y) === key(x)); return i < 0 ? Number.MAX_SAFE_INTEGER : i; };
  out.sort((x, y) => order(x) - order(y) || (key(x) < key(y) ? -1 : key(x) > key(y) ? 1 : 0));
  return { value: out, conflicts };
}

/** Verinin eşitlenen kısmı: kopyaya özgü alanlar çıkarılır. */
export function shared(data: Record<string, unknown> | null): Record<string, unknown> | null {
  if (!data) return data;
  return Object.fromEntries(Object.entries(data).filter(([k]) => !LOCAL_ONLY.has(k)));
}

/** Birleşik kaydı bir kopyaya yazılacak hâle getirir: o kopyanın kendine özgü alanları korunur. */
function forTarget(e: Envelope, current: Envelope | undefined): Envelope {
  if (e.data === null) return e;
  const own = current?.data ? Object.fromEntries(Object.entries(current.data).filter(([k]) => LOCAL_ONLY.has(k))) : {};
  return { ...e, data: { ...shared(e.data), ...own } };
}

function obj(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

/** İki verinin (null değil) tabana göre üç yönlü birleşimi. Yerel-only alanlar yerelden alınır. */
export function mergeData(base: Record<string, unknown> | null, a: Record<string, unknown>, b: Record<string, unknown>): MergeOut {
  const B = obj(base);
  const conflicts: MergeOut["conflicts"] = [];
  const out: Record<string, unknown> = {};
  const keys = [...new Set([...Object.keys(a), ...Object.keys(b), ...Object.keys(B)])].sort();
  for (const k of keys) {
    if (LOCAL_ONLY.has(k)) {
      if (a[k] !== undefined) out[k] = a[k];
      continue;
    }
    let m: MergeOut;
    if (k === "dateModified") m = { value: [a[k], b[k]].filter((x) => typeof x === "string").sort().pop(), conflicts: [] };
    else if (k === "dateAdded") m = { value: [a[k], b[k]].filter((x) => typeof x === "string").sort()[0], conflicts: [] };
    else if (SETS[k]) m = { value: mergeSet(B[k], a[k], b[k], SETS[k]!), conflicts: [] };
    else if (KEYED.has(k)) m = mergeKeyed(k, B[k], a[k], b[k]);
    else if (MAPS.has(k)) {
      const sub: Record<string, unknown> = {};
      const sa = obj(a[k]), sb = obj(b[k]), sB = obj(B[k]);
      const cs: MergeOut["conflicts"] = [];
      for (const f of [...new Set([...Object.keys(sa), ...Object.keys(sb), ...Object.keys(sB)])].sort()) {
        const r = mergeScalar(`${k}.${f}`, sB[f], sa[f], sb[f]);
        cs.push(...r.conflicts);
        if (r.value !== undefined) sub[f] = r.value;
      }
      m = { value: sub, conflicts: cs };
    } else m = mergeScalar(k, B[k], a[k], b[k]);
    conflicts.push(...m.conflicts);
    if (m.value !== undefined) out[k] = m.value;
  }
  return { value: out, conflicts };
}

/**
 * Bir kaydın yerel, uzak ve taban hâllerinden birleşik hâli. `undefined`: kayıt o tarafta hiç yok.
 * Dönüş `undefined` ise kayıt iki tarafta da yok sayılır (yalnız ikisi de yoksa).
 */
export function mergeEnvelope(base: Envelope | undefined, local: Envelope | undefined, remote: Envelope | undefined): { result: Envelope | undefined; conflicts: Conflict[] } {
  if (!local) return { result: remote, conflicts: [] };
  if (!remote) return { result: local, conflicts: [] };
  if (local.kind !== remote.kind || local.uid !== remote.uid) throw new Error("Eşitleme zarfı uyuşmuyor.");
  const authority = local.kind === "person" || local.kind === "work";
  if (authority && (local.key !== remote.key || (local.data?.id && remote.data?.id && local.data.id !== remote.data.id))) {
    throw new Error("Otorite kaydının kimliği veya anahtarı değişmiş. İki kopyayı denetleyin.");
  }
  const uid = local.uid;
  const tag = (cs: MergeOut["conflicts"]) => cs.map((c) => ({ uid, ...c }));
  const changed = (e: Envelope) => !base || !same(shared(e.data), shared(base.data)) || e.key !== base.key;
  const newer = (x: Envelope, y: Envelope) => (x.changedAt > y.changedAt || (x.changedAt === y.changedAt && x.changedBy >= y.changedBy) ? x : y);
  const meta = { changedAt: newer(local, remote).changedAt, changedBy: newer(local, remote).changedBy, schema: Math.max(local.schema, remote.schema) };

  // Mezar taşları
  if (local.data === null || remote.data === null) {
    if (local.data === null && remote.data === null) return { result: { ...local, ...meta }, conflicts: [] };
    const live = local.data === null ? remote : local;
    // Silinen tarafın tabanından sonra öteki taraf değiştirmediyse silme geçerli.
    if (base && same(shared(live.data), shared(base.data))) return { result: local.data === null ? local : remote, conflicts: [] };
    return {
      result: { ...live, ...meta, data: live.data },
      conflicts: [{ uid, kind: "silme-duzenleme", path: "", local: local.data, remote: remote.data, chosen: live.data }],
    };
  }

  if (!changed(remote)) return { result: local, conflicts: [] };
  if (!changed(local)) return { result: remote, conflicts: [] };
  if (authority) {
    // Kaynaklı iddialar ve ilişkiler bölünmez. Özellikle eser ilişkileri, item'daki
    // metin kümesi değildir. İki farklı düzenlemede iki tam sürümü birlikte sakla.
    const m = mergeScalar("", base?.data, local.data, remote.data);
    return { result: { ...local, ...meta, data: m.value as Record<string, unknown> }, conflicts: tag(m.conflicts) };
  }
  const m = mergeData(base?.data ?? null, local.data, remote.data);
  const key = mergeScalar("key", base?.key, local.key, remote.key);
  return { result: { ...local, ...meta, key: key.value as string, data: m.value as Record<string, unknown> }, conflicts: [...tag(m.conflicts), ...tag(key.conflicts)] };
}

// ------------------------------------------------------------------ kopya ve oturum

/** Bir depo (IndexedDB ya da SQLite) eşitleme için bu kadarını sağlar. */
export interface SyncStore {
  authorityOwners?(records: readonly Envelope[]): ReadonlyMap<string, string>;
  readonly replicaId: string;
  /** Yerel değişiklik sırası: her yazımda artar. */
  seq(): number;
  /** `since`'ten sonra değişen kayıtlar (mezar taşları dahil). */
  changedSince(since: number): Envelope[];
  get(uid: string): Envelope | undefined;
  /** Anahtardan kayıt (canlı kayıtlar). */
  byKey(kind: Kind, key: string): Envelope | undefined;
  /** Uzak birleşimden gelen kayıtları tek işlemde yazar; seq artar. */
  applyMerged(records: Envelope[], conflicts?: Conflict[]): void;
  /** Bu kopyanın `peer` ile son anlaştığı taban. */
  base(peer: string, uid: string): Envelope | undefined;
  setBase(peer: string, records: Envelope[]): void;
  cursor(peer: string): { sent: number; received: number };
  setCursor(peer: string, c: { sent: number; received: number }): void;
  addConflicts(conflicts: Conflict[]): void;
  /** Anahtar değişikliğini izlemek için: eski anahtar → uid. */
  addKeyAlias(kind: Kind, oldKey: string, uid: string): void;
}

export interface SyncReport {
  sentChanges: number;
  receivedChanges: number;
  written: { a: number; b: number };
  conflicts: Conflict[];
  rekeyed: { uid: string; from: string; to: string }[];
  /**
   * KI-107: aynı Künye ID'yi taşıyan ayrı zarflar. Bu turda hiçbir tarafa yazılmaz, birleştirilmez;
   * öteki kayıtlar eşitlenir. İmleçler ilerlemez, bu yüzden kayıtlar sonraki turda yeniden gelir.
   */
  blocked: { id: string; uids: string[] }[];
}

export class SchemaError extends Error {}

/**
 * Anahtar çakışması: iki kopyada bağımsız oluşturulmuş farklı kayıtlar (farklı uid) aynı anahtarı
 * taşıyor. uid'i büyük olan (yani sonra oluşturulan) yeni anahtar alır; eski anahtar takma ad olarak
 * kalır, kullanıcıya bildirilir.
 */
function resolveKeyCollisions(merged: Map<string, Envelope>, a: SyncStore, b: SyncStore, freshKey: () => string, report: SyncReport): void {
  const taken = new Map<string, string>();
  const lookup = (e: Envelope) => {
    const k = `${e.kind}\u0000${e.key}`;
    const owners = [a.byKey(e.kind, e.key), b.byKey(e.kind, e.key)].filter((x): x is Envelope => !!x && x.uid !== e.uid && x.data !== null);
    return { k, owners };
  };
  for (const e of [...merged.values()].sort((x, y) => (x.uid < y.uid ? -1 : 1))) {
    if (e.data === null) continue;
    const { k, owners } = lookup(e);
    const owner = taken.get(k) ?? owners.map((o) => o.uid).sort()[0];
    if (owner === undefined || owner === e.uid) {
      taken.set(k, e.uid);
      continue;
    }
    if (e.kind === "person" || e.kind === "work") {
      throw new Error("Otorite anahtarı iki farklı kayda ait. Bağlar değiştirilmeden eşitleme durduruldu.");
    }
    if (owner < e.uid) {
      const from = e.key;
      let to = freshKey();
      while (a.byKey(e.kind, to) || b.byKey(e.kind, to)) to = freshKey();
      e.key = to;
      if (e.data && "key" in e.data) e.data = { ...e.data, key: to };
      taken.set(`${e.kind}\u0000${to}`, e.uid);
      report.rekeyed.push({ uid: e.uid, from, to });
      report.conflicts.push({ uid: e.uid, kind: "anahtar", path: from, local: from, remote: to, chosen: to });
      a.addKeyAlias(e.kind, from, e.uid);
      b.addKeyAlias(e.kind, from, e.uid);
    } else taken.set(k, e.uid);
  }
}

/**
 * İki kopya arasında bir eşitleme turu. Aktarım (yerel API, dosya paketi) bu fonksiyonun iki
 * yarısını taşır; burada süreç içi çalıştırılır. Tur yarıda kesilirse tabanlar ve imleçler
 * güncellenmez, sonraki tur aynı sonucu yeniden üretir (eşgüçlü).
 */
export function syncPair(a: SyncStore, b: SyncStore, opts: { freshKey: () => string; maxSchema?: number; failAfterApplyA?: boolean } = { freshKey: () => "" }): SyncReport {
  const maxSchema = opts.maxSchema ?? SCHEMA;
  const ca = a.cursor(b.replicaId);
  const cb = b.cursor(a.replicaId);
  const fromA = a.changedSince(ca.sent);
  const fromB = b.changedSince(cb.sent);
  for (const e of [...fromA, ...fromB]) {
    if (e.schema > maxSchema) throw new SchemaError(`Kayıt ${e.uid} şema ${e.schema}; bu sürüm en çok ${maxSchema} okur. Önce uygulamayı güncelleyin.`);
  }
  const uids = [...new Set([...fromA, ...fromB].map((e) => e.uid))];
  const report: SyncReport = { sentChanges: fromA.length, receivedChanges: fromB.length, written: { a: 0, b: 0 }, conflicts: [], rekeyed: [], blocked: [] };
  const merged = new Map<string, Envelope>();
  for (const uid of uids) {
    const baseA = a.base(b.replicaId, uid);
    const baseB = b.base(a.replicaId, uid);
    // İki tarafın tabanı aynı olmalı. Yarım kalmış bir turda farklı olabilir: eski taban seçilir
    // (eski tabana göre birleştirme fazladan çakışma çıkarabilir, değişiklik kaybettirmez).
    // Yalnız bir tarafta taban varsa (öteki kopya sıfırlanmış) taban yok sayılır.
    const base = baseA && baseB ? (same(baseA, baseB) || baseA.changedAt <= baseB.changedAt ? baseA : baseB) : undefined;
    const { result, conflicts } = mergeEnvelope(base, a.get(uid), b.get(uid));
    report.conflicts.push(...conflicts);
    if (result) merged.set(uid, { ...result });
  }
  // İki bağımsız zarf aynı KP/KE'yi taşıyabilir. İlk kopyaya veya anahtar
  // takma adlarına bile yazmadan, değişmeyen SQLite kayıtlarını da denetle.
  const incoming = [...merged.values()].filter((e) => (e.kind === "person" || e.kind === "work") && e.data?.id);
  // Çakışan zarflar karantinaya alınır: ne birleştirilir ne yazılır; eşitlemenin geri kalanı sürer.
  if (incoming.length) {
    const left = a.authorityOwners?.(incoming);
    const right = b.authorityOwners?.(incoming);
    const seen = new Map<string, string>();
    const clash = new Map<string, Set<string>>();
    for (const e of incoming) {
      const id = e.data!.id;
      if (typeof id !== "string") throw new Error("Geçersiz Künye ID.");
      const others = [left?.get(id), right?.get(id), seen.get(id)].filter((uid): uid is string => !!uid && uid !== e.uid);
      if (others.length) {
        const set = clash.get(id) ?? new Set<string>();
        for (const uid of [e.uid, ...others]) set.add(uid);
        clash.set(id, set);
      }
      seen.set(id, e.uid);
    }
    for (const [id, uids] of clash) {
      for (const uid of uids) merged.delete(uid);
      report.blocked.push({ id, uids: [...uids].sort() });
    }
  }
  resolveKeyCollisions(merged, a, b, opts.freshKey, report);
  const toA = [...merged.values()].map((e) => forTarget(e, a.get(e.uid))).filter((e) => !same(e, a.get(e.uid)));
  const toB = [...merged.values()].map((e) => forTarget(e, b.get(e.uid))).filter((e) => !same(e, b.get(e.uid)));
  // Otorite ekranında her kopya kendi değerini "yerel" görür. SQLite'ta geçici değer ve
  // karar bekleyen iki sürüm aynı işlemde yazılır (kesintide biri kaybolmaz).
  const forB = report.conflicts.map((c) => {
    const kind = merged.get(c.uid)?.kind;
    return kind === "person" || kind === "work" ? { ...c, local: c.remote, remote: c.local } : c;
  });
  a.applyMerged(toA, report.conflicts);
  report.written.a = toA.length;
  if (opts.failAfterApplyA) throw new Error("aktarım kesildi (deneme)");
  b.applyMerged(toB, forB);
  report.written.b = toB.length;
  const records = [...merged.values()].map((e) => ({ ...e, data: shared(e.data) }));
  a.setBase(b.replicaId, records);
  b.setBase(a.replicaId, records);
  // Karantinadaki kayıtlar kaybolmasın: imleç ilerlemez, sonraki turda yeniden karşılaştırılır.
  if (!report.blocked.length) {
    a.setCursor(b.replicaId, { sent: a.seq(), received: b.seq() });
    b.setCursor(a.replicaId, { sent: b.seq(), received: a.seq() });
  }
  return report;
}

// ------------------------------------------------------------------ bellek içi depo (test ve eklenti taklidi)

export class MemoryStore implements SyncStore {
  private recs = new Map<string, Envelope & { seq: number }>();
  private bases = new Map<string, Map<string, Envelope>>();
  private cursors = new Map<string, { sent: number; received: number }>();
  /** Canlı kayıtların anahtar dizini: kind + anahtar → uid. */
  private keys = new Map<string, string>();
  private counter = 0;
  readonly conflicts: Conflict[] = [];
  readonly aliases = new Map<string, string>();
  constructor(readonly replicaId: string, private clock: () => string = () => new Date().toISOString()) {}

  seq() { return this.counter; }
  changedSince(since: number) { return [...this.recs.values()].filter((r) => r.seq > since).map(({ seq, ...e }) => e); }
  get(uid: string) { const r = this.recs.get(uid); if (!r) return undefined; const { seq, ...e } = r; return e; }
  byKey(kind: Kind, key: string) { const uid = this.keys.get(`${kind}\u0000${key}`); return uid === undefined ? undefined : this.get(uid); }
  private store(e: Envelope) {
    const old = this.recs.get(e.uid);
    if (old && this.keys.get(`${old.kind}\u0000${old.key}`) === e.uid) this.keys.delete(`${old.kind}\u0000${old.key}`);
    this.recs.set(e.uid, { ...e, seq: ++this.counter });
    if (e.data !== null) this.keys.set(`${e.kind}\u0000${e.key}`, e.uid);
  }
  all() { return [...this.recs.values()].map(({ seq, ...e }) => e); }
  live() { return this.all().filter((e) => e.data !== null); }

  /** Yerel değişiklik (kullanıcı düzenlemesi). */
  put(kind: Kind, key: string, data: Record<string, unknown>, uid = this.byKey(kind, key)?.uid ?? newUid()): Envelope {
    const e: Envelope = { uid, kind, key, schema: SCHEMA, data, changedAt: this.clock(), changedBy: this.replicaId };
    this.store(e);
    return e;
  }
  /** Kalıcı silme: mezar taşı bırakır. */
  purge(uid: string) {
    const r = this.recs.get(uid);
    if (!r) return;
    const { seq, ...e } = r;
    this.store({ ...e, data: null, changedAt: this.clock(), changedBy: this.replicaId });
  }
  applyMerged(records: Envelope[], conflicts: Conflict[] = []) { for (const e of records) this.store(e); this.addConflicts(conflicts); }
  base(peer: string, uid: string) { return this.bases.get(peer)?.get(uid); }
  setBase(peer: string, records: Envelope[]) {
    const m = this.bases.get(peer) ?? new Map<string, Envelope>();
    for (const e of records) m.set(e.uid, e);
    this.bases.set(peer, m);
  }
  cursor(peer: string) { return this.cursors.get(peer) ?? { sent: 0, received: 0 }; }
  setCursor(peer: string, c: { sent: number; received: number }) { this.cursors.set(peer, c); }
  addConflicts(c: Conflict[]) { this.conflicts.push(...c); }
  addKeyAlias(kind: Kind, oldKey: string, uid: string) { this.aliases.set(`${kind}:${oldKey}`, uid); }
}
