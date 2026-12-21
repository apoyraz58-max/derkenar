import { atlasModule } from "./atlas.js";
import { relationsButton } from "./iliskiler.js";
import { tabakatButton } from "./tabakat.js";
import { personIdentity, editionIdentity } from "./kimlik.js";
/**
 * Künye Masaüstü arayüzü: üç bölme.
 *  - Sol: kütüphane görünümleri, koleksiyon ağacı, kayıtlı aramalar, etiketler, modüller.
 *  - Orta: sekmeler; kütüphane sekmesinde sanal kaynak listesi, ötekilerde modüller (yerleşik
 *    katalog, Vefeyât, Word eşitlemesi ve çakışmalar, yedekler).
 *  - Sağ: seçili kaynağın ayrıntıları ve düzenleyicisi, çoklu seçimde toplu işlemler.
 * Bütün veri işi işçidedir; burada yalnız görünen satırlar ve seçili kayıt tutulur.
 */
import { OPS, type Op, type SavedSearch, SEARCH_FIELDS, opsFor } from "../../../../src/core/searchquery.js";
import { type Collection, type Item, itemTypeLabel } from "../../../../src/core/zotero.js";
import type { AppSettings } from "../ortak/api.js";
import { bridge, call, notify } from "./api.js";
import { clear, h } from "./dom.js";
import { webButton } from "./pdf-erisim.js";
import { Editor } from "./duzenleyici.js";
import { type ListRow, type Page, VirtualList } from "./liste.js";
import { fisModule, textSearchModule } from "./arastirma.js";
import { Reader } from "./okuyucu.js";

type View =
  | { kind: "all" }
  | { kind: "unfiled" }
  | { kind: "trash" }
  | { kind: "duplicates" }
  | { kind: "collection"; key: string; deep?: boolean }
  | { kind: "tag"; tag: string }
  | { kind: "search"; key: string };

interface Overview {
  items: number;
  trash: number;
  unfiled: number;
  collections: (Collection & { count: number })[];
  tags: { tag: string; count: number; automatic: boolean }[];
  searches: SavedSearch[];
  conflicts: number;
  schema: number;
  path: string;
}

type TabId = "kutuphane" | "okuyucu" | "metin" | "fisler" | "katalog" | "vefeyat" | "atlas" | "esitleme" | "yedek";
const TAB_LABEL: Record<TabId, string> = { kutuphane: "Kütüphane", okuyucu: "PDF okuyucu", metin: "Tam metin", fisler: "Fişler", katalog: "Yerleşik katalog", vefeyat: "Vefeyât", atlas: "Vefeyât Atlası", esitleme: "Word eşitlemesi", yedek: "Yedekler" };

const state = {
  view: { kind: "all" } as View,
  query: "",
  deep: true,
  overview: null as Overview | null,
  selected: [] as string[],
  tab: "kutuphane" as TabId,
  open: new Set<TabId>(["kutuphane"]),
  expanded: new Set<string>(),
  tagFilter: "",
};

const sidebar = h("nav", { class: "sidebar", "aria-label": "Kütüphane" });
const tabs = h("div", { class: "tabs", role: "tablist" });
const center = h("main", { class: "center" });
const right = h("aside", { class: "right", "aria-label": "Ayrıntılar" });
const searchBox = h("input", { type: "search", class: "search", placeholder: "Kütüphanede ara (yazar, başlık, yıl…)", "aria-label": "Kütüphanede ara" });
const statusBar = h("footer", { class: "status" });

const editor = new Editor({ collections: () => state.overview?.collections ?? [], onSaved: () => scheduleRefresh() });

const list: VirtualList = new VirtualList(
  [
    { id: "title", label: "Başlık", width: "46%", sort: "title", cell: (r) => r.title || "(başlıksız)" },
    { id: "creator", label: "Yazar", width: "24%", sort: "creator", cell: (r) => r.creator },
    { id: "year", label: "Yıl", width: "8%", sort: "year", cell: (r) => r.year },
    { id: "type", label: "Tür", width: "14%", cell: (r) => itemTypeLabel(r.itemType) },
    { id: "files", label: "Ek", width: "8%", cell: (r) => (r.files ? `${r.files}` : "") + (r.notes ? ` ✎${r.notes}` : "") },
  ],
  (offset, limit) => call<Page>("list", { view: state.view, query: state.query, sort: state.query && list.sort === "relevance" ? "relevance" : list.sort, desc: list.desc, offset, limit }),
  (keys) => void select(keys),
  () => void list.reset(),
  (key) => void call("newWindow", `kayit=${key}`),
);

// ------------------------------------------------------------------ yenileme

let refreshTimer = 0;
function scheduleRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = window.setTimeout(() => void refresh(true), 120);
}

async function refresh(keepScroll = false) {
  state.overview = await call<Overview>("overview");
  drawSidebar();
  drawTabs();
  if (state.tab === "kutuphane") await list.reset(keepScroll);
  drawStatus();
  // Seçili kaynak çöpe gittiyse ya da silindiyse sağ bölme boşalır; değiştiyse yeni hâli gösterilir.
  const cur = editor.current;
  if (cur && state.selected.length === 1) {
    const now = await call<Item | null>("get", cur.key);
    if (!now || (now.deleted && state.view.kind !== "trash")) {
      state.selected = [];
      list.selectKeys([]);
      editor.empty("Bir kaynak seçin.");
    } else if (now.dateModified !== cur.dateModified && !right.contains(document.activeElement)) await editor.show(cur.key);
  }
}

function viewTitle(v: View): string {
  const o = state.overview;
  switch (v.kind) {
    case "all": return "Bütün kaynaklar";
    case "unfiled": return "Koleksiyonsuz";
    case "trash": return "Çöp";
    case "duplicates": return "Mükerrerler";
    case "collection": return o?.collections.find((c) => c.key === v.key)?.name ?? "Koleksiyon";
    case "tag": return `Etiket: ${v.tag}`;
    case "search": return o?.searches.find((s) => s.key === v.key)?.name ?? "Kayıtlı arama";
  }
}

async function setView(v: View) {
  state.view = v.kind === "collection" ? { ...v, deep: state.deep } : v;
  state.selected = [];
  list.selected.clear();
  editor.empty("Bir kaynak seçin.");
  openTab("kutuphane");
  drawSidebar();
  drawCenter();
  await list.reset();
  drawStatus();
}

