/**
 * PDF okuyucusu (Adım 9A): sekmeli, bölünebilir görünüm; küçük resimler, içindekiler, yer
 * imleri; metin seçimi, renkli işaret, alt çizgi, metne ve sayfaya bağlı açıklama; PDF içinde
 * arama; seçili pasajdan kaynaklı fiş; basılı sayfa düzeltmesi; cilt ve eser bağlantısı.
 *
 * - PDF, `kunye://app/ek/<anahtar>` adresinden HTTP Range ile parça parça okunur
 *   (`RangeTransport`): dosyanın tamamı belleğe alınmaz, yalnız görünen sayfaların gerektirdiği
 *   baytlar istenir. Görünmeyen sayfaların tuvalleri bırakılır (en fazla `KEEP` sayfa çizili).
 * - Özgün PDF'ye yazılmaz; işaretler ayrı kayıtlardır ve PDF kullanıcı uzayında saklanır.
 * - Sayfa göstergesinde basılı sayfa ile fiziksel sayfa ayrıdır; basılı numarası bilinmeyen
 *   sayfada yalnız fiziksel sayfa gösterilir (numara uydurulmaz).
 * - Metin katmanı pdf.js'in TextLayer'ıdır; Arapça satırların yönü PDF'den gelir, arayüzdeki
 *   metin alanları `dir="auto"` taşır.
 */
import type { PDFDocumentProxy, PDFPageProxy, PageViewport } from "pdfjs-dist";
import { type LabelStyle, type PageMap, printedPage, setPrintedFrom, fromPdfLabels } from "../../../../src/core/pagemap.js";
import { foldText } from "../../../kutuphane/katla.js";
import { bridge, call, notify } from "./api.js";
import { clear, h } from "./dom.js";

type PdfJs = typeof import("pdfjs-dist");
type Rect = [number, number, number, number];
type Color = "sari" | "yesil" | "mavi" | "pembe" | "turuncu" | "mor";
export const COLORS: Record<Color, { hex: string; label: string }> = {
  sari: { hex: "#ffd400", label: "Sarı" }, yesil: { hex: "#5fb236", label: "Yeşil" }, mavi: { hex: "#2ea8e5", label: "Mavi" },
  pembe: { hex: "#ff6666", label: "Pembe" }, turuncu: { hex: "#f19837", label: "Turuncu" }, mor: { hex: "#a28ae5", label: "Mor" },
};

export interface Annotation {
  key: string; attachmentKey: string; itemKey: string; type: "highlight" | "underline" | "note" | "bookmark";
  color?: Color; page: number; rects: Rect[]; text?: string; comment?: string; dateAdded: string; dateModified: string;
}
interface DocumentInfo { attachmentKey: string; itemKey: string; workKey?: string; volume?: string; pageMap: PageMap; pages?: number; sha256?: string; fileName?: string }
interface TextState { state?: string; indexedPages?: number; pages?: number; empty?: number[]; running?: boolean; queued?: boolean; ocrPages?: number }
interface Snippet { text: string; hit: boolean }
interface TextHit { attachmentKey: string; itemKey: string; page: number; source: string; snippet: Snippet[]; count: number }
export interface TextSearch { hits: TextHit[]; documents: { attachmentKey: string; itemKey: string; pages: number }[]; total: number; truncated: boolean; tooShort: boolean; items: Record<string, { title: string; creator: string; year: string }> }

/** Görünür sayfanın çevresinde çizili tutulan en fazla sayfa. */
const KEEP = 10;
const ZOOMS = [0.5, 0.67, 0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2, 2.5, 3];

let lib: Promise<PdfJs> | null = null;
/** pdf.js arayüzle birlikte değil, ilk PDF açılınca yüklenir. */
export function pdfjs(): Promise<PdfJs> {
  return (lib ??= (async () => {
    const url = new URL("pdfjs/pdf.min.mjs", location.href).href;
    const m = (await import(url)) as PdfJs;
    m.GlobalWorkerOptions.workerSrc = new URL("pdfjs/pdf.worker.min.mjs", location.href).href;
    return m;
  })());
}

/** pdf.js'e veriyi parça parça veren aktarım: her istek bir HTTP Range isteğidir. */
async function openRanged(m: PdfJs, url: string): Promise<{ pdf: PDFDocumentProxy; stats: { requests: number; bytes: number; size: number } }> {
  const head = await fetch(url, { method: "HEAD" });
  if (!head.ok) throw new Error("PDF dosyası okunamadı.");
  const size = Number(head.headers.get("content-length") ?? 0);
  const stats = { requests: 0, bytes: 0, size };
  const first = Math.min(size, 65536);
  const r0 = await fetch(url, { headers: { Range: `bytes=0-${first - 1}` } });
  const init = new Uint8Array(await r0.arrayBuffer());
  stats.requests++; stats.bytes += init.byteLength;
  const transport = new m.PDFDataRangeTransport(size, init);
  transport.requestDataRange = (begin: number, end: number) => {
    void fetch(url, { headers: { Range: `bytes=${begin}-${end - 1}` } })
      .then((r) => r.arrayBuffer())
      .then((b) => { stats.requests++; stats.bytes += b.byteLength; transport.onDataRange(begin, new Uint8Array(b)); })
      .catch(() => undefined);
  };
  const base = new URL("pdfjs/", location.href).href;
  const task = m.getDocument({
    range: transport, length: size, rangeChunkSize: 65536, disableAutoFetch: true, disableStream: true,
    isEvalSupported: false, enableXfa: false, cMapUrl: base + "cmaps/", cMapPacked: true, standardFontDataUrl: base + "standard_fonts/",
  });
  return { pdf: await task.promise, stats };
}

/** Açık bir PDF: bölmeler aynı belge nesnesini paylaşır. */
export class OpenDoc {
  pdf!: PDFDocumentProxy;
  info!: DocumentInfo;
  annotations: Annotation[] = [];
  text: TextState = {};
  title = "";
  labels: string[] | null = null;
  stats = { requests: 0, bytes: 0, size: 0 };
  readonly views = new Set<PdfView>();
  constructor(readonly itemKey: string, readonly att: string) {}

  async load(): Promise<void> {
    const t = performance.now();
    const r = await call<{ url: string; document: DocumentInfo; annotations: Annotation[]; text: TextState }>("pdfOpen", this.itemKey, this.att);
    this.info = r.document;
    this.annotations = r.annotations;
    this.text = r.text;
    const sum = await call<Record<string, { title: string; creator: string; year: string }>>("summaries", [this.itemKey]);
    const s = sum[this.itemKey];
    this.title = [s?.creator, s?.title].filter(Boolean).join(", ") || r.document.fileName || "PDF";
    // Aynı kaynağın birden çok PDF'si (ciltler) sekmede ayırt edilsin.
    this.title += this.info.volume ? ` (c. ${this.info.volume})` : r.document.fileName ? ` · ${r.document.fileName}` : "";
    const opened = await openRanged(await pdfjs(), r.url);
    this.pdf = opened.pdf;
    this.stats = opened.stats;
    this.labels = await this.pdf.getPageLabels().catch(() => null);
    (window as unknown as { __kunyePdf?: Record<string, unknown> }).__kunyePdf = { ms: Math.round(performance.now() - t), pages: this.pdf.numPages, stats: this.stats };
  }

  printed(page: number): string {
    return printedPage(this.info.pageMap, page);
  }
  /** "s. 12 (fiz. 16)" ya da basılı numara yoksa "fiz. 16". */
  pageLabel(page: number): string {
    const p = this.printed(page);
    return p && p !== String(page) ? `s. ${p} · fiz. ${page}` : p ? `s. ${p}` : `fiz. ${page} (numarasız)`;
  }
  async refresh(what: "annotations" | "document" | "all" = "all"): Promise<void> {
    if (what !== "document") this.annotations = await call<Annotation[]>("annotations", this.att);
    if (what !== "annotations") this.info = await call<DocumentInfo>("pdfDocument", this.itemKey, this.att);
    for (const v of this.views) v.redrawAnnotations();
  }
}

