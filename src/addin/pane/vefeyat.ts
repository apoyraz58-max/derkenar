/**
 * Vefeyât sekmesi: vefeyat/ alt ağacındaki panel, bu sekmenin gölge kökünde
 * çalışır. Gölge kök iki panelin öğe kimliklerini, sınıflarını ve stillerini
 * birbirinden ayırır. Kod sekme ilk açıldığında ayrı bir parça olarak yüklenir;
 * Office'i Künye başlatır, sürüm denetimini de Künye yapar.
 */
import { $, onShow, setMessage, showView } from "./core.js";
import { importOldVefeyat } from "./vefeyat-import.js";
import { onPersonTable, personTable } from "./persons.js";
import type { Host, OwnPersonsContext, PersonCardContext } from "../../../vefeyat/src/addin/host.js";
import { getMeta } from "../store.js";

declare const __VERSION__: string;

/** Sekmenin ve panelin adı; Vefeyât adı ileride kalkarsa yalnız burası ve sekme düğmesi değişir. */
export const VEFEYAT_LABEL = "Vefeyât";

let mounted: Promise<void> | null = null;
/** The window Vefeyât starts on when another part of the pane opens it (openVefeyat). */
let startQuery: string | null = null;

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
    // Künye's Şahıslar table is one more catalog for Vefeyât: its persons the DİA catalog lacks, with their death dates.
    // Şahıslarım: the Şahıslar table and the document's own records in one list, drawn by Künye (src/addin/pane/sahislarim.ts).
    // The authority code loads only when the list is first drawn (Katalog window); the names the user kept apart are read now.
    const distinctTable = await getMeta<unknown>("otorite:ayri-tablo").then((v) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []), () => []);
    Object.assign(host, {
      root: shadow,
      base: "vefeyat/",
      embedded: true,
      visible: vefeyatVisible,
      table: personTable()?.persons ?? [],
      distinctTable,
      ownPersons: (container: HTMLElement, context: OwnPersonsContext) =>
        void import("./sahislarim.js")
          .then((own) => own.renderOwnPersons(container, context, {
            say: (text, kind) => void say(text, kind),
            distinctChanged: (names) => {
              host.distinctTable = names;
              void reloadCatalog();
            },
          }))
          .catch((e: unknown) => setMessage(`Şahıslarım listesi kurulamadı: ${e instanceof Error ? e.message : String(e)}`, "warning")),
      // The person card in the selected-name window (computed only when opened).
      explain: async (...args: Parameters<NonNullable<Host["explain"]>>) => (await import("./sahis-karti.js")).explainCandidates(...args),
      // Teslim öncesi temizle: Künye's citations and bibliography become plain text as well (the user's choice, 2026-12-17).
      finalizeCitations: async () => (await import("./document.js")).unlinkCitations(),
      personCard: (container: HTMLElement, context: PersonCardContext) =>
        void import("./sahis-karti.js")
          .then((card) => card.renderPersonCard(container, context, { say: (text, kind) => void say(text, kind) }))
          .catch((e: unknown) => setMessage(`Şahıs kartı kurulamadı: ${e instanceof Error ? e.message : String(e)}`, "warning")),
    });
    onPersonTable((table) => {
      host.table = table?.persons ?? [];
      void reloadCatalog();
    });
    // Before Vefeyât reads the document's settings: the old add-in's data, once per document.
    const note = await importOldVefeyat(true).catch(() => "");
    const { initialise } = await import("../../../vefeyat/src/addin/taskpane.js");
    initialise(startQuery ?? window.location.search);
    if (note) await say(note, "success");
  })();
  return mounted;
}

/** In Künye's message line: Vefeyât clears its own whenever the selection moves to another name. */
async function say(text: string, kind: "success" | "info" | "warning"): Promise<void> {
  setMessage(text, kind);
}

