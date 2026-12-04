/**
 * Panelin kendi açılır listesi. Word (özellikle Windows'ta) eklenti her Word'e
 * dokunduğunda tarayıcının yerel <select> açılır listesini kapatabiliyor; bu liste
 * sayfanın içinde çizildiği için odak gidip gelse de açık kalır. Uzun listelerde
 * (sûreler, İncil kitapları) üstte süzme kutusu vardır; ok tuşları, Enter, Esc ve
 * harfle atlama çalışır.
 */
import { h } from "./core.js";

export interface PickOption {
  value: string;
  label: string;
  group?: string;
}

export interface Picker extends HTMLDivElement {
  value: string;
}

let openOne: { close: () => void; root: HTMLElement } | null = null;

/** Panelde bir liste açık mı (açıkken Word'den okuma ve yeniden çizim bekler). */
export function pickerOpen(): boolean {
  return Boolean(openOne && openOne.root.isConnected);
}

const fold = (s: string) => s.replace(/[İIı]/g, "i").normalize("NFD").replace(/[̀-ͯʾʿ'’ʿʾ]/g, "").toLowerCase();

export function picker(options: PickOption[], value: string, onChange: (v: string) => void, attrs: { label: string; f?: string; filter?: boolean } ): Picker {
  let current = options.some((o) => o.value === value) ? value : (options[0]?.value ?? "");
  const btn = h("button", { type: "button", class: "pick-btn", "aria-haspopup": "listbox", "aria-expanded": "false", "aria-label": attrs.label });
  const root = h("div", { class: "pick", "data-f": attrs.f }, btn) as Picker;
  const show = () => (btn.textContent = options.find((o) => o.value === current)?.label ?? "");
  show();
  Object.defineProperty(root, "value", {
    get: () => current,
    set: (v: string) => {
      current = v;
      show();
    },
  });

  let list: HTMLElement | null = null;
  let active = 0;
  let visible: PickOption[] = options;

  const choose = (v: string) => {
    close();
    btn.focus();
    if (v === current) return;
    current = v;
    show();
    onChange(v);
  };

  const draw = (ul: HTMLElement) => {
    ul.replaceChildren();
    let group: string | undefined;
    visible.forEach((o, i) => {
      if (o.group && o.group !== group) ul.append(h("li", { class: "pick-group", role: "presentation" }, (group = o.group)));
      const li = h("li", { role: "option", class: i === active ? "on" : "", "aria-selected": String(o.value === current), "data-v": o.value }, o.label);
      li.onmousedown = (e: Event) => e.preventDefault();
      li.onclick = () => choose(o.value);
      ul.append(li);
    });
    if (!visible.length) ul.append(h("li", { class: "pick-none", role: "presentation" }, "Eşleşme yok"));
  };

  const mark = (ul: HTMLElement) => {
    ul.querySelectorAll<HTMLElement>('[role="option"]').forEach((li, i) => {
      li.classList.toggle("on", i === active);
      if (i === active) li.scrollIntoView({ block: "nearest" });
    });
  };

  function close(): void {
    if (!list) return;
    list.remove();
    list = null;
    btn.setAttribute("aria-expanded", "false");
    document.removeEventListener("mousedown", outside, true);
    if (openOne?.root === root) openOne = null;
  }
  const outside = (e: Event) => {
    if (!root.contains(e.target as Node)) close();
  };

  const key = (e: KeyboardEvent, ul: HTMLElement) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      if (!visible.length) return;
      active = (active + (e.key === "ArrowDown" ? 1 : visible.length - 1)) % visible.length;
      mark(ul);
    } else if (e.key === "Enter") {
      e.preventDefault();
      e.stopPropagation();
      const o = visible[active];
      if (o) choose(o.value);
    } else if (e.key === "Escape" || e.key === "Tab") {
      if (e.key === "Escape") e.preventDefault();
      close();
      if (e.key === "Escape") btn.focus();
    }
  };

  function open(): void {
    openOne?.close();
    visible = options;
    active = Math.max(0, options.findIndex((o) => o.value === current));
    const ul = h("ul", { class: "pick-list", role: "listbox", "aria-label": attrs.label });
    const box = h("div", { class: "pick-pop" });
    const longList = attrs.filter ?? options.length > 12;
    let q: HTMLInputElement | null = null;
    if (longList) {
      q = h("input", { type: "search", class: "pick-q", placeholder: "Süz…", "aria-label": `${attrs.label}: süz` });
      q.oninput = () => {
        const w = fold(q!.value.trim());
        visible = w ? options.filter((o) => fold(o.label).includes(w)) : options;
        active = 0;
        draw(ul);
      };
      q.onkeydown = (e) => key(e, ul);
      box.append(q);
    }
    box.append(ul);
    draw(ul);
    root.append(box);
    list = box;
    btn.setAttribute("aria-expanded", "true");
    openOne = { close, root };
    document.addEventListener("mousedown", outside, true);
    mark(ul);
    if (q) q.focus();
    else ul.tabIndex = -1;
    if (!q) {
      ul.onkeydown = (e) => key(e, ul);
      ul.focus();
    }
  }

  btn.onclick = () => (list ? close() : open());
  btn.onkeydown = (e) => {
    if (!list && (e.key === "ArrowDown" || e.key === "ArrowUp" || e.key === " ")) {
      e.preventDefault();
      open();
    } else if (!list && e.key.length === 1 && /\S/.test(e.key)) {
      // Harfle atlama: kapalıyken o harfle başlayan sonraki seçenek.
      const k = fold(e.key);
      const at = options.findIndex((o) => o.value === current);
      const next = [...options.slice(at + 1), ...options.slice(0, at + 1)].find((o) => fold(o.label).replace(/^\d+\s*/, "").startsWith(k));
      if (next) {
        current = next.value;
        show();
        onChange(next.value);
      }
    }
  };
  return root;
}
