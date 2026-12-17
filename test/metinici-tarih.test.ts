/**
 * İSNAD metin içi atıflarda tarih (KI-046): kılavuz metin içinde kaydın tarih ifadesini
 * değil eseri tanıtan tarihi yazar. Dipnot ve kaynakça kaydın ifadesini korur.
 */
import { describe, expect, it } from "vitest";
import { isnadInTextDates } from "../src/core/engine.js";

describe("İSNAD metin içi tarih", () => {
  it("standardın kabul tarihi: 'Kabul' yazılmaz (kılavuz s. 202)", () => {
    expect(isnadInTextDates("(TSE, Kabul 5 Haziran 2012)")).toBe("(TSE, 5 Haziran 2012)");
    expect(isnadInTextDates("(TSE, Kabul&#160;5 Haziran 2012, 3)")).toBe("(TSE, 5 Haziran 2012, 3)");
  });
  it("sosyal medya iletisinin saati yazılmaz", () => {
    expect(isnadInTextDates("(Demir, 12 Mart 2019, 20:30)")).toBe("(Demir, 12 Mart 2019)");
    expect(isnadInTextDates("(T.C. CB, 8 Eylül 2019, 23:32; Demir, 2019)")).toBe("(T.C. CB, 8 Eylül 2019; Demir, 2019)");
  });
  it("mevsimli dergi tarihi yıl olarak yazılır", () => {
    expect(isnadInTextDates("(Şeyh Zindânî, Güz 2013)")).toBe("(Şeyh Zindânî, 2013)");
    expect(isnadInTextDates("(Kaya, Bahar 2020, 45)")).toBe("(Kaya, 2020, 45)");
  });
  it("başka yerlere dokunmaz: başlık sözcükleri, âyet ve bölüm numaraları, sayfa", () => {
    for (const s of [
      "(Yaz Mevsimi Notları, 2001)",
      "(Kabul ve Red, 1999, 12)",
      "(Kitabı Mukaddes, 2003, Yar.1:12)",
      "(Yavuz, 1997, 45)",
      "(Kur'an Mesajı: Meal-Tefsir, 2002, el-Enfâl 8/2)",
      "(Güz Yaprakları, 2013)",
    ]) expect(isnadInTextDates(s), s).toBe(s);
  });
});
