/**
 * Denetim: İSNAD yazım denetimi over the cited works, the whole library, a
 * collection or the ticked items. Fixes go to the library record (and to the
 * document's copy), then the document refreshes.
 */
import { type Issue, LEVEL_LABEL, applyFix, apostropheReport, checkItem, AUTO } from "../../core/isnad.js";
import { nameVariants, unifyName } from "../../core/names.js";
import { type Item, creatorLine, now, titleOf } from "../../core/zotero.js";
import * as word from "../word.js";
import { ageCount, checkCitations, type CitationIssue } from "../../core/citecheck.js";
import { keepEdited, revertEdited, type FoundCitation } from "../../core/docstate.js";
import { refresh } from "./document.js";
import { $, S, copyText, doc, h, putItems, run, serial, setMessage, showView, takeSnapshot } from "./core.js";
import { openEditor } from "./editor.js";
import { inCurrentView } from "./library.js";
import { personIssues } from "./persons.js";
import { fieldVariants, unifyField } from "../../core/library.js";
import { openTaskReport } from "../../core/gorev.js";
import { type Verdict, VERDICT_LABEL } from "../../core/dogrulama.js";

/** Fixes applied by "Önerilen düzeltmeleri uygula"; case changes stay manual. */
/** "Önerilen düzeltmeleri uygula": the mechanical fixes also made when a work is added, and a few more. */
const SAFE = new Set([...AUTO, "volume", "issue", "url", "dia-name"]);

let lastItems: Item[] = [];
let lastIssues: Issue[] = [];

function scopeItems(order: readonly FoundCitation[]): Item[] {
  const scope = $<HTMLSelectElement>("chk-scope").value;
  if (scope === "document") return [...new Set(order.flatMap(f => doc().citations[f.id]?.items?.map(r => r.id) ?? []))].map((k) => S.byKey.get(k) ?? doc().items[k]).filter((x): x is Item => Boolean(x));
  if (scope === "collection") return S.items.filter(inCurrentView);
  if (scope === "selected") return [...S.selected].map((k) => S.byKey.get(k)).filter((x): x is Item => Boolean(x));
  return S.items.filter((i) => !i.deleted);
}

let generation = 0;
/** "!denetle-atif" (Künye Komut): only the works of the citation at the cursor, once. */
let only: string[] | null = null;

export async function checkCitationAtCursor(): Promise<void> {
  const id = await serial(() => word.citationAtSelection());
  const refs = id ? doc().citations[id]?.items : undefined;
  if (!refs?.length) return setMessage("İmleç bir Künye atıfının içinde değil; imleci atıfın üzerine getirip yeniden deneyin.", "info");
  only = [...new Set(refs.map((r) => r.id))];
  showView("denetim");
  runCheck();
}

export function runCheck(): void {
  const token = ++generation;
  const focus = only;
  only = null;
  if (focus) {
    $("chk-list").replaceChildren();
    void run("Denetleniyor", async () => {
      const withInfo = $<HTMLInputElement>("chk-info").checked;
      lastItems = focus.map((k) => S.byKey.get(k) ?? doc().items[k]).filter((x): x is Item => Boolean(x));
      lastIssues = lastItems.flatMap((i) => [...checkItem(i), ...personIssues(i)]).filter((i) => withInfo || i.level !== "info");
      render([], 0);
      $("chk-summary").textContent = `İmleçteki atıf: ${$("chk-summary").textContent}`;
    });
    return;
  }
  const scope = $<HTMLSelectElement>("chk-scope").value;
  const withInfo = $<HTMLInputElement>("chk-info").checked;
  $("chk-list").replaceChildren();
  $("chk-summary").textContent = "Denetleniyor…";
  for (const id of ["chk-copy", "chk-fixall", "chk-review"]) $(id).hidden = true;
  void run("Denetleniyor", async () => {
    try {
      const order = scope === "document" ? await serial(() => word.readOrder()) : [];
      if (token !== generation) return;
      lastItems = scopeItems(order);
      lastIssues = lastItems.flatMap((i) => [...checkItem(i), ...personIssues(i)]).filter((i) => withInfo || i.level !== "info");
      const cites = checkCitations(order, doc()).filter(c => withInfo || c.level !== "info");
      render(cites, order.length);
      if (scope === "document") {
        const tasks = openTaskReport(doc().tasks);
        if (tasks) $("chk-summary").textContent += ` ${tasks}`;
        void checkAge(order, token);
        void checkEditions(order, token);
      }
    } catch (error) {
      if (token !== generation) return;
      $("chk-summary").textContent = "Denetim tamamlanamadı. Yeniden deneyin.";
      throw error;
    }
  });
}

