/** Vefeyât pane — the catalog (embedded or the user's CSV) and Şahıs ara. */
import { type LocalPerson, localSource, tablePeople, upsertLocal, validateLocal, withLocal } from "../persons.js";
import { host } from "../host.js";
import { readLocalPersons, writeLocalPersons } from "../word.js";
import { Catalog, CatalogError } from "../../core/index.js";
import { candidateLabel, sourceLabel } from "../logic.js";
import { type StoredCatalog, clearCatalog, fetchEmbeddedCatalog, loadCatalog, saveCatalog } from "../store.js";

import { $, run, setMessage, showView, state, versions } from "./core.js";
import { resetTags } from "./health.js";
import { refresh } from "./selected.js";
import { extraCatalogs, renderExtras } from "./extras.js";

export function runSearch(): void {
  const query = $<HTMLInputElement>("search-query").value;
  const list = $("search-results");
  list.replaceChildren();
  if (!state.catalog) {
    $("search-status").textContent = "Katalog yüklenmedi.";
    return;
  }
  const found = state.catalog.find(query, true);
  $("search-status").textContent = query.trim() ? `${found.length} sonuç${found.length > 50 ? " (ilk 50 gösteriliyor)" : ""}` : "";
  for (const person of found.slice(0, 50)) {
    const item = document.createElement("li");
    const title = document.createElement("strong");
    title.textContent = candidateLabel(person);
    item.append(title);
    const origin = sourceLabel(person.source);
    if (origin) {
      const link = document.createElement("a");
      link.href = person.source;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = origin;
      item.append(link);
    }
    if (person.description) {
      const description = document.createElement("small");
      description.textContent = person.description.length > 160 ? `${person.description.slice(0, 160)}…` : person.description;
      item.append(document.createElement("br"), description);
    }
    list.append(item);
  }
}

// ---- Catalog ----

export function describeCatalog(fileName: string, count: number, source: "user" | "embedded", persisted: boolean): void {
  const origin = source === "embedded" ? "eklentiyle gelen katalog" : `sizin seçtiğiniz dosya: ${fileName}`;
  $("catalog-status").textContent = `${count.toLocaleString("tr-TR")} şahıs · ${origin}${persisted ? "" : " (yalnız bu oturum)"}`;
  $("reset-catalog").hidden = source !== "user";
  $("no-catalog").hidden = true;
}

export function useCatalog(csv: string, fileName: string, source: "user" | "embedded", persisted: boolean): void {
  state.baseCatalog = Catalog.fromCsv(csv);
  applyLocalPersons();
  state.catalogSource = source;
  describeCatalog(fileName, state.baseCatalog.people.length, source, persisted);
}

/** User's own CSV first; otherwise the catalog published with the add-in. */
export async function restoreCatalog(): Promise<void> {
  const stored = await loadCatalog();
  if (stored?.source === "user") {
    try {
      useCatalog(stored.csv, stored.fileName, "user", true);
      return;
    } catch (error) {
      console.error(error);
    }
  }
  const embedded = await fetchEmbeddedCatalog();
  const candidates: Array<StoredCatalog | null> = [
    embedded === null ? null : { csv: embedded, fileName: "catalog.csv", savedAt: new Date().toISOString(), source: "embedded" },
    stored, // offline fallback: last copy
  ];
  for (const candidate of candidates) {
    if (!candidate) continue;
    try {
      useCatalog(candidate.csv, candidate.fileName, candidate.source ?? "embedded", true);
      if (candidate === candidates[0]) void saveCatalog(candidate);
      return;
    } catch (error) {
      console.error(error);
    }
  }
  state.catalog = null;
  state.baseCatalog = null;
  resetTags();
  $("catalog-status").textContent = "Katalog yüklenemedi. Bilgisayarınızdaki DİA CSV dosyasını seçin.";
  $("no-catalog").hidden = false;
}

export async function chooseCatalog(file: File): Promise<void> {
  try {
    const csv = await file.text();
    Catalog.fromCsv(csv); // validate before replacing anything
    const persisted = await saveCatalog({ csv, fileName: file.name, savedAt: new Date().toISOString(), source: "user" });
    useCatalog(csv, file.name, "user", persisted);
    await loadExtras();
    setMessage("Katalog yüklendi. CSV dosyanız bilgisayarınızda kalır.", "success");
    state.alias = null;
    showView("secili");
    await refresh();
  } catch (error) {
    const detail = error instanceof CatalogError ? error.message : String(error);
    setMessage(`CSV okunamadı: ${detail}`, "error");
  }
}

export async function resetCatalog(): Promise<void> {
  await clearCatalog();
  await restoreCatalog();
  await loadExtras();
  setMessage(state.catalogSource === "embedded" ? "Eklentinin kataloğuna dönüldü." : "Eklentiyle gelen katalog bulunamadı.", "info");
}

// ---- Ek kataloglar ----

/** Adds the chosen Ek kataloglar (Wikidata fields) to the base catalog; DİA wins where they meet. */
export async function loadExtras(): Promise<void> {
  if (!state.baseCatalog) return;
  try {
    state.extraCatalogs = await extraCatalogs(state.baseCatalog);
  } catch (error) {
    state.extraCatalogs = [];
    setMessage(`Ek katalog yüklenemedi: ${error instanceof Error ? error.message : String(error)}`, "warning");
  }
  applyLocalPersons();
  const status = $("catalog-status");
  const base = status.textContent?.replace(/ · \+ .*$/, "") ?? "";
  const extra = state.extraCatalogs.reduce((n, c) => n + c.people.length, 0);
  status.textContent = extra ? `${base} · + ${extra.toLocaleString("tr-TR")} kişi ek kataloglardan` : base;
}

