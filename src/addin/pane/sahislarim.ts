/**
 * Şahıslarım: Künye'nin Şahıslar tablosu ile Vefeyât'ın "Kendi şahıslarım"ı tek listede
 * (Adım 11, ADR-0006 §5). Vefeyât'ın Katalog penceresinde, onun gölge kökünde çizilir; yalnız o
 * pencere açılınca yüklenir. Hesap `src/core/otorite/liste.ts`'dedir, burada yalnız çizim ve
 * kullanıcının kararlarının saklanması var.
 *
 * Kararlar ("aynı kişi", "farklı kişiler") bu bilgisayardaki Künye deposunun ayarlarında
 * (`meta`) durur: şema değişmez, yedeğe girer, belgeye yazılmaz.
 */
import { type AdditionField, type PersonAdditions, FIELD_LABEL, PLACE_ROLES, SCHEMES, addAddition, checkAddition, parseAdditions, removeAddition } from "../../core/otorite/ek.js";
import type { SourceKind, SourceRef } from "../../core/otorite/kaynak.js";
import { type OwnEntry, type OwnList, type PersonDecision, decide, ownPersons, parseDecisions } from "../../core/otorite/liste.js";
import { type MatchLevel, type NameKeys, MATCH_LABEL, bestMatch, keysOf, rankOf } from "../../core/otorite/ad-ara.js";
import { S } from "./core.js";
import type { OwnPersonsContext } from "../../../vefeyat/src/addin/host.js";
import { getMeta, setMeta } from "../store.js";
import { personTable } from "./persons.js";

export const DECISIONS_KEY = "otorite:kararlar";
/** Kullanıcının şahıs kayıtlarına eklediği kaynaklı bilgiler (Künye ID → ekler). */
export const ADDITIONS_KEY = "otorite:ekler";
/** Ayrı kişi denmiş tablo adları: Vefeyât açılırken, liste hesaplanmadan okunur. */
export const DISTINCT_KEY = "otorite:ayri-tablo";
/** Bir seferde çizilen girdi sayısı; fazlası aramayla daraltılır. */
export const SHOWN = 200;

type Filter = "hepsi" | "oneri" | "ihtilaf";

let decisions: PersonDecision[] | null = null;
let additions: PersonAdditions | null = null;
let cache: { table: object; decisions: PersonDecision[]; additions: PersonAdditions; key: string; list: OwnList } | null = null;
/** Ayrıntısı açık girdiler (Künye ID). */
const open = new Set<string>();
let query = "";
let filter: Filter = "hepsi";

async function loadDecisions(): Promise<PersonDecision[]> {
  decisions ??= parseDecisions(await getMeta<unknown>(DECISIONS_KEY).catch(() => undefined));
  return decisions;
}

async function loadAdditions(): Promise<PersonAdditions> {
  additions ??= parseAdditions(await getMeta<unknown>(ADDITIONS_KEY).catch(() => undefined));
  return additions;
}

/** Vefeyât açılırken: ayrı kişi denmiş tablo adları (liste hesaplanmadan). */
export async function distinctTableNames(): Promise<string[]> {
  const v = await getMeta<unknown>(DISTINCT_KEY).catch(() => undefined);
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
};

const button = (text: string, onClick: () => void, title = ""): HTMLButtonElement => {
  const b = el("button", { type: "button", className: "link", textContent: text, title });
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    onClick();
  });
  return b;
};

const link = (url: string, text: string): HTMLAnchorElement => el("a", { href: url, target: "_blank", rel: "noopener noreferrer", textContent: text });

export interface RenderHooks {
  /** Ayrı kişi listesi değişince Vefeyât'ın kataloğunu yeniden kurar. */
  distinctChanged(names: readonly string[]): void;
  say(text: string, kind: "success" | "info" | "warning"): void;
}

/**
 * Listeyi `container`'a çizer. Katalog penceresi gizliyse hesap yapılmaz (pencere açılınca
 * Vefeyât yeniden çağırır).
 */
