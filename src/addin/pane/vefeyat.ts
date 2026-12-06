/**
 * Vefeyât sekmesi: vefeyat/ alt ağacındaki panel, bu sekmenin gölge kökünde
 * çalışır. Gölge kök iki panelin öğe kimliklerini, sınıflarını ve stillerini
 * birbirinden ayırır. Kod sekme ilk açıldığında ayrı bir parça olarak yüklenir;
 * Office'i Künye başlatır, sürüm denetimini de Künye yapar.
 */
import { $, onShow } from "./core.js";

declare const __VERSION__: string;

/** Sekmenin ve panelin adı; Vefeyât adı ileride kalkarsa yalnız burası ve sekme düğmesi değişir. */
export const VEFEYAT_LABEL = "Vefeyât";

let mounted: Promise<void> | null = null;

export const vefeyatVisible = (): boolean => !$("view-vefeyat").hidden;

/** Vefeyât'ın sayfa gövdesi, Künye'nin vefeyat/ klasöründeki dosyalara yönlendirilmiş olarak. */
export function vefeyatBody(page: string, version: string): string {
  const body = /<body[^>]*>([\s\S]*)<\/body>/.exec(page)?.[1] ?? "";
  return body
    .replace(/<script\b[\s\S]*?<\/script>/g, "")
    .replace(/(src|srcset|href)="((?:assets\/|vefeyat-deneme)[^"]*)"/g, `$1="vefeyat/$2?v=${version}"`);
}

/** Sekme ilk açıldığında paneli kurar; sonraki açılışlarda imleçteki adı yeniden okur. */
export function mountVefeyat(): Promise<void> {
  if (mounted) {
    void mounted.then(async () => (await import("../../../vefeyat/src/addin/pane/selected.js")).refresh()).catch(() => undefined);
    return mounted;
  }
  mounted = (async () => {
    (globalThis as { __vefeyatEmbedded?: boolean }).__vefeyatEmbedded = true;
    const [{ host }, page] = await Promise.all([import("../../../vefeyat/src/addin/host.js"), import("../../../vefeyat/src/addin/taskpane.html")]);
    const shadow = $("vefeyat-host").attachShadow({ mode: "open" });
    const css = document.createElement("link");
    css.rel = "stylesheet";
    css.href = `vefeyat/taskpane.css?v=${__VERSION__}`;
    const styled = new Promise((resolve) => ((css.onload = resolve), (css.onerror = resolve)));
    const body = document.createElement("div");
    body.className = "vf-body";
    body.innerHTML = vefeyatBody(page.default, __VERSION__);
    shadow.append(css, body);
    await styled;
    Object.assign(host, { root: shadow, base: "vefeyat/", embedded: true, visible: vefeyatVisible });
    const { initialise } = await import("../../../vefeyat/src/addin/taskpane.js");
    initialise();
  })();
  return mounted;
}

export function wireVefeyat(): void {
  onShow("vefeyat", () => void mountVefeyat());
}
