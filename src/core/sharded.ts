/**
 * Parçalı yerleşik katalog (makale/, kitap/) araması: meta, dizin parçaları ve kayıt parçaları
 * gerektikçe yüklenir; katalog hiçbir zaman bütünüyle belleğe alınmaz. Eklenti parçaları yayın
 * adresinden `fetch` ile, masaüstü disk önbelleğinden okur: yükleyici dışarıdan verilir.
 */
import { type ArticleMeta, decodePostings, intersect, postingsFor, queryWords, shardOf } from "./builtin.js";

/** Katalog klasörüne göre yol ("makale/meta.json") alıp JSON döndüren yükleyici. */
export type JsonLoader = <T>(path: string) => Promise<T>;

export class ShardedCatalog<R> {
  private meta: Promise<ArticleMeta | null> | null = null;
  private terms = new Map<string, Promise<Record<string, string>>>();
  private chunks = new Map<number, Promise<R[]>>();
  constructor(
    readonly dir: string,
    private readonly load: JsonLoader,
    /** Bellekte tutulacak en çok kayıt parçası (masaüstü uzun oturumlarda belleği sınırlar). */
    private readonly maxChunks = Infinity,
  ) {}
  loadMeta(): Promise<ArticleMeta | null> {
    return (this.meta ??= this.load<ArticleMeta>(`${this.dir}/meta.json`).catch(() => {
      this.meta = null;
      return null;
    }));
  }
  term(s: string): Promise<Record<string, string>> {
    let p = this.terms.get(s);
    if (!p) {
      p = this.load<Record<string, string>>(`${this.dir}/t/${s}.json`).catch(() => {
        this.terms.delete(s);
        return {};
      });
      this.terms.set(s, p);
    }
    return p;
  }
  chunk(n: number, dir = "r"): Promise<R[]> {
    let p = this.chunks.get(n);
    if (p) {
      // En son kullanılan sona: taşma olunca en eski parça bırakılır.
      this.chunks.delete(n);
      this.chunks.set(n, p);
      return p;
    }
    p = this.load<R[]>(`${this.dir}/${dir}/${n}.json`).catch(() => {
      this.chunks.delete(n);
      return [];
    });
    this.chunks.set(n, p);
    while (this.chunks.size > this.maxChunks) this.chunks.delete(this.chunks.keys().next().value!);
    return p;
  }
  /** Bellekte tutulan kayıt parçası sayısı (ölçüm ve test için). */
  get heldChunks(): number {
    return this.chunks.size;
  }
}

/**
 * Sözcüğün öneklerini taşıyan dizin parçaları. Bölünmüş parçada sözcüğün bir harf uzun öneki
 * izlenir; sözcük bölünmüş önekin kendisiyse (ör. "tur") önek araması için bütün alt parçalar
 * gerekir. `split` olmayan eski yayınlarda her sözcük için tek, üç harflik parça.
 */
export function shardsFor(word: string, m: Pick<ArticleMeta, "shards" | "split">): string[] {
  const split = new Set(m.split ?? []);
  let p = shardOf(word);
  while (split.has(p) && word.length > p.length) p = word.slice(0, p.length + 1);
  if (!split.has(p)) return m.shards.includes(p) ? [p] : [];
  return m.shards.filter((s) => s.startsWith(p));
}

export async function shardedSearch<R>(
  cat: ShardedCatalog<R>,
  rank: (q: string, recs: readonly R[]) => R[],
  q: string,
  limit: number,
  /** Az sonuçta: bir sözcük çıkarılarak bulunan kayıtlardan hangisi o sözcükle de tutar (ör. baş harfle yazılmış ad). */
  loose?: (r: R, word: string, rest: string[]) => boolean,
  /** Gizlenen kayıtlar (alan süzgeci): aday olmadan önce elenir, yerlerini sıradakiler alır; sayısı `hidden`. */
  hide?: (id: number) => boolean,
): Promise<{ recs: R[]; total: number; hidden: number }> {
  const words = queryWords(q).filter((w) => w.length >= 3);
  if (!words.length) return { recs: [], total: 0, hidden: 0 };
  const m = await cat.loadMeta();
  if (!m) return { recs: [], total: 0, hidden: 0 };
  const parts = words.map((w) => shardsFor(w, m));
  if (parts.some((p) => !p.length)) return { recs: [], total: 0, hidden: 0 };
  const shards = await Promise.all(parts.map(async (p) => (p.length === 1 ? cat.term(p[0]!) : Object.assign({}, ...(await Promise.all(p.map((s) => cat.term(s))))))));
  const inter = (lists: number[][]) => {
    const l = [...lists].sort((a, b) => a.length - b.length);
    return l.slice(1).reduce((acc, x) => intersect(acc, x), l[0] ?? []);
  };
  // Önek eşleşmesi ("poy" -> Poyraz, Poyrazoğlu) ve tam eşleşme ("poyraz"): tam tutanlar önce.
  const ids = inter(words.map((w, i) => postingsFor(w, shards[i]!)));
  const exact = inter(words.map((w, i) => (shards[i]![w] ? decodePostings(shards[i]![w]!) : postingsFor(w, shards[i]!))));
  const ex = new Set(exact);
  const all = [...exact, ...ids.filter((id) => !ex.has(id))];
  const ordered = hide ? all.filter((id) => !hide(id)) : all;
  // Sıralama için ilk 40 aday indirilir (aynı parçadakiler tek istekte), tam tutan yazar/başlık öne alınır.
  const top = ordered.slice(0, 40);
  const get = async (id: number) => (await cat.chunk(Math.floor(id / m.per), m.records))[id % m.per]!;
  const recs = (await Promise.all(top.map(get))).filter(Boolean);
  const ranked = rank(q, recs);
  // Az sonuç: yazar adı kaynakta baş harfle yazılmış olabilir ("sabri erturhan" -> "Erturhan, S.").
  // Bir sözcük çıkarılıp aranır; yalnız o sözcükle de tutan (loose) kayıtlar eklenir.
  let extra = 0;
  if (loose && ordered.length < limit && words.length >= 2) {
    const seen = new Set(ordered);
    for (let i = 0; i < words.length; i++) {
      const rest = words.filter((_, j) => j !== i);
      const cand = inter(words.map((w, j) => (j === i ? null : postingsFor(w, shards[j]!))).filter((x): x is number[] => !!x))
        .filter((id) => !seen.has(id) && !hide?.(id))
        .slice(0, 40);
      cand.forEach((id) => seen.add(id));
      for (const r of (await Promise.all(cand.map(get))).filter(Boolean)) {
        if (loose(r, words[i]!, rest)) {
          ranked.push(r);
          extra++;
        }
      }
    }
  }
  return { recs: ranked.slice(0, limit), total: ordered.length + extra, hidden: all.length - ordered.length };
}
