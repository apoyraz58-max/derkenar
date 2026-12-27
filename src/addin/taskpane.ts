/**
 * Künye pane entry: wiring and what the ribbon buttons ask for (?action=…).
 */
import { renderDocData, wireDocData } from "./pane/docdata.js";
import { BUILTIN_STYLES } from "../core/styles.js";
import * as word from "./word.js";
import { citeLast, citeReady, clearBasket, onSelection, search, wireCite } from "./pane/cite.js";
import { runCheck, wireCheck } from "./pane/check.js";
import { checkFromMenu, wireIstilah } from "./pane/istilah.js";
import { checkTitlesFromMenu, followTitleSelection, wireEserAdi } from "./pane/eseradi.js";
import { wireKavram } from "./pane/kavram.js";
import { wireJournal } from "./pane/dergi.js";
import { $, S, doc, loadLibrary, setMessage, onLibraryChange, onShow, renderSummary, run, showView } from "./pane/core.js";
import { abbreviationsList, bibliography, changeStyle, checkForeign, choosing, nudge, refresh, renderDocList, startWatcher, wireDocument } from "./pane/document.js";
import { wireEditor } from "./pane/editor.js";
import { renderConflicts, renderPushCount, renderSources, restoreZoteroForm, wireIo } from "./pane/io.js";
import { wireScan } from "./pane/scan.js";
import { wireHandNotes } from "./pane/handnotes.js";
import { loadPersons, wirePersons } from "./pane/persons.js";
import { loadCatalog, wireCatalog } from "./pane/catalog.js";
import { renderInfo, wireInfo } from "./pane/info.js";
import { openVefeyatQuery, vefeyatVisible, wireVefeyat } from "./pane/vefeyat.js";
import { registerFunctions, type ShortcutAction } from "./kisayol.js";
import { registerSettingCommands } from "../../vefeyat/src/addin/actions.js";
import { refreshLibraryView, wireLibrary } from "./pane/library.js";
import { wireTranslit } from "./pane/translit.js";
import { wireDesktopTest } from "./pane/masaustu-deneme.js";
import { openKomut, wireKomut } from "./pane/komut.js";
import { wireTasks } from "./pane/gorev.js";
import { wireCrossRefs } from "./pane/icatif.js";
import { IS_TEST } from "./channel.js";
import { instrumentWord, mark } from "./perf.js";

declare const __VERSION__: string;

/**
 * Word keeps add-in files in its own cache and may open an old copy long
 * after an update. The published version.json is read past every cache; when
 * it names a newer build, the pane reloads itself once with that version in
 * the address, which also fetches the new script (its URL carries it).
 */
/**
 * Word draws the ribbon from the manifest it installed. The manifest's pane addresses carry
 * the fingerprint of that ribbon (rib=…); version.json carries the published one. When they
 * differ the user has to install the manifest again, which the pane says until dismissed.
 */
export function showRibbonNotice(installed: string | null, published: string | undefined): void {
  const box = document.getElementById("ribbon-update");
  if (!box || !installed || !published || installed === published) return;
  const key = `kunye.ribbonNotice.${published}`;
  try {
    if (localStorage.getItem(key)) return;
  } catch {
    /* storage blocked: show it every time */
  }
  box.hidden = false;
  document.getElementById("ribbon-update-close")?.addEventListener("click", () => {
    box.hidden = true;
    try {
      localStorage.setItem(key, "1");
    } catch {
      /* ignore */
    }
  });
}

async function checkForUpdate(): Promise<void> {
  try {
    const response = await fetch(`version.json?t=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) return;
    const { version, ribbon } = (await response.json()) as { version?: string; ribbon?: string };
    showRibbonNotice(new URL(window.location.href).searchParams.get("rib"), ribbon);
    if (!version || version === __VERSION__) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("_v") === version) {
      setMessage(`Yeni sürüm (${version}) yayında ama Word eski kopyayı açtı (${__VERSION__}). Word'ü kapatıp açın; düzelmezse Word kapalıyken kurulum adımını yeniden yapın (Kullanım kılavuzu → Diğer; kütüphaneniz yerinde kalır).`, "warning");
      return;
    }
    url.searchParams.set("_v", version);
    window.location.replace(url.toString());
  } catch {
    /* offline or blocked: keep the running copy */
  }
}

