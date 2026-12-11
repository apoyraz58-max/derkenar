/** ADR-0006: Künye ID zarf anahtarından bağımsızdır, PDF bağları zarf anahtarını kullanır. */
import { type WorkRecord, validateWork } from "../../src/core/otorite/eser.js";
import { type PersonRecord, validatePerson } from "../../src/core/otorite/sahis.js";
import { isId } from "../../src/core/otorite/kimlik.js";
import { newKey } from "../../src/core/zotero.js";
import type { Envelope } from "./esitleme.js";
import type { SqliteStore } from "./sqlite-depo.js";

type Records = { person: PersonRecord; work: WorkRecord };
type AuthorityKind = keyof Records;

export function checkAuthority(kind: AuthorityKind, data: Record<string, unknown>): void {
  const type = kind === "person" ? "sahis" : "eser";
  if (typeof data.id !== "string" || !isId(data.id, type)) throw new Error("Geçersiz Künye ID.");
  if (data.mergedInto !== undefined && (typeof data.mergedInto !== "string" ||
      !isId(data.mergedInto, type) || data.mergedInto === data.id)) throw new Error("Geçersiz yönlendirme.");
  const lists = kind === "person"
    ? ["names", "birth", "death", "disciplines", "madhhab", "traditions", "places", "institutions", "bioSources", "external", "provenance"]
    : ["titles", "attributions", "composed", "subjects", "relations", "external"];
  if (!lists.every((k) => Array.isArray(data[k])) || typeof data.modified !== "string") throw new Error("Eksik otorite kaydı.");
  const issues: string[] = [];
  if (kind === "person") {
    const p = data as unknown as PersonRecord;
    issues.push(...validatePerson(p));
    for (const c of [...p.madhhab, ...p.traditions]) {
      if (!c.rejected && !c.sources.some((s) => s.title?.trim())) issues.push("Mezhep veya ilmî gelenek kaynaksız.");
    }
  } else {
    const w = data as unknown as WorkRecord;
    // Şahıs ayrı bir pakette gelebilir. Burada yalnız KP biçimi denetlenir.
    issues.push(...validateWork(w, () => true));
    if (w.relations.some((r) => !isId(r.target, "eser") || !r.sources.some((s) => s.title?.trim()))) issues.push("Geçersiz eser ilişkisi.");
  }
  if (issues.length) throw new Error(issues.join("; "));
}

/** Yeni kayıt ile düzenleme ayrıdır. Düzenleyen, okuduğu zarfı geri verir. */
export class AuthorityStore {
  constructor(private readonly store: SqliteStore) {}

  find<K extends AuthorityKind>(kind: K, id: string): (Envelope & { data: Records[K] }) | undefined {
    const uid = this.store.authorityUid(kind, id);
    return uid ? this.store.get(uid) as Envelope & { data: Records[K] } : undefined;
  }

  save<K extends AuthorityKind>(kind: K, record: Records[K], previous?: Envelope): Envelope {
    const old = this.find(kind, record.id);
    if (old && !previous) throw new Error("Künye ID zaten kayıtlı.");
    if (previous && (!old || old.uid !== previous.uid || JSON.stringify(old.data) !== JSON.stringify(previous.data))) {
      throw new Error("Kayıt değişti. Yeniden açın.");
    }
    const key = old?.key ?? newKey();
    if (!old && this.store.byKey(kind, key)) throw new Error("Kayıt anahtarı çakıştı.");
    const data: Record<string, unknown> = { ...record };
    if (kind === "work") {
      const w = record as WorkRecord;
      const title = (w.titles.find((t) => t.type === "meshur") ?? w.titles[0])?.value;
      Object.assign(data, { key, title, dateModified: w.modified });
    }
    return this.store.put(kind, key, data, old?.uid);
  }
}
