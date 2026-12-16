/**
 * Vefeyât pane entry: launch and wiring. The views live in ./pane/.
 */
import { host, paneRoot, ribbonPath } from "./host.js";
import { personKey } from "../core/index.js";
import { type Launch, earlierSpellings, parseLaunch, quickInsertBlocker, sourceLabel } from "./logic.js";
import { GO_FUNCTIONS, goQuery, register, registerSettingCommands } from "./actions.js";
import { onParagraphsEdited, watchDocument, canReadPages, selectionPage, writeAuditBookmark, findEarlier, onSelectionChanged, selectMention, writeConfirmations } from "./word.js";

import { fillLocalForm, chooseCatalog, resetCatalog, restoreCatalog, runSearch, addLocal, renderLocals, loadExtras, showExtras } from "./pane/catalog.js";
import { $, PAGE_SIZE, ensureIndex, clearHistory, history, requestCancel, run, setMessage, showView, state } from "./pane/core.js";
import { tidyEmptyDates, offerPrefix, convertPrefix, declinePrefix, checkHealth, convertLegacy, fixSpacing, repairHealth, repairSource, showSource } from "./pane/health.js";
import { advanceAudit, dropFromAudit, stepAudit, setInventoryFilter, visibleRows, actOnRow, gotoAudit, prepareInventory, renderAudit, renderInventory, resumeAudit, startAudit, copyInventory, exportInventory } from "./pane/inventory.js";
import { previewRespellAll, respellAll, applyToAll, addDate, updateDate, gotoDated, moveDateHere, earlierRow, hideEarlier, preferSelection, followSelection, refresh, dropExtraDate, renderCandidates, renderDetails, renderSpellingChoice, respell, toggleExclusion } from "./pane/selected.js";
import { renderShortcuts, resetShortcuts, saveShortcuts } from "./pane/shortcuts.js";
import { addFound, searchUnknown } from "./pane/wikidata-bulk.js";
import { copyReport, mailReport, renderReport, watchErrors } from "./pane/report.js";

/** A date added or changed during an audit: the audit goes on to the next stop by itself. */
async function withAudit(done: Promise<boolean | void>): Promise<void> {
  const ok = await done;
  if (ok === true && state.audit) {
    // A moment for the inserted date to be seen before the selection moves.
    await new Promise((resolve) => setTimeout(resolve, 600));
    await advanceAudit();
  }
}
import { cleanup, createIndex, createPersonReport, deleteIndex, deleteIndexMarks, showConsistency } from "./pane/submit.js";
import { applyBulk, applyPrefs, clearSpellings, copyPrefs, downloadPrefs, noProofing, prepareBulk, renderExclusions, renderHistory, renderIdentities, renderSpellings, showCoverage, toggleFrames, checkFirstUse } from "./pane/tools.js";

declare const __VERSION__: string;

