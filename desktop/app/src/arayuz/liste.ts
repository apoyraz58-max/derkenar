/**
 * Sanal liste: yalnız görünen satırlar çizilir; satırlar işçiden sayfa sayfa (200'er) istenir.
 * 100.000 kayıtlık bir kütüphanede de bellekte yalnız birkaç sayfa ve görünen satırlar bulunur.
 */
import { h } from "./dom.js";

export interface ListRow {
  key: string;
  title: string;
  creator: string;
  year: string;
  itemType: string;
  deleted: boolean;
  files: number;
  notes: number;
  added: string;
  modified: string;
}

export interface Page {
  total: number;
  offset: number;
  rows: ListRow[];
}

export interface Column {
  id: string;
  label: string;
  width: string;
  sort?: string;
  cell(r: ListRow): string;
}

const ROW = 30;
const PAGE = 200;

export class VirtualList {
  readonly el: HTMLElement;
  private readonly head: HTMLElement;
  private readonly scroller: HTMLElement;
  private readonly spacer: HTMLElement;
  private readonly body: HTMLElement;
  private pages = new Map<number, ListRow[] | Promise<void>>();
  private generation = 0;
  total = 0;
  selected = new Set<string>();
  private anchor = -1;
  private focusIndex = -1;
  sort = "title";
  desc = false;

  constructor(
    private readonly columns: Column[],
    private readonly fetchPage: (offset: number, limit: number) => Promise<Page>,
    private readonly onSelect: (keys: string[]) => void,
    private readonly onSort: (sort: string, desc: boolean) => void,
    private readonly onOpen: (key: string) => void,
  ) {
    this.head = h("div", { class: "vl-head", role: "row" });
    this.spacer = h("div", { class: "vl-spacer" });
    this.body = h("div", { class: "vl-body", role: "rowgroup" });
    this.scroller = h("div", { class: "vl-scroll", tabindex: "0", role: "grid", "aria-multiselectable": "true", "aria-label": "Kaynaklar" }, this.spacer, this.body);
    this.el = h("div", { class: "vl" }, this.head, this.scroller);
    this.scroller.addEventListener("scroll", () => this.render());
    this.scroller.addEventListener("keydown", (e) => this.key(e));
    new ResizeObserver(() => this.render()).observe(this.scroller);
    this.drawHead();
  }

  private drawHead() {
    this.head.replaceChildren(
      ...this.columns.map((c) =>
        h("button", {
          class: `vl-th${c.sort === this.sort ? (this.desc ? " desc" : " asc") : ""}`, style: `width:${c.width}`, disabled: !c.sort, role: "columnheader",
          onclick: () => {
            if (!c.sort) return;
            this.desc = c.sort === this.sort ? !this.desc : false;
            this.sort = c.sort;
            this.drawHead();
            this.onSort(this.sort, this.desc);
          },
        }, c.label),
      ),
    );
  }

  setSort(sort: string, desc: boolean) {
    this.sort = sort;
    this.desc = desc;
    this.drawHead();
  }

  /** Görünüm, arama ya da veri değişti: sayfalar bırakılır, seçim (varsa) korunur. */
  async reset(keepScroll = false): Promise<void> {
    const gen = ++this.generation;
    this.pages.clear();
    const first = await this.fetchPage(0, PAGE);
    if (gen !== this.generation) return;
    this.total = first.total;
    this.pages.set(0, first.rows);
    this.spacer.style.height = `${this.total * ROW}px`;
    if (!keepScroll) {
      this.scroller.scrollTop = 0;
      this.focusIndex = -1;
    }
    this.render();
  }

  private rowAt(i: number): ListRow | undefined {
    const p = this.pages.get(Math.floor(i / PAGE));
    return Array.isArray(p) ? p[i % PAGE] : undefined;
  }

