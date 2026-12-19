/**
 * Künye Istılah (W3.05) in the pane, on the Denetim tab: the spellings of a term that differ in
 * the document (usul / usûl), the dictionary built from DİA's own term articles (Arabic and English
 * names from Wikidata where it links the DİA article), and the document's dictionary (the spelling
 * chosen for this document, terms left aside). Citations and the bibliography are not counted: a
 * work's title keeps its own spelling. Nothing is changed by itself: the user goes to each place,
 * or chooses the words to change from a list and applies them (Word's undo takes it back).
 */
import { type DocTerms, type Term, type TermFinding, type TermIndex, type WikidataNames, buildIndex, replacements, searchTerms, termFindings } from "../../core/istilah.js";
import { htmlToText } from "../../core/html.js";
import * as word from "../word.js";
import { measure } from "../perf.js";
import { diaEntries } from "./builtin.js";
import { $, doc, h, run, serial, setMessage } from "./core.js";

async function wikidataNames(): Promise<Record<string, WikidataNames>> {
  try {
    const r = await fetch("istilah/wikidata.json");
    if (!r.ok) return {};
    return ((await r.json()) as { entries?: Record<string, WikidataNames> }).entries ?? {};
  } catch {
    return {};
  }
}

let index: Promise<TermIndex> | null = null;
const loadIndex = () => (index ??= Promise.all([diaEntries(), wikidataNames()]).then(([e, n]) => buildIndex(e, n)));

const DIA_WEB = "https://islamansiklopedisi.org.tr/";

function namesLine(n: WikidataNames): HTMLElement {
  const alt = [...(n.arAlt ?? []), ...(n.enAlt ?? [])];
  return h("div", { class: "small t-names" },
    ...(n.ar ? ["Arapça: ", h("span", { lang: "ar", dir: "rtl" }, n.ar)] : []),
    n.ar && n.en ? " · " : "",
    n.en ? `İngilizce: ${n.en}` : "",
    " ",
    h("span", { class: "muted" }, "(", h("a", { href: `https://www.wikidata.org/wiki/${n.q}`, target: "_blank", rel: "noopener noreferrer" }, `Wikidata ${n.q}`), "; topluluk etiketi, EI3 ile denetlenmedi)"),
    alt.length ? h("div", { class: "muted" }, "Wikidata'daki öteki adlar (denetlenmedi): ", ...alt.flatMap((a, i) => [i ? ", " : "", /[\u0600-\u06FF]/.test(a) ? h("span", { lang: "ar", dir: "rtl" }, a) : a])) : null,
  );
}

function termLine(t: Term): HTMLElement {
  const where = [t.source.volume && t.source.pages ? `${t.source.volume}/${t.source.pages}` : t.source.volume, t.source.year].filter(Boolean).join(", ");
  return h("li", { class: "term" },
    h("strong", {}, t.title), t.qualifier ? ` (${t.qualifier})` : "",
    t.disciplines.length ? h("span", { class: "muted" }, ` · ${t.disciplines.join(", ")}`) : null,
    h("div", { class: "small" }, t.definition),
    t.names ? namesLine(t.names) : h("div", { class: "small muted" }, "Arapça ve İngilizce ad: kaynakta yok."),
    h("div", { class: "small muted" },
      `DİA${where ? `, ${where}` : ""}`,
      ...(t.source.web ? [" · ", h("a", { href: DIA_WEB + t.source.web, target: "_blank", rel: "noopener noreferrer" }, "Madde")] : []),
      t.basis === "tanim" ? " · DİA bu maddeyi \"terim\" diye adlandırmıyor; tanımına göre alındı" : "",
      t.seeAlso.length ? ` · DİA'da bu maddeye gönderilen: ${t.seeAlso.join(", ")}` : ""));
}

async function saveTerms(change: (t: DocTerms) => void): Promise<void> {
  const d = doc();
  const t: DocTerms = { prefer: { ...(d.terms?.prefer ?? {}) }, ignore: [...(d.terms?.ignore ?? [])] };
  change(t);
  if (!Object.keys(t.prefer!).length) delete t.prefer;
  if (!t.ignore!.length) delete t.ignore;
  if (t.prefer || t.ignore) d.terms = t;
  else delete d.terms;
  await serial(() => word.saveState(d));
}

