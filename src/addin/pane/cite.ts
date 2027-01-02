/**
 * Atıf: search, build the citation (several works, cilt/sayfa, prefixes),
 * insert it or update the citation under the cursor.
 */
import { catalogHits } from "./catalog.js";
import { editionHint, openEditions, wireEditions } from "./baskilar.js";
import { builtinArticleFor, builtinHits, currentHidden, fieldsUnavailable, onBuiltinReady, setHidden, showAllOnce } from "./builtin.js";
import { FIELDS, FIELD_KEYS, type Field, NOT_HUMANITIES } from "../../core/alan.js";
import { type ArticleLink, type ArticleRec, type CatalogSort, ARTICLE_CATALOG, BOOK_CATALOG, CATALOG_SORT_LABEL, sortArticles, sortBooks, DIA_CATALOG, articleAuthors, articleItem, articleLinks, bookCreators, bookDisputes, bookItem, disputeLabel, disputeText, builtinSource, diaItem, itemOpenLink, withArticleLinks } from "../../core/builtin.js";
import { catalogSource, shamelaPage } from "../../core/shamela.js";
import { joiners } from "../../core/ayirac.js";
import { canExtend, citationAdditions, newCitationId, previewMap, putCitation, releaseChanged, withSameAuthor } from "../../core/docstate.js";
import { LOCATOR_LABELS } from "../../core/engine.js";
import { htmlToSegments } from "../../core/html.js";
import type { CiteRef } from "../../core/types.js";
import { type Item, containerOf, creatorLine, isNoteItem, itemTypeLabel, titleOf, yearOf } from "../../core/zotero.js";
import * as word from "../word.js";
import { choosing, currentOrder, onOrderChange, deferRefresh, isWarming, markPending, refresh } from "./document.js";
import { picker } from "./picker.js";
import { citeMode, isDictionary } from "../../core/isnadmodes.js";
import { BIBLE_BOOKS, SURES } from "../../core/scripture.js";
import { parseQuick } from "../../core/search.js";
import { $, S, doc, getRenderer, h, onShow, putItems, run, serial, setMessage, showView, touched, work } from "./core.js";
import { getMeta, setMeta } from "../store.js";
import { cleanDoi, cleanIsbn } from "../../core/importers.js";
import { checkItem } from "../../core/isnad.js";
import { openEditor } from "./editor.js";
import { personIssues } from "./persons.js";
import { measure, record } from "../perf.js";
import { citationUsage, newestWorks, rememberWorks, suggestWorks, type Suggestion } from "../../core/citation-suggestions.js";
import { type Hafiza, emptyHafiza, frequentWorks, lastPlace, readHafiza, recentWorks, remember } from "../../core/hafiza.js";

let results: Item[] = [];
let suggestions: Suggestion[] = [];
let recentKeys: string[] = [];
let library: readonly Item[] | undefined;
let newest: Item[] = [];
let rankedOrder: ReturnType<typeof currentOrder> | undefined;
let rankedPending: string[] | undefined;
let usage = new Map<string, number>();
let cursor = 0;
onBuiltinReady(() => renderResults());

// ---------------------------------------------------------------- dipnot hafızası (W2.02)

/** Kept on this computer only (meta "hafiza"); read once when the pane starts. */
let hafiza: Hafiza = emptyHafiza();
let hafizaLoaded: Promise<void> | null = null;
export function loadHafiza(): Promise<void> {
  hafizaLoaded ??= getMeta<unknown>("hafiza").then((v) => void (hafiza = readHafiza(v)), () => undefined);
  return hafizaLoaded;
}
export const getHafiza = (): Hafiza => hafiza;
export async function updateHafiza(change: (h: Hafiza) => Hafiza): Promise<void> {
  await loadHafiza();
  hafiza = change(hafiza);
  await setMeta("hafiza", hafiza);
}
function rememberCited(refs: readonly CiteRef[]): void {
  if (!refs.length) return;
  void updateHafiza((h) => remember(h, refs, Date.now())).catch(() => undefined);
}

/** The work cited last: this session first, then the memory of earlier sessions. */
export function lastCitedWork(): Item | null {
  for (const key of [...recentKeys, ...recentWorks(hafiza, 5)]) {
    const w = work(key);
    if (w && !w.deleted) return w;
  }
  return null;
}

/** Belgenin favorileri: on or off for a work; saved with the document. */
export async function toggleDocFavorite(key: string): Promise<boolean> {
  const d = doc();
  const on = !(d.favorites ?? []).includes(key);
  d.favorites = on ? [...(d.favorites ?? []), key] : (d.favorites ?? []).filter((k) => k !== key);
  if (!d.favorites.length) delete d.favorites;
  await serial(() => word.saveState(d));
  rankedOrder = undefined;
  if (!$("view-atif").hidden && !$<HTMLInputElement>("q").value.trim()) search();
  return on;
}

/** Types whose cilt comes from the record (journal, encyclopedia): no Cilt box. */
const OWN_VOLUME = new Set(["journalArticle", "magazineArticle", "newspaperArticle", "encyclopediaArticle", "dictionaryEntry"]);

/** The kinds results are shown under, so that a name's books, articles and chapters do not mix. */
const KINDS: readonly (readonly [string, readonly string[]])[] = [
  ["Kitaplar", ["book"]],
  ["Kitap bölümleri", ["bookSection"]],
  ["Makaleler", ["journalArticle", "magazineArticle", "newspaperArticle"]],
  ["Ansiklopedi ve sözlük maddeleri", ["encyclopediaArticle", "dictionaryEntry"]],
  ["Tezler", ["thesis"]],
  ["Bildiriler", ["conferencePaper"]],
];
const kindOf = (type: string) => KINDS.find(([, types]) => types.includes(type))?.[0] ?? "Diğer kaynaklar";

/** Results by kind, the kinds in the order of their best result (the first result stays first). */
function byKind(items: Item[]): Item[] {
  const groups = new Map<string, Item[]>();
  for (const it of items) {
    const k = kindOf(it.itemType);
    groups.set(k, [...(groups.get(k) ?? []), it]);
  }
  return [...groups.values()].flat();
}

const groupHead = (title: string, n: number, tag: "li" | "div" = "li") =>
  h(tag, { class: "group-head", role: "presentation" }, title, h("span", { class: "group-n" }, String(n)));

export function search(): void {
  const t0 = performance.now();
  const q = $<HTMLInputElement>("q").value;
  const words = parseQuick(q).words;
  results = q.trim() ? byKind(S.index.search(words, 80).map((x) => x.item).filter((i) => !isNoteItem(i)).slice(0, 60)) : recent();
  const found = performance.now();
  cursor = 0;
  renderResults();
  $("results").scrollTop = 0;
  record({ name: "kaynak arama", at: Math.round(t0), ms: performance.now() - t0, wordMs: 0, syncs: 0, detail: { arama: Math.round((found - t0) * 100) / 100, liste: Math.round((performance.now() - found) * 100) / 100, sonuç: results.length, kütüphane: S.index.size } });
}

/** Reuse the last Word refresh. A typed query never runs this path. */
function recent(): Item[] {
  if (library !== S.items) {
    library = S.items;
    newest = newestWorks(library);
  }
  const d = doc();
  if (rankedOrder !== currentOrder() || rankedPending !== d.pending) {
    rankedOrder = currentOrder();
    rankedPending = d.pending;
    usage = citationUsage(rankedOrder, d);
    recentKeys = recentKeys.filter(key => usage.has(key));
  }
  suggestions = suggestWorks(usage, recentKeys, work, newest, { favorites: d.favorites, memory: frequentWorks(hafiza, 8) });
  return suggestions.map(row => row.item);
}

/** Zotero kayıtları için yerleşik katalogdan bulunan bağlantı (Zotero kaydı değiştirilmez, yalnız gösterilir). */
const foundLinks = new Map<string, ArticleLink>();

function openerFor(link: ArticleLink): HTMLElement {
  const a = h("a", { class: "r-open", href: link.url, target: "_blank", rel: "noopener noreferrer", title: `${link.title} — ${link.url}` }, link.label ?? (link.pdf ? "PDF" : "Aç"));
  a.onclick = (e) => e.stopPropagation();
  return a;
}

