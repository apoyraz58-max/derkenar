/**
 * The document side: refreshing citations and the bibliography, the
 * automatic-update watcher, document preferences, unlinking.
 *
 * Automatic updates: while the pane is open (Künye asks Word to open it
 * with the document), the order of citations is read every 1.5 s and after
 * every cursor move. Reading the order costs two round trips and no text.
 * When a footnote with a citation is added before another, deleted, cut and
 * pasted, or moved, the order changes and the citations are re-rendered: the
 * first citation of a work becomes the full form, later ones the short form.
 */
import { vefeyatVisible } from "./vefeyat.js";
import { pickerOpen } from "./picker.js";
import { type FoundCitation, type PlanTimings, commitPlan, emptyState, newCitationId, planRefresh, putCitation, renderInput, signature, syncWorks } from "../../core/docstate.js";
import type { Renderer } from "../../core/engine.js";
import type { CiteRef, CslItem } from "../../core/types.js";
import { htmlToSegments, htmlToText } from "../../core/html.js";
import { BUILTIN_STYLES } from "../../core/styles.js";
import { abbreviationList, usedAbbreviations } from "../../core/abbreviations.js";
import { type Item, creatorLine, now, titleOf } from "../../core/zotero.js";
import * as word from "../word.js";
import { $, type CustomStyle, S, customStyles, doc, getRenderer, h, putItems, removeLibraryCopy, renderSummary, run, saveCustomStyles, saveLibraryCopy, serial, setMessage, styleTitle } from "./core.js";
import { cleanupAfterUnlink, renderDocData } from "./docdata.js";
import { clock as perfClock, measure, record } from "../perf.js";

let order: FoundCitation[] = [];
let orderListener: (() => void) | undefined;
export function onOrderChange(listener: () => void): void {
  orderListener = listener;
}
let orphans = new Set<string>();
let lastSignature: string | null = null;

/** From this many citations a full citeproc run is done in slices, outside Word (warmUp). */
const SLICE_FROM = 150;
let warming: Promise<void> | null = null;

/** A long document is being rendered in the background; a new citation is written provisionally meanwhile. */
export function isWarming(): boolean {
  return warming !== null;
}

/**
 * Gives the event loop back between slices of a background run: a message is not held back the
 * way a nested setTimeout is (≥ 4 ms), so typing and clicks are handled and the run goes on at once.
 */
const channel = new MessageChannel();
const waiting: (() => void)[] = [];
channel.port1.onmessage = () => waiting.shift()?.();
const pause = () =>
  new Promise<void>((resolve) => {
    waiting.push(resolve);
    channel.port2.postMessage(0);
  });
/** One slice of a background run (ms): below the 50 ms that counts as a long task. */
const SLICE_MS = 40;

/**
 * Before a refresh: when citeproc would have to render the whole document (the pane was just
 * opened, a work's name or title changed, the style needs it) and the document is long, it is
 * rendered here in slices: outside Word.run and outside serial, so typing in Word, inserting
 * a citation and the pane itself go on meanwhile (KI-051). The refresh then finds citeproc
 * warm and gives it only what changed in between. `fresh` (Nihai denetim): always, from the
 * start, whatever the document's length.
 */
async function warmUp(r: Renderer, fresh: boolean): Promise<void> {
  while (warming) await warming;
  const d = doc();
  if (!fresh && Object.keys(d.citations).length < SLICE_FROM) return;
  warming = (async () => {
    const found = lastSignature !== null && !fresh ? order : await serial(() => word.readOrder());
    syncWorks(d, (k) => S.byKey.get(k));
    const { ordered, uncited } = renderInput(d, found, r);
    const reason = fresh ? "nihai denetim" : ordered.length < SLICE_FROM ? "" : r.needsFull(ordered, uncited);
    if (!reason) return;
    const t0 = performance.now();
    if (!fresh) $("refresh-stat").textContent = `Uzun belge: ${ordered.length} atıf arka planda hazırlanıyor; bu sırada yazmaya ve atıf eklemeye devam edebilirsiniz.`;
    const done = await r.rebuildSliced(ordered, uncited, pause, () => false, SLICE_MS);
    record({ name: "atıf motoru: arka planda tam hesap", at: Math.round(t0), ms: performance.now() - t0, wordMs: 0, syncs: 0, detail: { atıf: ordered.length, neden: reason, tamam: done ? 1 : 0 } });
  })().finally(() => {
    warming = null;
  });
  return warming;
}

/**
 * Puts the document in order: renders the citations in document order (citeproc is given only
 * what changed since the last time), writes only those whose text changed and the bibliography
 * when it changed. `force` is the Nihai denetim: every citation rendered again from the start
 * and rewritten, pending provisional citations put in order, the bibliography written.
 */
