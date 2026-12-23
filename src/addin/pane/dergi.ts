/**
 * Dergi şablonuna uydurma (W6.02) in the pane, on the Belge tab: the user chooses a journal, sees
 * what differs from its rules, unticks what should stay and applies the rest. Nothing is changed
 * before that; lengths and missing parts are only reported.
 */
import { JOURNALS, type Journal, journalById } from "../../core/dergiler.js";
import { type Difference, type Group, GROUP_TITLES, type Plan, planFor, textStyleTargets } from "../../core/dergiprofil.js";
import { AUTHOR_FIELDS, FIELD_LABELS, FRONT, type FieldId, type Fields, type FrontMatter, fieldsOf, frontStatus, planInsertions } from "../../core/dergigiris.js";
import { applyLayout, insertFront, readLayout } from "../dergi-word.js";
import { getMeta, setMeta } from "../store.js";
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
  $("journal-front-box").replaceChildren();
}

function renderAbout(): void {
  const j = chosen();
  $("journal-check").toggleAttribute("disabled", !j);
  $("journal-front").toggleAttribute("disabled", !j || !FRONT[j.id]);
  $("journal-about").replaceChildren(...(j ? [
    h("p", { class: "small" }, j.publisher ? `${j.publisher}. ` : "", "Kaynak: ", h("a", { href: j.url, target: "_blank", rel: "noopener noreferrer" }, "derginin yazım kuralları"),
      j.sources.includes("şablon") ? " ve Word şablonu" : "", `; ${day(j.checked)} tarihinde okundu. Göndermeden önce sayfanın değişmediğine bakın.`),
    h("details", {}, h("summary", { class: "small" }, "Künye'nin denetlemediği kurallar"), h("ul", { class: "small" }, ...j.notes.map((n) => h("li", {}, n)))),
  ] : []));
}

function differenceLine(d: Difference): HTMLElement {
  const name = (x: string) => (d.group === "atif" ? styleTitle(x) : x);
  const unit = d.group === "sayfa" ? "bölüm" : d.group === "dipnot" ? "dipnot paragrafı" : "paragraf";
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
  const said = $("journal-status");
  const done = [r.paragraphs ? `${r.paragraphs} paragraf` : "", r.sections ? "sayfa düzeni" : "", r.notes ? `${r.notes} dipnot paragrafı` : "", r.noteStyle ? "dipnot stili" : "", r.headingStyles ? "başlık stilleri" : "", r.textStyles ? "metin stilleri" : ""].filter(Boolean).join(", ");
  const text = `${j.name}: ${done || "biçim"} uyduruldu.${r.kept ? ` ${r.kept} paragrafta italik yazı bozulmasın diye stil değiştirilmedi, yalnız biçim uyduruldu.` : ""} Geri almak için Word'de Geri Al (Ctrl+Z).`;
  setMessage(text, "success");
  said.textContent = `${text} ${said.textContent ?? ""}`;
}

// ---------------------------------------------------------------- giriş sayfası

/** The result beside the buttons too: the pane's message line is above, out of sight while this box is used. */
function say(text: string, kind: "info" | "success" | "warning" | "error"): void {
  setMessage(text, kind);
  $("journal-front-box").append(h("p", { class: `message ${kind} j-said`, role: "status" }, text));
  for (const old of [...$("journal-front-box").querySelectorAll(".j-said")].slice(0, -1)) old.remove();
  // After the frame: closing the form and hiding the busy line move the page.
  requestAnimationFrame(() => $("journal-front-box").querySelector(".j-said")?.scrollIntoView({ block: "center" }));
}

/** A failed step is said where the user is looking. */
const told = (task: () => Promise<void>) => async (): Promise<void> => {
  try {
    await task();
  } catch (e) {
    say(e instanceof Error ? e.message : String(e), "error");
    throw e;
  }
};

/** What was typed, for this session; the author's own details are also kept on this computer. */
const typed: Fields = {};
const AUTHOR_KEY = "dergi:yazar";

async function openFront(): Promise<void> {
  const j = chosen();
  const f = j && FRONT[j.id];
  if (!j || !f) return;
  const saved = await getMeta<Fields>(AUTHOR_KEY).catch(() => undefined);
  for (const k of AUTHOR_FIELDS) if (typed[k] === undefined && typeof saved?.[k] === "string") typed[k] = saved[k];
  $("journal-front-box").replaceChildren(h("p", { class: "muted small", role: "status" }, "Belge okunuyor…"));
  const status = frontStatus(f, (await serial(() => readLayout(doc().style))).paras);
  const boxes = new Map(status.map((s) => [s.part.id, h("input", { type: "checkbox", checked: !s.present, value: s.part.id }) as HTMLInputElement]));
  const input = (k: FieldId) => h("label", {}, FIELD_LABELS[k], h("input", { type: "text", value: typed[k] ?? "", "data-front": k, autocomplete: "off", oninput: (e: Event) => { typed[k] = (e.target as HTMLInputElement).value; } }));
  $("journal-front-box").replaceChildren(
    h("p", {}, h("strong", {}, "Bilgileri doldurun, sonra en alttaki Belgeye ekle düğmesine basın."), " Buraya kadar belgeye bir şey yazılmadı."),
    h("p", { class: "small" }, f.note),
    h("div", { class: "grid" }, ...fieldsOf(f).map(input)),
    h("p", { class: "muted small" }, "Boş bıraktığınız alan belgeye köşeli parantezle yazılır. Yazar bilgileri yalnız bu bilgisayarda saklanır."),
    h("ul", { class: "plain small" }, ...status.map((s) => h("li", {}, h("label", { class: "inline" }, boxes.get(s.part.id)!, ` ${s.part.label}`, s.present ? h("span", { class: "muted" }, " (belgede var görünüyor)") : "")))),
    h("div", { class: "actions" },
      h("button", { type: "button", id: "journal-front-add", class: "primary", onclick: () => void run("Giriş sayfası ekleniyor", told(() => addFront(j, f, new Set([...boxes].filter(([, b]) => b.checked).map(([id]) => id))))) }, "Belgeye ekle"),
      h("button", { type: "button", class: "link", onclick: () => $("journal-front-box").replaceChildren() }, "Vazgeç")),
  );
}

async function addFront(j: Journal, f: FrontMatter, parts: ReadonlySet<string>): Promise<void> {
  if (!parts.size) return say("Eklenecek bölüm seçilmedi. Yukarıdaki listeden en az bir bölüm işaretleyin.", "info");
  await setMeta(AUTHOR_KEY, Object.fromEntries(AUTHOR_FIELDS.flatMap((k) => (typed[k]?.trim() ? [[k, typed[k]!.trim()]] : [])))).catch(() => undefined);
  const failed = await serial(() => insertFront(doc().style, !j.noHeadingStyles, (d) => planInsertions(f, d.paras, parts, typed), textStyleTargets(j)));
  $("journal-front-box").replaceChildren();
  say(`${j.name}: giriş sayfası eklendi. Köşeli parantezli yerleri doldurun.${failed.length ? ` Word şunları yapmadı, elle ekleyin: ${failed.join("; ")}.` : ""} Geri almak için Word'de Geri Al (Ctrl+Z).`, failed.length ? "warning" : "success");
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
  $("journal-front").onclick = () => void run("Belge okunuyor", told(openFront));
  $("journal-check").onclick = () => void run("Belge dergiye göre denetleniyor", check);
}
