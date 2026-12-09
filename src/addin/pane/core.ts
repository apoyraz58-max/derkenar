/**
 * Shared pane state and helpers: the library in memory, the document state,
 * the CSL renderer, messages, and a queue that keeps Word operations in order.
 */
import { DEFAULT_STYLE } from "../../core/docstate.js";
import { Renderer } from "../../core/engine.js";
import { SearchIndex } from "../../core/search.js";
import { safeUrl, URL_ATTRS } from "../../core/safeurl.js";
import { BUILTIN_STYLES } from "../../core/styles.js";
import type { CiteRef, DocState } from "../../core/types.js";
import type { SavedSearch } from "../../core/searchquery.js";
import { type Collection, type Item, now } from "../../core/zotero.js";
import type { Snapshot } from "../../core/snapshots.js";
import type { LibraryCopy } from "../../core/librarycopy.js";
import * as store from "../store.js";
import * as word from "../word.js";
import { measure, record } from "../perf.js";

export const S = {
  items: [] as Item[],
  byKey: new Map<string, Item>(),
  index: new SearchIndex(),
  collections: [] as Collection[],
  searches: [] as SavedSearch[],
  /** Zotero-style colored tags: tag → color, in order (keys 1–9 in Zotero). */
  tagColors: [] as { tag: string; color: string }[],
  doc: null as DocState | null,
  /** Citation being built or edited. */
  basket: [] as CiteRef[],
  editing: null as string | null,
  basketDirty: false,
  /** Items ticked in the library list. */
  selected: new Set<string>(),
  /** Library view value ("all", "c:KEY", "trash" …). */
  libView: "all",
  /** "Sırayla düzelt": the records to go through, and where we are. */
  review: null as { keys: string[]; at: number } | null,
  /** A library copy in this document that is not this library's own: offered, never merged by itself. */
  copyOffer: null as { copy: LibraryCopy; fresh: number; empty: boolean; saved: string } | null,
};

export const $ = <T extends HTMLElement = HTMLElement>(id: string): T => document.getElementById(id) as T;

/**
 * Small element builder: h("button", { class: "link", onclick }, "Sil").
 * URL attributes (href, src …) pass through `safeUrl`: a `javascript:` or
 * other unsafe address from a record is dropped, never set.
 */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, unknown> = {}, ...kids: (Node | string | null | undefined | false)[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith("on")) {
      // Handlers are functions only; a string would be inline script.
      if (typeof v === "function") (el as unknown as Record<string, unknown>)[k] = v;
    }
    else if (k === "class") el.className = String(v);
    else if (k === "value" || k === "checked" || k === "selected" || k === "hidden" || k === "disabled") (el as unknown as Record<string, unknown>)[k] = v;
    else if (URL_ATTRS.has(k.toLowerCase())) {
      const url = safeUrl(v, location.href);
      if (url) el.setAttribute(k, url);
    } else el.setAttribute(k, v === true ? "" : String(v));
  }
  for (const kid of kids) if (kid !== null && kid !== undefined && kid !== false) el.append(kid);
  return el;
}

export function setMessage(text: string, kind: "info" | "success" | "warning" | "error" = "info"): void {
  const m = $("message");
  m.textContent = text;
  m.className = `message ${kind}`;
  m.hidden = !text;
}

let busyCount = 0;
export async function run<T>(label: string, task: () => Promise<T>): Promise<T | undefined> {
  busyCount++;
  $("busy-text").textContent = `${label}…`;
  $("busy").hidden = false;
  try {
    return await task();
  } catch (e) {
    console.error(e);
    setMessage(e instanceof Error ? e.message : String(e), "error");
    return undefined;
  } finally {
    if (--busyCount === 0) $("busy").hidden = true;
  }
}

/** Word operations run one at a time (the watcher must not interleave with an insert). */
let queue: Promise<unknown> = Promise.resolve();
export function serial<T>(task: () => Promise<T>): Promise<T> {
  const next = queue.then(task, task);
  queue = next.catch(() => undefined);
  return next;
}

export function doc(): DocState {
  if (!S.doc) {
    S.doc = word.loadState();
    if (!S.doc.style) S.doc.style = DEFAULT_STYLE;
  }
  return S.doc;
}