export function resultRow(item: Item, extra: Record<string, unknown> = {}): HTMLLIElement {
  // Makaleyi aç: PDF eki, bağlantı eki, DOI ya da URL (satıra tıklamak eskisi gibi kaydı açar / atıfa ekler)
  let link = itemOpenLink(item);
  if (!link?.pdf) link = foundLinks.get(item.key) ?? link;
  if (!link) {
    const src = catalogSource(item);
    link = (src && shamelaPage(src.catalog, src.id)) ?? link;
  }
  const opener = link ? openerFor(link) : null;
  const more = h("div", { class: "r-more" }, [item.itemType === "dictionaryEntry" && !item.fields.title?.trim() ? "" : containerOf(item), item.fields.publisher].filter(Boolean).join(" · "), ...(opener ? [" ", opener] : []));
  // Eski kayıtlar: PDF'i yoksa yerleşik makale kataloğundaki karşılığının bağlantıları getirilir.
  const li = h(
    "li",
    extra,
    h("div", { class: "r-author" }, [creatorLine(item), yearOf(item)].filter(Boolean).join(" · ") || "—", h("span", { class: "r-type" }, isDictionary(item) ? "Sözlük" : itemTypeLabel(item.itemType))),
    h("div", { class: "r-title" }, titleOf(item) || "(başlıksız)"),
    more,
  );
  if (!link?.pdf && item.itemType === "journalArticle") {
    // Yalnız görünen satırlar için sorulur: 500 satırlık bir liste açılınca yüzlerce istek gitmez.
    whenVisible(li, () =>
      void builtinArticleFor(item).then((r) => {
        const next = r && withArticleLinks(item, r);
        const l = next && itemOpenLink(next);
        if (!next || !l || l.url === link?.url) return;
        if (item.source.startsWith("zotero:")) foundLinks.set(item.key, l);
        else saveLinksLater(item.key, r);
        if (more.isConnected) {
          more.querySelector(".r-open")?.remove();
          more.append(" ", openerFor(l));
        }
      }),
    );
  }
  return li;
}

let watcher: IntersectionObserver | null | undefined;
const onVisible = new WeakMap<Element, () => void>();
function whenVisible(el: Element, task: () => void): void {
  if (watcher === undefined) {
    watcher = typeof IntersectionObserver === "function"
      ? new IntersectionObserver((entries) => {
          for (const e of entries) {
            if (!e.isIntersecting) continue;
            watcher!.unobserve(e.target);
            const run = onVisible.get(e.target);
            onVisible.delete(e.target);
            run?.();
          }
        }, { rootMargin: "200px 0px" })
      : null;
  }
  if (!watcher) return task();
  onVisible.set(el, task);
  watcher.observe(el);
}

/** Bulunan bağlantılar toplanıp tek yazışla kaydedilir (her biri ayrı kayıt, listeyi yeniden çizdirirdi). */
const linkSaves = new Map<string, ArticleRec>();
let linkSaveTimer = 0;
function saveLinksLater(key: string, rec: ArticleRec): void {
  linkSaves.set(key, rec);
  window.clearTimeout(linkSaveTimer);
  linkSaveTimer = window.setTimeout(() => {
    const batch = [...linkSaves];
    linkSaves.clear();
    const items: Item[] = [];
    for (const [k, r] of batch) {
      const current = S.items.find((i) => i.key === k && !i.deleted);
      if (!current || itemOpenLink(current)?.pdf) continue;
      const next = withArticleLinks(current, r);
      if (next) items.push(touched(next));
    }
    if (items.length) void putItems(items, [], true).catch(() => undefined);
  }, 1500);
}

// ---------------------------------------------------------------- not in the library yet

type Freetext = typeof import("../../core/freetext.js");
let freetext: Freetext | null = null;
let freetextLoading = false;

/**
 * A catalog row with a "Düzenle" button; right-click does the same. The record goes into the library
 * (not into the basket) and opens in the editor, so the user can correct it before citing.
 */
function editableRow(b: HTMLElement, make: () => Item, label: string, open?: { url: string; title: string; pdf?: boolean; label?: string }): HTMLElement {
  const edit = () =>
    void run("Ekleniyor", async () => {
      const io = await import("./io.js");
      const [item] = await io.addParsed([make()]);
      if (!item) return;
      search();
      setMessage(`${label} kütüphaneye eklendi; künyeyi düzenleyip atıfa koyabilirsiniz.`, "success");
      openEditor(item.key);
    });
  b.oncontextmenu = (e) => {
    e.preventDefault();
    edit();
  };
  const button = h("button", { type: "button", class: "link outside-edit", title: "Kütüphaneye ekle ve künyeyi düzenle (sağ tık da olur)" }, "Düzenle");
  button.onclick = edit;
  // Makaleyi aç: PDF biliniyorsa PDF, yoksa makale/yayıncı sayfası (tarayıcıda)
  const opener = open
    ? h("a", { class: "link outside-edit", href: open.url, target: "_blank", rel: "noopener noreferrer", title: `${open.title} — ${open.url}` }, open.label ?? (open.pdf ? "PDF" : "Aç"))
    : null;
  return h("div", { class: "outside-row" }, b, ...(opener ? [opener] : []), button);
}

/** A DOI, an ISBN or a whole reference typed or pasted into the search box: it can be added and cited in one go. */
/** Books of the loaded catalog (Şamile) the library does not have yet: one click adds the İSNAD record and cites it. */
function catalogRows(): HTMLElement[] {
  // "takrir 1/45": the volume/page is not part of the title, as in the library search.
  const q = parseQuick($<HTMLInputElement>("q").value).words.trim();
  const have = new Set(S.items.filter((i) => !i.deleted).map((i) => catalogSource(i)).filter(Boolean).map((c) => `${c!.catalog}#${c!.id}`));
  return catalogHits(q)
    .filter((hit) => !have.has(`${hit.catalog}#${hit.entry.id}`))
    .map((hit) => {
      const e = hit.entry;
      const who = e.authors.map((a) => a.dia ?? a.name ?? a.shamela).join(", ");
      // the print, so that two editions of one book can be told apart
      const print = [e.thk && `thk. ${e.thk}`, [e.place, e.ed].filter(Boolean).join(": "), e.date, e.volumes && e.volumes > 1 && `${e.volumes} cilt`].filter(Boolean).join(", ");
      const source = e.catalog ? `${e.catalog}${e.ref ? ` ${e.ref}` : ""}` : `${hit.catalog}, no. ${e.id}`;
      const b = h("button", { type: "button", class: "outside" }, h("div", { class: "r-title" }, `＋ ${e.title}`), h("div", { class: "r-more" }, `${who || "—"}${e.authors[0]?.death ? ` (ö. ${e.authors[0].death})` : ""}${print ? ` · ${print}` : ""}${e.note ? ` · ${e.note}` : ""} · ${source}${e.review?.length ? " · kontrol edilecek" : ""}`));
      b.onclick = () =>
        void run("Ekleniyor", async () => {
          const io = await import("./io.js");
          const [item] = await io.addParsed([hit.item()]);
          if (!item) return;
          addSearchResult(item); // keeps a typed "1/45"
          $<HTMLInputElement>("q").value = "";
          search();
          setMessage(`${e.catalog ?? hit.catalog} kataloğundan eklendi: ${creatorLine(item) || "—"}, ${titleOf(item)}.${e.review?.length ? ` Kontrol edilecek: ${e.review.join("; ")}.` : ""}${e.place && e.ed && e.date ? "" : " Eksik basım bilgisini (yer, yayınevi, yıl) künye kartından tamamlayın."}`, e.review?.length ? "warning" : "success");
        });
      return editableRow(b, () => hit.item(), `${hit.catalog} kaydı`, e.catalog ? undefined : shamelaPage(hit.catalog, e.id) ?? undefined);
    });
}

/** İlgi sırasında gösterilen katalog sonucu; başka sıralamada aday kümesinin hepsi gösterilir. */
const SHOWN = 15;
const SORT_KEY = "derkenar.katalogSirasi";
let catalogSort: CatalogSort = (() => {
  try {
    const v = localStorage.getItem(SORT_KEY);
    return v && v in CATALOG_SORT_LABEL ? (v as CatalogSort) : "ilgi";
  } catch {
    return "ilgi";
  }
})();

/** Katalog sonuçlarının sıralama seçicisi (yalnız katalogdan kitap ya da makale çıkınca görünür). */
function sortControl(): HTMLElement {
  const sel = h("select", { id: "catalog-sort", "aria-label": "Katalog sonuçlarını sırala" }, ...(Object.keys(CATALOG_SORT_LABEL) as CatalogSort[]).map((k) => h("option", { value: k }, CATALOG_SORT_LABEL[k]))) as HTMLSelectElement;
  sel.value = catalogSort;
  sel.onchange = () => {
    catalogSort = sel.value as CatalogSort;
    try {
      localStorage.setItem(SORT_KEY, catalogSort);
    } catch {
      /* yalnız bu oturum için */
    }
    renderResults();
    $("catalog-sort").focus();
  };
  return h("label", { class: "catalog-sort small muted" }, "Katalog sonuçları: ", sel);
}