async function launch(action: string): Promise<void> {
  switch (action) {
    case "library":
      return showView("kutuphane");
    case "new":
      return showView("yeni");
    case "import":
      showView("aktar");
      return void $("file").focus();
    case "identifier":
      showView("yeni");
      return void $("new-lookup").focus();
    case "export":
      showView("aktar");
      return void $("ex-format").focus();
    case "document":
    case "prefs":
      return showView("belge");
    case "refresh":
      showView("belge");
      return void (await run("Belge güncelleniyor", () => refresh(true)));
    case "bib":
      showView("belge");
      return void (await run("Kaynakça hazırlanıyor", bibliography));
    case "abbr":
      showView("belge");
      return void (await run("Kısaltmalar hazırlanıyor", abbreviationsList));
    case "unlink":
      showView("belge");
      return void $("unlink").focus();
    case "info":
      return showView("veri");
    case "help":
      return showView("yardim");
    case "check-doc":
      $<HTMLSelectElement>("chk-scope").value = "document";
      showView("denetim");
      return runCheck();
    case "terms":
      showView("denetim");
      return checkFromMenu();
    case "titles":
      showView("denetim");
      return checkTitlesFromMenu();
    case "check-lib":
      $<HTMLSelectElement>("chk-scope").value = "library";
      showView("denetim");
      return runCheck();
    default:
      if (action.startsWith("style:") && BUILTIN_STYLES.some((s) => s.id === action.slice(6))) {
        showView("belge");
        return void (await run("Stil uygulanıyor", () => changeStyle(action.slice(6))));
      }
      clearBasket();
      showView("atif");
  }
}

/** A ribbon button's query, run in this page (keyboard-shortcut manifest, shared runtime). */
async function dispatch(query: string): Promise<void> {
  const params = new URLSearchParams(query);
  if (params.has("vefeyat")) {
    params.delete("vefeyat");
    return openVefeyatQuery(`?${params}`);
  }
  const action = params.get("action") ?? "insert";
  await launch(action);
  if (action === "insert") await onSelection(true);
}

let lastAtif = 0;

async function shortcut(action: ShortcutAction): Promise<void> {
  switch (action) {
    case "kunye_atif": {
      // Pressed again within two seconds: Künye Komut (every free Alt+Shift letter is taken by
      // Word or by Vefeyât, so the palette has no key of its own; in the pane it is Ctrl+K).
      const again = Date.now() - lastAtif < 2000;
      lastAtif = Date.now();
      if (again) return openKomut();
      return dispatch("?action=insert");
    }
    case "kunye_duzenle":
      showView("atif");
      await onSelection(true);
      if (!S.editing) setMessage("İmleç bir Künye atıfının içinde değil.", "info");
      return;
    case "kunye_son":
      showView("atif");
      if (!citeLast()) setMessage("Bu oturumda henüz atıf eklenmedi; kaynağı Atıf penceresinden seçin.", "info");
      return;
    case "kunye_kaynakca":
      return dispatch("?action=bib");
    case "kunye_denetim":
      return dispatch("?action=check-doc");
    case "vefeyat_ara":
      return openVefeyatQuery("?view=ara");
    case "vefeyat_ekle":
      return openVefeyatQuery("?action=insert");
  }
}

let paneReady: () => void = () => undefined;
const ready = new Promise<void>((resolve) => (paneReady = resolve));