// ---------------------------------------------------------------- views

const listeners = new Map<string, (() => void)[]>();
export function onShow(view: string, fn: () => void): void {
  listeners.set(view, [...(listeners.get(view) ?? []), fn]);
}

const scrolls = new Map<string, number>();
let current = "atif";

/** Switches the pane to a view; each view keeps its own scroll position. */
export function showView(name: string): void {
  if (name !== current) {
    scrolls.set(current, window.scrollY);
    current = name;
  }
  for (const v of ["atif", "kutuphane", "kaynak", "yeni", "belge", "denetim", "aktar", "veri", "yardim", "vefeyat"]) {
    $(`view-${v}`).hidden = v !== name;
    const tab = document.getElementById(`tab-${v}`);
    tab?.setAttribute("aria-selected", String(v === name || ((name === "kaynak" || name === "yeni") && v === "kutuphane")));
  }
  for (const fn of listeners.get(name) ?? []) fn();
  window.scrollTo(0, scrolls.get(name) ?? 0);
}

// ---------------------------------------------------------------- library

const changeListeners: (() => void)[] = [];
export function onLibraryChange(fn: () => void): void {
  changeListeners.push(fn);
}

export function libraryChanged(): void {
  S.byKey = new Map(S.items.map((i) => [i.key, i]));
  S.index.reset(S.items.filter((i) => !i.deleted));
  for (const fn of changeListeners) fn();
  scheduleCopy();
}

// ---------------------------------------------------------------- library copy in the document

let copyTimer = 0;
let copyReady = false;
/** Content of the copy last written or found in this document: equal → no write. */
let copyWritten = "";
/** The library could not be read: nothing is written from the (empty) memory. */
let storageFailed = false;
export const storageBroken = (): boolean => storageFailed;

/** Id of this library (written into its document copies), and keys deleted for good. */
let libraryId: string | undefined;
let tombstones: Record<string, string> = {};

/**
 * The full-library backup is written only into documents where the user
 * turned it on (`keepLibrary === true`); before 0.3 it was on by default.
 */
export const copyEnabled = (): boolean => doc().keepLibrary === true;

/** A few seconds after the last change, the document's library copy is refreshed. */
function scheduleCopy(): void {
  if (!copyReady || storageFailed || !copyEnabled()) return;
  window.clearTimeout(copyTimer);
  copyTimer = window.setTimeout(() => void saveLibraryCopy(), 4000);
}

/** Above this the copy is rewritten into the .docx on every change; on OneDrive that is felt. */
export const LARGE_COPY = 2 * 1024 * 1024;
let largeCopyTold = false;

function copyData() {
  return { items: S.items, collections: S.collections, searches: S.searches, tagColors: S.tagColors, owner: libraryId, deleted: Object.keys(tombstones) };
}

export async function saveLibraryCopy(force = false): Promise<void> {
  if (storageFailed) return;
  try {
    const { packLibrary, copyContent } = await import("../../core/librarycopy.js");
    const data = copyData();
    const content = copyContent(data);
    if (!force && content === copyWritten) return;
    const t0 = performance.now();
    const xml = packLibrary(data);
    const packed = performance.now();
    await word.writeLibraryCopy(xml);
    record({ name: "CustomXML kütüphane kopyası yazma", at: Math.round(t0), ms: performance.now() - t0, wordMs: performance.now() - packed, syncs: 0, detail: { kayıt: data.items.length, binKarakter: Math.round(xml.length / 100) / 10, paketleme: Math.round((packed - t0) * 10) / 10 } });
    copyWritten = content;
    if (xml.length > LARGE_COPY && !largeCopyTold) {
      largeCopyTold = true;
      setMessage(`Belgedeki kütüphane yedeği büyüdü (${(xml.length / 1048576).toFixed(1)} MB); her değişiklikte belgeye yeniden yazılır ve OneDrive eşitlemesini yavaşlatabilir. Gerekmiyorsa Belge sekmesinde kapatın; o zaman düzenli Künye yedeği alın.`, "info");
    }
  } catch (e) {
    console.warn("Kütüphane belgeye yazılamadı", e);
    setMessage(`Kütüphane yedeği belgeye yazılamadı: ${e instanceof Error ? e.message : String(e)}`, "warning");
  }
}