let fieldsOpen = false;
/** Katalog sonuçlarından gizlenecek bilim alanları (isteğe bağlı) ve gizlenenlerin sayısı. */
function fieldControl(q: string): HTMLElement {
  const hidden = currentHidden();
  const change = (next: Iterable<Field>, focus: string) => {
    setHidden(next);
    renderResults();
    document.querySelector<HTMLElement>(focus)?.focus();
  };
  const preset = (label: string, id: string, fields: readonly Field[]) => {
    const on = fields.length === hidden.size && fields.every((f) => hidden.has(f));
    return h("button", { type: "button", id, class: on ? "chip on" : "chip", "aria-pressed": String(on), onclick: () => change(fields, `#${id}`) }, label);
  };
  const box = (f: Field) => {
    const c = h("input", { type: "checkbox", id: `alan-${f}`, checked: !hidden.has(f), onchange: () => change(c.checked ? [...hidden].filter((x) => x !== f) : [...hidden, f], `#alan-${f}`) });
    return h("label", {}, c, ` ${FIELDS[f]}`);
  };
  const box0 = h("details", { class: "catalog-fields small", id: "catalog-fields", open: fieldsOpen },
    h("summary", { class: "muted" }, hidden.size ? `Alanlar: ${hidden.size} alan gizli` : "Alanlar: hepsi"),
    h("div", { class: "chips" }, preset("Hepsi", "alan-hepsi", []), preset("İlahiyat ve beşerî bilimler", "alan-beseri", NOT_HUMANITIES)),
    h("div", { class: "field-boxes" }, ...FIELD_KEYS.map(box)),
    h("p", { class: "muted" }, "Alan, dergi adından ve başlıktan tahmin edilir; emin olunamayan kayıt hep gösterilir."));
  box0.ontoggle = () => (fieldsOpen = box0.open);
  const n = builtinHits(q).hidden;
  const note = fieldsUnavailable()
    ? h("div", { class: "r-more muted small fields-note" }, "Alan bilgisi indirilemedi; bütün sonuçlar gösteriliyor.")
    : n
      ? h("div", { class: "r-more muted small fields-note" }, `Gizli alanlardan ${n.toLocaleString("tr-TR")} sonuç gösterilmiyor. `, h("button", { type: "button", class: "link", onclick: () => (showAllOnce(q), renderResults()) }, "Bu aramada göster"))
      : null;
  return h("div", {}, box0, note);
}

/** Yerleşik veritabanının (DİA, Künye makale ve kitap katalogları) kütüphanede olmayan kayıtları: tek tıkla eklenir ve atıfa konur. */
function builtinRows(): { books: HTMLElement[]; articles: HTMLElement[]; dia: HTMLElement[] } {
  const q = parseQuick($<HTMLInputElement>("q").value).words;
  const found = builtinHits(q);
  const sorted = catalogSort !== "ilgi";
  const hits = { ...found, books: sortBooks(found.books, catalogSort).slice(0, sorted ? undefined : SHOWN), articles: sortArticles(found.articles, catalogSort).slice(0, sorted ? undefined : SHOWN) };
  const out = { books: [] as HTMLElement[], articles: [] as HTMLElement[], dia: [] as HTMLElement[] };
  if (!hits.dia.length && !hits.articles.length && !hits.books.length) return out;
  const have = new Set(S.items.filter((i) => !i.deleted).map((i) => builtinSource(i)).filter(Boolean));
  const row = (title: string, more: string, make: () => Item, warn?: string, open?: ArticleLink) => {
    const b = h("button", { type: "button", class: "outside", title: warn ? `Kontrol edilecek: ${warn}` : undefined }, h("div", { class: "r-title" }, `＋ ${title}`), h("div", { class: "r-more" }, more + (warn ? " · kontrol edilecek" : "")));
    b.onclick = () =>
      void run("Ekleniyor", async () => {
        const io = await import("./io.js");
        const [item] = await io.addParsed([make()]);
        if (!item) return;
        addSearchResult(item); // keeps a typed "1/45"
        $<HTMLInputElement>("q").value = "";
        search();
        setMessage(`Yerleşik veritabanından eklendi: ${creatorLine(item) || "—"}, ${titleOf(item)}.${warn ? ` Kontrol edilecek: ${warn}.` : ""} Sayfayı yazıp Ekle'ye basın.`, warn ? "warning" : "success");
      });
    return editableRow(b, make, "Yerleşik veritabanı kaydı", open);
  };
  for (const e of hits.dia) {
    if (have.has(`${DIA_CATALOG}#${e.n}`)) continue;
    const who = e.a.map((a) => [a[1], a[0]].filter(Boolean).join(" ")).join(", ");
    const where = [e.v && e.pg ? `${e.v}/${e.pg}` : e.v, e.y].filter(Boolean).join(", ");
    const diaOpen = e.pdf ? { title: "Matbu nüsha (PDF)", url: `https://cdn2.islamansiklopedisi.org.tr/dosya/${e.pdf}`, pdf: true } : e.web ? { title: "Tam metin (web)", url: `https://islamansiklopedisi.org.tr/${e.web}` } : undefined;
    out.dia.push(row(e.t, `${who || "—"} · DİA${where ? ` ${where}` : ""}`, () => diaItem(e), e.r?.join("; "), diaOpen));
  }
  for (const r of hits.articles) {
    if (have.has(`${ARTICLE_CATALOG}#${r[0]}`)) continue;
    const au = articleAuthors(r);
    const who = au.length ? `${au[0]![0]}${au.length > 2 ? " vd." : au.length === 2 ? ` – ${au[1]![0]}` : ""}` : "—";
    const vi = [r[6], r[7]].filter(Boolean).join("/");
    const tek = r[14] === "tek";
    out.articles.push(row(r[2], `${who} · ${r[3]}${vi ? ` ${vi}` : ""}${r[4] ? ` (${r[4]})` : ""}${r[11] ? " · DOI" : ""}${tek ? " · tek kaynak" : ""}`, () => articleItem(r), tek ? "tek kaynakta, künyeyi gözden geçirin" : undefined, articleLinks(r)[0]));
  }
  for (const r of hits.books) {
    if (have.has(`${BOOK_CATALOG}#${r[0]}`)) continue;
    const cr = bookCreators(r);
    const who = cr.length ? `${cr[0]!.lastName}${cr.length > 2 ? " vd." : cr.length === 2 ? ` – ${cr[1]!.lastName}` : ""}` : "—";
    const imprint = [r[4], r[3]].filter(Boolean).join(": ");
    const tek = r[12] === "tek";
    const disputes = bookDisputes(r);
    const warn = disputes.length
      ? `kaynaklar ayrılıyor: ${disputes.map(disputeText).join("; ")}; künyeyi kitabın kendisinden denetleyin`
      : tek ? "tek kaynakta, künyeyi gözden geçirin" : undefined;
    out.books.push(row(r[2], `${who} · ${imprint || "kitap"}${r[5] ? ` (${r[5]})` : ""}${r[9] ? " · ISBN" : ""}${disputes.length ? ` · ihtilaflı: ${disputes.map((d) => disputeLabel(d[0]).toLocaleLowerCase("tr")).join(", ")}` : tek ? " · tek kaynak" : ""}`, () => bookItem(r), warn));
  }
  // Sıralama yalnız en uygun adaylar içinde yapılır: eşleşen kaydın hepsi değilse açıkça söylenir.
  const more = (total: number, shown: number, what: string) =>
    total > shown
      ? h("div", { class: "r-more muted small" }, `Yerleşik veritabanında ${total.toLocaleString("tr-TR")} ${what} eşleşti; ${sorted ? `en uygun ${shown} aday ${CATALOG_SORT_LABEL[catalogSort].toLocaleLowerCase("tr")} sıralandı` : `ilk ${shown} gösteriliyor`}. Daraltmak için başlıktan bir sözcük ekleyin.`)
      : null;
  const mb = more(hits.bookTotal, hits.books.length, "kitap");
  if (mb) out.books.push(mb);
  const ma = more(hits.total, hits.articles.length, "makale");
  if (ma) out.articles.push(ma);
  return out;
}

function outsideOffer(): HTMLElement | null {
  const q = $<HTMLInputElement>("q").value.trim();
  if (!q) return null;
  const doi = cleanDoi(q);
  const isbn = doi ? null : /^[\dXx\s-]{10,17}$/.test(q) ? cleanIsbn(q) : null;
  let label = "";
  let add: (() => Promise<Item[]>) | null = null;
  if (doi || isbn) {
    label = doi ? `DOI ile bul, kütüphaneye ekle ve atıfa koy: ${doi}` : `ISBN ile bul, kütüphaneye ekle ve atıfa koy: ${isbn}`;
    add = async () => {
      const io = await import("./io.js");
      return io.addByIdentifier(doi ?? isbn!);
    };
  } else if (q.length > 35 && /[,.]/.test(q) && /\p{L}{3}/u.test(q)) {
    if (!freetext) {
      if (!freetextLoading) {
        freetextLoading = true;
        void import("../../core/freetext.js").then((m) => {
          freetext = m;
          renderResults();
        });
      }
      return null;
    }
    const r = freetext.parseReference(q);
    if (!r || !r.item.fields.title || (!r.item.creators.length && !r.item.fields.date)) return null;
    label = `Bu künyeyi kütüphaneye ekle ve atıfa koy: ${creatorLine(r.item) || "—"}, ${titleOf(r.item)}${r.item.fields.date ? ` (${r.item.fields.date})` : ""}`;
    add = async () => {
      const io = await import("./io.js");
      const { cut } = await import("../../core/handnotes.js");
      // The page at the end of a footnote reference goes to the citation.
      place = cut(q.replace(/\.$/, ""));
      return io.addParsed([r.item]);
    };
  }
  if (!add) return null;
  const go = add;
  let place: { volume?: string; locator?: string } = {};
  const li = h("button", { type: "button", class: "outside" }, h("div", { class: "r-title" }, `＋ ${label}`), h("div", { class: "r-more" }, "Kütüphanede yoksa eklenir (İSNAD düzeltmeleriyle); varsa var olan kullanılır."));
  li.onclick = () =>
    void run("Ekleniyor", async () => {
      const items = await go();
      for (const it of items) addToBasket(it);
      const last = S.basket[S.basket.length - 1];
      if (last && items.length === 1 && last.id === items[0]!.key && (place.locator || place.volume)) {
        if (place.locator) last.locator = place.locator;
        if (place.volume && !OWN_VOLUME.has(items[0]!.itemType)) last.volume = place.volume;
        renderBasket();
      }
      $<HTMLInputElement>("q").value = "";
      search();
      if (items.length) setMessage(`Atıfa eklendi: ${creatorLine(items[0]!) || "—"}, ${titleOf(items[0]!)}. Sayfayı yazıp Ekle'ye basın.`, "success");
    });
  return li;
}

