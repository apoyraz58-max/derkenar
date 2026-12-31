/**
 * Künye Istılah (W3.05) in the pane, on the Denetim tab: words that differ from DİA's spelling
 * (kelam → kelâm), in the document or in the selected text, the spellings of a term that differ in
 * the document (usul / usûl), the dictionary built from DİA's own term articles (Arabic and English
 * names from Wikidata where it links the DİA article), and the document's dictionary (the spelling
 * chosen for this document, terms left aside). Citations and the bibliography are not counted: a
 * work's title keeps its own spelling. Nothing is changed by itself: the user goes to each place,
 * or chooses the words to change from a list and applies them (Word's undo takes it back).
 */
import { type DocTerms, type Term, type TermCorpus, type TermFinding, type TermFix, type TermIndex, type WikidataNames, articlesOf, buildCorpus, buildIndex, commonWords, definedWith, definitionPrefix, everywhere, keysIn, mixedSpellings, replacements, searchTerms, spellingKey, phraseHits, termFindings, termFixes, termHits } from "../../core/istilah.js";
import { htmlToText } from "../../core/html.js";
import * as word from "../word.js";
import { measure } from "../perf.js";
import { diaItem } from "../../core/builtin.js";
import { diaEntries } from "./builtin.js";
import { citeNow, renderBasket } from "./cite.js";
import { $, S, doc, getRenderer, h, run, serial, setMessage } from "./core.js";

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
let corpus: TermCorpus | null = null;
const loadIndex = () => (index ??= Promise.all([diaEntries(), wikidataNames()]).then(([e, n]) => buildIndex(e, n)));

export async function termData(): Promise<{ idx: TermIndex; corpus: TermCorpus }> {
  const [idx, dia] = await Promise.all([loadIndex(), diaEntries()]);
  return { idx, corpus: (corpus ??= buildCorpus(dia, idx)) };
}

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

let common: Set<string> | null = null;

/**
 * Atıf yap: DİA's article on the term is cited where the cursor is (after the selected word), with the
 * article's own page range. With `define` the note opens with DİA's own short definition of the term. The work enters the library like any other the user cites.
 */
async function citeTerm(t: Term, define = false): Promise<void> {
  const prefix = define ? definitionPrefix(t, (common ??= commonWords(await diaEntries()))) : null;
  if (define && !prefix) return setMessage(`DİA'nın elimizdeki verisinde "${t.title}" maddesinin tanımı yok; tanım eklenmedi.`, "warning");
  if (define && !(await getRenderer()).meta.note) return setMessage("Tanım yalnız dipnotlu stilde eklenir. Bu belgenin stili metin içi atıf kullanıyor.", "warning");
  const e = (await diaEntries()).find((x) => x.n === t.id);
  if (!e) return setMessage("DİA maddesinin künyesi yüklenemedi (bağlantıyı denetleyin).", "warning");
  const io = await import("./io.js");
  const [item] = await io.addParsed([diaItem(e)]);
  if (!item) return;
  // A citation being prepared on the Atıf tab is put back afterwards.
  const kept = !S.editing && S.basketDirty ? S.basket.map((r) => ({ ...r })) : [];
  await serial(() => word.trimSelection());
  // insert() reports its own trouble (a text box, a citation edited by hand); it is not covered by "eklendi".
  const done = await citeNow([{ id: item.key, ...(e.pg ? { locator: e.pg } : {}), ...(prefix ? { prefix } : {}) }]);
  if (!done) return;
  if (kept.length) {
    S.basket = kept;
    S.basketDirty = true;
    renderBasket();
  }
  const where = [e.v && e.pg ? `${e.v}/${e.pg}` : e.v ?? e.pg].filter(Boolean).join("");
  if (!$("message").textContent?.trim()) setMessage(`DİA'nın "${t.title}" maddesine ${define ? "tanımıyla " : ""}atıf yapıldı${where ? ` (${where})` : ""}.${e.pg ? "" : " Maddenin sayfası kayıtta yok; dipnota kendiniz ekleyin."}${e.r?.length ? ` Kontrol edilecek: ${e.r.join("; ")}.` : ""}`, e.pg && !e.r?.length ? "success" : "warning");
}

