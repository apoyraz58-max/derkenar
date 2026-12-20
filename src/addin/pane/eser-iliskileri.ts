/**
 * "Baskılar" panelinde eser ilişkileri ve nispet rivayetleri (W3.04, AC-W3.04-8).
 * Kurallar çekirdekte (`core/otorite/eser-kayit.ts`); bu modül panel açılınca yüklenir.
 *
 * Karşı eser yalnız kütüphaneden seçilir (aynı eserin baskıları tek satır). Hiçbir kayıt
 * birleştirilmez, atıflar değişmez; fişler bu bilgisayarın meta deposunda ve yedektedir.
 */
import { findLibraryWorks, workRefLabel, workRefOfItem } from "../../core/baskilar.js";
import {
  type StoredAttribution, type StoredWorkRelation, type WorkRef, ATTRIBUTIONS_KEY, WORK_RELATIONS_KEY, WORK_RELATION_CHOICES,
  addAttribution, addWorkRelation, attributionStatus, draftAttribution, draftWorkRelation, otherWork, parseAttributions, parseWorkRelations,
  relationsOfWork, removeByKey, setRejected, viewLabel,
} from "../../core/otorite/eser-kayit.js";
import { sourceText } from "../../core/otorite/ek.js";
import type { Certainty, SourceRef } from "../../core/otorite/kaynak.js";
import type { Item } from "../../core/zotero.js";
import { getMeta, setMeta } from "../store.js";
import { S, h, setMessage } from "./core.js";
import { type CiteAt, manuscriptAndPassageSection } from "./nusha-pasaj.js";

let relations: StoredWorkRelation[] | null = null;
let attributions: StoredAttribution[] | null = null;

async function load(): Promise<void> {
  const [r, a] = await Promise.all([getMeta<unknown>(WORK_RELATIONS_KEY).catch(() => undefined), getMeta<unknown>(ATTRIBUTIONS_KEY).catch(() => undefined)]);
  relations ??= parseWorkRelations(r);
  attributions ??= parseAttributions(a);
}

/** Yedekten dönüşte ve testlerde. */
export function resetWorkRecords(): void {
  relations = null;
  attributions = null;
}

const CERTAINTY_LABEL: Record<string, string> = { kesin: "kesin", kuvvetli: "kuvvetli", muhtemel: "muhtemel", zayif: "zayıf", ihtilafli: "ihtilaflı" };

async function save(key: string, value: unknown, message: string, redraw: () => void): Promise<boolean> {
  try {
    await setMeta(key, value);
  } catch (e) {
    setMessage(`Kaydedilemedi: ${e instanceof Error ? e.message : String(e)}`, "warning");
    return false;
  }
  setMessage(message, "success");
  redraw();
  return true;
}

function sourceFields(prefix: string): { row: HTMLElement[]; read(): SourceRef } {
  const title = h("input", { class: "field", name: `${prefix}-source`, placeholder: "Kaynak (zorunlu)", "aria-label": "Kaynak" });
  const volume = h("input", { class: "field", name: `${prefix}-volume`, placeholder: "Cilt", "aria-label": "Cilt" });
  const page = h("input", { class: "field", name: `${prefix}-page`, placeholder: "Sayfa", "aria-label": "Sayfa" });
  return {
    row: [title, h("div", { class: "ed-pair" }, volume, page)],
    read: () => {
      const t = title.value.trim();
      const item = t ? S.items.find((it) => !it.deleted && it.fields.title === t) : undefined;
      return { kind: item ? "kitap" : /^DİA\b/i.test(t) ? "dia" : "diger", title: t, ...(item ? { itemKey: item.key } : {}), volume: volume.value, page: page.value };
    },
  };
}

function certaintySelect(name: string): HTMLSelectElement {
  const s = h("select", { class: "field", name, "aria-label": "Kesinlik" });
  for (const c of ["kuvvetli", "kesin", "muhtemel", "zayif"]) s.append(h("option", { value: c }, CERTAINTY_LABEL[c]!));
  return s;
}