// ---------------------------------------------------------------- haricî kaynaklar (W3.02, üçüncü katman)

type Haric = typeof import("../../core/haricarama.js");
/** Son haricî arama: yalnız aynı sorgu için gösterilir; sorgu değişince düğme yeniden çıkar. */
let external: { query: string; loading: boolean; result?: import("../../core/haricarama.js").ExternalResult; error?: string } | null = null;
/** Bu oturumda kütüphaneye alınan haricî sonuçlar (kaynak:kimlik): önbellekteki sonuçta yeniden önerilmez. */
const externalTaken = new Set<string>();

/** Kütüphanenin ve bu sorguda yerleşik katalogdan gelen kayıtların anahtarları (DOI, ISBN, başlık+yıl). */
function knownKeys(m: Haric, q: string): Set<string> {
  const keys = new Set<string>();
  for (const it of S.items) if (!it.deleted) for (const k of m.itemKeys(it)) keys.add(k);
  const hits = builtinHits(q);
  for (const r of hits.books) for (const k of m.itemKeys(bookItem(r))) keys.add(k);
  for (const r of hits.articles) for (const k of m.itemKeys(articleItem(r))) keys.add(k);
  return keys;
}

function externalSearch(q: string): void {
  external = { query: q, loading: true };
  renderResults();
  void (async () => {
    const t0 = performance.now();
    try {
      const m = await import("../../core/haricarama.js");
      const result = await m.searchExternal(q, knownKeys(m, q));
      if (external?.query === q) external = { query: q, loading: false, result };
      record({ name: "haricî arama", at: Math.round(t0), ms: performance.now() - t0, wordMs: 0, syncs: 0, detail: { sonuç: result.hits.length, süzülen: result.dropped, hata: result.failed.length } });
    } catch (e) {
      if (external?.query === q) external = { query: q, loading: false, error: e instanceof Error ? e.message : String(e) };
    }
    if (external?.query === q) renderResults();
  })();
}

const EXTERNAL_NAME: Record<string, string> = { crossref: "Crossref", k10plus: "K10plus" };

function externalOpen(source: string, id: string): { url: string; title: string } | undefined {
  if (source === "crossref") return { url: `https://doi.org/${encodeURI(id)}`, title: "Yayıncı sayfası (DOI)" };
  if (/^\d{8,10}[\dXx]?$/.test(id)) return { url: `https://opac.k10plus.de/DB=2.1/PPNSET?PPN=${id}`, title: "K10plus kaydı" };
  return undefined;
}

/** Üçüncü katman: düğme, bekleme satırı ya da sonuçlar. Haricî istek yalnız düğmeyle gider. */
function externalBlock(q: string): HTMLElement[] {
  if (!q || cleanDoi(q) || (/^[\dXx\s-]{10,17}$/.test(q) && cleanIsbn(q)) || q.length > 120) return [];
  if (!external || external.query !== q) {
    if (!q.match(/\p{L}{2,}/gu) || (q.match(/\p{L}{2,}/gu)!.length < 2 && !/\p{L}{5,}/u.test(q))) return [];
    if (typeof navigator !== "undefined" && navigator.onLine === false) return [h("div", { class: "r-more muted small ext-offline" }, "Çevrimdışı: haricî kaynaklarda arama yapılamıyor.")];
    const b = h("button", { type: "button", class: "outside ext-search" }, h("div", { class: "r-title" }, "Çevrimiçi ara: Crossref ve K10plus"), h("div", { class: "r-more" }, "Aradığınız burada yoksa. Yalnız arama sözcükleri bu iki servise gönderilir; sonuçlar doğrulanmamıştır."));
    b.onclick = () => externalSearch(q);
    return [b];
  }
  if (external.loading) return [h("div", { class: "r-more muted small ext-wait", role: "status" }, "Crossref ve K10plus'ta aranıyor…")];
  if (external.error) return [h("div", { class: "r-more warning small ext-fail" }, `Haricî arama yapılamadı: ${external.error}`)];
  const r = external.result!;
  const rows = r.hits.filter((hit) => !externalTaken.has(`${hit.source}:${hit.id}`)).map((hit) => {
    const it = hit.item;
    const name = EXTERNAL_NAME[hit.source] ?? hit.source;
    const where = [containerOf(it), [it.fields.place, it.fields.publisher].filter(Boolean).join(": ")].filter(Boolean).join(" · ");
    const more = `${creatorLine(it) || "—"}${where ? ` · ${where}` : ""}${yearOf(it) ? ` (${yearOf(it)})` : ""} · ${itemTypeLabel(it.itemType)} · ${name}`;
    const make = () => {
      externalTaken.add(`${hit.source}:${hit.id}`);
      return structuredClone(it);
    };
    const b = h("button", { type: "button", class: "outside ext-row" }, h("div", { class: "r-title" }, `＋ ${titleOf(it)}`), h("div", { class: "r-more" }, `${more} · doğrulanmadı`));
    b.onclick = () =>
      void run("Ekleniyor", async () => {
        const io = await import("./io.js");
        const [item] = await io.addParsed([make()]);
        if (!item) return;
        addSearchResult(item);
        $<HTMLInputElement>("q").value = "";
        search();
        setMessage(`${name} kaydından eklendi: ${creatorLine(item) || "—"}, ${titleOf(item)}. Kayıt doğrulanmadı; künyeyi kaynağın kendisinden denetleyin. Sayfayı yazıp Ekle'ye basın.`, "warning");
      });
    return editableRow(b, make, `${name} kaydı`, externalOpen(hit.source, hit.id));
  });
  const notes: HTMLElement[] = [];
  for (const f of r.failed) notes.push(h("div", { class: "r-more warning small ext-fail" }, `${EXTERNAL_NAME[f.source] ?? f.source} yanıt vermedi (${f.error}).`));
  if (!rows.length) notes.push(h("div", { class: "r-more muted small ext-none" }, `Haricî kaynaklarda yeni sonuç yok${r.dropped ? ` (${r.dropped} sonuç arama sözcüklerinin hepsini içermediği için gösterilmedi)` : ""}.`));
  return [groupHead("Haricî kaynaklar · doğrulanmadı", rows.length, "div"), ...rows, ...notes];
}

function renderResults(): void {
  const inBasket = new Set(S.basket.map((b) => b.id));
  const offer = results.length < 3 ? outsideOffer() : null;
  // Not in the library yet: the catalog's and the built-in database's books, articles and encyclopedia entries apart.
  const built = builtinRows();
  const books = [...catalogRows(), ...built.books];
  const rows = (el: HTMLElement[]) => el.filter((x) => !x.classList.contains("r-more")).length;
  const section = (title: string, el: HTMLElement[]) => (rows(el) ? [groupHead(`${title} · kütüphanede yok`, rows(el), "div"), ...el] : []);
  const extQ = parseQuick($<HTMLInputElement>("q").value).words.trim();
  const sortable = built.books.length + built.articles.length > 0;
  const words = parseQuick($<HTMLInputElement>("q").value).words;
  const fielded = sortable || builtinHits(words).hidden > 0;
  $("outside-offer").replaceChildren(...(offer ? [offer] : []), ...(sortable ? [sortControl()] : []), ...(fielded ? [fieldControl(words)] : []), ...section("Kitaplar", books), ...section("Makaleler", built.articles), ...section("Ansiklopedi maddeleri (DİA)", built.dia), ...(offer ? [] : externalBlock(extQ)));
  // Keep headings outside the selectable options for keyboard navigation.
  const grouped = Boolean($<HTMLInputElement>("q").value.trim());
  const count = new Map<string, number>();
  const groups = results.map((item, i) => (!grouped && suggestions[i]?.group) || kindOf(item.itemType));
  for (const group of groups) count.set(group, (count.get(group) ?? 0) + 1);
  const out: HTMLElement[] = [];
  results.forEach((item, i) => {
    const kind = groups[i]!;
    if (groups[i - 1] !== kind) out.push(groupHead(kind, count.get(kind)!));
    const li = resultRow(item, { role: "option", "aria-selected": String(i === cursor), class: inBasket.has(item.key) ? "in-basket" : "" });
    const uses = !grouped && suggestions[i]?.count;
    if (uses) li.querySelector(".r-author")?.append(` · ${uses} atıf`);
    // Katalogdan eklenmiş kitap da burada düzeltilir (müellif adını kısaltmak, baskıyı düzeltmek).
    const edit = h("button", { type: "button", class: "link r-edit", title: "Künyeyi düzenle (sağ tık da olur)" }, "Düzenle");
    edit.onclick = (e) => {
      e.stopPropagation();
      openEditor(item.key);
    };
    li.querySelector(".r-more")?.append(" ", edit);
    if (item.itemType === "book") {
      // Künye ID (W3.04): bu eserin kütüphanedeki ve katalogdaki öteki baskıları.
      const eds = h("button", { type: "button", class: "link r-editions", title: "Bu eserin bilinen baskıları; bu belgede kullanılacak baskıyı seçin" }, "Baskılar");
      eds.onclick = (e) => {
        e.stopPropagation();
        openEditions(item);
      };
      li.querySelector(".r-more")?.append(" ", eds);
    }
    li.oncontextmenu = (e) => {
      e.preventDefault();
      openEditor(item.key);
    };
    li.onclick = (e) => {
      cursor = i;
      addSearchResult(item);
      if (e.detail === 2) void insert();
    };
    out.push(li);
  });
  $("results").replaceChildren(...out);
  $("empty-library").hidden = S.items.some((i) => !i.deleted);
}