/** Carries out what the ribbon or context-menu button asked for. */
export async function launch(request: Launch): Promise<void> {
  showView(request.view);
  if (request.tool) paneRoot().getElementById(`tool-${request.tool === "dizinkaldir" || request.tool === "dizinsil" ? "dizin" : request.tool}`)?.classList.add("focus");
  if (request.view === "ara") $<HTMLInputElement>("search-query").focus();
  if (request.view === "dokum") await run(prepareInventory, "Şahıs dökümü hazırlanıyor");
  if (request.view === "saglik") await run(checkHealth, "Tarihler denetleniyor");
  if (request.view === "toplu") await run(prepareBulk, "Öneriler hazırlanıyor");
  if (request.view === "gecmis") renderHistory();
  if (request.view === "kimlik") renderIdentities();
  if (request.view === "katalog") {
    renderLocals();
    void showExtras();
  }
  if (request.view === "yardim") renderReport();
  if (request.view === "tercihler") {
    renderSpellings();
    void renderShortcuts();
  }
  if (request.action === "prefer") await run(preferSelection);
  if (request.action === "clearSpelling") await run(clearSpellings);
  if (request.action === "shading") await run(toggleFrames);
  if (request.action === "noproof") await run(noProofing, "Şahıs adları işaretleniyor");
  if (request.view === "istisna") renderExclusions();
  if (request.view === "kapsam") await run(showCoverage);
  if (request.action === "resume") await run(resumeAudit, "Belge taranıyor");
  if (request.view === "kaynak") await run(showSource);
  if (request.tool === "tutarlilik") await run(showConsistency, "Tutarlılık raporu");
  if (request.tool === "rapor") await run(createPersonReport, "Şahıs raporu hazırlanıyor");
  if (request.tool === "dizin") await run(createIndex, "Şahıslar dizini oluşturuluyor");
  if (request.tool === "dizinkaldir") await run(deleteIndexMarks, "Dizin işaretleri kaldırılıyor");
  if (request.tool === "dizinsil") await run(deleteIndex, "Dizin kaldırılıyor");
  if (request.action === "audit") await run(startAudit, "Belge taranıyor");
  // Keep the read error visible instead of replacing it with a generic prompt.
  if (!state.alias && $("message").classList.contains("warning") && !$("message").hidden) return;
  if (request.action === "dia") {
    const person = state.chosen;
    if (person && sourceLabel(person.source)) {
      setMessage(`${sourceLabel(person.source) === "Wikidata" ? "Wikidata kaydını" : "DİA maddesini"} açmak için aşağıdaki bağlantıya tıklayın.`, "info");
      $("detail-link").focus();
    } else {
      setMessage(quickInsertBlocker(state.catalog !== null, state.alias, state.found) ?? "Bu şahıs için DİA bağlantısı yok.", "info");
    }
  }
  if (request.action === "insert") {
    const blocker = quickInsertBlocker(state.catalog !== null, state.alias, state.found);
    if (blocker) setMessage(blocker, "info");
    else await run(() => withAudit(addDate(false)));
  } else if (request.action === "spelling") {
    if (state.chosen && !$<HTMLButtonElement>("respell").disabled) $<HTMLSelectElement>("spelling").focus();
    else setMessage(quickInsertBlocker(state.catalog !== null, state.alias, state.found) ?? "Bu ad için farklı bir yazım önerisi yok.", "info");
  }
}

/**
 * Word may open the pane from its own cache long after an update. The
 * published version.json is read past every cache; when it names a newer
 * build, the pane reloads itself once with that version in the address,
 * which also fetches the new script and style (their URLs carry it).
 */
export async function checkForUpdate(): Promise<void> {
  try {
    const response = await fetch(`version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) return;
    const { version } = (await response.json()) as { version?: string };
    if (!version || version === __VERSION__) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("_v") === version) {
      setMessage(`Yeni sürüm (${version}) yayında ama Word eski kopyayı açtı (${__VERSION__}). Word'ü kapatıp açın; düzelmezse Wef klasörünü temizleyin.`, "warning");
      return;
    }
    url.searchParams.set("_v", version);
    window.location.replace(url.toString());
  } catch {
    /* offline or blocked: keep the running copy */
  }
}