interface PageSlot {
  n: number;
  el: HTMLElement;
  canvas?: HTMLCanvasElement;
  text?: HTMLElement;
  ann: HTMLElement;
  viewport?: PageViewport;
  page?: PDFPageProxy;
  rendering?: Promise<void>;
  scale?: number;
  used: number;
}

/** Bir bölmede tek PDF'nin görünümü. */
export class PdfView {
  readonly el: HTMLElement;
  private readonly pages: HTMLElement;
  private readonly side: HTMLElement;
  private readonly sideBody: HTMLElement;
  private readonly pageInput: HTMLInputElement;
  private readonly pageInfo: HTMLElement;
  private readonly findBox: HTMLInputElement;
  private readonly menu: HTMLElement;
  private slots: PageSlot[] = [];
  private zoom = 1;
  /** Genişliğe sığdırma kipi: bölme genişleyip daralınca yakınlık yeniden hesaplanır. */
  private fit = true;
  private ro: ResizeObserver | null = null;
  private base = { w: 612, h: 792 };
  private io!: IntersectionObserver;
  private current = 1;
  private sideTab: "kucuk" | "icindekiler" | "isaretler" | "arama" = "kucuk";
  private find: { query: string; words: string[]; result: TextSearch | null } = { query: "", words: [], result: null };
  private color: Color = "sari";
  private thumbsIo: IntersectionObserver | null = null;
  private ready: Promise<void>;

  constructor(readonly doc: OpenDoc, startPage = 1) {
    this.pages = h("div", { class: "pdf-pages", tabindex: "0" });
    this.sideBody = h("div", { class: "pdf-side-body" });
    this.side = h("div", { class: "pdf-side" },
      h("div", { class: "pdf-side-tabs", role: "tablist" },
        ...([["kucuk", "Sayfalar"], ["icindekiler", "İçindekiler"], ["isaretler", "İşaretler"], ["arama", "Arama"]] as const).map(([k, l]) =>
          h("button", { class: "pdf-side-tab", "data-k": k, role: "tab", onclick: () => this.showSide(k) }, l))),
      this.sideBody);
    this.pageInput = h("input", { type: "text", class: "pdf-page-input", "aria-label": "Sayfa (basılı numara ya da f12 biçiminde fiziksel)", title: "Basılı sayfa numarası; fiziksel sayfa için f ile (f12)" });
    this.pageInfo = h("span", { class: "pdf-page-info muted" });
    this.findBox = h("input", { type: "search", class: "pdf-find", placeholder: "Bu PDF'de ara", "aria-label": "Bu PDF'de ara", dir: "auto" });
    this.menu = h("div", { class: "pdf-menu", hidden: true, role: "menu" });
    const colorBtns = (Object.keys(COLORS) as Color[]).map((c) => h("button", { class: `swatch${c === this.color ? " on" : ""}`, "data-c": c, title: `${COLORS[c].label} renk`, "aria-label": `${COLORS[c].label} renk`, style: `background:${COLORS[c].hex}`, onclick: () => { this.color = c; for (const b of this.el.querySelectorAll<HTMLElement>(".pdf-toolbar .swatch")) b.classList.toggle("on", b.dataset.c === c); } }));
    const toolbar = h("div", { class: "pdf-toolbar" },
      h("button", { class: "btn small", title: "Yan paneli aç/kapat", onclick: () => this.el.classList.toggle("no-side") }, "☰"),
      h("button", { class: "btn small", title: "Önceki sayfa", onclick: () => this.go(this.current - 1) }, "‹"),
      this.pageInput, this.pageInfo,
      h("button", { class: "btn small", title: "Sonraki sayfa", onclick: () => this.go(this.current + 1) }, "›"),
      h("span", { class: "sep" }),
      h("button", { class: "btn small", title: "Uzaklaştır", onclick: () => this.setZoom(ZOOMS[Math.max(0, ZOOMS.findIndex((z) => z >= this.zoom) - 1)]!) }, "−"),
      h("button", { class: "btn small pdf-zoom", title: "Sayfa genişliğine sığdır", onclick: () => this.fitWidth() }, "100%"),
      h("button", { class: "btn small", title: "Yakınlaştır", onclick: () => this.setZoom(ZOOMS.find((z) => z > this.zoom) ?? this.zoom) }, "+"),
      h("span", { class: "sep" }),
      ...colorBtns,
      h("span", { class: "sep" }),
      h("button", { class: "btn small", title: "Bu sayfaya yer imi", onclick: () => void this.addBookmark() }, "🔖"),
      h("button", { class: "btn small", title: "Bu sayfaya not", onclick: () => void this.editNote(null, this.current) }, "✎ Not"),
      h("span", { class: "grow" }),
      this.findBox,
      h("button", { class: "btn small", title: "Belge ayarları: basılı sayfa, cilt, eser, işaretlerin aktarımı, metin tanıma", onclick: () => this.settings() }, "⚙"));
    this.el = h("div", { class: "pdf-view" }, toolbar, h("div", { class: "pdf-body" }, this.side, this.pages), this.menu);
    this.doc.views.add(this);
    this.ready = this.build(startPage);
    this.pageInput.addEventListener("keydown", (e) => { if (e.key === "Enter") this.goLabel(this.pageInput.value); });
    let ft = 0;
    this.findBox.addEventListener("keydown", (e) => {
      if (e.key === "Enter") { e.preventDefault(); if (this.find.query === this.findBox.value.trim() && this.find.result) this.nextHit(e.shiftKey ? -1 : 1); else void this.search(this.findBox.value); }
      if (e.key === "Escape") { this.findBox.value = ""; void this.search(""); }
    });
    this.findBox.addEventListener("input", () => { clearTimeout(ft); ft = window.setTimeout(() => void this.search(this.findBox.value), 350); });
    this.pages.addEventListener("scroll", () => this.onScroll(), { passive: true });
    this.pages.addEventListener("mouseup", (e) => window.setTimeout(() => this.onMouseUp(e), 0));
    this.pages.addEventListener("mousedown", (e) => { if (!this.menu.contains(e.target as Node)) this.menu.hidden = true; });
    this.pages.addEventListener("keydown", (e) => {
      if (e.key === "PageDown" || (e.key === "ArrowRight" && !e.shiftKey)) { e.preventDefault(); this.go(this.current + 1); }
      if (e.key === "PageUp" || (e.key === "ArrowLeft" && !e.shiftKey)) { e.preventDefault(); this.go(this.current - 1); }
      if ((e.ctrlKey || e.metaKey) && e.key === "f") { e.preventDefault(); this.findBox.focus(); }
    });
  }

  whenReady(): Promise<void> {
    return this.ready;
  }

  destroy(): void {
    this.io?.disconnect();
    this.ro?.disconnect();
    this.thumbsIo?.disconnect();
    for (const s of this.slots) this.release(s);
    this.doc.views.delete(this);
  }