// ------------------------------------------------------------------ sol bölme

function navItem(label: string, v: View, count?: number, extra: Partial<Record<string, unknown>> = {}): HTMLElement {
  const active = state.tab === "kutuphane" && JSON.stringify({ ...state.view, deep: undefined }) === JSON.stringify({ ...v, deep: undefined });
  return h("button", { class: `nav${active ? " active" : ""}`, onclick: () => void setView(v), ...extra },
    h("span", { class: "nav-label" }, label), count !== undefined ? h("span", { class: "count" }, String(count)) : null);
}

function drawSidebar() {
  const o = state.overview;
  if (!o) return;
  const children = new Map<string, (Collection & { count: number })[]>();
  for (const c of o.collections) {
    const p = c.parentKey && o.collections.some((x) => x.key === c.parentKey) ? c.parentKey : "";
    children.set(p, [...(children.get(p) ?? []), c]);
  }
  const tree = (parent: string, depth: number): HTMLElement[] =>
    (children.get(parent) ?? []).flatMap((c) => {
      const kids = children.get(c.key) ?? [];
      const open = state.expanded.has(c.key);
      const row = h("div", { class: "tree-row", style: `padding-left:${8 + depth * 14}px` },
        kids.length ? h("button", { class: "twisty", "aria-label": open ? "Daralt" : "Genişlet", "aria-expanded": String(open), onclick: () => { if (open) state.expanded.delete(c.key); else state.expanded.add(c.key); drawSidebar(); } }, open ? "▾" : "▸") : h("span", { class: "twisty" }),
        navItem(c.name, { kind: "collection", key: c.key }, c.count, { oncontextmenu: (e: MouseEvent) => { e.preventDefault(); collectionMenu(c); } }));
      return [row, ...(open ? tree(c.key, depth + 1) : [])];
    });
  const tagList = o.tags.filter((t) => !state.tagFilter || t.tag.toLocaleLowerCase("tr").includes(state.tagFilter.toLocaleLowerCase("tr")));
  const tagFilter = h("input", { type: "search", class: "tag-filter", placeholder: "Etiket süz", value: state.tagFilter, "aria-label": "Etiket süz" });
  tagFilter.addEventListener("input", () => { state.tagFilter = tagFilter.value; drawSidebar(); (sidebar.querySelector(".tag-filter") as HTMLInputElement)?.focus(); });
  clear(sidebar,
    h("div", { class: "brand-row" }, h("img", { src: "kunye-mark.svg", alt: "", class: "brand", width: "22", height: "22" }), h("span", {}, "Künye")),
    h("div", { class: "side-group" }, h("h2", {}, "Kütüphane"),
      navItem("Bütün kaynaklar", { kind: "all" }, o.items),
      navItem("Koleksiyonsuz", { kind: "unfiled" }, o.unfiled),
      navItem("Mükerrerler", { kind: "duplicates" }),
      navItem("Çöp", { kind: "trash" }, o.trash)),
    h("div", { class: "side-group" }, h("h2", {}, "Koleksiyonlar", h("button", { class: "add", title: "Yeni koleksiyon", onclick: () => collectionForm() }, "+")),
      ...tree("", 0),
      o.collections.length ? h("label", { class: "check small" }, h("input", { type: "checkbox", checked: state.deep, onchange: (e: Event) => { state.deep = (e.target as HTMLInputElement).checked; if (state.view.kind === "collection") void setView(state.view); } }), "Alt koleksiyonları göster") : h("p", { class: "muted small" }, "Henüz koleksiyon yok.")),
    h("div", { class: "side-group" }, h("h2", {}, "Kayıtlı aramalar", h("button", { class: "add", title: "Yeni kayıtlı arama", onclick: () => searchForm() }, "+")),
      ...o.searches.map((s) => navItem(s.name, { kind: "search", key: s.key }, undefined, { oncontextmenu: (e: MouseEvent) => { e.preventDefault(); searchForm(s); } })),
      o.searches.length ? null : h("p", { class: "muted small" }, "Henüz kayıtlı arama yok.")),
    h("div", { class: "side-group tags" }, h("h2", {}, "Etiketler"), o.tags.length > 8 ? tagFilter : null,
      h("div", { class: "tag-cloud" }, ...tagList.slice(0, 300).map((t) => h("button", { class: `tag${state.view.kind === "tag" && state.view.tag === t.tag ? " active" : ""}${t.automatic ? " auto" : ""}`, title: `${t.count} kaynak`, onclick: () => void setView({ kind: "tag", tag: t.tag }), oncontextmenu: (e: MouseEvent) => { e.preventDefault(); tagMenu(t.tag); } }, t.tag)))),
    h("div", { class: "side-group" }, h("h2", {}, "Modüller"),
      ...(["okuyucu", "metin", "fisler", "katalog", "vefeyat", "atlas", "esitleme", "yedek"] as TabId[]).map((t) => h("button", { class: `nav${state.tab === t ? " active" : ""}`, onclick: () => openTab(t) }, h("span", { class: "nav-label" }, TAB_LABEL[t]), t === "esitleme" && o.conflicts ? h("span", { class: "count warn" }, String(o.conflicts)) : null))),
  );
}

// ------------------------------------------------------------------ küçük formlar (kalıcı pencere)

function modal(title: string, body: HTMLElement, actions: { label: string; primary?: boolean; danger?: boolean; run: () => Promise<boolean | void> | boolean | void }[]): void {
  const back = h("div", { class: "modal-back" });
  const close = () => back.remove();
  const dlg = h("div", { class: "modal", role: "dialog", "aria-modal": "true", "aria-label": title }, h("h2", {}, title), body,
    h("div", { class: "modal-actions" }, ...actions.map((a) => h("button", { class: `btn${a.primary ? " primary" : ""}${a.danger ? " danger" : ""}`, onclick: async () => {
      try {
        if ((await a.run()) !== false) close();
      } catch (e) {
        notify((e as Error).message, "error");
      }
    } }, a.label)), h("button", { class: "btn", onclick: close }, "Vazgeç")));
  back.append(dlg);
  back.addEventListener("keydown", (e) => { if (e.key === "Escape") close(); });
  document.body.append(back);
  (dlg.querySelector("input, select, textarea, button") as HTMLElement | null)?.focus();
}