/** Wires the pane and starts; `search` is the ribbon query (Künye passes the window it opens Vefeyât on). */
export function initialise(search = window.location.search): void {
  watchErrors();
  if (!host.embedded) void checkForUpdate();
  $("version").textContent = __VERSION__;
  $("about-version").textContent = __VERSION__;
  const file = $<HTMLInputElement>("catalog-file");
  $("choose-catalog").addEventListener("click", () => file.click());
  $("choose-catalog-inline").addEventListener("click", () => file.click());
  $("reset-catalog").addEventListener("click", () => void resetCatalog());
  $("run-tutarlilik").addEventListener("click", () => void run(showConsistency, "Tutarlılık raporu"));
  $("run-rapor").addEventListener("click", () => void run(createPersonReport, "Şahıs raporu hazırlanıyor"));
  $("spellings-clear").addEventListener("click", () => void run(clearSpellings));
  $("prefs-download").addEventListener("click", downloadPrefs);
  $("report-copy").addEventListener("click", () => void copyReport());
  $("report-mail").addEventListener("click", mailReport);
  $("report-note").addEventListener("input", renderReport);
  $("report-link").addEventListener("click", (event) => {
    event.preventDefault();
    showView("yardim");
    renderReport();
    $("report").scrollIntoView();
    $("report-note").focus();
  });
  $("shortcuts-save").addEventListener("click", () => void run(saveShortcuts));
  $("shortcuts-reset").addEventListener("click", () => void run(resetShortcuts));
  $("prefs-copy").addEventListener("click", () => void copyPrefs());
  $("prefs-apply").addEventListener("click", () => void run(async () => {
    await applyPrefs();
    await offerPrefix();
  }));
  $("local-cancel").addEventListener("click", () => fillLocalForm({}));
  $("local-add").addEventListener("click", () => void run(addLocal));
  $("frames-toggle").addEventListener("click", () => void run(toggleFrames));
  $("noproof-run").addEventListener("click", () => void run(noProofing, "Şahıs adları işaretleniyor"));
  const prefsFile = $<HTMLInputElement>("prefs-file");
  $("prefs-choose").addEventListener("click", () => prefsFile.click());
  prefsFile.addEventListener("change", () => {
    const chosen = prefsFile.files?.[0];
    if (chosen) void chosen.text().then((text) => {
      $<HTMLTextAreaElement>("prefs-text").value = text;
      prefsFile.value = "";
      void run(applyPrefs);
    });
  });
  $("not-person").addEventListener("click", () =>
    void run(async () => {
      const marked = await toggleExclusion();
      // In an audit: the phrase's other stops go, and the audit moves on.
      if (marked && state.audit) {
        dropFromAudit(marked);
        await advanceAudit();
      }
    }),
  );
  $("identity-clear").addEventListener("click", () =>
    void run(async () => {
      await writeConfirmations({});
      renderIdentities();
    }),
  );
  $("bulk-refresh").addEventListener("click", () => void run(prepareBulk, "Öneriler hazırlanıyor"));
  $("bulk-apply").addEventListener("click", () => void run(applyBulk, "Öneriler uygulanıyor"));
  $("history-clear").addEventListener("click", () => {
    clearHistory();
    renderHistory();
  });
  $("legacy-convert").addEventListener("click", () => void run(convertLegacy, "VBA tarihleri dönüştürülüyor"));
  $("spacing-fix").addEventListener("click", () => void run(fixSpacing, "Boşluklar düzeltiliyor"));
  $("health-refresh").addEventListener("click", () => void run(checkHealth, "Tarihler denetleniyor"));
  $("health-repair").addEventListener("click", () => void run(repairHealth));
  $("source-repair").addEventListener("click", () => void run(repairSource));
  $("busy-cancel").addEventListener("click", () => {
    requestCancel();
    $("busy-text").textContent = "İptal ediliyor (Word'ün elindeki parça bitince durur)…";
  });
  $("index-pages").hidden = !canReadPages();
  try {
    const saved = window.localStorage.getItem("vefeyat.indexFirst");
    if (saved) $<HTMLInputElement>("index-first").value = saved;
  } catch {
    /* ignored */
  }
  $("index-here").addEventListener("click", () =>
    void run(async () => {
      const page = await selectionPage();
      if (page) {
        $<HTMLInputElement>("index-first").value = String(page);
        setMessage(`İmleç belgenin ${page}. sayfasında; bu sayfa 1 numaralı kabul edilecek.`, "success");
      }
    }),
  );
  $("run-dizin").addEventListener("click", () => void run(createIndex, "Şahıslar dizini oluşturuluyor"));
  $("run-dizinkaldir").addEventListener("click", () => void run(deleteIndexMarks, "Dizin işaretleri kaldırılıyor"));
  $("run-dizinsil").addEventListener("click", () => void run(deleteIndex, "Dizin kaldırılıyor"));
  $("run-temizlik").addEventListener("click", () => void run(cleanup, "Teslim temizliği"));
  file.addEventListener("change", () => {
    const chosen = file.files?.[0];
    if (chosen) void chooseCatalog(chosen);
    file.value = "";
  });
  $("read-again").addEventListener("click", async () => {
    setMessage("");
    await refresh();
    if (!state.alias && $("message").hidden) setMessage("Word seçili bir ad iletmedi. Adı yeniden seçin veya Şahıs ara ile katalogda arayın.");
  });
  $("search-by-name").addEventListener("click", () => {
    setMessage("");
    showView("ara");
    const query = $<HTMLInputElement>("search-query");
    query.value = state.alias ?? "";
    runSearch();
    query.select();
    query.focus();
  });
  $("back").addEventListener("click", () => {
    showView("secili");
    state.alias = null;
    void refresh();
  });
  $("insert").addEventListener("click", () => void run(() => withAudit(addDate(false))));
  $("insert-anyway").addEventListener("click", () => void run(() => withAudit(addDate(true))));
  $("update-date").addEventListener("click", () => void run(() => withAudit(updateDate())));
  $("goto-dated").addEventListener("click", () => void run(gotoDated));
  $("apply-all").addEventListener("click", () => void run(applyToAll, "Geçişler onaylanıyor"));
  $("move-date").addEventListener("click", () => void run(() => withAudit(moveDateHere())));
  $("drop-date").addEventListener("click", () => void run(() => withAudit(dropExtraDate())));
  $("prefix-convert").addEventListener("click", () => void run(convertPrefix, "Tarihler çevriliyor"));
  $("prefix-keep").addEventListener("click", declinePrefix);
  $("go-earlier").addEventListener("click", () =>
    void run(async () => {
      const row = earlierRow;
      const segment = row ? state.segments[row.segment] : undefined;
      if (row && segment && !(await selectMention(segment, row.start, row.text))) {
        setMessage("Önceki geçiş metinde bulunamadı; metin değişmiş olabilir.", "warning");
      } else if (!row && state.chosen && state.alias) {
        await findEarlier(earlierSpellings(state.chosen, state.alias), true);
      }
      hideEarlier();
      // The selection moved while this task ran, so its change event was not acted on: read it now,
      // with the person chosen there kept (the earlier mention is the same person).
      const chosen = state.chosen;
      state.alias = null;
      await refresh(true);
      if (chosen && state.found?.candidates.some((c) => personKey(c) === personKey(chosen)) && !state.chosen) {
        state.chosen = chosen;
        renderCandidates();
        renderDetails();
      }
    }),
  );
  $("respell").addEventListener("click", () => void run(respell));
  $("respell-all").addEventListener("click", () => void run(previewRespellAll, "Geçişler aranıyor"));
  $("respell-all-go").addEventListener("click", () => void run(respellAll, "Yazımlar değiştiriliyor"));
  $("respell-all-cancel").addEventListener("click", () => {
    $("respell-confirm").hidden = true;
  });
  $("spelling").addEventListener("change", () => {
    $("respell-confirm").hidden = true;
    renderSpellingChoice();
  });
  let timer: number | undefined;
  let upkeepTimer: number | undefined;
  let lastChange = 0;
  const readChange = () => {
    if (!host.visible() || document.hidden) return;
    // A write can outlast the debounce. Keep only the last selection.
    if (state.busy) {
      timer = window.setTimeout(readChange, 250);
      return;
    }
    if (!$("view-kaynak").hidden) void run(showSource);
    else void refresh();
  };
  onSelectionChanged(() => {
    if (!host.visible()) return;
    lastChange = performance.now();
    window.clearTimeout(timer);
    timer = window.setTimeout(readChange, 250);
    // Typing moves the selection: once it rests, look whether a first mention moved.
    window.clearTimeout(upkeepTimer);
    upkeepTimer = window.setTimeout(() => void checkFirstUse().catch(() => {}), 2000);
  });
  $("firstuse-review").addEventListener("click", () => {
    $("firstuse-notice").hidden = true;
    showView("toplu");
    void run(prepareBulk, "Öneriler hazırlanıyor");
  });
  $("inventory-refresh").addEventListener("click", () => void run(prepareInventory, "Şahıs dökümü hazırlanıyor"));
  $("wikidata-bulk-search").addEventListener("click", () => void run(searchUnknown, "Wikidata'da aranıyor"));
  $("wikidata-bulk-add").addEventListener("click", () =>
    void run(async () => {
      await addFound();
      await prepareInventory();
    }, "Kişiler ekleniyor"),
  );
  $("inventory-act").addEventListener("click", () => void actOnRow());
  $("inventory-xlsx").addEventListener("click", exportInventory);
  $("inventory-copy").addEventListener("click", () => void copyInventory());
  $("inventory-prev").addEventListener("click", () => {
    if (state.page > 0) state.page--;
    renderInventory();
  });
  $("inventory-next").addEventListener("click", () => {
    if ((state.page + 1) * PAGE_SIZE < visibleRows().length) state.page++;
    renderInventory();
  });
  const filterNow = (): void =>
    setInventoryFilter($<HTMLSelectElement>("inventory-filter").value as typeof state.filter, $<HTMLInputElement>("inventory-search").value);
  $("inventory-filter").addEventListener("change", filterNow);
  let searchTimer: number | undefined;
  $("inventory-search").addEventListener("input", () => {
    window.clearTimeout(searchTimer);
    searchTimer = window.setTimeout(filterNow, 200);
  });
  $("audit-prev").addEventListener("click", () => void run(() => stepAudit(-1)));
  $("audit-next").addEventListener("click", () => void run(() => stepAudit(1)));
  $("audit-stop").addEventListener("click", () => {
    state.audit = null;
    renderAudit();
    setMessage(`Denetim duraklatıldı. Kaldığınız yerden sürdürmek için ${ribbonPath("Vefeyât → Denetime devam et", "şeritte Vefeyât → Diğer araçlar → Denetime devam et")}.`, "info");
  });
  $("search-form").addEventListener("submit", (event) => {
    event.preventDefault();
    runSearch();
  });
  const request = parseLaunch(search);
  showView(request.view);
  ready = restoreCatalog()
    .then(() => loadExtras())
    .then(() => refresh())
    .catch(() => undefined);
  void ready.then(() => launch(request)).then(() => {
    window.setInterval(() => {
      // Normal selection events already refresh the panel, including while typing.
      if (performance.now() - lastChange >= 1000) void followSelection().catch(() => {});
    }, 1000);
    return tidyEmptyDates();
  });
  // The name index is built in the background as soon as the catalog is ready: the first
  // Ölüm tarihi ekle or Şahıs dökümü then does not wait for it.
  void ready.then(() => ensureIndex()).catch(() => undefined);
  watchEmptyDates();
  registerRibbonFunctions();
}

