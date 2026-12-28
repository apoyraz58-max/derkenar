/**
 * Kitap adları (W3.07) in the pane, on the Denetim tab: the titles of books in the author's own text,
 * compared with DİA (its articles on works and the works named in its definitions), the Şamile and
 * OpenITI catalogue in DİA's spelling, and the user's records; and the places where a title is not italic. Nothing changes by itself: the ticked ones do, when asked.
 */
import { type CatalogTitle, type TitleDoubt, type TitleIndex, type TitleRight, type TitleFinding, type TitleForm, type TitleOption, type TitleRecord, type TitleSource, buildTitles, checkTitles, recordTitles } from "../../core/eseradi.js";
import { ownTextMask } from "../../core/kavramdizini.js";
import * as word from "../word.js";
import { measure } from "../perf.js";
import { diaEntries } from "./builtin.js";
import { $, S, doc, h, run, serial, setMessage } from "./core.js";
import { citedKeys } from "./document.js";
import { openEditor } from "./editor.js";
import { goButton, ownTexts } from "./istilah.js";

const SOURCES: Record<TitleSource, string> = { dia: "DİA", samile: "Şamile", openiti: "OpenITI", atif: "atıf yaptığınız kayıt", kutuphane: "kütüphaneniz" };
const DOUBTS: Record<TitleDoubt, string> = {
  harf: "yalnız büyük-küçük harf farkı",
  soz: "kitap adı olmayabilir",
  ad: "kişi adı olabilir",
  ayrinti: "ayın, hemze ya da çeviri yazı farkı",
  kaynakca: "yazımınız kendi kaydınızla aynı; değiştirirseniz kaydı da düzeltin",
  kisa: "tam adı yazmak isterseniz",
  tirnak: "tırnak içinde",
};
const optionText = (o: TitleOption) => `${o.text} (${[SOURCES[o.source] + (o.full ? ", tam ad" : ""), o.author, o.suffix ? "eki denetleyin" : "", o.form === "yazili" ? "çeviri yazılı" : o.form ? "çeviri yazısız" : ""].filter(Boolean).join("; ")})`;

let catalog: Promise<CatalogTitle[]> | null = null;
/** The catalogue's titles; a failed load is tried again next time. */
const loadCatalog = () => (catalog ??= fetch("istilah/eserler.json")
  .then(async (r) => { if (!r.ok) throw new Error(String(r.status)); return ((await r.json()) as { entries: CatalogTitle[] }).entries; })
  .catch((e: unknown) => { catalog = null; throw e; }));

const PREFER = "derkenar.kitapAdiEsas";
const preferred = (): "dia" | "samile" => { try { return localStorage.getItem(PREFER) === "samile" ? "samile" : "dia"; } catch { return "dia"; } };

const BOOKS = new Set(["book", "manuscript"]);

/** The books of the library and those cited in this document (also the ones known only to the document). */
function records(): TitleRecord[] {
  const cited = citedKeys();
  const all = new Map([...Object.entries(doc().items), ...S.items.map((i) => [i.key, i] as const)]);
  return [...all].filter(([key, i]) => BOOKS.has(i.itemType) && i.fields.title && (cited.has(key) || S.byKey.has(key)))
    .map(([key, i]) => ({ key, title: i.fields.title!, cited: cited.has(key), ...(i.fields.shortTitle ? { short: i.fields.shortTitle } : {}) }));
}

async function keep(key: string): Promise<void> {
  const d = doc();
  d.titlesKept = [...new Set([...(d.titlesKept ?? []), key])];
  await serial(() => word.saveState(d));
}

/** What the last check looked at: the selected text, or undefined for the whole document. */
let selection: string | undefined;
const again = () => check(selection === undefined ? "document" : "selection");
/** After a change: the whole document is read again; a selection may be gone, so only its result is cleared. */
async function changed(): Promise<void> {
  if (selection === undefined) return check();
  $("titles-out").replaceChildren();
  $("titles-summary").textContent = "";
}
const go = (text: string) => (selection === undefined ? [" ", goButton(text), " · "] : [" "]);