  private async build(startPage: number): Promise<void> {
    const p1 = await this.doc.pdf.getPage(1);
    const v = p1.getViewport({ scale: 1 });
    this.base = { w: v.width, h: v.height };
    this.io = new IntersectionObserver((ents) => {
      for (const e of ents) {
        const s = this.slots[Number((e.target as HTMLElement).dataset.n) - 1];
        if (s && e.isIntersecting) void this.render(s);
      }
    }, { root: this.pages, rootMargin: "800px 0px" });
    const frag = document.createDocumentFragment();
    for (let n = 1; n <= this.doc.pdf.numPages; n++) {
      const ann = h("div", { class: "pdf-ann" });
      const el = h("div", { class: "pdf-page", "data-n": String(n), "aria-label": this.doc.pageLabel(n) }, ann, h("div", { class: "pdf-page-no muted" }, this.doc.pageLabel(n)));
      this.slots.push({ n, el, ann, used: 0 });
      frag.append(el);
    }
    this.pages.append(frag);
    // Pencere çizildikten sonra genişliğe sığdır.
    await new Promise((r) => requestAnimationFrame(() => r(null)));
    this.fitWidth(false);
    let lastW = this.pages.clientWidth, rt = 0;
    this.ro = new ResizeObserver(() => {
      const w = this.pages.clientWidth;
      if (!this.fit || !w || Math.abs(w - lastW) < 8) return;
      lastW = w;
      clearTimeout(rt);
      rt = window.setTimeout(() => this.fitWidth(), 120);
    });
    this.ro.observe(this.pages);
    for (const s of this.slots) this.io.observe(s.el);
    this.showSide(this.sideTab);
    this.go(Math.min(Math.max(startPage, 1), this.doc.pdf.numPages), false);
  }

  private sizeSlots(): void {
    for (const s of this.slots) {
      const vp = s.viewport ? s.viewport : null;
      const w = vp ? vp.width / (s.scale ?? 1) * this.zoom : this.base.w * this.zoom;
      const hh = vp ? vp.height / (s.scale ?? 1) * this.zoom : this.base.h * this.zoom;
      s.el.style.width = `${Math.floor(w)}px`;
      s.el.style.height = `${Math.floor(hh)}px`;
    }
  }

  setZoom(z: number, keep = true): void {
    const page = this.current;
    this.fit = false;
    this.zoom = Math.min(Math.max(z, 0.25), 4);
    (this.el.querySelector(".pdf-zoom") as HTMLElement).textContent = `${Math.round(this.zoom * 100)}%`;
    for (const s of this.slots) this.release(s, true);
    this.sizeSlots();
    if (keep) this.go(page, false);
    for (const s of this.slots) if (this.near(s)) void this.render(s);
  }

  fitWidth(keep = true): void {
    const w = this.pages.clientWidth - 48; // iki yan boşluk ve dikey kaydırma çubuğu
    this.setZoom(w > 100 ? w / this.base.w : 1, keep);
    this.fit = true;
  }

  private near(s: PageSlot): boolean {
    const top = this.pages.scrollTop, bottom = top + this.pages.clientHeight;
    return s.el.offsetTop + s.el.offsetHeight > top - 800 && s.el.offsetTop < bottom + 800;
  }

  /** Bir sayfayı tuval ve metin katmanıyla çizer; sınırı aşınca en eski uzak sayfayı bırakır. */
  private async render(s: PageSlot): Promise<void> {
    s.used = performance.now();
    if (s.rendering) return s.rendering;
    if (s.canvas && s.scale === this.zoom) return;
    const scale = this.zoom;
    s.rendering = (async () => {
      const m = await pdfjs();
      const page = s.page ?? (await this.doc.pdf.getPage(s.n));
      s.page = page;
      const vp = page.getViewport({ scale });
      const dpr = window.devicePixelRatio || 1;
      const canvas = h("canvas", { class: "pdf-canvas" });
      canvas.width = Math.floor(vp.width * dpr);
      canvas.height = Math.floor(vp.height * dpr);
      canvas.style.width = `${Math.floor(vp.width)}px`;
      canvas.style.height = `${Math.floor(vp.height)}px`;
      const ctx = canvas.getContext("2d", { alpha: false })!;
      await page.render({ canvasContext: ctx, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined }).promise;
      if (scale !== this.zoom) return;
      const text = h("div", { class: "textLayer" });
      s.el.style.setProperty("--scale-factor", String(scale));
      const tl = new m.TextLayer({ textContentSource: page.streamTextContent({ includeMarkedContent: true, disableNormalization: true }), container: text, viewport: vp });
      await tl.render();
      s.canvas?.remove();
      s.text?.remove();
      s.canvas = canvas;
      s.text = text;
      s.viewport = vp;
      s.scale = scale;
      s.el.style.width = `${Math.floor(vp.width)}px`;
      s.el.style.height = `${Math.floor(vp.height)}px`;
      s.el.prepend(canvas);
      s.el.append(text);
      this.drawAnnotations(s);
      this.markFind(s);
    })().finally(() => { s.rendering = undefined; });
    await s.rendering;
    const drawn = this.slots.filter((x) => x.canvas);
    if (drawn.length > KEEP) for (const x of drawn.sort((a, b) => a.used - b.used).slice(0, drawn.length - KEEP)) if (!this.near(x)) this.release(x);
  }

  private release(s: PageSlot, keepPage = false): void {
    if (s.canvas) { s.canvas.width = 0; s.canvas.height = 0; s.canvas.remove(); }
    s.text?.remove();
    s.canvas = undefined;
    s.text = undefined;
    s.scale = undefined;
    if (!keepPage && s.page) { s.page.cleanup(); s.page = undefined; }
  }

  private onScroll(): void {
    const mid = this.pages.scrollTop + this.pages.clientHeight / 3;
    let lo = 0, hi = this.slots.length - 1;
    while (lo < hi) {
      const m = (lo + hi + 1) >> 1;
      if (this.slots[m]!.el.offsetTop <= mid) lo = m; else hi = m - 1;
    }
    const n = lo + 1;
    if (n !== this.current) { this.current = n; this.showPage(); }
  }

  private showPage(): void {
    const p = this.doc.printed(this.current);
    this.pageInput.value = p || `f${this.current}`;
    this.pageInfo.textContent = `${p && p !== String(this.current) ? `fiz. ${this.current} / ` : ""}${this.doc.pdf.numPages}`;
    this.pageInfo.title = this.doc.pageLabel(this.current);
    for (const t of this.sideBody.querySelectorAll<HTMLElement>(".thumb")) t.classList.toggle("on", Number(t.dataset.n) === this.current);
  }

  go(n: number, smooth = true): void {
    const s = this.slots[Math.min(Math.max(n, 1), this.slots.length) - 1];
    if (!s) return;
    // Yakın sayfaya yumuşak, uzağa anında (yumuşak kaydırma sırasında ara sayfalar çizilmesin).
    this.pages.scrollTo({ top: s.el.offsetTop - 8, behavior: smooth && Math.abs(s.n - this.current) <= 3 ? "smooth" : "instant" });
    this.current = s.n;
    this.showPage();
  }

  /** Kullanıcının yazdığı sayfa: basılı numara ("12", "xiv") ya da fiziksel ("f12"). */
  goLabel(v: string): void {
    const t = v.trim();
    const phys = /^f(\d+)$/i.exec(t);
    if (phys) return this.go(Number(phys[1]));
    for (let n = 1; n <= this.doc.pdf.numPages; n++) if (this.doc.printed(n).toLowerCase() === t.toLowerCase()) return this.go(n);
    notify(`"${t}" basılı sayfası bu PDF'de yok. Fiziksel sayfa için f12 yazın.`, "warning");
  }

  // ---------------------------------------------------------------- işaretler

  redrawAnnotations(): void {
    for (const s of this.slots) {
      s.el.querySelector(".pdf-page-no")!.textContent = this.doc.pageLabel(s.n);
      if (s.canvas) this.drawAnnotations(s);
    }
    this.showPage();
    if (this.sideTab === "isaretler" || this.sideTab === "kucuk") this.showSide(this.sideTab);
  }