/** Künye ID (W3.04): aynı eserin birden çok baskısına ya da tercih dışı baskıya atıf. */
async function checkEditions(order: readonly FoundCitation[], token: number): Promise<void> {
  const d = doc();
  const refs = order.flatMap(({ id }) => d.citations[id]?.items ?? []);
  if (!refs.length) return;
  const { editionFindings } = await import("./baskilar.js");
  const rows = await editionFindings(refs);
  if (token !== generation || !rows.length) return;
  $("chk-list").prepend(...rows);
  $("chk-summary").textContent += ` ${rows.length} eserde birden çok baskı.`;
}

async function checkAge(order: readonly FoundCitation[], token: number): Promise<void> {
  const text = await serial(() => word.documentText()).catch(() => null);
  if (token !== generation) return;
  if (text === null) {
    $("chk-summary").textContent += " Elle yazılan kısaltmalar taranamadı.";
    return;
  }
  const d = doc();
  const inOwn = order.reduce((n, { id }) => n + ageCount(d.citations[id]?.override ?? d.edited?.[id] ?? ""), 0);
  const n = ageCount(text) - inOwn;
  if (n <= 0) return;
  $("chk-list").prepend(
    h(
      "li",
      {},
      h("div", { class: "issue warning" }, h("span", { class: "lvl" }, "Uyarı"), ` Belgede elle yazılmış ${n} "a.g.e. / a.e. / a.g.m. / Ibid." var. İSNAD bu kısaltmaları kullanmaz; aynı esere yeniden atıfta kısa künye yazılır (ör. "Kara, Tasavvuf ve Tarikatlar, 47."). `),
      h("button", { type: "button", class: "link", onclick: () => { $("tab-belge").click(); ($("hand-box") as HTMLDetailsElement).open = true; $("hand-scan").scrollIntoView({ block: "center" }); $("hand-scan").focus(); } }, "Dipnotları tara ile kısa künyeye çevir"),
    ),
  );
  $("chk-summary").textContent += ` Elle yazılmış ${n} a.g.e.`;
}

function locationLabel(c: CitationIssue): string {
  return c.noteIndex ? `dn. ${c.noteIndex}` : `${c.position}. atıf`;
}

