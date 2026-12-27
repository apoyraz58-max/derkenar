/**
 * Kitap adları (W3.07) in the pane, on the Denetim tab: the titles of books in the author's own text,
 * compared with the records cited in the document, the library and DİA's articles on works, and the
 * places where a title is not italic. Nothing changes by itself: the ticked ones do, when asked.
 */
import { type TitleDoubt, type TitleFinding, type TitleForm, type TitleRecord, type TitleSource, buildTitles, checkTitles, recordTitles } from "../../core/eseradi.js";
import { ownTextMask } from "../../core/kavramdizini.js";
import * as word from "../word.js";
import { measure } from "../perf.js";
import { diaEntries } from "./builtin.js";
import { $, S, doc, h, run, serial, setMessage } from "./core.js";
import { citedKeys } from "./document.js";
import { openEditor } from "./editor.js";
import { goButton, ownTexts } from "./istilah.js";

const SOURCES: Record<TitleSource, string> = { atif: "atıf yaptığınız kayıt", kutuphane: "kütüphaneniz", dia: "DİA" };
const DOUBTS: Record<TitleDoubt, string> = {
  soz: "kitap adı olmayabilir",
  ad: "kişi adı olabilir",
  ayrinti: "ayın, hemze ya da çeviri yazı farkı",
  kaynakca: "yazımınız DİA'ya ya da kütüphanenize uyuyor, atıf yaptığınız kayıttan farklı",
  tirnak: "tırnak içinde",
};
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

const keepButton = (key: string) => h("button", { type: "button", class: "link t-skip", title: "Bu kitap adı bu belgede bir daha bildirilmez", onclick: () => void run("Kaydediliyor", async () => { await keep(key); await check(); }) }, "Böyle kalsın");
const tickBox = (on: boolean, label: string) => h("input", { type: "checkbox", checked: on, "aria-label": label }) as HTMLInputElement;

function spellingGroup(findings: readonly TitleFinding[]): HTMLElement {
  const chosen = new Map<Row, () => string>();
  const rows = findings.map((f): Row => {
    const tick = tickBox(!f.doubt, f.from);
    const pick = f.options.length > 1 ? h("select", { "aria-label": `${f.from} yerine` }, ...f.options.map((o, i) => h("option", { value: String(i) }, `${o.text} (${SOURCES[o.source]})`))) as HTMLSelectElement : null;
    const row: Row = {
      key: f.key, tick,
      item: h("li", {}, h("label", { class: "inline" }, tick, ` ${f.from}`), " → ", pick ?? h("strong", {}, f.options[0]!.text), ` (${f.count})`,
        h("span", { class: "muted" }, [pick ? "" : ` · ${SOURCES[f.options[0]!.source]}`, f.doubt ? ` · ${DOUBTS[f.doubt]}` : ""].join("")), " ", goButton(f.from), " · ", keepButton(f.key)),
    };
    chosen.set(row, () => f.options[Number(pick?.value ?? 0)]!.text);
    return row;
  });
  return group("Yazılışı farklı olanlar", "Emin olunamayanlar işaretsizdir.", "titles-apply", "Seçilenleri değiştir", rows, async (on) => {
    const pairs = findings.flatMap((f, i) => (on.has(rows[i]!) ? [{ from: f.from, to: chosen.get(rows[i]!)!() }] : []));
    const n = await serial(() => word.replaceWords(pairs));
    await check();
    setMessage(n ? `${n} yerde kitap adı değiştirildi. Geri almak için Word'de Geri Al (Ctrl+Z).` : "Değiştirilecek yer bulunamadı; metni yeniden denetleyin.", n ? "success" : "warning");
  });
}

