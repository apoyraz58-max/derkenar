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
import { NAME_TYPE_LABEL } from "../../core/otorite/sahis.js";
import { catalogIdOfItem } from "../../core/otorite/katalog.js";
import type { indexCardData } from "../../core/otorite/kart-verisi.js";
import { getMeta, setMeta } from "../store.js";
import { type Item, noteText } from "../../core/zotero.js";
import type { PersonCardContext } from "../../../vefeyat/src/addin/host.js";
import { addToBasket } from "./cite.js";
import { $, S, copyText } from "./core.js";
import { openEditor } from "./editor.js";
import { personTable } from "./persons.js";
import { currentAdditions, currentDecisions, details } from "./sahislarim.js";
import { type RelationHooks, currentRelations, relationsSection } from "./iliskiler.js";
import { datedText } from "../../core/otorite/iliski-kayit.js";

/** Kart açık bırakıldıysa sonraki seçimde de açık çizilir. */
let keepOpen = false;
let session: ReturnType<typeof indexCardData> | undefined;
const cardLink = (it: Item) => ({ key: it.key, title: it.fields.title ?? "", catalog: catalogIdOfItem(it.fields.extra) ?? undefined });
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
  const key = JSON.stringify([ctx.person.source, ctx.person.shortName, ctx.person.fullName, ctx.person.deathDate]);
  if (drawn?.key === key && container.contains(drawn.box) && !keepOpen) return;
  const box = el("details", { className: "person-card", open: keepOpen });
  box.style.cssText = "margin-top:8px;border:1px solid var(--border);border-radius:4px;padding:4px 6px";
  box.append(el("summary", { textContent: "Şahıs kartı" }));
  const body = el("div");
  box.append(body);
  let generation = 0;
  const fill = async () => {
    const run = ++generation;
    body.replaceChildren(el("p", { className: "muted", textContent: "Hazırlanıyor…" }));
    const [additions, decisions, relations] = await Promise.all([currentAdditions(), currentDecisions(), currentRelations()]);
    if (run !== generation || !box.open || !box.isConnected) return;
    const input = { catalog: ctx.catalog, table: personTable()?.persons ?? [], local: ctx.locals, decisions, additions };
    const entry = personEntry(input, ctx.person);
    if (!entry) {
      body.replaceChildren(el("p", { className: "muted", textContent: "Şahıs tek bir kayıtla eşleştirilemedi. Şahıslarım bölümünde tam adı, tarihi ve bağlantıyı kontrol edin." }));
      return;
    }
    const bib = cardBibliography(entry.record, S.items.filter((i) => !i.deleted).map(libraryWork));
    const proposals = cardEditions(entry.id, bib.authored);
    const groups = proposals.length ? parseEditionChoices(await getMeta("otorite:baski-gruplari")) : [];
    const rel: RelationHooks = { say: hooks.say, catalog: ctx.catalog, redraw: fill, resolve: (row) => personEntry(input, row) };
    if (run === generation) body.replaceChildren(...cardBody(entry, bib, ctx, hooks, fill, groups, proposals, relationsSection(entry, relations, rel)));
  };
  box.addEventListener("toggle", () => {
    keepOpen = box.open;
    if (box.open) void fill().catch((e: unknown) => body.replaceChildren(el("p", { className: "warn", textContent: `Kart kurulamadı: ${e instanceof Error ? e.message : String(e)}` })));
  });
  container.replaceChildren(box);
  drawn = { key, box };
}