  private drawAnnotations(s: PageSlot): void {
    const vp = s.viewport;
    if (!vp) return;
    const kids: HTMLElement[] = [];
    for (const a of this.doc.annotations) {
      if (a.page !== s.n) continue;
      const c = COLORS[a.color ?? "sari"].hex;
      if (a.type === "highlight" || a.type === "underline") {
        for (const r of a.rects) {
          const [x1, y1, x2, y2] = vp.convertToViewportRectangle(r);
          const box = h("div", { class: `ann ann-${a.type}${a.comment ? " has-comment" : ""}`, "data-key": a.key, title: a.comment || a.text || "" });
          box.style.left = `${Math.min(x1, x2)}px`;
          box.style.top = `${Math.min(y1, y2)}px`;
          box.style.width = `${Math.abs(x2 - x1)}px`;
          box.style.height = `${Math.abs(y2 - y1)}px`;
          box.style.setProperty("--c", c);
          kids.push(box);
        }
      } else if (a.type === "note") {
        const [x, y] = a.rects[0] ? vp.convertToViewportPoint(a.rects[0][0], a.rects[0][3]) : [vp.width - 28, 6];
        const pin = h("button", { class: "ann-note", "data-key": a.key, title: a.comment || "Not", "aria-label": `Not: ${a.comment ?? ""}`, onclick: () => void this.editNote(a, a.page) }, "✎");
        pin.style.left = `${x}px`;
        pin.style.top = `${y}px`;
        pin.style.setProperty("--c", c);
        kids.push(pin);
      } else if (a.type === "bookmark") {
        kids.push(h("div", { class: "ann-bookmark", title: "Yer imi" }, "🔖"));
      }
    }
    clear(s.ann, ...kids);
  }

  /** Seçimden PDF uzayında dikdörtgenler; satır satır birleştirilir. */
  private selectionRects(): { page: number; rects: Rect[]; text: string }[] {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return [];
    const range = sel.getRangeAt(0);
    const out = new Map<number, Rect[]>();
    for (const r of range.getClientRects()) {
      if (r.width < 1 || r.height < 1) continue;
      const s = this.slots.find((x) => { const b = x.el.getBoundingClientRect(); return x.viewport && r.top + r.height / 2 >= b.top && r.top + r.height / 2 <= b.bottom && r.left + 1 >= b.left && r.right - 1 <= b.right; });
      if (!s?.viewport) continue;
      const b = s.el.getBoundingClientRect();
      const [ax, ay] = s.viewport.convertToPdfPoint(r.left - b.left, r.bottom - b.top);
      const [bx, by] = s.viewport.convertToPdfPoint(r.right - b.left, r.top - b.top);
      const rect: Rect = [Math.min(ax, bx), Math.min(ay, by), Math.max(ax, bx), Math.max(ay, by)].map((x) => Math.round(x * 100) / 100) as Rect;
      const list = out.get(s.n) ?? [];
      const same = list.find((q) => Math.abs(q[1] - rect[1]) < 2 && Math.abs(q[3] - rect[3]) < 2 && rect[0] <= q[2] + 3 && rect[2] >= q[0] - 3);
      if (same) { same[0] = Math.min(same[0], rect[0]); same[2] = Math.max(same[2], rect[2]); }
      else list.push(rect);
      out.set(s.n, list);
    }
    const text = sel.toString().replace(/\s+/g, " ").trim();
    return [...out].sort((a, b) => a[0] - b[0]).map(([page, rects]) => ({ page, rects: rects.slice(0, 300), text }));
  }

  private onMouseUp(e: MouseEvent): void {
    if (this.menu.contains(e.target as Node)) return;
    const parts = this.selectionRects();
    if (!parts.length || !parts[0]!.text) {
      // Seçim yoksa: tıklanan işaret açılır.
      const hit = (e.target as HTMLElement).closest?.(".pdf-page");
      if (hit) {
        const s = this.slots[Number((hit as HTMLElement).dataset.n) - 1]!;
        const a = this.annotationAt(s, e.clientX, e.clientY);
        if (a) this.annotationMenu(a, e.clientX, e.clientY);
      }
      return;
    }
    const text = parts[0]!.text;
    const bodyBox = this.el.getBoundingClientRect();
    clear(this.menu,
      ...(Object.keys(COLORS) as Color[]).map((c) => h("button", { class: "swatch", title: `${COLORS[c].label} işaretle`, "aria-label": `${COLORS[c].label} işaretle`, style: `background:${COLORS[c].hex}`, onclick: () => void this.annotate(parts, "highlight", c) })),
      h("button", { class: "btn small", title: "Altını çiz", onclick: () => void this.annotate(parts, "underline", this.color) }, "A̲"),
      h("button", { class: "btn small", title: "İşaretle ve açıklama yaz", onclick: () => void this.annotate(parts, "highlight", this.color, true) }, "💬"),
      h("button", { class: "btn small primary", title: "Seçili pasajdan kaynaklı fiş", onclick: () => { this.menu.hidden = true; void this.makeFis(parts, text); } }, "Fiş"),
      h("button", { class: "btn small", title: "Kopyala", onclick: () => { void navigator.clipboard.writeText(text); this.menu.hidden = true; } }, "⧉"));
    this.menu.hidden = false;
    this.menu.style.left = `${Math.max(4, Math.min(e.clientX - bodyBox.left - 100, bodyBox.width - 330))}px`;
    this.menu.style.top = `${Math.max(40, e.clientY - bodyBox.top + 12)}px`;
  }

  private annotationAt(s: PageSlot, x: number, y: number): Annotation | undefined {
    if (!s.viewport) return undefined;
    const b = s.el.getBoundingClientRect();
    const [px, py] = s.viewport.convertToPdfPoint(x - b.left, y - b.top);
    return this.doc.annotations.find((a) => a.page === s.n && a.rects.some((r) => px >= r[0] - 1 && px <= r[2] + 1 && py >= r[1] - 1 && py <= r[3] + 1));
  }

  private async annotate(parts: { page: number; rects: Rect[]; text: string }[], type: "highlight" | "underline", color: Color, withComment = false): Promise<Annotation[]> {
    this.menu.hidden = true;
    const saved: Annotation[] = [];
    try {
      for (const p of parts) saved.push(await call<Annotation>("saveAnnotation", { attachmentKey: this.doc.att, itemKey: this.doc.itemKey, type, color, page: p.page, rects: p.rects, text: parts.length > 1 ? undefined : p.text }));
      if (parts.length > 1) await call("saveAnnotation", { ...saved[0], text: parts[0]!.text });
    } catch (e) {
      notify((e as Error).message, "error");
      return saved;
    }
    window.getSelection()?.removeAllRanges();
    await this.doc.refresh("annotations");
    if (withComment && saved[0]) this.editComment(saved[0]);
    return saved;
  }

  private annotationMenu(a: Annotation, x: number, y: number): void {
    const box = this.el.getBoundingClientRect();
    clear(this.menu,
      ...(a.type === "highlight" || a.type === "underline" ? (Object.keys(COLORS) as Color[]).map((c) => h("button", { class: `swatch${a.color === c ? " on" : ""}`, title: COLORS[c].label, "aria-label": COLORS[c].label, style: `background:${COLORS[c].hex}`, onclick: () => void this.update(a, { color: c }) })) : []),
      a.type === "highlight" || a.type === "underline" ? h("button", { class: "btn small", title: a.type === "highlight" ? "Alt çizgiye çevir" : "İşarete çevir", onclick: () => void this.update(a, { type: a.type === "highlight" ? "underline" : "highlight" }) }, a.type === "highlight" ? "A̲" : "▮") : null,
      h("button", { class: "btn small", title: "Açıklama", onclick: () => { this.menu.hidden = true; this.editComment(a); } }, "💬"),
      a.text ? h("button", { class: "btn small primary", title: "Bu pasajdan fiş", onclick: () => { this.menu.hidden = true; void this.makeFis([{ page: a.page, rects: a.rects, text: a.text! }], a.text!, a); } }, "Fiş") : null,
      h("button", { class: "btn small danger", title: "İşareti sil", onclick: () => void this.remove(a) }, "Sil"));
    this.menu.hidden = false;
    this.menu.style.left = `${Math.max(4, Math.min(x - box.left - 100, box.width - 330))}px`;
    this.menu.style.top = `${Math.max(40, y - box.top + 12)}px`;
  }

