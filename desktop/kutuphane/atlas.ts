/** Atlas salt okunur. Belge dökümü yalnız arayüz oturumunda işlenir. */
import { type CatalogRow, type PersonRecord, displayName, externalFromUrl, idFromExternal, fromCatalog, resolvePerson } from "../../src/core/otorite/sahis.js";
import { type PersonRelation, displayRange } from "../../src/core/otorite/iliski.js";
import type { Claim, Certainty } from "../../src/core/otorite/kaynak.js";
import { type PersonAddition, type PersonAdditions, applyAdditions, sourceText, PLACE_ROLES } from "../../src/core/otorite/ek.js";
import type { DateValue } from "../../src/core/otorite/tarih.js";
import type { RelationSlip } from "./iliskiler.js";

export interface Attribution { person: string; title: string; work: string; certainty: Certainty; sources: string[] }
export interface Snapshot {
  people: PersonRecord[]; slips: RelationSlip[]; works: Attribution[];
  /** Word'deki Şahıslarım'dan gelen kaynaklı ekler (Word'den al ile). Yalnız okunur; kayda yazılmaz. */
  additions?: PersonAdditions;
}
export interface Occurrence { row: CatalogRow; cited: number; mentioned: number; uncertain: number }
export interface Inventory { rows: Occurrence[]; unknown: number; total: number }

export function inventory(text: string): Inventory {
  if (text.length > 4_000_000) throw new Error("Döküm çok büyük. Word’de süzerek yeniden kopyalayın.");
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter(Boolean);
  if (lines.shift() !== "Sıra\tYer\tBölüm\tMetindeki yazım\tŞahıs (katalog)\tKatalogdaki tarih\tMetindeki tarih\tDurum\tKimlik kaynağı\tBağlantı" || !lines.length)
    throw new Error("Word’de Şahıs dökümü → Panoya kopyala ile başlık ve satırları birlikte alın.");
  const counts = new Map<string, Occurrence>();
  const known = new Map<string, string>();
  let unknown = 0;
  for (const line of lines) {
    const cells = line.split("\t");
    if (cells.length !== 10 || !/^\d+$/.test(cells[0]!)) throw new Error("Döküm satırı eksik veya bozuk.");
    const row = { shortName: cells[4]!, fullName: "", originalName: "", deathDate: cells[5]!, description: "", source: cells[9]! };
    let id = known.get(row.source);
    if (!id) {
      const ext = externalFromUrl(row.source);
      if (ext) id = idFromExternal([ext]) ?? undefined;
      if (id) known.set(row.source, id);
    }
    if (!id) { unknown++; continue; }
    const item = counts.get(id) ?? { row, cited: 0, mentioned: 0, uncertain: 0 };
    if (cells[7]!.includes("· Künye atıfında:")) item.cited++;
    else item.mentioned++;
    if (/doğrulayın|Yakın eşleşme/.test(cells[7]!)) item.uncertain++;
    counts.set(id, item);
  }
  return { rows: [...counts.values()], unknown, total: lines.length };
}

export function dateLabel(date?: DateValue) {
  const { range, approximate } = displayRange(date);
  if (!range) return date?.text ? date.text + " (aralık bilinmiyor)" : "Tarih bilinmiyor";
  const span = range.min === range.max ? String(range.min) : range.min + "–" + range.max;
  return (approximate ? "≈ " : "") + span + (date!.text === span ? "" : " (" + date!.text + ")");
}

export type Facet = "place" | "school" | "discipline" | "institution";
export interface Fact { kind: Facet; value: string; role: string; certainty: Certainty; source: string }
export interface NodeData {
  id: string; name: string; facts: Fact[]; works: Attribution[];
  dates: { kind: string; date: DateValue; source: string; certainty: Certainty }[];
  cited: number; mentioned: number; uncertain: number;
}
export interface Edge { relation: PersonRelation; title?: string; institution?: string; warnings: string[] }

function valid<T>(claim: Claim<T>) {
  return !claim.rejected && claim.sources.some((s) => s.title.trim());
}

