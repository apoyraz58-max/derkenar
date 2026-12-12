import { expect, it } from "vitest";
import { atlas, dateLabel, inventory, lineage, type Snapshot } from "../../desktop/kutuphane/atlas.js";
import { fromCatalog } from "../../src/core/otorite/sahis.js";
import { parseDate } from "../../src/core/otorite/tarih.js";
import { inventoryTable, toTsv } from "../../vefeyat/src/addin/submit.js";

const row = (id: number) => ({ shortName: "Yapay", fullName: "", originalName: "", deathDate: "(1800-1880)", description: "", source: "https://islamansiklopedisi.org.tr/yapay-" + id });
const kp = (id: number) => fromCatalog(row(id))!.id;
const source = { title: "Yapay kaynak", kind: "kitap" as const };
function data(pairs: number[][]): Snapshot {
  return { people: [], works: [], slips: pairs.map(([a = 1, b = 2], i) => ({
    id: String(i), first: row(a), second: row(b), findings: [], institution: "Yapay kurum",
    relation: { type: "hoca-talebe", from: kp(a), to: kp(b), certainty: "ihtilafli", place: "Yapay şehir", sources: [source] },
  })) };
}

it("aynı adlı çağdaşlardan bağ üretmez, kaynaksız ilişkiyi çizmez", () => {
  const d = data([[1, 2]]);
  d.slips[0]!.relation.sources = [];
  const map = atlas(d, [row(1), row(2)]);
  expect(map.nodes.size).toBe(2);
  expect(map.edges).toEqual([]);
});
it("silsile iki yönde dallanır, çevrimde sonlanır ve kesinliği korur", () => {
  const d = data([[1, 2], [2, 3], [3, 1], [1, 4], [4, 5]]);
  d.slips[4]!.relation.type = "karsilasma";
  const { edges, nodes } = atlas(d);
  expect(lineage(edges, kp(1), false).map((r) => r.depth)).toEqual([1, 1, 2, 3]);
  expect(lineage(edges, kp(1), true).map((r) => r.repeated)).toEqual([false, false, true]);
  expect(nodes.get(kp(4))!.facts[0]!.certainty).toBe("ihtilafli");
});
it("reddiye yerini muhataba yüklemez, reddedilen mezhebi ve kaynaksız eseri gizler", () => {
  const d = data([[1, 2]]);
  d.slips[0]!.relation.type = "reddiye";
  const p = fromCatalog(row(1))!;
  p.madhhab.push({ value: "Yapay", origin: "kullanici", sources: [source], certainty: "kesin", rejected: true });
  d.people.push(p);
  d.works.push({ person: p.id, work: "X", title: "Yapay", certainty: "kesin", sources: [] });
  const map = atlas(d);
  expect(map.nodes.get(kp(2))!.facts).toEqual([]);
  expect(map.nodes.get(kp(1))!.facts.map((f) => f.kind)).toEqual(["place", "institution"]);
  expect(map.nodes.get(kp(1))!.works).toEqual([]);
});
it("yaklaşık, şüpheli ve bilinmeyen tarihleri ayırır", () => {
  expect(dateLabel(parseDate("XIX. yüzyıl"))).toContain("≈ 1801–1900");
  expect(dateLabel(parseDate("1875?"))).toContain("≈");
  expect(dateLabel()).toContain("bilinmiyor");
});
it("Word dökümünü ada göre birleştirmez, atıf alanı ile anılmayı ayırır", () => {
  const header = inventoryTable([], [], () => "")[0]!;
  const line = (url: string, status = "uyumlu") => ["1", "", "", "", "Yapay", "", "", status, "", url];
  const doc = inventory(toTsv([header, line(row(1).source), line(row(1).source, "uyumlu · Künye atıfında: tarih eklenmez, yazım değişmez"), line(row(2).source), line("")]));
  expect(doc.unknown).toBe(1);
  expect(doc.rows.map((r) => [r.cited, r.mentioned])).toEqual([[1, 1], [0, 1]]);
  expect(() => inventory("bozuk")).toThrow();
});

it("döküm tarihini doğrulanmış katalog bilgisi saymaz, bağımsız kaynakları ayrı tutar", () => {
  const doc = { total: 1, unknown: 0, rows: [{ row: row(1), cited: 1, mentioned: 0, uncertain: 0 }] };
  const copied = atlas(data([]), [], doc).nodes.get(kp(1))!;
  expect(copied.dates[0]?.source).toContain("doğrulanmadı");
  expect(atlas(data([]), [row(1)], doc).nodes.get(kp(1))!.dates[0]?.source).toContain("DİA");
});

it("kurum ve disiplin kaynağını, ihtilaflı nispeti ve yönlendirilmiş kimliği korur", () => {
  const d = data([[1, 2]]);
  const p = fromCatalog(row(3))!, old = fromCatalog(row(1))!;
  old.mergedInto = p.id;
  const claim = { origin: "kullanici" as const, sources: [source], certainty: "kuvvetli" as const };
  p.disciplines.push({ ...claim, value: "Yapay alan" });
  p.institutions.push({ ...claim, value: { name: "Yapay medrese" } });
  d.people.push(old, p);
  d.works.push({ person: old.id, work: "KE", title: "Yapay", certainty: "ihtilafli", sources: ["Yapay"] });
  const { nodes, edges } = atlas(d);
  expect(nodes.has(old.id)).toBe(false);
  expect(edges[0]!.relation.from).toBe(p.id);
  expect(nodes.get(p.id)!.works[0]!.certainty).toBe("ihtilafli");
  expect(nodes.get(p.id)!.facts.slice(0, 2).map((f) => f.source)).toEqual([source.title, source.title]);
});
it("birleştirilmiş eski kimliğe yazılmış ek hedef düğüme uygulanır", () => {
  const d = data([]);
  const old = fromCatalog(row(1))!, target = fromCatalog(row(2))!;
  old.mergedInto = target.id;
  d.people.push(old, target);
  d.additions = { [old.id]: [{ key: "a", at: "2026-01-01T00:00:00Z", field: "madhhab", value: "Yapay", certainty: "kesin", source }] };
  const map = atlas(d);
  expect(map.nodes.has(old.id)).toBe(false);
  expect(map.nodes.get(target.id)!.facts.map((f) => f.value)).toEqual(["Yapay"]);
});