export async function renderOwnPersons(container: HTMLElement, ctx: OwnPersonsContext, hooks: RenderHooks): Promise<OwnList | null> {
  if (container.closest<HTMLElement>(".view")?.hidden) return null;
  const table = personTable()?.persons ?? [];
  const decided = await loadDecisions();
  const added = await loadAdditions();
  const key = [ctx.catalog.length, ctx.catalog[0]?.source ?? "", ctx.catalog.at(-1)?.source ?? "", JSON.stringify(ctx.locals)].join("\u0001");
  let list: OwnList;
  if (cache && cache.table === table && cache.decisions === decided && cache.additions === added && cache.key === key) list = cache.list;
  else {
    // The window is drawn first; a large table takes a few hundred ms (docs/BENCHMARKS.md).
    if (!container.firstChild) container.replaceChildren(el("p", { className: "muted", textContent: "Şahıslarım hazırlanıyor…" }));
    await new Promise((r) => setTimeout(r, 0));
    list = ownPersons({ catalog: ctx.catalog, table, local: ctx.locals, decisions: decided, additions: added });
    cache = { table, decisions: decided, additions: added, key, list };
  }
  const before = await distinctTableNames();
  if (before.join("\u0001") !== list.distinctTableNames.join("\u0001")) {
    await setMeta(DISTINCT_KEY, list.distinctTableNames).catch(() => undefined);
    hooks.distinctChanged(list.distinctTableNames);
  }
  draw(container, list, ctx, hooks);
  return list;
}

async function record(container: HTMLElement, ctx: OwnPersonsContext, hooks: RenderHooks, a: string, b: string, verdict: "ayni" | "farkli" | null, message: string): Promise<void> {
  const next = decide(await loadDecisions(), a, b, verdict);
  try {
    await setMeta(DECISIONS_KEY, next);
  } catch (e) {
    hooks.say(`Karar kaydedilemedi: ${e instanceof Error ? e.message : String(e)}`, "warning");
    return;
  }
  decisions = next;
  hooks.say(message, "success");
  await renderOwnPersons(container, ctx, hooks);
}

// Alfabeler arası arama (11H): anahtarlar kayıt başına bir kez hesaplanır; özgün yazım değişmez.
const nameKeys = new WeakMap<OwnEntry, NameKeys[]>();
function matches(e: OwnEntry, q: string, qk: NameKeys | null): MatchLevel | null {
  if (!q) return "tam";
  if ([e.name, ...e.otherNames, e.id].join(" ").toLocaleLowerCase("tr").includes(q)) return "tam";
  if (!qk) return null;
  let keys = nameKeys.get(e);
  if (!keys) nameKeys.set(e, keys = [e.name, ...e.otherNames].map(keysOf));
  return bestMatch(qk, keys)?.level ?? null;
}

