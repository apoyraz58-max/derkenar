import { expect, it } from "vitest";
import { checkCitations } from "../src/core/citecheck.js";
import { emptyState, putCitation } from "../src/core/docstate.js";
import { emptyItem } from "../src/core/zotero.js";

function fixture() {
  const state = emptyState();
  state.items.k = { ...emptyItem("book", "m"), key: "k", fields: { title: "Örnek kitap" } };
  return state;
}

const order = (...ids: string[]) => ids.map((id, i) => ({ id, noteIndex: i + 1 }));

it("silinmiş atıfları saymaz, eksik kayıtları konumlarıyla bildirir ve belgeyi korur", () => {
  const st = fixture();
  putCitation(st, "silindi", [{ id: "k" }], {});
  putCitation(st, "a", [{ id: "yok" }], {});
  const before = JSON.stringify(st);
  expect(checkCitations([], st)).toEqual([]);
  expect(checkCitations(order("b", "a"), st).map(c => [c.noteIndex, c.level, c.code])).toEqual([[1, "error", "broken"], [2, "error", "broken"]]);
  expect(JSON.stringify(st)).toBe(before);
});

it("ortak kimlikte yanlış kopyaya düzeltme önermez", () => {
  const st = fixture();
  putCitation(st, "a", [{ id: "k" }], {});
  st.edited = { a: "Özel metin" };
  expect(checkCitations(order("a", "a"), st).map(c => c.code)).toEqual(["shared-id", "shared-id"]);
});

it("bekleyen atfı ve kaynakçadan çıkarılan eseri bir kez gösterir", () => {
  const st = fixture();
  for (const id of ["a", "b"]) putCitation(st, id, [{ id: "k", locator: "42" }], {});
  st.bibExcluded = ["k"];
  st.pending = ["b"];
  expect(checkCitations(order("a", "b"), st).map(c => [c.noteIndex, c.code])).toEqual([[1, "excluded"], [2, "pending"]]);
  expect(st.bibExcluded).toEqual(["k"]);
});

it("sözlükte eksik maddeyi ve araya başka madde giren tekrarı ayırır", () => {
  const st = fixture();
  st.items.k!.fields.title = "Muʿcemü meḳāyîsi’l-luġa";
  putCitation(st, "a", ["ilim", "amel", "ilim", ""].map(madde => ({ id: "k", locator: "45", madde })), {});
  expect(checkCitations(order("a"), st).map(c => c.code)).toEqual(["repeated", "headword"]);
  st.items.k = { ...emptyItem("dictionaryEntry", "m"), key: "k", fields: { title: "ilim" } };
  putCitation(st, "a", [{ id: "k", locator: "45" }], {});
  expect(checkCitations(order("a"), st)).toEqual([]);
});

it("yalnız açıkça ters sayfa aralığını bildirir, kısaltılmış aralığı ve diğer konumları korur", () => {
  const st = fixture();
  putCitation(st, "a", [
    { id: "k", locator: "90–43" }, { id: "k", locator: "123-25" },
    { id: "k", label: "chapter", locator: "90–43" }, { id: "k", locator: "12-34" },
  ], {});
  expect(checkCitations(order("a"), st).map(c => c.code)).toEqual(["range"]);
});
