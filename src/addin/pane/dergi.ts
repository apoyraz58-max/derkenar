/**
 * Dergi şablonuna uydurma (W6.02) in the pane, on the Belge tab: the user chooses a journal, sees
 * what differs from its rules, unticks what should stay and applies the rest. Nothing is changed
 * before that; lengths and missing parts are only reported.
 */
import { JOURNALS, type Journal, journalById } from "../../core/dergiler.js";
import { type Difference, type Group, GROUP_TITLES, type Plan, layoutBase, planFor, textStyleTargets, withoutEarlier } from "../../core/dergiprofil.js";
import { AUTHOR_FIELDS, FIELD_LABELS, FRONT, type FieldId, type Fields, type FrontMatter, fieldsOf, fillPageLines, frontStatus, planInsertions } from "../../core/dergigiris.js";
import { applyLayout, insertFront, inspectFront, readLayout, removeFront } from "../dergi-word.js";
import { type BuiltinTemplate, TEMPLATES } from "../../core/dergisablonlar.js";
import { type Fitted, fitToTemplate } from "../dergisablon.js";
import { getMeta, setMeta } from "../store.js";
import { supports } from "../yapi.js";
import { documentFile } from "./vefeyat-import.js";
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
  void renderTemplate();
  $("journal-about").replaceChildren(...(j ? [
    h("p", { class: "small" }, j.publisher ? `${j.publisher}. ` : "", "Kaynak: ", h("a", { href: j.url, target: "_blank", rel: "noopener noreferrer" }, "derginin yazım kuralları"),
      j.sources.includes("şablon") ? " ve Word şablonu" : "", `; ${day(j.checked)} tarihinde okundu.${j.indexes ? ` Dizin: ${j.indexes.join(", ")}.` : ""} Göndermeden önce sayfanın değişmediğine bakın.`),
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
      onclick: () => void run("Dergiye uyduruluyor", () => apply(j, new Set(groups.filter((g) => boxes.get(g)!.checked)), new Set(groups.filter((g) => !boxes.get(g)!.checked)))),
    }, "Seçilenleri uydur")) : "",
    plan.findings.length ? h("ul", { class: "check-list j-findings" }, ...plan.findings.map((f) => h("li", {}, h("div", { class: `issue ${f.level}` }, f.text)))) : "",
  );
  $("journal-status").textContent = groups.length ? "Biçim farkları aşağıda. Uygulamadan önce belgenin bir kopyasını saklayın." : "Künye'nin denetlediği biçim kurallarında fark yok.";
}

/** The journal's rules; what the journal applied before it had set and this one leaves open goes back to the text's own. */
const ruled = (j: Journal): Journal => withoutEarlier(j, (g) => journalById(doc().layout?.on[g] ?? ""), doc().layout?.base);

async function check(): Promise<void> {
  const j = chosen();
  if (!j) return;
  $("journal-status").textContent = "Belge okunuyor…";
  const info = await serial(() => readLayout(doc().style));
  renderPlan(j, await measure("dergi şablonu denetimi", async () => planFor(ruled(j), info), (p) => ({ paragraf: info.paras.length, fark: p.differences.length })));
}

/** `left`: parts the user left as they are; the others have this journal's layout afterwards, changed now or right before. */
async function apply(j: Journal, groups: ReadonlySet<Group>, left: ReadonlySet<Group>): Promise<void> {
  if (!groups.size) return setMessage("Uydurulacak bir şey seçilmedi.", "info");
  // The style first: it rewrites the citations and the bibliography, which are then laid out.
  if (groups.has("atif") && j.styles.length && !j.styles.includes(doc().style)) await changeStyle(j.styles[0]!);
  const rules = ruled(j);
  let base = doc().layout?.base;
  const r = await serial(() => applyLayout(doc().style, groups, (d) => {
    base ??= layoutBase(d); // the first call sees the text before anything is written
    return planFor(rules, d);
  }));
  const d = doc();
  d.layout = { base: base!, on: { ...d.layout?.on, ...Object.fromEntries(ORDER.filter((g) => !left.has(g)).map((g) => [g, j.id])) } };
  await serial(() => word.saveState(d));
  await check();
  const said = $("journal-status");
  const done = [r.paragraphs ? `${r.paragraphs} paragraf` : "", r.sections ? "sayfa düzeni" : "", r.notes ? `${r.notes} dipnot paragrafı` : "", r.noteStyle ? "dipnot stili" : "", r.headingStyles ? "başlık stilleri" : "", r.textStyles ? "metin stilleri" : ""].filter(Boolean).join(", ");
  const text = `${j.name}: ${done || "biçim"} uyduruldu.${r.kept ? ` ${r.kept} paragrafta italik yazı bozulmasın diye stil değiştirilmedi, yalnız biçim uyduruldu.` : ""} Geri almak için Word'de Geri Al (Ctrl+Z).`;
  setMessage(text, "success");
  said.textContent = `${text} ${said.textContent ?? ""}`;
}