function cardBody(e: OwnEntry, bib: CardBibliography, ctx: PersonCardContext, hooks: CardHooks, redraw: () => Promise<void>, groups: string[], proposals: ReturnType<typeof cardEditions>, relations: HTMLElement): Node[] {
  const head = el("p", { className: "meta" });
  head.append(el("strong", { textContent: e.name }));
  if (e.origins.length) head.append(el("span", { className: "muted", textContent: ` · ${e.origins.join(" · ")}` }));
  head.append(el("br"), el("span", { className: "muted", textContent: e.id, title: "Künye ID: değişmez şahıs kimliği" }));
  if (e.otherNames.length) head.append(el("br"), el("span", { className: "muted", textContent: e.otherNames.slice(0, 4).join(" · ") }));
  const lifespan = lifeLine(e);
  if (lifespan) head.append(el("br"), lifespan);
  const out: Node[] = [head];
  if (e.variants.length > 1) out.push(spellings(e, hooks));
  out.push(relations);

  out.push(el("strong", { textContent: "Kütüphanenizdeki eserleri" }));
  const own = bib.authored.filter((w) => w.role === "muellif");
  const edited = bib.authored.filter((w) => w.role === "nesir");
  const grouped = new Set<string>();
  for (const { id, members } of proposals) {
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
  const desktop = session?.([e.id, ...e.merged], bib.authored.flatMap(({ work }) => {
    const item = S.byKey.get(work.key);
    return item ? [cardLink(item)] : [];
  }));
  const notes = el("details", { className: "card-notes" });
  notes.append(el("summary", { textContent: "İlgili notlar" }));
  notes.addEventListener("toggle", () => {
    if (!notes.open || notes.childElementCount > 1) return;
    const related = new Set(bib.authored.map((r) => r.work.key));
    const ids = new Set([e.id, ...e.merged]);
    const list = el("div");
    notes.append(list);
    const library = S.items;
    let i = 0;
    const scan = () => {
      if (!notes.isConnected) return;
      const end = performance.now() + 5;
      while (i < library.length && performance.now() < end) {
        const it = library[i++]!;
        if (it.deleted || !it.notes?.length) continue;
        const viaBook = desktop ? desktop.related(cardLink(it)) : related.has(it.key);
        for (const n of it.notes) {
          const text = noteText(n.note);
          const direct = text.includes("KP-") && text.split(/\s+/).some((word) => ids.has(word));
          if (!text || (!direct && !viaBook)) continue;
          list.append(el("p", {}, el("strong", { textContent: it.fields.title || "Bağımsız not" }),
            direct ? " · Künye ID" : " · eser eşleşmesi", " ", button("Aç", () => openEditor(it.key)), el("br"), text));
        }
      }
      if (i < library.length) setTimeout(scan, 0);
      else if (!list.childElementCount) list.textContent = "İlgili not bulunamadı.";
    };
    scan();
  });
  out.push(notes, desktopPanel(desktop, hooks, redraw));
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

/**
 * Başlıkta doğum ve ölüm: geçerli rivayetler " / " ile, ihtilaf açıkça. Kartta gösterilir;
 * Künye atıflarına girmez.
 */
function lifeLine(e: OwnEntry): HTMLElement | null {
  const live = (field: "death" | "birth") => [...new Set(e.rivayet.filter((r) => r.field === field && !r.rejected).map((r) => r.text))];
  const deaths = live("death"), births = live("birth");
  if (!deaths.length && !births.length) return null;
  const line = el("span", { className: "card-life" });
  const parts = [births.map((t) => datedText(t, "d.")).join(" / "), deaths.map((t) => datedText(t, "ö.")).join(" / ")].filter(Boolean);
  line.append(parts.join(" · "));
  if (deaths.length > 1 || births.length > 1) line.append(" ", el("span", { className: "warn", textContent: "ihtilaflı", title: "Rivayetler aşağıda kaynaklarıyla; birini reddetmek silmez" }));
  return line;
}

/**
 * Yazımlar (11H): her yazım standardı, dili ve kaynağıyla. Kaynaksız yazım doğrulanmış gösterilmez.
 * Kopyalama yalnız panoya yazar; belge ve atıflar değişmez.
 */
function spellings(e: OwnEntry, hooks: CardHooks): HTMLElement {
  const box = el("details", { className: "card-spellings" });
  box.append(el("summary", { textContent: `Yazımlar (${e.variants.length})` }));
  const ul = el("ul", { className: "inventory" });
  for (const v of e.variants) {
    const li = el("li");
    const value = el("span", { textContent: v.value });
    value.dir = "auto";
    if (v.lang) value.lang = v.lang === "ota" ? "ota" : v.lang;
    li.append(value, el("span", { className: "muted", textContent: ` · ${[NAME_TYPE_LABEL[v.type], v.standard].filter(Boolean).join(" · ")}` }));
    li.append(el("span", { className: v.source ? "muted" : "muted warn", textContent: v.source ? ` · kaynak: ${v.source}` : " · kaynaksız, doğrulanmamış" }));
    li.append(" ", button("Kopyala", () => void copyText(v.value).then(() => hooks.say(`Kopyalandı: ${v.value}`, "success"), () => hooks.say("Panoya yazılamadı.", "warning")), "Yalnız panoya kopyalar; belgedeki ad değişmez"));
    ul.append(li);
  }
  box.append(ul, el("p", { className: "muted", textContent: "IJMES ve diğer yazımlar kaynakta yoksa üretilmez. Atıflardaki ad bu listeden etkilenmez." }));
  return box;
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
  session = undefined;
  drawn = null;
}

/** Çok sayıda fişi tek seferde ekrana dökme. */
function pages<T>(box: HTMLDetailsElement, rows: T[], render: (row: T) => HTMLElement) {
  let offset = 0;
  const more = button("Devamını göster", next);
  function next() {
    more.remove();
    for (const row of rows.slice(offset, offset + 30)) box.append(render(row));
    offset += 30;
    if (offset < rows.length) box.append(more);
  }
  box.ontoggle = () => { if (box.open && !offset) next(); };
}

function desktopPanel(desktop: ReturnType<NonNullable<typeof session>> | undefined, hooks: CardHooks, redraw: () => Promise<void>) {
  const panel = el("div", { className: "card-desktop" });
  const picker = el("input", { type: "file", accept: ".json", hidden: true });
  const open = button("Masaüstü dosyasını aç…", () => picker.click());
  picker.onchange = async () => {
    const file = picker.files?.[0];
    if (!file) return;
    picker.value = "";
    open.disabled = true;
    try {
      const { MAX_CARD_BYTES, parseCardData, indexCardData } = await import("../../core/otorite/kart-verisi.js");
      if (file.size > MAX_CARD_BYTES) throw new Error("Dosya 8 MB sınırını aşıyor.");
      session = indexCardData(parseCardData(await file.text()));
      await redraw();
    } catch (err) {
      hooks.say(err instanceof SyntaxError ? "Geçersiz kart dosyası." : (err as Error).message, "warning");
    } finally { open.disabled = false; }
  };
  panel.append(el("strong", { textContent: "Eser nispetleri ve fişler" }),
    el("p", { className: "muted", textContent: "Masaüstü → Word eşitlemesi bölümünden aldığınız dosya yalnız bu oturumda kullanılır." }), picker, open);
  if (!desktop) return panel;
  panel.append(" · ", button("Dosyayı kapat", () => { session = undefined; void redraw(); }));
  const { own, slips } = desktop;
  const labels = { kesin: "kesin", kuvvetli: "kuvvetli", muhtemel: "muhtemel", zayif: "zayıf", ihtilafli: "ihtilaflı" };
  const claims = el("details", { className: "card-claims" }, el("summary", { textContent: `Kaynaklı nispetler (${own.length})` }));
  const list = el("details", { className: "card-slips" }, el("summary", { textContent: `İlgili fişler (${slips.length})` }));
  pages(claims, own, (c) => {
    const row = el("p", {}, el("strong", { textContent: c.title }), ` · ${labels[c.certainty]}`, el("br"), c.sources.join(" · "));
    for (const b of c.editions) row.append(el("br"), [b.title, b.catalog].filter(Boolean).join(" · "));
    return row;
  });
  pages(list, slips, (s) => {
    const ref = [s.item.title, s.volume && "c. " + s.volume, s.page && "s. " + s.page].filter(Boolean).join(", ");
    return el("p", {}, el("strong", { textContent: ref }), s.persons.length ? " · Künye ID" : " · eser eşleşmesi",
      el("br"), s.quote, ...(s.comment ? [el("br"), s.comment] : []));
  });
  panel.append(claims, list);
  return panel;
}

/** Sadece açık kart dosyasındaki güçlü ve kaynaklı nispetler kanıt sayılır. */
export const explainCandidates: NonNullable<import("../../../vefeyat/src/addin/host.js").Host["explain"]> =
  async (alias, catalog, local, text, confirmed) => {
    const { resolveMention, noteContext } = await import("../../core/otorite/teshis.js");
    const [decisions, additions] = await Promise.all([currentDecisions(), currentAdditions()]);
    const input = { catalog, local, table: personTable()?.persons ?? [], decisions, additions };
    const entries = new Map<string, OwnEntry>();
    const labels = new Map<string, string>();
    for (const person of catalog) {
      const e = personEntry(input, person);
      if (!e) continue;
      entries.set(e.id, e);
      labels.set(e.id, [person.shortName, person.deathDate, person.description || e.id].filter(Boolean).join(" · "));
    }
    const claims = [...entries.values()].flatMap((e) =>
      (session?.([e.id, ...e.merged], []).own ?? []).map((claim) => ({ ...claim, person: e.id })));
    const ctx = noteContext(alias, text, claims);
    if (confirmed) ctx.confirmedInDocument = personEntry(input, confirmed)?.id;
    const { ranked } = resolveMention(alias, [...entries.values()].map((e) => e.record), ctx);
    return [ranked.length + " ayrı kimlik karşılaştırıldı. " + (session ? "" : "Eser nispetleri için kart dosyası açabilirsiniz."),
      ...ranked.map((r) => labels.get(r.person.id) + " · " + r.score + " puan — " +
        (r.evidence.map((ev) => ev.reason + " (" + ev.points + ")").join(", ") || "ayırt edici ipucu yok"))];
  };
