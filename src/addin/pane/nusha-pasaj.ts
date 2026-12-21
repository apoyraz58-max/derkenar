/**
 * "Baskılar" panelinde yazma nüshalar ve pasajlar (W3.04, AC-W3.04-13). Kurallar çekirdekte
 * (`core/otorite/nusha-pasaj.ts`). Fişler meta deposunda; atıf ve belge kendiliğinden değişmez.
 * Bir baskıdaki pasaj tek tıkla atıf sepetine cilt ve sayfasıyla konur.
 */
import { editionLabel, workKeyOfItem } from "../../core/baskilar.js";
import type { WorkRef } from "../../core/otorite/eser-kayit.js";
import { sourceText } from "../../core/otorite/ek.js";
import {
  type StoredManuscript, type StoredPassage, MANUSCRIPTS_KEY, PASSAGES_KEY, addManuscript, addPassage, draftManuscript, draftPassage,
  manuscriptLabel, manuscriptsOfWork, parseManuscripts, parsePassages, passageLocation, passagesOfWork, sameVolume,
} from "../../core/otorite/nusha-pasaj.js";
import type { Item } from "../../core/zotero.js";
import { getMeta, setMeta } from "../store.js";
import { S, h, setMessage, work } from "./core.js";

let manuscripts: StoredManuscript[] | null = null;
let passages: StoredPassage[] | null = null;

async function load(): Promise<void> {
  const [m, p] = await Promise.all([getMeta<unknown>(MANUSCRIPTS_KEY).catch(() => undefined), getMeta<unknown>(PASSAGES_KEY).catch(() => undefined)]);
  manuscripts ??= parseManuscripts(m);
  passages ??= parsePassages(p);
}

export function resetManuscriptsAndPassages(): void {
  manuscripts = null;
  passages = null;
}

export type CiteAt = (item: Item, at: { volume?: string; locator: string }) => void;

async function save(key: string, value: unknown, message: string, after: () => void): Promise<void> {
  try {
    await setMeta(key, value);
  } catch (e) {
    setMessage(`Kaydedilemedi: ${e instanceof Error ? e.message : String(e)}`, "warning");
    return;
  }
  after();
  setMessage(message, "success");
}

const input = (name: string, placeholder: string, label = placeholder) => h("input", { class: "field", name, placeholder, "aria-label": label });
const removeButton = (onClick: () => void) => {
  const b = h("button", { type: "button", class: "link" }, "Kaldır");
  b.onclick = onClick;
  return b;
};

/** Eserin kütüphanedeki baskıları (aynı eser anahtarı = aynı eser kimliği; kimlik özeti hesaplanmaz). */
function editionsOf(self: WorkRef): Item[] {
  return S.items.filter((it) => !it.deleted && workKeyOfItem(it) === self.key);
}

export async function manuscriptAndPassageSection(self: WorkRef, redraw: () => void, cite: CiteAt): Promise<HTMLElement[]> {
  await load();
  const out: HTMLElement[] = [];

  // Nüshalar.
  const mine = manuscriptsOfWork(manuscripts!, self.id);
  out.push(h("strong", {}, `Yazma nüshalar${mine.length ? ` (${mine.length})` : ""}`));
  const mList = h("ul", { class: "inventory ed-mss" });
  if (!mine.length) mList.append(h("li", { class: "muted small" }, "Nüsha eklenmemiş."));
  for (const m of mine) {
    const basis = [m.source ? `kaynak: ${sourceText(m.source)}` : "", m.inspected ? "nüsha incelendi" : "nüsha incelenmedi (katalog bilgisi)"].filter(Boolean).join(" · ");
    const more = [m.folios ? `vr. ${m.folios}` : "", m.copyist ? `müstensih: ${m.copyist}` : "", m.copied ? `istinsah: ${m.copied}` : ""].filter(Boolean).join(" · ");
    const others = sameVolume(manuscripts!, m);
    mList.append(h("li", {}, h("strong", {}, manuscriptLabel(m)), more ? ` · ${more}` : "", h("span", { class: "muted" }, ` (${basis})`), h("br"),
      h("span", { class: "muted small" }, `Nüsha kimliği: ${m.id}${others.length ? ` · aynı ciltte: ${others.map((o) => o.work.title).join(", ")}` : ""}`), m.note ? h("span", { class: "muted small" }, ` · ${m.note}`) : "", " ",
      removeButton(() => {
        const next = manuscripts!.filter((x) => x.key !== m.key);
        void save(MANUSCRIPTS_KEY, next, "Nüsha fişi kaldırıldı.", () => { manuscripts = next; redraw(); });
      })));
  }
  out.push(mList, manuscriptForm(self, redraw));

  // Pasajlar.
  const ps = passagesOfWork(passages!, self.id);
  out.push(h("strong", {}, `Pasajlar${ps.length ? ` (${ps.length})` : ""}`));
  const pList = h("ul", { class: "inventory ed-passages" });
  if (!ps.length) pList.append(h("li", { class: "muted small" }, "Pasaj eklenmemiş."));
  for (const p of ps) {
    const li = h("li", {}, h("strong", {}, passageLocation(p.at)), p.quote ? h("span", {}, ` — “${p.quote}”`) : "", p.note ? h("span", { class: "muted" }, ` · ${p.note}`) : "", h("br"), h("span", { class: "muted small" }, `Pasaj kimliği: ${p.id}`), " ");
    if ("edition" in p.at) {
      const at = p.at;
      const it = work(at.edition);
      if (it) {
        const b = h("button", { type: "button", class: "link ed-passage-cite" }, "Atıfa ekle");
        b.onclick = () => {
          cite(it, { volume: at.volume, locator: at.endPage ? `${at.page}-${at.endPage}` : at.page });
          setMessage(`Atıfa eklendi: ${passageLocation(at)}. Ekle'ye basın.`, "success");
        };
        li.append(b, " ");
      } else li.append(h("span", { class: "muted small" }, "(baskı kütüphanede yok) "));
    }
    li.append(removeButton(() => {
      const next = passages!.filter((x) => x.key !== p.key);
      void save(PASSAGES_KEY, next, "Pasaj fişi kaldırıldı.", () => { passages = next; redraw(); });
    }));
    pList.append(li);
  }
  out.push(pList, passageForm(self, mine, redraw));
  return out;
}