  private load(page: number) {
    if (this.pages.has(page)) return;
    const gen = this.generation;
    this.pages.set(page, this.fetchPage(page * PAGE, PAGE).then((p) => {
      if (gen !== this.generation) return;
      this.pages.set(page, p.rows);
      // Uzak sayfalar bellekte birikmesin.
      for (const k of this.pages.keys()) if (Math.abs(k - page) > 6) this.pages.delete(k);
      this.render();
    }));
  }

  render() {
    const top = this.scroller.scrollTop;
    const height = this.scroller.clientHeight || 600;
    const first = Math.max(0, Math.floor(top / ROW) - 5);
    const last = Math.min(this.total, Math.ceil((top + height) / ROW) + 5);
    for (let p = Math.floor(first / PAGE); p <= Math.floor(Math.max(first, last - 1) / PAGE); p++) this.load(p);
    const rows: HTMLElement[] = [];
    for (let i = first; i < last; i++) {
      const r = this.rowAt(i);
      const sel = r ? this.selected.has(r.key) : false;
      rows.push(
        h("div", {
          class: `vl-row${sel ? " sel" : ""}${i === this.focusIndex ? " focus" : ""}${r?.deleted ? " del" : ""}`, role: "row", "aria-selected": String(sel), style: `top:${i * ROW}px`,
          dataset: { i: String(i), key: r?.key ?? "" },
          onmousedown: (e: MouseEvent) => this.click(i, e),
          ondblclick: () => r && this.onOpen(r.key),
        }, ...this.columns.map((c) => h("span", { class: `vl-td c-${c.id}`, style: `width:${c.width}`, role: "gridcell" }, r ? c.cell(r) : "…"))),
      );
    }
    this.body.replaceChildren(...rows);
  }

  private click(i: number, e: MouseEvent) {
    const r = this.rowAt(i);
    if (!r) return;
    if (e.shiftKey && this.anchor >= 0) {
      const [a, b] = [Math.min(this.anchor, i), Math.max(this.anchor, i)];
      if (!(e.ctrlKey || e.metaKey)) this.selected.clear();
      for (let j = a; j <= b; j++) {
        const x = this.rowAt(j);
        if (x) this.selected.add(x.key);
      }
    } else if (e.ctrlKey || e.metaKey) {
      if (this.selected.has(r.key)) this.selected.delete(r.key);
      else this.selected.add(r.key);
      this.anchor = i;
    } else {
      this.selected = new Set([r.key]);
      this.anchor = i;
    }
    this.focusIndex = i;
    this.render();
    this.onSelect([...this.selected]);
  }

  private key(e: KeyboardEvent) {
    const move = (d: number) => {
      const i = Math.max(0, Math.min(this.total - 1, (this.focusIndex < 0 ? -1 : this.focusIndex) + d));
      this.click(i, new MouseEvent("mousedown", { shiftKey: e.shiftKey }));
      const y = i * ROW;
      if (y < this.scroller.scrollTop) this.scroller.scrollTop = y;
      else if (y + ROW > this.scroller.scrollTop + this.scroller.clientHeight) this.scroller.scrollTop = y + ROW - this.scroller.clientHeight;
    };
    if (e.key === "ArrowDown") move(1);
    else if (e.key === "ArrowUp") move(-1);
    else if (e.key === "PageDown") move(Math.floor(this.scroller.clientHeight / ROW));
    else if (e.key === "PageUp") move(-Math.floor(this.scroller.clientHeight / ROW));
    else if (e.key === "Home") move(-this.total);
    else if (e.key === "End") move(this.total);
    else if (e.key === "a" && (e.ctrlKey || e.metaKey)) {
      // Bütün liste seçimi sayfaları aşar: yalnız yüklü satırlar değil, işçiden anahtar istenir.
      e.preventDefault();
      this.onSelect(["*"]);
      return;
    } else return;
    e.preventDefault();
  }

  selectKeys(keys: string[]) {
    this.selected = new Set(keys);
    this.render();
  }

  focus() {
    this.scroller.focus();
  }
}
