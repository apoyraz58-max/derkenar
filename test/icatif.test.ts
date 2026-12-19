import { describe, expect, it } from "vitest";
import { findHandRefs } from "../src/core/icatif.js";

describe("elle yazılmış iç göndermeler", () => {
  it("olmayan dipnota göndermeyi hata sayar", () => {
    const r = findHandRefs({ body: "Bu mesele için bk. dn. 45.", notes: ["a", "b"] });
    expect(r).toHaveLength(1);
    expect(r[0]).toMatchObject({ kind: "note", level: "error", note: 0, text: "bk. dn. 45" });
  });

  it("var olan dipnot numarasını uyarı, kendine göndermeyi ayrı uyarı sayar", () => {
    const r = findHandRefs({ body: "Yukarıda 2. dipnotta geçti.", notes: ["x", "bk. yukarıda dn. 2", "Krş. dipnot 1"] });
    expect(r.map((x) => [x.note, x.level, x.message.slice(0, 20)])).toEqual([
      [0, "warning", "Elle yazılmış dipnot"],
      [2, "warning", "Dipnot kendisine gön"],
      [3, "warning", "Elle yazılmış dipnot"],
    ]);
  });

  it("sayfa, yön ve bölüm göndermelerini bulur", () => {
    const r = findHandRefs({ body: "Bk. s. 112. Yukarıda anıldığı gibi; bkz. 2. bölümde; aşağıda s. 40.", notes: [] });
    expect(r.map((x) => x.kind).sort()).toEqual(["direction", "page", "page", "section"]);
  });

  it("sıradan sayfa atfını gönderme saymaz", () => {
    expect(findHandRefs({ body: "", notes: ["Gazzâlî, el-Mustasfâ, 1/45.", "İbn Fâris, Mu‘cem, s. 12."] })).toEqual([]);
  });
});
