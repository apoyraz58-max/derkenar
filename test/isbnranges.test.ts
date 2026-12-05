import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { parseRanges, registrantPrefix } from "../src/catalog/isbnranges.js";
import { inferBlocks } from "../src/catalog/publishers.js";

const XML = `<ISBNRangeMessage><EAN.UCCPrefixes><EAN.UCC><Prefix>978</Prefix><Rules><Rule><Range>0000000-5999999</Range><Length>1</Length></Rule></Rules></EAN.UCC></EAN.UCCPrefixes>
<RegistrationGroups><Group><Prefix>978-975</Prefix><Agency>Türkiye</Agency><Rules>
<Rule><Range>0000000-0199999</Range><Length>5</Length></Rule><Rule><Range>0200000-2399999</Range><Length>2</Length></Rule>
<Rule><Range>2400000-2499999</Range><Length>4</Length></Rule><Rule><Range>2500000-5999999</Range><Length>3</Length></Rule>
<Rule><Range>6000000-9199999</Range><Length>4</Length></Rule><Rule><Range>9200000-9999999</Range><Length>0</Length></Rule></Rules></Group>
<Group><Prefix>978-9944</Prefix><Agency>Türkiye</Agency><Rules><Rule><Range>0000000-9999999</Range><Length>3</Length></Rule></Rules></Group>
</RegistrationGroups></ISBNRangeMessage>`;

describe("ISBN aralık tablosu", () => {
  const ranges = parseRanges(XML);
  it("yayıncı önekini kurala göre çıkarır", () => {
    expect(registrantPrefix("9789753892087", ranges)).toBe("978975389");
    expect(registrantPrefix("9789751625229", ranges)).toBe("97897516");
    expect(registrantPrefix("9789756004760", ranges)).toBe("9789756004");
    expect(registrantPrefix("9789944162000", ranges)).toBe("9789944162");
    expect(registrantPrefix("9789759300000", ranges)).toBeNull();
    expect(registrantPrefix("9786053266001", ranges)).toBeNull();
  });
  it("aralık tablosuyla tek ISBN'den de blok çıkarır", () => {
    expect(inferBlocks(["9789753892087", "9789753892261", "9789756004760"], ranges)).toEqual([
      { prefix: "978975389", known: 2, min: 208, max: 226 }, { prefix: "9789756004", known: 1, min: 76, max: 76 }]);
  });
  it("depodaki resmî tabloda Türkiye grupları var", () => {
    const real = parseRanges(readFileSync("data/catalog/isbn/RangeMessage.xml", "utf8"));
    for (const g of ["978605", "978625", "978975", "9789944"]) expect(real.has(g), g).toBe(true);
    expect(registrantPrefix("9789753892087", real)).toBe("978975389");
  });
});