function termLine(t: Term): HTMLElement {
  const where = [t.source.volume && t.source.pages ? `${t.source.volume}/${t.source.pages}` : t.source.volume, t.source.year].filter(Boolean).join(", ");
  return h("li", { class: "term" },
    h("strong", {}, t.title), t.qualifier ? ` (${t.qualifier})` : "",
    t.disciplines.length ? h("span", { class: "muted" }, ` · ${t.disciplines.join(", ")}`) : null,
    h("div", { class: "small" }, t.definition),
    t.names ? namesLine(t.names) : h("div", { class: "small muted" }, "Arapça ve İngilizce ad: kaynakta yok."),
    h("div", {}, h("button", { type: "button", class: "link t-cite", title: "İmlecin bulunduğu yere, seçili kelime varsa hemen ardına, DİA'nın bu maddesine sayfa aralığıyla atıf ekler", onclick: () => void citeTerm(t).catch((e: unknown) => setMessage(`Atıf yapılamadı: ${e instanceof Error ? e.message : String(e)}`, "error")) }, `Atıf yap${t.source.pages ? ` (${[t.source.volume, t.source.pages].filter(Boolean).join("/")})` : ""}`), ...(definitionPrefix(t) ? [" · ", h("button", { type: "button", class: "link t-define", title: "Dipnota önce DİA'nın bu maddedeki kısa tanımını tırnak içinde, sonra \"Ayrıntılı bilgi için bk.\" ile maddenin atfını yazar", onclick: () => void citeTerm(t, true).catch((e: unknown) => setMessage(`Tanım eklenemedi: ${e instanceof Error ? e.message : String(e)}`, "error")) }, "Tanımıyla dipnot ekle")] : [])),
    h("div", { class: "small muted" },
      `DİA${where ? `, ${where}` : ""}`,
      ...(t.source.web ? [" · ", h("a", { href: DIA_WEB + t.source.web, target: "_blank", rel: "noopener noreferrer" }, "Madde")] : []),
      t.basis === "tanim" ? " · DİA bu maddeyi \"terim\" diye adlandırmıyor; tanımına göre alındı" : t.basis === "madde" ? " · Terim sözlüğünde değil; yazımı denetlenmez" : "",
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
export function ownTexts(): string[] {
  const d = doc();
  return [...Object.values(d.rendered ?? {}), d.bibliographyHtml ?? ""].map(htmlToText);
}
const ownText = (): string => ownTexts().join("\n");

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

/** "Göster": selects the next place in the document where a word starts with this spelling. */
export function goButton(text: string): HTMLElement {
  return h("button", {
    type: "button", class: "link t-go", title: "Belgede bu yazılışın geçtiği sonraki yeri seçer",
    onclick: () => void run("Aranıyor", async () => {
      const n = cursor.get(text) ?? 0;
      const count = await serial(() => word.goToWordStart(text, n));
      cursor.set(text, n + 1);
      setMessage(count ? `"${text}": ${(n % count) + 1}/${count}` : `"${text}" belgede bulunamadı.`, count ? "info" : "warning");
    }),
  }, "Göster");
}

function findingRow(f: TermFinding): HTMLElement {
  const note = f.homograph
    ? `DİA bu yazılışları farklı maddelerde kullanıyor (${f.dia.join(", ")}): farklı kavramlar olabilir. Her yerde hangi anlamda kullandığınıza göre karar verin.`
    : f.suggest
      ? f.kind === "tercih-disi" ? `Bu belge için seçilen yazılış: ${f.suggest}.` : `DİA'nın yazımı: ${f.suggest}.`
      : "";
  const preview = h("div", { class: "t-preview" });
  // Toplu değiştirme yalnız bir yazılış seçilmişse: belge sözlüğündeki tercih ya da (eş yazımlı değilse) DİA'nın yazımı.
  const target = f.kind === "tercih-disi" || !f.homograph ? f.suggest : undefined;
  return h("li", { class: "term-finding" },
    h("div", { class: "issue warning" }, h("span", { class: "lvl" }, f.kind === "tercih-disi" ? "Tercih dışı" : "Karışık yazım"), " ",
      ...f.used.flatMap((u, i) => [i ? " · " : "", h("strong", {}, u.text), ` (${u.count}) `, goButton(u.text)])),
    note ? h("p", { class: "small" }, note) : null,
    h("div", { class: "small" },
      ...f.used.map((u) => h("button", { type: "button", class: "link t-prefer", onclick: () => void run("Kaydediliyor", async () => { await saveTerms((t) => { t.prefer![f.key] = u.text; }); await check(); }) }, `Bu belgede "${u.text}" kullanılsın`)).flatMap((b, i) => (i ? [" · ", b] : [b])),
      " · ",
      h("button", { type: "button", class: "link t-ignore", onclick: () => void run("Kaydediliyor", async () => { await saveTerms((t) => { t.ignore!.push(f.key); delete t.prefer![f.key]; }); await check(); }) }, "Yok say"),
      ...(target ? [" · ", h("button", { type: "button", class: "link t-replace", onclick: () => replacePreview(f, target, preview) }, `Hepsini "${target}" yap…`)] : [])),
    preview,
    f.terms.length ? h("details", {}, h("summary", { class: "small" }, `DİA'da ${f.terms.length} madde`), h("ul", { class: "terms" }, ...[...ownTerms(f.terms, f.key).exact, ...ownTerms(f.terms, f.key).parts].slice(0, 6).map(termLine))) : null,
  );
}

const plural = (f: TermFix) => `${f.count}${f.quoted ? `, ${f.quoted === f.count ? "tırnak içinde" : `${f.quoted}'i tırnak içinde`}` : ""}`;
const DOUBTS = { ad: "kişi adı olabilir", ek: "sondaki -i ek olabilir", kelime: "başka bir kelime olabilir", ayrinti: "sizin yazımınız DİA'dakinden ayrıntılı (ayın/hemze)" } as const;

let allRun = 0;
/** Clears the whole-document part; one still being counted is dropped. */
function clearAll(): void {
  allRun++;
  $("terms-all").replaceChildren();
}

/** "maʿrifeti": çeviri yazılı eser adından olabilir; toplu değiştirmede kendiliğinden işaretlenmez. */
const transliterated = (w: string) => /[ʿʾāīūḥṣḍṭẓḳġḫṯḏż]/iu.test(w.normalize("NFC"));

/**
 * The checked word in the whole document: how many times it is there, how many of them differ from DİA's
 * spelling, and Tümünü değiştir. `accepted`: the doubts of the words the user asked about (they chose
 * such a word themselves, so its other forms are ticked as well). Counted apart from the check itself.
 */
async function showEverywhere(keys: readonly string[], accepted: ReadonlySet<TermFix["doubt"]>): Promise<void> {
  clearAll();
  const mine = allRun;
  if (!keys.length) return;
  const box = $("terms-all");
  box.replaceChildren(h("p", { class: "small muted", role: "status" }, "Bütün belgede sayılıyor…"));
  try {
    const [{ idx, corpus }, text] = await Promise.all([termData(), serial(() => word.documentText())]);
    if (mine !== allRun) return;
    const r = await measure("terim: bütün belge", async () => everywhere(text, idx, corpus, doc().terms ?? {}, ownText(), keys), (x) => ({ yer: x.total, binKarakter: Math.round(text.length / 1000) }));
    const names = [...new Set(keys.map((k) => (k.startsWith("~") ? idx.phrases.get(k.slice(1))?.title : doc().terms?.prefer?.[k] ?? idx.titles.get(k)?.find((t) => t.basis !== "madde")?.title.toLocaleLowerCase("tr") ?? [...(idx.spellings.get(k) ?? [])][0]) ?? ""))].filter(Boolean);
    const what = names.length === 1 ? `"${names[0]}"` : `Seçimdeki ${keys.length} terim`;
    const off = r.fixes.reduce((n, f) => n + f.count, 0);
    if (!off) {
      box.replaceChildren(h("p", { class: "small" }, r.total ? `${what} bütün belgede ${r.total} yerde geçiyor; değiştirilecek yazılış yok.` : ""));
      return;
    }
    const rows = r.fixes.map((f) => ({ f, tick: h("input", { type: "checkbox", checked: !f.quoted && (!f.doubt || (accepted.has(f.doubt) && !transliterated(f.from))) }) as HTMLInputElement }));
    const on = () => rows.filter((x) => x.tick.checked);
    const count = () => {
      const n = on().reduce((a, x) => a + x.f.count, 0);
      apply.textContent = n === off ? `Tümünü değiştir (${n})` : `İşaretlileri değiştir (${n})`;
      apply.toggleAttribute("disabled", !n);
    };
    const apply = h("button", {
      type: "button", id: "terms-all-apply", class: "primary",
      onclick: () => void run("Bütün belgede değiştiriliyor", async () => {
        const pairs = on().map(({ f }) => ({ from: f.from, to: f.to }));
        const n = await measure("terim değiştirme", () => serial(() => word.replaceWords(pairs)), (x) => ({ yer: x ?? 0 }));
        // The list of the selection may show words that are changed now.
        $("terms-fixes").replaceChildren();
        await showEverywhere(keys, accepted);
        setMessage(n ? `Bütün belgede ${n} yer değiştirildi. Geri almak için Word'de Geri Al (Ctrl+Z).` : "Değiştirilecek yer bulunamadı; metni yeniden denetleyin.", n ? "success" : "warning");
      }),
    });
    for (const x of rows) x.tick.onchange = count;
    box.replaceChildren(
      h("h3", {}, "Bütün belgede"),
      h("p", { class: "small" }, `${what} ${r.total} yerde geçiyor, ${off} yerde yazılışı farklı. Dipnotlar dahildir; Künye'nin yazdığı atıflar ve kaynakça sayılmaz, değişmez.`),
      h("ul", { class: "t-fix-list small" }, ...rows.map(({ f, tick }) => h("li", {},
        h("label", { class: "inline" }, tick, ` ${f.from} → `, h("strong", {}, f.to), ` (${plural(f)})`),
        f.doubt && transliterated(f.from) ? h("span", { class: "muted" }, " · çeviri yazı; eser adında olabilir") : f.doubt && !accepted.has(f.doubt) ? h("span", { class: "muted" }, ` · ${DOUBTS[f.doubt]}`) : "", " ", goButton(f.from)))),
      rows.some((x) => x.f.quoted) ? h("p", { class: "small muted" }, "Tırnak içinde de geçen yazılış işaretsizdir; işaretlerseniz tırnak içindekiler de değişir.") : "",
      h("div", { class: "actions" }, apply, h("button", { type: "button", class: "link", onclick: () => (rows.forEach((x) => (x.tick.checked = true)), count()) }, "Hepsini işaretle")));
    count();
  } catch (e) {
    if (mine !== allRun) return;
    console.warn("bütün belge sayılamadı", e);
    box.replaceChildren(h("p", { class: "small muted" }, "Bütün belgede sayılamadı; Terimleri denetle ile yeniden deneyin."));
  }
}

/** The words that differ from DİA's spelling, all in one list; the sure ones ticked. */
function renderFixes(fixes: readonly TermFix[], selection: string | undefined, recount: () => void = () => undefined): void {
  const box = $("terms-fixes");
  if (!fixes.length) return box.replaceChildren();
  // A word or two selected: the user asks about that very word.
  const asked = selection !== undefined && selection.trim().split(/\s+/).length <= 2;
  let rows = fixes.map((f) => ({ f, tick: h("input", { type: "checkbox", checked: (!f.doubt || (asked && f.doubt === "ayrinti")) && !f.quoted && f.reason !== "belge" }) as HTMLInputElement, item: null as HTMLElement | null }));
  const status = h("p", { class: "small muted", role: "status" });
  const count = () => {
    const on = rows.filter((r) => r.tick.checked);
    status.textContent = `${on.length} kelime, ${on.reduce((n, r) => n + r.f.count, 0)} yer seçili.`;
    apply.toggleAttribute("disabled", !on.length);
  };
  const drop = (gone: (r: (typeof rows)[number]) => boolean) => {
    rows.filter(gone).forEach((r) => r.item?.remove());
    rows = rows.filter((r) => !gone(r));
    if (rows.length) count();
    else box.replaceChildren();
  };
  const all = (on: boolean) => () => (rows.forEach((r) => (r.tick.checked = on)), count());
  const apply = h("button", {
    type: "button", id: "terms-apply", class: "primary",
    onclick: () => void run("Terimler değiştiriliyor", async () => {
      const chosen = rows.filter((r) => r.tick.checked);
      if (!chosen.length) return;
      const n = await measure("terim değiştirme", () => serial(() => word.replaceWords(chosen.map(({ f }) => ({ from: f.from, to: f.to })), selection)), (x) => ({ yer: x ?? 0 }));
      if (n === null) return setMessage("Belgedeki seçim değişmiş. Metni yeniden seçip bir daha denetleyin.", "warning");
      setMessage(n ? `${n} yer değiştirildi. Geri almak için Word'de Geri Al (Ctrl+Z).` : "Değiştirilecek yer bulunamadı; metni yeniden denetleyin.", n ? "success" : "warning");
      // The selection may be gone after the change: only the whole document is read again.
      if (selection === undefined) await check();
      else if (n) {
        drop((r) => chosen.includes(r));
        recount();
      }
    }),
  }, "Seçilenleri değiştir");
  for (const r of rows) {
    r.tick.onchange = count;
    const { f } = r;
    const notes = [f.reason === "tercih" ? "bu belgenin tercihi" : f.reason === "belge" ? "DİA'da maddesi yok; belgede çoğunlukla böyle" : "", f.doubt ? DOUBTS[f.doubt] : ""].filter(Boolean).join("; ");
    r.item = h("li", {},
      h("label", { class: "inline" }, r.tick, ` ${f.from} → `, h("strong", {}, f.to), ` (${plural(f)})`),
      notes ? h("span", { class: "muted" }, ` · ${notes}`) : "",
      ...(selection === undefined ? [" ", goButton(f.from), " ·"] : []), " ",
      h("button", { type: "button", class: "link t-skip", title: "Bu belgede sizin yazımınız kalır, bir daha bildirilmez", onclick: () => void run("Kaydediliyor", async () => {
        await saveTerms((t) => { if (!t.ignore!.includes(f.key)) t.ignore!.push(f.key); delete t.prefer![f.key]; });
        drop((x) => x.f.key === f.key);
        recount();
      }) }, "Böyle kalsın"));
  }
  box.replaceChildren(
    h("h3", {}, "Düzeltilebilecek yazılışlar"),
    h("p", { class: "small muted" }, "Tırnak içindekiler (kaynağın yazımı korunur) ve emin olunamayanlar işaretsizdir."),
    h("ul", { class: "t-fix-list small" }, ...rows.map((r) => r.item!)),
    status,
    h("div", { class: "actions" }, apply, h("button", { type: "button", class: "link", onclick: all(true) }, "Tümünü işaretle"), h("button", { type: "button", class: "link", onclick: all(false) }, "İşaretleri kaldır")));
  count();
}

/**
 * Terimleri denetle: the whole document (body and notes) or the selected text, only when asked.
 * "auto" (the context menu): the selection when there is one.
 */
export async function check(scope: "document" | "selection" | "auto" = "document"): Promise<void> {
  $("terms-summary").textContent = "Terimler denetleniyor…";
  $("terms-fixes").replaceChildren();
  $("terms-list").replaceChildren();
  clearAll();
  let selection: string | undefined;
  if (scope !== "document") {
    const s = await serial(() => word.selectedText());
    if (s.trim().length > 1) selection = s;
    else if (scope === "selection") {
      $("terms-summary").textContent = "Belgede seçili metin yok. Bir kelimeyi ya da bölümü seçip yeniden deneyin.";
      return;
    }
  }
  const [{ idx, corpus }, text] = await Promise.all([termData(), selection ?? serial(() => word.documentText())]);
  if (!idx.terms.size) {
    $("terms-summary").textContent = "DİA sözlüğü yüklenemedi (bağlantıyı denetleyin).";
    return;
  }
  const d = doc();
  // Atıflar ve kaynakça bütün belgede sayımdan düşülür; değiştirmede zaten atlanırlar.
  const own = selection === undefined ? ownText() : "";
  last = { text, own, idx };
  const size = () => ({ binKarakter: Math.round(text.length / 1000) });
  const fixes = await measure("terim yazımı: DİA", async () => [...termFixes(text, idx, corpus, d.terms ?? {}, own), ...(selection === undefined ? mixedSpellings(text, idx, d.terms ?? {}, own) : [])], (f) => ({ bulgu: f.length, ...size() }));
  const found = selection === undefined ? await measure("terim yazımı denetimi", async () => termFindings(text, idx, d.terms ?? {}, own), (f) => ({ bulgu: f.length, ...size() })) : [];
  const short = selection !== undefined && selection.trim().split(/\s+/).length <= 4;
  const keys = selection === undefined ? [] : [...new Set([...fixes.map((f) => f.key), ...(short ? keysIn(selection, idx) : [])])];
  const recount = () => void showEverywhere(keys, new Set(short ? fixes.map((f) => f.doubt) : []));
  renderFixes(fixes, selection, recount);
  recount();
  const list = $("terms-list");
  list.replaceChildren(...found.map(findingRow));
  const chosen = Object.keys(d.terms?.prefer ?? {}).length;
  const ignored = d.terms?.ignore?.length ?? 0;
  const own2 = fixes.filter((f) => f.reason === "belge").length;
  const byDia = fixes.length - own2;
  const off = (byDia ? `${byDia} kelime DİA yazımına uymuyor` : "DİA yazımına uymayan kelime yok") + (own2 ? `; DİA'da olmayan ${own2} kelime belgede iki türlü yazılmış` : "");
  if (selection !== undefined) {
    const s = selection.trim();
    $("terms-summary").textContent = `Seçili metin${s.length <= 40 ? ` ("${s}")` : ""}: ${off}.`;
    // A word or two: what DİA says about the term is shown too.
    if (s.split(/\s+/).length <= 4) {
      const terms = new Map([...(idx.titles.get(spellingKey(s)) ?? []), ...phraseHits(s, idx).map((p) => p.term), ...termHits(s, idx).flatMap((x) => ownTerms(idx.terms.get(x.key) ?? [], x.key).exact)].map((t) => [t.id, t]));
      if (!terms.size) for (const t of articlesOf(s, idx)) terms.set(t.id, t);
      // Only when the word has no article of its own: the compounds it is part of, said to be so.
      const parts = terms.size ? [] : termHits(s, idx).flatMap((x) => idx.terms.get(x.key) ?? []);
      list.replaceChildren(...[...terms.values()].slice(0, 6).map(termLine),
        ...(parts.length ? [h("li", { class: "small muted" }, "DİA'da bu kelimenin kendi maddesi yok; içinde geçtiği terimler:"), ...parts.slice(0, 6).map(termLine)] : []));
      if (!terms.size && !parts.length) {
        // The user can still cite: an article whose definition has the word, or any article found by name.
        const near = definedWith(s, idx);
        $("terms-summary").textContent += " Elimizdeki DİA listesinde bu kelimenin maddesi yok.";
        list.replaceChildren(
          ...(near.length ? [h("li", { class: "small muted" }, "Kısa tanımında bu kelime geçen maddeler:"), ...near.map(termLine)] : []),
          h("li", { class: "small", id: "terms-none" }, "Konunun işlendiği başka bir maddeye atıf yapmak için maddenin adını yukarıdaki Sözlükte ara kutusuna yazın, çıkan maddede Atıf yap'a basın. Atıf, belgede seçili kelimenin ardına girer."));
        const q = $<HTMLInputElement>("terms-q");
        q.value = "";
        q.focus({ preventScroll: true });
      }
    }
    return;
  }
  $("terms-summary").textContent = `${idx.terms.size} terim kökü (DİA) arandı; atıflar ve kaynakça sayılmadı: ${off}; ${found.length ? `${found.length} terim farklı yazılmış` : "karışık yazım yok"}.` +
    (chosen || ignored ? ` Belge sözlüğü: ${chosen} tercih, ${ignored} yok sayılan.` : "");
  if (chosen || ignored) list.append(h("li", {}, h("button", { type: "button", class: "link t-reset", onclick: () => void run("Kaydediliyor", async () => { await saveTerms((t) => { t.prefer = {}; t.ignore = []; }); await check(); }) }, "Belge sözlüğünü sıfırla")));
}

/** The terms whose title is the word itself, apart from the compounds it only occurs in. */
function ownTerms(terms: readonly Term[], key: string): { exact: Term[]; parts: Term[] } {
  const exact = terms.filter((t) => spellingKey(t.title) === key);
  return { exact, parts: terms.filter((t) => !exact.includes(t)) };
}

/** The context menu's Terimleri denetle. */
export async function checkFromMenu(): Promise<void> {
  $<HTMLDetailsElement>("terms-box").open = true;
  $("terms-box").scrollIntoView({ block: "start" });
  await run("Terimler denetleniyor", () => check("auto"));
}

async function lookup(q: string): Promise<void> {
  clearAll();
  $("terms-fixes").replaceChildren();
  if (q.trim().length < 2) {
    $("terms-list").replaceChildren();
    $("terms-summary").textContent = "";
    return;
  }
  const idx = await loadIndex();
  const hits = searchTerms(q, idx);
  $("terms-summary").textContent = hits.length ? `Sözlükte ${hits.length} madde (DİA).` : "DİA'da bu adla başlayan madde bulunamadı (şahıs ve eser maddeleri burada aranmaz; onları Atıf sekmesinde arayın).";
  $("terms-list").replaceChildren(...hits.map(termLine));
}

export function wireIstilah(): void {
  $("terms-run").onclick = () => void run("Terimler denetleniyor", () => check());
  $("terms-run-selection").onclick = () => void run("Terimler denetleniyor", () => check("selection"));
  let t: ReturnType<typeof setTimeout> | undefined;
  $<HTMLInputElement>("terms-q").oninput = (e) => {
    clearTimeout(t);
    const q = (e.target as HTMLInputElement).value;
    t = setTimeout(() => void lookup(q), 200);
  };
}