/** Açık eserin ilişkileri ve nispetleri; eser anahtarı yoksa null. */
export async function workSection(item: Item, redraw: () => void, cite: CiteAt): Promise<HTMLElement | null> {
  const self = workRefOfItem(item);
  if (!self) return null;
  await load();
  const box = h("section", { class: "work-records", "aria-label": "Eser ilişkileri, nispet, nüsha ve pasajlar" });
  box.append(h("p", { class: "muted small ed-workid" }, `Eser kimliği: ${self.id} (başlık ve müellif soyadından; aynı eserin baskıları ortak)`));

  // Nispet rivayetleri.
  const st = attributionStatus(attributions!, self.id);
  box.append(h("strong", {}, "Nispet"), st.disputed ? h("span", { class: "warn small" }, ` ihtilaflı: ${st.persons.join(" / ")}`) : "");
  const aList = h("ul", { class: "inventory ed-attr" });
  if (!st.claims.length) aList.append(h("li", { class: "muted small" }, "Nispet rivayeti eklenmemiş. Kayıttaki müellif tek başına nispet kaynağı sayılmaz."));
  for (const a of st.claims) {
    const toggle = h("button", { type: "button", class: "link" }, a.rejected ? "Reddi geri al" : "Bu rivayeti reddet");
    toggle.onclick = () => {
      const next = setRejected(attributions!, a.key, !a.rejected);
      void save(ATTRIBUTIONS_KEY, next, a.rejected ? "Nispet rivayeti yeniden geçerli." : "Nispet rivayeti reddedildi (silinmedi, geri alınabilir).", () => { attributions = next; redraw(); });
    };
    const remove = h("button", { type: "button", class: "link" }, "Kaldır");
    remove.onclick = () => {
      const next = removeByKey(attributions!, a.key);
      void save(ATTRIBUTIONS_KEY, next, "Nispet fişi kaldırıldı.", () => { attributions = next; redraw(); });
    };
    aList.append(h("li", { class: a.rejected ? "muted" : "" }, h("strong", {}, a.person), ` (kaynak: ${a.sources.map(sourceText).join("; ")} · ${CERTAINTY_LABEL[a.certainty]}${a.rejected ? " · reddedildi" : ""}) `, a.note ? h("span", { class: "muted" }, `${a.note} `) : "", toggle, " ", remove));
  }
  box.append(aList, attributionForm(self, redraw));

  // Eser ilişkileri.
  const mine = relationsOfWork(relations!, self.id);
  box.append(h("strong", {}, `Eser ilişkileri${mine.length ? ` (${mine.length})` : ""}`));
  const rList = h("ul", { class: "inventory ed-rel" });
  if (!mine.length) rList.append(h("li", { class: "muted small" }, "Şerh, hâşiye, ihtisar, reddiye, tercüme … ilişkisi eklenmemiş."));
  for (const r of mine) {
    const o = otherWork(r, self.id);
    const remove = h("button", { type: "button", class: "link" }, "Kaldır");
    remove.onclick = () => {
      const next = removeByKey(relations!, r.key);
      void save(WORK_RELATIONS_KEY, next, "Eser ilişkisi kaldırıldı.", () => { relations = next; redraw(); });
    };
    rList.append(h("li", {}, h("strong", {}, `${viewLabel(r, self.id)}: `), workRefLabel(o), h("span", { class: "muted" }, ` (kaynak: ${r.sources.map(sourceText).join("; ")} · ${CERTAINTY_LABEL[r.certainty]})`), r.note ? h("span", { class: "muted" }, ` ${r.note}`) : "", " ", remove));
  }
  box.append(rList, relationForm(self, redraw));
  // Yazma nüshalar ve pasajlar (AC-W3.04-13).
  box.append(...(await manuscriptAndPassageSection(self, redraw, cite)));
  return box;
}

function attributionForm(self: WorkRef, redraw: () => void): HTMLElement {
  const wrap = h("details", { class: "ed-add" }, h("summary", {}, "Nispet rivayeti ekle"));
  const person = h("input", { class: "field", name: "attr-person", placeholder: "Nispet edilen şahıs (kaynağın yazdığı gibi)", "aria-label": "Nispet edilen şahıs" });
  const src = sourceFields("attr");
  const certainty = certaintySelect("attr-certainty");
  const note = h("input", { class: "field", name: "attr-note", placeholder: "Not (isteğe bağlı)", "aria-label": "Not" });
  const form = h("form", {}, person, ...src.row, note, h("div", { class: "ed-pair" }, certainty, h("button", { type: "submit", class: "secondary" }, "Nispeti ekle")));
  form.onsubmit = (ev: Event) => {
    ev.preventDefault();
    const d = draftAttribution({ work: self, person: person.value, source: src.read(), certainty: certainty.value as "kesin", note: note.value });
    if (!d.ok) return setMessage(d.reason, "warning");
    const next = addAttribution(attributions!, d.attribution);
    void save(ATTRIBUTIONS_KEY, next, `Nispet rivayeti eklendi: ${d.attribution.person}.`, () => { attributions = next; redraw(); });
  };
  wrap.append(form);
  return wrap;
}

function relationForm(self: WorkRef, redraw: () => void): HTMLElement {
  const wrap = h("details", { class: "ed-add" }, h("summary", {}, "Eser ilişkisi ekle"));
  const type = h("select", { class: "field", name: "rel-type", "aria-label": "İlişki" });
  for (const c of WORK_RELATION_CHOICES) type.append(h("option", { value: c.value }, c.label));
  const other = h("input", { class: "field", name: "rel-work", placeholder: "Eser (kütüphaneden; başlık ya da müellif yazın)", "aria-label": "Karşı eser", autocomplete: "off" });
  const list = h("datalist", { id: `ed-rel-${self.id}` });
  other.setAttribute("list", list.id);
  let offered = new Map<string, WorkRef>();
  other.oninput = () => {
    const found = findLibraryWorks(S.items, other.value, self.id);
    if (!found.length && offered.has(other.value)) return;
    offered = new Map(found.map((w) => [workRefLabel(w), w]));
    list.replaceChildren(...[...offered.keys()].map((v) => h("option", { value: v })));
  };
  const src = sourceFields("rel");
  const certainty = certaintySelect("rel-certainty");
  const note = h("input", { class: "field", name: "rel-note", placeholder: "Not (isteğe bağlı)", "aria-label": "Not" });
  const form = h("form", {}, type, other, list, ...src.row, note, h("div", { class: "ed-pair" }, certainty, h("button", { type: "submit", class: "secondary" }, "İlişkiyi ekle")));
  form.onsubmit = (ev: Event) => {
    ev.preventDefault();
    const target = offered.get(other.value) ?? findLibraryWorks(S.items, other.value.replace(/ — .*$/, ""), self.id, 50).find((w) => workRefLabel(w) === other.value);
    if (!target) return setMessage("Karşı eseri kütüphaneden seçin: başlığını yazın, açılan listeden birini seçin. Kütüphanede yoksa önce ekleyin.", "warning");
    const d = draftWorkRelation({ choice: type.value, self, other: target, source: src.read(), certainty: certainty.value as Certainty, note: note.value }, relations!);
    if (!d.ok) return setMessage(d.reason, "warning");
    const next = addWorkRelation(relations!, d.relation);
    void save(WORK_RELATIONS_KEY, next, "Eser ilişkisi eklendi. Atıflar değişmedi.", () => { relations = next; redraw(); });
  };
  wrap.append(form);
  return wrap;
}
