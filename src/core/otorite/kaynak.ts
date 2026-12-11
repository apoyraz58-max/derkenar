/**
 * Kaynaklandırılmış iddia (claim): otoritedeki her biyografik ve bibliyografik bilgi bu
 * yapıda tutulur. Aynı konudaki farklı rivayetler ayrı iddialardır; biri ötekini silmez.
 * Kaynağı olmayan iddia "kaynaksız" diye görünür ve kesin sayılamaz (ADR-0006).
 */

export type SourceKind = "dia" | "wikidata" | "katalog" | "kitap" | "makale" | "tez" | "tabakat" | "yazma" | "kullanici" | "diger";

export interface SourceRef {
  kind: SourceKind;
  /** Kaynağın adı ("DİA, 'Gazzâlî' maddesi", "el-Cevâhirü'l-mudıyye"). */
  title: string;
  /** Kişisel kütüphanedeki kayıt (atıf yapılabilmesi için). */
  itemKey?: string;
  /** Eser otoritesindeki kimlik (KE/KB). */
  workId?: string;
  volume?: string;
  page?: string;
  url?: string;
  note?: string;
}

/** Kesinlik derecesi. "ihtilafli": kaynaklar arasında farklı rivayet var. */
export type Certainty = "kesin" | "kuvvetli" | "muhtemel" | "zayif" | "ihtilafli";
export const CERTAINTIES: readonly Certainty[] = ["kesin", "kuvvetli", "muhtemel", "zayif", "ihtilafli"];

export interface Claim<T> {
  value: T;
  sources: SourceRef[];
  certainty: Certainty;
  /** Araştırmacı bu rivayeti reddetti (silinmez, gerekçesiyle kalır). */
  rejected?: boolean;
  note?: string;
  /** Kim ekledi: katalogdan aktarıldı mı, kullanıcı mı yazdı. */
  origin: "katalog" | "sahislar" | "vefeyat" | "kullanici" | "aktarma";
}

const sourceKey = (s: SourceRef): string => [s.kind, s.title, s.itemKey ?? "", s.workId ?? "", s.volume ?? "", s.page ?? "", s.url ?? ""].join("\u0001");

export function sameSource(a: SourceRef, b: SourceRef): boolean {
  return sourceKey(a) === sourceKey(b);
}

/**
 * İki iddia listesini birleştirir: aynı değer (key ile) tek iddiada toplanır ve kaynakları
 * birleşir; farklı değerler ayrı kalır. Tek değerli bilgide (`exclusive`: ölüm tarihi, doğum
 * tarihi) iki değer birden kabul edilmişse ikisi de "ihtilafli" işaretlenir (araştırmacı biri
 * için `rejected` diyene kadar). Çok değerli bilgide (disiplin, şehir) farklı değerler ihtilaf
 * değildir.
 */
export function mergeClaims<T>(a: readonly Claim<T>[], b: readonly Claim<T>[], key: (v: T) => string, exclusive = false): Claim<T>[] {
  const out: Claim<T>[] = [];
  for (const c of [...a, ...b]) {
    const k = key(c.value);
    const same = out.find((x) => key(x.value) === k);
    if (!same) {
      out.push({ ...c, sources: [...c.sources] });
      continue;
    }
    for (const s of c.sources) if (!same.sources.some((x) => sameSource(x, s))) same.sources.push(s);
    if (rank(c.certainty) < rank(same.certainty)) same.certainty = c.certainty;
    if (c.rejected && same.rejected === undefined) same.rejected = true;
  }
  return exclusive ? markDisputes(out, key) : out;
}

const rank = (c: Certainty): number => CERTAINTIES.indexOf(c);

/** Kabul edilen birden çok farklı değer varsa hepsi "ihtilafli". */
export function markDisputes<T>(claims: Claim<T>[], key: (v: T) => string): Claim<T>[] {
  const live = claims.filter((c) => !c.rejected);
  if (new Set(live.map((c) => key(c.value))).size > 1) for (const c of live) c.certainty = "ihtilafli";
  return claims;
}

/** Bir iddia kesin gösterilebilir mi: kaynaklı ve ihtilafsız olmalı. */
export const isSourced = (c: Claim<unknown>): boolean => c.sources.length > 0;

/** Tercih edilen (gösterilecek) iddia: reddedilmemiş, en kesin, kaynaklı olan; ihtilafta ilk. */
export function preferred<T>(claims: readonly Claim<T>[]): Claim<T> | undefined {
  return [...claims].filter((c) => !c.rejected).sort((x, y) => Number(isSourced(y)) - Number(isSourced(x)) || rank(x.certainty) - rank(y.certainty))[0];
}
