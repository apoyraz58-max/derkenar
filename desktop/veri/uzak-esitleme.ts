/**
 * Ağ üzerinden eşitleme protokolü (PROTOTİP, ADR-0004). Yıldız düzeni: masaüstü uygulaması
 * merkezdir, her Word kopyası (Windows, Mac, Word Online) bir uçtur.
 *
 * Tabanları yalnız merkez tutar; iki tarafın tabanı tanım gereği aynıdır. Böylece eklentinin
 * IndexedDB'si ikinci bir kütüphane kopyası taşımaz. Tur üç adımdır:
 *
 *  1. uç → merkez  `baslat`:   ucun son onaydan beri değişen kayıtları.
 *     merkez → uç  yanıt:      merkezin uca göre değişenlerinin uid ve anahtarları (veri değil).
 *  2. uç → merkez  `tamamla`:  merkezin sorduğu uid'lerin ve anahtarların uçtaki hâli.
 *     merkez → uç  yanıt:      uca yazılacak birleşik kayıtlar, çakışmalar, oturum kimliği.
 *  3. uç kayıtları tek işlemde yazar, sonra `onay` gönderir; merkez taban ve imleçleri ancak
 *     o zaman işler. Onay gelmezse sonraki tur aynı sonucu yeniden üretir.
 */
import { type Conflict, type Envelope, type Kind, type SyncReport, type SyncStore, PROTOCOL, syncPair } from "./esitleme.js";

export interface StartRequest {
  protocol: number;
  replicaId: string;
  /** Ucun yerel sırası (tur sonunda imleç olur). */
  seq: number;
  changes: Envelope[];
}
export interface StartResponse {
  protocol: number;
  hubId: string;
  /** Merkezde değişmiş, ucun hâlini bilmek istediği kayıtlar. */
  need: string[];
  /** Merkezde değişmiş kayıtların anahtarları: uçta aynı anahtarı taşıyan başka kayıt var mı? */
  keys: { kind: Kind; key: string }[];
}
export interface FinishRequest {
  replicaId: string;
  /** `need` listesindekilerin uçtaki hâli (yoksa hiç gönderilmez). */
  records: Envelope[];
  /** `keys` listesindeki anahtarların uçtaki sahipleri. */
  keyOwners: Envelope[];
}
export interface FinishResponse {
  session: string;
  toClient: Envelope[];
  conflicts: Conflict[];
  rekeyed: SyncReport["rekeyed"];
  aliases: { kind: Kind; key: string; uid: string }[];
  /** KI-107 karantinası; eski merkezler göndermez. */
  blocked?: SyncReport["blocked"];
}

/** Uç tarafının ihtiyaç duyduğu: SyncStore'un taban tutmayan alt kümesi. */
export type SpokeStore = Pick<SyncStore, "replicaId" | "seq" | "changedSince" | "get" | "byKey" | "applyMerged" | "addConflicts" | "addKeyAlias"> & {
  hubCursor(hub: string): number;
  setHubCursor(hub: string, seq: number): void;
};

/** Merkez: kalıcı depo + onay bekleyen oturumlar. */
export class Hub {
  private pending = new Map<string, { replicaId: string; start: StartRequest; bases: Envelope[]; cursor: { sent: number; received: number } }>();
  private starts = new Map<string, { req: StartRequest; kinds?: readonly Kind[] }>();
  constructor(readonly store: SyncStore, private freshKey: () => string, private newSession: () => string) {}

  /** `kinds`: ucun görebileceği kayıt türleri (veri kapsamı); verilmezse hepsi. */
  start(req: StartRequest, kinds?: readonly Kind[]): StartResponse {
    if (req.protocol !== PROTOCOL) throw new Error(`Eşitleme protokolü ${req.protocol}; merkez ${PROTOCOL} konuşuyor.`);
    const ok = (e: Envelope) => !kinds || kinds.includes(e.kind);
    req = { ...req, changes: req.changes.filter(ok) };
    this.starts.set(req.replicaId, { req, kinds });
    const since = this.store.cursor(req.replicaId).sent;
    const mine = this.store.changedSince(since).filter(ok);
    const theirs = new Set(req.changes.map((e) => e.uid));
    return {
      protocol: PROTOCOL,
      hubId: this.store.replicaId,
      need: mine.filter((e) => !theirs.has(e.uid)).map((e) => e.uid),
      keys: mine.filter((e) => e.data !== null).map((e) => ({ kind: e.kind, key: e.key })),
    };
  }

