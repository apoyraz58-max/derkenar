/**
 * Kavram dizini (W3.05) in the pane, on the Denetim tab under the terms: the concepts found in the
 * text as a list to tick, the user's own concepts, and the index at the end of the document.
 * Nothing is read or written until asked.
 */
import { conceptLines, findConcepts, ownTextMask, type Concept, type ConceptChoice } from "../../core/kavramdizini.js";
import * as kw from "../kavram-word.js";
import { measure } from "../perf.js";
import * as word from "../word.js";
import { $, doc, h, run, serial, setMessage } from "./core.js";
import { ownTexts, termData } from "./istilah.js";

const WHY = { sik: "çok sık geçiyor", genel: "çok genel", gunluk: "günlük kelime", tanim: "DİA terim demiyor", tek: "kısa kelime" } as const;
const notes = () => $<HTMLInputElement>("concepts-notes").checked;

async function scan() {
  const { idx, corpus } = await termData();
  if (!idx.terms.size) throw new Error("DİA sözlüğü yüklenemedi (bağlantıyı denetleyin).");
  const mask = ownTextMask(ownTexts());
  const read = await serial(() => kw.readSegments(notes()));
  const d = doc();
  // Same length after masking: places stay valid in the document's own text.
  const found = await measure("kavram dizini: tarama", async () => findConcepts(read.map((s) => ({ ...s, text: mask(s.text) })), idx, corpus, d.terms ?? {}, d.concepts ?? {}), (x) => ({ kavram: x.length, paragraf: read.length }));
  return { read, found };
}

async function saveChoice(change: (c: Required<ConceptChoice>) => void): Promise<void> {
  const d = doc();
  const c = { add: [...(d.concepts?.add ?? [])], on: [...(d.concepts?.on ?? [])], off: [...(d.concepts?.off ?? [])] };
  change(c);
  if (c.add.length || c.on.length || c.off.length) d.concepts = c;
  else delete d.concepts;
  await serial(() => word.saveState(d));
}

function render(found: readonly Concept[]): void {
  const count = () => {
    const on = $("concepts-list").querySelectorAll("input:checked").length;
    $("concepts-summary").textContent = found.length ? `${found.length} kavram bulundu, ${on} tanesi dizine girecek.` : "Metinde DİA'da terim maddesi olan bir kavram bulunamadı. Kendi kavramlarınızı ekleyebilirsiniz.";
    $("concepts-build").toggleAttribute("disabled", !on || !kw.canReadPages());
  };
  $("concepts-list").replaceChildren(...found.map((c) => {
    const tick = h("input", { type: "checkbox", checked: c.suggested, onchange: () => {
      count();
      void run("Kaydediliyor", () => saveChoice((s) => {
        s.on = s.on.filter((k) => k !== c.key);
        s.off = s.off.filter((k) => k !== c.key);
        // Only what differs from the suggestion is kept.
        if (tick.checked && c.why) s.on.push(c.key);
        if (!tick.checked && !c.why) s.off.push(c.key);
      }));
    } }) as HTMLInputElement;
    return h("li", {},
      h("label", { class: "inline" }, tick, ` ${c.title} (${c.places.length})`),
      c.own ? h("span", { class: "muted" }, " · sizin kavramınız ") : c.why ? h("span", { class: "muted" }, ` · ${WHY[c.why]}`) : "",
      c.own ? h("button", { type: "button", class: "link", onclick: () => void run("Kaydediliyor", async () => {
        await saveChoice((s) => { s.add = s.add.filter((x) => `+~${x}` !== c.key && x !== c.title); });
        await list();
      }) }, "Kaldır") : "");
  }));
  count();
}

async function list(): Promise<void> {
  render((await scan()).found);
  $("concepts-out").hidden = false;
}

async function build(): Promise<void> {
  const { read, found } = await scan();
  const chosen = found.filter((c) => c.suggested);
  if (!chosen.length) return setMessage("Dizine girecek kavram işaretlenmemiş.", "warning");
  const first = Math.max(1, Math.floor(Number($<HTMLInputElement>("concepts-first").value)) || 1);
  const places = chosen.flatMap((c) => c.places);
  const pages = await measure("kavram dizini: sayfalar", () => serial(() => kw.readPages(read, places, (n, all) => { $("concepts-summary").textContent = `Sayfa numaraları okunuyor: ${n}/${all}`; })), () => ({ yer: places.length }));
  let i = 0;
  const lines = conceptLines(chosen.map((c) => ({ title: c.title, pages: c.places.map(() => pages[i++]).filter((p): p is number => p != null) })), first);
  const missing = pages.filter((p) => p == null).length;
  if (!lines.length) return setMessage("Word sayfa numaralarını vermedi; dizin yazılmadı.", "warning");
  await serial(() => kw.writeConceptIndex(lines));
  render(found);
  setMessage(`Kavram dizini hazır: ${lines.filter((l) => l.kind === "entry").length} kavram.${missing ? ` ${missing} yerin sayfası okunamadı.` : ""} Sayfa numaraları sabittir; metin değişince dizini yeniden oluşturun.`, missing ? "warning" : "success");
}

export function wireKavram(): void {
  $("concepts-scan").onclick = () => void run("Kavramlar aranıyor", list);
  $("concepts-build").onclick = () => void run("Kavram dizini hazırlanıyor", build);
  $("concepts-remove").onclick = () => void run("Dizin kaldırılıyor", async () => {
    const gone = await serial(() => kw.removeConceptIndex());
    setMessage(gone ? "Kavram dizini kaldırıldı." : "Belgede Künye'nin kavram dizini yok.", gone ? "success" : "info");
  });
  $("concepts-here").onclick = () => void run("Sayfa okunuyor", async () => {
    const p = await serial(() => kw.selectionPage());
    if (p) $<HTMLInputElement>("concepts-first").value = String(p);
  });
  $<HTMLFormElement>("concepts-add").onsubmit = (e) => {
    e.preventDefault();
    const input = $<HTMLInputElement>("concepts-new");
    const words = input.value.split(/[;,\n]/).map((x) => x.trim()).filter((x) => x.length > 1);
    if (!words.length) return;
    void run("Kavramlar aranıyor", async () => {
      await saveChoice((s) => { s.add = [...new Set([...s.add, ...words])]; });
      input.value = "";
      const { found } = await scan();
      render(found);
      const none = words.filter((w) => !found.some((c) => c.own && c.title === w.replace(/\s+/g, " ")));
      if (none.length) setMessage(`Metinde bulunamadı: ${none.join(", ")}. Metne girince dizine alınır.`, "info");
    });
  };
  if (!kw.canReadPages()) {
    $("concepts-support").hidden = false;
    $("concepts-here").hidden = true;
  }
}