// ---------------------------------------------------------------- şablonun kendisi

/** A template of the user's own (kept on this computer only) or one that came with Künye. */
interface Template {
  readonly name: string;
  readonly date: string;
  readonly bytes: Uint8Array;
  readonly hash?: string;
}
const OWN = "kendi";
const templateKey = (id: string) => `dergi:sablon:${id}`;
/** The template last used for a journal: a file name of the built-in list, or OWN. */
const choiceKey = (id: string) => `dergi:sablon-secim:${id}`;
const builtins = (id: string): readonly BuiltinTemplate[] => TEMPLATES[id] ?? [];
const which = () => $<HTMLSelectElement>("journal-template-which");
const MAX_TEMPLATE = 30 * 1024 * 1024;
let ready: string | null = null;

const XML = {
  parse(text: string): Document {
    const d = new DOMParser().parseFromString(text, "application/xml");
    if (d.getElementsByTagName("parsererror").length) throw new Error("Dosyanın bir bölümü okunamadı; Word'de açıp yeniden kaydedin ve bir daha deneyin.");
    return d;
  },
  serialize: (d: Document) => new XMLSerializer().serializeToString(d),
};

/** The template that came with Künye: fetched on first use, then kept for work without a connection. */
async function builtinTemplate(t: BuiltinTemplate): Promise<Template> {
  const key = `dergi:hazir:${t.file}`;
  const kept = await getMeta<Template>(key).catch(() => undefined);
  if (kept?.hash === t.hash) return kept;
  let bytes: Uint8Array | null = null;
  try {
    const r = await fetch(`dergi-sablon/${t.file}?v=${t.hash}`);
    if (r.ok) bytes = new Uint8Array(await r.arrayBuffer());
  } catch { /* no connection */ }
  if (bytes?.[0] === 0x50 && bytes[1] === 0x4b) {
    const fresh: Template = { name: t.file, date: t.date, hash: t.hash, bytes };
    await setMeta(key, fresh).catch(() => undefined);
    return fresh;
  }
  if (kept) return kept;
  throw new Error("Derginin şablonu indirilemedi. İnternet bağlantınızı denetleyip yeniden deneyin; bir kez indikten sonra bağlantı gerekmez.");
}

async function renderTemplate(): Promise<void> {
  const j = chosen();
  $("journal-template").hidden = $("journal-inline").hidden = !j;
  $("journal-template-result").replaceChildren();
  $<HTMLInputElement>("journal-template-pick").value = "";
  if (ready) (URL.revokeObjectURL(ready), (ready = null));
  if (!j) return;
  const list = builtins(j.id);
  const [own, last] = await Promise.all([getMeta<Template>(templateKey(j.id)), getMeta<string>(choiceKey(j.id))].map((p) => p.catch(() => undefined))) as [Template | undefined, string | undefined];
  if (chosen()?.id !== j.id) return;
  which().replaceChildren(
    ...list.map((t) => h("option", { value: t.file }, t.label ?? "Künye'deki şablon")),
    h("option", { value: OWN }, own ? `Kendi şablonum: ${own.name}` : "Kendi şablonumu ekleyeceğim…"));
  which().value = last === OWN || list.some((t) => t.file === last) ? last! : list[0]?.file ?? OWN;
  $("journal-template-choice").hidden = !list.length;
  arrange(Boolean(list.length || own));
  showChoice(j, own);
}