let mixedTold = false;
export async function refresh(force = false, quiet = false): Promise<void> {
  window.clearTimeout(deferTimer);
  const r = await getRenderer();
  await warmUp(r, force);
  return serial(async () => {
    const d = doc();
    syncWorks(d, (k) => S.byKey.get(k));
    const started = performance.now();
    const pendingBefore = d.pending?.length ?? 0;
    let differed = 0;
    const w0 = perfClock.wordMs;
    const s0 = perfClock.syncs;
    const timings: PlanTimings = {};
    let planMs = 0;
    let readMs = 0;
    // Stage only changed entries until Word acknowledges the write. A failed
    // sync must leave the watcher able to retry the same order.
    const draft = { ...d, rendered: Object.create(d.rendered) as typeof d.rendered };
    let nextOrder: FoundCitation[] = [];
    let nextOrphans: string[] = [];
    let nextSignature = "";
    const result = await word.refreshDocument((found) => {
      const planStart = performance.now();
      readMs = planStart - started;
      const retag = new Map<number, string>();
      const seen = new Set<string>();
      const list = found.map((f, i) => {
        if (!seen.has(f.id)) {
          seen.add(f.id);
          return f;
        }
        // A citation copied within the document gets its own id.
        const c = d.citations[f.id];
        if (!c) return f;
        const fresh = newCitationId();
        if (draft.citations === d.citations) draft.citations = { ...d.citations };
        draft.citations[fresh] = JSON.parse(JSON.stringify(c)) as typeof c;
        if (d.rendered[f.id]) draft.rendered[fresh] = d.rendered[f.id]!;
        retag.set(i, fresh);
        return { ...f, id: fresh };
      });
      const plan = planRefresh(draft, list, r, force, timings);
      // Nihai denetim: how many citations the incremental updates had left different from a fresh run.
      if (force) for (const [id, html] of plan.updates) if (d.rendered[id] !== undefined && d.rendered[id] !== html) differed++;
      commitPlan(draft, plan);
      nextOrder = list;
      nextOrphans = plan.orphans;
      nextSignature = signature(list);
      const citations = new Map([...plan.updates].map(([id, html]) => [id, htmlToSegments(html)]));
      const entries = plan.bibliographyChanged && plan.bibliography ? plan.bibliography.entries : null;
      const bib = entries ? entries.map((e) => (e.heading ? [{ text: e.html, bold: true }] : htmlToSegments(e.html))) : null;
      const bibliographyHeadings = new Set((entries ?? []).flatMap((e, i) => (e.heading ? [i] : [])));
      // Kısaltmalar listesi: from the citations, the bibliography and the last scan of the text.
      const abbreviations = abbreviationsFor(draft, list, plan.bibliography?.entries ?? [], force || plan.updates.size > 0 || plan.restored.size > 0 || plan.bibliographyChanged || nextSignature !== lastSignature);
      planMs = performance.now() - planStart;
      return { citations, bibliography: bib, hangingIndent: plan.bibliography?.hangingIndent ?? true, bibliographyHeadings, abbreviations, retag };
    });
    const wrote = performance.now();
    Object.assign(d.rendered, draft.rendered);
    if (draft.citations !== d.citations) d.citations = draft.citations;
    d.edited = draft.edited;
    d.bibliographyHtml = draft.bibliographyHtml;
    d.abbrSig = draft.abbrSig;
    d.pending = undefined;
    order = nextOrder;
    orphans = new Set(nextOrphans);
    await word.saveState(d);
    lastSignature = nextSignature;
    // Read (Word) · plan (Künye) · write (Word) · settings save; Word's share from the sync clock.
    const round = (x: number) => Math.round(x * 10) / 10;
    record({
      name: force ? "nihai denetim (tam)" : "güncelleme",
      at: Math.round(started),
      ms: performance.now() - started,
      wordMs: perfClock.wordMs - w0,
      syncs: perfClock.syncs - s0,
      detail: { atıf: result.citations, yazılan: result.written, motor: r.lastRun.mode, motorÇağrı: r.lastRun.calls, motorYazdı: r.lastRun.rendered, ...(r.lastRun.reason ? { motorNeden: r.lastRun.reason } : {}), kaynakça: result.bibliography ? 1 : 0, okuma: round(readMs), plan: round(planMs), yazma: round(wrote - started - readMs - planMs), ayar: round(performance.now() - wrote), ...Object.fromEntries(Object.entries(timings).map(([k, v]) => [`plan.${k}`, round(v as number)])) },
    });
    const secs = ((performance.now() - started) / 1000).toLocaleString("tr-TR", { maximumFractionDigits: 2 });
    $("refresh-stat").textContent = force
      ? `Nihai denetim: ${result.citations} atıf ${secs} sn'de baştan hesaplandı ve yazıldı; ${differed ? `${differed} tanesi önceki güncellemeden farklıydı ve düzeltildi` : "önceki güncellemelerle hepsi aynıydı"}${pendingBefore ? `; ${pendingBefore} geçici atıf kesinleşti` : ""}${r.meta.hasBibliography ? "; kaynakça yazıldı" : ""}.`
      : `${result.citations} atıf ${secs} sn'de denetlendi; ${result.written} tanesi yeniden yazıldı. ${watcherInfo()}`.trim();
    showPending();
    // Citations in more than one place: "first citation" follows footnotes → endnotes → text (KI-035).
    if (word.citationPlaces.length > 1 && !mixedTold) {
      mixedTold = true;
      setMessage(`Bu belgede atıflar birden çok yerde: ${word.citationPlaces.join(", ")}. Künye ilk atıfları önce dipnotlar, sonra sonnotlar, sonra metin sırasıyla belirler; bu sıra belgedekinden farklıysa ilk geçişte tam künye yanlış yere düşebilir. Atıfları tek yerde (ör. hep dipnotta) toplayın.`, "warning");
    }
    renderDocList();
    if (orderListener) window.setTimeout(orderListener, 0);
    if (($("bib-edit") as HTMLDetailsElement).open) renderBibEdit();
    const edited = Object.keys(d.edited ?? {}).length;
    if (edited && !quiet) $("refresh-stat").textContent += ` ${edited} atıf Word'de elle değiştirildiği için güncellenmedi (Denetim'de seçin).`;
    if (!quiet) {
      const warn = (orphans.size ? ` ${orphans.size} atıfın verisi bu belgede yok (başka belgeden kopyalanmış olabilir).` : "") + (edited ? ` ${edited} atıf Word'de elle değiştirilmiş; korunuyor (Denetim → Bu belgede atıf yapılan kaynaklar).` : "");
      setMessage(`Belge güncellendi.${warn}`, warn ? "warning" : "success");
    }
  }).catch((error) => {
    lastSignature = null;
    throw error;
  });
}

