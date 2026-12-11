/**
 * Word'de şahıs kartı (Adım 11D): Vefeyât'ın "Seçili ad" penceresinde, seçili adın şahsı.
 * Kart kapalı başlar; açılınca hesaplanır (seçim her değiştiğinde iş yapılmaz). Kartta:
 * Künye ID, kökenler, tarih rivayetleri ve kaynaklı bilgiler (Şahıslarım'daki panelin aynısı,
 * bilgi eklenebilir), kütüphanedeki kendi eserleri (tahkik ve tercümeler ayrı), başlığında adı
 * geçen kayıtlar ve yerleşik katalogda arama.
 *
 * Atıflara ölüm tarihi girmez: kart yalnız kaynağı sepete koyar, atıfı Künye'nin atıf akışı yazar.
 */
import { type CardBibliography, type CardWork, type LibraryWork, cardBibliography } from "../../core/otorite/kart.js";
import { type OwnEntry, personEntry } from "../../core/otorite/liste.js";
import type { Item } from "../../core/zotero.js";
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
    const [additions, decisions] = await Promise.all([currentAdditions(), currentDecisions()]);
    const entry = personEntry({ catalog: ctx.catalog, table: personTable()?.persons ?? [], local: ctx.locals, decisions, additions }, ctx.person);
    if (!entry) {
      body.replaceChildren(el("p", { className: "muted", textContent: "Bu şahıs için kalıcı kimlik kurulamadı (katalog satırının kalıcı adresi yok)." }));
      return;
    }
    const bib = cardBibliography(entry.record, S.items.filter((i) => !i.deleted).map(libraryWork));
    body.replaceChildren(...cardBody(entry, bib, ctx, hooks, fill));
  };
  box.addEventListener("toggle", () => {
    keepOpen = box.open;
    if (box.open) void fill().catch((e: unknown) => body.replaceChildren(el("p", { className: "warn", textContent: `Kart kurulamadı: ${e instanceof Error ? e.message : String(e)}` })));
  });
  container.replaceChildren(box);
  drawn = { key, box };
  if (keepOpen) void fill();
}

function cardBody(e: OwnEntry, bib: CardBibliography, ctx: PersonCardContext, hooks: CardHooks, redraw: () => Promise<void>): Node[] {
  const head = el("p", { className: "meta" });
  head.append(el("strong", { textContent: e.name }));
  if (e.origins.length) head.append(el("span", { className: "muted", textContent: ` · ${e.origins.join(" · ")}` }));
  head.append(el("br"), el("span", { className: "muted", textContent: e.id, title: "Künye ID: değişmez şahıs kimliği" }));
  if (e.otherNames.length) head.append(el("br"), el("span", { className: "muted", textContent: e.otherNames.slice(0, 4).join(" · ") }));
  const out: Node[] = [head];

  out.push(el("strong", { textContent: "Kütüphanenizdeki eserleri" }));
  const own = bib.authored.filter((w) => w.role === "muellif");
  const edited = bib.authored.filter((w) => w.role === "nesir");
  out.push(works(own, "Kütüphanenizde müellif olarak eşleşen kayıt yok.", hooks));
  if (edited.length) {
    out.push(el("strong", { textContent: "Neşrettiği, tahkik ve tercüme ettikleri" }));
    out.push(works(edited, "", hooks));
  }
  const m = bib.mentioned;
  const mentioned = [...m.kitap, ...m.makale, ...m.tez, ...m.diger];
  out.push(el("strong", { textContent: "Başlığında adı geçen kayıtlar" }));
  out.push(el("p", { className: "muted", textContent: "Başlıkta adın geçmesine bakılır; konusunun bu şahıs olduğu kesinleştirilmez." }));
  out.push(works(mentioned.map((w) => ({ work: w, certainty: "kuvvetli" as const, as: "", role: "muellif" as const })), "Kütüphanenizde başlığında adı geçen kayıt yok.", hooks, true));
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

function works(list: readonly CardWork[], empty: string, hooks: CardHooks, plain = false): HTMLElement {
  const ul = el("ul", { className: "card-works" });
  ul.style.cssText = "margin:2px 0 6px;padding-left:18px";
  if (!list.length && empty) ul.append(el("li", { className: "muted", textContent: empty }));
  for (const w of list.slice(0, 30)) {
    const li = el("li");
    li.append(`${w.work.title}${w.work.year ? ` (${w.work.year})` : ""}`);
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