interface Row {
  key: string;
  tick: HTMLInputElement;
  item: HTMLElement;
}

/** A list with ticks and one button that applies the ticked ones. */
function group(title: string, note: string, id: string, label: string, rows: Row[], apply: (on: Set<Row>) => Promise<void>): HTMLElement {
  const button = h("button", { type: "button", id, class: "primary", onclick: () => void run("Kitap adları değiştiriliyor", () => apply(new Set(rows.filter((r) => r.tick.checked)))) }, label);
  const count = () => {
    const n = rows.filter((r) => r.tick.checked).length;
    button.textContent = `${label} (${n})`;
    button.toggleAttribute("disabled", !n);
  };
  const all = (on: boolean) => () => (rows.forEach((r) => (r.tick.checked = on)), count());
  for (const r of rows) r.tick.onchange = count;
  count();
  return h("section", {},
    h("h3", {}, title), h("p", { class: "small muted" }, note),
    h("ul", { class: "t-fix-list small" }, ...rows.map((r) => r.item)),
    h("div", { class: "actions" }, button, h("button", { type: "button", class: "link", onclick: all(true) }, "Tümünü işaretle"), h("button", { type: "button", class: "link", onclick: all(false) }, "İşaretleri kaldır")));
}

const keepButton = (key: string) => h("button", { type: "button", class: "link t-skip", title: "Bu kitap adı bu belgede bir daha bildirilmez", onclick: () => void run("Kaydediliyor", async () => { await keep(key); await again(); }) }, "Böyle kalsın");
const tickBox = (on: boolean, label: string) => h("input", { type: "checkbox", checked: on, "aria-label": label }) as HTMLInputElement;

function spellingGroup(findings: readonly TitleFinding[]): HTMLElement {
  const chosen = new Map<Row, () => string>();
  const rows = findings.map((f): Row => {
    const tick = tickBox(!f.doubt, f.from);
    const pick = f.options.length > 1 ? h("select", { "aria-label": `${f.from} yerine` }, ...f.options.map((o, i) => h("option", { value: String(i) }, optionText(o)))) as HTMLSelectElement : null;
    const row: Row = {
      key: f.key, tick,
      item: h("li", {}, h("label", { class: "inline" }, tick, ` ${f.from}`), " → ", pick ?? h("strong", {}, f.options[0]!.text), ` (${f.count})`,
        h("span", { class: "muted" }, [pick ? "" : ` · ${optionText(f.options[0]!).slice(f.options[0]!.text.length + 2, -1)}`, f.doubt ? ` · ${DOUBTS[f.doubt]}` : ""].join("")), ...go(f.from), keepButton(f.key)),
    };
    chosen.set(row, () => f.options[Number(pick?.value ?? 0)]!.text);
    return row;
  });
  return group("Yazılışı farklı olanlar", "Emin olunamayanlar işaretsizdir.", "titles-apply", "Seçilenleri değiştir", rows, async (on) => {
    const pairs = findings.flatMap((f, i) => (on.has(rows[i]!) ? [{ from: f.from, to: chosen.get(rows[i]!)!() }] : []));
    const n = await serial(() => word.replaceWords(pairs, selection));
    if (n === null) return setMessage(MOVED, "warning");
    await changed();
    setMessage(n ? `${n} yerde kitap adı değiştirildi. Geri almak için Word'de Geri Al (Ctrl+Z).` : "Değiştirilecek yer bulunamadı; metni yeniden denetleyin.", n ? "success" : "warning");
  });
}

const MOVED = "Belgedeki seçim değişmiş. Metni yeniden seçip bir daha denetleyin.";