/** Removes the library copy from this document; citations keep working (their works are in the citation state). */
export async function removeLibraryCopy(): Promise<number> {
  window.clearTimeout(copyTimer);
  const n = await word.deleteLibraryCopy();
  copyWritten = "";
  S.copyOffer = null;
  return n;
}

/** Records keys deleted for good: a document copy never brings them back (KI-032). */
export async function forget(keys: readonly string[]): Promise<void> {
  if (!keys.length) return;
  const t = new Date().toISOString();
  tombstones = { ...tombstones };
  for (const k of keys) tombstones[k] = t;
  await store.setMeta("tombstones", tombstones);
}

/**
 * Reads the document's copy. This library's own copy brings back what
 * storage lacks (cleared cache, re-added add-in) except what was deleted for
 * good. Any other copy (someone else's document, or a copy too old to name
 * its library) is only offered: nothing is added without the user's choice
 * (KI-022). Returns a message or "".
 */
async function restoreFromDocument(): Promise<string> {
  const xml = await word.readLibraryCopy().catch(() => null);
  if (!xml) return "";
  const { unpackLibrary, mergeLibrary, copyOwner, copyContent } = await import("../../core/librarycopy.js");
  const copy = unpackLibrary(xml);
  if (!copy) return "";
  if (copyOwner(copy, libraryId) === "foreign") {
    const have = new Set(S.items.map((i) => i.key));
    const fresh = copy.items.filter((i) => !i.deleted && !have.has(i.key) && !tombstones[i.key]);
    S.copyOffer = { copy, fresh: fresh.length, empty: S.items.length === 0, saved: copy.saved };
    return "";
  }
  copyWritten = copyContent({ items: copy.items, collections: copy.collections, searches: copy.searches, tagColors: copy.tagColors, owner: copy.owner, deleted: copy.deleted ?? [] });
  const merged = mergeLibrary({ items: S.items, collections: S.collections, searches: S.searches }, copy, tombstones);
  if (!merged.added && !merged.updated && merged.collections.length === S.collections.length && merged.searches.length === S.searches.length) return "";
  const wasEmpty = S.items.length === 0;
  await commitMerge(merged);
  if (!S.tagColors.length && copy.tagColors?.length) {
    S.tagColors = copy.tagColors;
    await store.setMeta("tagColors", S.tagColors);
  }
  return wasEmpty ? `Kütüphane bu belgedeki yedekten geri yüklendi (${merged.items.length} kaynak).` : merged.added ? `Belgedeki kütüphane yedeğinden ${merged.added} kaynak geri geldi.` : "";
}

async function commitMerge(merged: { items: Item[]; collections: Collection[]; searches: SavedSearch[] }): Promise<void> {
  await takeSnapshot("before-import").catch(() => undefined);
  await store.writeAll([
    { store: "items", put: merged.items },
    { store: "collections", put: merged.collections },
    { store: "searches", put: merged.searches },
  ]);
  S.items = merged.items;
  S.collections = merged.collections;
  S.searches = merged.searches;
}

/**
 * The user chose to take records from another library's copy in this
 * document: all of them, or the listed keys. A restore point is taken first.
 */
export async function adoptCopy(keys?: ReadonlySet<string>): Promise<number> {
  const offer = S.copyOffer;
  if (!offer) return 0;
  const { mergeLibrary } = await import("../../core/librarycopy.js");
  // Only records this library lacks: a foreign copy never overwrites one of yours.
  const have = new Set(S.items.map((i) => i.key));
  const only = new Set(offer.copy.items.filter((i) => !have.has(i.key) && (!keys || keys.has(i.key))).map((i) => i.key));
  const merged = mergeLibrary({ items: S.items, collections: S.collections, searches: S.searches }, { ...offer.copy, collections: offer.empty ? offer.copy.collections : [], searches: offer.empty ? offer.copy.searches : [] }, tombstones, only);
  await commitMerge(merged);
  S.copyOffer = null;
  libraryChanged();
  return merged.added;
}

