/**
 * Word'de şahıs kartı (Adım 11D): Vefeyât'ın "Seçili ad" penceresinde, seçili adın şahsı.
 * Kart kapalı başlar; açılınca hesaplanır (seçim her değiştiğinde iş yapılmaz). Kartta:
 * Künye ID, kökenler, tarih rivayetleri ve kaynaklı bilgiler (Şahıslarım'daki panelin aynısı,
 * bilgi eklenebilir), kütüphanedeki kendi eserleri (tahkik ve tercümeler ayrı), başlığında adı
 * geçen kayıtlar ve yerleşik katalogda arama.
 *
 * Atıflara ölüm tarihi girmez: kart yalnız kaynağı sepete koyar, atıfı Künye'nin atıf akışı yazar.
 */
import { type CardBibliography, type CardWork, type LibraryWork, cardBibliography, cardEditions, parseEditionChoices } from "../../core/otorite/kart.js";
import { type OwnEntry, personEntry } from "../../core/otorite/liste.js";
import { getMeta, setMeta } from "../store.js";
import { type Item, noteText } from "../../core/zotero.js";
import type { PersonCardContext } from "../../../vefeyat/src/addin/host.js";
import { addToBasket } from "./cite.js";
import { $, S } from "./core.js";
import { openEditor } from "./editor.js";
import { personTable } from "./persons.js";
import { currentAdditions, currentDecisions, details } from "./sahislarim.js";

/** Kart açık bırakıldıysa sonraki seçimde de açık çizilir. */
let keepOpen = false;
/** En son çizilen kart (aynı şahıs için yeniden hesaplamamak için). */
let drawn: { key: string; box: HTMLElement } | null = null;

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
};
const button = (text: string, onClick: () => void, title = ""): HTMLButtonElement => {
  const b = el("button", { type: "button", className: "link", textContent: text, title });
  b.addEventListener("click", (e) => {
    e.stopPropagation();
    onClick();
  });
  return b;
};

export interface CardHooks {
  say(text: string, kind: "success" | "info" | "warning"): void;
}

/** Kütüphane kaydı → kartın eser biçimi. */
export function libraryWork(it: Item): LibraryWork {
  return {
    key: it.key,
    title: it.fields.title ?? "",
    year: /\d{3,4}/.exec(it.fields.date ?? "")?.[0],
    itemType: it.itemType,
    edition: it.fields.edition,
    publisher: it.fields.publisher,
    creators: it.creators.map((c) => ({ family: c.lastName ?? c.name ?? "", given: c.firstName, role: c.creatorType })),
  };
}

export function renderPersonCard(container: HTMLElement, ctx: PersonCardContext, hooks: CardHooks): void {
  const key = `${ctx.person.source}\u0001${ctx.person.shortName}`;
  if (drawn?.key === key && container.contains(drawn.box) && !keepOpen) return;
  const box = el("details", { className: "person-card", open: keepOpen });
  box.style.cssText = "margin-top:8px;border:1px solid var(--border);border-radius:4px;padding:4px 6px";
  box.append(el("summary", { textContent: "Şahıs kartı" }));
  const body = el("div");
  box.append(body);
  const fill = async () => {
    body.replaceChildren(el("p", { className: "muted", textContent: "Hazırlanıyor…" }));
    const [additions, decisions, groups] = await Promise.all([
      currentAdditions(), currentDecisions(), getMeta("otorite:baski-gruplari").then(parseEditionChoices),
    ]);
    const entry = personEntry({ catalog: ctx.catalog, table: personTable()?.persons ?? [], local: ctx.locals, decisions, additions }, ctx.person);
    if (!entry) {
      body.replaceChildren(el("p", { className: "muted", textContent: "Bu şahıs için kalıcı kimlik kurulamadı (katalog satırının kalıcı adresi yok)." }));
      return;
    }
    const bib = cardBibliography(entry.record, S.items.filter((i) => !i.deleted).map(libraryWork));
    body.replaceChildren(...cardBody(entry, bib, ctx, hooks, fill, groups));
  };
  box.addEventListener("toggle", () => {
    keepOpen = box.open;
    if (box.open) void fill().catch((e: unknown) => body.replaceChildren(el("p", { className: "warn", textContent: `Kart kurulamadı: ${e instanceof Error ? e.message : String(e)}` })));
  });
  container.replaceChildren(box);
  drawn = { key, box };
  if (keepOpen) void fill();
}

