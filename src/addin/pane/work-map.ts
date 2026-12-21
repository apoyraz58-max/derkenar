/**
 * Atıf pusulası (W2.03) on the Belge tab's usage map: each work's citations in this document,
 * the volumes and places cited, repeated places, first and last use and, after "Bölümleri oku",
 * the sections. Built from the citation order the pane already holds (the automatic watcher
 * keeps it); Word is read only when that order is empty or on "Haritayı yenile".
 */
import type { FoundCitation } from "../../core/docstate.js";
import { buildPusula, previousCitation, pusulaLine, sectionsOf, type PusulaWork } from "../../core/pusula.js";
import { buildWorkMap, filterWorks, usageLine, type WorkUsage } from "../../core/work-map.js";
import { readOrder, selectCitation } from "../word.js";
import { notesBeforeCursor, readStructure } from "../yapi.js";
import { $, S, copyText, doc, h, run, serial, setMessage, showView, work } from "./core.js";
import { currentOrder } from "./document.js";
import { addToBasket, clearBasket, renderBasket } from "./cite.js";

/** Sections read by "Bölümleri oku" (citation id → heading), until the next reading. */
let sections: Map<string, string> | undefined;
let pusula = new Map<string, PusulaWork>();

function paged<T>(parent: HTMLElement, rows: T[], make: (row: T) => HTMLElement) {
  const more = h("button", { type: "button", class: "link" });
  let offset = 0;
  function append() {
    more.remove();
    const end = Math.min(offset + 30, rows.length);
    while (offset < end) parent.append(make(rows[offset++]!));
    if (offset < rows.length) {
      more.textContent = `Devamını göster (${rows.length - offset} kaldı)`;
      parent.append(more);
    }
  }
  more.onclick = append;
  append();
}

function stats(p: PusulaWork | undefined): HTMLElement | null {
  if (!p) return null;
  const lines = [
    p.volumes.length ? `Ciltler: ${p.volumes.join(", ")}` : "",
    p.places.length ? `Atıf yapılan yerler: ${p.places.slice(0, 40).join(" • ")}${p.places.length > 40 ? ` … (+${p.places.length - 40})` : ""}` : "",
    ...p.repeated.slice(0, 20).map((r) => `Aynı yer tekrar: ${r.place} (${r.positions.join(", ")})`),
    `İlk atıf: ${p.first.position}${p.total > 1 ? ` · son atıf: ${p.last.position}` : ""}`,
    p.sections.length ? `Bölümler: ${p.sections.join(" • ")}` : sections ? "" : "Bölümler için \u201cBölümleri oku\u201d düğmesine basın.",
  ].filter(Boolean);
  return h("div", { class: "small muted pusula" }, ...lines.map((l) => h("div", {}, l)));
}

function workRow(work: WorkUsage) {
  const p = pusula.get(work.key);
  const detail = h("details", {}, h("summary", {}, work.title,
    h("span", { class: "muted small" }, [work.details, p ? pusulaLine(p) : `${work.occurrences.length} atıf`].filter(Boolean).join(" · "))));
  detail.ontoggle = () => {
    if (!detail.open || detail.children.length > 1) return;
    const info = stats(p);
    if (info) detail.append(info);
    paged(detail, work.occurrences, row => h("button", {
      type: "button", class: "link",
      onclick: () => void run("Atıf seçiliyor", async () => {
        if (!await serial(() => selectCitation(row.id))) setMessage("Atıf bulunamadı veya aynı kimliği taşıyan birden fazla alan var. Belgeyi güncelleyip haritayı yenileyin.", "warning");
      }),
    }, usageLine(row) + (sections?.get(row.id) ? ` · ${sections.get(row.id)}` : "")));
  };
  return detail;
}

let generation = 0;
/** The order the pane holds, or (empty, or asked) one read from Word. */
async function order(fresh: boolean): Promise<readonly FoundCitation[]> {
  const held = currentOrder();
  return !fresh && held.length ? held : await serial(() => readOrder());
}