export async function loadLibrary(): Promise<void> {
  try {
    const [items, collections, searches, colors, id, gone] = await measure(
      "kütüphane yükleme (IndexedDB)",
      () =>
        Promise.all([
          store.loadItems(),
          store.loadCollections(),
          store.loadSearches(),
          store.getMeta<{ tag: string; color: string }[]>("tagColors"),
          store.getMeta<string>("libraryId"),
          store.getMeta<Record<string, string>>("tombstones"),
        ]),
      ([it]) => ({ kayıt: it.length }),
    );
    S.items = items;
    S.collections = collections;
    S.searches = searches;
    S.tagColors = colors ?? [];
    tombstones = gone ?? {};
    libraryId = id;
    if (!libraryId) {
      libraryId = crypto.randomUUID();
      await store.setMeta("libraryId", libraryId);
    }
  } catch (e) {
    // The library is there but unreadable now: say so, write nothing from an empty memory.
    storageFailed = true;
    console.error(e);
    setMessage(e instanceof Error ? e.message : String(e), "error");
    libraryChanged();
    return;
  }
  const restored = await restoreFromDocument().catch((e) => (console.warn(e), ""));
  copyReady = true;
  libraryChanged();
  if (restored) setMessage(restored, "success");
  else if (S.copyOffer) showCopyOffer();
  // A restore point a day (kept a week): Veri bilgisi → Geri yükleme noktaları.
  window.setTimeout(() => void takeSnapshot("daily").catch(() => undefined), 3000);
  // Ask the browser not to evict the add-in's storage under disk pressure.
  void navigator.storage?.persist?.().catch(() => undefined);
}

/** The notice for a library copy from elsewhere in this document (Belge → Belgedeki kütüphane yedeği). */
export function dismissCopyOffer(): void {
  try {
    if (S.copyOffer) localStorage.setItem(`kunye.copyOffer.${S.copyOffer.saved}`, "1");
  } catch {
    /* ignore */
  }
  const box = document.getElementById("copy-offer");
  if (box) box.hidden = true;
}

export function showCopyOffer(): void {
  const box = document.getElementById("copy-offer");
  const offer = S.copyOffer;
  if (!box) return;
  let dismissed = false;
  try {
    dismissed = Boolean(offer && localStorage.getItem(`kunye.copyOffer.${offer.saved}`));
  } catch {
    /* storage blocked: show it */
  }
  // Nothing this library lacks (e.g. your own copy from before 0.3): no notice.
  box.hidden = !offer || offer.fresh === 0 || dismissed;
  if (box.hidden || !offer) return;
  const text = document.getElementById("copy-offer-text");
  if (text)
    text.textContent = offer.empty
      ? `Kütüphaneniz boş; bu belgede ${offer.copy.items.length} kaynaklık bir kütüphane yedeği var. Sizin yedeğinizse geri yükleyebilirsiniz.`
      : `Bu belgede başka bir kütüphanenin ya da eski bir sürümün yazdığı kütüphane yedeği var (${offer.copy.items.length} kaynak, ${offer.fresh} tanesi sizde yok). Kütüphanenize kendiliğinden eklenmedi.`;
}

/**
 * Adds or replaces items (and removes keys) in memory and storage. `local`:
 * the user changed them here, so Zotero items get the mark for "Zotero'ya gönder".
 */
export async function putItems(items: readonly Item[], remove: readonly string[] = [], local = false): Promise<void> {
  if (local) {
    const t = now();
    items = items.map((i) => ({ ...i, localEdit: t, ...(i.source.startsWith("zotero:") ? { dirty: true } : {}) }));
  }
  await measure("kütüphaneye yazma (IndexedDB)", () => store.write("items", items, remove), () => ({ kayıt: items.length, silinen: remove.length }));
  const map = new Map(S.items.map((i) => [i.key, i]));
  for (const k of remove) map.delete(k);
  for (const i of items) map.set(i.key, i);
  S.items = [...map.values()];
  libraryChanged();
}