function cardBody(e: OwnEntry, bib: CardBibliography, ctx: PersonCardContext, hooks: CardHooks, redraw: () => Promise<void>, groups: string[]): Node[] {
  const head = el("p", { className: "meta" });
  head.append(el("strong", { textContent: e.name }));
  if (e.origins.length) head.append(el("span", { className: "muted", textContent: ` · ${e.origins.join(" · ")}` }));
  head.append(el("br"), el("span", { className: "muted", textContent: e.id, title: "Künye ID: değişmez şahıs kimliği" }));
  if (e.otherNames.length) head.append(el("br"), el("span", { className: "muted", textContent: e.otherNames.slice(0, 4).join(" · ") }));
  const out: Node[] = [head];

  out.push(el("strong", { textContent: "Kütüphanenizdeki eserleri" }));
  const own = bib.authored.filter((w) => w.role === "muellif");
  const edited = bib.authored.filter((w) => w.role === "nesir");
  const grouped = new Set<string>();
  for (const { id, members } of cardEditions(e.id, own)) {
    const approved = groups.includes(id);
    const section = el("div", { className: approved ? "card-editions" : "card-suggestion" });
    const change = button(approved ? "Grubu ayır" : "Aynı eser olarak grupla", () => {
      change.disabled = true;
      void (async () => {
        const current = parseEditionChoices(await getMeta("otorite:baski-gruplari"));
        const next = new Set(current);
        if (approved) next.delete(id);
        else next.add(id);
        await setMeta("otorite:baski-gruplari", [...next]);
        await redraw();
      })().catch(() => { change.disabled = false; hooks.say("Baskı kararı kaydedilemedi.", "warning"); });
    });
    if (approved) {
      members.forEach((r) => grouped.add(r.work.key));
      section.append(el("strong", { textContent: members[0]!.work.title }), ` · ${members.length} baskı `, change, works(members, "", hooks));
    } else {
      section.append(el("p", { className: "muted", textContent: "Aynı eserin baskıları olabilir. Gruplama yalnız kartta görünür, atıflar değişmez." }));
      for (const r of members) section.append(el("div", { textContent: editionLabel(r.work) }));
      section.append(change);
    }
    out.push(section);
  }
  const separate = own.filter((r) => !grouped.has(r.work.key));
  if (separate.length || !own.length) out.push(works(separate, "Kütüphanenizde müellif olarak eşleşen kayıt yok.", hooks));
  if (edited.length) {
    out.push(el("strong", { textContent: "Neşrettiği, tahkik ve tercüme ettikleri" }));
    out.push(works(edited, "", hooks));
  }
  const m = bib.mentioned;
  const mentioned = [...m.kitap, ...m.makale, ...m.tez, ...m.diger];
  out.push(el("strong", { textContent: "Başlığında adı geçen kayıtlar" }));
  out.push(el("p", { className: "muted", textContent: "Başlıkta adın geçmesine bakılır; konusunun bu şahıs olduğu kesinleştirilmez." }));
  out.push(works(mentioned.map((w) => ({ work: w, certainty: "kuvvetli" as const, as: "", role: "muellif" as const })), "Kütüphanenizde başlığında adı geçen kayıt yok.", hooks, true));
  const notes = el("details", { className: "card-notes" });
  let count = 0;
  const related = new Set(bib.authored.map((r) => r.work.key));
  for (const it of S.items) {
    if (it.deleted || !it.notes?.length) continue;
    for (const n of it.notes) {
      const text = noteText(n.note);
      const direct = text.includes("KP-") && text.split(/\s+/).some((word) => word === e.id || e.merged.includes(word));
      if (!text || (!direct && !related.has(it.key))) continue;
      count++;
      notes.append(el("p", {}, el("strong", { textContent: it.fields.title || "Bağımsız not" }),
        direct ? " · Künye ID" : " · eser eşleşmesi", " ", button("Aç", () => openEditor(it.key)),
        el("br"), text));
    }
  }
  notes.prepend(el("summary", { textContent: `İlgili notlar (${count})` }));
  out.push(notes);
  const search = button("Yerleşik katalogda eserlerini ve hakkındaki çalışmaları ara", () => {
    $("tab-atif").click();
    const q = $<HTMLInputElement>("q");
    q.value = ctx.person.shortName;
    q.dispatchEvent(new Event("input", { bubbles: true }));
    q.focus();
  }, "Atıf sekmesinin aramasında açılır");
  out.push(el("p", {}, search));
  // Rivayetler, kaynaklı bilgiler ve ekleme formu (Şahıslarım'daki panelin aynısı) en altta.
  out.push(details(e, hooks, redraw));
  return out;
}

function editionLabel(w: LibraryWork): string {
  return [w.title, w.year, w.publisher, w.edition].filter(Boolean).join(" · ");
}

function works(list: readonly CardWork[], empty: string, hooks: CardHooks, plain = false): HTMLElement {
  const ul = el("ul", { className: "card-works" });
  ul.style.cssText = "margin:2px 0 6px;padding-left:18px";
  if (!list.length && empty) ul.append(el("li", { className: "muted", textContent: empty }));
  for (const w of list.slice(0, 30)) {
    const li = el("li");
    li.append(editionLabel(w.work));
    if (!plain && w.certainty === "muhtemel") li.append(el("span", { className: "muted", textContent: " · muhtemel (yalnız soyadı eşleşti)" }));
    if (!plain && w.role === "nesir") li.append(el("span", { className: "muted", textContent: ` · ${w.as.split(" · ")[1] ?? ""}` }));
    const item = S.byKey.get(w.work.key);
    if (item) {
      li.append(" ", button("Sepete ekle", () => {
        addToBasket(item);
        hooks.say(`"${w.work.title}" Atıf sekmesinde sepete eklendi.`, "success");
      }), " · ", button("Aç", () => openEditor(item.key)));
    }
    ul.append(li);
  }
  if (list.length > 30) ul.append(el("li", { className: "muted", textContent: `${list.length - 30} kayıt daha` }));
  return ul;
}

/** Testler için. */
export function resetPersonCard(): void {
  keepOpen = false;
  drawn = null;
}