function italicGroup(forms: readonly (TitleForm & { plain: number })[]): HTMLElement {
  const rows = forms.map((f): Row => {
    const tick = tickBox(!f.doubt, f.full);
    return { key: f.key, tick, item: h("li", {}, h("label", { class: "inline" }, tick, " ", h("span", {}, h("em", {}, f.surface), `${f.full.slice(f.surface.length)} (${f.plain})`)), h("span", { class: "muted" }, f.doubt ? ` · ${DOUBTS[f.doubt]}` : ""), ...go(f.full), keepButton(f.key)) };
  });
  return group("İtalik olmayanlar", "İSNAD kitap adlarını italik yazar. Ek italik yapılmaz.", "titles-italic", "Seçilenleri italik yap", rows, async (on) => {
    const done = await serial(() => word.titleItalics(forms.filter((_, i) => on.has(rows[i]!)), true, selection));
    const n = [...done.values()].reduce((a, b) => a + b, 0);
    if (!n && selection !== undefined) return setMessage(MOVED, "warning");
    await changed();
    setMessage(n ? `${n} yer italik yapıldı. Geri almak için Word'de Geri Al (Ctrl+Z).` : "İtalik yapılacak yer bulunamadı; metni yeniden denetleyin.", n ? "success" : "warning");
  });
}

/** The names of the selected text that are written right: what they were compared with, and their other form, one click away. */
function rightGroup(right: readonly TitleRight[]): HTMLElement {
  return h("section", { id: "titles-right" }, h("h3", {}, "Yazılışı uygun olanlar"),
    h("ul", { class: "small" }, ...right.map((r) => h("li", {}, h("strong", {}, r.from), h("span", { class: "muted" }, ` · ölçü: ${SOURCES[r.source]}`),
      ...r.others.flatMap((o) => [h("br"), `${optionText(o)} `, h("button", { type: "button", class: "link", onclick: () => void run("Kitap adı değiştiriliyor", async () => {
        const n = await serial(() => word.replaceWords([{ from: r.from, to: o.text }], selection));
        if (!n) return setMessage(MOVED, "warning");
        await changed();
        setMessage(`${n} yerde kitap adı değiştirildi. Geri almak için Word'de Geri Al (Ctrl+Z).`, "success");
      }) }, "Bunu yaz")])))));
}

let built: { key: string; dia: unknown; works: unknown; index: TitleIndex } | null = null;
/** The index of names is built once (about a second) and again only when what it is made of changes. */
function titleIndex(dia: Parameters<typeof buildTitles>[0], recs: TitleRecord[], works: CatalogTitle[]): TitleIndex {
  const key = JSON.stringify(recs);
  if (!built || built.key !== key || built.dia !== dia || built.works !== works) built = { key, dia, works, index: buildTitles(dia, recs, works) };
  return built.index;
}

let followTimer = 0;
let checking = false;
/**
 * Word opens no add-in menu on a footnote, so once a selection has been checked the next one is checked
 * by itself while Kitap adları is open. The result of a whole-document check is never replaced this way.
 */
export function followTitleSelection(): void {
  const box = $<HTMLDetailsElement>("titles-box");
  if (selection === undefined || !box.open || !box.offsetParent) return;
  window.clearTimeout(followTimer);
  followTimer = window.setTimeout(() => {
    if (checking) return followTitleSelection();
    void (async () => {
      const s = await serial(() => word.selectedText());
      if (selection === undefined || s === selection || s.trim().length < 3 || s.length > 300) return;
      await check("selection");
    })().catch((e: unknown) => console.warn("seçim izlenemedi", e));
  }, 400);
}

/** "auto" (the context menu, the ribbon): the selected text when there is one, a footnote's too; else the whole document. */
async function check(scope: "document" | "selection" | "auto" = "document"): Promise<void> {
  checking = true;
  try {
    await checkNow(scope);
  } finally {
    checking = false;
  }
}

