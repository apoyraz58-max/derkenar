/**
 * Kaynaklandırma görevleri (W2.05) on the Belge tab. Tasks live in the document's Künye setting
 * (DocState.tasks) and point at the text through hidden bookmarks (yapi.ts). Going to a task
 * reads its bookmark: a deleted or changed place is said, never replaced by a guess.
 */
import { GOREV_TURLERI, ONCELIK, type Gorev, type GorevTuru, type Oncelik, filterTasks, newTask, openTaskReport, readTasks, taskTitle } from "../../core/gorev.js";
import { bookmarkSections, sectionsOf } from "../../core/pusula.js";
import { newCitationId } from "../../core/docstate.js";
import { now } from "../../core/zotero.js";
import * as word from "../word.js";
import { anchorHere, goToAnchor, readStructure, removeBookmarks, supports } from "../yapi.js";
import { $, doc, h, onShow, run, serial, setMessage, showView } from "./core.js";
import { currentOrder } from "./document.js";

const tasks = (): Gorev[] => (doc().tasks = readTasks(doc().tasks));

async function save(): Promise<void> {
  const d = doc();
  if (!d.tasks?.length) delete d.tasks;
  await serial(() => word.saveState(d));
}

/** Last "Bağlantıları doğrula" / "Git" outcome per task. */
const states = new Map<string, string>();

function render(): void {
  const all = tasks();
  const open = all.filter((t) => t.status === "acik").length;
  $("task-count").textContent = all.length ? `(${open} açık)` : "";
  const sec = $<HTMLSelectElement>("task-f-section");
  const chosen = sec.value;
  const names = [...new Set(all.map((t) => t.section).filter((x): x is string => Boolean(x)))];
  sec.replaceChildren(h("option", { value: "" }, "Hepsi"), ...names.map((n) => h("option", { value: n }, n)));
  sec.value = names.includes(chosen) ? chosen : "";
  const list = filterTasks(all, {
    type: $<HTMLSelectElement>("task-f-type").value as GorevTuru | "",
    priority: $<HTMLSelectElement>("task-f-prio").value as Oncelik | "",
    status: $<HTMLSelectElement>("task-f-status").value as Gorev["status"] | "",
    section: sec.value,
  });
  $("task-list").replaceChildren(...list.map(row));
  if (!list.length) $("task-list").append(h("li", { class: "muted small" }, all.length ? "Süzgece uyan görev yok." : "Henüz görev yok."));
}

function row(t: Gorev): HTMLLIElement {
  const state = states.get(t.id);
  return h("li", { class: `task-row${t.status === "tamam" ? " done" : ""}` },
    h("div", { class: "task-title" }, taskTitle(t)),
    h("div", { class: "task-meta" }, [ONCELIK[t.priority], t.place, t.section ?? "", `“${t.snippet.slice(0, 80)}${t.snippet.length > 80 ? "…" : ""}”`, state ?? ""].filter(Boolean).join(" · ")),
    h("div", { class: "actions" },
      h("button", { type: "button", class: "link", onclick: () => void run("Göreve gidiliyor", () => go(t)), disabled: t.bookmark ? undefined : true, title: t.bookmark ? "" : "Bu görev yer imi olmadan kaydedildi (Word sürümü desteklemiyor)" }, "Git"),
      h("button", { type: "button", class: "link", onclick: () => void run("Kaydediliyor", async () => {
        t.status = t.status === "acik" ? "tamam" : "acik";
        if (t.status === "tamam") t.done = now();
        else delete t.done;
        await save();
        render();
      }) }, t.status === "acik" ? "Tamamlandı" : "Yeniden aç"),
      h("button", { type: "button", class: "link danger-text", onclick: () => void run("Siliniyor", async () => {
        if (!confirm(`Görev silinsin mi?\n${taskTitle(t)}`)) return;
        doc().tasks = tasks().filter((x) => x.id !== t.id);
        await save();
        if (t.bookmark) await serial(() => removeBookmarks([t.bookmark!])).catch(() => 0);
        render();
      }) }, "Sil")));
}

const STATE_TEXT = {
  ok: "yerinde",
  changed: "yer imi yerinde ama metni değişmiş",
  deleted: "bağlı olduğu metin silinmiş",
  unsupported: "bu Word sürümü yer imini okuyamıyor",
} as const;