/** A local change: new modification time, and Zotero items are marked for "Zotero'ya gönder". */
export function touched(item: Item): Item {
  return { ...item, dateModified: now(), ...(item.source.startsWith("zotero:") ? { dirty: true } : {}) };
}

export async function saveItem(item: Item): Promise<Item> {
  const next = touched(item);
  await putItems([next], [], true);
  return next;
}

export async function putCollections(collections: readonly Collection[], remove: readonly string[] = []): Promise<void> {
  await store.write("collections", collections, remove);
  const map = new Map(S.collections.map((c) => [c.key, c]));
  for (const k of remove) map.delete(k);
  for (const c of collections) map.set(c.key, c);
  S.collections = [...map.values()];
  libraryChanged();
}

export async function putSearches(searches: readonly SavedSearch[], remove: readonly string[] = []): Promise<void> {
  await store.write("searches", searches, remove);
  const map = new Map(S.searches.map((x) => [x.key, x]));
  for (const k of remove) map.delete(k);
  for (const x of searches) map.set(x.key, x);
  S.searches = [...map.values()];
  libraryChanged();
}

export async function setTagColors(colors: { tag: string; color: string }[]): Promise<void> {
  S.tagColors = colors;
  await store.setMeta("tagColors", colors);
  libraryChanged();
}

/** The item as the library has it, else the copy stored in the document. */
export function work(key: string): Item | undefined {
  return S.byKey.get(key) ?? doc().items[key];
}

// ---------------------------------------------------------------- styles and renderer

const textCache = new Map<string, Promise<string>>();
function fetchText(path: string): Promise<string> {
  let p = textCache.get(path);
  if (!p) {
    p = fetch(path).then((r) => {
      if (!r.ok) throw new Error(`${path} yüklenemedi (${r.status}).`);
      return r.text();
    });
    p.catch(() => textCache.delete(path));
    textCache.set(path, p);
  }
  return p;
}

const locales: Record<string, string> = {};
let rendererKey = "";
let renderer: Renderer | null = null;

let previewKey = "";
let previewRenderer: Renderer | null = null;

/** A renderer of its own for previews in the editor, so they never touch the document's. */
export async function getPreviewRenderer(): Promise<Renderer> {
  await getRenderer();
  if (previewRenderer && previewKey === rendererKey) return previewRenderer;
  const d = doc();
  const xml = d.style.startsWith("custom:") ? (d.customStyle?.xml ?? "") : await fetchText(`styles/${d.style}.csl`);
  previewRenderer = new Renderer(xml, (l) => locales[l], d.locale);
  previewKey = rendererKey;
  return previewRenderer;
}

export async function getRenderer(): Promise<Renderer> {
  const d = doc();
  const key = `${d.style}|${d.locale}`;
  if (renderer && rendererKey === key) return renderer;
  const custom = d.style.startsWith("custom:") ? (d.customStyle?.id === d.style ? d.customStyle.xml : (await customStyles()).find((c) => c.id === d.style)?.xml) : undefined;
  if (d.style.startsWith("custom:") && !custom) throw new Error("Bu belgenin stil dosyası bulunamadı; Belge sekmesinden stili yeniden yükleyin ya da başka stil seçin.");
  const [xml] = await Promise.all([
    custom ?? fetchText(`styles/${d.style}.csl`),
    ...["tr-TR", "en-US"].map(async (l) => {
      locales[l] = await fetchText(`styles/locales-${l}.xml`);
    }),
  ]);
  renderer = new Renderer(xml, (l) => locales[l], d.locale);
  rendererKey = key;
  return renderer;
}

export function styleTitle(id: string): string {
  if (id.startsWith("custom:")) return doc().customStyle?.id === id ? doc().customStyle!.title : (customCache.find((c) => c.id === id)?.title ?? "Yüklenen stil");
  return BUILTIN_STYLES.find((s) => s.id === id)?.title ?? id;
}

// ---------------------------------------------------------------- styles loaded from .csl files

export interface CustomStyle {
  id: string;
  title: string;
  xml: string;
}

let customCache: CustomStyle[] = [];

/** Styles the user loaded from .csl files (kept on this computer). */
export async function customStyles(): Promise<CustomStyle[]> {
  customCache = (await store.getMeta<CustomStyle[]>("customStyles").catch(() => undefined)) ?? [];
  return customCache;
}