/** With a template at hand it comes first; without one, editing the open document does. */
function arrange(template: boolean): void {
  const box = $<HTMLDetailsElement>("journal-template");
  const inline = $("journal-inline");
  if (template) inline.before(box); else inline.after(box);
  box.open = template;
  $("journal-template-title").textContent = template ? "Şablonun kendisine yerleştir" : "Elinizde derginin şablonu varsa ekleyin";
  $("journal-check").classList.toggle("primary", !template);
  $("journal-inline-about").textContent = `${template ? "Şablona geçmeden yalnız biçimi düzeltmek isterseniz: " : "Bu derginin Word şablonu Künye'de yok; yazım kuralları metninizin kendisine uygulanır: "}kenar boşluğu, yazı tipi, satır aralığı, başlıklar, öz, kaynakça ve dipnotlar. Önce farklar gösterilir, yalnız işaretledikleriniz değişir. Kapağa, tablolara, blok alıntılara, listelere ve ortalanmış satırlara dokunulmaz.`;
}

/** What is said about the chosen template; a file is asked for only when it is the user's own. */
function showChoice(j: Journal, own: Template | undefined): void {
  const t = builtins(j.id).find((x) => x.file === which().value);
  const page = (text: string) => h("a", { href: j.url, target: "_blank", rel: "noopener noreferrer" }, text);
  $("journal-template-own").hidden = Boolean(t);
  $("journal-template-fit").toggleAttribute("disabled", !t && !own);
  $("journal-template-file").replaceChildren(...(t
    ? ["Şablon ", page("derginin sayfasından"), ` ${day(t.date)} tarihinde alındı${t.note ? `. ${t.note}` : ""}. Dergi yenilediyse listeden kendi şablonunuzu ekleyin.`]
    : own
      ? [h("strong", {}, "Kayıtlı şablon: "), `${own.name} (${day(own.date)}). Yenisini seçerseniz onun yerine geçer.`]
      : [page("Derginin sayfasından"), " makale şablonunu bir kez indirin, sonra aşağıdan seçin. Künye onu bu bilgisayarda saklar; bir daha sormaz."]));
}

async function chooseTemplate(): Promise<void> {
  const j = chosen();
  if (!j) return;
  $("journal-template-result").replaceChildren();
  const own = await getMeta<Template>(templateKey(j.id)).catch(() => undefined);
  if (chosen()?.id !== j.id) return;
  showChoice(j, own);
  await setMeta(choiceKey(j.id), which().value);
}

async function pickTemplate(): Promise<void> {
  const j = chosen();
  const f = $<HTMLInputElement>("journal-template-pick").files?.[0];
  if (!j || !f) return;
  if (f.size > MAX_TEMPLATE) throw new Error("Bu dosya bir makale şablonu için çok büyük (30 MB üstü).");
  const bytes = new Uint8Array(await f.arrayBuffer());
  await setMeta(templateKey(j.id), { name: f.name, date: new Date().toISOString().slice(0, 10), bytes } satisfies Template);
  await setMeta(choiceKey(j.id), OWN);
  await renderTemplate();
  await fit();
}

const base64 = (bytes: Uint8Array): Promise<string> => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(String(r.result).split(",")[1]!);
  r.onerror = () => reject(r.error);
  r.readAsDataURL(new Blob([bytes.slice()]));
});

async function openFitted(bytes: Uint8Array): Promise<void> {
  const data = await base64(bytes);
  try {
    await Word.run(async (context) => {
      context.application.createDocument(data).open();
      await context.sync();
    });
    setMessage("Şablona yerleştirilmiş makale yeni pencerede açıldı. Farklı Kaydet ile adını verip kaydedin.", "success");
  } catch (e) {
    console.error(e);
    setMessage("Word yeni belgeyi kendisi açamadı. Yanındaki bağlantıdan dosyayı indirip açın.", "warning");
  }
}

async function fit(): Promise<void> {
  const j = chosen();
  const box = $("journal-template-result");
  try {
    if (!j) return;
    const built = builtins(j.id).find((t) => t.file === which().value);
    if (built) box.replaceChildren(h("p", { class: "muted small", role: "status" }, "Şablon açılıyor…"));
    const template = built ? await builtinTemplate(built) : await getMeta<Template>(templateKey(j.id));
    if (!template) return;
    box.replaceChildren(h("p", { class: "muted small", role: "status" }, "Makale okunuyor…"));
    const article = await serial(documentFile);
    if (!article) throw new Error("Word açık belgeyi veremedi. Belgeyi kaydedip yeniden deneyin.");
    box.replaceChildren(h("p", { class: "muted small", role: "status" }, "Şablona yerleştiriliyor…"));
    await new Promise((r) => setTimeout(r));
    const r = await measure("şablona yerleştirme", async () => fitToTemplate(article, template.bytes, XML, j), (x) => ({ bayt: x.bytes.length }));
    if (chosen()?.id === j.id) renderFitted(j, r);
  } catch (e) {
    box.replaceChildren(h("p", { class: "message error", role: "alert" }, e instanceof Error ? e.message : String(e)));
    throw e;
  }
}