  private async update(a: Annotation, patch: Partial<Annotation>): Promise<void> {
    this.menu.hidden = true;
    try { await call("saveAnnotation", { ...a, ...patch }); await this.doc.refresh("annotations"); } catch (e) { notify((e as Error).message, "error"); }
  }

  private async remove(a: Annotation): Promise<void> {
    this.menu.hidden = true;
    await call("deleteAnnotation", a.key);
    await this.doc.refresh("annotations");
    notify("İşaret silindi.", "success");
  }

  private editComment(a: Annotation): void {
    const ta = h("textarea", { rows: "5", dir: "auto", "aria-label": "Açıklama" }, a.comment ?? "");
    modal("Açıklama", h("div", { class: "form" }, a.text ? h("blockquote", { dir: "auto" }, a.text) : null, ta), [
      { label: "Kaydet", primary: true, run: async () => { await call("saveAnnotation", { ...a, comment: ta.value }); await this.doc.refresh("annotations"); } },
    ]);
    ta.focus();
  }

  /** Sayfaya bağlı not: yeni (a=null) ya da var olanın düzenlenmesi. */
  private async editNote(a: Annotation | null, page: number): Promise<void> {
    const ta = h("textarea", { rows: "6", dir: "auto", "aria-label": "Sayfa notu" }, a?.comment ?? "");
    modal(`Sayfa notu · ${this.doc.pageLabel(page)}`, h("div", { class: "form" }, ta), [
      ...(a ? [{ label: "Sil", danger: true, run: async () => { await call("deleteAnnotation", a.key); await this.doc.refresh("annotations"); } }] : []),
      { label: "Kaydet", primary: true, run: async (): Promise<boolean | void> => {
        if (!ta.value.trim()) { notify("Not boş.", "warning"); return false; }
        await call("saveAnnotation", { ...(a ?? { attachmentKey: this.doc.att, itemKey: this.doc.itemKey, type: "note", page, rects: [], color: this.color }), comment: ta.value });
        await this.doc.refresh("annotations");
      } },
    ]);
    ta.focus();
  }

  private async addBookmark(): Promise<void> {
    const have = this.doc.annotations.find((a) => a.type === "bookmark" && a.page === this.current);
    if (have) { await call("deleteAnnotation", have.key); notify("Yer imi kaldırıldı.", "info"); }
    else { await call("saveAnnotation", { attachmentKey: this.doc.att, itemKey: this.doc.itemKey, type: "bookmark", page: this.current, rects: [] }); notify(`Yer imi: ${this.doc.pageLabel(this.current)}`, "success"); }
    await this.doc.refresh("annotations");
  }

  // ---------------------------------------------------------------- fiş

  private async makeFis(parts: { page: number; rects: Rect[]; text: string }[], text: string, existing?: Annotation): Promise<void> {
    const first = parts[0]!.page, last = parts[parts.length - 1]!.page;
    const p1 = this.doc.printed(first), p2 = this.doc.printed(last);
    const page = !p1 ? "" : first === last || !p2 ? p1 : `${p1}-${p2}`;
    const quote = h("textarea", { rows: "6", dir: "auto", "aria-label": "Pasaj" }, text);
    const pageIn = h("input", { type: "text", value: page, "aria-label": "Basılı sayfa", placeholder: "bilinmiyor" });
    const volIn = h("input", { type: "text", value: this.doc.info.volume ?? "", "aria-label": "Cilt", placeholder: "—" });
    const comment = h("textarea", { rows: "3", dir: "auto", "aria-label": "Açıklama" });
    const tags = h("input", { type: "text", "aria-label": "Etiketler", placeholder: "virgülle ayırın" });
    const mark = h("input", { type: "checkbox", checked: !existing, "aria-label": "Pasajı işaretle" });
    const preview = h("p", { class: "preview", "aria-live": "polite" });
    const warn = h("p", { class: "muted" }, page ? `Fiziksel sayfa: ${first}${last !== first ? `-${last}` : ""}` : `Bu sayfanın basılı numarası bilinmiyor (fiziksel ${first}). Atıfa sayfa yazılmaz; ⚙ Belge ayarlarından basılı sayfa düzeltilebilir.`);
    const refresh = async () => {
      try {
        const html = await call<string>("cite", this.doc.itemKey, { ...(pageIn.value.trim() ? { locator: pageIn.value.trim(), label: "page" } : {}), ...(volIn.value.trim() ? { volume: volIn.value.trim() } : {}) });
        preview.textContent = new DOMParser().parseFromString(`<body>${html}`, "text/html").body.textContent ?? "";
      } catch (e) { preview.textContent = (e as Error).message; }
    };
    pageIn.addEventListener("input", () => void refresh());
    volIn.addEventListener("input", () => void refresh());
    void refresh();
    modal("Fiş oluştur", h("div", { class: "form" },
      h("label", {}, "Pasaj", quote),
      h("div", { class: "inline-form" }, h("label", {}, "Basılı sayfa", pageIn), h("label", {}, "Cilt", volIn)), warn,
      h("label", {}, "Açıklama", comment), h("label", {}, "Etiketler", tags),
      h("label", { class: "check" }, mark, " Pasajı PDF'de işaretle"),
      h("div", { class: "muted" }, "Atıf önizlemesi"), preview), [
      { label: "Fişi kaydet", primary: true, run: async () => {
        let ann = existing;
        if (mark.checked && !ann) ann = (await this.annotate(parts, "highlight", this.color))[0];
        await call("saveFis", { itemKey: this.doc.itemKey, attachmentKey: this.doc.att, ...(ann ? { annotationKey: ann.key } : {}), quote: quote.value, comment: comment.value, page: pageIn.value.trim(), volume: volIn.value.trim(), physicalPage: first, tags: tags.value.split(",").map((t) => t.trim()).filter(Boolean) });
        notify("Fiş kaydedildi.", "success");
      } },
    ]);
  }

  // ---------------------------------------------------------------- yan panel

  showSide(k: PdfView["sideTab"]): void {
    this.sideTab = k;
    for (const b of this.side.querySelectorAll<HTMLElement>(".pdf-side-tab")) { b.classList.toggle("on", b.dataset.k === k); b.setAttribute("aria-selected", String(b.dataset.k === k)); }
    this.thumbsIo?.disconnect();
    this.thumbsIo = null;
    if (k === "kucuk") this.thumbs();
    else if (k === "icindekiler") void this.outline();
    else if (k === "isaretler") this.annotationList();
    else this.findList();
  }

  private thumbs(): void {
    const n = this.doc.pdf.numPages;
    const marks = new Set(this.doc.annotations.filter((a) => a.type === "bookmark").map((a) => a.page));
    const io = (this.thumbsIo = new IntersectionObserver((ents) => {
      for (const e of ents) {
        if (!e.isIntersecting) continue;
        const el = e.target as HTMLElement;
        io.unobserve(el);
        void this.doc.pdf.getPage(Number(el.dataset.n)).then(async (p) => {
          const vp = p.getViewport({ scale: 110 / p.getViewport({ scale: 1 }).width });
          const c = h("canvas", { class: "thumb-canvas" });
          c.width = Math.floor(vp.width); c.height = Math.floor(vp.height);
          await p.render({ canvasContext: c.getContext("2d")!, viewport: vp }).promise;
          el.querySelector(".thumb-ph")?.replaceWith(c);
        }).catch(() => undefined);
      }
    }, { root: this.sideBody, rootMargin: "300px 0px" }));
    const ratio = this.base.h / this.base.w;
    const list: HTMLElement[] = [];
    for (let i = 1; i <= n; i++) {
      const ph = h("div", { class: "thumb-ph" });
      ph.style.height = `${Math.round(110 * ratio)}px`;
      const t = h("button", { class: `thumb${i === this.current ? " on" : ""}`, "data-n": String(i), title: this.doc.pageLabel(i), onclick: () => this.go(i) }, ph, h("span", {}, `${marks.has(i) ? "🔖 " : ""}${this.doc.printed(i) || `f${i}`}`));
      list.push(t);
    }
    clear(this.sideBody, ...list);
    for (const t of list) io.observe(t);
    list[this.current - 1]?.scrollIntoView({ block: "center" });
  }