function draw(container: HTMLElement, list: OwnList, ctx: OwnPersonsContext, hooks: RenderHooks): void {
  const q = query.trim().toLocaleLowerCase("tr");
  const qk = q ? keysOf(query.trim()) : null;
  const levels = new Map<OwnEntry, MatchLevel>();
  for (const e of list.entries) {
    if (!(filter === "hepsi" || (filter === "oneri" ? e.candidates.length > 0 : e.disputed))) continue;
    const level = matches(e, q, qk);
    if (level) levels.set(e, level);
  }
  // Aynı yazım önce, sonra yazım farkı, en son alfabeler arası adaylar; düzey içinde liste sırası.
  const shown = [...levels.keys()].sort((a, b) => rankOf(levels.get(b)) - rankOf(levels.get(a)));
  const withCandidates = list.entries.filter((e) => e.candidates.length).length;
  const disputed = list.entries.filter((e) => e.disputed).length;

  const search = el("input", { type: "search", className: "field", id: "own-search", placeholder: "Ad (Latin ya da Arap harfli) ya da Künye ID ara", value: query });
  search.setAttribute("aria-label", "Şahıslarımda ara");
  search.addEventListener("input", () => {
    query = search.value;
    draw(container, list, ctx, hooks);
    container.querySelector<HTMLInputElement>("#own-search")?.focus();
  });
  const select = el("select", { className: "field", id: "own-filter" });
  select.setAttribute("aria-label", "Süzgeç");
  for (const [v, t] of [["hepsi", `Hepsi (${list.entries.length})`], ["oneri", `Aynı kişi olabilecekler (${withCandidates})`], ["ihtilaf", `Tarihi ihtilaflı (${disputed})`]] as const) select.append(el("option", { value: v, textContent: t, selected: filter === v }));
  select.addEventListener("change", () => {
    filter = select.value as Filter;
    draw(container, list, ctx, hooks);
  });

  const summary = el("p", { className: "muted", id: "own-summary" });
  summary.textContent = list.entries.length
    ? `${list.entries.length.toLocaleString("tr-TR")} şahıs` + (withCandidates ? ` · ${withCandidates} kayıtta katalogla aynı kişi olabilecek bir ad var (kendiliğinden birleştirilmez)` : "") + (disputed ? ` · ${disputed} kayıtta ölüm tarihleri ihtilaflı` : "") + (shown.length > SHOWN ? ` · ilk ${SHOWN} gösteriliyor, aramayla daraltın` : "")
    : "Henüz kaydınız yok. Şahıslar tablosunu Künye'nin Aktar sekmesinden alabilir ya da aşağıdan kişi ekleyebilirsiniz.";

  const ol = el("ol", { className: "inventory", id: "own-list" });
  ol.setAttribute("aria-label", "Şahıslarım");
  for (const e of shown.slice(0, SHOWN)) {
    const item = entryItem(e, container, ctx, hooks);
    const level = levels.get(e);
    if (q && level && level !== "tam") item.insertBefore(el("span", { className: level === "iskelet" ? "meta warn" : "meta", textContent: MATCH_LABEL[level] }), item.children[1] ?? null);
    ol.append(item);
  }

  const parts: Node[] = [el("div", { className: "actions" }, search, select), summary, ol];
  if (list.stale.length) parts.push(el("p", { className: "muted", id: "own-stale", textContent: `${list.stale.length} eski karar uygulanamadı (kayıt değişmiş ya da silinmiş): ${list.stale.slice(0, 3).map((s) => s.reason).join("; ")}.` }));
  container.replaceChildren(...parts);
}