async function go(t: Gorev): Promise<void> {
  const r = await serial(() => goToAnchor(t.bookmark, t.snippet));
  states.set(t.id, STATE_TEXT[r.state]);
  render();
  if (r.state === "ok") setMessage(`Görevin yeri seçildi: ${taskTitle(t)}`, "success");
  else if (r.state === "changed") setMessage(`Görevin yeri seçildi, ancak metin değişmiş. Kayıtlı: “${t.snippet.slice(0, 60)}”; şimdi: “${(r.text ?? "").slice(0, 60)}”. Yeri kontrol edin.`, "warning");
  else if (r.state === "deleted") setMessage(`Görevin bağlı olduğu metin silinmiş; başka yere gidilmedi. Kayıtlı metin: “${t.snippet.slice(0, 80)}”. Görevi silin ya da yeni yere yeniden ekleyin.`, "warning");
  else setMessage("Bu Word sürümü yer imlerini okuyamıyor (WordApi 1.4 gerekli).", "warning");
}

/** "İmleçteki yere görev ekle", and Künye Komut "+görev". */
export async function addTask(type: GorevTuru, priority: Oncelik, note: string): Promise<Gorev> {
  const a = await serial(() => anchorHere());
  const t = newTask({ type, priority, snippet: a.snippet, place: a.place, ...(note.trim() ? { note: note.trim() } : {}), ...(a.bookmark ? { bookmark: a.bookmark } : {}), ...(a.citation ? { citation: a.citation } : {}) }, now(), newCitationId());
  doc().tasks = [...tasks(), t];
  await save();
  render();
  setMessage(`Görev eklendi: ${taskTitle(t)}${a.bookmark ? "" : " (bu Word sürümü yer imi ekleyemiyor; yalnız metni saklandı)"}.`, a.bookmark ? "success" : "warning");
  return t;
}

/** Sections of all tasks from one reading of the headings. */
async function readSections(): Promise<void> {
  const data = await serial(() => readStructure());
  const byMark = bookmarkSections(data);
  const byCitation = sectionsOf(currentOrder(), data);
  let found = 0;
  for (const t of tasks()) {
    const s = (t.bookmark && byMark.get(t.bookmark)) || (t.citation && byCitation.get(t.citation)) || undefined;
    if (s) (t.section = s), found++;
  }
  await save();
  render();
  setMessage(`${data.headings.length} başlık okundu; ${found} / ${tasks().length} görevin bölümü bulundu.`, found === tasks().length ? "success" : "info");
}

async function verifyAll(): Promise<void> {
  if (!supports("1.4")) return setMessage("Bu Word sürümü yer imlerini okuyamıyor (WordApi 1.4 gerekli).", "warning");
  const counts = { ok: 0, changed: 0, deleted: 0, unsupported: 0 };
  for (const t of tasks()) {
    const r = await serial(() => goToAnchor(t.bookmark, t.snippet, false));
    counts[r.state]++;
    states.set(t.id, STATE_TEXT[r.state]);
  }
  render();
  setMessage(`${counts.ok} görev yerinde${counts.changed ? `, ${counts.changed} görevin metni değişmiş` : ""}${counts.deleted ? `, ${counts.deleted} görevin yeri silinmiş` : ""}${counts.unsupported ? `, ${counts.unsupported} görev yer imsiz` : ""}.`, counts.changed || counts.deleted ? "warning" : "success");
}

/** Künye Komut ">gorevler". */
export function openTasks(): void {
  showView("belge");
  const box = $<HTMLDetailsElement>("task-box");
  box.open = true;
  render();
  box.scrollIntoView({ block: "start" });
}

/** Künye Komut "+gorev": the form, with the focus on the type. */
export function newTaskHere(): void {
  openTasks();
  $("task-type").focus();
}

/** Künye Komut "!gorevler": the open-task report. */
export function reportTasks(): void {
  const r = openTaskReport(doc().tasks);
  setMessage(r || "Açık kaynaklandırma görevi yok.", r ? "warning" : "success");
  if (r) openTasks();
}

export function wireTasks(): void {
  $("task-type").replaceChildren(...Object.entries(GOREV_TURLERI).map(([k, v]) => h("option", { value: k }, v)));
  $("task-f-type").append(...Object.entries(GOREV_TURLERI).map(([k, v]) => h("option", { value: k }, v)));
  for (const id of ["task-f-type", "task-f-prio", "task-f-status", "task-f-section"]) $(id).onchange = render;
  $("task-add").onclick = () => void run("Görev ekleniyor", async () => {
    await addTask($<HTMLSelectElement>("task-type").value as GorevTuru, $<HTMLSelectElement>("task-prio").value as Oncelik, $<HTMLInputElement>("task-note").value);
    $<HTMLInputElement>("task-note").value = "";
  });
  $("task-sections").onclick = () => void run("Başlıklar okunuyor", readSections);
  $("task-verify").onclick = () => void run("Görevler doğrulanıyor", verifyAll);
  $("task-box").addEventListener("toggle", () => $<HTMLDetailsElement>("task-box").open && render());
  onShow("belge", () => ($("task-count").textContent = (() => {
    const all = readTasks(doc().tasks);
    return all.length ? `(${all.filter((t) => t.status === "acik").length} açık)` : "";
  })()));
}