  private async outline(): Promise<void> {
    clear(this.sideBody, h("p", { class: "muted" }, "İçindekiler okunuyor…"));
    const items = await this.doc.pdf.getOutline().catch(() => null);
    if (!items?.length) { clear(this.sideBody, h("p", { class: "muted" }, "Bu PDF'de içindekiler yok. Yer imleriyle kendi listenizi kurabilirsiniz.")); return; }
    const goDest = async (dest: unknown) => {
      try {
        const d = typeof dest === "string" ? await this.doc.pdf.getDestination(dest) : (dest as unknown[] | null);
        if (!d?.[0]) return;
        const idx = typeof d[0] === "number" ? d[0] : await this.doc.pdf.getPageIndex(d[0] as { num: number; gen: number });
        this.go(idx + 1);
      } catch { notify("Bu başlığın hedefi bulunamadı.", "warning"); }
    };
    type Node = { title: string; dest: unknown; items: Node[] };
    const tree = (nodes: Node[], depth: number): HTMLElement => h("ul", { class: "outline" }, ...nodes.map((o) => h("li", {},
      h("button", { class: "linkish", dir: "auto", style: `padding-inline-start:${depth * 10}px`, onclick: () => void goDest(o.dest) }, o.title || "—"),
      o.items?.length && depth < 6 ? tree(o.items, depth + 1) : null)));
    clear(this.sideBody, tree(items as Node[], 0));
  }

  private annotationList(): void {
    const anns = this.doc.annotations;
    if (!anns.length) { clear(this.sideBody, h("p", { class: "muted" }, "Henüz işaret yok. Metni seçip renk, alt çizgi, açıklama ya da fiş seçin; 🔖 ile yer imi, ✎ ile sayfa notu ekleyin.")); return; }
    const label: Record<Annotation["type"], string> = { highlight: "İşaret", underline: "Alt çizgi", note: "Sayfa notu", bookmark: "Yer imi" };
    clear(this.sideBody, h("ul", { class: "ann-list" }, ...anns.map((a) => h("li", {},
      h("button", { class: "linkish", onclick: () => this.go(a.page) },
        h("span", { class: "dot", style: `background:${COLORS[a.color ?? "sari"].hex}` }), ` ${label[a.type]} · ${this.doc.printed(a.page) ? `s. ${this.doc.printed(a.page)}` : `fiz. ${a.page}`}`),
      a.text ? h("div", { class: "ann-text", dir: "auto" }, a.text.length > 220 ? `${a.text.slice(0, 220)}…` : a.text) : null,
      a.comment ? h("div", { class: "ann-comment", dir: "auto" }, a.comment) : null))));
  }

  // ---------------------------------------------------------------- arama

  private async search(q: string): Promise<void> {
    const query = q.trim();
    this.find = { query, words: foldText(query).split(" ").filter((w) => [...w].length >= 2), result: null };
    if (query) {
      this.find.result = await call<TextSearch>("textSearch", query, { attachmentKey: this.doc.att, limit: 500 });
      if (this.find.result.hits.length) this.go(this.find.result.hits[0]!.page);
    }
    for (const s of this.slots) if (s.text) this.markFind(s);
    this.showSide("arama");
  }

  private nextHit(dir: 1 | -1): void {
    const hits = this.find.result?.hits ?? [];
    if (!hits.length) return;
    const next = dir > 0 ? hits.find((x) => x.page > this.current) ?? hits[0]! : [...hits].reverse().find((x) => x.page < this.current) ?? hits[hits.length - 1]!;
    this.go(next.page);
  }

  /**
   * Metin katmanında arananı vurgular (aynı katlama kuralıyla): sayfada tam ifade geçiyorsa
   * yalnız onu içeren parçalar, geçmiyorsa sözcüklerden birini içeren parçalar.
   */
  private markFind(s: PageSlot): void {
    if (!s.text) return;
    const spans = [...s.text.querySelectorAll<HTMLElement>("span")].filter((x) => !x.classList.contains("markedContent"));
    const words = this.find.words;
    const phrase = words.join(" ");
    const folded = spans.map((x) => foldText(x.textContent ?? ""));
    const exact = words.length > 1 && folded.some((t) => t.includes(phrase));
    spans.forEach((span, i) => span.classList.toggle("find-hit", words.length > 0 && (exact ? folded[i]!.includes(phrase) : words.some((w) => folded[i]!.includes(w)))));
  }

  private findList(): void {
    const r = this.find.result;
    const st = this.doc.text;
    const status = st.state === "tam" ? `${st.indexedPages ?? 0} sayfa dizinli` : st.running || st.queued ? "Dizinleniyor…" : st.state === "hata" ? "Dizinleme hatası" : "Dizinlenmedi";
    const empty = st.empty?.length ? h("p", { class: "muted" }, `${st.empty.length} sayfada metin yok (taranmış olabilir). ⚙ → Metin tanıma (OCR) ile aranabilir yapılabilir.`) : null;
    if (!this.find.query) { clear(this.sideBody, h("p", { class: "muted" }, `Üstteki kutuya yazın. ${status}.`), empty); return; }
    if (!r) { clear(this.sideBody, h("p", { class: "muted" }, "Aranıyor…")); return; }
    if (r.tooShort) { clear(this.sideBody, h("p", { class: "muted" }, "En az 3 harfli bir sözcük yazın.")); return; }
    if (!r.hits.length) { clear(this.sideBody, h("p", { class: "muted" }, `Sonuç yok. ${status}.`), empty); return; }
    clear(this.sideBody, h("p", { class: "muted" }, `${r.total} sayfada bulundu${r.truncated ? " (ilk sonuçlar)" : ""}. Enter: sonraki, Shift+Enter: önceki.`),
      h("ul", { class: "hit-list" }, ...r.hits.map((x) => h("li", {}, h("button", { class: "linkish", onclick: () => this.go(x.page) },
        h("strong", {}, this.doc.printed(x.page) ? `s. ${this.doc.printed(x.page)}` : `fiz. ${x.page}`), x.source === "ocr" ? h("span", { class: "badge" }, "OCR") : null,
        h("div", { class: "snippet", dir: "auto" }, ...x.snippet.map((p) => (p.hit ? h("mark", {}, p.text) : p.text))))))));
  }

  // ---------------------------------------------------------------- belge ayarları