export async function readMap(fresh = false): Promise<void> {
  const token = ++generation;
  const list = $("work-list");
  const summary = $("work-summary");
  const query = $<HTMLInputElement>("work-query");
  const copy = $("work-copy");
  list.replaceChildren();
  query.oninput = null;
  copy.hidden = true;
  summary.textContent = "Atıflar okunuyor…";
  try {
    const fields = await order(fresh);
    if (generation !== token) return;
    const { list: works, missing } = buildWorkMap(fields, doc());
    pusula = new Map(buildPusula(fields, doc(), sections).map((w) => [w.key, w]));
    function render() {
      const results = filterWorks(works, query.value);
      summary.textContent = (works.length ? `${results.length} / ${works.length} eser gösteriliyor.` : "Kayıtlı atıf bulunamadı.") +
        (missing ? ` ${missing} alanın kaydı eksik. Denetim sekmesini kontrol edin.` : "");
      list.replaceChildren();
      paged(list, results, workRow);
      copy.hidden = !results.length;
      copy.onclick = () => void run("Kopyalanıyor", async () => {
        await copyText(results.map(w => [w.title, w.details, ...w.occurrences.map(usageLine)].filter(Boolean).join("\n")).join("\n\n"));
        setMessage(`${results.length} eserin eşleşen atıfları panoya kopyalandı.`, "success");
      });
    }
    query.oninput = render;
    render();
  } catch (error) {
    if (generation !== token) return;
    summary.textContent = "Harita okunamadı. Yeniden deneyin.";
    throw error;
  }
}

/** "Bölümleri oku": headings and the notes under each, read once on request. */
export async function readSections(): Promise<void> {
  const fields = await order(true);
  const data = await serial(() => readStructure());
  sections = sectionsOf(fields, data);
  const missing = fields.length - sections.size;
  await readMap();
  setMessage(`${data.headings.length} başlık okundu; ${sections.size} atıfın bölümü bulundu.` +
    (missing ? ` ${missing} atıfın bölümü bulunamadı${data.notes ? "" : " (bu Word sürümü dipnotları bölümlere ayıramıyor)"}.` : "") +
    (data.headings.length ? "" : " Belgede Başlık 1–9 biçemli paragraf yok."), missing ? "warning" : "success");
}

/** Künye Komut ">pusula": the Belge tab with the map open. */
export async function openCompass(): Promise<void> {
  showView("belge");
  const box = $<HTMLDetailsElement>("work-map");
  if (!box.open) box.open = true; // ontoggle reads the map
  else await readMap();
  box.scrollIntoView({ block: "start" });
}

/**
 * Künye Komut ">onceki": the works of the citation before the cursor go into the basket with
 * their places shown (nothing is written). The cursor's note is found by one batch of location
 * comparisons; in-text citations are not counted (docs/KNOWN-ISSUES.md).
 */
export async function previousToBasket(): Promise<void> {
  const fields = await order(true);
  const at = await serial(() => notesBeforeCursor());
  if (!at) return setMessage("Bu Word sürümü dipnotların yerini okuyamıyor (WordApi 1.5 gerekli). Atıf sekmesinde son kaynağı kullanın.", "warning");
  const endnotes = at.inside?.kind === "endnote";
  const limit = at.inside ? at.inside.index - 1 : endnotes ? at.endnotes : at.footnotes;
  const pick = endnotes || (!at.inside && at.footnotes === 0 && at.endnotes > 0)
    ? fields.filter((f) => f.endnoteIndex && f.endnoteIndex <= (at.inside ? limit : at.endnotes))
    : fields.filter((f) => f.noteIndex && !f.endnoteIndex && f.noteIndex <= limit);
  const prev = previousCitation(pick, doc(), pick.length);
  if (!prev) return setMessage("İmleçten önce Künye atıfı içeren dipnot yok.", "info");
  const refs = doc().citations[prev.id]!.items;
  showView("atif");
  clearBasket();
  for (const r of refs) {
    const w = work(r.id) ?? doc().items[r.id];
    if (w) addToBasket(w);
  }
  for (const [i, r] of refs.entries()) {
    const b = S.basket[i];
    if (b && b.id === r.id) Object.assign(b, { ...r, locator: "" });
  }
  renderBasket();
  $("basket").querySelector<HTMLInputElement>('[data-f="locator"]')?.focus();
  const place = refs.map((r) => [r.volume, r.locator].filter(Boolean).join("/")).filter(Boolean).join("; ");
  setMessage(`${prev.endnoteIndex ? `Sonnot ${prev.endnoteIndex}` : `Dipnot ${prev.noteIndex}`} kaynağı sepette${place ? ` (orada: ${place}; sayfa boş bırakıldı, yenisini yazın)` : ""}.`, "info");
}
