import { contextBridge, ipcRenderer } from "electron";
// Pencereye yalnız üç dar işlev açılır; Node ve Electron API'leri görünmez.
contextBridge.exposeInMainWorld("kunyeDeneme", {
  durum: () => ipcRenderer.invoke("durum"),
  kod: () => ipcRenderer.invoke("kod"),
  kopyala: (text: string) => ipcRenderer.invoke("kopyala", text),
});