  settings(): void {
    const d = this.doc.info;
    const phys = h("input", { type: "number", min: "1", max: String(this.doc.pdf.numPages), value: String(this.current), "aria-label": "Fiziksel sayfa" });
    const start = h("input", { type: "text", value: this.doc.printed(this.current), "aria-label": "Basılı numara", placeholder: "boş: numarasız" });
    const style = h("select", { "aria-label": "Numara biçimi" }, ...([["arabic", "1, 2, 3"], ["roman", "i, ii, iii"], ["Roman", "I, II, III"], ["alpha", "a, b, c"], ["Alpha", "A, B, C"]] as const).map(([v, l]) => h("option", { value: v }, l)));
    const prefix = h("input", { type: "text", "aria-label": "Önek", placeholder: "ör. A-", maxlength: "12", size: "6" });
    const segText = (s: PageMap["segments"][number]) => `fiz. ${s.from} → ${s.style === "none" ? `numarasız${s.prefix ? ` (${s.prefix})` : ""}` : `${s.prefix ?? ""}${s.style === "arabic" ? s.start ?? 1 : `${s.style} ${s.start ?? 1}`}`}`;
    const segs = h("ul", { class: "seg-list" }, ...d.pageMap.segments.map((s) => h("li", {}, segText(s))));
    const vol = h("input", { type: "text", value: d.volume ?? "", "aria-label": "Cilt", placeholder: "ör. 2" });
    const work = h("select", { "aria-label": "Eser" }, h("option", { value: "" }, "— eser bağlı değil —"));
    void call<{ key: string; title: string; creator?: string; id?: string }[]>("works").then((ws) => { for (const w of ws) work.append(h("option", { value: w.key, selected: w.key === d.workKey }, [w.creator, w.title, w.id].filter(Boolean).join(", "))); });
    // "A-12" gibi önekli numara yazılırsa önek ayrılır (önek alanı boşsa).
    const parseStart = (v: string): { n: number | null; prefix?: string } => {
      const t = v.trim();
      if (!t) return { n: null };
      if (/^\d+$/.test(t)) return { n: Number(t) };
      const m = /^(\D{1,12}?)(\d+)$/.exec(t);
      if (m) return { n: Number(m[2]), prefix: m[1] };
      return { n: NaN };
    };
    const st = this.doc.text;
    modal("Belge ayarları", h("div", { class: "form" },
      h("h3", {}, "Basılı sayfa numarası"),
      h("p", { class: "muted" }, `Kaynak: ${d.pageMap.source === "user" ? "sizin düzeltmeniz" : d.pageMap.source === "pdf" ? "PDF'nin kendi sayfa etiketleri" : "eşleme yok (basılı = fiziksel)"}. Atıflarda basılı sayfa kullanılır.`),
      segs,
      h("div", { class: "inline-form" }, h("label", {}, "Fiziksel sayfa", phys), h("label", {}, "Önek", prefix), h("label", {}, "basılı olarak", start), h("label", {}, "Biçim", style)),
      h("p", { class: "muted" }, "Bu sayfadan sonraki sayfalar buna göre sayılır. Numarası olmayan sayfalar için basılı numarayı boş bırakın; Roma rakamlı ön sayfalar için biçimi seçip numarayı rakamla yazın (xiv için 14). Önekli numaralarda (A-12, Ek 3) öneki ayrı alana yazın ya da numarayla birlikte yazın."),
      h("div", { class: "row-actions" },
        h("button", { class: "btn small", onclick: async () => {
          const p = parseStart(start.value);
          if (Number.isNaN(p.n)) { notify("Basılı numarayı rakamla yazın (xiv için 14 ve biçim i, ii, iii).", "warning"); return; }
          const map = setPrintedFrom(this.doc.info.pageMap, Number(phys.value), p.n, style.value as LabelStyle, prefix.value.trim() || p.prefix || "");
          await call("pdfSaveDocument", this.doc.itemKey, this.doc.att, { pageMap: map });
          await this.doc.refresh("document");
          notify("Sayfa numaraları güncellendi.", "success");
          clear(segs, ...this.doc.info.pageMap.segments.map((s) => h("li", {}, segText(s))));
        } }, "Uygula"),
        this.doc.labels ? h("button", { class: "btn small", onclick: async () => {
          await call("pdfSaveDocument", this.doc.itemKey, this.doc.att, { pageMap: fromPdfLabels(this.doc.labels), pageMapReset: true });
          await this.doc.refresh("document");
          notify("PDF'nin kendi sayfa etiketlerine dönüldü.", "success");
        } }, "PDF etiketlerine dön") : null),
      h("h3", {}, "Baskı, cilt ve eser"),
      h("div", { class: "inline-form" }, h("label", {}, "Cilt", vol), h("label", {}, "Eser", work),
        h("button", { class: "btn small", onclick: () => this.newWork(work) }, "Yeni eser…")),
      h("p", { class: "muted" }, "Her cilt ayrı bir PDF eki olarak aynı kaynağa eklenir. Eser, aynı metnin farklı baskılarını birbirine bağlar."),
      h("h3", {}, "İşaretler"),
      h("p", { class: "muted" }, "İşaretler PDF dosyasına yazılmaz; taşınabilir bir dosyaya aktarılabilir."),
      h("div", { class: "row-actions" },
        h("button", { class: "btn small", onclick: async () => { const r = await call<{ file: string } | null>("exportAnnotations", this.doc.itemKey, this.doc.att); if (r) notify(`Aktarıldı: ${r.file}`, "success"); } }, "Dışa aktar…"),
        h("button", { class: "btn small", onclick: () => void this.importAnnotations(false) }, "İçe aktar…")),
      h("h3", {}, "Metin ve tanıma"),
      h("p", { class: "muted" }, `${st.state === "tam" ? `${st.indexedPages} sayfa dizinli` : st.running ? "dizinleniyor" : "dizinlenmedi"}${st.empty?.length ? `; ${st.empty.length} sayfada metin yok` : ""}${st.ocrPages ? `; ${st.ocrPages} sayfa OCR ile tanındı` : ""}.`),
      h("div", { class: "row-actions" },
        h("button", { class: "btn small", onclick: async () => { await call("textIndex", this.doc.itemKey, this.doc.att, true); notify("Yeniden dizinleniyor.", "info"); } }, "Yeniden dizinle"),
        h("button", { class: "btn small", disabled: !st.empty?.length, onclick: () => ocrDialog(this.doc) }, "Metin tanıma (OCR)…"))), [
      { label: "Kaydet", primary: true, run: async () => {
        await call("pdfSaveDocument", this.doc.itemKey, this.doc.att, { volume: vol.value, workKey: work.value });
        await this.doc.refresh("document");
      } },
    ]);
  }

  private newWork(select: HTMLSelectElement): void {
    const title = h("input", { type: "text", dir: "auto", "aria-label": "Eser adı" });
    const creator = h("input", { type: "text", dir: "auto", "aria-label": "Müellif" });
    modal("Yeni eser", h("div", { class: "form" }, h("label", {}, "Eser adı", title), h("label", {}, "Müellif", creator)), [
      { label: "Ekle", primary: true, run: async (): Promise<boolean | void> => {
        if (!title.value.trim()) { notify("Eser adı boş.", "warning"); return false; }
        const w = await call<{ key: string; title: string; creator?: string }>("saveWork", { title: title.value, creator: creator.value });
        select.append(h("option", { value: w.key, selected: true }, [w.creator, w.title].filter(Boolean).join(", ")));
        select.value = w.key;
      } },
    ]);
  }

  private async importAnnotations(force: boolean): Promise<void> {
    try {
      const r = await call<{ added: number; updated: number; fisler: number } | null>("importAnnotations", this.doc.itemKey, this.doc.att, force);
      if (r) { notify(`${r.added} işaret eklendi, ${r.updated} güncellendi, ${r.fisler} fiş.`, "success"); await this.doc.refresh("annotations"); }
    } catch (e) {
      const msg = (e as Error).message;
      if (/başka bir PDF/.test(msg) && !force && window.confirm(`${msg}\n\nYine de içe aktarılsın mı? Konumlar bu PDF'de kayabilir.`)) return this.importAnnotations(true);
      notify(msg, "error");
    }
  }
}

// ------------------------------------------------------------------ OCR penceresi

