/**
 * Eski Vefeyât eklentisinin bu belgedeki verilerini Künye'nin belge ayarlarına
 * alır (src/core/vefeyat-import.ts). Belgenin dosyası yalnız gerektiğinde okunur:
 * otomatik aktarma, belgede Vefeyât tarih alanı varken ve aktarma daha önce
 * yapılmamışken bir kez çalışır; elle aktarma her zaman.
 */
import { IMPORTED_KEY, importSummary, mergeOldSettings, oldVefeyatSettings } from "../../core/vefeyat-import.js";

const SLICE = 4 * 1024 * 1024;
/** A larger file (a thesis full of images) is not read whole into memory for a few settings. */
const MAX_FILE = 200 * 1024 * 1024;

/** The document as a .docx file (Office File API), or null where Word cannot give it. */
export function documentFile(): Promise<Uint8Array | null> {
  const document = Office.context.document as Office.Document & { getFileAsync?: Office.Document["getFileAsync"] };
  if (typeof document.getFileAsync !== "function") return Promise.resolve(null);
  return new Promise((resolve) => {
    document.getFileAsync(Office.FileType.Compressed, { sliceSize: SLICE }, (result) => {
      if (result.status !== Office.AsyncResultStatus.Succeeded) return resolve(null);
      const file = result.value;
      if (file.size > MAX_FILE) return void file.closeAsync(() => resolve(null));
      const parts: Uint8Array[] = [];
      const done = (bytes: Uint8Array | null) => file.closeAsync(() => resolve(bytes));
      const next = (i: number): void => {
        if (i >= file.sliceCount) {
          const total = parts.reduce((n, p) => n + p.length, 0);
          if (!total || total !== file.size) return done(null);
          const out = new Uint8Array(total);
          let at = 0;
          for (const p of parts) (out.set(p, at), (at += p.length));
          return done(out);
        }
        file.getSliceAsync(i, (slice) => {
          if (slice.status !== Office.AsyncResultStatus.Succeeded) return done(null);
          parts.push(new Uint8Array(slice.value.data as ArrayLike<number>));
          next(i + 1);
        });
      };
      next(0);
    });
  });
}

/** Whether the document carries dates written by Vefeyât (content controls tagged vefeyat:date:…). */
async function hasVefeyatDates(): Promise<boolean> {
  try {
    return await Word.run(async (context) => {
      const controls = context.document.body.contentControls;
      controls.load("items/tag");
      await context.sync();
      return controls.items.some((c) => c.tag?.startsWith("vefeyat:"));
    });
  } catch {
    return false;
  }
}

const save = (): Promise<void> => new Promise((resolve) => Office.context.document.settings.saveAsync(() => resolve()));

/**
 * Takes the old add-in's data into this document's settings. Returns a message for
 * the pane, "" when there was nothing to take. `auto`: only once per document, and
 * only when the document has Vefeyât dates.
 */
export async function importOldVefeyat(auto: boolean): Promise<string> {
  const settings = Office.context.document.settings;
  if (auto && (settings.get(IMPORTED_KEY) || !(await hasVefeyatDates()))) return "";
  const file = await documentFile();
  if (!file) return auto ? "" : "Word bu belgenin dosyasını vermedi (ya da dosya 200 MB'tan büyük); eski Vefeyât verileri okunamadı.";
  const old = oldVefeyatSettings(file);
  if (!old) {
    if (auto) {
      // Nothing to take: remember it, so the file is not read again for this document.
      settings.set(IMPORTED_KEY, `yok ${new Date().toISOString().slice(0, 10)}`);
      await save();
    }
    return auto ? "" : "Bu belgede eski Vefeyât eklentisinin verisi yok.";
  }
  const before = Object.fromEntries(Object.keys(old).map((key) => [key, settings.get(key)]));
  const taken = mergeOldSettings(old, (key) => before[key]);
  for (const [key, value] of Object.entries(taken)) settings.set(key, value);
  settings.set(IMPORTED_KEY, new Date().toISOString().slice(0, 10));
  await save();
  return importSummary(taken, (key) => before[key]) || (auto ? "" : "Eski Vefeyât verileri bu belgede zaten var.");
}
