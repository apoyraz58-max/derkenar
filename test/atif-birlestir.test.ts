import { afterEach, expect, it, vi } from "vitest";
import { insertionPoint } from "../src/addin/word.js";
import { canExtend, citationAdditions, emptyState } from "../src/core/docstate.js";

afterEach(() => vi.unstubAllGlobals());

function position(place: "inline" | "foot" | "end" | "note", gapText: string, extra = "", selected = false) {
  const load = () => {};
  const gap = { load, text: gapText, delete: vi.fn() };
  const cc = { tag: "DERKENAR:C:abc", text: "Örnek, 1/45.", getRange: () => ({ expandTo: () => gap }) };
  const fields = { load, items: [cc] };
  const note = { reference: cc, body: { load, contentControls: fields, text: "\u0002 " + cc.text + extra + "\r" } };
  const before = {
    contentControls: { load, items: place === "inline" || place === "note" ? [cc] : [] },
    footnotes: { load, items: place === "foot" ? [note] : [] },
    endnotes: { load, items: place === "end" ? [note] : [] },
  };
  const sel = {
    load, isEmpty: !selected, getRange: () => ({}),
    parentBody: { load, type: place === "note" ? "Footnote" : "MainDoc" },
    parentContentControlOrNullObject: { load, isNullObject: true },
    paragraphs: { getFirst: () => ({ getRange: () => ({ expandTo: () => before }) }) },
  };
  const sync = vi.fn(async () => {});
  const ctx = { sync, document: { getSelection: () => sel } };
  vi.stubGlobal("Word", { run: (fn: (context: typeof ctx) => unknown) => fn(ctx) });
  vi.stubGlobal("Office", { context: { requirements: { isSetSupported: () => true } } });
  return { gap, fields, sync, before, sel };
}

it.each(["foot", "end", "inline", "note"] as const)("bitişik atfın kimliğini okur (%s)", async (place) => {
  const { gap, sync } = position(place, " ; ");
  const found = await insertionPoint();
  expect(found.joinWith).toBe("abc");
  expect(sync).toHaveBeenCalledTimes(3);
  expect(gap.delete).not.toHaveBeenCalled();
  await insertionPoint(found);
  expect(gap.delete).toHaveBeenCalledOnce();
});

it.each(["\r", " Ayrıca bk. ", ";;", " bir başka metin "])("araya yazı girince ayırır (%s)", async (gap) => {
  position("note", gap);
  expect((await insertionPoint()).joinWith).toBeNull();
});

it("açıklamalı veya birden fazla atıflı not numarasından birleştirmez", async () => {
  position("foot", "", " açıklama");
  expect((await insertionPoint()).joinWith).toBeNull();
  const { fields } = position("end", "");
  fields.items.push(fields.items[0]!);
  expect((await insertionPoint()).joinWith).toBeNull();
});

it("seçili metne ve sonradan değişmiş ayıraca dokunmaz", async () => {
  position("inline", "", "", true);
  expect((await insertionPoint()).joinWith).toBeNull();
  const { gap } = position("inline", ";");
  const old = await insertionPoint();
  gap.text = " başka yazı";
  await insertionPoint(old);
  expect(gap.delete).not.toHaveBeenCalled();
});

it("önceki el yazısı düzeltmesini ezmez", () => {
  const d = emptyState();
  d.citations.a = { items: [{ id: "eser" }] };
  d.rendered.a = "<i>Kitap</i>, 14.";
  expect(canExtend(d, "a", "Kitap, 14.")).toBe(true);
  expect(canExtend(d, "a", "Kitap, 15.")).toBe(false);
  d.citations.a.override = "Elle yazılmış";
  expect(canExtend(d, "a", "Kitap, 14.")).toBe(false);
});

it("ana metindeki virgülü korur, boş paragrafta konum karşılaştırması yapmaz", async () => {
  const { gap } = position("foot", ", ");
  expect((await insertionPoint()).joinWith).toBeNull();
  expect(gap.delete).not.toHaveBeenCalled();
  const { sync, before } = position("inline", "");
  before.contentControls.items = [];
  expect((await insertionPoint()).joinWith).toBeNull();
  expect(sync).toHaveBeenCalledTimes(2);
});

it.each(["note", "inline"] as const)("imleci içeren atfı önceki alandan önce bulur (%s)", async (place) => {
  const { sel, sync } = position(place, "");
  Object.assign(sel.parentContentControlOrNullObject, { isNullObject: false, tag: "DERKENAR:C:inside", text: "Eser, 4/91." });
  const target = await insertionPoint();
  expect(target.joinWith).toBe("inside");
  expect(target.citationText).toBe("Eser, 4/91.");
  expect(sync).toHaveBeenCalledTimes(1);
});

it("tam atıf sepette tekrar seçilince yalnız ikinci eseri ekler", () => {
  const first = { id: "basri", volume: "1", locator: "189-190" };
  const second = { id: "teftazani", volume: "2", locator: "140" };
  expect(citationAdditions([first], [
    { locator: "189-190 ", label: "page", id: "basri", volume: "1" }, second, second,
  ])).toEqual([second]);
  expect(citationAdditions([first], [{ id: "basri" }, first])).toEqual([]);
});

it("başka sayfayı, cildi, madde adını ve ön eki korur", () => {
  const first = { id: "a", volume: "1", locator: "12", madde: "Ad" };
  const changes = [{ locator: "13" }, { volume: "2" }, { madde: "Dil" }, { prefix: "bk." }, { label: "folio" }].map(x => ({ ...first, ...x }));
  expect(citationAdditions([first], changes)).toEqual(changes);
});

it("paragraf aralığından düşen tek dipnot alanını yalnız bitişikse kullanır", async () => {
  const { sel, fields, before, gap } = position("note", "");
  Object.assign(sel.parentBody, { contentControls: fields });
  before.contentControls.items = [];
  expect((await insertionPoint()).joinWith).toBe("abc");
  gap.text = " açıklama ";
  expect((await insertionPoint()).joinWith).toBeNull();
  gap.text = "";
  fields.items.push(fields.items[0]!);
  expect((await insertionPoint()).joinWith).toBeNull();
});