export function atlas(data: Snapshot, extra: CatalogRow[] = [], doc?: Inventory) {
  const records = new Map(data.people.map((p) => [p.id, p]));
  const nodes = new Map<string, NodeData>(), edges: Edge[] = [];
  const active = (id: string) => records.has(id) ? resolvePerson(id, (k) => records.get(k))?.id : id;
  // Ek, sonradan başka kayda yönlendirilmiş eski kimliğe yazılmış olabilir: hedefe uygulanır.
  const additions = new Map<string, PersonAddition[]>();
  for (const [id, list] of Object.entries(data.additions ?? {})) {
    const key = active(id);
    if (key) additions.set(key, [...(additions.get(key) ?? []), ...list]);
  }
  function ensure(id: string, fallback?: PersonRecord) {
    const key = active(id);
    if (!key) return;
    const found = nodes.get(key);
    if (found) return found;
    const base = records.get(key) ?? fallback;
    const adds = additions.get(key) ?? [];
    const p = base && adds.length ? applyAdditions(base, adds) : base;
    const n: NodeData = { id: key, name: p ? displayName(p) : key, facts: [], dates: [], works: [], cited: 0, mentioned: 0, uncertain: 0 };
    nodes.set(key, n);
    if (!p) return n;
    function fact(kind: Facet, value: string, role: string, c: Claim<unknown>) {
      if (valid(c) && value.trim()) n.facts.push({ kind, role, value, source: c.sources.map(sourceText).join(" · "), certainty: c.certainty });
    }
    for (const c of p.disciplines) fact("discipline", c.value, "Disiplin", c);
    for (const c of p.madhhab) fact("school", c.value, "Mezhep", c);
    for (const c of p.places) fact("place", c.value.place, PLACE_ROLES[c.value.role], c);
    for (const c of p.institutions) {
      fact("institution", c.value.name, c.value.role || "Kurum", c);
      if (c.value.place) fact("place", c.value.place, c.value.name, c);
    }
    for (const [kind, claims] of [["Doğum", p.birth], ["Vefat", p.death]] as const)
      for (const c of claims.filter(valid)) n.dates.push({ kind, date: c.value, source: c.sources.map(sourceText).join(" · "), certainty: c.certainty });
    return n;
  }
  for (const p of data.people) if (!p.mergedInto) ensure(p.id);
  for (const row of extra) { const p = fromCatalog(row); if (p) ensure(p.id, p); }
  for (const s of data.slips) {
    const r = s.relation;
    if (!r.sources.some((v) => v.title.trim())) continue;
    const a = fromCatalog(s.first), b = fromCatalog(s.second);
    if (a?.id !== r.from || b?.id !== r.to) continue;
    const left = ensure(r.from, a), right = ensure(r.to, b);
    if (!left || !right || left === right) continue;
    edges.push({ relation: { ...r, from: left.id, to: right.id }, title: s.title, institution: s.institution,
      warnings: s.findings.filter((f) => f.verdict !== "tutarli").map((f) => f.message) });
    for (const n of (r.type === "reddiye" || r.type === "serh-telifi" ? [left] : [left, right])) {
      const source = r.sources.map(sourceText).join(" · ");
      if (r.place) n.facts.push({ kind: "place", value: r.place, role: "İlişki yeri", source, certainty: r.certainty });
      if (s.institution) n.facts.push({ kind: "institution", value: s.institution, role: "İlişki kurumu", source, certainty: r.certainty });
    }
  }
  for (const item of doc?.rows ?? []) {
    const p = fromCatalog(item.row);
    if (!p) continue;
    // Kullanıcının yapıştırdığı tarih, canlı katalogdan doğrulanmış sayılmaz.
    if (!nodes.has(p.id)) for (const c of [...p.birth, ...p.death]) {
      c.sources = [{ kind: "diger", title: "Word dökümü · doğrulanmadı" }];
      c.certainty = "muhtemel";
    }
    const n = ensure(p.id, p);
    if (n) { n.cited += item.cited; n.mentioned += item.mentioned; n.uncertain += item.uncertain; }
  }
  for (const w of data.works) if (w.sources.some((s) => s.trim())) ensure(w.person)?.works.push(w);
  return { nodes, edges };
}

/** Yalnız gerçek kenarları izle. Çevrim ve birleşen kollarda düğüm bir kere genişletilir. */
export function lineage(edges: Edge[], start: string, backwards: boolean) {
  const index = new Map<string, Edge[]>();
  for (const e of edges) {
    if (e.relation.type !== "hoca-talebe") continue;
    const k = backwards ? e.relation.to : e.relation.from;
    if (!index.has(k)) index.set(k, []);
    index.get(k)!.push(e);
  }
  const queue = [{ id: start, depth: 0 }], seen = new Set([start]);
  const result: { edge: Edge; depth: number; repeated: boolean }[] = [];
  for (const { id, depth } of queue) for (const edge of index.get(id) ?? []) {
    const next = backwards ? edge.relation.from : edge.relation.to;
    result.push({ edge, depth: depth + 1, repeated: seen.has(next) });
    if (seen.has(next)) continue;
    seen.add(next);
    queue.push({ id: next, depth: depth + 1 });
  }
  return result;
}
