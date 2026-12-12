import { type CatalogRow, externalFromUrl, idFromExternal } from "../../../../src/core/otorite/sahis.js";
import { type EditionResults, type LocalEdition, proposedPage, verifiedSlip } from "../../../kutuphane/tabakat.js";
import { call } from "./api.js";
import type { OpenPdf } from "./arastirma.js";
import { clear, h } from "./dom.js";

const message = (error: unknown) => h("p", { class: "notice" }, (error as Error).message);

export function tabakatButton(person: CatalogRow, panel: HTMLElement, open: OpenPdf) {
  const ext = externalFromUrl(person.source);
  const id = ext && idFromExternal([ext]);
  if (!id) return null;
  return h("button", { class: "btn small", onclick: () => {
    clear(panel, comparison(person, id, open, () => clear(panel)));
    panel.scrollIntoView({ block: "start" });
  } }, "Tabakat");
}

function comparison(person: CatalogRow, id: string, open: OpenPdf, close: () => void) {
  const filter = h("input", { type: "search", placeholder: "Eser, neşir veya PDF adı", "aria-label": "Nüsha ara" });
  const names = h("input", { dir: "auto", "aria-label": "Başlık yazımları", maxLength: 640,
    value: [...new Set([person.shortName, person.fullName, person.originalName].filter((n) => n && n !== "---"))].join(" | ") });
  const sources = h("div");
  const selected = new Map<string, LocalEdition>();
  const chosen = h("div", { class: "row-actions" });
  const results = h("div", { class: "tabakat-columns" });
  const search = h("button", { class: "btn primary", disabled: true }, "Başlıkları karşılaştır");
  const update = () => {
    clear(results);
    search.disabled = !selected.size;
    clear(chosen, ...[...selected.values()].map((edition) => h("button", { class: "btn small", onclick: () => {
      selected.delete(edition.attachmentKey);
      update();
    } }, "× " + edition.label)));
    for (const button of sources.querySelectorAll<HTMLButtonElement>("button[data-att]")) {
      button.disabled = selected.has(button.dataset.att!) || selected.size >= 3;
    }
  };
  let seq = 0;
  async function load() {
    const run = ++seq;
    try {
      const r = await call<{ editions: LocalEdition[]; more: boolean }>("tabakatSources", filter.value);
      if (run !== seq) return;
      clear(sources, !r.editions.length ? "Yerel PDF bulunamadı." : null, r.more ? "İlk 60 sonuç. Aramayı daraltın." : null,
        ...r.editions.map((edition) => h("div", { class: "row-actions" },
          h("button", { class: "btn small", dataset: { att: edition.attachmentKey }, disabled: selected.size >= 3 || selected.has(edition.attachmentKey),
            onclick: () => { selected.set(edition.attachmentKey, edition); update(); } }, "Seç"),
          h("span", { dir: "auto" }, edition.label))));
    } catch (e) { if (run === seq) clear(sources, message(e)); }
  }
  void load();
  filter.onkeydown = (ev) => { if (ev.key === "Enter") void load(); };
  names.oninput = () => clear(results);
  search.onclick = () => {
    if (!selected.size) return;
    const aliases = names.value.split("|").map((n) => n.trim()).filter(Boolean);
    if (!aliases.length || aliases.length > 4 || aliases.some((n) => n.length > 160)) {
      clear(results, "En çok dört yazım girin. Her biri en çok 160 karakter olabilir.");
      return;
    }
    clear(results, ...[...selected.values()].map((edition) => editionColumn(edition, id, aliases, open)));
  };
  return h("section", { class: "tabakat" },
    h("div", { class: "row-actions" }, h("strong", {}, "Tabakat · " + person.shortName), h("code", {}, id),
      h("button", { class: "btn small", onclick: close }, "Kapat")),
    h("p", {}, "Hanefî fakih ve usûlcüler için pilot. Kendi nüshalarınızdan en çok üç PDF seçin. Örneğin el-Cevâhirü’l-mudıyye, Tâcü’t-terâcim veya el-Fevâidü’l-behiyye."),
    h("label", {}, "Madde başı yazımları ( | ile ayırın)", names),
    h("div", { class: "row-actions" }, filter, h("button", { class: "btn", onclick: load }, "Nüsha ara")),
    h("div", { class: "tabakat-sources" }, sources), chosen, search,
    h("p", { class: "muted" }, "Arama yereldir. İsim benzerliği biyografi kanıtı değildir. Yalnız kaydettiğiniz fişler yedeklere, eşitlemeye ve kart aktarımına girebilir."),
    results);
}

function editionColumn(edition: LocalEdition, id: string, aliases: string[], open: OpenPdf) {
  const { itemKey, attachmentKey } = edition;
  const query = () => call<EditionResults>("tabakatSearch", itemKey, attachmentKey, aliases);
  const list = h("div", {}, "Dizin denetleniyor…");
  const column = h("section", {}, h("strong", { dir: "auto" }, edition.label),
    h("button", { class: "btn small", onclick: () => open(itemKey, attachmentKey) }, "PDF’yi aç"), list);
  void query().then((r) => {
    clear(list, r.truncated ? h("p", { class: "notice" }, "Sınırlı sonuç. Yazım başına ilk 250 sayfa ve en çok 40 aday gösterilir.") : null,
      r.emptyPages ? h("p", {}, r.emptyPages + " sayfada metin yok. OCR gerekebilir.") : null,
      !r.hits.length ? "Başlık adayı bulunamadı." : null);
    for (const hit of r.hits) {
      const page = h("input", { value: proposedPage(r.doc, hit.page), maxLength: 40, "aria-label": "Basılı sayfa" });
      const volume = h("input", { value: r.doc.volume ?? "", maxLength: 40, "aria-label": "Cilt" });
      const confirm = h("input", { type: "checkbox" });
      const status = h("p", { class: "muted", role: "status" }, "Doğrulanmadı");
      const save = h("button", { class: "btn small", disabled: true }, "Doğrula ve fişe aktar");
      function change() { confirm.checked = false; save.disabled = true; }
      page.oninput = volume.oninput = change;
      confirm.onchange = () => { save.disabled = !confirm.checked || !page.value.trim(); };
      save.onclick = async () => {
        save.disabled = confirm.disabled = page.disabled = volume.disabled = true;
        try {
          const slip = verifiedSlip(r, await query(), hit, id, volume.value, page.value, confirm.checked);
          if (!list.contains(save) || !list.isConnected) throw new Error("Kaynak paneli değişti. Yeniden deneyin.");
          await call("saveFis", slip);
          clear(status, "Doğrulandı ve Fişler’e kaydedildi.");
        } catch (e) {
          clear(status, "Doğrulanmadı. ", message(e));
          confirm.disabled = page.disabled = volume.disabled = false;
          change();
        }
      };
      list.append(h("article", {}, h("button", { class: "btn small", onclick: () => open(itemKey, attachmentKey, hit.page) },
        "PDF s. " + hit.page + (hit.source === "ocr" ? " · OCR" : "")),
        h("p", { dir: "auto", class: "tabakat-quote" }, hit.excerpt), status,
        h("label", {}, "Cilt (varsa)", volume), h("label", {}, "Basılı sayfa", page),
        h("label", {}, confirm, " Şahsı, pasajı, cildi ve sayfayı nüshadan kontrol ettim."), save));
    }
  }).catch((e) => clear(list, message(e)));
  return column;
}