export async function showExtras(): Promise<void> {
  await renderExtras(async () => {
    await loadExtras();
    state.alias = null;
    await refresh();
  });
}

// ---- Kendi şahıslarım ----

/** Rebuilds the working catalog: the CSV plus the document's own people. */
export function applyLocalPersons(): void {
  if (!state.baseCatalog) return;
  let base = state.extraCatalogs.length ? Catalog.combine([state.baseCatalog, ...state.extraCatalogs]) : state.baseCatalog;
  // Künye's Şahıslar table: its persons the catalogs lack, with their death dates.
  const table = tablePeople(host.table, base, host.distinctTable);
  if (table.length) base = Catalog.combine([base], table);
  state.catalog = withLocal(base, readLocalPersons());
  versions.identity++;
  resetTags();
  state.index = null; // rebuilt on the next inventory
}

export function renderLocals(): void {
  const list = readLocalPersons();
  if (host.ownPersons && state.baseCatalog) {
    // Inside Künye: one list of the Şahıslar table and these records (Künye draws it).
    $("locals-list").hidden = true;
    $("locals-title").textContent = "Şahıslarım";
    $("locals-summary").textContent = "Şahıslar tablonuz ve bu belgedeki kendi kayıtlarınız tek listede. Aynı ada sahip katalog kaydı varsa kendiliğinden birleştirilmez; aynı kişi olup olmadığını siz seçersiniz.";
    const own = $("own-persons");
    own.hidden = false;
    const base = state.extraCatalogs.length ? Catalog.combine([state.baseCatalog, ...state.extraCatalogs]) : state.baseCatalog;
    host.ownPersons(own, {
      catalog: base.people,
      locals: list,
      edit: (shortName) => {
        const person = readLocalPersons().find((p) => p.shortName === shortName);
        if (person) fillLocalForm(person, person);
      },
      remove: (shortName) => removeLocal(shortName),
    });
    return;
  }
  $("locals-summary").textContent = list.length
    ? `Bu belgede ${list.length} kendi kaydınız var. Katalog kayıtları gibi kullanılır; DİA bağlantıları yoktur.`
    : "Katalogda olmayan kişileri (modern yazarlar, DİA'da maddesi olmayanlar) buraya ekleyebilirsiniz. Kayıt bu belgeye kaydedilir.";
  const out = $("locals-list");
  out.replaceChildren();
  for (const person of list) {
    const item = document.createElement("li");
    const name = document.createElement("strong");
    name.textContent = person.shortName;
    const meta = document.createElement("span");
    meta.className = "meta";
    meta.textContent = [person.deathDate || "tarih yok", person.fullName, person.description].filter(Boolean).join(" · ");
    const edit = document.createElement("button");
    edit.type = "button";
    edit.className = "link";
    edit.textContent = "Düzenle";
    edit.addEventListener("click", () => fillLocalForm(person, person));
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "link";
    remove.textContent = "Kaldır";
    remove.addEventListener("click", () => void run(() => removeLocal(person.shortName)));
    item.append(name, meta, " ", edit, " ", remove);
    out.append(item);
  }
}

async function removeLocal(shortName: string): Promise<void> {
  await writeLocalPersons(readLocalPersons().filter((p) => p.shortName !== shortName));
  applyLocalPersons();
  renderLocals();
  setMessage(`${shortName} kendi kayıtlarınızdan kaldırıldı.`, "success");
}

let editingLocal: LocalPerson | undefined;

export function fillLocalForm(person: Partial<LocalPerson>, editing?: LocalPerson): void {
  editingLocal = editing;
  $("local-cancel").hidden = !editing;
  $("local-add").textContent = editing ? "Değişiklikleri kaydet" : "Ekle / güncelle";
  $<HTMLInputElement>("local-short").value = person.shortName ?? "";
  $<HTMLInputElement>("local-full").value = person.fullName ?? "";
  $<HTMLInputElement>("local-date").value = (person.deathDate ?? "").replace(/^\(|\)$/g, "");
  $<HTMLInputElement>("local-description").value = person.description ?? "";
  $<HTMLInputElement>(person.shortName ? "local-date" : "local-short").focus();
}

export async function addLocal(): Promise<void> {
  const checked = validateLocal({
    shortName: $<HTMLInputElement>("local-short").value,
    fullName: $<HTMLInputElement>("local-full").value,
    deathDate: $<HTMLInputElement>("local-date").value,
    description: $<HTMLInputElement>("local-description").value,
  });
  if (!checked.ok) {
    setMessage(checked.reason, "warning");
    return;
  }
  const inCatalog = state.baseCatalog?.find(checked.person.shortName, false).length ?? 0;
  const list = readLocalPersons();
  if (!editingLocal && list.some((p) => localSource(p.shortName) === localSource(checked.person.shortName))) {
    setMessage("Bu kısa ad kayıtlı. Değiştirmek için listeden Düzenle seçin.", "warning");
    return;
  }
  await writeLocalPersons(upsertLocal(list, checked.person, editingLocal));
  applyLocalPersons();
  renderLocals();
  fillLocalForm({});
  setMessage(
    `${checked.person.shortName} kendi kayıtlarınıza eklendi.` +
      (inCatalog ? " Katalogda bu ada benzeyen kayıtlar da var; seçerken \"kendi kaydınız\" notuna bakın." : ""),
    "success",
  );
}