function manuscriptForm(self: WorkRef, redraw: () => void): HTMLElement {
  const wrap = h("details", { class: "ed-add" }, h("summary", {}, "Nüsha ekle"));
  const library = input("ms-library", "Kütüphane (zorunlu)", "Kütüphane");
  const collection = input("ms-collection", "Koleksiyon (isteğe bağlı)", "Koleksiyon");
  const shelfmark = input("ms-shelfmark", "Demirbaş no. (zorunlu)", "Demirbaş");
  const folios = input("ms-folios", "Varak (ör. 1b-85a)", "Varak");
  const copyist = input("ms-copyist", "Müstensih", "Müstensih");
  const copied = input("ms-copied", "İstinsah tarihi (ör. 890/1485)", "İstinsah tarihi");
  const source = input("ms-source", "Kaynak: katalog, fihrist (cilt, sayfa ayrı)", "Kaynak");
  const volume = input("ms-volume", "Cilt"), page = input("ms-page", "Sayfa");
  const inspected = h("input", { type: "checkbox", name: "ms-inspected" });
  const note = input("ms-note", "Not (isteğe bağlı)", "Not");
  const form = h("form", {}, library, collection, shelfmark, h("div", { class: "ed-pair" }, folios, copied), copyist, source, h("div", { class: "ed-pair" }, volume, page),
    h("label", { class: "small" }, inspected, " Nüshayı kendim inceledim"), note, h("button", { type: "submit", class: "secondary" }, "Nüshayı ekle"));
  form.onsubmit = (ev: Event) => {
    ev.preventDefault();
    const t = source.value.trim();
    const d = draftManuscript({
      work: self, library: library.value, collection: collection.value, shelfmark: shelfmark.value, folios: folios.value, copyist: copyist.value, copied: copied.value,
      source: t ? { kind: "diger", title: t, volume: volume.value, page: page.value } : undefined, inspected: inspected.checked, note: note.value,
    });
    if (!d.ok) return setMessage(d.reason, "warning");
    const next = addManuscript(manuscripts!, d.manuscript);
    void save(MANUSCRIPTS_KEY, next, `Nüsha eklendi: ${manuscriptLabel(d.manuscript)}.`, () => { manuscripts = next; redraw(); });
  };
  wrap.append(form);
  return wrap;
}

function passageForm(self: WorkRef, mss: readonly StoredManuscript[], redraw: () => void): HTMLElement {
  const wrap = h("details", { class: "ed-add" }, h("summary", {}, "Pasaj ekle"));
  const place = h("select", { class: "field", name: "ps-place", "aria-label": "Baskı ya da nüsha" });
  const editions = editionsOf(self);
  for (const it of editions) place.append(h("option", { value: `b:${it.key}` }, `Baskı: ${editionLabel(it)}`));
  for (const m of mss) place.append(h("option", { value: `n:${m.id}` }, `Nüsha: ${manuscriptLabel(m)}`));
  const volume = input("ps-volume", "Cilt", "Cilt");
  const start = input("ps-start", "Sayfa ya da varak (ör. 45, 12a)", "Başlangıç");
  const end = input("ps-end", "Bitiş (isteğe bağlı)", "Bitiş");
  const quote = h("textarea", { class: "field", name: "ps-quote", rows: "2", placeholder: "Kısa alıntı (isteğe bağlı)", "aria-label": "Alıntı" });
  const note = input("ps-note", "Not (isteğe bağlı)", "Not");
  const sync = () => { volume.hidden = !place.value.startsWith("b:"); };
  place.onchange = sync;
  sync();
  const form = h("form", {}, place, h("div", { class: "ed-pair" }, volume, start, end), quote, note, h("button", { type: "submit", class: "secondary" }, "Pasajı ekle"));
  if (!editions.length && !mss.length) form.replaceChildren(h("p", { class: "muted small" }, "Pasaj için önce bu eserin bir baskısını kütüphaneye ya da bir nüshasını buraya ekleyin."));
  form.onsubmit = (ev: Event) => {
    ev.preventDefault();
    const v = place.value;
    const it = v.startsWith("b:") ? editions.find((x) => `b:${x.key}` === v) : undefined;
    const m = v.startsWith("n:") ? mss.find((x) => `n:${x.id}` === v) : undefined;
    if (!it && !m) return setMessage("Pasajın baskısını ya da nüshasını seçin.", "warning");
    const d = draftPassage({
      work: self, place: it ? { edition: it.key, label: editionLabel(it) } : { manuscript: m!.id, label: manuscriptLabel(m!) },
      volume: it ? volume.value : undefined, start: start.value, end: end.value, quote: quote.value, note: note.value,
    });
    if (!d.ok) return setMessage(d.reason, "warning");
    const next = addPassage(passages!, d.passage);
    void save(PASSAGES_KEY, next, `Pasaj eklendi: ${passageLocation(d.passage.at)}.`, () => { passages = next; redraw(); });
  };
  wrap.append(form);
  return wrap;
}