/**
 * Kısaltmalar listesi lines when the list changed (null: leave it). It is made from the
 * citations, the bibliography and the last scan of the text; when no citation was written,
 * none moved and the bibliography stayed, it cannot have changed and is not made again.
 */
function abbreviationsFor(d: ReturnType<typeof doc>, list: readonly FoundCitation[], entries: readonly { html: string; heading?: boolean }[], changed: boolean) {
  if (!changed && d.abbrSig !== undefined) return null;
  const citeText = [...list.map((f) => htmlToText(d.rendered[f.id] ?? "")), ...entries.filter((e) => !e.heading).map((e) => htmlToText(e.html))].join("\n");
  const abbr = abbreviationList(citeText, d.abbrDoc ?? [], d.locale);
  const abbrSig = abbr.map((x) => x.join("=")).join("|");
  const lines = abbrSig !== d.abbrSig ? abbr.map(([a, m]) => [{ text: a }, { text: `\t${m}` }]) : null;
  d.abbrSig = abbrSig;
  return lines;
}

// ---------------------------------------------------------------- pending (Hızlı yazım)

let deferTimer = 0;
/** Hızlı yazım: the document is put in order this long after the last new citation or change. */
const DEFER_MS = 8000;

/** Hızlı yazım: put the document in order once typing has paused. */
export function deferRefresh(): void {
  window.clearTimeout(deferTimer);
  showPending();
  deferTimer = window.setTimeout(() => void refresh(false, true).catch(() => showPending()), DEFER_MS);
}

/** Records a citation written with a provisional text (kept in the document until it is put in order). */
export async function markPending(id: string): Promise<void> {
  const d = doc();
  d.pending = [...new Set([...(d.pending ?? []), id])];
  await serial(() => word.saveState(d));
  showPending();
}

/** The banner of provisional citations: clearly told, with a way to settle them at once. */
export function showPending(): void {
  const n = doc().pending?.length ?? 0;
  $("pending").hidden = n === 0;
  if (!n) return;
  const when = doc().auto === false ? "Belge sekmesinde Nihai denetim'e ya da buraya basın." : doc().updateMode === "hizli" ? "Yazıma ara verdiğinizde kesinleşir." : "Birazdan kesinleşir.";
  $("pending-text").textContent = `${n} atıf geçici biçimde yazıldı: ilk/sonraki atıf biçimi (tam künye ya da kısa künye), a.mlf. ve kaynakça henüz kesinleşmedi. ${when}`;
}

// ---------------------------------------------------------------- watcher

let watching = false;
let ticking = false;
let tickTimer = 0;
let quietTicks = 0;
/** Last time a read of the citation order took (ms); the pace follows it. */
let lastCost = 0;

/**
 * The pace of the watcher: every 1.5 s in a small document; in a long thesis
 * where one read takes long, so many times that read's length that Word stays
 * free for typing (at most 8 s); slower again after half a minute without a
 * change. Adding, deleting or moving a footnote moves the cursor, and a
 * cursor move asks for a read at once (nudge), so changes are still caught
 * straight away.
 */