function entryItem(e: OwnEntry, container: HTMLElement, ctx: OwnPersonsContext, hooks: RenderHooks): HTMLLIElement {
  const li = el("li", { className: "own-entry" });
  li.style.cursor = "default"; // Vefeyât's lists are clickable; this one is not
  li.dataset.id = e.id;
  li.append(el("strong", { textContent: e.name }));
  for (const o of e.origins) li.append(el("span", { className: "badge", textContent: o }));

  const bare = (t: string) => t.replace(/^\(|\)$/g, "").replace(/^(?:ö|öl|v)\.\s*/i, "");
  const life = e.births.length === 1 && e.deaths.length === 1 && !e.disputed ? `(${bare(e.births[0]!)}-${bare(e.deaths[0]!.text)})` : null;
  const deaths = life ?? (e.deaths.length ? e.deaths.map((d) => `ö. ${bare(d.text)}${e.disputed ? ` (${d.from})` : ""}`).join(" · ") : "ölüm tarihi yok");
  li.append(el("span", { className: e.disputed ? "meta warn" : "meta", textContent: e.disputed ? `İhtilaflı ölüm tarihi: ${deaths}` : deaths }));
  const more = [e.otherNames.slice(0, 3).join(" · "), e.description].filter(Boolean).join(" · ");
  if (more) li.append(el("span", { className: "meta", textContent: more }));

  const tools = el("span", { className: "meta" }, el("span", { textContent: e.id, title: "Künye ID: değişmez şahıs kimliği" }));
  if (e.url) tools.append(" · ", link(e.url, e.url.includes("wikidata") ? "Wikidata kaydı" : "DİA maddesi"));
  if (e.localName) {
    const name = e.localName;
    tools.append(" · ", button("Düzenle", () => ctx.edit(name)), " · ", button("Kaldır", () => void ctx.remove(name)));
  }
  for (const m of e.merged) tools.append(" · ", button("Birleştirmeyi geri al", () => void record(container, ctx, hooks, e.id, m, null, `${e.name}: birleştirme geri alındı.`), `Birleştirilen kayıt: ${m}`));
  for (const k of e.keptApart) tools.append(" · ", button(`${k.name} ile farklı kişi (geri al)`, () => void record(container, ctx, hooks, e.id, k.id, null, `${e.name}: "farklı kişiler" kararı geri alındı.`)));
  tools.append(" · ", button(open.has(e.id) ? "Ayrıntıyı kapat" : "Ayrıntı", () => {
    if (open.has(e.id)) open.delete(e.id);
    else open.add(e.id);
    li.replaceWith(entryItem(e, container, ctx, hooks));
  }));
  li.append(tools);
  if (open.has(e.id)) li.append(details(e, hooks, () => renderOwnPersons(container, ctx, hooks)));

  for (const c of e.candidates) {
    const row = el("span", { className: "meta own-candidate" });
    row.append(`Aynı kişi olabilir: ${c.name}${c.death ? ` ${c.death}` : ""} (${c.origin}) `);
    if (c.url) row.append(link(c.url, "aç"), " ");
    row.append(
      button("Aynı kişi", () => void record(container, ctx, hooks, e.id, c.id, "ayni", `${e.name} ile ${c.name} aynı kişi olarak birleştirildi; kimlikler korunur, geri alınabilir.`), "İki kaydı birleştirir; hiçbir kayıt silinmez"),
      " · ",
      button("Farklı kişiler", () => void record(container, ctx, hooks, e.id, c.id, "farkli", `${e.name} ile ${c.name} farklı kişiler olarak işaretlendi.`), "Bir daha önerilmez; Vefeyât ikisini de seçenek olarak gösterir"),
    );
    li.append(row);
  }
  return li;
}

/** Testler için: modül durumunu sıfırlar. */
export function resetOwnPersons(): void {
  decisions = null;
  additions = null;
  cache = null;
  open.clear();
  query = "";
  filter = "hepsi";
}

// ---------------------------------------------------------------- ayrıntı ve ekleme formu

/** Bilgi değişince yeniden çizen işlev (Şahıslarım listesi ya da Word'deki şahıs kartı). */
export type Redraw = () => Promise<unknown>;

/** Ekleri (gerekirse) depodan okur: şahıs kartı Şahıslarım açılmadan da kullanır. */
export const currentAdditions = (): Promise<PersonAdditions> => loadAdditions();
export const currentDecisions = (): Promise<PersonDecision[]> => loadDecisions();

async function saveAdditions(hooks: Pick<RenderHooks, "say">, redraw: Redraw, next: PersonAdditions, message: string): Promise<void> {
  try {
    await setMeta(ADDITIONS_KEY, next);
  } catch (e) {
    hooks.say(`Bilgi kaydedilemedi: ${e instanceof Error ? e.message : String(e)}`, "warning");
    return;
  }
  additions = next;
  hooks.say(message, "success");
  await redraw();
}

const CERTAINTY_LABEL: Record<string, string> = { kesin: "kesin", kuvvetli: "kuvvetli", muhtemel: "muhtemel", zayif: "zayıf", ihtilafli: "ihtilaflı" };

