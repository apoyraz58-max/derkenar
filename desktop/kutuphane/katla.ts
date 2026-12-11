/**
 * Tam metin için normalleştirme (tarayıcıda ve Node'da çalışır): çekirdeğin `fold`'u ve ayrıca
 * Arapça harekeler, tatvil ve elif biçimleri (أ إ آ ٱ → ا, ى → ي, ة → ه). Çekirdeğin `fold`'u
 * Arapça harekeleri boşluğa çevirir (KI-081); eklentinin aramasını değiştirmemek için burada
 * ayrıca yapılır. Okuyucu arayüzü, PDF içinde eşleşen sözcükleri aynı kuralla işaretler.
 */
import { fold } from "../../src/core/search.js";

export function foldText(text: string): string {
  return fold(
    text
      .replace(/[ً-ٰٟـۖ-ۭ]/g, "")
      .replace(/[أإآٱ]/g, "ا")
      .replace(/ى/g, "ي")
      .replace(/ة/g, "ه"),
  );
}