function render(cites: CitationIssue[], count: number): void {
  const byItem = new Map<string, Issue[]>();
  for (const i of lastIssues) byItem.set(i.key, [...(byItem.get(i.key) ?? []), i]);
  const errors = lastIssues.filter((i) => i.level === "error").length;
  const warnings = lastIssues.filter((i) => i.level === "warning").length;
  const safe = lastIssues.filter((i) => i.fix && SAFE.has(i.code));
  const marks = apostropheReport(lastItems);
  $("chk-summary").textContent = `${lastItems.length} kaynak denetlendi: ${errors} hata, ${warnings} uyarı.` + (marks.length > 1 ? ` Başlıklarda farklı kesme/ayın işaretleri kullanılmış: ${marks.map((m) => `${m.mark} (${m.count})`).join(", ")}.` : "");
  if ($<HTMLSelectElement>("chk-scope").value === "document") {
    const rank = { error: 0, warning: 1, info: 2 };
    cites.sort((a, b) => rank[a.level] - rank[b.level]);
    $("chk-summary").textContent += ` ${count} atıf alanında ${cites.filter(c => c.level === "error").length} hata, ${cites.filter(c => c.level === "warning").length} uyarı.`;
  }
  $("chk-fixall").hidden = safe.length === 0;
  // The findings as text, work by work (to keep, send or work through elsewhere).
  $("chk-copy").hidden = byItem.size === 0 && !cites.length;
  $("chk-copy").onclick = () =>
    void run("Kopyalanıyor", async () => {
      const lines = [$("chk-summary").textContent ?? "", ""];
      for (const c of cites) lines.push(`${locationLabel(c)} · ${LEVEL_LABEL[c.level]} — ${c.message}`);
      for (const [key, issues] of byItem) {
        const item = lastItems.find((i) => i.key === key)!;
        lines.push(`${creatorLine(item) || "—"}, ${titleOf(item) || "(başlıksız)"}`);
        for (const i of issues) lines.push(`  - ${LEVEL_LABEL[i.level]}: ${i.message}`);
      }
      await copyText(lines.join("\n").trim());
      setMessage(`Denetim sonucu panoya kopyalandı (${byItem.size} kaynak, ${cites.length} atıf bulgusu).`, "success");
    });
  const reviewKeys = [...byItem.keys()].filter((k) => S.byKey.has(k) && byItem.get(k)!.some((i) => i.level !== "info"));
  $("chk-review").hidden = reviewKeys.length === 0;
  $("chk-review").textContent = `Sırayla düzelt (${reviewKeys.length} kayıt)`;
  $("chk-review").onclick = () => {
    // Errors first, then warnings.
    const rank = (k: string) => (byItem.get(k)!.some((i) => i.level === "error") ? 0 : 1);
    S.review = { keys: [...reviewKeys].sort((a, b) => rank(a) - rank(b)), at: 0 };
    openEditor(S.review.keys[0]!);
  };
  $("chk-fixall").textContent = `Önerilen düzeltmeleri uygula (${safe.length})`;
  const list = $("chk-list");
  list.replaceChildren();
  for (const [key, issues] of byItem) {
    const item = lastItems.find((i) => i.key === key)!;
    list.append(
      h(
        "li",
        {},
        h("button", { type: "button", class: "link r-title", onclick: () => S.byKey.has(key) && openEditor(key) }, `${creatorLine(item) || "—"}, ${titleOf(item) || "(başlıksız)"}`),
        ...issues.map((i) =>
          h(
            "div",
            { class: `issue ${i.level}` },
            h("span", { class: "lvl" }, LEVEL_LABEL[i.level]),
            ` ${i.message} `,
            i.fix ? h("button", { type: "button", class: "link", onclick: () => void run("Düzeltiliyor", () => fix([i])) }, i.fixLabel ?? "Düzelt") : null,
          ),
        ),
      ),
    );
  }
  // One publisher, place, journal written in more than one way: the bibliography should write it one way.
  for (const v of fieldVariants(lastItems)) {
    const choice = h("select", { "aria-label": "Kullanılacak yazım" }, ...v.spellings.map((sp, i) => h("option", { value: String(i) }, `${sp.value} (${sp.count})`)));
    list.prepend(
      h(
        "li",
        {},
        h("div", { class: "issue warning" }, h("span", { class: "lvl" }, "Uyarı"), ` ${v.what} farklı yazılmış: ${v.spellings.map((x) => x.value).join(" · ")}`),
        h(
          "div",
          { class: "row small" },
          choice,
          h("button", {
            type: "button",
            onclick: () =>
              void run("Yazımlar birleştiriliyor", async () => {
                const target = v.spellings[Number(choice.value)]!.value;
                const changed = unifyField(S.items, v, target).map((i) => ({ ...i, dateModified: now() }));
                if (changed.length > 10) await takeSnapshot("before-fix");
                await putItems(changed, [], true);
                const d = doc();
                for (const it of changed) if (d.items[it.key]) d.items[it.key] = it;
                await word.saveState(d);
                await refresh(false, true);
                setMessage(`${changed.length} kaynakta ${v.what.toLocaleLowerCase("tr")} "${target}" olarak birleştirildi.`, "success");
                runCheck();
              }),
          }, "Hepsini bu yazıma çevir"),
        ),
      ),
    );
  }
  // The same author written in more than one way: a.mlf. and the bibliography need one spelling.
  for (const v of nameVariants(lastItems)) {
    const choice = h("select", { "aria-label": "Kullanılacak yazım" }, ...v.spellings.map((sp, i) => h("option", { value: String(i) }, `${sp.label} (${sp.count})`)));
    list.prepend(
      h(
        "li",
        {},
        h("div", { class: "issue warning" }, h("span", { class: "lvl" }, "Uyarı"), ` Aynı müellif farklı yazılmış: ${v.spellings.map((x) => x.label).join(" · ")}`),
        h(
          "div",
          { class: "row small" },
          choice,
          h("button", {
            type: "button",
            onclick: () =>
              void run("Yazımlar birleştiriliyor", async () => {
                const target = v.spellings[Number(choice.value)]!.creator;
                const changed = unifyName(S.items, target, v.spellings.map((x) => x.creator)).map((i) => ({ ...i, dateModified: now() }));
                if (changed.length > 10) await takeSnapshot("before-fix");
                await putItems(changed, [], true);
                const d = doc();
                for (const it of changed) if (d.items[it.key]) d.items[it.key] = it;
                await word.saveState(d);
                await refresh(false, true);
                setMessage(`${changed.length} kaynakta müellif adı "${v.spellings[Number(choice.value)]!.label}" olarak birleştirildi.`, "success");
                runCheck();
              }),
          }, "Hepsini bu yazıma çevir"),
        ),
      ),
    );
  }
  if (cites.length) {
    const labels: Record<CitationIssue["code"], string> = {
      broken: "Eksik bağlantı", "shared-id": "Ortak kimlik", pending: "Kesinleşmemiş atıf",
      excluded: "Kaynakçadan çıkarılan", headword: "Eksik madde adı", range: "Sayfa aralığı",
      "no-place": "Eksik sayfa", repeated: "Tekrar", "hand-edited": "Sabit metin",
      "edited-in-word": "Elle değiştirilen", age: "Eski kısaltma",
    };
    const counts = new Map<CitationIssue["code"], number>();
    for (const c of cites) counts.set(c.code, (counts.get(c.code) ?? 0) + 1);
    const filter = h("select", { id: "chk-kind", "aria-label": "Atıf bulgularını süz" },
      h("option", { value: "all" }, `Tüm atıf bulguları (${cites.length})`),
      ...Array.from(counts, ([code, n]) => h("option", { value: code }, `${labels[code]} (${n})`)));
    const rows = h("div", { id: "chk-citations" });
    const more = h("button", { type: "button", class: "link" });
    function show() {
      rows.replaceChildren();
      const matches = filter.value === "all" ? cites : cites.filter(c => c.code === filter.value);
      let offset = 0;
      function append() {
        for (const c of matches.slice(offset, offset + 40)) rows.append(
            h(
              "div",
              { class: `issue ${c.level}` },
              h("span", { class: "lvl" }, LEVEL_LABEL[c.level]),
              ` ${locationLabel(c)}: ${c.message} `,
              c.code === "shared-id" ? null : h("button", { type: "button", class: "link", onclick: () => void run("Atıf seçiliyor", async () => {
                if (!await serial(() => word.selectCitation(c.citationId))) setMessage("Atıf bulunamadı. Belgeyi yeniden denetleyin.", "warning");
              }) }, "Atıfa git"),
              ...(c.code === "edited-in-word"
                ? [
                    " · ",
                    h("button", { type: "button", class: "link", onclick: () => void run("Kaydediliyor", () => editedChoice(c.citationId, true)) }, "Elle yazılanı koru"),
                    " · ",
                    h("button", { type: "button", class: "link", onclick: () => void run("Yenileniyor", () => editedChoice(c.citationId, false)) }, "Künye'nin metnine dön"),
                  ]
                : c.code === "hand-edited"
                  ? [" · ", h("button", { type: "button", class: "link", onclick: () => void run("Yenileniyor", () => editedChoice(c.citationId, false)) }, "Künye'nin metnine dön")]
                  : []),
            ),
        );
        offset += 40;
        more.hidden = offset >= matches.length;
        more.textContent = `Sonraki bulguları göster (${Math.max(0, matches.length - offset)} kaldı)`;
      }
      more.onclick = append;
      append();
    }
    filter.onchange = show;
    show();
    list.prepend(h("li", {}, filter, rows, more));
  }
  if (!byItem.size && !list.children.length) list.append(h("li", { class: "muted" }, lastItems.length ? "İSNAD açısından sorun bulunmadı." : "Denetlenecek kaynak yok."));
}