/** OCR: metni olmayan sayfaları tanıtır (ana süreçteki gizli pencerede, çevrimdışı). */
function ocrDialog(doc: OpenDoc): void {
  const empty = doc.text.empty ?? [];
  const lang = h("select", { "aria-label": "Dil" }, h("option", { value: "tur" }, "Türkçe"), h("option", { value: "ara" }, "Arapça"), h("option", { value: "tur+ara" }, "Türkçe + Arapça"), h("option", { value: "eng" }, "İngilizce"), h("option", { value: "tur+eng" }, "Türkçe + İngilizce"));
  const range = h("input", { type: "text", value: empty.length > 40 ? empty.slice(0, 40).join(",") : empty.join(","), "aria-label": "Sayfalar" });
  modal("Metin tanıma (OCR)", h("div", { class: "form" },
    h("p", {}, `${empty.length} sayfada metin katmanı yok. Tanınan metin yalnız aramaya ve fişe girer; PDF dosyası değişmez. Tanıma bu bilgisayarda yapılır, ağ kullanılmaz.`),
    h("p", { class: "muted" }, "Tanıma hatalı olabilir: OCR ile bulunan sonuçlar ayrıca işaretlenir; fişe almadan önce pasajı sayfa görüntüsüyle karşılaştırın."),
    h("label", {}, "Dil", lang), h("label", {}, "Fiziksel sayfalar (virgülle; aralık 5-9)", range)), [
    { label: "Başlat", primary: true, run: async (): Promise<boolean | void> => {
      const pages = parsePages(range.value, doc.pdf.numPages);
      if (!pages.length) { notify("Sayfa seçin.", "warning"); return false; }
      notify(`${pages.length} sayfa tanınıyor; ilerleme durum çubuğunda.`, "info");
      void call<{ pages: number; ms: number }>("ocrPages", doc.itemKey, doc.att, pages, lang.value)
        .then(async (r) => { doc.text = await call<TextState>("textState", doc.att); notify(`OCR bitti: ${r.pages} sayfa, ${Math.round(r.ms / 1000)} sn. Sayfalar artık aranabilir.`, "success"); })
        .catch((e: Error) => notify(e.message, "error"));
    } },
  ]);
}

export function parsePages(v: string, max: number): number[] {
  const out = new Set<number>();
  for (const part of v.split(/[,\s]+/)) {
    const m = /^(\d+)(?:-(\d+))?$/.exec(part.trim());
    if (!m) continue;
    const a = Number(m[1]), b = Number(m[2] ?? m[1]);
    for (let i = Math.max(1, Math.min(a, b)); i <= Math.min(max, Math.max(a, b)) && out.size < 5000; i++) out.add(i);
  }
  return [...out].sort((x, y) => x - y);
}

// ------------------------------------------------------------------ modül: sekmeler ve bölme

let modalImpl: (title: string, body: HTMLElement, actions: { label: string; primary?: boolean; danger?: boolean; run: () => Promise<boolean | void> | boolean | void }[]) => void = () => undefined;
function modal(...a: Parameters<typeof modalImpl>): void {
  modalImpl(...a);
}

/** Okuyucu modülü: açık PDF'ler sekmelerde; iki bölme yan yana açılabilir. */
export class Reader {
  readonly el: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly panes: [HTMLElement, HTMLElement];
  private readonly docs = new Map<string, OpenDoc>();
  private readonly shown: [string | null, string | null] = [null, null];
  private readonly views: [Map<string, PdfView>, Map<string, PdfView>] = [new Map(), new Map()];
  private focus: 0 | 1 = 0;
  private split = false;
  /** Süren metin tanıma işi (durum çubuğunda ilerleme ve durdurma). */
  private ocr: { att: string; done: number; total: number } | null = null;

  constructor(opts: { modal: typeof modalImpl }) {
    modalImpl = opts.modal;
    this.bar = h("div", { class: "pdf-tabs", role: "tablist" });
    this.panes = [h("div", { class: "pdf-pane" }), h("div", { class: "pdf-pane", hidden: true })];
    for (const i of [0, 1] as const) this.panes[i].addEventListener("focusin", () => { this.focus = i; this.drawBar(); });
    this.el = h("div", { class: "reader" }, this.bar, h("div", { class: "pdf-panes" }, ...this.panes));
    this.empty();
    bridge.on("isaret", () => { for (const d of this.docs.values()) void d.refresh().catch(() => undefined); });
    bridge.on("metin", (m) => {
      const e = m as { event: string; attachmentKey: string };
      const d = [...this.docs.values()].find((x) => x.att === e.attachmentKey);
      if (d && (e.event === "bitti" || e.event === "hata" || e.event === "ocr")) void call<TextState>("textState", d.att).then((s) => { d.text = s; });
      if (e.event === "ocr") {
        const o = m as { done: number; total: number };
        this.ocr = o.done < o.total ? { att: e.attachmentKey, done: o.done, total: o.total } : null;
        this.drawBar();
      }
    });
  }

  private empty(): void {
    if (!this.docs.size) clear(this.panes[0], h("div", { class: "module-body" }, h("p", { class: "muted" }, "Bir kaynağın PDF ekini sağ bölmede \"Künye'de aç\" ile açın. Birden çok PDF sekmelerde açılır; ◫ ile iki PDF'yi yan yana görebilirsiniz.")));
  }

  get openCount(): number {
    return this.docs.size;
  }

  async open(itemKey: string, att: string, page?: number): Promise<void> {
    let d = this.docs.get(att);
    if (!d) {
      d = new OpenDoc(itemKey, att);
      this.docs.set(att, d);
      clear(this.panes[this.focus], h("div", { class: "module-body" }, h("p", { class: "muted" }, "PDF açılıyor…")));
      try {
        await d.load();
      } catch (e) {
        this.docs.delete(att);
        this.empty();
        throw e;
      }
    }
    this.show(this.focus, att, page);
  }

  private show(pane: 0 | 1, att: string, page?: number): void {
    const d = this.docs.get(att)!;
    let v = this.views[pane].get(att);
    if (!v) { v = new PdfView(d, page ?? 1); this.views[pane].set(att, v); }
    else if (page) v.go(page, false);
    this.shown[pane] = att;
    clear(this.panes[pane], v.el);
    this.drawBar();
  }

  close(att: string): void {
    const d = this.docs.get(att);
    if (!d) return;
    this.docs.delete(att);
    for (const i of [0, 1] as const) {
      this.views[i].get(att)?.destroy();
      this.views[i].delete(att);
      if (this.shown[i] === att) {
        this.shown[i] = null;
        const next = [...this.docs.keys()][0];
        if (next) this.show(i, next);
        else clear(this.panes[i]);
      }
    }
    void d.pdf?.destroy();
    if (!this.docs.size) { this.toggleSplit(false); this.empty(); }
    this.drawBar();
  }

  toggleSplit(on = !this.split): void {
    this.split = on;
    this.panes[1].hidden = !on;
    this.el.classList.toggle("split", on);
    if (on && !this.shown[1]) {
      const other = [...this.docs.keys()].find((k) => k !== this.shown[0]) ?? this.shown[0];
      if (other) this.show(1, other);
      this.focus = 1;
    }
    if (!on) this.focus = 0;
    this.drawBar();
  }

  private drawBar(): void {
    clear(this.bar,
      ...[...this.docs.values()].map((d) => h("div", { class: `pdf-tab${this.shown[this.focus] === d.att ? " active" : ""}${this.shown[0] === d.att || this.shown[1] === d.att ? " shown" : ""}`, role: "tab" },
        h("button", { class: "tab-btn", dir: "auto", title: d.title, onclick: () => this.show(this.focus, d.att) }, d.title),
        h("button", { class: "tab-x", title: "Kapat", onclick: () => this.close(d.att) }, "×"))),
      h("span", { class: "grow" }),
      this.docs.size ? h("button", { class: `btn small${this.split ? " on" : ""}`, title: "İki PDF'yi yan yana göster (sekmeye tıklamak odaktaki bölmeyi değiştirir)", onclick: () => this.toggleSplit() }, this.split ? "◫ Tek bölme" : "◫ Yan yana") : null,
      this.split ? h("span", { class: "muted small" }, `odak: ${this.focus === 0 ? "sol" : "sağ"}`) : null,
      this.ocr ? h("span", { class: "ocr-progress small", role: "status" }, `OCR ${this.ocr.done}/${this.ocr.total}`,
        h("button", { class: "btn small", onclick: async () => { await call("ocrCancel"); this.ocr = null; this.drawBar(); } }, "Durdur")) : null);
  }
}
