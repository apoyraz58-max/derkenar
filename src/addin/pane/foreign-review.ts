import type { CslItem } from "../../core/types.js";
import { creatorLine, isNoteItem, titleOf, yearOf, toCsl, type Item } from "../../core/zotero.js";
import { $, S, download, h, run, serial, setMessage } from "./core.js";
import { goToForeign } from "../word.js";

export interface Issue {
  code: string;
  key: string;
  reason: string;
  inNote: boolean;
  missing: number[];
}

export interface Review {
  partial: boolean;
  // Only metadata is held here. No Word ranges or copies of the XML tree.
  choices: Map<string, Map<number, CslItem>>;
  snapshot?: string[];
  /** The künye chosen for a work that has more than one in the document (identity → signature). */
  versions?: Map<string, string>;
}

/** A work whose footnotes carry different künyes. */
export interface Conflict {
  identity: string;
  title: string;
  options: { signature: string; label: string; detail: string }[];
}

export const partialWarning =
  "Kısmi kopyada çözülemeyen alanlar ve varsa eski kaynakça önceki programa bağlı kalır. İki program birbirinin atıflarını saymaz. İlk ve kısa atıfları ve kaynakçayı teslimden önce kontrol edin. Eski programın kaynakçasını yenilemeyin.";

function label(item: Item) {
  return [creatorLine(item), titleOf(item), yearOf(item), item.fields.edition, item.fields.publisher].filter(Boolean).join(" · ");
}

function choose(issue: Issue, index: number, choices: Map<number, CslItem>) {
  const name = index + 1 + ". kaynağı kütüphanede ara";
  const input = h("input", { type: "search", placeholder: name, "aria-label": name });
  const results = h("div");
  const pick = h("p");
  const show = () => {
    const selected = choices.get(index);
    const item = selected && S.byKey.get(selected.id);
    pick.replaceChildren();
    if (item)
      pick.append(
        "Seçilen " + (index + 1) + ". kaynak — " + label(item),
        h(
          "button",
          {
            type: "button",
            class: "link",
            onclick: () => {
              choices.delete(index);
              show();
            },
          },
          "Seçimi kaldır",
        ),
      );
  };
  show();
  input.oninput = () => {
    results.replaceChildren();
    const query = input.value.trim();
    if (!query) return;
    for (const { item } of S.index.search(query, 15)) {
      if (item.deleted || isNoteItem(item) || !titleOf(item)) continue;
      results.append(
        h(
          "button",
          {
            type: "button",
            class: "link",
            onclick: () => {
              choices.set(index, toCsl(item));
              input.value = "";
              results.replaceChildren();
              show();
            },
          },
          label(item),
        ),
      );
    }
    if (!results.childElementCount) results.textContent = "Eşleşen kayıt bulunamadı.";
  };
  return h("div", {}, input, results, pick);
}

export function showReview(lines: string[], issues: Issue[], review: Review, canKeep: boolean, retry: (review: Review) => Promise<void>, conflicts: Conflict[] = []) {
  const actions = $("foreign-actions");
  const list = $("foreign-report");
  actions.replaceChildren();
  list.replaceChildren();
  list.scrollTop = 0;
  list.hidden = actions.hidden = $("foreign-cancel").hidden = false;
  const heading = (c: Conflict) => `${c.title} — belgede ${c.options.length} farklı künyesi var. Kaynakçada kullanılacak olanı seçin.`;
  const report = [...lines, ...conflicts.map((c) => [heading(c), ...c.options.map((o) => `${o.label}\n${o.detail}`)].join("\n")), ...issues.map((i) => i.reason)];
  const versions = (review.versions ??= new Map());
  actions.append(
    h(
      "button",
      {
        type: "button",
        class: "link",
        id: "foreign-export",
        onclick: () => {
          download(
            "Kunye-inceleme.txt",
            ["Künye · Atıf incelemesi", new Date().toLocaleString("tr-TR"), ...report].join("\n\n"),
            "text/plain;charset=utf-8",
          );
        },
      },
      "İnceleme raporunu indir (.txt)",
    ),
    h("p", { class: "small muted" }, "Rapor, gösterilen atıf metinlerini içerir."),
  );
  for (const line of lines) list.append(h("p", {}, line));
  for (const [n, c] of conflicts.entries())
    list.append(
      h(
        "section",
        { class: "foreign-conflict" },
        h("p", {}, heading(c)),
        ...c.options.map((o) => {
          const input = h("input", { type: "radio", name: `foreign-version-${n}`, checked: versions.get(c.identity) === o.signature });
          input.onchange = () => versions.set(c.identity, o.signature);
          return h("label", { class: "inline" }, input, ` ${o.label}${o.detail ? ` — ${o.detail}` : ""}`);
        }),
      ),
    );
  for (const issue of issues) {
    const choices = review.choices.get(issue.key) ?? new Map<number, CslItem>();
    review.choices.set(issue.key, choices);
    list.append(
      h(
        "section",
        {},
        h("p", {}, issue.reason),
        h(
          "button",
          {
            type: "button",
            class: "link",
            onclick: () => {
              void run("Alana gidiliyor", () => serial(() => goToForeign(issue.code, issue.inNote)));
            },
          },
          "Word’de alana git",
        ),
        ...issue.missing.map((i) => choose(issue, i, choices)),
      ),
    );
  }
  const ticket = actions.firstChild;
  const again = (partial: boolean) => {
    void run("Seçimler denetleniyor", () =>
      serial(async () => {
        if (!actions.isConnected || actions.firstChild !== ticket) return;
        await retry({ ...review, partial });
      }),
    );
  };
  if (conflicts.length || issues.some((i) => i.missing.length)) {
    actions.append(h("button", { id: "foreign-match", type: "button", onclick: () => again(false) }, "Seçimleri uygula ve yeniden incele"));
  }
  if (canKeep) {
    actions.append(
      h(
        "details",
        {},
        h("summary", {}, "Çözülemeyen alanları koru"),
        h("p", { class: "small" }, partialWarning),
        h("button", { id: "foreign-partial", type: "button", onclick: () => again(true) }, "Kısmi kopyayı önizle"),
      ),
    );
  }
  if (issues.length || conflicts.length) setMessage("Sorunlu alanları inceleyin. Özgün belge değişmedi.", "warning");
}
