/** Vefeyât pane — shared state, messages, the busy bar and long-operation runner, the cached reading of the document, İşlem geçmişi. */
import { paneRoot } from "../host.js";
import { Catalog, NameIndex, type Person } from "../../core/index.js";
import { DEFAULT_SETTINGS, type Lookup, type Settings, type View, settingsSummary } from "../logic.js";
import { type InventoryFilter, type InventoryRow, type Segment, buildInventoryAsync, placeOf } from "../inventory.js";
import { type HistoryEntry, type HistoryKind, addHistory, parseHistory } from "../bulk.js";
import { readSpellings, readExclusions, readConfirmations, readDocument, documentVersion, readSettings, refreshSettings, InKunyeCitation } from "../word.js";

import { renderDetails } from "./selected.js";
import { renderHistory } from "./tools.js";

declare const __VERSION__: string;

export interface State {
  catalog: Catalog | null;
  /** The catalog from the CSV alone; `catalog` adds Kendi şahıslarım to it. */
  baseCatalog: Catalog | null;
  /** The chosen Ek kataloglar (Wikidata fields), DİA's people left out. */
  extraCatalogs: Catalog[];
  catalogSource: "user" | "embedded" | null;
  alias: string | null;
  found: Lookup | null;
  chosen: Person | null;
  settings: Settings;
  busy: boolean;
  index: NameIndex | null;
  segments: Segment[];
  rows: InventoryRow[];
  page: number;
  /** Şahıs dökümü süzgeci and name search. */
  filter: InventoryFilter;
  query: string;
  selectedRow: number | null;
  audit: InventoryRow[] | null;
  auditAt: number;
  mention: string | null;
  confirmed: boolean;
}

export const state: State = {
  catalog: null,
  baseCatalog: null,
  extraCatalogs: [],
  catalogSource: null,
  alias: null,
  found: null,
  chosen: null,
  settings: DEFAULT_SETTINGS,
  busy: false,
  index: null,
  segments: [],
  rows: [],
  page: 0,
  filter: "all",
  query: "",
  selectedRow: null,
  audit: null,
  auditAt: 0,
  mention: null,
  confirmed: false,
};

export const PAGE_SIZE = 250;

export const $ = <T extends HTMLElement>(id: string): T => {
  const element = paneRoot().getElementById(id);
  if (!element) throw new Error(`Missing #${id}`);
  return element as T;
};

/** The last messages and page errors of this session, for Sorun bildir (newest last). */
export const events: string[] = [];

export function noteEvent(kind: string, text: string): void {
  const line = text.replace(/\s+/g, " ").trim();
  if (!line) return;
  events.push(`${new Date().toLocaleTimeString("tr-TR", { hour12: false })} ${kind}: ${line.slice(0, 300)}`);
  if (events.length > 20) events.shift();
}

export function setMessage(text: string, kind: "info" | "warning" | "error" | "success" = "info"): void {
  if (kind !== "success" || text) noteEvent(kind === "info" ? "bilgi" : kind === "warning" ? "uyarı" : kind === "error" ? "hata" : "tamam", text);
  const box = $("message");
  box.textContent = text;
  box.className = `message ${kind}`;
  box.hidden = text.length === 0;
}

export function showView(view: View): void {
  paneRoot().querySelectorAll<HTMLElement>(".view").forEach((element) => {
    const active = element.id === `view-${view}`;
    element.hidden = !active;
    if (active) $("view-title").textContent = element.dataset.title ?? "Vefeyât";
  });
  $("back").hidden = view === "secili";
}

export async function loadSettings(): Promise<void> {
  await refreshSettings();
  state.settings = readSettings();
  $("settings-summary").textContent = settingsSummary(state.settings);
}

export let busyLabel = "";

export let busyStarted = 0;

export let busyTimer = 0;

export let cancelRequested = false;

/** Thrown from a progress callback when the user pressed İptal. */
export class Cancelled extends Error {}

/** Progress callback for long Word operations: updates the bar, honours İptal. */
export function progress(label: string): (done: number, total: number) => void {
  const started = Date.now();
  return (done, total) => {
    if (cancelRequested) throw new Cancelled();
    let eta = "";
    const elapsed = (Date.now() - started) / 1000;
    if (done > 0 && done < total && elapsed > 5) {
      const left = Math.round((elapsed / done) * (total - done));
      eta = left >= 60 ? ` · kalan ~${Math.round(left / 60)} dk` : ` · kalan ~${left} sn`;
    }
    $("busy-text").textContent = `${label}… ${done.toLocaleString("tr-TR")} / ${total.toLocaleString("tr-TR")}${eta}`;
  };
}

export function showBusy(label: string): void {
  busyLabel = label;
  busyStarted = Date.now();
  cancelRequested = false;
  $("busy").hidden = false;
  $("busy-text").textContent = `${label}…`;
  $("busy-time").textContent = "";
  window.clearInterval(busyTimer);
  busyTimer = window.setInterval(() => {
    const seconds = Math.round((Date.now() - busyStarted) / 1000);
    $("busy-time").textContent = seconds >= 60 ? `${Math.floor(seconds / 60)} dk ${seconds % 60} sn` : `${seconds} sn`;
  }, 1000);
}

export function hideBusy(): void {
  window.clearInterval(busyTimer);
  $("busy").hidden = true;
}

