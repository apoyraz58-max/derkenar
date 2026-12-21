import { type CatalogRow, fromCatalog } from "../../../../src/core/otorite/sahis.js";
import { PERSON_RELATION_LABEL } from "../../../../src/core/otorite/iliski.js";
import type { RelationSlip } from "../../../kutuphane/iliskiler.js";
import { call } from "./api.js";
import { clear, h } from "./dom.js";

export const degrees = { muhtemel: "muhtemel", kesin: "kesin", kuvvetli: "kuvvetli", zayif: "zayıf", ihtilafli: "ihtilaflı" };
const options = (labels: Record<string, string>) => Object.entries(labels).map(([value, text]) => h("option", { value }, text));
const label = (p: CatalogRow) => [p.shortName, p.deathDate, p.description].filter(Boolean).join(" · ");

export function relationsButton(person: CatalogRow, panel: HTMLElement) {
  const kp = fromCatalog(person)?.id;
  if (!kp) return null;
  return h("button", { class: "btn small", onclick: () => {
    clear(panel, editor(person, kp, () => clear(panel)));
    panel.scrollIntoView({ block: "start" });
  } }, "İlmî ilişkiler");
}

function editor(person: CatalogRow, kp: string, close: () => void) {
  const rows = h("div"), message = h("p", { role: "status" });
  const error = (e: unknown) => clear(message, (e as Error).message);
  const input = (placeholder = "") => h("input", { placeholder, maxlength: 2000 });
  const query = input("En az iki harf");
  const other = h("select", { "aria-label": "İkinci şahıs" });
  const type = h("select", {}, ...options(PERSON_RELATION_LABEL));
  const certainty = h("select", {}, ...options(degrees));
  const work = h("select", {}, h("option", { value: "" }, "Eser seçin"));
  const institution = input(), source = input(), date = input("H. 505 veya M. 1111"), place = input(), volume = input(), page = input(), note = input();
  let generation = 0;
  query.oninput = () => { generation++; clear(other); };
  const search = h("button", { class: "btn", onclick: async () => {
    const run = ++generation;
    try {
      const people = await call<CatalogRow[]>("vefeyatSearch", query.value);
      if (run !== generation) return;
      clear(other, h("option", { value: "" }, "Şahıs seçin"));
      for (const p of people) {
        const id = fromCatalog(p)?.id;
        if (id && id !== kp) other.append(h("option", { value: p.source }, label(p) + " · " + id));
      }
      clear(message, other.options.length > 1 ? "" : "Başka şahıs bulunamadı.");
    } catch (e) { error(e); }
  } }, "Şahıs ara");
  const refresh = async () => {
    const list = await call<RelationSlip[]>("relationList", kp);
    clear(rows, h("strong", {}, "Kayıtlar (" + list.length + ")"));
    for (const s of list) {
      const r = s.relation, ref = r.sources[0]!;
      rows.append(h("div", { class: "card" }, h("div", { class: "card-main" },
        h("strong", {}, s.first.shortName + " → " + s.second.shortName + " · " + PERSON_RELATION_LABEL[r.type]),
        h("div", { class: "muted small" }, r.from + " → " + r.to),
        h("div", {}, [degrees[r.certainty], s.title, r.work, r.date?.text, r.place, s.institution, r.note].filter(Boolean).join(" · ")),
        h("div", {}, [ref.title, ref.volume && "c. " + ref.volume, ref.page && "s. " + ref.page].filter(Boolean).join(", ")),
        h("div", { class: "muted" }, s.findings.map((f) => f.message).join(" "))),
        h("button", { class: "btn danger", onclick: async () => {
          if (!window.confirm("Bu ilişki kaydı silinsin mi?")) return;
          try { await call("relationDelete", s.id); await refresh(); } catch (e) { error(e); }
        } }, "İlişkiyi sil")));
    }
  };
  const save = h("button", { class: "btn primary", onclick: async () => {
    save.disabled = true;
    try {
      await call("relationSave", { first: person.source, second: other.value, type: type.value, certainty: certainty.value,
        institution: institution.value, date: date.value, place: place.value, work: work.value, source: source.value, volume: volume.value, page: page.value, note: note.value });
      for (const field of [institution, source, volume, page, place, date, note, work, other]) field.value = "";
      clear(message, "İlişki kaydedildi.");
      await refresh();
    } catch (e) { error(e); } finally { save.disabled = false; }
  } }, "İlişkiyi kaydet");
  void refresh().catch(error);
  void call<{ id?: string; title: string }[]>("works").then((items) => {
    for (const w of items) if (w.id) work.append(h("option", { value: w.id }, w.title + " · " + w.id));
  }).catch(error);
  const field = (name: string, control: HTMLElement) => h("label", {}, name, control);
  return h("section", { class: "form" },
    h("div", { class: "row-actions" }, h("strong", {}, "İlmî ilişkiler · " + label(person)), h("button", { class: "btn", onclick: close }, "Kapat")),
    h("p", { class: "muted" }, "Yalnız bu cihazda saklanır. Çağdaşlık görüşme kanıtı değildir. İlk şahıs hoca, icâzet veren veya şerh ya da reddiye yazarıdır."),
    rows, field("İkinci şahsı ara", query), search, other, field("İlişki türü", type), field("Kesinlik", certainty),
    field("Eser (eser okumada zorunlu)", work), field("Tarih", date), field("Yer", place), field("Kurum", institution),
    field("Kaynak adı (zorunlu)", source), field("Cilt", volume), field("Sayfa", page), field("Not", note), message, save);
}