export async function saveCustomStyles(list: CustomStyle[]): Promise<void> {
  customCache = list;
  await store.setMeta("customStyles", list);
}

export function renderSummary(): void {
  const live = S.items.filter((i) => !i.deleted).length;
  $("summary").textContent = `${styleTitle(doc().style)} · ${live} kaynak`;
}

/** Copies text to the clipboard (falls back to a hidden textarea inside Office). */
export async function copyText(text: string, html?: string): Promise<void> {
  try {
    if (html && "ClipboardItem" in window) {
      await navigator.clipboard.write([new ClipboardItem({ "text/plain": new Blob([text], { type: "text/plain" }), "text/html": new Blob([html], { type: "text/html" }) })]);
      return;
    }
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = h("textarea", { style: "position:fixed;left:-9999px" });
    ta.value = text;
    document.body.append(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
  }
}

export function download(name: string, text: string, type = "application/json"): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = h("a", { href: url, download: name });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ---------------------------------------------------------------- restore points

export async function snapshots(): Promise<Snapshot[]> {
  return (await store.getMeta<Snapshot[]>("snapshots")) ?? [];
}

/** Keeps the library as it is now ("daily": only when none was taken today). */
export async function takeSnapshot(reason: "daily" | "before-restore" | "before-fix" | "before-import" | "manual"): Promise<void> {
  const { snapshotDue, pruneSnapshots } = await import("../../core/snapshots.js");
  const list = await snapshots();
  if (storageFailed) return;
  if (reason === "daily" && (!snapshotDue(list) || !S.items.length)) return;
  const { packLibrary } = await import("../../core/librarycopy.js");
  const packed = packLibrary({ items: S.items, collections: S.collections, searches: S.searches, tagColors: S.tagColors });
  await store.setMeta("snapshots", pruneSnapshots([...list, { saved: new Date().toISOString(), count: S.items.filter((i) => !i.deleted).length, reason, packed }]));
}

/** Back to a restore point; the library as it is now is kept first, so this can be undone too. */
export async function restoreSnapshot(saved: string): Promise<{ trashed: number; count: number }> {
  const snap = (await snapshots()).find((s) => s.saved === saved);
  if (!snap) throw new Error("Geri yükleme noktası bulunamadı.");
  const { unpackLibrary } = await import("../../core/librarycopy.js");
  const { restorePlan } = await import("../../core/snapshots.js");
  const copy = unpackLibrary(snap.packed);
  if (!copy) throw new Error("Geri yükleme noktası okunamadı.");
  await takeSnapshot("before-restore");
  const plan = restorePlan({ items: S.items }, copy, now());
  const keepC = new Set(plan.collections.map((c) => c.key));
  const keepS = new Set(plan.searches.map((x) => x.key));
  const dropC = S.collections.filter((c) => !keepC.has(c.key)).map((c) => c.key);
  const dropS = S.searches.filter((x) => !keepS.has(x.key)).map((x) => x.key);
  // One transaction: an interrupted restore leaves the library as it was.
  await store.writeAll([
    { store: "items", put: plan.items },
    { store: "collections", put: plan.collections, remove: dropC },
    { store: "searches", put: plan.searches, remove: dropS },
  ]);
  const items = new Map(S.items.map((i) => [i.key, i]));
  for (const i of plan.items) items.set(i.key, i);
  S.items = [...items.values()];
  S.collections = plan.collections;
  S.searches = plan.searches;
  libraryChanged();
  return { trashed: plan.trashed, count: copy.items.filter((i) => !i.deleted).length };
}

/** A restore point as a Künye backup file (İçe Aktar reads it back). */
export async function snapshotBackup(saved: string): Promise<string> {
  const snap = (await snapshots()).find((s) => s.saved === saved);
  const { unpackLibrary } = await import("../../core/librarycopy.js");
  const copy = snap ? unpackLibrary(snap.packed) : null;
  if (!copy) throw new Error("Geri yükleme noktası okunamadı.");
  const { backup } = await import("../../core/exporters.js");
  return backup(copy.items, copy.collections);
}