function nextDelay(): number {
  const byCost = Math.min(8000, Math.max(1500, lastCost * 8));
  return quietTicks > 20 ? Math.max(byCost, 4000) : byCost;
}

function schedule(ms = nextDelay()): void {
  window.clearTimeout(tickTimer);
  tickTimer = window.setTimeout(() => void tick(), ms);
}

/**
 * A drop-down of the pane is open (Yer türü, Sûre …): Word on Windows draws it as a window of its
 * own and closes it as soon as the add-in calls Word. The watcher waits until it is closed.
 */
export function choosing(): boolean {
  return document.activeElement instanceof HTMLSelectElement || pickerOpen();
}

async function tick(): Promise<void> {
  // The Vefeyât tab reads the document itself; Künye looks again once one of its own tabs is open.
  // While a long document is rendered in the background, a read would only wait for it.
  if (ticking || warming || document.hidden || doc().auto === false || choosing() || vefeyatVisible()) return schedule();
  ticking = true;
  try {
    const started = performance.now();
    const found = await measure("izleyici okuması", () => serial(() => word.readOrder()), (f) => ({ atıf: f.length }));
    lastCost = performance.now() - started;
    const sig = signature(found);
    if (lastSignature === null || sig !== lastSignature) {
      const first = lastSignature === null;
      quietTicks = 0;
      // Hızlı yazım: footnotes moved, added or deleted are put in order once typing pauses.
      if (!first && doc().updateMode === "hizli") {
        lastSignature = sig;
        deferRefresh();
        return;
      }
      await refresh(false, true);
      if (!first && found.length) $("refresh-stat").textContent += " (otomatik)";
    } else quietTicks++;
  } catch {
    /* the document may be busy (typing, dialog): try again on the next tick */
  } finally {
    ticking = false;
    schedule();
  }
}

export function nudge(): void {
  quietTicks = 0;
  schedule(300);
}

/** How the watcher is doing, for the Belge tab. */
export function watcherInfo(): string {
  return lastCost ? `Otomatik denetim ${Math.round(nextDelay() / 100) / 10} sn'de bir (bir okuma ${Math.round(lastCost)} ms).` : "";
}

export function startWatcher(): void {
  if (watching) return;
  watching = true;
  document.addEventListener("visibilitychange", nudge);
  void tick();
}

// ---------------------------------------------------------------- list and prefs

export function renderDocList(): void {
  const d = doc();
  const ol = $("doc-citations");
  ol.replaceChildren();
  order.forEach((f, i) => {
    const orphan = orphans.has(f.id);
    const text = orphan ? `${f.text || "(metin yok)"} — verisi yok` : htmlToText(d.rendered[f.id] ?? "") || f.text;
    ol.append(h("li", { class: orphan ? "orphan" : "", onclick: () => void run("Atıf seçiliyor", () => serial(() => word.selectCitation(f.id))) }, h("span", { class: "n" }, f.noteIndex ? `dn. ${f.noteIndex}` : `${i + 1}.`), text));
  });
  if (!order.length) ol.append(h("li", { class: "muted" }, "Henüz atıf yok."));
}

/** Citations in document order, as last read. */
export function currentOrder(): readonly FoundCitation[] {
  return order;
}

export function citedKeys(): Set<string> {
  const d = doc();
  const ids = order.length ? order.map((o) => o.id) : Object.keys(d.citations);
  return new Set(ids.flatMap((id) => d.citations[id]?.items.map((r) => r.id) ?? []));
}

// ---------------------------------------------------------------- documents of another citation program

/** Shows the conversion box when the document has citation fields of another program. */
export async function checkForeign(): Promise<void> {
  if (!word.fieldsSupported()) return;
  try {
    const { isZoteroFieldCode } = await import("../../core/zoterodoc.js");
    const codes = (await serial(() => word.fieldCodes())).filter((f) => isZoteroFieldCode(f.code));
    const cites = codes.filter((f) => /ZOTERO_ITEM/.test(f.code)).length;
    $("foreign-box").hidden = !codes.length;
    if (!codes.length) return;
    $("foreign-info").textContent = `Bu belgede başka bir atıf programıyla eklenmiş ${cites} atıf${codes.length > cites ? " ve bir kaynakça" : ""} var. Künye onları güncelleyemez.`;
  } catch {
    /* fields cannot be read here */
  }
}