Office.onReady(async () => {
  // Before anything is awaited: in the shared runtime Word calls these as soon as the page starts.
  registerFunctions(ready, dispatch, shortcut);
  // Vefeyât Tercihler menus: in the keyboard-shortcut manifest this page is the function file too.
  registerSettingCommands();
  instrumentWord();
  mark("Office hazır");
  $("version").textContent = `Künye ${__VERSION__}${IS_TEST ? " (deneme)" : ""}`;
  void checkForUpdate();
  for (const b of document.querySelectorAll<HTMLButtonElement>(".tabs button")) b.onclick = () => showView(b.dataset.view!);
  $("go-new").onclick = () => showView("yeni");
  $("go-import").onclick = () => showView("aktar");
  $("go-info").onclick = () => showView("veri");
  $("go-help").onclick = () => showView("yardim");
  $("about-version").textContent = IS_TEST ? `${__VERSION__} (deneme kanalı: ayrı kütüphane)` : __VERSION__;
  wireCite();
  wireLibrary();
  wireEditor();
  wireDocument();
  wireCheck();
  wireIstilah();
  wireEserAdi();
  wireKavram();
  wireJournal();
  wireIo();
  wireScan();
  wireHandNotes();
  wirePersons();
  wireCatalog();
  wireTranslit();
  wireInfo();
  wireVefeyat();
  wireDesktopTest();
  wireKomut(dispatch);
  wireTasks();
  wireCrossRefs();
  // Typing may begin at once: what is typed while the library is read waits in the box.
  if (/^(insert)?$/.test(new URLSearchParams(location.search).get("action") ?? "") && !location.search.includes("vefeyat=")) $<HTMLInputElement>("q").focus({ preventScroll: true });
  onShow("atif", () => ($<HTMLInputElement>("q").focus({ preventScroll: true }), void onSelection()));
  // Alt+1 … Alt+6: Atıf, Kütüphane, Belge, Denetim, Aktar, Vefeyât.
  const tabs = [...document.querySelectorAll<HTMLButtonElement>(".tabs button")];
  document.addEventListener("keydown", (e) => {
    const n = Number(e.key);
    if (e.altKey && !e.ctrlKey && !e.metaKey && n >= 1 && n <= tabs.length) {
      e.preventDefault();
      showView(tabs[n - 1]!.dataset.view!);
    }
  });
  onShow("kutuphane", refreshLibraryView);
  onShow("belge", () => (renderDocList(), void checkForeign(), void renderDocData()));
  onShow("veri", () => void renderInfo());
  onShow("aktar", () => (renderSources(), renderPushCount(), void renderConflicts()));
  onLibraryChange(() => {
    renderSummary();
    if (!$("view-atif").hidden) search();
    if (!$("view-kutuphane").hidden) refreshLibraryView();
    if (!$("view-aktar").hidden) renderSources();
    if (!$("view-veri").hidden) void renderInfo();
  });
  doc();
  wireDocData();
  await loadLibrary();
  mark("kütüphane yüklendi", { kayıt: S.items.length });
  // Before the first refresh: an English document writes the table's persons the EI3 way.
  await loadPersons().catch(() => undefined);
  await loadCatalog().catch(() => undefined);
  void restoreZoteroForm();
  word.onSelectionChanged(() => {
    // the pane's drop-down is open: reading the citation at the cursor would close it (see choosing)
    if (choosing()) return;
    // The Vefeyât tab follows the selection itself; Künye reads it again when one of its tabs opens.
    if (vefeyatVisible()) return;
    followTitleSelection();
    window.clearTimeout(selTimer);
    selTimer = window.setTimeout(() => void onSelection(), 150);
    nudge();
  });
  // A Vefeyât ribbon button: taskpane.html?vefeyat=1&<Vefeyât's own query>, read by Vefeyât's pane.
  const params = new URLSearchParams(location.search);
  const action = params.has("vefeyat") ? "vefeyat" : (params.get("action") ?? "insert");
  if (action === "vefeyat") showView("vefeyat");
  else await launch(action);
  search();
  citeReady();
  mark("pencere hazır");
  paneReady();
  startWatcher();
  if (action !== "vefeyat") void onSelection(action === "insert");
});
let selTimer = 0;
