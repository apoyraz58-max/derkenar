/** Arayüzün tek dış yolu: preload'un açtığı `kunye.call`. */
import type { Method } from "../ortak/api.js";
import { h } from "./dom.js";

interface Bridge {
  call(method: Method, ...args: unknown[]): Promise<unknown>;
  on(event: "degisti" | "komut" | "guncelleme" | "metin" | "isaret", fn: (...args: unknown[]) => void): void;
  ready(rapor: unknown): void;
}

export const bridge = (window as unknown as { kunye: Bridge }).kunye;

export async function call<T = unknown>(method: Method, ...args: unknown[]): Promise<T> {
  try {
    return (await bridge.call(method, ...args)) as T;
  } catch (err) {
    // Electron hata iletisinin başına kanal bilgisi ekler: kullanıcıya yalnız ileti gösterilir.
    const msg = (err as Error).message.replace(/^Error invoking remote method '[^']+': (Error: )?/, "");
    throw new Error(msg);
  }
}

let toastBox: HTMLElement | null = null;
export function notify(text: string, kind: "info" | "success" | "error" | "warning" = "info", ms = kind === "error" ? 9000 : 4500): void {
  toastBox ??= document.body.appendChild(h("div", { class: "toasts", role: "status", "aria-live": "polite" }));
  const t = h("div", { class: `toast ${kind}` }, text, h("button", { "aria-label": "Kapat", onclick: () => t.remove() }, "×"));
  toastBox.append(t);
  // Art arda işlemlerde ekran dolmasın: en fazla dört bildirim, en eskisi gider.
  while (toastBox.childElementCount > 4) toastBox.firstElementChild?.remove();
  setTimeout(() => t.remove(), ms);
}
