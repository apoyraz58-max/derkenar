import { describe, expect, it } from "vitest";
import { deriveId, externalUrl, isId, mintId, normalizeExternal, parseId, sha256 } from "../../src/core/otorite/kimlik.js";
import { gregorianToHijri, hijriToGregorian, parseDate, parseLifespan } from "../../src/core/otorite/tarih.js";

const hex = (b: Uint8Array) => [...b].map((x) => x.toString(16).padStart(2, "0")).join("");

describe("Künye ID", () => {
  it("SHA-256 bilinen değerleri verir", () => {
    expect(hex(sha256(new TextEncoder().encode("")))).toBe("e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
    expect(hex(sha256(new TextEncoder().encode("abc")))).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(hex(sha256(new TextEncoder().encode("a".repeat(1000))))).toBe("41edece42d63e8d9bf515a9ba6932e1c20cbc9f5a5d134645adb5db1b9737ea3");
  });

  it("türetilen kimlik belirlenimci, türe ve kaynağa bağlı", () => {
    const a = deriveId("sahis", "dia", "gazzali");
    expect(a).toBe(deriveId("sahis", "dia", "gazzali"));
    expect(a).toMatch(/^KP-[0-9A-HJKMNP-TV-Z]{12}[0-9A-HJKMNP-TV-Z*~$=U]$/);
    expect(deriveId("sahis", "dia", "gazzali-ahmed")).not.toBe(a);
    expect(deriveId("eser", "dia", "gazzali")).toMatch(/^KE-/);
    expect(deriveId("sahis", "wikidata", "gazzali")).not.toBe(a);
  });

  it("rastgele kimlikler çakışmaz ve doğrulanır", () => {
    const ids = new Set(Array.from({ length: 5000 }, () => mintId("eser")));
    expect(ids.size).toBe(5000);
    for (const id of [...ids].slice(0, 50)) expect(isId(id, "eser")).toBe(true);
  });

  it("yazım hataları denetim karakteriyle yakalanır; Crockford kolaylıkları kabul edilir", () => {
    const id = deriveId("sahis", "dia", "ebu-hanife");
    const body = id.slice(3, 15);
    expect(parseId(id.toLowerCase())?.id).toBe(id);
    expect(parseId(`${id.slice(0, 7)} ${id.slice(7)}`)?.id).toBe(id);
    let caught = 0, total = 0;
    for (let i = 0; i < 12; i++) {
      for (const ch of "0123456789ABCDEFGHJKMNPQRSTVWXYZ") {
        if (ch === body[i]) continue;
        total++;
        if (!parseId(`KP-${body.slice(0, i)}${ch}${body.slice(i + 1)}${id.slice(-1)}`)) caught++;
      }
    }
    expect(caught).toBe(total); // tek karakter hatalarının hepsi
    expect(parseId(id.replace("KP", "KX"))).toBeNull();
    expect(parseId(id.slice(0, -1))).toBeNull();
    expect(isId(id, "eser")).toBe(false);
  });

  it("dış kimlikler doğrulanır ve olağan biçime getirilir", () => {
    expect(normalizeExternal("dia", "https://islamansiklopedisi.org.tr/gazzali")).toBe("gazzali");
    expect(normalizeExternal("dia", "Gazzâlî")).toBeNull();
    expect(normalizeExternal("wikidata", "https://www.wikidata.org/wiki/Q9546#323")).toBe("Q9546");
    expect(normalizeExternal("wikidata", "P31")).toBeNull();
    expect(normalizeExternal("viaf", "https://viaf.org/viaf/100218964/")).toBe("100218964");
    expect(normalizeExternal("orcid", "https://orcid.org/0000-0002-1825-0097")).toBe("0000-0002-1825-0097");
    expect(normalizeExternal("orcid", "0000-0002-1825-0098")).toBeNull(); // denetim hanesi
    expect(normalizeExternal("isni", "0000 0001 2281 955X")).toBe("000000012281955X");
    expect(normalizeExternal("isni", "0000 0001 2281 9551")).toBeNull();
    expect(externalUrl({ scheme: "orcid", value: "0000-0002-1825-0097" })).toBe("https://orcid.org/0000-0002-1825-0097");
  });
});

describe("tarihler", () => {
  it("hicrî yıl milâdî aralığa çevrilir", () => {
    expect(hijriToGregorian(505)).toEqual({ min: 1111, max: 1112 });
    expect(hijriToGregorian(1)).toEqual({ min: 622, max: 623 });
    expect(hijriToGregorian(1400)).toEqual({ min: 1979, max: 1980 });
    const back = gregorianToHijri(1111);
    expect(back.min).toBeLessThanOrEqual(505);
    expect(back.max).toBeGreaterThanOrEqual(505);
  });

  it("katalog yazımları ve kesinlik dereceleri", () => {
    expect(parseDate("(ö. 505/1111)")).toMatchObject({ precision: "yil", range: { min: 1111, max: 1111 }, hijri: { min: 505, max: 505 } });
    expect(parseDate("505-506/1111-1112")).toMatchObject({ precision: "aralik", range: { min: 1111, max: 1112 } });
    expect(parseDate("1111-12", "miladi").range).toEqual({ min: 1111, max: 1112 });
    expect(parseDate("y. 505/1111")).toMatchObject({ precision: "yaklasik", range: { min: 1101, max: 1121 } });
    expect(parseDate("505'ten sonra", "hicri")).toMatchObject({ precision: "sonra", range: { min: 1111, max: 1192 } });
    expect(parseDate("1111'den önce", "miladi")).toMatchObject({ precision: "once", range: { min: 1031, max: 1111 } });
    expect(parseDate("VI./XII. yüzyıl")).toMatchObject({ precision: "yuzyil", hijri: { min: 501, max: 600 } });
    expect(parseDate("XII. yüzyıl").range).toEqual({ min: 1101, max: 1200 });
    expect(parseDate("505/1111 [?]")).toMatchObject({ doubtful: true, range: { min: 1111, max: 1111 } });
  });

  it("okunamayan ifade uydurulmaz", () => {
    expect(parseDate("bilinmiyor")).toEqual({ text: "bilinmiyor", precision: "bilinmiyor" });
    expect(parseDate("505").precision).toBe("bilinmiyor"); // takvimi belirsiz yalın sayı
    expect(parseDate("505", "hicri").range).toEqual({ min: 1111, max: 1112 });
    expect(parseDate("").precision).toBe("bilinmiyor");
  });

  it("takvimsiz yalın yıl yalnız hicrî olamayacak kadar büyükse milâdî sayılır", () => {
    expect(parseDate("1950").range).toEqual({ min: 1950, max: 1950 });
    expect(parseDate("ö. 1998").range).toEqual({ min: 1998, max: 1998 });
    expect(parseDate("1440").precision).toBe("bilinmiyor"); // h. 1440 de olabilir
    expect(parseDate("1440", "hicri").hijri).toEqual({ min: 1440, max: 1440 });
  });

  it("ömür yazımları", () => {
    expect(parseLifespan("(1879-1955)")).toMatchObject({ birth: { range: { min: 1879, max: 1879 } }, death: { range: { min: 1955, max: 1955 } } });
    expect(parseLifespan("(450-505/1058-1111)")).toMatchObject({ birth: { hijri: { min: 450 } }, death: { hijri: { min: 505 } } });
    expect(parseLifespan("(ö. 680/1282)").death?.range).toEqual({ min: 1282, max: 1282 });
    expect(parseLifespan("")).toEqual({});
  });
});

it("önceki 60 bit kodlamasıyla türetilen ve rastgele kimlikleri aynen korur", () => {
  const alphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ*~$=U";
  const legacy = (v: bigint) => {
    let body = "";
    for (let i = 0; i < 12; i++) body = alphabet[Number((v >> BigInt(5 * i)) & 31n)] + body;
    return body + alphabet[Number(v % 37n)];
  };
  for (let i = 0; i < 512; i++) {
    const bytes = sha256(new TextEncoder().encode("kunye-id/1|sahis|dia|deneme-" + i)).slice(0, 8);
    const n = BigInt("0x" + hex(bytes));
    expect(deriveId("sahis", "dia", "deneme-" + i)).toBe("KP-" + legacy(n >> 4n));
    const id = mintId("eser", () => bytes);
    expect(id).toBe("KE-" + legacy(n & ((1n << 60n) - 1n)));
    expect(isId(id)).toBe(true);
  }
});