/** Eski Vefeyât verilerini al: reads the document file whatever the automatic check found. */
async function importByHand(): Promise<void> {
  await mountVefeyat();
  const note = await importOldVefeyat(false).catch((e: unknown) => `Eski Vefeyât verileri okunamadı: ${e instanceof Error ? e.message : String(e)}`);
  await say(note, note.startsWith("Eski Vefeyât eklentisinin") ? "success" : "info");
  await reloadCatalog();
}

/** Vefeyât's working catalog again (persons taken over, the Şahıslar table changed), and the selected name looked up in it. */
async function reloadCatalog(): Promise<void> {
  const [{ applyLocalPersons, renderLocals }, { refresh }, { state }] = await Promise.all([
    import("../../../vefeyat/src/addin/pane/catalog.js"),
    import("../../../vefeyat/src/addin/pane/selected.js"),
    import("../../../vefeyat/src/addin/pane/core.js"),
  ]);
  applyLocalPersons();
  renderLocals(); // Şahıslarım (drawn only while the Katalog window is open)
  state.alias = null; // look the selected name up again
  if (vefeyatVisible()) await refresh(true).catch(() => undefined);
}

/** Opens one of the Vefeyât tab's windows (katalog, yardim …) from elsewhere in the pane. */
export async function openVefeyat(view: string): Promise<void> {
  return openVefeyatQuery(`?view=${view}`);
}

/** Vefeyât's own query (?view=…, ?action=…, ?tool=…): a ribbon button or shortcut in the shared runtime. */
export async function openVefeyatQuery(query: string): Promise<void> {
  if (!mounted) {
    startQuery = query;
    showView("vefeyat"); // mounts Vefeyât, which starts on that window
    return mounted ?? undefined;
  }
  showView("vefeyat");
  await mounted;
  const [{ launch }, { parseLaunch }] = await Promise.all([import("../../../vefeyat/src/addin/taskpane.js"), import("../../../vefeyat/src/addin/logic.js")]);
  await launch(parseLaunch(query));
}

/** Veri bilgisi → Ölüm tarihi kataloğu: what Vefeyât works with. */
export async function vefeyatFacts(): Promise<[string, string][]> {
  const [{ readSettings }, { settingsSummary }] = await Promise.all([import("../../../vefeyat/src/addin/word.js"), import("../../../vefeyat/src/addin/logic.js")]);
  const rows: [string, string][] = [];
  const table = personTable();
  if (!mounted) rows.push(["Katalog", "Vefeyât sekmesi ilk açıldığında yüklenir (DİA, 7.900'ü aşkın şahıs)."]);
  else {
    await mounted.catch(() => undefined);
    const [{ host }, { state }] = await Promise.all([import("../../../vefeyat/src/addin/host.js"), import("../../../vefeyat/src/addin/pane/core.js")]);
    const status = (host.root as ShadowRoot | null)?.getElementById("catalog-status")?.textContent?.trim();
    rows.push(["Katalog", status || "Yükleniyor…"]);
    if (state.catalog) rows.push(["Çalışma kataloğu (ek kataloglar, Şahıslar tablosu ve kendi şahıslarınızla)", `${state.catalog.people.length.toLocaleString("tr-TR")} şahıs`]);
  }
  rows.push(["Şahıslar tablosu", table ? `${table.persons.filter((p) => p.death).length.toLocaleString("tr-TR")} kişinin ölüm tarihi (DİA'da aynı adla olmayanlar Vefeyât'a girer)` : "Yüklü değil"]);
  try {
    rows.push(["Bu belgedeki tarih ayarları", settingsSummary(readSettings())]);
  } catch {
    /* Office settings not available */
  }
  return rows;
}

export function wireVefeyat(): void {
  onShow("vefeyat", () => void mountVefeyat());
  $("vefeyat-import").onclick = () => void importByHand();
  $("info-vefeyat-open").onclick = () => void openVefeyat("katalog");
  $("help-vefeyat-open").onclick = () => void openVefeyat("yardim");
}
