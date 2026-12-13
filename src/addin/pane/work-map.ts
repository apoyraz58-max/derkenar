import { buildWorkMap, filterWorks, usageLine, type WorkUsage } from "../../core/work-map.js";
import { readOrder, selectCitation } from "../word.js";
import { $, copyText, doc, h, run, serial, setMessage } from "./core.js";

function paged<T>(parent: HTMLElement, rows: T[], make: (row: T) => HTMLElement) {
  const more = h("button", { type: "button", class: "link" });
  let offset = 0;
  function append() {
    more.remove();
    const end = Math.min(offset + 30, rows.length);
    while (offset < end) parent.append(make(rows[offset++]!));
    if (offset < rows.length) {
      more.textContent = `Devamını göster (${rows.length - offset} kaldı)`;
      parent.append(more);
    }
  }
  more.onclick = append;
  append();
}

function workRow(work: WorkUsage) {
  const detail = h("details", {}, h("summary", {}, work.title,
    h("span", { class: "muted small" }, [work.details, `${work.occurrences.length} atıf`].filter(Boolean).join(" · "))));
  detail.ontoggle = () => {
    if (!detail.open || detail.children.length > 1) return;
    paged(detail, work.occurrences, row => h("button", {
      type: "button", class: "link",
      onclick: () => void run("Atıf seçiliyor", async () => {
        if (!await serial(() => selectCitation(row.id))) setMessage("Atıf bulunamadı veya aynı kimliği taşıyan birden fazla alan var. Belgeyi güncelleyip haritayı yenileyin.", "warning");
      }),
    }, usageLine(row)));
  };
  return detail;
}

let generation = 0;
export async function readMap(): Promise<void> {
  const token = ++generation;
  const list = $("work-list");
  const summary = $("work-summary");
  const query = $<HTMLInputElement>("work-query");
  const copy = $("work-copy");
  list.replaceChildren();
  query.oninput = null;
  copy.hidden = true;
  summary.textContent = "Atıflar okunuyor…";
  try {
    const fields = await serial(() => readOrder());
    if (generation !== token) return;
    const { list: works, missing } = buildWorkMap(fields, doc());
    function render() {
      const results = filterWorks(works, query.value);
      summary.textContent = (works.length ? `${results.length} / ${works.length} eser gösteriliyor.` : "Kayıtlı atıf bulunamadı.") +
        (missing ? ` ${missing} alanın kaydı eksik. Denetim sekmesini kontrol edin.` : "");
      list.replaceChildren();
      paged(list, results, workRow);
      copy.hidden = !results.length;
      copy.onclick = () => void run("Kopyalanıyor", async () => {
        await copyText(results.map(w => [w.title, w.details, ...w.occurrences.map(usageLine)].filter(Boolean).join("\n")).join("\n\n"));
        setMessage(`${results.length} eserin eşleşen atıfları panoya kopyalandı.`, "success");
      });
    }
    query.oninput = render;
    render();
  } catch (error) {
    if (generation !== token) return;
    summary.textContent = "Harita okunamadı. Yeniden deneyin.";
    throw error;
  }
}