function moveCursor(by: number): void {
  if (!results.length) return;
  cursor = (cursor + by + results.length) % results.length;
  const rows = $("results").querySelectorAll('[role="option"]');
  for (let i = 0; i < rows.length; i++) rows[i]!.setAttribute("aria-selected", String(i === cursor));
  rows[cursor]?.scrollIntoView({ block: "nearest" });
}

function newRef(item: Item): CiteRef {
  const name = item.itemType === "dictionaryEntry" && citeMode(item) === "sozluk" ? item.fields.title?.trim() : "";
  return { id: item.key, ...(name && { madde: name }) };
}

export function addToBasket(item: Item): void {
  if (!S.basket.some((b) => b.id === item.key)) S.basket.push(newRef(item));
  S.basketDirty = true;
  renderBasket();
  renderResults();
}

/** A new page from the same work must not replace the page already in Word. */
function addSearchResult(item: Item): void {
  const { locator, volume, label } = parseQuick($<HTMLInputElement>("q").value);
  if (!locator) return addToBasket(item);
  const existing = S.editing ? doc().citations[S.editing]?.items ?? [] : [];
  const ref = S.basket.find((b) => b.id === item.key);
  if (ref && existing.some((b) => b.id === item.key)) {
    if (S.basket.some((b) => b.id === item.key && b.locator === locator && b.volume === volume && b.label === label)) return;
    S.basket.push({ ...newRef(item), locator, ...(volume && { volume }), ...(label && { label }) });
  } else {
    const next = ref ?? newRef(item);
    next.locator = locator;
    if (volume) next.volume = volume;
    if (label) next.label = label;
    if (!ref) S.basket.push(next);
  }
  S.basketDirty = true;
  renderBasket();
  renderResults();
}

export function renderBasket(): void {
  // Editing: the section stays when every work is removed, so the citation can be deleted.
  $("basket-section").hidden = S.basket.length === 0 && !S.editing;
  const deleting = Boolean(S.editing) && S.basket.length === 0;
  const extending = S.editing && S.basket.length > (doc().citations[S.editing]?.items.length ?? 0);
  $("insert").textContent = deleting ? "Atıfı sil" : extending ? "Atfa ekle" : S.editing ? "Atıfı güncelle" : "Atıf ekle";
  $("insert").classList.toggle("danger", deleting);
  $("insert").classList.toggle("primary", !deleting);
  $("preview").textContent = deleting ? "Atıf metinden silinecek. Dipnotta başka yazı yoksa dipnot da silinir." : $("preview").textContent;
  $("edit-bar").hidden = !S.editing;
  const ol = $("basket");
  ol.replaceChildren();
  joints = [];
  S.basket.forEach((ref, i) => {
    const w = work(ref.id);
    // Journals and encyclopedias: the record's Cilt is the container's, printed by the style ("13/490").
    const mode = ref.dictionary ? "sozluk" : citeMode(w);
    const recordVolume = w?.fields.volume?.trim();
    const showVolume = !(recordVolume && OWN_VOLUME.has(w!.itemType));
    const set = (field: keyof CiteRef, value: string | boolean) => {
      const r = ref as unknown as Record<string, unknown>;
      if (value || field === "madde") r[field] = value;
      else delete r[field];
      S.basketDirty = true;
      schedulePreview();
    };
    const enter = (e: KeyboardEvent) => {
      if (e.key === "Enter") {
        e.preventDefault();
        void insert();
      }
    };
    const label = picker(LOCATOR_LABELS.map(([value, label]) => ({ value, label })), ref.label ?? "page", (v) => set("label", v === "page" ? "" : v), { label: "Yer türü", filter: false });
    const vol = h("input", { placeholder: mode === "sozluk" ? "Cilt" : recordVolume ?? "Cilt", value: ref.volume ?? "", class: "vol", "aria-label": "Cilt", oninput: () => set("volume", vol.value.trim()), onkeydown: enter });
    const loc = h("input", { placeholder: "Sayfa, ör. 45 veya 45-47", value: ref.locator ?? "", "aria-label": "Sayfa", "data-f": "locator", oninput: () => set("locator", loc.value.trim()), onkeydown: enter });
    const joint = h("div", { class: "chips prefix-chips joint", role: "group", "aria-label": "Önceki kaynaktan ayıran işaret" });
    const setPrefix = (v: string) => {
      // Set from now on: citations written before keep the semicolon they have.
      if (v.trim()) ref.before ??= "auto";
      else delete ref.before;
      set("prefix", v);
      drawJoints();
    };
    const prefix = h("input", { placeholder: "Ön ek (ör. bk.)", value: ref.prefix ?? "", "data-f": "prefix", oninput: () => setPrefix(prefix.value) });
    joints.push(joint);
    const suffix = h("input", { placeholder: "Arka ek", value: ref.suffix ?? "", oninput: () => set("suffix", suffix.value) });
    const hide = h("input", { type: "checkbox", checked: Boolean(ref["suppress-author"]), onchange: () => set("suppress-author", hide.checked) });
    ol.append(
      h(
        "li",
        {},
        h(
          "div",
          { class: "b-head" },
          h("span", { class: "b-title" }, w ? `${creatorLine(w) || "—"}, ${w.fields.dictionaryTitle || titleOf(w)} (${yearOf(w) || "ts."})` : `${ref.id} (kütüphanede yok)`),
          h(
            "span",
            {},
            h("button", { type: "button", class: "icon-btn", title: "Yukarı", onclick: () => (i > 0 && ([S.basket[i - 1], S.basket[i]] = [S.basket[i]!, S.basket[i - 1]!], renderBasket())) }, "↑"),
            h("button", { type: "button", class: "icon-btn", title: "Çıkar", onclick: () => (S.basket.splice(i, 1), (S.basketDirty = true), renderBasket(), renderResults()) }, "✕"),
          ),
        ),
        locatorRow(ref, mode, { label, vol, loc, showVolume, set, enter }),
        lastPlaceHint(ref, mode, showVolume),
        editionHint(ref, w),
        mode === "sozluk" ? h("button", { type: "button", class: "link", onclick: () => {
          S.basket.push({ id: ref.id, madde: "", ...(ref.dictionary && { dictionary: true }) });
          S.basketDirty = true;
          renderBasket();
          $("basket").querySelector<HTMLInputElement>('li:last-child [data-f="madde"]')?.focus();
        } }, "+ Aynı sözlükten madde ekle") : null,
        w?.itemType === "book" && (mode === "normal" || ref.dictionary) ?
          h("button", { type: "button", class: "link", onclick: () => {
            if (ref.dictionary) {
              delete ref.dictionary;
              delete ref.madde;
            } else {
              ref.dictionary = true;
              ref.madde = "";
            }
            S.basketDirty = true;
            renderBasket();
            if (ref.dictionary) ol.children[i]?.querySelector<HTMLInputElement>('[data-f="madde"]')?.focus();
          } }, ref.dictionary ? "Kitap atfına dön" : "Sözlük maddesi ekle") : null,
        recordIssues(w),
        recordVolume && showVolume && mode === "normal" ? h("p", { class: "muted small" }, ref.volume ? `Atıftaki cilt (${ref.volume}) kullanılır; kayıttaki cilt (${recordVolume}) bu eserin atıflarında yazılmaz.` : `Kayıtta Cilt: ${recordVolume}. Cilt kutusu boş kalırsa atıfta "${recordVolume}/sayfa" yazılır.`) : null,
        h(
          "div",
          { class: "chips prefix-chips" },
          ...prefixChoices().map((p) =>
            h("button", {
              type: "button",
              class: (ref.prefix ?? "").trim() === p ? "chip on" : "chip",
              title: `Ön ek: ${p}`,
              onclick: () => {
                const next = (ref.prefix ?? "").trim() === p ? "" : p;
                setPrefix(next);
                prefix.value = next;
                renderBasket();
              },
            }, p),
          ),
        ),
        joint,
        h("details", { open: Boolean(ref.prefix && !prefixChoices().includes(ref.prefix.trim())) || Boolean(ref.suffix) || Boolean(ref["suppress-author"]) }, h("summary", { class: "muted" }, "Ön ek, arka ek, yazar"), h("div", { class: "b-extra" }, prefix, suffix), h("div", { class: "b-flags" }, h("label", {}, hide, " Yazarı gizle"))),
      ),
    );
  });
  drawJoints();
  schedulePreview();
}