function collectionForm(c?: Collection, parentKey?: string) {
  const o = state.overview!;
  const name = h("input", { type: "text", value: c?.name ?? "", "aria-label": "Koleksiyon adı" });
  const parent = h("select", { "aria-label": "Üst koleksiyon" }, h("option", { value: "" }, "(en üstte)"),
    ...o.collections.filter((x) => x.key !== c?.key).map((x) => h("option", { value: x.key, selected: x.key === (c?.parentKey ?? parentKey) }, x.name)));
  modal(c ? "Koleksiyonu düzenle" : "Yeni koleksiyon", h("div", { class: "form" }, h("label", {}, "Ad", name), h("label", {}, "Üst koleksiyon", parent)), [
    { label: "Kaydet", primary: true, run: async () => {
      const saved = await call<Collection>("saveCollection", { key: c?.key, name: name.value, ...(parent.value ? { parentKey: parent.value } : {}) });
      if (parent.value) state.expanded.add(parent.value);
      await refresh(true);
      if (!c) void setView({ kind: "collection", key: saved.key });
    } },
  ]);
}

function collectionMenu(c: Collection) {
  modal(`Koleksiyon: ${c.name}`, h("p", {}, "Koleksiyon silinince içindeki kaynaklar silinmez; yalnız koleksiyondan çıkarılır. Alt koleksiyonlar da silinir."), [
    { label: "Yeniden adlandır / taşı", run: () => { setTimeout(() => collectionForm(c)); } },
    { label: "Alt koleksiyon ekle", run: () => { setTimeout(() => collectionForm(undefined, c.key)); } },
    { label: "Yeni pencerede aç", run: () => { void call("newWindow", `koleksiyon=${c.key}`); } },
    { label: "Sil", danger: true, run: async () => { await call("deleteCollection", c.key); if (state.view.kind === "collection") await setView({ kind: "all" }); else await refresh(true); } },
  ]);
}

function tagMenu(tag: string) {
  const name = h("input", { type: "text", value: tag, "aria-label": "Etiket adı" });
  modal(`Etiket: ${tag}`, h("div", { class: "form" }, h("label", {}, "Yeni ad (boş bırakılırsa etiket bütün kaynaklardan kaldırılır)", name)), [
    { label: "Uygula", primary: true, run: async () => { const n = await call<number>("renameTag", tag, name.value); notify(`${n} kaynakta etiket değişti.`, "success"); await refresh(true); } },
  ]);
}

function searchForm(s?: SavedSearch) {
  const name = h("input", { type: "text", value: s?.name ?? "", "aria-label": "Arama adı" });
  const mode = h("select", { "aria-label": "Eşleşme" }, h("option", { value: "all", selected: s?.mode !== "any" }, "bütün koşullar"), h("option", { value: "any", selected: s?.mode === "any" }, "herhangi bir koşul"));
  const rows = h("div", { class: "conds" });
  const addRow = (c = { field: "any", op: "contains" as Op, value: "" }) => {
    const field = h("select", { "aria-label": "Alan" }, ...SEARCH_FIELDS.map(([v, l]) => h("option", { value: v, selected: v === c.field }, l)));
    const op = h("select", { "aria-label": "Koşul" });
    const fillOps = () => clear(op, ...opsFor(field.value).map((o) => h("option", { value: o, selected: o === c.op }, OPS[o])));
    fillOps();
    field.addEventListener("change", fillOps);
    const value = h("input", { type: "text", value: c.value, "aria-label": "Değer" });
    const row = h("div", { class: "cond" }, field, op, value, h("button", { class: "icon-btn", title: "Kaldır", onclick: () => row.remove() }, "−"));
    rows.append(row);
  };
  (s?.conditions.length ? s.conditions : [undefined]).forEach((c) => addRow(c));
  modal(s ? "Kayıtlı aramayı düzenle" : "Yeni kayıtlı arama", h("div", { class: "form" }, h("label", {}, "Ad", name), h("label", {}, "Eşleşme", mode), rows, h("button", { class: "link-btn", onclick: () => addRow() }, "+ Koşul")), [
    { label: "Kaydet", primary: true, run: async () => {
      const conditions = [...rows.querySelectorAll(".cond")].map((r) => {
        const [f, o, v] = r.querySelectorAll<HTMLInputElement | HTMLSelectElement>("select, input");
        return { field: f!.value, op: o!.value as Op, value: v!.value };
      }).filter((c) => c.value.trim());
      const saved = await call<SavedSearch>("saveSearch", { key: s?.key ?? "", name: name.value, mode: mode.value, conditions });
      await refresh(true);
      void setView({ kind: "search", key: saved.key });
    } },
    ...(s ? [{ label: "Sil", danger: true, run: async () => { await call("deleteSearch", s.key); await setView({ kind: "all" }); } }] : []),
  ]);
}

function exportForm() {
  const fmts: [string, string][] = [["kunye", "Künye yedeği (eksiksiz; eklentiye de alınır)"], ["zotero-rdf", "RDF (dış kütüphane programları; koleksiyonlarla)"], ["csl-json", "CSL JSON"], ["ris", "RIS"], ["bibtex", "BibTeX"], ["biblatex", "BibLaTeX"], ["csv", "CSV"]];
  const fmt = h("select", { "aria-label": "Biçim" }, ...fmts.map(([v, l]) => h("option", { value: v }, l)));
  const scope = h("select", { "aria-label": "Kapsam" }, h("option", { value: "all" }, "Bütün kütüphane"), state.selected.length ? h("option", { value: "sel", selected: true }, `Seçili ${state.selected.length} kaynak`) : null);
  modal("Dışa aktar", h("div", { class: "form" }, h("label", {}, "Biçim", fmt), h("label", {}, "Kapsam", scope)), [
    { label: "Dışa aktar…", primary: true, run: async () => {
      const r = await call<{ file: string; bytes: number } | null>("exportFile", fmt.value, scope.value === "sel" ? state.selected : []);
      if (r) notify(`${r.file} yazıldı (${Math.round(r.bytes / 1024)} KB).`, "success");
    } },
  ]);
}

