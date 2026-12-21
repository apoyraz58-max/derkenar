import { describe, expect, it } from "vitest";
// @ts-expect-error: düz JavaScript betiği, tip bildirimi yok
import { analyse, stripCode, importsOf } from "../scripts/core-boundary.mjs";

describe("ortak çekirdek sınırı", () => {
  it("src/core ve vefeyat/src/core Office, DOM, IndexedDB ve eklenti kodu kullanmaz", () => {
    const r = analyse();
    expect(r.violations).toEqual([]);
    expect(r.lines.core).toBeGreaterThan(10_000);
  });

  it("yorum ve dizgelerdeki sözcükler yüzey sayılmaz", () => {
    const code = stripCode(`// Word.run burada yok\nconst s = "document.body"; /* indexedDB */ const t = \`window.x\`;`);
    expect(code).not.toMatch(/Word\.|document\.|indexedDB|window\./);
  });

  it("içe aktarma yolları okunur", () => {
    expect(importsOf(`import { a } from "./a.js";\nexport * from "../b.js";\nconst c = await import("./c.js");`)).toEqual(["./a.js", "../b.js", "./c.js"]);
  });
});
