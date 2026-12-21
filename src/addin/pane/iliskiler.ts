/**
 * Şahıs kartında ilmî ilişkiler (W3.03): kaynaklı hoca-talebe, icâzet, reddiye … fişleri ve
 * her fişin kronoloji hükmü. Kurallar çekirdekte (src/core/otorite/iliski-kayit.ts).
 *
 * Karşı taraf yalnız Vefeyât'ın çalışma kataloğundan seçilir; ad yazıp tahmin edilmez ve iki
 * kayıt asla birleştirilmez. Aynı adla birden çok kayıt varsa tarihiyle ayrılır.
 */
import { type StoredRelation, RELATIONS_KEY, RELATION_CHOICES, addRelation, datedText, draftRelation, findPersons, offeredLabels, otherLabel, otherParty, parseRelations, relationFindings, relationsOf, removeRelation } from "../../core/otorite/iliski-kayit.js";
import { PERSON_RELATION_LABEL } from "../../core/otorite/iliski.js";
import type { Certainty, SourceRef } from "../../core/otorite/kaynak.js";
import type { OwnEntry } from "../../core/otorite/liste.js";
import { sourceText } from "../../core/otorite/ek.js";
import type { Person } from "../../../vefeyat/src/core/catalog.js";
import { getMeta, setMeta } from "../store.js";
import { S } from "./core.js";

let relations: StoredRelation[] | null = null;

export async function currentRelations(): Promise<StoredRelation[]> {
  relations ??= parseRelations(await getMeta<unknown>(RELATIONS_KEY).catch(() => undefined));
  return relations;
}

/** Testler ve yedekten dönüş için. */
export function resetRelations(): void {
  relations = null;
}

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
};

const CERTAINTY_LABEL: Record<string, string> = { kesin: "kesin", kuvvetli: "kuvvetli", muhtemel: "muhtemel", zayif: "zayıf", ihtilafli: "ihtilaflı" };

export interface RelationHooks {
  say(text: string, kind: "success" | "info" | "warning"): void;
  /** Katalog satırından şahıs kaydı (kartın kullandığı aynı eşleştirme); tek kayda inmezse null. */
  resolve(row: Person): OwnEntry | null;
  catalog: readonly Person[];
  redraw(): Promise<unknown>;
}

export function relationsSection(e: OwnEntry, list: readonly StoredRelation[], hooks: RelationHooks): HTMLElement {
  const box = el("div", { className: "card-relations" });
  const ids = new Set([e.id, ...e.merged]);
  const mine = relationsOf(list, ids);
  box.append(el("strong", { textContent: `İlmî ilişkiler${mine.length ? ` (${mine.length})` : ""}` }));
  const ul = el("ul", { className: "inventory" });
  if (!mine.length) ul.append(el("li", { className: "muted", textContent: "Kaynaklı ilişki eklenmemiş. Aynı dönemde yaşamış olmak ilişki sayılmaz." }));
  for (const s of mine) {
    const other = otherParty(s, ids);
    const r = s.relation;
    const li = el("li");
    li.append(el("strong", { textContent: `${otherLabel(r, ids)}: ` }), `${other?.name ?? "?"}${other?.death.length ? ` (${other.death.map((t) => datedText(t, "ö.")).join(" / ")})` : ""}`);
    const meta = [r.date?.text, r.place, r.work ? `eser: ${r.work}` : "", `kaynak: ${r.sources.map(sourceText).join("; ")}`, CERTAINTY_LABEL[r.certainty] ?? r.certainty].filter(Boolean).join(" · ");
    li.append(el("span", { className: "muted", textContent: ` (${meta})` }));
    if (r.note) li.append(el("br"), el("span", { className: "muted", textContent: r.note }));
    for (const f of relationFindings(s, e.record, ids)) {
      if (f.verdict === "tutarli") li.append(el("br"), el("span", { className: "muted rel-ok", textContent: `Kronoloji: ${f.message}` }));
      else li.append(el("br"), el("span", { className: f.verdict === "denetlenemedi" ? "muted rel-unknown" : "warn rel-warn", textContent: `Kronoloji${f.verdict === "imkansiz" ? " (imkânsız)" : f.verdict === "supheli" ? " (şüpheli)" : ""}: ${f.message}` }));
    }
    const remove = el("button", { type: "button", className: "link", textContent: "Kaldır", title: "Yalnız bu fiş kaldırılır; şahıs kayıtları değişmez" });
    remove.addEventListener("click", (ev) => {
      ev.stopPropagation();
      void save(hooks, removeRelation(relations ?? list, s.key), `${PERSON_RELATION_LABEL[r.type]} fişi kaldırıldı.`);
    });
    li.append(" ", remove);
    ul.append(li);
  }
  box.append(ul, relationForm(e, hooks));
  return box;
}

async function save(hooks: RelationHooks, next: StoredRelation[], message: string): Promise<void> {
  try {
    await setMeta(RELATIONS_KEY, next);
  } catch (err) {
    hooks.say(`İlişki kaydedilemedi: ${err instanceof Error ? err.message : String(err)}`, "warning");
    return;
  }
  relations = next;
  hooks.say(message, "success");
  await hooks.redraw();
}