/** Text Künye wrote (citations, bibliography): not counted, not changed. */
function ownText(): string {
  const d = doc();
  return [...Object.values(d.rendered ?? {}), d.bibliographyHtml ?? ""].map(htmlToText).join("\n");
}

const cursor = new Map<string, number>();
let last: { text: string; own: string; idx: TermIndex } | null = null;

/** The words that would change, ticked; the user unticks derived words ("usulsüzlük") and applies. */
function replacePreview(f: TermFinding, target: string, box: HTMLElement): void {
  if (!last) return;
  const own = new Map(replacements(last.own, last.idx, f.key, target).map((r) => [r.from, r.count]));
  const list = replacements(last.text, last.idx, f.key, target)
    .map((r) => ({ ...r, count: r.count - (own.get(r.from) ?? 0) }))
    .filter((r) => r.count > 0)
    .sort((a, b) => b.count - a.count || a.from.localeCompare(b.from, "tr"));
  if (!list.length) {
    box.replaceChildren(h("p", { class: "small muted" }, "Değiştirilecek kelime yok (ekleri düşmüş biçimler ve atıflardaki eser adları değiştirilmez)."));
    return;
  }
  const boxes = list.map((r) => h("input", { type: "checkbox", checked: true }) as HTMLInputElement);
  box.replaceChildren(
    h("p", { class: "small" }, `"${target}" yazılışına çevrilecek kelimeler. Başka anlamdaki ya da türemiş kelimelerin işaretini kaldırın:`),
    h("ul", { class: "t-replace-list" }, ...list.map((r, i) => h("li", {}, h("label", { class: "inline" }, boxes[i]!, ` ${r.from} → ${r.to} (${r.count})`)))),
    h("div", { class: "actions" },
      h("button", {
        type: "button", class: "t-apply",
        onclick: () => void run("Değiştiriliyor", async () => {
          const pairs = list.filter((_, i) => boxes[i]!.checked).map(({ from, to }) => ({ from, to }));
          if (!pairs.length) return;
          const n = await serial(() => word.replaceWords(pairs));
          setMessage(`${n} yer "${target}" yazılışına çevrildi. Geri almak için Word'de Geri Al (Ctrl+Z).`, "success");
          await check();
        }),
      }, "Seçilenleri değiştir"),
      h("button", { type: "button", class: "link", onclick: () => box.replaceChildren() }, "Vazgeç")));
}

