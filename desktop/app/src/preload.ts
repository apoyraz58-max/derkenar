import { contextBridge, ipcRenderer, type IpcRendererEvent } from "electron";

// Pencereye tek çağrı yolu ve olaylar (kütüphane, menü komutu, güncelleme, metin dizini, işaretler) açılır; Node ve Electron API'leri görünmez. Ana süreç
// her çağrıyı izin listesine göre denetler (ortak/api.ts).
contextBridge.exposeInMainWorld("kunye", {
  call: (method: string, ...args: unknown[]) => ipcRenderer.invoke("kunye", method, args),
  on: (event: "degisti" | "komut" | "guncelleme" | "metin" | "isaret", fn: (...args: unknown[]) => void) => {
    if (!["degisti", "komut", "guncelleme", "metin", "isaret"].includes(event)) return;
    ipcRenderer.on(event, (_e: IpcRendererEvent, ...args: unknown[]) => fn(...args));
  },
  ready: (rapor: unknown) => ipcRenderer.send("hazir", rapor),
});
