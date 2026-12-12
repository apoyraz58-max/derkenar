/** Bu cihazdaki ilişki fişleri. Her fiş ayrı bir SQLite meta satırıdır. */
import { randomUUID } from "node:crypto";
import { fromCatalog, type CatalogRow } from "../../src/core/otorite/sahis.js";
import { parseDate } from "../../src/core/otorite/tarih.js";
import { CERTAINTIES, type Certainty } from "../../src/core/otorite/kaynak.js";
import { type Finding, type PersonRelation, PERSON_RELATION_LABEL, checkChronology, checkRelation } from "../../src/core/otorite/iliski.js";
import type { LibraryService } from "./servis.js";
import type { CatalogService } from "./katalog.js";

export interface RelationDraft {
  first: string; second: string; type: PersonRelation["type"]; certainty: Certainty;
  source: string; volume: string; page: string; place: string; date: string; work: string; note: string;
}
export interface RelationSlip {
  id: string; relation: PersonRelation; first: CatalogRow; second: CatalogRow; findings: Finding[]; title?: string;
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
  const slip: RelationSlip = { id: randomUUID(), relation, first, second, findings, title };
  lib.store.setMeta(prefix + slip.id, JSON.stringify(slip));
  return slip;
}

export function deleteRelation(lib: LibraryService, id: string) {
  if (!lib.store.db.prepare("DELETE FROM meta WHERE k=?").run(prefix + field(id)).changes)
    throw new Error("İlişki kaydı bulunamadı.");
}
