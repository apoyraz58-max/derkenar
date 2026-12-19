/**
 * Künye Istılah (W3.05) in the pane, on the Denetim tab: the spellings of a term that differ in
 * the document (usul / usûl), the dictionary built from DİA's own term articles, and the document's
 * dictionary (the spelling chosen for this document, terms left aside). Nothing in the document is
 * changed: the user goes to each place and decides.
 */
import { type DocTerms, type Term, type TermFinding, type TermIndex, buildIndex, searchTerms, termFindings } from "../../core/istilah.js";
import * as word from "../word.js";
import { measure } from "../perf.js";
import { diaEntries } from "./builtin.js";
import { $, doc, h, run, serial, setMessage } from "./core.js";

let index: Promise<TermIndex> | null = null;
const loadIndex = () => (index ??= diaEntries().then((e) => buildIndex(e)));

const DIA_WEB = "https://islamansiklopedisi.org.tr/";

function termLine(t: Term): HTMLElement {
  const where = [t.source.volume && t.source.pages ? `${t.source.volume}/${t.source.pages}` : t.source.volume, t.source.year].filter(Boolean).join(", ");
  return h("li", { class: "term" },
    h("strong", {}, t.title), t.qualifier ? ` (${t.qualifier})` : "",
    t.disciplines.length ? h("span", { class: "muted" }, ` · ${t.disciplines.join(", ")}`) : null,
    h("div", { class: "small" }, t.definition),
    h("div", { class: "small muted" },
      `DİA${where ? `, ${where}` : ""}`,
      ...(t.source.web ? [" · ", h("a", { href: DIA_WEB + t.source.web, target: "_blank", rel: "noopener noreferrer" }, "Madde")] : []),
      t.seeAlso.length ? ` · DİA'da bu maddeye gönderilen: ${t.seeAlso.join(", ")}` : null,
      " · Arapça aslı ve İngilizce karşılık bu sözlükte yok."));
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

const cursor = new Map<string, number>();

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
  return h("li", { class: "term-finding" },
    h("div", { class: "issue warning" }, h("span", { class: "lvl" }, f.kind === "tercih-disi" ? "Tercih dışı" : "Karışık yazım"), " ",
      ...f.used.flatMap((u, i) => [i ? " · " : "", h("strong", {}, u.text), ` (${u.count}) `, go(u.text)])),
    note ? h("p", { class: "small" }, note) : null,
    h("div", { class: "small" },
      ...f.used.map((u) => h("button", { type: "button", class: "link t-prefer", onclick: () => void run("Kaydediliyor", async () => { await saveTerms((t) => { t.prefer![f.key] = u.text; }); await check(); }) }, `Bu belgede "${u.text}" kullanılsın`)).flatMap((b, i) => (i ? [" · ", b] : [b])),
      " · ",
      h("button", { type: "button", class: "link t-ignore", onclick: () => void run("Kaydediliyor", async () => { await saveTerms((t) => { t.ignore!.push(f.key); delete t.prefer![f.key]; }); await check(); }) }, "Yok say")),
    f.terms.length ? h("details", {}, h("summary", { class: "small" }, `DİA'da ${f.terms.length} madde`), h("ul", { class: "terms" }, ...f.terms.slice(0, 6).map(termLine))) : null,
  );
}

/** Terim yazımını denetle: the whole document (body and notes), only when asked. */
export async function check(): Promise<void> {
  $("terms-summary").textContent = "Terimler denetleniyor…";
  const [idx, text] = await Promise.all([loadIndex(), serial(() => word.documentText())]);
  const d = doc();
  const found = await measure("terim yazımı denetimi", async () => termFindings(text, idx, d.terms ?? {}), (f) => ({ bulgu: f.length, binKarakter: Math.round(text.length / 1000) }));
  const list = $("terms-list");
  list.replaceChildren(...found.map(findingRow));
  const chosen = Object.keys(d.terms?.prefer ?? {}).length;
  const ignored = d.terms?.ignore?.length ?? 0;
  $("terms-summary").textContent = !idx.terms.size
    ? "DİA sözlüğü yüklenemedi (bağlantıyı denetleyin)."
    : `${idx.terms.size} terim kökü (DİA) arandı: ${found.length ? `${found.length} terim farklı yazılmış` : "karışık yazım yok"}.` +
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
  $("terms-summary").textContent = hits.length ? `Sözlükte ${hits.length} madde (DİA).` : "Sözlükte yok. Sözlük yalnız DİA'nın terim ya da ilim olarak tanımladığı maddelerdir.";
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
