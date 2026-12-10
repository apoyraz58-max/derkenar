/** Küçük DOM yardımcıları: innerHTML kullanılmaz, metin her zaman metin düğümü olarak girer. */
export type Kid = Node | string | null | undefined | false;

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, unknown> = {}, ...kids: Kid[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v as EventListener);
    else if (k === "class") el.className = String(v);
    // CSP style-src 'self' style özniteliğini engeller; CSSOM ile verilen biçim serbesttir.
    else if (k === "style") el.style.cssText = String(v);
    else if (k === "dataset") Object.assign(el.dataset, v);
    else if (k === "value" && "value" in el) (el as HTMLInputElement).value = String(v);
    else if (k === "checked" && "checked" in el) (el as HTMLInputElement).checked = Boolean(v);
    else if (v === true) el.setAttribute(k, "");
    else el.setAttribute(k, String(v));
  }
  for (const c of kids) if (c !== null && c !== undefined && c !== false) el.append(typeof c === "string" ? document.createTextNode(c) : c);
  return el;
}

export const $ = <T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document): T => {
  const el = root.querySelector<T>(sel);
  if (!el) throw new Error(`öğe yok: ${sel}`);
  return el;
};

export function clear(el: HTMLElement, ...kids: Kid[]): HTMLElement {
  el.replaceChildren();
  for (const c of kids) if (c !== null && c !== undefined && c !== false) el.append(typeof c === "string" ? document.createTextNode(c) : c);
  return el;
}

/** Simge: yalnız metin karakteri (dış dosya ya da yazı tipi gerekmez). */
export const icon = (ch: string, label?: string) => h("span", { class: "ic", "aria-hidden": label ? undefined : "true", title: label }, ch);