async function convertForeign(): Promise<void> {
  const { parseZoteroField } = await import("../../core/zoterodoc.js");
  const { copyFinder } = await import("../../core/library.js");
  const { fromCsl } = await import("../../core/zotero.js");
  const d = doc();
  const fresh = new Map<string, Item>();
  const copies = copyFinder(S.items);
  let inNotes = 0;
  let inText = 0;
  let edited = 0;
  const keyFor = (w: { key?: string; data: CslItem }): string => {
    if (w.key && (S.byKey.has(w.key) || d.items[w.key] || fresh.has(w.key))) return w.key;
    const candidate = fromCsl({ ...w.data }, "belge", w.key);
    const old = copies.find(candidate);
    if (old) return old.key;
    fresh.set(candidate.key, candidate);
    copies.add(candidate);
    return candidate.key;
  };
  const result = await serial(() =>
    word.convertFields((code, inNote) => {
      const f = parseZoteroField(code);
      if (!f) return null;
      if (f.kind === "bibliography") return { kind: "bibliography" };
      const refs: CiteRef[] = f.works.map((w) => ({ ...w.ref, id: keyFor(w) }));
      const works = Object.fromEntries(refs.map((r) => [r.id, S.byKey.get(r.id) ?? fresh.get(r.id) ?? d.items[r.id]!]));
      const id = newCitationId();
      putCitation(d, id, refs, works);
      // Edited by hand under the other program: kept as written, as "Elle yazılanı koru" does.
      if (f.edited && f.text.trim() && d.citations[id]) {
        d.citations[id]!.override = f.text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
        edited++;
      }
      if (inNote) inNotes++;
      else inText++;
      return { kind: "citation", id, segments: [{ text: f.text || "…" }] };
    }),
  );
  if (fresh.size) await putItems([...fresh.values()]);
  await word.saveState(d);
  await refresh(false, true);
  $("foreign-box").hidden = true;
  const r = await getRenderer();
  const styleNote = r.meta.note && inText && !inNotes ? " Atıflar metin içindeydi; stili metin içi bir stile (İSNAD metin içi ya da APA) çevirmek isteyebilirsiniz." : !r.meta.note && inNotes ? " Atıflar dipnottaydı; dipnotlu bir stil seçmek isteyebilirsiniz." : "";
  setMessage(`${result.converted} alan Künye'ye çevrildi${result.bibliography ? " (kaynakça dahil)" : ""}; ${fresh.size} eser kütüphaneye eklendi.${edited ? ` Elle düzenlenmiş ${edited} atıf yazıldığı gibi korundu (atıfın menüsünden Künye'nin metnine döndürülebilir).` : ""}${result.failed ? ` ${result.failed} alan çevrilemedi, yerinde bırakıldı.` : ""}${styleNote}`, result.failed ? "warning" : "success");
}

// ---------------------------------------------------------------- Kaynakçayı düzenle

function renderBibEdit(): void {
  const d = doc();
  const excluded = new Set(d.bibExcluded ?? []);
  const uncited = new Set(d.bibUncited ?? []);
  const cited = [...new Set(order.flatMap((o) => d.citations[o.id]?.items.map((r) => r.id) ?? []))];
  const keys = [...cited, ...[...uncited].filter((k) => !cited.includes(k))].filter((k) => d.items[k]);
  const name = (k: string) => {
    const it = S.byKey.get(k) ?? d.items[k]!;
    return `${creatorLine(it) || "—"}, ${titleOf(it) || "(başlıksız)"}`;
  };
  $("bib-works").replaceChildren(
    ...keys
      .sort((a, b) => name(a).localeCompare(name(b), "tr"))
      .map((k) => {
        const box = h("input", { type: "checkbox", checked: !excluded.has(k), "aria-label": "Kaynakçada" });
        box.onchange = () =>
          void run("Kaynakça yenileniyor", async () => {
            const set = new Set(doc().bibExcluded ?? []);
            if (box.checked) set.delete(k);
            else set.add(k);
            doc().bibExcluded = [...set];
            await refresh(false, true);
          });
        return h(
          "li",
          { class: excluded.has(k) ? "out" : "" },
          box,
          h("span", {}, name(k)),
          uncited.has(k)
            ? h("button", {
                type: "button",
                class: "link",
                title: "Kaynakçadan çıkar",
                onclick: () =>
                  void run("Kaynakça yenileniyor", async () => {
                    doc().bibUncited = (doc().bibUncited ?? []).filter((x) => x !== k);
                    await refresh(false, true);
                  }),
              }, "(atıfsız) ✕")
            : null,
        );
      }),
  );
  if (!keys.length) $("bib-works").append(h("li", { class: "muted" }, "Henüz atıf yok."));
}

function searchUncited(): void {
  const q = $<HTMLInputElement>("bib-add-q").value.trim();
  const d = doc();
  const have = new Set([...Object.keys(d.citations).flatMap((id) => d.citations[id]!.items.map((r) => r.id)), ...(d.bibUncited ?? [])]);
  const hits = q ? S.index.search(q, 8, (i) => !have.has(i.key)) : [];
  $("bib-add-hits").replaceChildren(
    ...hits.map(({ item }) =>
      h("li", {}, h("button", {
        type: "button",
        class: "link",
        onclick: () =>
          void run("Kaynakçaya ekleniyor", async () => {
            const dd = doc();
            dd.items[item.key] = JSON.parse(JSON.stringify(item)) as Item;
            dd.bibUncited = [...(dd.bibUncited ?? []), item.key];
            $<HTMLInputElement>("bib-add-q").value = "";
            $("bib-add-hits").replaceChildren();
            await refresh(false, true);
            setMessage(dd.bibliographyHtml ? "Eser kaynakçaya eklendi (atıf yapılmadan)." : "Eser eklendi; kaynakçayı şeritteki Kaynakça düğmesiyle belgeye koyun.", "success");
          }),
      }, `+ ${creatorLine(item) || "—"}, ${titleOf(item)}`)),
    ),
  );
}

function renderPrefs(): void {
  const d = doc();
  const sel = $<HTMLSelectElement>("style");
  const custom = [...customListed];
  if (d.customStyle && !custom.some((c) => c.id === d.customStyle!.id)) custom.push(d.customStyle);
  sel.replaceChildren(
    ...BUILTIN_STYLES.map((s) => h("option", { value: s.id, selected: s.id === d.style }, s.title)),
    ...(custom.length ? [h("optgroup", { label: "Yüklenen stiller" }, ...custom.map((c) => h("option", { value: c.id, selected: c.id === d.style }, c.title)))] : []),
  );
  $("csl-remove").hidden = !d.style.startsWith("custom:");
  $<HTMLSelectElement>("locale").value = d.locale;
  $<HTMLSelectElement>("notes-kind").value = d.notes ?? "footnote";
  $<HTMLInputElement>("auto").checked = d.auto !== false;
  $<HTMLSelectElement>("update-mode").value = d.updateMode === "hizli" ? "hizli" : "akilli";
  showPending();
  $<HTMLInputElement>("keep-library").checked = d.keepLibrary === true;
  $<HTMLInputElement>("bib-title").value = d.bibTitle ?? "Kaynakça";
  $<HTMLInputElement>("bib-sections").checked = d.bibSections === true;
  $<HTMLSelectElement>("title-form").value = d.plainTitles ? "plain" : "transcribed";
}

let customListed: CustomStyle[] = [];

/** A .csl file: an independent style is added to the list and chosen. */
async function loadCsl(file: File): Promise<void> {
  const xml = await file.text();
  if (/rel="independent-parent"/.test(xml) && !/<citation\b/.test(xml)) {
    const parent = /<link\s+href="([^"]+)"\s+rel="independent-parent"/.exec(xml)?.[1] ?? "";
    throw new Error(`Bu, başka bir stile bağlı (bağımlı) bir stil; kendi biçim kuralları yok. Asıl stili yükleyin${parent ? ` ("${parent.replace(/^.*\//, "")}" adlı stil)` : ""}.`);
  }
  if (!/<style\b[^>]*xmlns="http:\/\/purl\.org\/net\/xbiblio\/csl"/.test(xml) || !/<citation\b/.test(xml)) throw new Error("Bu bir CSL stil dosyası değil.");
  const { styleMeta } = await import("../../core/engine.js");
  const meta = styleMeta(xml);
  const slug = (/<id>([^<]+)<\/id>/.exec(xml)?.[1] ?? meta.title).replace(/^.*\//, "").replace(/[^A-Za-z0-9-]+/g, "-").toLowerCase();
  const style: CustomStyle = { id: `custom:${slug}`, title: `${meta.title}${meta.note ? " (dipnotlu)" : ""}`, xml };
  // A style Künye's own build cannot read is caught before it is chosen.
  try {
    const loc = await (await fetch("styles/locales-tr-TR.xml")).text();
    new (await import("../../core/engine.js")).Renderer(xml, () => loc, "tr-TR");
  } catch (e) {
    throw new Error(`Stil dosyası okunamadı: ${e instanceof Error ? e.message : String(e)}`);
  }
  const list = (await customStyles()).filter((c) => c.id !== style.id);
  list.push(style);
  await saveCustomStyles(list);
  customListed = list;
  await changeStyle(style.id);
  renderPrefs();
}

async function changeStyle(id: string): Promise<void> {
  const d = doc();
  const before = await getRenderer();
  if (id.startsWith("custom:")) {
    const c = (await customStyles()).find((x) => x.id === id) ?? (d.customStyle?.id === id ? d.customStyle : undefined);
    if (c) d.customStyle = c;
  } else delete d.customStyle;
  d.style = id;
  d.rendered = {};
  const after = await getRenderer();
  renderSummary();
  // Dipnotlu ↔ metin içi: the citations move with the style.
  let note = "";
  if (before.meta.note !== after.meta.note) {
    // Several citations alone in one footnote become one citation in the text: their works are put together.
    const merge = (ids: string[]): string | null => {
      const [first, ...others] = ids;
      if (!first || !d.citations[first] || others.some((x) => !d.citations[x])) return null;
      d.citations[first] = { items: ids.flatMap((x) => d.citations[x]!.items) };
      for (const x of others) {
        delete d.citations[x];
        delete d.rendered[x];
      }
      delete d.rendered[first];
      return first;
    };
    const r = await serial(() => word.convertPlacement(after.meta.note, merge));
    if (r.moved) note += after.meta.note ? ` ${r.moved} atıf dipnota taşındı.` : ` ${r.moved} atıf dipnottan metne taşındı.`;
    // İSNAD metin içi keeps explanatory notes; the citations in them are written the in-text way.
    if (r.kept) note += ` İçinde açıklama da olan ${r.kept} dipnot açıklama dipnotu olarak kaldı; içindeki atıflar metin içi biçimiyle yazılır.`;
  }
  await refresh(true, true);
  setMessage(`Stil: ${styleTitle(id)}.${note}${note ? " Geri almak için Word'de Geri Al." : ""}`, "success");
}

/** Kısaltmalar listesi: scans the whole text (abbreviations typed by hand, "Hz.", "s.a.v."), puts the list in, keeps it updated. */
export async function abbreviationsList(): Promise<void> {
  const d = doc();
  const text = await serial(() => word.documentText());
  d.abbrDoc = usedAbbreviations(text, d.locale).map(([a]) => a);
  const made = await serial(() => word.ensureAbbreviations(/^en/.test(d.locale) ? "Abbreviations" : "Kısaltmalar"));
  d.abbrSig = undefined;
  await refresh(false, true);
  setMessage(`${made === "created" ? "Kısaltmalar listesi eklendi" : "Kısaltmalar listesi güncellendi"} (${(d.abbrSig ?? "").split("|").filter(Boolean).length} kısaltma); atıflar değiştikçe kendiliğinden güncellenir. Metne elle yeni kısaltma yazarsanız düğmeye yeniden basın.`, "success");
}

export async function bibliography(): Promise<void> {
  const r = await getRenderer();
  if (!r.meta.hasBibliography) throw new Error("Bu stilin kaynakçası yok.");
  const made = await serial(() => word.ensureBibliography(doc().bibTitle ?? "Kaynakça"));
  doc().bibliographyHtml = undefined;
  await refresh(false, true);
  setMessage(made === "created" ? "Kaynakça eklendi; atıflarla birlikte kendiliğinden güncellenir." : "Kaynakça güncellendi.", "success");
}

let unlinkArmed = false;
function unlink(): void {
  const b = $("unlink");
  if (!unlinkArmed) {
    unlinkArmed = true;
    b.textContent = "Emin misiniz? Tekrar tıklayın";
    window.setTimeout(() => {
      unlinkArmed = false;
      b.textContent = "Düz metne çevir";
    }, 4000);
    return;
  }
  unlinkArmed = false;
  b.textContent = "Düz metne çevir";
  void run("Düz metne çevriliyor", async () => {
    const n = await serial(() => word.unlinkAll());
    const removed = await cleanupAfterUnlink();
    if (removed.includes("atıf durumu")) {
      // Nothing of this document stays in memory either: no later save writes it back.
      S.doc = emptyState(doc().style, doc().locale);
      S.doc.auto = false;
    } else {
      doc().auto = false;
      await word.saveState(doc());
    }
    order = [];
    renderDocList();
    if (orderListener) window.setTimeout(orderListener, 0);
    renderPrefs();
    void renderDocData();
    setMessage(`${n} atıf ve kaynakça düz metne çevrildi; otomatik güncelleme kapatıldı.${removed.length ? ` Belgeden silinenler: ${removed.join(", ")}.` : ""} Geri almak için Word'de Geri Al.`, "success");
  });
}

export function wireDocument(): void {
  const map = $<HTMLDetailsElement>("work-map");
  const refreshMap = () => void run("Eserler taranıyor", async () => {
    const module = await import("./work-map.js");
    if (map.open) await module.readMap();
  });
  map.ontoggle = () => { if (map.open) refreshMap(); };
  $("work-refresh").onclick = refreshMap;
  renderPrefs();
  $<HTMLSelectElement>("style").onchange = () => void run("Stil uygulanıyor", async () => {
    await changeStyle($<HTMLSelectElement>("style").value);
    renderPrefs();
  });
  void customStyles().then((l) => ((customListed = l), renderPrefs()));
  $<HTMLInputElement>("csl-file").onchange = () =>
    void run("Stil yükleniyor", async () => {
      const f = $<HTMLInputElement>("csl-file").files?.[0];
      $<HTMLInputElement>("csl-file").value = "";
      if (f) await loadCsl(f);
    });
  $("csl-remove").onclick = () =>
    void run("Kaldırılıyor", async () => {
      const id = doc().style;
      customListed = (await customStyles()).filter((c) => c.id !== id);
      await saveCustomStyles(customListed);
      await changeStyle("isnad-dipnotlu");
      renderPrefs();
      setMessage("Yüklenen stil listeden kaldırıldı; belge İSNAD 2 (dipnotlu) stiline döndü.", "success");
    });
  $<HTMLSelectElement>("locale").onchange = () =>
    void run("Dil uygulanıyor", async () => {
      doc().locale = $<HTMLSelectElement>("locale").value;
      await refresh(true);
    });
  $<HTMLSelectElement>("notes-kind").onchange = () =>
    void run("Kaydediliyor", async () => {
      doc().notes = $<HTMLSelectElement>("notes-kind").value as "footnote" | "endnote";
      await word.saveState(doc());
      setMessage(doc().notes === "endnote" ? "Yeni atıflar sonnota eklenecek." : "Yeni atıflar dipnota eklenecek.", "success");
    });
  $<HTMLInputElement>("keep-library").onchange = () =>
    void run("Kaydediliyor", async () => {
      const on = $<HTMLInputElement>("keep-library").checked;
      doc().keepLibrary = on;
      await word.saveState(doc());
      // Off: the copy already in the document goes too (AC-E1.03-2); citations are not affected.
      if (on) await saveLibraryCopy(true);
      else await removeLibraryCopy();
      void renderDocData();
      setMessage(on ? "Bütün kütüphanenizin yedeği bu belgede saklanıyor; belgeyi paylaşırsanız kütüphaneniz de paylaşılır." : "Kütüphane yedeği belgeden kaldırıldı; atıflar çalışmaya devam eder.", "success");
    });
  $<HTMLInputElement>("auto").onchange = () =>
    void run("Kaydediliyor", async () => {
      doc().auto = $<HTMLInputElement>("auto").checked;
      await word.saveState(doc());
      if (doc().auto) nudge();
    });
  $<HTMLSelectElement>("update-mode").onchange = () =>
    void run("Kaydediliyor", async () => {
      const d = doc();
      d.updateMode = $<HTMLSelectElement>("update-mode").value === "hizli" ? "hizli" : undefined;
      await word.saveState(d);
      setMessage(d.updateMode === "hizli" ? "Hızlı yazım: yeni dipnot hemen eklenir; ilk/sonraki atıf biçimi ve kaynakça yazıma ara verdiğinizde kesinleşir (geçici atıflar üstte bildirilir)." : "Akıllı güncelleme: yeni atıf eklenince yalnız etkilenen atıflar hemen yenilenir.", "success");
      if (!d.updateMode && d.pending?.length) await refresh(false, true);
    });
  $("pending-now").onclick = () => void run("Atıflar kesinleşiyor", () => refresh(false, true));
  $<HTMLInputElement>("bib-title").onchange = () =>
    void run("Kaydediliyor", async () => {
      doc().bibTitle = $<HTMLInputElement>("bib-title").value.trim();
      await word.saveState(doc());
    });
  $<HTMLInputElement>("bib-sections").onchange = () =>
    void run("Kaynakça yenileniyor", async () => {
      doc().bibSections = $<HTMLInputElement>("bib-sections").checked;
      await refresh(false, true);
      setMessage(doc().bibSections ? "Kaynakça türlere ayrıldı (Yazma Eserler, Kitaplar, Makaleler …)." : "Kaynakça tek liste oldu.", "success");
    });
  $<HTMLSelectElement>("title-form").onchange = () =>
    void run("Atıflar yenileniyor", async () => {
      const d = doc();
      d.plainTitles = $<HTMLSelectElement>("title-form").value === "plain";
      d.rendered = {};
      await refresh(false, true);
      setMessage(d.plainTitles ? "Kitap adları transkripsiyonsuz yazılıyor (Câmiʿu’s-sahîh); kayıtlar transkripsiyonlu kaldı, istediğiniz zaman geri dönebilirsiniz." : "Kitap adları transkripsiyonlu yazılıyor (Câmiʿu’ṣ-ṣaḥîḥ).", "success");
    });
  $("refresh").onclick = () => void run("Nihai denetim: bütün atıflar baştan hesaplanıyor", () => refresh(true));
  $<HTMLInputElement>("bib-add-q").oninput = searchUncited;
  $("foreign-convert").onclick = () => void run("Atıflar çevriliyor", convertForeign);
  $("bib-edit").addEventListener("toggle", renderBibEdit);
  $("bibliography").onclick = () => void run("Kaynakça hazırlanıyor", bibliography);
  $("abbreviations").onclick = () => void run("Kısaltmalar hazırlanıyor", abbreviationsList);
  $("unlink").onclick = unlink;
  $("import-doc").onclick = () =>
    void run("Aktarılıyor", async () => {
      const add: Item[] = Object.entries(doc().items)
        .filter(([k]) => !S.byKey.has(k))
        .map(([key, it]) => ({ ...it, key, source: "belge", dateModified: now() }));
      await putItems(add);
      setMessage(add.length ? `${add.length} kaynak kütüphaneye alındı.` : "Belgedeki kaynakların hepsi zaten kütüphanede.", "success");
    });
}

export { changeStyle };