/** A citation changed by hand in Word: keep that text, or let Künye write its own again. */
async function editedChoice(id: string, keep: boolean): Promise<void> {
  const d = doc();
  if (keep) keepEdited(d, id);
  else revertEdited(d, id);
  await word.saveState(d);
  await refresh(false, true);
  setMessage(keep ? "Elle yazılan metin korunacak; bu atıf artık güncellenmez." : "Atıf Künye'nin metnine döndü; bundan sonra kendiliğinden güncellenir.", "success");
  runCheck();
}

async function fix(issues: Issue[]): Promise<void> {
  const changed = new Map<string, Item>();
  for (const i of issues) {
    if (!i.fix) continue;
    const base = changed.get(i.key) ?? S.byKey.get(i.key) ?? doc().items[i.key];
    if (base) changed.set(i.key, applyFix(base, i.fix));
  }
  const lib: Item[] = [];
  const d = doc();
  for (const [key, item] of changed) {
    const next = { ...item, dateModified: now() };
    if (S.byKey.has(key)) lib.push(next);
    if (d.items[key]) d.items[key] = next;
  }
  // Many records at once (Önerilen düzeltmeleri uygula): a restore point first, so the change can be undone.
  if (lib.length > 10) await takeSnapshot("before-fix");
  if (lib.length) await putItems(lib, [], true);
  if ([...changed.keys()].some((k) => d.items[k])) {
    await word.saveState(d);
    await refresh(false, true);
  }
  setMessage(`${issues.length} düzeltme uygulandı.${lib.length > 10 ? ` Öncesi için geri yükleme noktası alındı (Veri bilgisi → Geri yükleme noktaları).` : ""}`, "success");
  runCheck();
}

