import { describe, expect, it } from "vitest";
import { splitPasted } from "../src/core/importers.js";

describe("karışık yapıştırma", () => {
  const kara = "Kara, Mustafa. Tasavvuf ve Tarikatlar Tarihi. İstanbul: Dergâh Yayınları, 2005.";
  const ocak = "Ocak, Ahmet Yaşar. Kalenderîler. Ankara: TTK, 1992.";
  const bib = "@book{u79,\n  title = {Tasavvufun {Dili} \\} x},\n  year = {1979}\n}";
  it("BibTeX'in önündeki ve ardındaki düz künyeler ayrılır", () => {
    expect(splitPasted(`${kara}\n\n${bib}\n${ocak}`)).toEqual({ records: bib, plain: `${kara}\n${ocak}` });
  });
  it("RIS'in çevresindeki düz künyeler ayrılır", () => {
    const ris = "TY  - BOOK\nAU  - Uludağ, Süleyman\nER  - ";
    expect(splitPasted(`${kara}\n${ris}\n${ocak}`)).toEqual({ records: ris, plain: `${kara}\n${ocak}` });
  });
  it("yalnız kayıt, yorum ya da kapanmayan kayıt bölünmez", () => {
    expect(splitPasted(`% Encoding: UTF-8\n${bib},\n`).plain).toBe("");
    const open = "@book{x,\n title = {A}\n" + kara;
    expect(splitPasted(open)).toEqual({ records: open, plain: "" });
    expect(splitPasted(kara)).toEqual({ records: kara, plain: "" });
  });
});
