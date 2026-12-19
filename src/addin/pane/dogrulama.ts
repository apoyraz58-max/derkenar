/**
 * Kaynak doğrulama (W3.06) in the pane: a record compared with Künye's catalogs (kitap, makale, DİA,
 * Şamile). In the record editor (⋯ → Kataloğa göre doğrula) and on the Denetim tab for many records.
 * The catalog's values go into the record only when the user takes them, field by field.
 */
import { type Candidate, type FieldCheck, type Verification, VERDICT_LABEL, applyCorrection, candidateQuery, verifyItem } from "../../core/dogrulama.js";
import { type BookDispute, articleItem, bookDisputes, bookItem, diaItem } from "../../core/builtin.js";
import { type Item, creatorLine, titleOf } from "../../core/zotero.js";
import { builtinCandidates } from "./builtin.js";
import { catalogHits } from "./catalog.js";
import { h } from "./core.js";
import { measure } from "../perf.js";

const line = (item: Item, label: string): string => new RegExp(`^${label}: (.+)$`, "m").exec(item.fields.extra ?? "")?.[1] ?? "";

function candidate(item: Item, disputes: readonly BookDispute[] = []): Candidate {
  const how = line(item, "Doğrulama");
  const d: Record<string, string[]> = {};
  for (const [field, values] of disputes) d[field] = values.map(([v]) => v).filter(Boolean);
  return { item, source: line(item, "Kaynak") || item.fields.libraryCatalog || "katalog", ...(how ? { how } : {}), ...(disputes.length ? { disputes: d } : {}) };
}

/** The catalog records that may be this record (Künye's own catalogs only; nothing goes out). */
export async function candidatesFor(item: Item): Promise<Candidate[]> {
  const q = candidateQuery(item);
  if (q.length < 3) return [];
  const [b, shamela] = await Promise.all([builtinCandidates(q), Promise.resolve(catalogHits(q, 8))]);
  return [
    ...b.books.map((r) => candidate(bookItem(r), bookDisputes(r))),
    ...b.articles.map((r) => candidate(articleItem(r))),
    ...b.dia.map((e) => candidate(diaItem(e))),
    ...shamela.map((x) => candidate(x.item())),
  ];
}

export async function verify(item: Item): Promise<Verification> {
  return measure("kaynak doğrulama", async () => verifyItem(item, await candidatesFor(item)), (v) => ({ sonuç: v.verdict, baskı: v.editions.length }));
}

const STATE_LABEL: Record<FieldCheck["state"], string> = { ayni: "aynı", farkli: "farklı", "eksik-bende": "kayıtta yok", "eksik-katalogda": "katalogda yok", ihtilafli: "kaynaklarda ihtilaflı" };

/**
 * The result as a section: verdict, where it was compared, the fields, and the editions to choose
 * from. `take` writes one catalog value (or a whole edition's print) into the record.
 */
export function verificationView(v: Verification, take: (fn: (item: Item) => Item) => void): HTMLElement {
  const from = v.candidate?.item;
  const rows = v.fields.filter((f) => f.state !== "ayni" || f.field === "title").map((f) =>
    h("tr", { class: `v-${f.state}` },
      h("th", {}, f.label),
      h("td", {}, f.mine || "—"),
      h("td", {}, f.catalog || "—"),
      h("td", {}, STATE_LABEL[f.state], " ",
        from && (f.state === "farkli" || f.state === "eksik-bende") && (f.field !== "creators" || f.state === "eksik-bende")
          ? h("button", { type: "button", class: "link v-take", title: "Kataloğun değerini kayda yazar", onclick: () => take((it) => applyCorrection(it, f, from)) }, "Kataloğunkini al")
          : null)));
  return h("section", { class: `verify verify-${v.verdict}` },
    h("h2", {}, "Kataloğa göre: ", h("span", { class: "v-verdict" }, VERDICT_LABEL[v.verdict])),
    h("p", { class: "small" }, v.note),
    v.candidate ? h("p", { class: "small muted" }, `Karşılaştırılan: ${v.candidate.source}${v.candidate.how ? ` (${v.candidate.how})` : ""}`) : null,
    rows.length ? h("table", { class: "v-fields small" }, h("tr", {}, h("th", {}, ""), h("th", {}, "Kayıt"), h("th", {}, "Katalog"), h("th", {}, "")), ...rows) : null,
    v.editions.length > 1
      ? h("div", { class: "small" }, h("p", {}, "Katalogdaki baskılar (kullandığınızı seçin; yalnız yayınevi, yer, yıl ve baskı yazılır):"),
          h("ul", { class: "plain" }, ...v.editions.map((e) => h("li", {},
            [e.item.fields.place, e.item.fields.publisher, e.item.fields.date, e.item.fields.edition && `${e.item.fields.edition}. bs.`].filter(Boolean).join(", ") || "(baskı bilgisi yok)",
            " ",
            h("button", { type: "button", class: "link v-edition", onclick: () => take((it) => ({ ...it, fields: { ...it.fields, publisher: e.item.fields.publisher ?? "", place: e.item.fields.place ?? "", date: e.item.fields.date ?? "", edition: e.item.fields.edition ?? "" } })) }, "Bu baskı")))))
      : null);
}

/** One line of the Denetim list. */
export function verificationRow(item: Item, v: Verification, open: () => void): HTMLElement {
  return h("li", { class: `verify-row verify-${v.verdict}` },
    h("button", { type: "button", class: "link", onclick: open }, `${creatorLine(item) || "—"}, ${titleOf(item) || "(başlıksız)"}`),
    h("div", { class: "small" }, h("b", {}, VERDICT_LABEL[v.verdict]), ` · ${v.note}`));
}