export function details(e: OwnEntry, hooks: Pick<RenderHooks, "say">, redraw: Redraw): HTMLElement {
  const box = el("div", { className: "own-details" });
  box.style.cssText = "margin-top:6px;padding:6px;border:1px solid var(--border);border-radius:4px;cursor:auto";
  box.addEventListener("click", (ev) => ev.stopPropagation());

  // Doğum ve ölüm rivayetleri: reddetmek silmez.
  const live = e.rivayet.filter((r) => !r.rejected);
  if (e.rivayet.length) {
    box.append(el("strong", { textContent: "Tarih rivayetleri" }));
    const ul = el("ul", { className: "own-rivayet" });
    ul.style.cssText = "margin:2px 0 6px;padding-left:18px";
    for (const r of e.rivayet) {
      const li = el("li", { textContent: `${r.field === "death" ? "Ölüm" : "Doğum"}: ${r.text} (${r.from})${r.rejected ? " · reddedildi" : ""} ` });
      if (r.rejected && r.rejectKey) li.append(button("Reddi geri al", () => void saveAdditions(hooks, redraw, removeAddition(additions ?? {}, e.id, r.rejectKey!), `${e.name}: ${r.text} rivayeti yeniden geçerli.`)));
      else if (!r.rejected && live.filter((x) => x.field === r.field).length > 1)
        li.append(button("Bu rivayeti reddet", () => void saveAdditions(hooks, redraw, addAddition(additions ?? {}, e.id, { field: "reject", role: r.field, value: r.text, certainty: "kesin" }), `${e.name}: ${r.text} rivayeti reddedildi (silinmedi, geri alınabilir).`), "Rivayet silinmez, 'reddedildi' diye kalır"));
      ul.append(li);
    }
    box.append(ul);
  }

  // Kaynaklı bilgiler.
  box.append(el("strong", { textContent: "Bilgiler" }));
  const facts = el("ul", { className: "own-facts" });
  facts.style.cssText = "margin:2px 0 6px;padding-left:18px";
  if (!e.facts.length) facts.append(el("li", { className: "muted", textContent: "Henüz bilgi yok." }));
  for (const f of e.facts) {
    const li = el("li");
    li.append(`${f.label}: `);
    li.append(f.url ? link(f.url, f.value) : f.value);
    const extra = [f.sources.length ? `kaynak: ${f.sources.join("; ")}` : "", f.certainty ? CERTAINTY_LABEL[f.certainty] ?? f.certainty : ""].filter(Boolean).join(" · ");
    if (extra) li.append(el("span", { className: "muted", textContent: ` (${extra})` }));
    if (f.unsourced && (f.field === "madhhab" || f.field === "traditions")) li.append(el("span", { className: "warn", textContent: " kaynaksız" }));
    else if (f.unsourced) li.append(el("span", { className: "muted", textContent: " · kaynaksız" }));
    if (f.additionKey) li.append(" ", button("Kaldır", () => void saveAdditions(hooks, redraw, removeAddition(additions ?? {}, e.id, f.additionKey!), `${e.name}: ${f.label.toLocaleLowerCase("tr")} bilgisi kaldırıldı.`), "Yalnız sizin eklediğiniz bilgi kaldırılır"));
    facts.append(li);
  }
  box.append(facts);
  box.append(addForm(e, hooks, redraw));
  return box;
}

const FIELDS: AdditionField[] = ["madhhab", "traditions", "disciplines", "places", "institutions", "bioSources", "external"];

function kindOf(itemType: string): SourceKind {
  return itemType === "book" || itemType === "bookSection" ? "kitap" : itemType === "journalArticle" ? "makale" : itemType === "thesis" ? "tez" : itemType === "manuscript" ? "yazma" : "diger";
}

