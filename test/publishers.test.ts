import { describe, expect, it } from "vitest";
import { blockCandidates, blockQueries, catalogStatus, missingInBlocks, inferBlocks, isbn13Check, probeBlocks, type PublisherRow } from "../src/catalog/publishers.js";

describe("ilahiyat yayınevleri ve ISBN blokları", () => {
  it("ISBN-13 denetim hanesini hesaplar", () => {
    expect(isbn13Check("978975389208")).toBe("7");
    expect(isbn13Check("978605326600")).toBe(String((10 - [9,7,8,6,0,5,3,2,6,6,0,0].reduce((s, d, i) => s + d * (i % 2 ? 3 : 1), 0) % 10) % 10));
  });

  it("aynı ilk dokuz haneyi paylaşan ISBN'lerden blok çıkarır, tek ISBN'den çıkarmaz", () => {
    const blocks = inferBlocks(["9789753892087", "9789753892261", "9789753892025", "9786053266001", "9789944162000"]);
    expect(blocks).toEqual([{ prefix: "9789753892", known: 3, min: 2, max: 26 }]);
    // A common prefix longer than eleven digits is cut back so a block spans at least a hundred numbers.
    expect(inferBlocks(["9786053266011", "9786053266028"])[0]!.prefix).toBe("97860532660");
  });

  it("aday ISBN'leri önce son numaranın ardından, sonra boşluklardan üretir", () => {
    const block = { prefix: "9789753892", known: 3, min: 2, max: 5 };
    const known = new Set(["9789753892025", "9789753892049", "9789753892056"].map(i => i));
    const out = blockCandidates(block, known, 2);
    expect(out.map(i => i.slice(10, 12))).toEqual(["06", "07", "03"]);
    for (const i of out) expect(isbn13Check(i.slice(0, 12))).toBe(i[12]);
  });

  it("katalog yolunu kanıta göre seçer: Crossref, blok doluluğu", () => {
    const b = (known: number, min: number, max: number, shared = false) => ({ prefix: "9789753892", known, min, max, shared });
    expect(catalogStatus({ crossrefBooks: 3, blocks: [] })).toBe("crossref");
    expect(catalogStatus({ crossrefBooks: 0, blocks: [] })).toBe("isbn-yok");
    expect(catalogStatus({ crossrefBooks: 0, blocks: [b(9, 0, 9)] })).toBe("blok-dolu");
    expect(catalogStatus({ crossrefBooks: 0, blocks: [b(9, 0, 9, true)] })).toBe("blok-paylasimli");
    expect(catalogStatus({ crossrefBooks: 0, blocks: [b(3, 0, 9), b(2, 0, 1, true)] })).toBe("onek-taramasi");
    expect(missingInBlocks([b(3, 0, 9), b(2, 0, 50, true)])).toEqual({ span: 10, known: 3, missing: 7 });
  });

  it("K10plus sorgularını kesik ISBN ile kurar, kapsanan önekleri atar", () => {
    const row = (prefixes: string[]) => ({ name: "Y", variants: ["Y"], theology: 1, isbn: 1, sources: {},
      blocks: prefixes.map(prefix => ({ prefix, known: 2, min: 0, max: 1, shared: false })) }) as PublisherRow;
    expect(blockQueries([row(["978975389", "9789753892"]), row(["978605326"])])).toEqual(["pica.isb=978605326* or pica.isb=978975389*"]);
  });

  it("Open Library yoklamasında yalnız bulunanı ipucu, 404'ü yok sayar; paylaşımlı bloğu atlar", async () => {
    const rows = [{ name: "Y", variants: ["Y"], theology: 1, isbn: 2, sources: {}, blocks: [
      { prefix: "97897538920", known: 2, min: 1, max: 2, shared: false }, { prefix: "97860532660", known: 2, min: 1, max: 2, shared: true }] }] as PublisherRow[];
    const asked: string[] = [];
    const fake = (async (url: string) => {
      asked.push(url);
      return url.endsWith("9789753892032.json") ? new Response(JSON.stringify({ title: "Kitap" })) : new Response("", { status: 404 });
    }) as typeof fetch;
    const leads: string[] = [], misses: string[] = [];
    const known = new Set(["9789753892018", "9789753892025"]);
    const result = await probeBlocks(rows, known, { limit: 2, margin: 2 }, l => leads.push(`${l.isbn} ${l.title}`), fake, i => misses.push(i));
    expect(result).toEqual({ probed: 2, found: 1 });
    expect(leads).toEqual(["9789753892032 Kitap"]);
    expect(misses).toHaveLength(1);
    expect(asked.every(u => u.includes("97897538920"))).toBe(true);
  }, 10_000);
});