async function importFiles() {
  const out = await call<{ file: string; error?: string; added?: number; updated?: number; kept?: number; collections?: number; skipped?: number; verify?: { total: number; same: number; missing: string[]; different: string[] } | null }[]>("importFiles");
  if (!out.length) return;
  for (const r of out) {
    if (r.error) notify(`${r.file}: ${r.error}`, "error");
    else {
      const v = r.verify ? ` Taşıma doğrulaması: ${r.verify.same}/${r.verify.total} kaynak birebir${r.verify.missing.length || r.verify.different.length ? `; ${r.verify.missing.length} eksik, ${r.verify.different.length} farklı (buradaki daha yeni düzenleme korundu)` : ""}.` : "";
      notify(`${r.file}: ${r.added} kaynak eklendi, ${r.updated} güncellendi${r.kept ? `, ${r.kept} kaynakta buradaki daha yeni hâl korundu` : ""}${r.collections ? `, ${r.collections} koleksiyon` : ""}${r.skipped ? `, ${r.skipped} bozuk kayıt atlandı` : ""}.${v}`, r.verify && (r.verify.missing.length || r.verify.different.length) ? "warning" : "success", 12000);
    }
  }
  await refresh();
}

// ------------------------------------------------------------------ sekmeler ve orta bölme

function openTab(t: TabId) {
  state.open.add(t);
  state.tab = t;
  drawTabs();
  drawCenter();
  drawSidebar();
}

function drawTabs() {
  clear(tabs, ...[...state.open].map((t) => h("div", { class: `tab${t === state.tab ? " active" : ""}`, role: "tab", "aria-selected": String(t === state.tab) },
    h("button", { class: "tab-btn", title: t === "kutuphane" ? viewTitle(state.view) : TAB_LABEL[t], onclick: () => openTab(t) }, t === "kutuphane" ? viewTitle(state.view) : TAB_LABEL[t]),
    t !== "kutuphane" ? h("button", { class: "tab-x", title: "Yeni pencerede aç", onclick: () => void call("newWindow", `sekme=${t}`) }, "⧉") : null,
    t !== "kutuphane" ? h("button", { class: "tab-x", title: "Kapat", onclick: () => { state.open.delete(t); if (t === "atlas") delete modulePanes.atlas; if (state.tab === t) state.tab = "kutuphane"; drawTabs(); drawCenter(); drawSidebar(); if (state.tab === "kutuphane") void list.reset(true); } }, "×") : null)));
}

const libraryPane = h("div", { class: "library" },
  h("div", { class: "toolbar" }, searchBox,
    h("button", { class: "btn primary", onclick: () => void newItem() }, "+ Yeni kaynak"),
    h("button", { class: "btn", onclick: () => void importFiles() }, "İçe aktar"),
    h("button", { class: "btn", onclick: () => exportForm() }, "Dışa aktar")),
  list.el);

const modulePanes: Partial<Record<TabId, HTMLElement>> = {};

function drawCenter() {
  drawTabs();
  center.parentElement?.classList.toggle("reading", state.tab === "okuyucu" || state.tab === "atlas");
  if (state.tab === "kutuphane") {
    clear(center, tabs, libraryPane);
    return;
  }
  const pane = (modulePanes[state.tab] ??= buildModule(state.tab));
  clear(center, tabs, pane);
}

function buildModule(t: TabId): HTMLElement {
  switch (t) {
    case "okuyucu": return reader().el;
    case "metin": return textSearchModule(openPdf);
    case "fisler": return fisModule(openPdf);
    case "katalog": return catalogModule();
    case "vefeyat": return vefeyatModule();
    case "atlas": return atlasModule();
    case "esitleme": return syncModule();
    case "yedek": return backupModule();
    default: return h("div");
  }
}

// ------------------------------------------------------------------ PDF okuyucu

let readerInst: Reader | null = null;
const reader = () => (readerInst ??= new Reader({ modal }));

/** PDF'yi okuyucu sekmesinde açar (sağ bölmedeki "Künye'de aç", tam metin ve fiş listesi). */
function openPdf(itemKey: string, att: string, page?: number): void {
  openTab("okuyucu");
  void reader().open(itemKey, att, page).catch((e: Error) => notify(e.message, "error"));
}

// ------------------------------------------------------------------ yerleşik katalog

function catalogModule(): HTMLElement {
  const q = h("input", { type: "search", class: "search", placeholder: "DİA maddeleri, makale ve kitap kataloğunda ara (en az 3 harf)", "aria-label": "Katalogda ara" });
  const out = h("div", { class: "module-body" }, h("p", { class: "muted" }, "DİA maddeleri ve Vefeyât uygulamayla gelir, çevrimdışı aranır. Makale (1,2 milyon) ve kitap kataloğunun yalnız aranan parçaları okunur; ağdan indirilen parçalar önbellekte kalır."));
  let seq = 0;
  const add = async (it: Item) => {
    const r = await call<{ item: Item; existed: boolean }>("catalogAdd", it, state.view.kind === "collection" ? state.view.key : null);
    notify(r.existed ? "Bu kaynak zaten kütüphanede." : "Kütüphaneye eklendi.", r.existed ? "info" : "success");
    await refresh(true);
  };
  const card = (it: Item, kind: string) => h("div", { class: "card" },
    h("div", { class: "card-main" }, h("span", { class: "badge" }, kind), h("strong", {}, it.fields.title ?? ""), editionIdentity(it), h("div", { class: "muted small" }, [it.creators.map((c) => [c.lastName, c.firstName].filter(Boolean).join(", ") || c.name).filter(Boolean).join("; "), it.fields.publicationTitle ?? it.fields.encyclopediaTitle ?? it.fields.publisher ?? "", it.fields.date ?? ""].filter(Boolean).join(" · "))),
    webButton(it),
    h("button", { class: "btn small", onclick: () => void add(it).catch((e: Error) => notify(e.message, "error")) }, "Kütüphaneye ekle"));
  const run = async () => {
    const my = ++seq;
    if (q.value.trim().length < 3) return;
    clear(out, h("p", { class: "muted" }, "Aranıyor…"));
    try {
      const r = await call<{ dia: { item: Item }[]; articles: Item[]; articleTotal: number; books: Item[]; bookTotal: number; offline: string[] }>("catalogSearch", q.value);
      if (my !== seq) return;
      clear(out,
        r.offline.length ? h("p", { class: "notice" }, `Çevrimdışı: ${r.offline.join(", ")} kataloğunun bu arama için gereken parçaları önbellekte yok.`) : null,
        h("h3", {}, `DİA maddeleri (${r.dia.length})`), ...r.dia.map((d) => card(d.item, "DİA")),
        h("h3", {}, `Makaleler (${r.articleTotal})`), ...r.articles.map((a) => card(a, "Makale")),
        h("h3", {}, `Kitaplar (${r.bookTotal})`), ...r.books.map((b) => card(b, "Kitap")));
    } catch (e) {
      clear(out, h("p", { class: "notice" }, (e as Error).message));
    }
  };
  let timer = 0;
  q.addEventListener("input", () => { clearTimeout(timer); timer = window.setTimeout(() => void run(), 250); });
  const online = h("input", { type: "checkbox", "aria-label": "Çevrimiçi katalog" }) as HTMLInputElement;
  void call<AppSettings>("settings").then((s) => { online.checked = s.onlineCatalog; }).catch(() => undefined);
  online.addEventListener("change", () => {
    void call<AppSettings>("setSettings", { onlineCatalog: online.checked })
      .then((s) => { notify(s.onlineCatalog ? "Çevrimiçi katalog açık: aranan parçalar Künye'nin yayın adresinden indirilir." : "Çevrimiçi katalog kapalı: yalnız paketli ve önbellekteki veri aranır.", "info"); void run(); })
      .catch((e: Error) => notify(e.message, "error"));
  });
  const onlineLabel = h("label", { class: "check", title: "Kapalıyken ağa hiç çıkılmaz; arama sorgusu hiçbir zaman gönderilmez." }, online, " Çevrimiçi katalog");
  return h("div", { class: "module" }, h("div", { class: "toolbar" }, q, onlineLabel), out);
}