function addForm(e: OwnEntry, hooks: Pick<RenderHooks, "say">, redraw: Redraw): HTMLElement {
  const form = el("form", { className: "own-add" });
  const field = el("select", { className: "field", name: "field" });
  field.setAttribute("aria-label", "Eklenecek bilgi");
  for (const f of FIELDS) field.append(el("option", { value: f, textContent: FIELD_LABEL[f] }));
  const value = el("input", { className: "field", name: "value", placeholder: "Değer (ör. Hanefî)" });
  value.setAttribute("aria-label", "Değer");
  const role = el("select", { className: "field", name: "role" });
  role.setAttribute("aria-label", "Rol ya da kimlik türü");
  const title = el("input", { className: "field", name: "source", placeholder: "Kaynak (kütüphanenizden ya da elle)" });
  title.setAttribute("aria-label", "Kaynak");
  const listId = `own-src-${e.id}`;
  const datalist = el("datalist", { id: listId });
  title.setAttribute("list", listId);
  const volume = el("input", { className: "field", name: "volume", placeholder: "Cilt" });
  volume.setAttribute("aria-label", "Cilt");
  const page = el("input", { className: "field", name: "page", placeholder: "Sayfa" });
  page.setAttribute("aria-label", "Sayfa");
  const url = el("input", { className: "field", name: "url", placeholder: "Adres (https://, isteğe bağlı)" });
  url.setAttribute("aria-label", "Kaynak adresi");
  const certainty = el("select", { className: "field", name: "certainty" });
  certainty.setAttribute("aria-label", "Kesinlik");
  for (const c of ["kuvvetli", "kesin", "muhtemel", "zayif"]) certainty.append(el("option", { value: c, textContent: CERTAINTY_LABEL[c]! }));
  const small = (...xs: HTMLElement[]) => {
    const row = el("div", { className: "actions" }, ...xs);
    row.style.cssText = "display:flex;gap:4px;flex-wrap:wrap";
    for (const x of xs) x.style.flex = "1 1 80px";
    return row;
  };
  const sync = () => {
    const f = field.value as AdditionField;
    role.replaceChildren();
    if (f === "places") for (const [k, v] of Object.entries(PLACE_ROLES)) role.append(el("option", { value: k, textContent: v }));
    if (f === "external") for (const s of SCHEMES) role.append(el("option", { value: s, textContent: s === "dia" ? "DİA" : s.toUpperCase() }));
    role.hidden = !(f === "places" || f === "external");
    value.hidden = f === "bioSources";
    value.placeholder = f === "external" ? "Kimlik (ör. Q42, 0000-0002-1825-0097)" : f === "places" ? "Şehir" : f === "institutions" ? "Kurum (ör. Nizâmiye Medresesi)" : "Değer (ör. Hanefî)";
  };
  field.addEventListener("change", sync);
  sync();
  // Kütüphaneden öneri: yazdıkça ilk sekiz eşleşen başlık.
  title.addEventListener("input", () => {
    const q = title.value.trim().toLocaleLowerCase("tr");
    datalist.replaceChildren();
    if (q.length < 2) return;
    let n = 0;
    for (const it of S.items) {
      if (it.deleted) continue;
      const t = it.fields.title ?? "";
      if (t && t.toLocaleLowerCase("tr").includes(q)) {
        datalist.append(el("option", { value: t }));
        if (++n >= 8) break;
      }
    }
  });
  const submit = el("button", { type: "submit", className: "secondary", textContent: "Bilgiyi ekle" });
  form.append(el("strong", { textContent: "Bilgi ekle" }), small(field, role), value, title, datalist, small(volume, page), url, small(certainty, submit));
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    const f = field.value as AdditionField;
    const t = title.value.trim();
    const item = t ? S.items.find((it) => !it.deleted && it.fields.title === t) : undefined;
    const source: SourceRef | undefined = t ? { kind: item ? kindOf(item.itemType) : /^DİA\b/i.test(t) ? "dia" : "diger", title: t, ...(item ? { itemKey: item.key } : {}), volume: volume.value, page: page.value, url: url.value } : undefined;
    const checked = checkAddition({ field: f, value: f === "bioSources" ? t : value.value, role: role.hidden ? undefined : role.value, source, certainty: certainty.value as "kesin" | "kuvvetli" | "muhtemel" | "zayif" }, e.record);
    if (!checked.ok) {
      hooks.say(checked.reason, "warning");
      return;
    }
    void saveAdditions(hooks, redraw, addAddition(additions ?? {}, e.id, checked.addition), `${e.name}: ${FIELD_LABEL[f].toLocaleLowerCase("tr")} bilgisi eklendi${source ? "" : " (kaynaksız)"}.`);
  });
  return form;
}