let ready: Promise<void> = Promise.resolve();

/**
 * A Vefeyât date deleted by hand leaves an empty control that Word fills with
 * "Metin girmek için buraya tıklayın". Right after each edit the edited
 * paragraphs are looked at and such controls removed, so the text never shows
 * it; whenever the pane is shown again, the whole document is looked at.
 */
function watchEmptyDates(): void {
  const pending = new Set<string>();
  let timer: number | undefined;
  onParagraphsEdited((ids) => {
    for (const id of ids) pending.add(id);
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      const batch = [...pending];
      pending.clear();
      void tidyEmptyDates(batch);
    }, 300);
  });
  void watchDocument();
  const addin = (Office as unknown as { addin?: { onVisibilityModeChanged?: (h: (a: { visibilityMode: string }) => void) => Promise<unknown> } }).addin;
  try {
    void addin?.onVisibilityModeChanged?.((args) => {
      if (args.visibilityMode === "Taskpane") void tidyEmptyDates();
    })?.catch?.(() => undefined);
  } catch {
    // Not a shared runtime.
  }
}

/**
 * Keyboard-shortcut manifest: ribbon buttons, the context menu and the
 * shortcut run as functions in this (shared) runtime instead of reloading the
 * pane with a new address. Each shows the pane, reads the current selection
 * and does what ?action=…/?view=… would have done. In the regular manifest
 * nothing calls these.
 */
function registerRibbonFunctions(): void {
  for (const name of GO_FUNCTIONS) {
    const query = goQuery(name)!;
    register(name, (event) => {
      const addin = (Office as unknown as { addin?: { showAsTaskpane: () => Promise<void> } }).addin;
      void (addin?.showAsTaskpane() ?? Promise.resolve())
        .catch(() => undefined)
        .then(() => event?.completed());
      void ready
        .then(() => refresh())
        .then(() => launch(parseLaunch(query)))
        .catch(() => undefined);
    });
  }
  registerSettingCommands(async (setting) => {
    await refresh();
    if (setting === "prefix" || setting === "dateForm") await offerPrefix();
  });
}

// Inside Künye, Künye boots Office and calls initialise() when the Vefeyât tab first opens.
if (!(globalThis as { __vefeyatEmbedded?: boolean }).__vefeyatEmbedded) {
  Office.onReady((info) => {
    if (info.host === Office.HostType.Word) initialise();
    else setMessage("Vefeyât yalnız Word içinde çalışır.", "error");
  });
}