function italicGroup(forms: readonly (TitleForm & { plain: number })[]): HTMLElement {
  const rows = forms.map((f): Row => {
    const tick = tickBox(!f.doubt, f.full);
    return { key: f.key, tick, item: h("li", {}, h("label", { class: "inline" }, tick, " ", h("span", {}, h("em", {}, f.surface), `${f.full.slice(f.surface.length)} (${f.plain})`)), h("span", { class: "muted" }, f.doubt ? ` · ${DOUBTS[f.doubt]}` : ""), " ", goButton(f.full), " · ", keepButton(f.key)) };
  });
  return group("İtalik olmayanlar", "İSNAD kitap adlarını italik yazar. Ek italik yapılmaz.", "titles-italic", "Seçilenleri italik yap", rows, async (on) => {
    const done = await serial(() => word.titleItalics(forms.filter((_, i) => on.has(rows[i]!)), true));
    const n = [...done.values()].reduce((a, b) => a + b, 0);
    await check();
    setMessage(n ? `${n} yer italik yapıldı. Geri almak için Word'de Geri Al (Ctrl+Z).` : "İtalik yapılacak yer bulunamadı; metni yeniden denetleyin.", n ? "success" : "warning");
  });
}

async function check(): Promise<void> {
  const summary = $("titles-summary");
  const out = $("titles-out");
  summary.textContent = "Kitap adları denetleniyor…";
  out.replaceChildren();
  const recs = records();
  // Without DİA (offline, first use) the user's own records are still compared.
  const [dia, text] = await Promise.all([diaEntries().catch(() => []), serial(() => word.documentText())]);
  const kept = doc().titlesKept ?? [];
  const { report, books } = await measure("kitap adları", async () => {
    const t = buildTitles(dia, recs);
    return { report: checkTitles(ownTextMask(ownTexts())(text), t, kept), books: recordTitles(recs, t) };
  }, (r) => ({ bulgu: r.report.findings.length, binKarakter: Math.round(text.length / 1000) }));
  let forms: (TitleForm & { plain: number })[] = [];
  let asked = true;
  try {
    const plain = await measure("kitap adları: italik", () => serial(() => word.titleItalics(report.forms)), (r) => ({ ad: r.size }));
    forms = report.forms.map((f) => ({ ...f, plain: plain.get(f.full) ?? 0 })).filter((f) => f.plain > 0);
  } catch (e) {
    asked = false;
    console.warn("italik okunamadı", e);
  }
  summary.textContent = (report.places
    ? `Metinde ${report.works} kitabın adı ${report.places} yerde geçiyor: ${report.findings.length ? `${report.findings.length} yazılış farklı` : "yazılışlar uygun"}${asked ? `, ${forms.length ? `${forms.reduce((n, f) => n + f.plain, 0)} yer italik değil` : "hepsi italik ya da denetim dışı"}` : "; italik denetimi bu Word'de yapılamadı"}.`
    : "Metinde tanınan bir kitap adı bulunamadı. Yalnız kaynaklarınızdaki ve DİA'da maddesi olan kitaplar tanınır.") +
    (dia.length ? "" : " DİA verisi yüklenemedi; yalnız kendi kayıtlarınızla karşılaştırıldı.");
  out.append(
    ...(report.findings.length ? [spellingGroup(report.findings)] : []),
    ...(forms.length ? [italicGroup(forms)] : []),
    ...(books.length ? [h("section", {},
      h("h3", {}, "Kaydın adı DİA'dan farklı"),
      h("p", { class: "small muted" }, "Atıfta kitabın kapağındaki ad esastır; bu yüzden kayıtlar değiştirilmez. Yazım hatasıysa kaydı düzeltin."),
      h("ul", { class: "small", id: "titles-records" }, ...books.map((b) => h("li", {}, b.title, " · DİA: ", h("strong", {}, b.dia), ...(S.byKey.has(b.key) ? [" ", h("button", { type: "button", class: "link", onclick: () => openEditor(b.key) }, "Kaydı aç")] : [])))))] : []),
    ...(kept.length ? [h("p", { class: "small" }, `${kept.length} kitap adı bu belgede olduğu gibi bırakıldı. `, h("button", { type: "button", id: "titles-reset", class: "link", onclick: () => void run("Kaydediliyor", async () => { const d = doc(); delete d.titlesKept; await serial(() => word.saveState(d)); await check(); }) }, "Hepsini yeniden denetle"))] : []));
}

export function wireEserAdi(): void {
  $("titles-run").onclick = () => void run("Kitap adları denetleniyor", check);
}
