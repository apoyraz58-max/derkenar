/**
 * Tembel, dizinli otorite erişimi (Performans şartı, ADR-0006): kayıtlar açılışta bütünüyle
 * yüklenmez. Ad anahtarının ilk iki harfine göre dilimlere ayrılır; bir ad sorulduğunda yalnız
 * o dilim yüklenir ve bellekte tutulur. Dilimleri kim üretirse (yerleşik veri parçaları, masaüstü
 * SQLite) yükleyici olarak verilir.
 */
import { nameKey } from "./ad.js";
import { type PersonRecord, nameKeys } from "./sahis.js";

/** Bir ad anahtarının dilimi: ilk iki harf ("ga", "eb"); kısa ya da harfsizse "_". */
export function shardOf(key: string): string {
  if (/[؀-ۿ]/.test(key)) {
    const a = key.replace(/^(?:ابو|ابن|بن) /, "").replace(/^ال/, "").replace(/[^؀-ۿ]/g, "");
    return a.length >= 2 ? a.slice(0, 2) : "_";
  }
  const k =key.replace(/^(?:el|al|ibn|ebu|abu|ibnu) /, "").replace(/[^a-z0-9]/g, "");
  return k.length >= 2 ? k.slice(0, 2) : "_";
}

/** Kayıtları dilimlere ayırır (yerleşik veri derlemesi ya da dışa aktarma için). */
export function shardRecords(records: Iterable<PersonRecord>): Map<string, PersonRecord[]> {
  const out = new Map<string, PersonRecord[]>();
  for (const p of records) {
    for (const s of new Set(nameKeys(p).map(shardOf))) {
      const list = out.get(s) ?? [];
      list.push(p);
      out.set(s, list);
    }
  }
  return out;
}

/** Bellekte ad → kayıt dizini (bir dilim ya da küçük bir kütüphane için). */
export class NameIndex {
  private readonly byKey = new Map<string, PersonRecord[]>();
  private readonly byId = new Map<string, PersonRecord>();

  constructor(records: Iterable<PersonRecord> = []) {
    for (const p of records) this.add(p);
  }

  add(p: PersonRecord): void {
    const old = this.byId.get(p.id);
    if (old) for (const k of nameKeys(old)) this.byKey.set(k, (this.byKey.get(k) ?? []).filter((x) => x.id !== p.id));
    this.byId.set(p.id, p);
    for (const k of nameKeys(p)) {
      const list = this.byKey.get(k) ?? [];
      list.push(p);
      this.byKey.set(k, list);
    }
  }

  get(id: string): PersonRecord | undefined {
    return this.byId.get(id);
  }

  find(name: string): PersonRecord[] {
    return (this.byKey.get(nameKey(name)) ?? []).filter((p) => !p.mergedInto);
  }

  get size(): number {
    return this.byId.size;
  }
}

/** Dilim dilim yüklenen dizin. Aynı dilim için eşzamanlı istekler tek yüklemede birleşir. */
export class LazyNameIndex {
  private readonly shards = new Map<string, Promise<NameIndex>>();
  loads = 0;

  constructor(private readonly load: (shard: string) => Promise<readonly PersonRecord[]>) {}

  private shard(s: string): Promise<NameIndex> {
    let p = this.shards.get(s);
    if (!p) {
      this.loads++;
      p = this.load(s).then((r) => new NameIndex(r), (e: unknown) => {
        this.shards.delete(s);
        throw e;
      });
      this.shards.set(s, p);
    }
    return p;
  }

  async find(name: string): Promise<PersonRecord[]> {
    const key = nameKey(name);
    return (await this.shard(shardOf(key))).find(name);
  }

  /** Yüklenmiş dilim sayısı (ölçüm için). */
  get loaded(): number {
    return this.shards.size;
  }
}