/** The sign before each prefixed work after the first: Künye's choice, or the user's. */
let joints: HTMLElement[] = [];
let noteStyle = true;
function drawJoints(): void {
  const signs = joiners(S.basket);
  joints.forEach((box, i) => {
    const ref = S.basket[i];
    box.hidden = !noteStyle || i === 0 || !ref?.prefix?.trim();
    if (box.hidden || !ref) return box.replaceChildren();
    const auto = signs[i] === "." ? "nokta" : "noktalı virgül";
    const now = ref.before ?? ";";
    box.replaceChildren(h("span", { class: "muted small" }, "Önceki kaynaktan sonra: "), ...([["auto", now === "auto" ? `Otomatik: ${auto}` : "Otomatik"], [".", "Nokta"], [";", "Noktalı virgül"]] as const).map(([v, label]) =>
      h("button", { type: "button", class: now === v ? "chip on" : "chip", "aria-pressed": String(now === v), title: v === "auto" ? "Ön ek yeni cümle açıyorsa nokta ve büyük harf, önceki kaynağı sürdürüyorsa noktalı virgül" : v === "." ? "Yeni cümle: nokta, ön ek büyük harfle" : "Aynı cümle: noktalı virgül", onclick: () => {
        ref.before = v;
        S.basketDirty = true;
        drawJoints();
        schedulePreview();
      } }, label)));
  });
}

/**
 * Dipnot hafızası: the place of this work's last citation, offered while the place is empty.
 * Never filled in by itself: the user sees it and clicks.
 */
function lastPlaceHint(ref: CiteRef, mode: string, showVolume: boolean): HTMLElement | null {
  if (mode !== "normal" || ref.locator || ref.volume) return null;
  const m = hafiza.works[ref.id];
  const place = lastPlace(hafiza, ref.id);
  if (!m || !place) return null;
  return h("p", { class: "muted small last-place" }, "Bu eserin son atfı: ",
    h("button", { type: "button", class: "chip", title: "Son atıftaki cilt ve sayfayı bu atfa yaz", onclick: () => {
      if (m.volume && showVolume) ref.volume = m.volume;
      if (m.locator) ref.locator = m.locator;
      if (m.label) ref.label = m.label;
      S.basketDirty = true;
      renderBasket();
      $("basket").querySelector<HTMLInputElement>('[data-f="locator"]')?.select();
    } }, place),
    m.volume ? h("button", { type: "button", class: "chip", title: "Yalnız son cildi yaz; sayfayı siz girin", onclick: () => {
      if (showVolume) ref.volume = m.volume;
      S.basketDirty = true;
      renderBasket();
      $("basket").querySelector<HTMLInputElement>('[data-f="locator"]')?.focus();
    } }, `yalnız c. ${m.volume}`) : null);
}

/** What İSNAD finds wrong in the record being cited (missing publisher, title in capitals …): fix it before it goes into the thesis. */
function recordIssues(w: Item | undefined): HTMLElement | null {
  if (!w || !S.byKey.has(w.key)) return null;
  const issues = [...checkItem(w), ...personIssues(w)].filter((i) => i.level !== "info");
  if (!issues.length) return null;
  const errors = issues.filter((i) => i.level === "error").length;
  const shortMsg = (m: string) => (m.length > 70 ? `${m.slice(0, 70)}…` : m);
  return h(
    "p",
    { class: `small basket-warn${errors ? " error" : ""}` },
    `Künyede ${issues.length} ${errors ? "sorun" : "uyarı"}: ${issues.slice(0, 2).map((i) => shortMsg(i.message)).join(" · ")}${issues.length > 2 ? " …" : ""} `,
    h("button", { type: "button", class: "link", onclick: () => openEditor(w.key) }, "Künyeyi düzelt"),
  );
}

/** One-click prefixes: İSNAD's "bk.", "krş." (in English "see", "cf.", ISNAD Citation Style 2nd ed.). */
function prefixChoices(): string[] {
  return /^en/.test(doc().locale) ? ["see", "cf.", "see also", "for more information see"] : ["bk.", "krş.", "ayrıca bk.", "geniş bilgi için bk."];
}

/** The locator boxes: olağan cilt/sayfa, or İSNAD's hadith and dictionary systems. */
function locatorRow(
  ref: CiteRef,
  mode: ReturnType<typeof citeMode>,
  p: { label: HTMLElement; vol: HTMLInputElement; loc: HTMLInputElement; showVolume: boolean; set: (f: keyof CiteRef, v: string | boolean) => void; enter: (e: KeyboardEvent) => void },
): HTMLElement {
  const box = (field: keyof CiteRef, placeholder: string, cls = "") => {
    const el = h("input", { placeholder, value: String(ref[field] ?? ""), class: cls, "aria-label": placeholder, "data-f": field, onkeydown: p.enter });
    el.oninput = () => p.set(field, el.value.trim());
    return el;
  };
  const hint = (t: string) => h("p", { class: "muted small mode-hint" }, t);
  switch (mode) {
    case "hadis-bab":
      return h("div", {}, h("div", { class: "b-loc three-even" }, box("kitab", "Kitâb (ör. Menâḳıb)"), box("bab", "Bâb no"), box("hadisNo", "Hadis no")), hint("İSNAD: “Kitâb”, Bâb (No. hadis). Sonraki atıflarda eserin adı yazılmaz."));
    case "hadis-no":
      return h("div", {}, h("div", { class: "b-loc three-even" }, box("kitab", "Kitâb (ör. Ticârât)"), box("bab", "Hadis no"), box("paren", "Cilt/sayfa")), hint("İSNAD: “Kitâb”, Hadis no. Cilt/sayfa isteğe bağlı, parantez içinde yazılır."));
    case "hadis-cilt":
      return h("div", {}, h("div", { class: "b-loc three-even" }, p.vol, p.loc, box("hadisNo", "Hadis no")), hint("İSNAD: Cilt/Sayfa (No. hadis)."));
    case "kuran": {
      const sel = picker([{ value: "", label: "Sûre seçin" }, ...SURES.map(([n, , short]) => ({ value: String(n), label: `${n} ${short}` }))], ref.sure ?? "", (v) => p.set("sure", v), { label: "Sûre", f: "sure" });
      return h("div", {}, h("div", { class: "b-loc" }, sel, box("ayet", "Âyet (ör. 2 veya 2-4)")), hint("İSNAD: Sûre adı sûre no/âyet (el-Enfâl 8/2). Sonraki atıflarda yalnız sûre ve âyet yazılır."));
    }
    case "incil": {
      const sel = picker(
        [
          { value: "", label: "Kitap seçin" },
          ...BIBLE_BOOKS.map(([tr, ab]) => ({ value: ab, label: `${ab} ${tr}`, group: "Türkçe" })),
          ...BIBLE_BOOKS.map(([, , en, ab]) => ({ value: `${ab}`, label: `${ab} ${en}`, group: "İngilizce" })),
        ],
        ref.kitap ?? "",
        (v) => p.set("kitap", v),
        { label: "Kitap", f: "kitap" },
      );
      return h("div", {}, h("div", { class: "b-loc three-even" }, sel, box("bab", "Bab"), box("cumle", "Cümle (ör. 10-12)")), hint("İSNAD: Kitap kısaltması Bab:Cümle (Yar.1:12). Sonraki atıflarda yalnız bu yazılır."));
    }
    case "sozluk": {
      const name = box("madde", "Ör. delîl");
      name.setAttribute("aria-label", "Madde adı");
      name.dir = "auto";
      name.value = ref.madde ?? defaultHeadword(ref);
      return h("div", {}, h("label", { class: "field" }, "Madde adı", name),
        h("div", { class: "b-loc" }, p.vol, p.loc),
        hint("İlk atıfta tam künye, sonrakilerde yazar, “madde”, cilt/sayfa yazılır."));
    }
    default:
      return h("div", { class: p.showVolume ? "b-loc three" : "b-loc" }, p.label, p.showVolume ? p.vol : null, p.loc);
  }
}

let previewTimer = 0;
let previewVersion = 0;
function schedulePreview(): void {
  window.clearTimeout(previewTimer);
  const version = ++previewVersion;
  if (S.basket.length) previewTimer = window.setTimeout(() => void preview(version), 60);
}

async function preview(version: number): Promise<void> {
  if (!S.basket.length) return;
  try {
    const r = await getRenderer();
    if (version !== previewVersion || !S.basket.length) return;
    if (noteStyle !== r.meta.note) {
      noteStyle = r.meta.note;
      drawJoints();
    }
    const t0 = performance.now();
    const refs = citationAdditions([], S.basket);
    const items: Record<string, Item> = {};
    for (const { id } of refs) {
      const w = work(id);
      if (w) items[id] = w;
    }
    const cited = previewMap(doc(), items, refs, S.editing, r.meta.isnad, r.language);
    const p = $("preview");
    const t1 = performance.now();
    const html = r.previewWithItems(cited, r.meta.isnad ? withSameAuthor(refs, items, r.language) : refs);
    const t2 = performance.now();
    record({ name: "atıf önizleme", at: Math.round(t0), ms: t2 - t0, wordMs: 0, syncs: 0, detail: { kaynak: S.basket.length, eserler: t1 - t0, biçimleme: t2 - t1 } });
    p.replaceChildren(...htmlToSegments(html).map((seg) => h(seg.italic ? "i" : "span", { style: seg.bold ? "font-weight:bold" : undefined }, seg.text)));
  } catch (e) {
    if (version !== previewVersion) return;
    $("preview").textContent = e instanceof Error ? e.message : String(e);
  }
}

