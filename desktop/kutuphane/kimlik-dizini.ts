/**
 * Kütüphanenin kimlik dizini (DOI, ISBN, normalleştirilmiş başlık → kayıt): Connector'ın mükerrer
 * denetimi her istekte bütün kütüphaneyi JSON olarak taramasın diye. Bellekte durur, veri
 * tabanına bir şey yazmaz. İlk kullanımda bir kez kurulur, sonra yalnız `seq`'i son okumadan büyük
 * kayıtlar okunur (records_seq dizini); eşitleme, içe aktarma ya da düzenleme de böylece görülür.
 */
import { identityKeys, sameAs } from "../../src/core/library.js";
import type { Item } from "../../src/core/zotero.js";
import type { LibraryService } from "./servis.js";

export class IdentityIndex {
  private seq = -1;
  private byIdent = new Map<string, Set<string>>();
  private identsOf = new Map<string, string[]>();
  private keyOf = new Map<string, string>();

  constructor(private lib: LibraryService) {}

  private refresh(): void {
    const st = this.lib.store.db.prepare("SELECT uid, key, data, seq FROM records WHERE kind='item' AND seq>? ORDER BY seq");
    for (const r of (st as unknown as { iterate(s: number): Iterable<{ uid: string; key: string; data: string | null; seq: number }> }).iterate(this.seq)) {
      this.seq = Math.max(this.seq, r.seq);
      for (const k of this.identsOf.get(r.uid) ?? []) {
        const s = this.byIdent.get(k);
        s?.delete(r.uid);
        if (s && !s.size) this.byIdent.delete(k);
      }
      this.identsOf.delete(r.uid);
      this.keyOf.delete(r.uid);
      if (!r.data) continue;
      const item = JSON.parse(r.data) as Item;
      if (item.deleted) continue;
      const ids = identityKeys(item);
      if (!ids.length) continue;
      this.identsOf.set(r.uid, ids);
      this.keyOf.set(r.uid, r.key);
      for (const k of ids) {
        let s = this.byIdent.get(k);
        if (!s) this.byIdent.set(k, (s = new Set()));
        s.add(r.uid);
      }
    }
  }

  /** `probe` ile aynı eser olan kütüphane kaydı (kurallar `sameAs` ile aynı), yoksa null. */
  find(probe: Item): Item | null {
    this.refresh();
    const uids = new Set<string>();
    for (const k of identityKeys(probe)) for (const u of this.byIdent.get(k) ?? []) uids.add(u);
    if (!uids.size) return null;
    const items = [...uids].map((u) => this.lib.get(this.keyOf.get(u)!)).filter((i): i is Item => !!i);
    return sameAs(probe, items);
  }
}
