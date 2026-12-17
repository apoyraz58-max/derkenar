/**
 * Akıllı iç atıflar (W2.04): finding cross-references written by hand ("bk. dn. 45",
 * "yukarıda", "bk. s. 112", "2. bölümde") that Word cannot keep up to date. Pure, so it is tested
 * without Word. Nothing is changed: each finding is shown with why it may be wrong.
 */

export type HandRefKind = "note" | "page" | "direction" | "section";

export interface HandRef {
  kind: HandRefKind;
  /** The matched words, as written (to find them again in the document). */
  text: string;
  /** 0: main text; n: footnote n. */
  note: number;
  level: "error" | "warning" | "info";
  message: string;
}

const NOTE = /\b(?:bk\.|bkz\.|krş\.|karş\.|bakınız|bakiniz)?\s*(?:yukarıda|aşağıda|yukarıdaki|aşağıdaki)?\s*(?:dn\.|dipnot)\s*(\d{1,4})\b/giu;
const NOTE_AFTER = /\b(\d{1,4})\.\s*(?:dipnot|dipnotta|dipnotlarda|nolu dipnot|numaralı dipnot)/giu;
const PAGE = /\b(?:bk\.|bkz\.|krş\.|bakınız)\s*(?:yukarıda|aşağıda)?\s*(?:s\.|sayfa|ss\.)\s*(\d{1,4})\b/giu;
const PAGE_DIR = /\b(?:yukarıda|aşağıda)\s*(?:s\.|sayfa)\s*(\d{1,4})\b/giu;
const DIRECTION = /\b(?:bk\.|bkz\.)?\s*(yukarıda|aşağıda|yukarıya|aşağıya)\s+(?:geçtiği|geçen|zikredildiği|belirtildiği|bahsedildiği|anıldığı|değinildiği|gösterildiği|açıklandığı|işaret edildiği)(?!\p{L})/giu;
const SECTION = /\b(?:bk\.|bkz\.)\s*(?:yukarıda|aşağıda)?\s*([IVX]{1,5}|\d{1,2})\.\s*(bölüm|kısım|fasıl|başlık)\w*/giu;

/**
 * Hand-written references in the main text and in footnotes. A note number past the last note
 * is an error; a note number in range still may point to a renumbered note (warning); page and
 * direction words cannot be checked (info / warning).
 */
export function findHandRefs(texts: { body: string; notes: readonly string[] }): HandRef[] {
  const out: HandRef[] = [];
  const count = texts.notes.length;
  const scan = (text: string, note: number) => {
    const seen = new Set<number>();
    const push = (m: RegExpExecArray, r: Omit<HandRef, "text" | "note">) => {
      if (seen.has(m.index)) return;
      seen.add(m.index);
      out.push({ ...r, text: m[0].trim(), note });
    };
    for (const re of [NOTE, NOTE_AFTER]) {
      re.lastIndex = 0;
      for (let m = re.exec(text); m; m = re.exec(text)) {
        const n = Number(m[1]);
        if (n === 0) continue;
        if (count && n > count) push(m, { kind: "note", level: "error", message: `Belgede ${count} dipnot var; ${n}. dipnot yok. Gönderme eskimiş olabilir.` });
        else if (note && n === note) push(m, { kind: "note", level: "warning", message: "Dipnot kendisine gönderme yapıyor; numara kaymış olabilir." });
        else push(m, { kind: "note", level: "warning", message: "Elle yazılmış dipnot numarası: dipnot eklenip silinince kayar. Künye Komut'ta >İç gönderme ile Word alanına çevirin." });
      }
    }
    for (const re of [PAGE, PAGE_DIR]) {
      re.lastIndex = 0;
      for (let m = re.exec(text); m; m = re.exec(text)) push(m, { kind: "page", level: "warning", message: "Elle yazılmış sayfa numarası: sayfa düzeni değişince yanlış kalır. Hedefe sayfa alanı (PAGEREF) koyun." });
    }
    DIRECTION.lastIndex = 0;
    for (let m = DIRECTION.exec(text); m; m = DIRECTION.exec(text)) push(m, { kind: "direction", level: "info", message: "Yön göndermesi (yukarıda/aşağıda) denetlenemez; metin taşınırsa yön değişebilir." });
    SECTION.lastIndex = 0;
    for (let m = SECTION.exec(text); m; m = SECTION.exec(text)) push(m, { kind: "section", level: "warning", message: "Elle yazılmış bölüm numarası: başlık sırası değişirse yanlış kalır. Başlığa gönderme alanı (REF) koyun." });
  };
  scan(texts.body, 0);
  texts.notes.forEach((t, i) => scan(t, i + 1));
  return out;
}
