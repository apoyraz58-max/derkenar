import { LIBRARY_NS, type LibraryCopy } from "../../core/librarycopy.js";
import { $, S, serial, storageBroken } from "./core.js";
import { documentFile } from "./vefeyat-import.js";
declare const __VERSION__: string;

/** Never use deleteLibraryCopy here: it removes every part in the namespace. */
function singlePart(): Promise<Office.CustomXmlPart | null> {
  return new Promise((resolve) => {
    Office.context.document.customXmlParts.getByNamespaceAsync(LIBRARY_NS, (r) => {
      const part = r.status === Office.AsyncResultStatus.Succeeded && r.value.length === 1 ? r.value[0] : null;
      resolve(part && part.builtIn === false && part.id ? part : null);
    });
  });
}

function read(part: Office.CustomXmlPart): Promise<string | null> {
  return new Promise((resolve) => part.getXmlAsync((r) => resolve(r.status === Office.AsyncResultStatus.Succeeded ? r.value : null)));
}

function writable() {
  return !storageBroken() && Office.DocumentMode?.ReadWrite != null && Office.context.document.mode === Office.DocumentMode.ReadWrite;
}

export async function cleanLegacy(xml: string, copy: LibraryCopy, owner: string | undefined) {
  if (!writable() || !owner || copy.deleted?.length) return;
  const part = await singlePart();
  if (!part) return;
  const worker = new Worker(new URL("legacy-check.js?v=" + __VERSION__, document.baseURI), { type: "module" });
  function check(message: object, transfer: Transferable[] = []): Promise<boolean> {
    return new Promise((resolve) => {
      const timer = setTimeout(() => resolve(false), 60000);
      const finish = (ok: boolean) => {
        clearTimeout(timer);
        resolve(ok);
      };
      worker.onmessage = (e) => finish(e.data === true);
      worker.onerror = () => finish(false);
      worker.postMessage(message, transfer);
    });
  }
  try {
    if (!(await check({ xml, owner }))) return;
    const file = await documentFile();
    if (!file || !(await check({ file, id: part.id }, [file.buffer]))) return;
  } finally {
    worker.terminate();
  }
  await serial(async () => {
    const latest = await singlePart();
    if (!latest || latest.id !== part.id || (await read(latest)) !== xml || !writable()) return;
    const ok = await new Promise<boolean>((resolve) =>
      latest.deleteAsync((r) => resolve(r.status === Office.AsyncResultStatus.Succeeded)),
    );
    if (!ok) return;
    if (S.copyOffer?.copy === copy) S.copyOffer = null;
    if (!$("view-belge").hidden) {
      const { renderDocData, renderCopyReview } = await import("./docdata.js");
      await renderDocData();
      renderCopyReview();
    }
  });
}