// ------------------------------------------------------------------ Vefeyât

function vefeyatModule(): HTMLElement {
  const q = h("input", { type: "search", class: "search", placeholder: "Şahıs adı (ör. Gazzâlî, İbn Teymiyye)", "aria-label": "Vefeyât'ta ara" });
  const out = h("div", { class: "module-body" }, h("p", { class: "muted" }, "Vefeyât kataloğu (DİA ve alan katalogları) uygulamayla gelir ve çevrimdışı aranır. Vefat tarihleri burada gösterilir; atıflara girmez."));
  const panel = h("div");
  let generation = 0;
  let timer = 0;
  q.addEventListener("input", () => {
    const run = ++generation;
    clearTimeout(timer);
    timer = window.setTimeout(async () => {
      const people = await call<{ shortName: string; fullName: string; originalName: string; deathDate: string; description: string; source: string }[]>("vefeyatSearch", q.value);
      if (run !== generation) return;
      clear(out, panel, ...(people.length ? people.map((p) => h("div", { class: "card" },
        h("div", { class: "card-main" }, h("strong", {}, p.shortName), p.deathDate ? h("span", { class: "badge" }, `ö. ${p.deathDate}`) : null,
          h("div", {}, p.fullName), personIdentity(p.source), p.originalName ? h("div", { class: "arabic", dir: "rtl", lang: "ar" }, p.originalName) : null, p.description ? h("div", { class: "muted small" }, p.description) : null),
        relationsButton(p, panel),
        tabakatButton(p, panel, openPdf),
        /^https:\/\//.test(p.source) ? h("button", { class: "btn small", onclick: () => void call("openLink", p.source) }, "Kaynak") : null)) : [h("p", { class: "muted" }, q.value.trim().length < 2 ? "" : "Bulunamadı.")]));
    }, 200);
  });
  return h("div", { class: "module" }, h("div", { class: "toolbar" }, q), out);
}

// ------------------------------------------------------------------ Word eşitlemesi

function syncModule(): HTMLElement {
  const body = h("div", { class: "module-body" });
  const draw = async () => {
    const [st, conflicts] = await Promise.all([
      call<{ wordReceivedAt: string | null }>("status"),
      call<{ id: number; key: string; title: string; kind: string; authority: boolean; current?: unknown; path: string; local: unknown; remote: unknown; chosen: unknown }[]>("conflicts"),
    ]);
    const val = (v: unknown) => (v === undefined || v === null ? "(boş)" : typeof v === "string" ? v : JSON.stringify(v).slice(0, 200));
    clear(body,
      h("div", { class: "steps" },
        h("div", { class: "step" }, h("h3", {}, "1. Word'den al"), h("p", {}, "Word'de Künye → Aktar → Tam yedek ile dosyayı kaydedin, sonra buradan seçin. Kayıtlar alan alan birleştirilir; iki tarafta farklı değiştirilen alan aşağıda sorulur. Önce otomatik yedek alınır, hiçbir kayıt kalıcı silinmez."),
          h("button", { class: "btn primary", onclick: async () => {
            const r = await call<{ received: number; added: number; updated: number; unchanged: number; conflicts: number; trashed: number } | null>("wordReceive");
            if (r) notify(`Word'den ${r.received} kaynak: ${r.added} yeni, ${r.updated} güncellendi, ${r.unchanged} aynı${r.trashed ? `, ${r.trashed} Word'de silindiği için çöpe` : ""}${r.conflicts ? `, ${r.conflicts} çakışma soruluyor` : ""}.`, r.conflicts ? "warning" : "success", 12000);
            await draw();
            await refresh(true);
          } }, "Word yedeğini seç…"),
          h("p", { class: "muted small" }, st.wordReceivedAt ? `Son alış: ${st.wordReceivedAt.slice(0, 16).replace("T", " ")}` : "Henüz Word'den alınmadı.")),
        h("div", { class: "step" }, h("h3", {}, "2. Word'e ver"), h("p", {}, "Word'deki hâlinden farklı kaynaklar bir dosyaya yazılır. Word'de Künye → Aktar → Dosyadan al ile alın. Word'de o arada düzenlenmiş kaynak ezilmez; bir sonraki alışta birleştirilir."),
          h("button", { class: "btn", disabled: !st.wordReceivedAt, onclick: async () => {
            const r = await call<{ file: string; items: number } | null>("wordPackage");
            if (r) notify(`${r.file}: ${r.items} kaynak Word'e verilmek üzere yazıldı.`, "success");
          } }, "Paketi kaydet…"))),
      h("p", { class: "muted small" }, "Masaüstü kapalıyken Word'deki Künye bütün işlevleriyle çalışmayı sürdürür; eşitleme yalnız bu iki adımda olur. Canlı bağlantı (dosyasız eşitleme) Word ortamlarındaki deneme sonuçlanınca eklenecek (KI-066)."),
      h("h3", {}, "Word'de şahıs kartı"),
      h("p", {}, "Dosya, kaynaklı eser nispetlerini ve tüm etkin kaynakların fişlerini yorumlarıyla içerir. Özel bilgilerinizi korumak için yerel bir klasör seçin. Fişi kişiye bağlamak için Künye ID’sini fişe etiket olarak ekleyin."),
      h("button", { class: "btn", onclick: async () => {
        try {
          const r = await call<{ slips: number; claims: number } | null>("cardExport");
          if (r) notify(`${r.slips} fiş ve ${r.claims} nispet kaydedildi. Word'de Şahıs kartı → Masaüstü dosyasını aç.`, "success");
        } catch (err) { notify((err as Error).message, "error"); }
      } }, "Şahıs kartı dosyasını kaydet…"),
      h("h3", {}, `Çakışmalar (${conflicts.length})`),
      conflicts.length ? h("div", { class: "conflicts" }, ...conflicts.map((c) => {
        if (c.authority) {
          const option = (take: "local" | "remote" | "chosen", label: string) => {
            const value = take === "chosen" ? c.current : c[take];
            return h("div", {}, h("details", {}, h("summary", {}, label), h("pre", {}, value === null ? "Silindi" : JSON.stringify(value, null, 2))),
              h("button", { class: "btn small", onclick: async () => {
                if (take !== "chosen" && value === null && !window.confirm("Kaydın silinmesini onaylıyor musunuz?")) return;
                try { await call("resolveConflict", c.id, take); await draw(); }
                catch (err) { notify((err as Error).message, "error"); }
              } }, take === "chosen" ? "Güncel kaydı koru ve kapat" : value === null ? "Silmeyi onayla" : label + " sürümünü kullan"));
          };
          return h("div", { class: "card conflict" }, h("div", { class: "card-main" },
            h("strong", {}, c.title || c.key), h("p", {}, "Otorite kaydının iki sürümünü inceleyip birini seçin."),
            option("local", "Bu bilgisayar"), option("remote", "Diğer kopya"),
            c.current !== undefined ? option("chosen", "Karar beklerken değişen kayıt") : null));
        }
        return h("div", { class: "card conflict" },
        h("div", { class: "card-main" }, h("strong", {}, c.title || c.key), h("span", { class: "muted small" }, ` ${c.kind === "alan" ? c.path.replace(/^fields\./, "") : "Word'de silindi, burada düzenlenmişti"}`),
          c.kind === "alan" ? h("div", { class: "cmp" }, h("div", {}, h("span", { class: "pv-label" }, "Masaüstü"), val(c.local)), h("div", {}, h("span", { class: "pv-label" }, "Word"), val(c.remote))) : null),
        h("div", { class: "row-actions" },
          h("button", { class: "btn small", onclick: async () => { await call("resolveConflict", c.id, "local"); await draw(); } }, c.kind === "alan" ? "Masaüstündeki" : "Kaydı koru"),
          h("button", { class: "btn small", onclick: async () => { await call("resolveConflict", c.id, "remote"); await draw(); } }, c.kind === "alan" ? "Word'deki" : "Çöpe taşı")));
      })) : h("p", { class: "muted" }, "Açık çakışma yok."));
  };
  void draw();
  bridge.on("degisti", () => { if (state.tab === "esitleme") void draw(); });
  return h("div", { class: "module" }, body, connectorPanel());
}

/** Künye Connector (tarayıcı eklentisi) bağlantısı: aç/kapat, eşleştirme kodu, bağlı eklentiler. */
function connectorPanel(): HTMLElement {
  const box = h("section", { class: "module-body connector-panel", "aria-label": "Künye Connector" });
  type Status = { enabled: boolean; port: number | null; clients: { id: string; name: string; created: string; lastSeen?: string }[] };
  const draw = async () => {
    const st = await call<Status>("connectorStatus");
    const toggle = h("input", { type: "checkbox", "aria-label": "Connector bağlantısı", ...(st.enabled ? { checked: true } : {}) }) as HTMLInputElement;
    toggle.addEventListener("change", () => {
      void call<AppSettings>("setSettings", { connector: toggle.checked })
        .then(() => draw())
        .catch((e: Error) => { notify(e.message, "error"); void draw(); });
    });
    const code = h("p", { class: "pair-code", "aria-live": "polite" });
    clear(box,
      h("h3", {}, "Künye Connector (tarayıcı eklentisi)"),
      h("p", {}, "Tarayıcıdaki Künye Connector, açık sayfanın künyesini (DergiPark, DİA, yayıncı sayfaları, açık arşivler, kütüphane katalogları) buraya kaydeder. Bağlantı yalnız bu bilgisayarın içindedir (127.0.0.1); eklenti kütüphanenizi okuyamaz, yalnız sizin onayladığınız kaydı ekler."),
      h("label", { class: "check" }, toggle, " Connector bağlantısını aç"),
      st.enabled ? h("div", {},
        h("button", { class: "btn", onclick: async () => {
          const r = await call<{ code: string; validSeconds: number }>("connectorPair");
          clear(code, `Eşleştirme kodu: `, h("strong", {}, r.code), ` (${Math.round(r.validSeconds / 60)} dakika geçerli, tek kullanımlık). Kodu tarayıcıdaki Künye Connector'a yazın.`);
        } }, "Eşleştirme kodu göster"),
        code,
        h("h4", {}, `Bağlı eklentiler (${st.clients.length})`),
        st.clients.length ? h("ul", { class: "plain" }, ...st.clients.map((c) => h("li", {}, `${c.name} · eşleştirme ${c.created.slice(0, 10)}${c.lastSeen ? ` · son kullanım ${c.lastSeen.slice(0, 16).replace("T", " ")}` : ""} `,
          h("button", { class: "btn small", onclick: async () => { await call("connectorRevoke", c.id); await draw(); } }, "Bağlantıyı kaldır")))) : h("p", { class: "muted small" }, "Henüz eşleştirilmiş eklenti yok.")) : h("p", { class: "muted small" }, "Kapalıyken Künye hiçbir bağlantı kabul etmez."));
  };
  void draw().catch(() => undefined);
  return box;
}

// ------------------------------------------------------------------ yedekler

function backupModule(): HTMLElement {
  const body = h("div", { class: "module-body" });
  const draw = async () => {
    const [b, st, info, count] = await Promise.all([call<{ file: string; size: number; at: string }[]>("backups"), call<{ dataDir: string; size: number; items: number; schema: number }>("status"), call<{ version: string; platform: string }>("appInfo"), call<number>("legacyWorkCount")]);
    clear(body,
      h("p", {}, `Kütüphane: ${st.items} kaynak, ${(st.size / 1048576).toFixed(1)} MB, şema v${st.schema}. Veri klasörü: `, h("code", {}, st.dataDir)),
      h("div", { class: "row-actions" },
        h("button", { class: "btn primary", onclick: async () => { const r = await call<{ dir: string } | null>("fullBackup"); if (r) notify(`Tam yedek (veri tabanı ve ekler): ${r.dir}`, "success", 10000); } }, "Tam yedek al…"),
        h("button", { class: "btn", onclick: async () => { await call("autoBackup"); await draw(); } }, "Şimdi kopya al"),
        h("button", { class: "btn", onclick: async () => { const r = await call<{ previous: string; items: number } | null>("restore"); if (r) { notify(`Geri yüklendi (${r.items} kaynak). Önceki hâlin kopyası: ${r.previous}`, "success", 12000); await refresh(); await draw(); } } }, "Yedekten geri yükle…"),
        h("button", { class: "btn", onclick: () => exportForm() }, "Künye yedeği / dışa aktar…")),
      count ? h("section", {},
        h("h3", {}, "Eski eserler"),
        h("p", {}, `${count} eski esere Künye ID verilebilir. PDF bağlantıları korunur. Önce ayrı bir veritabanı kopyası alınır.`),
        h("button", { class: "btn", onclick: async () => {
          if (!window.confirm(`${count} eser taşınsın mı? Geri dönmek için işlem öncesi yedeği yükleyebilirsiniz. Bu, sonraki değişiklikleri de geri alır.`)) return;
          try {
            const r = await call<{ count: number; backup?: string }>("migrateWorks", count);
            if (r.count) notify(`${r.count} eser taşındı. Önceki kopya: ${r.backup}`, "success", 12000);
          } catch (err) { notify((err as Error).message, "error"); }
          await draw();
        } }, "Eski eserleri taşı…")) : null,
      h("h3", {}, "Veritabanı kopyaları"),
      h("p", { class: "muted small" }, "Künye her gün ilk açılışta, Word'den almadan önce ve şema geçişinden önce kütüphanenin kopyasını alır (en yeni 10 kopya kalır)."),
      h("table", { class: "table" }, h("thead", {}, h("tr", {}, h("th", {}, "Dosya"), h("th", {}, "Boyut"), h("th", {}, "Tarih"))),
        h("tbody", {}, ...b.map((x) => h("tr", {}, h("td", {}, x.file.split(/[\\/]/).pop() ?? ""), h("td", {}, `${(x.size / 1048576).toFixed(1)} MB`), h("td", {}, x.at.slice(0, 16).replace("T", " ")))))),
      h("p", { class: "muted small" }, `Künye Masaüstü ${info.version} · ${info.platform}`),
      h("div", { class: "row-actions" }, h("button", { class: "btn", onclick: () => void checkUpdate() }, "Güncellemeleri denetle")));
  };
  void draw();
  return h("div", { class: "module" }, body);
}

async function checkUpdate() {
  const r = await call<{ status: string; latest?: string; current: string; error?: string }>("checkUpdate");
  const msg: Record<string, string> = {
    guncel: `Künye güncel (${r.current}).`,
    "yayin-yok": "Henüz yayımlanmış bir masaüstü güncellemesi yok.",
    ulasilamadi: `Güncelleme bilgisine ulaşılamadı${r.error ? ` (${r.error})` : ""}. Künye çevrimdışı çalışmayı sürdürür.`,
    "paket-yok": `${r.latest} bu işletim sistemi için yayımlanmadı.`,
    vazgecildi: "Güncelleme ertelendi.",
    indirildi: "Kurulum dosyası indirildi ve doğrulandı.",
  };
  notify(msg[r.status] ?? r.status, r.status === "ulasilamadi" ? "warning" : "info");
}

// ------------------------------------------------------------------ sağ bölme ve seçim

async function select(keys: string[]) {
  if (keys[0] === "*") {
    const all: string[] = [];
    for (let off = 0; off < 20_000; off += 1000) {
      const p = await call<Page>("list", { view: state.view, query: state.query, sort: list.sort, desc: list.desc, offset: off, limit: 1000 });
      all.push(...p.rows.map((r: ListRow) => r.key));
      if (off + 1000 >= p.total) break;
    }
    keys = all;
    list.selectKeys(keys);
  }
  state.selected = keys;
  if (keys.length === 1) await editor.show(keys[0]!);
  else if (keys.length > 1) bulkPanel(keys);
  else editor.empty("Bir kaynak seçin.");
}

function bulkPanel(keys: string[]) {
  const o = state.overview!;
  const coll = h("select", { "aria-label": "Koleksiyon" }, h("option", { value: "" }, "Koleksiyon seçin…"), ...o.collections.map((c) => h("option", { value: c.key }, c.name)));
  const tag = h("input", { type: "text", placeholder: "Etiket", "aria-label": "Etiket" });
  const inTrash = state.view.kind === "trash";
  const actions: HTMLElement[] = [
    h("div", { class: "inline-form" }, coll, h("button", { class: "btn small", onclick: async () => { if (!coll.value) return; const n = await call<number>("setCollection", keys, coll.value, true); notify(`${n} kaynak koleksiyona eklendi.`, "success"); } }, "Ekle"),
      state.view.kind === "collection" ? h("button", { class: "btn small", onclick: async () => { const n = await call<number>("setCollection", keys, (state.view as { key: string }).key, false); notify(`${n} kaynak bu koleksiyondan çıkarıldı.`, "success"); } }, "Bu koleksiyondan çıkar") : null),
    h("div", { class: "inline-form" }, tag, h("button", { class: "btn small", onclick: async () => { const n = await call<number>("setTag", keys, tag.value, true); notify(`${n} kaynağa etiket eklendi.`, "success"); } }, "Etiketle")),
    h("button", { class: "btn", onclick: () => void call<{ first: string[] }>("preview", keys).then((p) => { const box = h("div", { class: "preview" }, ...p.first.map((x) => { const d = new DOMParser().parseFromString(`<body>${x}`, "text/html"); return h("p", {}, d.body.textContent ?? ""); })); modal("Atıf önizlemesi", box, []); }) }, "Atıfları önizle"),
    h("button", { class: "btn", onclick: () => exportForm() }, "Seçilenleri dışa aktar…"),
  ];
  if (state.view.kind === "duplicates" || keys.length <= 5) {
    actions.push(h("button", { class: "btn", onclick: async () => {
      const master = await call<Item>("merge", keys[0], keys.slice(1));
      notify(`Birleştirildi; ${keys.length - 1} kayıt çöpe taşındı (geri alınabilir).`, "success");
      list.selectKeys([master.key]);
      await select([master.key]);
    } }, `Birleştir (ilk seçilen ana kayıt)`));
  }
  actions.push(inTrash
    ? h("div", { class: "row-actions" },
      h("button", { class: "btn", onclick: async () => { await call("trash", keys, false); notify("Geri alındı.", "success"); } }, "Çöpten geri al"),
      h("button", { class: "btn danger", onclick: async () => { if (!window.confirm(`${keys.length} kaynak kalıcı olarak silinsin mi? Ekleri de silinir.`)) return; await call("purge", keys); } }, "Kalıcı sil"))
    : h("button", { class: "btn danger", onclick: async () => { const n = await call<number>("trash", keys, true); notify(`${n} kaynak çöpe taşındı.`, "success"); } }, "Çöpe taşı"));
  editor.empty(`${keys.length} kaynak seçili.`, h("div", { class: "bulk" }, ...actions));
}

async function newItem() {
  const it = await call<Item>("create", "book", state.view.kind === "collection" ? state.view.key : null);
  if (state.view.kind !== "all" && state.view.kind !== "collection") await setView({ kind: "all" });
  else await refresh(true);
  list.selectKeys([it.key]);
  state.selected = [it.key];
  await editor.show(it.key);
  (editor.el.querySelector(".f-title textarea") as HTMLElement | null)?.focus();
}

function drawStatus() {
  const o = state.overview;
  clear(statusBar, h("span", {}, `${list.total} kaynak gösteriliyor`), o ? h("span", {}, `kütüphanede ${o.items}`) : null, o?.conflicts ? h("span", { class: "warn" }, `${o.conflicts} çakışma`) : null, h("span", { class: "grow" }), h("span", { class: "muted" }, "Yerel · çevrimdışı çalışır"));
}

// ------------------------------------------------------------------ başlangıç

async function start() {
  const t = performance.now();
  document.body.append(h("div", { class: "app" }, sidebar, center, right), statusBar);
  right.append(editor.el);
  let timer = 0;
  searchBox.addEventListener("input", () => {
    clearTimeout(timer);
    timer = window.setTimeout(() => {
      state.query = searchBox.value.trim();
      list.setSort(state.query ? "relevance" : list.sort === "relevance" ? "title" : list.sort, false);
      void list.reset().then(drawStatus);
    }, 180);
  });
  searchBox.addEventListener("keydown", (e) => { if (e.key === "ArrowDown") list.focus(); });
  document.addEventListener("keydown", (e) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test((e.target as HTMLElement).tagName);
    if (e.key === "Delete" && !typing && state.selected.length && state.tab === "kutuphane") {
      e.preventDefault();
      if (state.view.kind !== "trash") void call<number>("trash", state.selected, true).then((n) => notify(`${n} kaynak çöpe taşındı.`, "success"));
    }
  });
  bridge.on("degisti", () => scheduleRefresh());
  document.addEventListener("kunye:pdf", (e) => { const d = (e as CustomEvent<{ itemKey: string; att: string; page?: number }>).detail; openPdf(d.itemKey, d.att, d.page); });
  bridge.on("guncelleme", (r) => { if ((r as { status: string }).status === "var") notify(`Künye ${(r as { latest: string }).latest} yayımlandı. Yedekler → Güncellemeleri denetle.`, "info", 15000); });
  bridge.on("komut", (cmd) => {
    switch (cmd) {
      case "yeni": return void newItem();
      case "ice-aktar": return void importFiles();
      case "disa-aktar": return exportForm();
      case "word": return openTab("esitleme");
      case "tam-yedek":
      case "geri-yukle": return openTab("yedek");
      case "ara": openTab("kutuphane"); return searchBox.focus();
      case "guncelleme": return void checkUpdate();
      case "hakkinda": return void call<{ version: string; electron: string; platform: string }>("appInfo").then((i) => modal("Künye Masaüstü", h("div", {}, h("p", {}, `Sürüm ${i.version} · ${i.platform}`), h("p", { class: "muted" }, "Yerel öncelikli akademik kaynak yönetimi. Hesap, bulut ya da yapay zekâ aboneliği gerekmez; kütüphaneniz bu bilgisayarda kalır.")), []));
    }
  });
  // Pencere adresi: #koleksiyon=KEY, #sekme=katalog, #kayit=KEY (ayrı pencerede açılanlar)
  const hash = new URLSearchParams(location.hash.slice(1));
  state.overview = await call<Overview>("overview");
  const coll = hash.get("koleksiyon");
  if (coll) state.view = { kind: "collection", key: coll, deep: true };
  drawSidebar();
  const tab = hash.get("sekme") as TabId | null;
  if (tab && tab in TAB_LABEL) openTab(tab);
  else drawCenter();
  await list.reset();
  drawStatus();
  const rec = hash.get("kayit");
  if (rec) {
    list.selectKeys([rec]);
    state.selected = [rec];
    await editor.show(rec);
  }
  bridge.ready({ ms: Math.round(performance.now() - t), rows: list.total });
}

void start().catch((e: Error) => {
  document.body.append(h("div", { class: "fatal" }, h("h1", {}, "Künye açılamadı"), h("p", {}, e.message)));
});