export async function run(task: () => Promise<void>, label = ""): Promise<void> {
  if (state.busy) {
    // Never ignore a click silently: say what is still running.
    setMessage(`${busyLabel || "Önceki işlem"} sürüyor. Bitmesini bekleyin ya da İptal'e basın.`, "warning");
    $("busy").hidden = !busyLabel;
    return;
  }
  state.busy = true;
  if (label) showBusy(label);
  renderDetails();
  try {
    await task();
  } catch (error) {
    if (error instanceof Cancelled || (error as { cause?: unknown }).cause instanceof Cancelled) {
      setMessage("İptal edildi. Yarım kalan işin izlerini ilgili komutla temizleyebilirsiniz (ör. Dizini tamamen kaldır).", "warning");
      return;
    }
    if (error instanceof InKunyeCitation) {
      setMessage(error.message, "warning");
      return;
    }
    const office = ((error as { cause?: unknown }).cause ?? error) as { code?: string; debugInfo?: { errorLocation?: string; statement?: string } };
    const detail = [office.code, office.debugInfo?.errorLocation].filter(Boolean).join(" · ");
    console.error(error);
    // A fault of the code itself (not a refusal by Word) carries its place, for the report.
    const where = !office.code && error instanceof TypeError ? `: ${errorTrace(error)}` : "";
    setMessage(`Word işlemi tamamlanamadı: ${String(error)}${detail ? ` (${detail})` : ""}${where} [Vefeyât ${__VERSION__}]`, "error");
  } finally {
    state.busy = false;
    busyLabel = "";
    hideBusy();
    renderDetails();
  }
}

/** Reading the inventory was built from: document version and identity settings version. */

/** The document read as a whole (cached for two minutes; inserting dates does not change identities). */
/** Reading the inventory was built from, and identity-settings changes since. */
export const versions = { rowsBuiltFor: "", identity: 0 };

/**
 * The name index of the current catalog, built step by step (the window stays
 * responsive); the one being built is shared, and a catalog change starts anew.
 */
let indexing: { catalog: Catalog; promise: Promise<NameIndex> } | null = null;
export async function ensureIndex(): Promise<NameIndex | null> {
  const catalog = state.catalog;
  if (!catalog) return null;
  if (state.index && state.index.people === catalog.people) return state.index;
  if (!indexing || indexing.catalog !== catalog) indexing = { catalog, promise: NameIndex.build(catalog.people) };
  const index = await indexing.promise;
  if (state.catalog === catalog) state.index = index;
  return index;
}

export async function documentRows(): Promise<InventoryRow[]> {
  if (!state.catalog) return [];
  const read = await readDocument();
  // Confirmations, exclusions and preferred spellings change identities too.
  const stamp = `${documentVersion()}|${versions.identity}|${JSON.stringify([readConfirmations(), readExclusions(), readSpellings()])}`;
  if (state.rows.length > 0 && stamp === versions.rowsBuiltFor) return state.rows;
  await ensureIndex();
  state.segments = read.segments;
  state.rows = await buildInventoryAsync(read.segments, state.catalog, state.index ?? undefined, readConfirmations(), readExclusions(), readSpellings());
  versions.rowsBuiltFor = stamp;
  return state.rows;
}

// ---- Şahıs dökümü ----

/** "3 dipnot, 1 sonnot": what was read, so a missing note shows at once. */
export function noteCounts(segments: readonly Segment[]): string {
  const foot = segments.filter((s) => placeOf(s) === "Dipnot").length;
  const end = segments.filter((s) => placeOf(s) === "Sonnot").length;
  return `${foot} dipnot, ${end} sonnot`;
}

export const placeOfRow = (row: { segment: number }) => placeOf(state.segments[row.segment]);

/** The row just clicked in a list stays marked, the others are unmarked. */
export function markSelected(item: HTMLElement): void {
  for (const sibling of item.parentElement?.children ?? []) sibling.setAttribute("aria-selected", "false");
  item.setAttribute("aria-selected", "true");
}

// ---- İşlem geçmişi ----

export const HISTORY_KEY = "vefeyat.history";

export function loadHistory(): HistoryEntry[] {
  try {
    return parseHistory(window.sessionStorage.getItem(HISTORY_KEY));
  } catch {
    return [];
  }
}

export let history: HistoryEntry[] = loadHistory();

export function logHistory(kind: HistoryKind, text: string, control?: number): void {
  history = addHistory(history, control === undefined ? { kind, text } : { kind, text, control });
  try {
    window.sessionStorage.setItem(HISTORY_KEY, JSON.stringify(history));
  } catch {
    /* private mode: kept in memory only */
  }
  if (!$("view-gecmis").hidden) renderHistory();
}

export function clearHistory(): void {
  history = [];
  try {
    window.sessionStorage.removeItem(HISTORY_KEY);
  } catch {
    /* ignored */
  }
}

export function requestCancel(): void {
  cancelRequested = true;
}

/** The message and the first places of the stack, short enough for the Sorun bildir report. */
export function errorTrace(error: unknown): string {
  if (!(error instanceof Error)) return String(error);
  const frames = (error.stack ?? "").split("\n").slice(1, 4).map((l) => l.trim().replace(/^at /, "").replace(/https?:\/\/[^ )]*\//g, ""));
  return [error.message, ...frames].join(" ← ");
}