/**
 * Kısayol "Son kaynağı an": bu oturumda en son atıf yapılan eser sepete girer,
 * imleç sayfa alanına gelir; sayfa yazılıp Enter'la eklenir. Oturumda atıf yoksa
 * false döner (bir eser tahmin edilmez).
 */
export function citeLast(): boolean {
  recent();
  const last = suggestions.find((row) => row.group === "Son kullanılanlar")?.item;
  if (!last) return false;
  clearBasket();
  addToBasket(last);
  $("basket").querySelector<HTMLInputElement>("input")?.focus();
  return true;
}

/**
 * Künye Komut: these works and places become the citation and go into Word at once. A second one
 * given while the first is still being written waits for it; it used to be lost without a word.
 * True when it was written.
 */
let citing: Promise<unknown> = Promise.resolve();
export function citeNow(refs: CiteRef[]): Promise<boolean> {
  const next = citing.then(() => citeOne(refs));
  citing = next.catch(() => undefined);
  return next;
}

async function citeOne(refs: CiteRef[]): Promise<boolean> {
  while (inserting) await inserting.catch(() => undefined);
  S.basket = refs.map((r) => ({ ...r }));
  S.editing = null;
  S.basketDirty = true;
  renderBasket();
  await insert(true);
  // A citation that could not be written stays in the basket.
  return !S.basket.length;
}

/** The citation these works and places would give here (Künye Komut's preview). No Word call. */
export async function previewText(refs: CiteRef[]): Promise<string> {
  const r = await getRenderer();
  const items: Record<string, Item> = {};
  for (const { id } of refs) {
    const w = work(id);
    if (w) items[id] = w;
  }
  const cited = previewMap(doc(), items, refs, null, r.meta.isnad, r.language);
  return htmlToSegments(r.previewWithItems(cited, r.meta.isnad ? withSameAuthor(refs, items, r.language) : refs)).map((s) => s.text).join("");
}

export function clearBasket(): void {
  S.basket = [];
  S.editing = null;
  S.basketDirty = false;
  renderBasket();
  renderResults();
}

/** Removes the citation under edit from the document (its note too when nothing else is in it). */
export async function deleteEditing(): Promise<void> {
  const id = S.editing;
  if (!id) return;
  await run("Atıf siliniyor", async () => {
    const what = await serial(() => word.deleteCitation(id));
    clearBasket();
    await refresh(false, true);
    setMessage(what === "note" ? "Atıf ve dipnotu silindi; sonraki atıflar güncellendi." : what === "citation" ? "Atıf silindi; dipnottaki diğer yazı yerinde." : "Atıf belgede bulunamadı.", what === "none" ? "warning" : "success");
  });
}

function defaultHeadword(ref: CiteRef): string {
  const item = work(ref.id);
  return item?.itemType === "dictionaryEntry" ? item.fields.title?.trim() ?? "" : "";
}

let inserting: Promise<void> | null = null;

/** `back`: given from the keyboard; a new citation done, the cursor and the keyboard return to the text. */
export async function insert(back = false): Promise<void> {
  if (inserting) return;
  inserting = insertOnce(back && word.canReturnToText());
  try {
    await inserting;
  } finally {
    inserting = null;
  }
}

/** After an insert the search box is ready for the next work, unless Künye Komut was opened meanwhile. */
function focusSearch(): void {
  if ($("komut").hidden) $<HTMLInputElement>("q").focus();
}

const EDITED = "Bu atfın metni Word'de elle değiştirilmiş; kaynak eklenirse o değişiklik silinirdi, bu yüzden eklenmedi. Denetim'de \"Künye'nin metnine dön\"ü seçip yeniden ekleyin ya da kaynağı yeni bir atıf olarak yazın.";
const KEPT = "Bu dipnotun metni olduğu gibi korunuyor. Kaynak eklemek için önce Denetim'de bu atıfta \"Künye'nin metnine dön\"ü seçin.";

async function insertOnce(back: boolean): Promise<void> {
  if (S.editing && !S.basket.length) return deleteEditing();
  if (!S.basket.length) {
    const top = results[cursor];
    if (!top) return;
    addSearchResult(top);
  }
  const missing = S.basket.findIndex((ref) => {
    const item = work(ref.id);
    return (ref.dictionary || isDictionary(item)) && !(ref.madde ?? defaultHeadword(ref)).trim();
  });
  if (missing >= 0) {
    setMessage("Sözlük atfı için madde adını girin.", "warning");
    $("basket").children[missing]?.querySelector<HTMLInputElement>('[data-f="madde"]')?.focus();
    return;
  }
  const editing = Boolean(S.editing);
  await run(S.editing ? "Atıf güncelleniyor" : "Atıf ekleniyor", async () => {
    const r = await getRenderer();
    const d = doc();
    const refs = citationAdditions([], S.basket).map((b) => ({ ...b }));
    const works: Record<string, Item> = {};
    for (const b of refs) {
      const w = work(b.id);
      if (w) works[b.id] = w;
    }
    if (S.editing) {
      const id = S.editing;
      if (refs.length > (d.citations[id]?.items.length ?? 0)) {
        let point = await serial(() => word.insertionPoint()).catch(() => null);
        if (point?.joinWith && point.joinWith !== id && d.citations[point.joinWith]) {
          setMessage("İmleç şimdi başka bir atıfta. Bu kaynağı eklemek istediğiniz atfa tıklayıp yeniden Atfa ekle'ye basın.", "warning");
          return;
        }
        // The button says which citation grows: when the cursor has left it, Word goes back to it.
        if (point?.joinWith !== id) {
          if (!(await serial(() => word.selectCitation(id)))) {
            setMessage("Düzenlenen atıf belgede bulunamadı: silinmiş ya da kopyalanmış olabilir. Atfa yeniden tıklayın; yeni bir atıf için Yeni atıf'a basın.", "warning");
            return;
          }
          point = await serial(() => word.insertionPoint()).catch(() => null);
        }
        if (point?.joinWith === id && !canExtend(d, id, point.citationText ?? "")) {
          setMessage(d.citations[id]?.override !== undefined ? KEPT : EDITED, "warning");
          return;
        }
      }
      const released = releaseChanged(d, id, refs);
      putCitation(d, id, refs, works);
      await refresh(false, true);
      setMessage(released ? "Atıf güncellendi. Bu dipnotun korunan eski metni yerine Künye'nin metni yazıldı; eski metin için Word'de Geri Al." : "Atıf güncellendi.", "success");
    } else {
      // Keep the existing citation id so the selected style formats the combined group.
      // Konum okunamazsa (Word hata verir ya da bazı Word sürümlerinde sonuç boş döner) atıf her
      // zamanki gibi yeni dipnot olur; birleştirme yalnız konum kesin bilindiğinde yapılır.
      const point = await serial(() => word.insertionPoint()).catch(() => null);
      const joinWith = point && typeof point.joinWith === "string" ? point.joinWith : null;
      const target = joinWith && d.citations[joinWith] ? joinWith : null;
      const inNote = point?.inNote === true;
      if (target && point) {
        if (!canExtend(d, target, point.citationText ?? "")) {
          setMessage(d.citations[target]?.override !== undefined ? KEPT : EDITED, "warning");
          return;
        }
        const existing = d.citations[target]!.items;
        const additions = citationAdditions(existing, refs);
        if (!additions.length) {
          setMessage("Bu kaynak zaten atıfta bulunuyor. Farklı bir sayfa ekleyebilirsiniz.", "info");
          return;
        }
        putCitation(d, target, [...existing, ...additions], works);
        await refresh(false, true);
        const typed = /[;,]/.test(point.separator ?? "");
        const cleaned = !typed || await serial(() => word.insertionPoint(point)).then(
          (p) => p.joinWith === target && p.separator === point.separator, () => false);
        if (cleaned) setMessage("Yeni kaynak önceki atfa eklendi.", "success");
        else setMessage("Kaynak eklendi. Elle yazdığınız ayıracı kontrol edin.", "warning");
        recentKeys = rememberWorks(recentKeys, additions);
        rememberCited(additions);
        clearBasket();
        $<HTMLInputElement>("q").value = "";
        search();
        focusSearch();
        if (back) await word.returnToText();
        return;
      }
      const id = newCitationId();
      const cited = previewMap(d, works, refs, null, r.meta.isnad, r.language);
      const segments = htmlToSegments(r.previewWithItems(cited, r.meta.isnad ? withSameAuthor(refs, works, r.language) : refs));
      putCitation(d, id, refs, works);
      // Inside a note Word allows no new note: the citation is written in place.
      const want = r.meta.note && !inNote ? (d.notes ?? "footnote") : "text";
      // Written at once as a first citation; the refresh then puts it in order (first/later, a.mlf.).
      const where = await measure("atıf ekleme: Word'e yazma", () => serial(() => word.insertCitation(id, segments, want, typeof point?.place === "string" ? point.place : undefined, back)), (w) => ({ yer: w }));
      word.enableAutoOpen();
      // Hızlı yazım, or a long document still being prepared in the background: the citation
      // stays provisional (told in the banner, kept in the document) and is put in order later.
      const provisional = d.updateMode === "hizli" || isWarming();
      if (provisional) {
        await markPending(id);
        if (d.updateMode === "hizli") deferRefresh();
        else void refresh(false, true).catch(() => undefined);
      } else await measure("atıf ekleme: ardından güncelleme", () => refresh(false, true));
      if (provisional) setMessage("Atıf eklendi; biçimi geçici (üstteki bildirime bakın).", "info");
      else if (inNote) setMessage("Atıf imlecin bulunduğu dipnota eklendi.", "success");
      else if (want !== "text" && where === "text") setMessage("Bu Word sürümü dipnot eklemeye izin vermiyor; atıf metne eklendi.", "warning");
      else setMessage("", "info");
    }
    recentKeys = rememberWorks(recentKeys, refs);
    rememberCited(refs);
    clearBasket();
    $<HTMLInputElement>("q").value = "";
    search();
    focusSearch();
    if (back && !editing && $("komut").hidden) await word.returnToText();
  });
}

