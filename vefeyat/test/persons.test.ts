import { describe, expect, it } from "vitest";
import { buildInventory } from "../src/addin/inventory.js";
import { isLocal, isTable, normalizeDate, ownOrigin, parseLocalPersons, tablePeople, upsertLocal, validateLocal, withLocal } from "../src/addin/persons.js";
import { Catalog } from "../src/core/index.js";

describe("own people", () => {
  it("dates as Vefeyât writes them", () => {
    expect(normalizeDate("1950")).toBe("(ö. 1950)");
    expect(normalizeDate("ö. 505/1111")).toBe("(ö. 505/1111)");
    expect(normalizeDate("1890 - 1950")).toBe("(1890-1950)");
    expect(normalizeDate("(v. 1950)")).toBe("(v. 1950)");
    expect(normalizeDate("")).toBe("");
    expect(normalizeDate("bilinmiyor")).toBeNull();
  });
  it("validation and storage", () => {
    expect(validateLocal({ shortName: "A", fullName: "", deathDate: "", description: "" }).ok).toBe(false);
    expect(validateLocal({ shortName: "Asım Köksal", fullName: "", deathDate: "x", description: "" }).ok).toBe(false);
    const ok = validateLocal({ shortName: "  Asım  Köksal ", fullName: "Asım Köksal", deathDate: "1913-1998", description: "Tarihçi" });
    expect(ok.ok && ok.person).toEqual({ shortName: "Asım Köksal", fullName: "Asım Köksal", deathDate: "(1913-1998)", description: "Tarihçi" });
    const list = upsertLocal([], (ok as { person: never }).person);
    expect(parseLocalPersons(JSON.stringify(list))).toEqual(list);
    expect(upsertLocal(list, { ...list[0]!, deathDate: "(ö. 1998)" })).toHaveLength(1);
  });
  it("found in the text like catalog people", () => {
    const catalog = withLocal(new Catalog([]), [{ shortName: "Asım Köksal", fullName: "", deathDate: "(1913-1998)", description: "" }]);
    const rows = buildInventory([{ part: "main", anchor: 0, order: 0, text: "Asım Köksal bu konuyu inceler." }], catalog);
    expect(rows.map((r) => [r.text, r.person && isLocal(r.person)])).toEqual([["Asım Köksal", true]]);
  });
});

describe("Künye's Şahıslar table as a catalog", () => {
  const base = new Catalog([
    { shortName: "Gazzâlî", fullName: "Ebû Hâmid Muhammed b. Muhammed el-Gazzâlî", originalName: "", deathDate: "(ö. 505/1111)", description: "", source: "https://islamansiklopedisi.org.tr/gazzali" },
  ]);
  const rows = [
    { dia: "Gazzâlî", death: "505/1111", group: "Arap" }, // the catalog has him: left out
    { dia: "Örnekî, Ebû Deneme", diaFull: "Ebû Deneme Örnekî", death: "600/1203", group: "Arap" },
    { dia: "Tarihsiz Kişi", group: "Batılı" }, // no date: nothing to give
    { dia: "Bağlantılı Yazar", death: "1900-1980", link: "https://islamansiklopedisi.org.tr/baglantili-yazar" },
    { dia: "Örnekî, Ebû Deneme", death: "600/1203" }, // twice in the table
  ];
  const people = tablePeople(rows, base);

  it("takes the persons with a date that the catalog lacks", () => {
    expect(people.map((p) => [p.shortName, p.deathDate])).toEqual([
      ["Örnekî, Ebû Deneme", "(ö. 600/1203)"],
      ["Bağlantılı Yazar", "(1900-1980)"],
    ]);
  });
  it("says where they come from and keeps a link", () => {
    expect(people[0]!.description).toBe("Şahıslar tablosu · Arap");
    expect(isTable(people[0]!)).toBe(true);
    expect(ownOrigin(people[0]!)).toBe("Şahıslar tablosu");
    expect(people[1]!.source).toBe("https://islamansiklopedisi.org.tr/baglantili-yazar");
  });
  it("a table person is found in the combined catalog", () => {
    const combined = Catalog.combine([base], people);
    expect(combined.find("Ebû Deneme Örnekî")[0]?.deathDate).toBe("(ö. 600/1203)");
    expect(combined.find("Gazzâlî")).toHaveLength(1);
  });
  it("a name the user said is a different person is offered next to the catalog's", () => {
    const apart = tablePeople([{ dia: "Gazzâlî", death: "1950", group: "Batılı" }], base, ["Gazzâlî"]);
    expect(apart.map((p) => [p.shortName, p.deathDate])).toEqual([["Gazzâlî", "(ö. 1950)"]]);
    expect(Catalog.combine([base], apart).find("Gazzâlî")).toHaveLength(2);
    expect(tablePeople([{ dia: "Gazzâlî", death: "1950", group: "Batılı" }], base)).toEqual([]);
  });
});

it("offers both namesakes with distinct article links", () => {
  const rows = ["bir", "iki"].map((slug) => ({ dia: "Adaş", death: "1950", link: "https://islamansiklopedisi.org.tr/" + slug }));
  expect(tablePeople(rows, new Catalog([])).map((p) => p.source)).toEqual(rows.map((r) => r.link));
});

it("preserves local identities across edits, including the first edit of a legacy record", () => {
  const old = { shortName: "Deneme", fullName: "", deathDate: "(ö. 1950)", description: "" };
  const changed = { ...old, shortName: "Yapay", deathDate: "(ö. 1952)" };
  const first = upsertLocal([old], changed, old);
  expect(first[0]?.identity).toBe("deneme|(ö. 1950)");
  const stored = parseLocalPersons(JSON.stringify(first));
  expect(upsertLocal(stored, old, stored[0])[0]?.identity).toBe(first[0]?.identity);
  expect(() => upsertLocal([old, changed], changed, old)).toThrow();
  expect(() => upsertLocal([changed], old, old)).toThrow();
  const fresh = upsertLocal([], old);
  expect(fresh[0]?.identity).toMatch(/^id:[0-9a-f]{32}$/);
  expect(upsertLocal(fresh, changed, fresh[0])[0]?.identity).toBe(fresh[0]?.identity);
});