  finish(req: FinishRequest): FinishResponse {
    const begun = this.starts.get(req.replicaId);
    if (!begun) throw new Error("Önce baslat.");
    this.starts.delete(req.replicaId);
    const start = begun.req;
    const ok = (e: Envelope) => !begun.kinds || begun.kinds.includes(e.kind);
    req = { ...req, records: req.records.filter(ok), keyOwners: req.keyOwners.filter(ok) };
    const known = new Map<string, Envelope>();
    for (const e of [...req.records, ...start.changes]) known.set(e.uid, e);
    const owners = new Map(req.keyOwners.map((e) => [`${e.kind}\u0000${e.key}`, e] as const));
    const toClient: Envelope[] = [];
    const aliases: FinishResponse["aliases"] = [];
    const store = this.store;
    let bases: Envelope[] = [];
    let cursor = this.store.cursor(req.replicaId);
    // Ucun vekili: verisi istekten, tabanı merkezden gelir; yazdıkları yanıtta uca gider.
    const proxy: SyncStore = {
      replicaId: req.replicaId,
      seq: () => start.seq,
      changedSince: () => start.changes,
      get: (uid) => known.get(uid),
      byKey: (kind, key) => {
        const o = owners.get(`${kind}\u0000${key}`);
        if (o) return o;
        for (const e of known.values()) if (e.kind === kind && e.key === key && e.data !== null) return e;
        return undefined;
      },
      applyMerged: (rs) => { toClient.push(...rs); },
      base: (_peer, uid) => store.base(req.replicaId, uid),
      setBase: () => {},
      cursor: () => ({ sent: start.seq, received: 0 }),
      setCursor: () => {},
      addConflicts: () => {},
      addKeyAlias: (kind, key, uid) => { aliases.push({ kind, key, uid }); },
    };
    // Merkezin taban/imleç yazımı onaya kadar bekletilir (sarmalayıcı; depo nesnesi değişmez).
    const deferred: SyncStore = {
      authorityOwners: (rs) => store.authorityOwners?.(rs) ?? new Map(),
      replicaId: store.replicaId,
      seq: () => store.seq(),
      changedSince: (n) => store.changedSince(n).filter(ok),
      get: (uid) => store.get(uid),
      byKey: (k, key) => store.byKey(k, key),
      applyMerged: (rs, cs) => store.applyMerged(rs, cs),
      base: (peer, uid) => store.base(peer, uid),
      setBase: (_peer, rs) => { bases = rs; },
      cursor: (peer) => store.cursor(peer),
      setCursor: (_peer, c) => { cursor = c; },
      addConflicts: (cs) => store.addConflicts(cs),
      addKeyAlias: (k, key, uid) => store.addKeyAlias(k, key, uid),
    };
    // syncPair imleçleri karşı taraftan okur: merkezin "sent" imleci uca göre tutulur.
    const report = syncPair(proxy, deferred, { freshKey: this.freshKey });
    const session = this.newSession();
    this.pending.set(session, { replicaId: req.replicaId, start, bases, cursor });
    return { session, toClient, conflicts: report.conflicts, rekeyed: report.rekeyed, aliases, blocked: report.blocked };
  }

  /**
   * Uç yazımı bitirdi. `skipped`: uçta tur sırasında yeniden değiştiği için uygulanmayan kayıtlar;
   * onların tabanı eski kalır ki sonraki tur merkezdeki değişikliği geri almasın.
   */
  ack(session: string, skipped: readonly string[] = []): void {
    const p = this.pending.get(session);
    if (!p) throw new Error("Bilinmeyen ya da süresi geçmiş eşitleme oturumu.");
    this.pending.delete(session);
    const skip = new Set(skipped);
    this.store.setBase(p.replicaId, p.bases.filter((e) => !skip.has(e.uid)));
    // Yanıt ve onay arasındaki düzenleme (ör. çakışma kararı) sonraki turda gönderilmeli.
    this.store.setCursor(p.replicaId, p.cursor);
  }
}

/** Aktarım: yerel API'de HTTP, testte doğrudan çağrı, dosya paketinde iki dosya. */
export interface HubTransport {
  start(req: StartRequest): Promise<StartResponse>;
  finish(req: FinishRequest): Promise<FinishResponse>;
  ack(session: string, skipped: readonly string[]): Promise<void>;
}

/** Uç tarafı: bir eşitleme turunu yürütür. */
export async function syncWithHub(spoke: SpokeStore, hub: HubTransport, hubId: string): Promise<FinishResponse & { sent: number }> {
  const since = spoke.hubCursor(hubId);
  const changes = spoke.changedSince(since);
  const seqAtStart = spoke.seq();
  const s = await hub.start({ protocol: PROTOCOL, replicaId: spoke.replicaId, seq: seqAtStart, changes });
  const records = s.need.map((uid) => spoke.get(uid)).filter((e): e is Envelope => !!e);
  const keyOwners = s.keys.map((k) => spoke.byKey(k.kind, k.key)).filter((e): e is Envelope => !!e);
  const f = await hub.finish({ replicaId: spoke.replicaId, records, keyOwners });
  // Tur sırasında uçta yeni değişiklik olduysa (kullanıcı yazmaya devam etti) onların üzerine
  // yazılmaz: o kayıtlar bu turda uygulanmaz, sonraki turda birleştirilir.
  const touched = new Set(spoke.changedSince(seqAtStart).map((e) => e.uid));
  const skipped = f.toClient.filter((e) => touched.has(e.uid)).map((e) => e.uid);
  spoke.applyMerged(f.toClient.filter((e) => !touched.has(e.uid)), f.conflicts.filter((c) => !touched.has(c.uid)));
  for (const a of f.aliases) spoke.addKeyAlias(a.kind, a.key, a.uid);
  await hub.ack(f.session, skipped);
  // İmleç: uygulanan yazımlar ucun kendi sırasını artırır; onlar merkezden geldiği için
  // yeniden gönderilmesine gerek yok. Tur sırasında dokunulan kayıtlar için imleç başlangıçta kalır.
  // Karantinadaki (KI-107) kayıtlar varsa imleç yerinde kalır: kayıtlar sonraki turda yeniden gider.
  spoke.setHubCursor(hubId, f.blocked?.length ? since : touched.size ? seqAtStart : spoke.seq());
  return { ...f, sent: changes.length };
}