async function checkNow(scope: "document" | "selection" | "auto"): Promise<void> {
  const summary = $("titles-summary");
  const out = $("titles-out");
  summary.textContent = "Kitap adları denetleniyor…";
  out.replaceChildren();
  const s = scope === "document" ? "" : await serial(() => word.selectedText());
  if (scope === "selection" && s.trim().length < 2) {
    summary.textContent = "Belgede seçili metin yok. Kitap adını ya da bir bölümü, dipnotta da olur, seçip yeniden deneyin.";
    return;
  }
  selection = s.trim().length > 1 ? s : undefined;
  const checked = selection;
  const recs = records();
  // Without DİA (offline, first use) the user's own records are still compared.
  const [dia, works, text] = await Promise.all([diaEntries().catch(() => []), loadCatalog().catch(() => []), checked ?? serial(() => word.documentText())]);
  const kept = doc().titlesKept ?? [];
  const { report, books } = await measure("kitap adları", async () => {
    const t = titleIndex(dia, recs, works);
    return { report: checkTitles(ownTextMask(ownTexts())(text), t, kept, preferred(), checked !== undefined && checked.trim().split(/\s+/).length <= 14), books: checked === undefined ? recordTitles(recs, t) : [] };
  }, (r) => ({ bulgu: r.report.findings.length, binKarakter: Math.round(text.length / 1000) }));
  let forms: (TitleForm & { plain: number })[] = [];
  let asked = true;
  try {
    const plain = await measure("kitap adları: italik", () => serial(() => word.titleItalics(report.forms, false, checked)), (r) => ({ ad: r.size }));
    forms = report.forms.map((f) => ({ ...f, plain: plain.get(f.full) ?? 0 })).filter((f) => f.plain > 0);
  } catch (e) {
    asked = false;
    console.warn("italik okunamadı", e);
  }
  const where = checked === undefined ? "Metinde" : "Seçili metinde";
  summary.textContent = (report.places
    ? `${where} ${report.works} kitabın adı ${report.places} yerde geçiyor: ${report.findings.length ? `${report.findings.length} yazılış farklı` : "yazılışlar uygun"}${asked ? `, ${forms.length ? `${forms.reduce((n, f) => n + f.plain, 0)} yer italik değil` : "hepsi italik ya da denetim dışı"}` : "; italik denetimi bu Word'de yapılamadı"}.`
    : `${where} tanınan bir kitap adı bulunamadı. DİA'da, Şamile kataloğunda ya da kütüphanenizde bulunan kitaplar tanınır.`) +
    (dia.length && works.length ? "" : ` ${[dia.length ? "" : "DİA", works.length ? "" : "Şamile"].filter(Boolean).join(" ve ")} verisi yüklenemedi; denetim eksiktir.`);
  out.append(
    ...(report.findings.length ? [spellingGroup(report.findings)] : []),
    ...(forms.length ? [italicGroup(forms)] : []),
    ...(checked !== undefined && report.right.length ? [rightGroup(report.right)] : []),
    ...(books.length ? [h("section", {},
      h("h3", {}, "Kaydın adı DİA'dan farklı"),
      h("p", { class: "small muted" }, "Atıfta kitabın kapağındaki ad esastır; bu yüzden kayıtlar değiştirilmez. Yazım hatasıysa kaydı düzeltin."),
      h("ul", { class: "small", id: "titles-records" }, ...books.map((b) => h("li", {}, b.title, " · DİA: ", h("strong", {}, b.dia), ...(S.byKey.has(b.key) ? [" ", h("button", { type: "button", class: "link", onclick: () => openEditor(b.key) }, "Kaydı aç")] : [])))))] : []),
    ...(kept.length ? [h("p", { class: "small" }, `${kept.length} kitap adı bu belgede olduğu gibi bırakıldı. `, h("button", { type: "button", id: "titles-reset", class: "link", onclick: () => void run("Kaydediliyor", async () => { const d = doc(); delete d.titlesKept; await serial(() => word.saveState(d)); await again(); }) }, "Hepsini yeniden denetle"))] : []));
}

/** The context menu's and the ribbon's Kitap adlarını denetle. */
export async function checkTitlesFromMenu(): Promise<void> {
  $<HTMLDetailsElement>("titles-box").open = true;
  $("titles-box").scrollIntoView({ block: "start" });
  await run("Kitap adları denetleniyor", () => check("auto"));
}

export function wireEserAdi(): void {
  const prefer = $<HTMLSelectElement>("titles-prefer");
  prefer.value = preferred();
  prefer.onchange = () => { try { localStorage.setItem(PREFER, prefer.value); } catch { /* kept for this window only */ } };
  $("titles-run").onclick = () => void run("Kitap adları denetleniyor", () => check());
  $("titles-run-selection").onclick = () => void run("Kitap adları denetleniyor", () => check("selection"));
}
