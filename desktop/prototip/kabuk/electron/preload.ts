import { contextBridge, ipcRenderer } from "electron";
// Arayüze yalnız tek bir dar işlev açılır; Node ve Electron API'leri görünmez.
contextBridge.exposeInMainWorld("kunyeKabuk", { ad: "electron", hazir: (r: unknown) => ipcRenderer.send("hazir", r) });