/**
 * Kataloğa göre doğrula over the chosen records, one after another (each reads a few catalog pieces).
 * Nothing in the records changes; a record opens in the editor with its comparison.
 */
async function verifyAll(): Promise<void> {
  const token = ++generation;
  const scope = $<HTMLSelectElement>("chk-scope").value;
  const order = scope === "document" ? await serial(() => word.readOrder()) : [];
  const items = scopeItems(order).filter((i) => i.itemType !== "note" && i.itemType !== "attachment");
  for (const id of ["chk-copy", "chk-fixall", "chk-review"]) $(id).hidden = true;
  const { verify, verificationRow } = await import("./dogrulama.js");
  const { verifyCurrent } = await import("./editor.js");
  const list = $("chk-list");
  list.replaceChildren();
  const counts = new Map<Verdict, number>();
  const summary = () => [...counts].map(([k, n]) => `${VERDICT_LABEL[k]} ${n}`).join(" · ");
  for (const [i, item] of items.entries()) {
    if (token !== generation) return;
    $("chk-summary").textContent = `Kataloğa göre doğrulanıyor: ${i + 1}/${items.length}. ${summary()}`;
    const v = await verify(item);
    counts.set(v.verdict, (counts.get(v.verdict) ?? 0) + 1);
    list.append(verificationRow(item, v, () => {
      openEditor(item.key);
      void run("Kataloğa göre doğrulanıyor", verifyCurrent);
    }));
  }
  $("chk-summary").textContent = `${items.length} kaynak kataloğa göre karşılaştırıldı: ${summary() || "—"}. "Doğrulanamadı" yalnız Künye'nin kataloglarında karşılığı olmadığını söyler, kaynağın yanlış olduğunu değil.`;
}

export function wireCheck(): void {
  $("chk-verify").onclick = () => void run("Kataloğa göre doğrulanıyor", verifyAll);
  $("chk-scope").onchange = runCheck;
  $("chk-run").onclick = runCheck;
  $<HTMLInputElement>("chk-info").onchange = runCheck;
  $("chk-fixall").onclick = () => void run("Düzeltiliyor", () => fix(lastIssues.filter((i) => i.fix && SAFE.has(i.code))));
}
