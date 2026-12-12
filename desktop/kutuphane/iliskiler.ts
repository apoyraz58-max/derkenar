import type { PersonRecord } from "../../src/core/otorite/sahis.js";
import type { WorkRecord } from "../../src/core/otorite/eser.js";
import { parseAdditions, sourceText } from "../../src/core/otorite/ek.js";
/** Bu cihazdaki ilişki fişleri. Her fiş ayrı bir SQLite meta satırıdır. */
import { randomUUID } from "node:crypto";
import { fromCatalog, type CatalogRow } from "../../src/core/otorite/sahis.js";
import { parseDate } from "../../src/core/otorite/tarih.js";
import { CERTAINTIES, type Certainty } from "../../src/core/otorite/kaynak.js";
import { type Finding, type PersonRelation, PERSON_RELATION_LABEL, checkChronology, checkRelation } from "../../src/core/otorite/iliski.js";
import type { LibraryService } from "./servis.js";
import { WORD_ADDITIONS } from "./word-esitleme.js";
import type { CatalogService } from "./katalog.js";

export interface RelationDraft {
  institution?: string; first: string; second: string; type: PersonRelation["type"]; certainty: Certainty;
  source: string; volume: string; page: string; place: string; date: string; work: string; note: string;
}
export interface RelationSlip {
  institution?: string; id: string; relation: PersonRelation; first: CatalogRow; second: CatalogRow; findings: Finding[]; title?: string;
}
const prefix = "relation:v1:";
function field(value: unknown): string {
  if (typeof value !== "string" || value.length > 2000) throw new Error("Geçersiz alan. En çok 2000 karakter girebilirsiniz.");
  return value.trim();
}

export function relations(lib: LibraryService, kp: string): RelationSlip[] {
  const rows = lib.store.db.prepare(`SELECT v FROM meta WHERE k GLOB 'relation:v1:*'
    AND ? IN (json_extract(v, '$.relation.from'), json_extract(v, '$.relation.to'))`).all(kp) as { v: string }[];
  return rows.map(({ v }) => JSON.parse(v) as RelationSlip);
}

export function saveRelation(lib: LibraryService, cat: CatalogService, d: RelationDraft) {
  if (!Object.prototype.hasOwnProperty.call(PERSON_RELATION_LABEL, field(d.type)) || d.type !== d.type.trim() || !CERTAINTIES.includes(d.certainty))
    throw new Error("Tür ve kesinlik seçin.");
  const first = cat.personBySource(field(d.first)), second = cat.personBySource(field(d.second));
  const a = first && fromCatalog(first), b = second && fromCatalog(second);
  if (!first || !second || !a || !b) throw new Error("Katalogdan iki şahıs seçin.");
  const date = field(d.date) ? parseDate(d.date) : undefined;
  if (date && !date.range) throw new Error("Tarih anlaşılamadı. H. veya M. ile takvim belirtin.");
  const work = field(d.work) || undefined;
  const title = work && lib.docs.works().find((w) => (w as { id?: string }).id === work)?.title;
  if (work && !title) throw new Error("Eser kütüphanede bulunamadı.");
  const relation: PersonRelation = {
    from: a.id, to: b.id, type: d.type, certainty: d.certainty, date, work, place: field(d.place), note: field(d.note),
    sources: [{ kind: "diger", title: field(d.source), page: field(d.page), volume: field(d.volume) }],
  };
  const issues = checkRelation(relation);
  if (issues.length) throw new Error(issues.join(" "));
  const findings = checkChronology(relation, (id) => id === a.id ? a : b);
  const impossible = findings.find((f) => f.verdict === "imkansiz");
  if (impossible) throw new Error(impossible.message);
  const slip: RelationSlip = { institution: field(d.institution ?? ""), id: randomUUID(), relation, first, second, findings, title };
  lib.store.setMeta(prefix + slip.id, JSON.stringify(slip));
  return slip;
}

export function deleteRelation(lib: LibraryService, id: string) {
  if (!lib.store.db.prepare("DELETE FROM meta WHERE k=?").run(prefix + field(id)).changes)
    throw new Error("İlişki kaydı bulunamadı.");
}

/** Yalnız Atlas açıldığında okunur. PDF metni, kişisel fişler ve yorumlar taşınmaz. */
export function atlasSnapshot(lib: LibraryService): import("./atlas.js").Snapshot {
  const rows = lib.store.db.prepare("SELECT v FROM meta WHERE k GLOB 'relation:v1:*'").all() as { v: string }[];
  const people = lib.store.ofKind("person").flatMap(({ data }) =>
    typeof data?.id === "string" ? [data as unknown as PersonRecord] : []);
  const works: import("./atlas.js").Attribution[] = [];
  for (const { data } of lib.store.ofKind("work")) {
    if (typeof data?.id !== "string" || data.mergedInto) continue;
    const w = data as unknown as WorkRecord;
    const title = (w.titles.find((t) => t.type === "meshur") ?? w.titles[0])?.value;
    if (!title) continue;
    for (const c of w.attributions) {
      if (c.rejected) continue;
      const sources = c.sources.filter((s) => s.title.trim()).map(sourceText);
      if (sources.length) works.push({ person: c.value, work: w.id, title, certainty: c.certainty, sources });
    }
  }
  const stored = lib.store.meta(WORD_ADDITIONS);
  let additions = {};
  try { additions = stored ? parseAdditions(JSON.parse(stored)) : {}; } catch { additions = {}; }
  return { people, works, additions, slips: rows.map((row) => JSON.parse(row.v) as RelationSlip) };
}
