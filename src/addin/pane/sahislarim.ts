/**
 * Şahıslarım: Künye'nin Şahıslar tablosu ile Vefeyât'ın "Kendi şahıslarım"ı tek listede
 * (Adım 11, ADR-0006 §5). Vefeyât'ın Katalog penceresinde, onun gölge kökünde çizilir; yalnız o
 * pencere açılınca yüklenir. Hesap `src/core/otorite/liste.ts`'dedir, burada yalnız çizim ve
 * kullanıcının kararlarının saklanması var.
 *
 * Kararlar ("aynı kişi", "farklı kişiler") bu bilgisayardaki Künye deposunun ayarlarında
 * (`meta`) durur: şema değişmez, yedeğe girer, belgeye yazılmaz.
 */
import { type OwnEntry, type OwnList, type PersonDecision, decide, ownPersons, parseDecisions } from "../../core/otorite/liste.js";
import type { OwnPersonsContext } from "../../../vefeyat/src/addin/host.js";
import { getMeta, setMeta } from "../store.js";
import { personTable } from "./persons.js";

export const DECISIONS_KEY = "otorite:kararlar";
/** Ayrı kişi denmiş tablo adları: Vefeyât açılırken, liste hesaplanmadan okunur. */
export const DISTINCT_KEY = "otorite:ayri-tablo";
/** Bir seferde çizilen girdi sayısı; fazlası aramayla daraltılır. */
export const SHOWN = 200;

type Filter = "hepsi" | "oneri" | "ihtilaf";

let decisions: PersonDecision[] | null = null;
let cache: { table: object; decisions: PersonDecision[]; key: string; list: OwnList } | null = null;
let query = "";
let filter: Filter = "hepsi";

async function loadDecisions(): Promise<PersonDecision[]> {
  decisions ??= parseDecisions(await getMeta<unknown>(DECISIONS_KEY).catch(() => undefined));
  return decisions;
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
  const key = [ctx.catalog.length, ctx.catalog[0]?.source ?? "", ctx.catalog.at(-1)?.source ?? "", JSON.stringify(ctx.locals)].join("\u0001");
  let list: OwnList;
  if (cache && cache.table === table && cache.decisions === decided && cache.key === key) list = cache.list;
  else {
    // The window is drawn first; a large table takes a few hundred ms (docs/BENCHMARKS.md).
    if (!container.firstChild) container.replaceChildren(el("p", { className: "muted", textContent: "Şahıslarım hazırlanıyor…" }));
    await new Promise((r) => setTimeout(r, 0));
    list = ownPersons({ catalog: ctx.catalog, table, local: ctx.locals, decisions: decided });
    cache = { table, decisions: decided, key, list };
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

function matches(e: OwnEntry, q: string): boolean {
  if (!q) return true;
  const hay = [e.name, ...e.otherNames, e.id].join(" ").toLocaleLowerCase("tr");
  return hay.includes(q);
}

function draw(container: HTMLElement, list: OwnList, ctx: OwnPersonsContext, hooks: RenderHooks): void {
  const q = query.trim().toLocaleLowerCase("tr");
  const pass = (e: OwnEntry) => matches(e, q) && (filter === "hepsi" || (filter === "oneri" ? e.candidates.length > 0 : e.disputed));
  const shown = list.entries.filter(pass);
  const withCandidates = list.entries.filter((e) => e.candidates.length).length;
  const disputed = list.entries.filter((e) => e.disputed).length;

  const search = el("input", { type: "search", className: "field", id: "own-search", placeholder: "Ad ya da Künye ID ara", value: query });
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
  for (const e of shown.slice(0, SHOWN)) ol.append(entryItem(e, container, ctx, hooks));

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
  li.append(tools);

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
  cache = null;
  query = "";
  filter = "hepsi";
}
