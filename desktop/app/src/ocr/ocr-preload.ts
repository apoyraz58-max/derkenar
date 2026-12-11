import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";

// OCR penceresine yalnız iş alma ve sonuç bildirme yolu açılır; kütüphane çağrıları açılmaz.
contextBridge.exposeInMainWorld("kunyeOcr", {
  onJob: (fn: (job: unknown) => void) => ipcRenderer.on("ocr-is", (_e: IpcRendererEvent, job: unknown) => fn(job)),
  send: (msg: unknown) => ipcRenderer.send("ocr-sonuc", msg),
});
