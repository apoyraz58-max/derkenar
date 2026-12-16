/** Kabuk penceresinde çalışan arayüz: iş yükünü çalıştırır, sonucu kabuğa bildirir. */
import style from "../../../data/styles/isnad-dipnotlu.csl";
import trTR from "../../../data/styles/locales-tr-TR.xml";
import enUS from "../../../data/styles/locales-en-US.xml";
import { runWorkload } from "./is-yuku.js";

declare global {
  interface Window {
    kunyeKabuk?: { hazir(r: unknown): void; ad: string };
    __TAURI__?: { core: { invoke(cmd: string, args?: unknown): Promise<unknown> } };
  }
}

const locales = (l: string) => (l.startsWith("tr") ? trTR : l.startsWith("en") ? enUS : undefined);
const ortam = window.kunyeKabuk?.ad ?? (window.__TAURI__ ? "tauri" : "tarayici");
const out = document.getElementById("sonuc")!;
out.textContent = "Çalışıyor…";
// İlk boyamadan sonra çalıştır: açılış süresi pencerenin görünmesini de kapsar.
requestAnimationFrame(() => setTimeout(() => {
  const r = runWorkload(style, locales, ortam, () => performance.now());
  out.textContent = JSON.stringify(r, null, 2);
  const payload = { ...r, sayfaMs: performance.now() };
  if (window.kunyeKabuk) window.kunyeKabuk.hazir(payload);
  else if (window.__TAURI__) void window.__TAURI__.core.invoke("hazir", { rapor: JSON.stringify(payload) });
}, 0));