function findingRow(f: TermFinding): HTMLElement {
  const note = f.homograph
    ? `DİA bu yazılışları farklı maddelerde kullanıyor (${f.dia.join(", ")}): farklı kavramlar olabilir. Her yerde hangi anlamda kullandığınıza göre karar verin.`
    : f.suggest
      ? f.kind === "tercih-disi" ? `Bu belge için seçilen yazılış: ${f.suggest}.` : `DİA'nın yazımı: ${f.suggest}.`
      : "";
  const go = (text: string) => h("button", {
    type: "button", class: "link t-go", title: "Belgede bu yazılışın geçtiği sonraki yeri seçer",
    onclick: () => void run("Aranıyor", async () => {
      const n = cursor.get(text) ?? 0;
      const count = await serial(() => word.goToWordStart(text, n));
      cursor.set(text, n + 1);
      setMessage(count ? `"${text}": ${(n % count) + 1}/${count}` : `"${text}" belgede bulunamadı.`, count ? "info" : "warning");
    }),
  }, "Göster");
  const preview = h("div", { class: "t-preview" });
  // Toplu değiştirme yalnız bir yazılış seçilmişse: belge sözlüğündeki tercih ya da (eş yazımlı değilse) DİA'nın yazımı.
  const target = f.kind === "tercih-disi" || !f.homograph ? f.suggest : undefined;
  return h("li", { class: "term-finding" },
    h("div", { class: "issue warning" }, h("span", { class: "lvl" }, f.kind === "tercih-disi" ? "Tercih dışı" : "Karışık yazım"), " ",
      ...f.used.flatMap((u, i) => [i ? " · " : "", h("strong", {}, u.text), ` (${u.count}) `, go(u.text)])),
    note ? h("p", { class: "small" }, note) : null,
    h("div", { class: "small" },
      ...f.used.map((u) => h("button", { type: "button", class: "link t-prefer", onclick: () => void run("Kaydediliyor", async () => { await saveTerms((t) => { t.prefer![f.key] = u.text; }); await check(); }) }, `Bu belgede "${u.text}" kullanılsın`)).flatMap((b, i) => (i ? [" · ", b] : [b])),
      " · ",
      h("button", { type: "button", class: "link t-ignore", onclick: () => void run("Kaydediliyor", async () => { await saveTerms((t) => { t.ignore!.push(f.key); delete t.prefer![f.key]; }); await check(); }) }, "Yok say"),
      ...(target ? [" · ", h("button", { type: "button", class: "link t-replace", onclick: () => replacePreview(f, target, preview) }, `Hepsini "${target}" yap…`)] : [])),
    preview,
    f.terms.length ? h("details", {}, h("summary", { class: "small" }, `DİA'da ${f.terms.length} madde`), h("ul", { class: "terms" }, ...f.terms.slice(0, 6).map(termLine))) : null,
  );
}

/** Terim yazımını denetle: the whole document (body and notes), only when asked. */
export async function check(): Promise<void> {
  $("terms-summary").textContent = "Terimler denetleniyor…";
  const [idx, text] = await Promise.all([loadIndex(), serial(() => word.documentText())]);
  const d = doc();
  const own = ownText();
  last = { text, own, idx };
  const found = await measure("terim yazımı denetimi", async () => termFindings(text, idx, d.terms ?? {}, own), (f) => ({ bulgu: f.length, binKarakter: Math.round(text.length / 1000) }));
  const list = $("terms-list");
  list.replaceChildren(...found.map(findingRow));
  const chosen = Object.keys(d.terms?.prefer ?? {}).length;
  const ignored = d.terms?.ignore?.length ?? 0;
  $("terms-summary").textContent = !idx.terms.size
    ? "DİA sözlüğü yüklenemedi (bağlantıyı denetleyin)."
    : `${idx.terms.size} terim kökü (DİA) arandı; atıflar ve kaynakça sayılmadı: ${found.length ? `${found.length} terim farklı yazılmış` : "karışık yazım yok"}.` +
      (chosen || ignored ? ` Belge sözlüğü: ${chosen} tercih, ${ignored} yok sayılan.` : "");
  if (chosen || ignored) list.append(h("li", {}, h("button", { type: "button", class: "link t-reset", onclick: () => void run("Kaydediliyor", async () => { await saveTerms((t) => { t.prefer = {}; t.ignore = []; }); await check(); }) }, "Belge sözlüğünü sıfırla")));
}

async function lookup(q: string): Promise<void> {
  if (q.trim().length < 2) {
    $("terms-list").replaceChildren();
    $("terms-summary").textContent = "";
    return;
  }
  const idx = await loadIndex();
  const hits = searchTerms(q, idx);
  $("terms-summary").textContent = hits.length ? `Sözlükte ${hits.length} madde (DİA).` : "Sözlükte yok. Sözlük DİA'nın terim, ilim ya da bir ilmin kavramı olarak tanımladığı maddelerdir.";
  $("terms-list").replaceChildren(...hits.map(termLine));
}

export function wireIstilah(): void {
  $("terms-run").onclick = () => void run("Terimler denetleniyor", check);
  let t: ReturnType<typeof setTimeout> | undefined;
  $<HTMLInputElement>("terms-q").oninput = (e) => {
    clearTimeout(t);
    const q = (e.target as HTMLInputElement).value;
    t = setTimeout(() => void lookup(q), 200);
  };
}