function relationForm(e: OwnEntry, hooks: RelationHooks): HTMLElement {
  const wrap = el("details", { className: "rel-add" });
  wrap.append(el("summary", { textContent: "İlişki ekle" }));
  const form = el("form");
  const field = (name: string, placeholder: string, label = placeholder) => {
    const i = el("input", { className: "field", name, placeholder });
    i.setAttribute("aria-label", label);
    return i;
  };
  const type = el("select", { className: "field", name: "relation" });
  type.setAttribute("aria-label", "İlişki");
  for (const c of RELATION_CHOICES) type.append(el("option", { value: c.value, textContent: c.label }));
  const who = field("other", "Şahıs (katalogdan seçin)", "Karşı taraf");
  const listId = `rel-who-${e.id}`;
  const datalist = el("datalist", { id: listId });
  who.setAttribute("list", listId);
  who.autocomplete = "off";
  let offered = new Map<string, Person[]>();
  who.addEventListener("input", () => {
    const found = findPersons(hooks.catalog, who.value);
    if (!found.length && offered.has(who.value)) return;
    offered = offeredLabels(found);
    datalist.replaceChildren(...[...offered.keys()].map((v) => el("option", { value: v })));
  });
  const work = field("work", "Okunan eser (eser okumada)");
  const sync = () => { work.hidden = !type.value.startsWith("eser-okuma:"); };
  type.addEventListener("change", sync);
  sync();
  const source = field("source", "Kaynak (zorunlu; ör. tabakat, terâcim)", "Kaynak");
  const sources = el("datalist", { id: `rel-src-${e.id}` });
  source.setAttribute("list", sources.id);
  source.addEventListener("input", () => {
    const q = source.value.trim().toLocaleLowerCase("tr");
    sources.replaceChildren();
    if (q.length < 2) return;
    for (const it of S.items) {
      const t = it.fields.title ?? "";
      if (!it.deleted && t.toLocaleLowerCase("tr").includes(q)) sources.append(el("option", { value: t }));
      if (sources.childElementCount >= 8) break;
    }
  });
  const volume = field("volume", "Cilt"), page = field("page", "Sayfa");
  const date = field("date", "Tarih (isteğe bağlı, ör. 470/1077)", "Tarih"), place = field("place", "Yer (isteğe bağlı)", "Yer");
  const note = field("note", "Not (isteğe bağlı)", "Not");
  const certainty = el("select", { className: "field", name: "certainty" });
  certainty.setAttribute("aria-label", "Kesinlik");
  for (const c of ["kuvvetli", "kesin", "muhtemel", "zayif"]) certainty.append(el("option", { value: c, textContent: CERTAINTY_LABEL[c]! }));
  const row = (...xs: HTMLElement[]) => {
    const r = el("div", { className: "actions" }, ...xs);
    r.style.cssText = "display:flex;gap:4px;flex-wrap:wrap";
    for (const x of xs) x.style.flex = "1 1 80px";
    return r;
  };
  const submit = el("button", { type: "submit", className: "secondary", textContent: "İlişkiyi ekle" });
  form.append(type, who, datalist, work, source, sources, row(volume, page), row(date, place), note, row(certainty, submit));
  form.addEventListener("submit", (ev) => {
    ev.preventDefault();
    ev.stopPropagation();
    const rows = offered.get(who.value) ?? offeredLabels(findPersons(hooks.catalog, who.value.replace(/ · .*$/, "").replace(/\s*\(.*$/, ""), 200)).get(who.value) ?? [];
    if (!rows.length) return hooks.say("Karşı tarafı katalogdan seçin: adı yazın, açılan listeden birini seçin.", "warning");
    if (rows.length > 1) return hooks.say(`"${who.value}" adıyla birden çok kayıt var; Şahıslarım'da ayırın ya da birleştirin, sonra seçin.`, "warning");
    const other = hooks.resolve(rows[0]!);
    if (!other) return hooks.say("Seçilen şahıs tek bir kayıtla eşleştirilemedi; Şahıslarım'da kontrol edin.", "warning");
    if (other.id === e.id || e.merged.includes(other.id)) return hooks.say("Şahıs kendisiyle ilişkilendirilemez.", "warning");
    const t = source.value.trim();
    const item = t ? S.items.find((it) => !it.deleted && it.fields.title === t) : undefined;
    const src: SourceRef = { kind: item ? "kitap" : /^DİA\b/i.test(t) ? "dia" : "diger", title: t, ...(item ? { itemKey: item.key } : {}), volume: volume.value, page: page.value };
    const d = draftRelation({ choice: type.value, self: e.record, other: other.record, source: src, certainty: certainty.value as Certainty, date: date.value, place: place.value, work: work.hidden ? "" : work.value, note: note.value });
    if (!d.ok) return hooks.say(d.reason, "warning");
    const warn = d.findings.find((f) => f.verdict === "supheli");
    void save(hooks, addRelation(relations ?? [], d.stored), `${e.name}: ilişki eklendi${warn ? ` (kronoloji şüpheli: ${warn.message})` : ""}.`);
  });
  wrap.append(form);
  return wrap;
}
