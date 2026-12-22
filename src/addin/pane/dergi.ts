/**
 * Dergi şablonuna uydurma (W6.02) in the pane, on the Belge tab: the user chooses a journal, sees
 * what differs from its rules, unticks what should stay and applies the rest. Nothing is changed
 * before that; lengths and missing parts are only reported.
 */
import { JOURNALS, type Journal, journalById } from "../../core/dergiler.js";
import { type Difference, type Group, GROUP_TITLES, type Plan, planFor } from "../../core/dergiprofil.js";
import { applyLayout, readLayout } from "../dergi-word.js";
import * as word from "../word.js";
import { measure } from "../perf.js";
import { $, doc, h, run, serial, setMessage, showView, styleTitle } from "./core.js";
import { changeStyle } from "./document.js";

const ORDER: readonly Group[] = ["atif", "sayfa", "metin", "oz", "baslik", "kaynakca", "dipnot"];
const select = () => $<HTMLSelectElement>("journal");
const chosen = (): Journal | undefined => journalById(select().value);
const day = (iso: string) => iso.split("-").reverse().join(".");

function clear(): void {
  $("journal-result").replaceChildren();
  $("journal-status").textContent = "";
}

function renderAbout(): void {
  const j = chosen();
  $("journal-check").toggleAttribute("disabled", !j);
  $("journal-about").replaceChildren(...(j ? [
    h("p", { class: "small" }, j.publisher ? `${j.publisher}. ` : "", "Kaynak: ", h("a", { href: j.url, target: "_blank", rel: "noopener noreferrer" }, "derginin yazım kuralları"),
      j.sources.includes("şablon") ? " ve Word şablonu" : "", `; ${day(j.checked)} tarihinde okundu. Göndermeden önce sayfanın değişmediğine bakın.`),
    h("details", {}, h("summary", { class: "small" }, "Künye'nin denetlemediği kurallar"), h("ul", { class: "small" }, ...j.notes.map((n) => h("li", {}, n)))),
  ] : []));
}

function differenceLine(d: Difference): HTMLElement {
  const name = (x: string) => (d.group === "atif" ? styleTitle(x) : x);
  const unit = d.group === "sayfa" ? "bölüm" : "paragraf";
  return h("li", {}, `${d.label}: ${name(d.now)} → `, h("strong", {}, name(d.want)), d.count ? ` (${d.count} ${unit})` : "");
}

function renderPlan(j: Journal, plan: Plan): void {
  const groups = ORDER.filter((g) => plan.differences.some((d) => d.group === g));
  const boxes = new Map(groups.map((g) => [g, h("input", { type: "checkbox", checked: true, value: g }) as HTMLInputElement]));
  $("journal-result").replaceChildren(
    ...groups.map((g) => h("div", { class: "j-group" },
      h("label", { class: "inline" }, boxes.get(g)!, " ", h("strong", {}, GROUP_TITLES[g])),
      h("ul", { class: "small" }, ...plan.differences.filter((d) => d.group === g).map(differenceLine)))),
    groups.length ? h("div", { class: "actions" }, h("button", {
      type: "button", id: "journal-apply", class: "primary",
      onclick: () => void run("Dergiye uyduruluyor", () => apply(j, new Set(groups.filter((g) => boxes.get(g)!.checked)))),
    }, "Seçilenleri uydur")) : "",
    plan.findings.length ? h("ul", { class: "check-list j-findings" }, ...plan.findings.map((f) => h("li", {}, h("div", { class: `issue ${f.level}` }, f.text)))) : "",
  );
  $("journal-status").textContent = groups.length ? "Biçim farkları aşağıda. Uygulamadan önce belgenin bir kopyasını saklayın." : "Künye'nin denetlediği biçim kurallarında fark yok.";
}

async function check(): Promise<void> {
  const j = chosen();
  if (!j) return;
  $("journal-status").textContent = "Belge okunuyor…";
  const info = await serial(() => readLayout(doc().style));
  renderPlan(j, await measure("dergi şablonu denetimi", async () => planFor(j, info), (p) => ({ paragraf: info.paras.length, fark: p.differences.length })));
}

async function apply(j: Journal, groups: ReadonlySet<Group>): Promise<void> {
  if (!groups.size) return setMessage("Uydurulacak bir şey seçilmedi.", "info");
  // The style first: it rewrites the citations and the bibliography, which are then laid out.
  if (groups.has("atif") && !j.styles.includes(doc().style)) await changeStyle(j.styles[0]!);
  const r = await serial(() => applyLayout(doc().style, groups, (d) => planFor(j, d)));
  await check();
  const done = [r.paragraphs ? `${r.paragraphs} paragraf` : "", r.sections ? "sayfa düzeni" : "", r.notes ? "dipnot stili" : ""].filter(Boolean).join(", ");
  setMessage(`${j.name}: ${done || "biçim"} uyduruldu. Geri almak için Word'de Geri Al (Ctrl+Z).`, "success");
}

/** Künye Komut "> dergi". */
export function openJournal(): void {
  showView("belge");
  const box = $<HTMLDetailsElement>("journal-box");
  box.open = true;
  box.scrollIntoView({ block: "start" });
  select().focus();
}

export function wireJournal(): void {
  const fill = () => {
    const now = doc().journal ?? "";
    select().replaceChildren(h("option", { value: "" }, "Dergi seçin…"), ...JOURNALS.map((j) => h("option", { value: j.id, selected: j.id === now }, j.name)));
    renderAbout();
  };
  fill();
  $<HTMLDetailsElement>("journal-box").addEventListener("toggle", () => {
    if ($<HTMLDetailsElement>("journal-box").open && !select().value) fill();
  });
  select().onchange = () => void run("Kaydediliyor", async () => {
    clear();
    renderAbout();
    const d = doc();
    if (select().value) d.journal = select().value;
    else delete d.journal;
    await serial(() => word.saveState(d));
  });
  $("journal-check").onclick = () => void run("Belge dergiye göre denetleniyor", check);
}