/** Cursor moved: inside a Künye citation → edit it. */
/**
 * Follows the Word cursor: inside a citation, the Atıf tab edits it. Only
 * while the Atıf tab is showing (or `open`: the ribbon's Atıf Ekle/Düzenle) —
 * the cursor never pulls the user away from another tab they chose.
 */
export async function onSelection(open = false): Promise<void> {
  if (!open && ($("view-atif").hidden || choosing())) return;
  const id = await serial(() => word.citationAtSelection()).catch(() => null);
  if (!open && $("view-atif").hidden) return;
  const d = doc();
  if (id && d.citations[id]) {
    // If a new source was chosen first, insert() resolves the target at commit
    // time. A delayed selection event must not discard the pending basket.
    if (S.editing === id || (!S.editing && S.basketDirty && S.basket.length)) return;
    S.editing = id;
    S.basket = d.citations[id]!.items.map((r) => ({ ...r }));
    S.basketDirty = false;
    if (open) showView("atif");
    renderBasket();
    renderResults();
  } else if (S.editing && !S.basketDirty) {
    clearBasket();
  }
}

// ---------------------------------------------------------------- atıf kalıpları

/** A saved series of works with their places (a hadith's tahrîc, a recurring group of sources). */
interface CiteTemplate {
  name: string;
  refs: CiteRef[];
}

let templates: CiteTemplate[] = [];

async function loadTemplates(): Promise<void> {
  templates = (await getMeta<CiteTemplate[]>("citeTemplates").catch(() => undefined)) ?? [];
  renderTemplates();
}

async function saveTemplates(): Promise<void> {
  await setMeta("citeTemplates", templates);
  renderTemplates();
}

function renderTemplates(): void {
  $("tpl-box").hidden = templates.length === 0;
  $("tpl-count").textContent = `(${templates.length})`;
  $("tpl-list").replaceChildren(
    ...templates.map((t, i) => {
      const names = t.refs.map((r) => {
        const w = work(r.id);
        return w ? creatorLine(w) || titleOf(w) : "?";
      });
      return h(
        "li",
        {},
        h("button", {
          type: "button",
          class: "link",
          title: names.join("; "),
          onclick: () => {
            const missing = t.refs.filter((r) => !work(r.id)).length;
            for (const r of t.refs) if (work(r.id) && !S.basket.some((b) => b.id === r.id && b.madde === r.madde && b.volume === r.volume && (b.locator ?? "") === (r.locator ?? ""))) S.basket.push({ ...r });
            S.basketDirty = true;
            renderBasket();
            renderResults();
            if (missing) setMessage(`Kalıptaki ${missing} eser kütüphanede yok; diğerleri sepete eklendi.`, "warning");
          },
        }, `${t.name} (${t.refs.length})`),
        " ",
        h("button", {
          type: "button",
          class: "link danger-text",
          title: "Kalıbı sil",
          onclick: () => void run("Siliniyor", async () => {
            templates.splice(i, 1);
            await saveTemplates();
          }),
        }, "✕"),
      );
    }),
  );
}

function wireTemplates(): void {
  $("tpl-save-open").onclick = () => {
    $("tpl-form").hidden = false;
    $<HTMLInputElement>("tpl-name").focus();
  };
  $("tpl-cancel").onclick = () => ($("tpl-form").hidden = true);
  $<HTMLFormElement>("tpl-form").onsubmit = (e) => {
    e.preventDefault();
    void run("Kaydediliyor", async () => {
      const name = $<HTMLInputElement>("tpl-name").value.trim();
      if (!name) throw new Error("Kalıba bir ad verin.");
      if (!S.basket.length) throw new Error("Sepet boş.");
      const refs = S.basket.map((r) => JSON.parse(JSON.stringify(r)) as CiteRef);
      const at = templates.findIndex((t) => t.name.toLocaleLowerCase("tr") === name.toLocaleLowerCase("tr"));
      if (at >= 0) templates[at] = { name, refs };
      else templates.push({ name, refs });
      templates.sort((a, b) => a.name.localeCompare(b.name, "tr"));
      await saveTemplates();
      $("tpl-form").hidden = true;
      $<HTMLInputElement>("tpl-name").value = "";
      setMessage(`"${name}" kalıbı kaydedildi; Atıf sekmesindeki "Atıf kalıpları"ndan çağırılır.`, "success");
    });
  };
  void loadTemplates();
}

let libraryReady = false;
let earlyEnter: KeyboardEvent | null = null;
let openPalette: (text: string) => void = () => undefined;

/** Künye Komut's opener (it imports this file). */
export function onNotInLibrary(open: (text: string) => void): void {
  openPalette = open;
}

/** The library is read and the results are drawn: an Enter pressed before that is done now. */
export function citeReady(): void {
  libraryReady = true;
  const e = earlyEnter;
  earlyEnter = null;
  if (e) $<HTMLInputElement>("q").onkeydown?.(e);
}

/**
 * Enter on words the library does not know: Künye Komut goes on with them, where the catalogs and
 * a whole reference are cited with one more Enter. Never over a citation being built or edited.
 */
function handOver(): boolean {
  const text = $<HTMLInputElement>("q").value.trim();
  if (!text || results.length || S.basket.length || S.editing) return false;
  openPalette(text);
  return true;
}

export function wireCite(): void {
  wireEditions({
    cite: (item, at) => {
      addToBasket(item);
      // Pasaj: cilt ve sayfa sepetteki atıfa yazılır (belgeye Ekle'yle girer).
      const ref = at && [...S.basket].reverse().find((b) => b.id === item.key);
      if (ref && at) {
        ref.locator = at.locator;
        if (at.volume) ref.volume = at.volume;
        else delete ref.volume;
        S.basketDirty = true;
        renderBasket();
      }
    },
    redraw: () => (renderBasket(), renderResults()),
  });
  wireTemplates();
  void loadHafiza().then(() => {
    rankedOrder = undefined;
    if (!$("view-atif").hidden && !$<HTMLInputElement>("q").value.trim()) search();
  });
  const q = $<HTMLInputElement>("q");
  const updateSuggestions = () => {
    if (!library || $("view-atif").hidden || q.value.trim() || (rankedOrder === currentOrder() && library === S.items)) return;
    const previous = suggestions;
    const next = recent();
    if (previous.length === suggestions.length && previous.every((row, i) => {
      const other = suggestions[i]!;
      return row.item === other.item && row.group === other.group && row.count === other.count;
    })) return;
    const selected = cursor > 0 ? results[cursor]?.key : undefined;
    results = next;
    cursor = selected ? Math.max(0, next.findIndex(item => item.key === selected)) : 0;
    renderResults();
  };
  onOrderChange(updateSuggestions);
  onShow("atif", updateSuggestions);
  q.oninput = search;
  q.onkeydown = (e) => {
    if (e.key === "Enter" && !libraryReady) {
      // Typed while the pane was still opening: done as soon as the library is there.
      e.preventDefault();
      earlyEnter = e;
      return;
    }
    if (e.key === "ArrowDown") (e.preventDefault(), moveCursor(1));
    else if (e.key === "ArrowUp") (e.preventDefault(), moveCursor(-1));
    else if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      if (handOver()) return;
      if (S.editing && !S.basketDirty && q.value.trim()) {
        const item = results[cursor];
        if (!item) return;
        addSearchResult(item);
      }
      void insert(true);
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (handOver()) return;
      const item = results[cursor];
      if (item) addSearchResult(item);
      q.select();
    } else if (e.key === "Escape") {
      q.value = "";
      search();
    }
  };
  $("insert").onclick = () => void insert();
  $("clear-basket").onclick = clearBasket;
  $("edit-new").onclick = clearBasket;
  $("edit-delete").onclick = () => void deleteEditing();
}