function renderFitted(j: Journal, r: Fitted): void {
  const bad = r.checks.filter((c) => !c.ok).length;
  ready = URL.createObjectURL(new Blob([r.bytes.slice()], { type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document" }));
  const link = h("a", { href: ready, download: `${j.name.replace(/[^\p{L}\p{N}]+/gu, "-")}-makale.docx` }, "Dosyayı indir (.docx)");
  $("journal-template-result").replaceChildren(
    h("p", { class: `message ${bad ? "warning" : "success"}`, role: "status" }, bad ? `Belge hazır; ${bad} noktaya bakın. Hazırlanan dosya şablonla karşılaştırıldı:` : "Belge hazır. Hazırlanan dosya yeniden okunup şablonla karşılaştırıldı; hepsi uyuyor:"),
    h("ul", { class: "plain small j-checks" }, ...r.checks.map((c) => h("li", {}, c.ok ? "✓ " : "⚠ ", h("strong", {}, c.label), `: ${c.detail}`))),
    h("p", { class: "small" }, h("strong", {}, "Size kalanlar")),
    h("ul", { class: "small j-todo" }, ...r.todo.map((t) => h("li", {}, t))),
    h("div", { class: "actions" },
      supports("1.3") ? h("button", { type: "button", id: "journal-template-open", class: "primary", onclick: () => void run("Yeni belge açılıyor", () => openFitted(r.bytes)) }, "Yeni belge olarak aç") : "", link),
  );
  setMessage(`${j.name}: makaleniz şablona yerleştirildi. Açık olan belgeniz değişmedi.`, bad ? "warning" : "success");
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
  const boxes = new Map(status.map((s) => [s.part.id, h("input", { type: "checkbox", checked: !s.present && !s.part.later, value: s.part.id }) as HTMLInputElement]));
  const pageBox = f.pageLines?.length ? h("input", { type: "checkbox", checked: true, value: "ust-yazi" }) as HTMLInputElement : null;
  const input = (k: FieldId) => h("label", {}, FIELD_LABELS[k], h("input", { type: "text", value: typed[k] ?? "", "data-front": k, autocomplete: "off", oninput: (e: Event) => { typed[k] = (e.target as HTMLInputElement).value; } }));
  $("journal-front-box").replaceChildren(
    h("p", {}, h("strong", {}, "Bilgileri doldurun, sonra en alttaki Belgeye ekle düğmesine basın."), " Buraya kadar belgeye bir şey yazılmadı."),
    h("p", { class: "small" }, f.note),
    h("div", { class: "grid" }, ...fieldsOf(f).map(input)),
    h("p", { class: "muted small" }, "Boş bıraktığınız alan belgeye köşeli parantezle yazılır. Yazar bilgileri yalnız bu bilgisayarda saklanır."),
    h("ul", { class: "plain small" }, ...status.map((s) => h("li", {}, h("label", { class: "inline" }, boxes.get(s.part.id)!, ` ${s.part.label}`, s.present ? h("span", { class: "muted" }, " (belgede var görünüyor)") : ""))),
      pageBox ? h("li", {}, h("label", { class: "inline" }, pageBox, " Üst ve alt yazılar", h("span", { class: "muted" }, " (belgede olan üst yazıya dokunulmaz)"))) : ""),
    h("div", { class: "actions" },
      h("button", { type: "button", id: "journal-front-add", class: "primary", onclick: () => void run("Giriş sayfası ekleniyor", told(() => addFront(j, f, new Set([...boxes].filter(([, b]) => b.checked).map(([id]) => id)), Boolean(pageBox?.checked)))) }, "Belgeye ekle"),
      h("button", { type: "button", class: "link", onclick: () => $("journal-front-box").replaceChildren() }, "Vazgeç")),
  );
}

async function addFront(j: Journal, f: FrontMatter, parts: ReadonlySet<string>, pageLines: boolean): Promise<void> {
  if (!parts.size && !pageLines) return say("Eklenecek bölüm seçilmedi. Yukarıdaki listeden en az bir bölüm işaretleyin.", "info");
  await setMeta(AUTHOR_KEY, Object.fromEntries(AUTHOR_FIELDS.flatMap((k) => (typed[k]?.trim() ? [[k, typed[k]!.trim()]] : [])))).catch(() => undefined);
  const r = await serial(() => insertFront(doc().style, !j.noHeadingStyles, (d) => planInsertions(f, d.paras, parts, typed), textStyleTargets(j), pageLines ? fillPageLines(f, typed) : []));
  const { failed } = r;
  const d = doc();
  const old = d.front?.journal === j.id ? d.front : undefined;
  if (r.blocks.length || r.pageLines.length) d.front = { journal: j.id, blocks: [...(old?.blocks ?? []), ...r.blocks], pageLines: [...(old?.pageLines ?? []), ...r.pageLines] };
  await serial(() => word.saveState(d));
  $("journal-front-box").replaceChildren();
  say(`${j.name}: giriş sayfası eklendi. Köşeli parantezli yerleri doldurun.${failed.length ? ` Word şunları yapmadı, elle ekleyin: ${failed.join("; ")}.` : ""}${r.kept.length ? ` Dokunulmayan: ${r.kept.join("; ")}.` : ""} Geri almak için Word'de Geri Al (Ctrl+Z).`, failed.length ? "warning" : "success");
}

/** Another journal is chosen: the front matter Künye wrote for the earlier one goes, the user's own words only if they say so. */
async function replaceFront(): Promise<void> {
  const front = doc().front;
  const j = chosen();
  if (!front || !j || front.journal === j.id) return;
  const name = journalById(front.journal)?.name ?? "önceki dergi";
  const forget = async () => {
    const d = doc();
    delete d.front;
    await serial(() => word.saveState(d));
  };
  const take = async (keepOwn: boolean) => {
    const r = await serial(() => removeFront(front, keepOwn));
    await forget();
    $("journal-front-box").replaceChildren();
    say(`${name} için eklenen giriş sayfası kaldırıldı.${r.kept ? " Sizin yazdıklarınız belgede bırakıldı." : ""} ${j.name} için "Giriş sayfasını ekle"ye basın. Geri almak için Word'de Geri Al (Ctrl+Z).`, "success");
  };
  const { found, own } = await serial(() => inspectFront(front));
  if (!found) return forget();
  if (!own.length) return take(false);
  const short = (t: string) => (t.length > 80 ? `${t.slice(0, 80)}…` : t);
  $("journal-front-box").replaceChildren(
    h("p", {}, h("strong", {}, `${name} için eklenen giriş sayfası belgede duruyor.`), " İçinde sizin yazdığınız ya da değiştirdiğiniz yerler var:"),
    h("ul", { class: "small" }, ...own.slice(0, 5).map((t) => h("li", {}, short(t))), own.length > 5 ? h("li", {}, `ve ${own.length - 5} yer daha`) : ""),
    h("div", { class: "actions" },
      h("button", { type: "button", id: "journal-front-keep", class: "primary", onclick: () => void run("Eski giriş sayfası kaldırılıyor", told(() => take(true))) }, "Yazdıklarımı bırak, kalanını kaldır"),
      h("button", { type: "button", id: "journal-front-all", onclick: () => void run("Eski giriş sayfası kaldırılıyor", told(() => take(false))) }, "Hepsini kaldır"),
      h("button", { type: "button", class: "link", onclick: () => $("journal-front-box").replaceChildren() }, "Dokunma")),
  );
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
    await told(replaceFront)();
  });
  which().onchange = () => void run("Şablon seçiliyor", chooseTemplate);
  $("journal-template-pick").onchange = () => void run("Şablona yerleştiriliyor", pickTemplate);
  $("journal-template-fit").onclick = () => void run("Şablona yerleştiriliyor", fit);
  $("journal-front").onclick = () => void run("Belge okunuyor", told(openFront));
  $("journal-check").onclick = () => void run("Belge dergiye göre denetleniyor", check);
}
