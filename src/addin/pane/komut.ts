/**
 * Künye Komut (W2.01): one input over the pane, opened with Ctrl+K (or Ctrl+Shift+P) while the
 * pane has the focus, the ⌨ button, or the keyboard-shortcut manifest's Alt+Shift+G. Nothing is
 * typed into the document: the palette lives in the pane.
 *
 * Reading the input is src/core/komut.ts; this file draws the list and runs the choice.
 */
import { type KomutDef, KOMUTLAR, PREFIX_HELP, commandScore, parseInput, placeOnly, rankCommands, rememberCommand, toggleFavorite } from "../../core/komut.js";
import { aliasOf, lastPlace, recentWorks, setAlias, workOfAlias } from "../../core/hafiza.js";
import { parseQuick } from "../../core/search.js";
import type { CiteRef } from "../../core/types.js";
import { type Item, creatorLine, isNoteItem, titleOf, yearOf } from "../../core/zotero.js";
import { getMeta, setMeta } from "../store.js";
import { $, S, h, run, setMessage, showView, work } from "./core.js";
import { addToBasket, citeNow, clearBasket, getHafiza, lastCitedWork, loadHafiza, onNotInLibrary, previewText, search, toggleDocFavorite, updateHafiza } from "./cite.js";
import { type QuickHit, catalogWorks, documentWorks, typedReference } from "./hizliatif.js";
import { openVefeyatQuery } from "./vefeyat.js";

interface Row {
  title: string;
  sub?: string;
  /** Not runnable: shown with the reason. */
  disabled?: string;
  run?: () => Promise<void> | void;
  /** The citation it would write, for the preview line. */
  refs?: CiteRef[];
  /** Ctrl+D: a command's id (palette favorite) or a work's key (document favorite). */
  command?: string;
  work?: string;
  head?: boolean;
}

let rows: Row[] = [];
let cursor = 0;
let recentCommands: string[] = [];
let favoriteCommands: string[] = [];
let dispatch: (query: string) => Promise<void> = async () => undefined;
/** The words whose catalogs the user asked for although the library had enough results. */
let askedCatalogs = "";
/** Asking for a work's alias: the next Enter saves the typed word for this work. */
let aliasFor: Item | null = null;
let lastFocus: HTMLElement | null = null;

const isOpen = () => !$("komut").hidden;

export function openKomut(initial = ""): void {
  void loadHafiza();
  lastFocus = document.activeElement as HTMLElement | null;
  aliasFor = null;
  $("komut").hidden = false;
  const q = $<HTMLInputElement>("komut-q");
  q.value = initial;
  q.placeholder = "Eser ve yer (tahrir 1/45) · >komut · !denetim · +yeni · ?arama · @şahıs";
  render();
  q.focus();
}

export function closeKomut(): void {
  $("komut").hidden = true;
  aliasFor = null;
  lastFocus?.focus?.({ preventScroll: true });
}

const describe = (w: Item) => [creatorLine(w) || "—", yearOf(w)].filter(Boolean).join(" · ");

function placeText(p: { volume?: string; locator?: string; label?: string }): string {
  const loc = p.locator ? `${p.label === "folio" ? "vr. " : ""}${p.locator}` : "";
  return p.volume && loc ? `${p.volume}/${loc}` : loc ? (p.label === "folio" ? loc : `s. ${loc}`) : p.volume ? `c. ${p.volume}` : "yer yok";
}

function citeRow(w: Item, place: { volume?: string; locator?: string; label?: string }, note = ""): Row {
  const refs: CiteRef[] = [{ id: w.key, ...(place.volume ? { volume: place.volume } : {}), ...(place.locator ? { locator: place.locator } : {}), ...(place.label ? { label: place.label } : {}) }];
  const alias = aliasOf(getHafiza(), w.key);
  return {
    title: `${titleOf(w) || "(başlıksız)"} — ${placeText(place)}`,
    sub: [describe(w), note, alias ? `kısayol: ${alias}` : ""].filter(Boolean).join(" · "),
    refs,
    work: w.key,
    run: async () => {
      closeKomut();
      showView("atif");
      await citeNow(refs);
    },
  };
}

/** Types whose cilt comes from the record: "13/5" is not a cilt of the work there. */
const OWN_VOLUME = new Set(["journalArticle", "magazineArticle", "newspaperArticle", "encyclopediaArticle"]);

/** A work outside the library: cited at once, kept in this document only. */
function quickRow(hit: QuickHit, place: { volume?: string; locator?: string; label?: string }): Row {
  const w = hit.item;
  const at = { ...place, ...hit.place };
  if (OWN_VOLUME.has(w.itemType)) delete at.volume;
  const row = citeRow(w, at);
  const refs: CiteRef[] = [{ id: w.key, ...at }];
  const print = [w.fields.publicationTitle, [w.fields.place, w.fields.publisher].filter(Boolean).join(": ")].filter(Boolean)[0];
  return {
    ...row,
    refs,
    sub: [describe(w), print, hit.from, hit.known ? "" : "kütüphaneye eklenmez", hit.warn ? `kontrol edin: ${hit.warn}` : ""].filter(Boolean).join(" · "),
    ...(hit.known ? {} : { work: undefined }),
    run: async () => {
      closeKomut();
      showView("atif");
      if (!(await citeNow(refs)) || S.byKey.has(w.key)) return;
      const said = $("message").textContent?.trim();
      setMessage([said || "Atıf eklendi.", "Eser kütüphaneye alınmadı, künyesi yalnız bu belgede (Belge → Belgedeki kaynakları kütüphaneye al).", hit.warn ? `Kontrol edin: ${hit.warn}.` : ""].filter(Boolean).join(" "), hit.warn ? "warning" : "success");
    },
  };
}

function commandRow(def: KomutDef): Row {
  const fav = favoriteCommands.includes(def.id);
  return {
    title: `${fav ? "★ " : ""}${def.prefix}${def.title}`,
    ...(def.unavailable ? { disabled: def.unavailable } : {}),
    command: def.id,
    run: def.unavailable ? undefined : async () => {
      recentCommands = rememberCommand(recentCommands, def.id);
      void setMeta("komut:son", recentCommands).catch(() => undefined);
      closeKomut();
      await runCommand(def.id);
    },
  };
}

/** Works for typed words: the user's alias first, then the library (a looser try when nothing is found). */
function findWorks(words: string, limit: number): Item[] {
  const first = words.trim().split(/\s+/)[0] ?? "";
  const aliased = first ? workOfAlias(getHafiza(), first) : null;
  const out: Item[] = [];
  const add = (w: Item | undefined) => {
    if (w && !w.deleted && !isNoteItem(w) && !out.includes(w)) out.push(w);
  };
  if (aliased) {
    add(work(aliased));
    const rest = words.trim().split(/\s+/).slice(1).join(" ");
    if (!rest) return out;
  }
  let hits = S.index.search(words, limit);
  if (!hits.length) hits = S.index.searchLoose(words, limit);
  for (const x of hits) add(x.item);
  return out.slice(0, limit);
}

function build(value: string): Row[] {
  if (aliasFor) {
    const w = aliasFor;
    const word = value.trim();
    return [{
      title: word ? `"${word}" kısayolunu kaydet` : "Kısayolu yazın (ör. th) ve Enter'a basın",
      sub: `${titleOf(w)} · ${describe(w)}`,
      ...(word ? {} : { disabled: "Kısayol boş" }),
      run: async () => {
        await updateHafiza((h) => setAlias(h, word, w.key));
        aliasFor = null;
        closeKomut();
        setMessage(`"${word}" artık ${titleOf(w)} için kısayol: Künye Komut'ta "${word} 1/45" yazın.`, "success");
      },
    }];
  }
  const { prefix, text } = parseInput(value);
  const out: Row[] = [];
  if (prefix === "") {
    if (!text) {
      const recents = recentCommands.map((id) => KOMUTLAR.find((d) => d.id === id)).filter((d): d is KomutDef => Boolean(d));
      const favs = favoriteCommands.map((id) => KOMUTLAR.find((d) => d.id === id)).filter((d): d is KomutDef => Boolean(d) && !recents.includes(d!));
      if (favs.length) out.push({ title: "Favori komutlar", head: true }, ...favs.map(commandRow));
      if (recents.length) out.push({ title: "Son komutlar", head: true }, ...recents.slice(0, 5).map(commandRow));
      const works = recentWorks(getHafiza(), 5).map((k) => work(k)).filter((w): w is Item => Boolean(w) && !w!.deleted);
      if (works.length) out.push({ title: "Son atıf yapılan eserler (yer yazın: ör. 45)", head: true }, ...works.map((w) => {
        const last = lastPlace(getHafiza(), w.key);
        return { title: titleOf(w) || "(başlıksız)", sub: [describe(w), last ? `son: ${last}` : ""].filter(Boolean).join(" · "), work: w.key, run: () => {
          const q = $<HTMLInputElement>("komut-q");
          q.value = `${aliasOf(getHafiza(), w.key) ?? (titleOf(w).split(/\s+/).find((x) => x.length > 3) ?? titleOf(w))} `;
          render();
        } } satisfies Row;
      }));
      out.push({ title: "Önekler", head: true }, ...PREFIX_HELP.map(([p, what]) => ({ title: `${p}  ${what}`, run: () => {
        $<HTMLInputElement>("komut-q").value = p;
        render();
      } })));
      return out;
    }
    // A place alone: the last cited work at a new place (shown, never guessed silently).
    const place = placeOnly(text);
    const last = place ? lastCitedWork() : null;
    if (place && last) {
      const mem = getHafiza().works[last.key];
      if (!place.volume && mem?.volume) out.push(citeRow(last, { ...place, volume: mem.volume }, `son atıftaki cilt ${mem.volume}`));
      out.push(citeRow(last, place, "son atıf yapılan eser"));
    } else if (place) out.push({ title: `${placeText(place)}: önce bir esere atıf yapın`, disabled: "Bu bilgisayarda henüz atıf yok; eseri adıyla arayın (ör. tahrir 45)." });
    const q = parseQuick(text);
    if (q.words.trim() && !(place && /^\d+$/.test(q.words.trim()))) {
      const typed = typedReference(text, refill);
      if (typed) out.push({ title: "Yazdığınız künye", head: true }, quickRow(typed, {}));
      const works = findWorks(q.words, 8);
      const inDoc = documentWorks(q.words, 4).filter((w) => !works.includes(w));
      if (works.length) out.push({ title: "Eserler", head: true }, ...works.map((w) => citeRow(w, q)));
      if (inDoc.length) out.push({ title: "Bu belgedeki eserler (kütüphanede yok)", head: true }, ...inDoc.map((w) => citeRow(w, q)));
      if (typed === null) out.push(...catalogSection(q, [...works, ...inDoc]));
    }
    const cmds = rankCommands("", text, recentCommands, favoriteCommands).filter((d) => (commandScore(d, text) ?? 0) >= 2).slice(0, 3);
    if (cmds.length) out.push({ title: "Komutlar", head: true }, ...cmds.map(commandRow));
    if (!out.some((r) => !r.head)) out.push({ title: "Eşleşen eser ya da komut yok", disabled: "Künyenin tamamını yapıştırıp Enter'a basabilir ya da +kaynak ile yeni kayıt açabilirsiniz" });
    return out;
  }
  if (prefix === "@") {
    return [{
      title: text ? `Vefeyât'ta şahıs ara: ${text}` : "Şahıs adını yazın (ör. @ibn humam)",
      sub: "Şahıs kartı Vefeyât'ın arama penceresinde açılır",
      ...(text ? {} : { disabled: "Ad yazılmadı" }),
      run: async () => {
        closeKomut();
        await openVefeyatQuery("?view=ara");
        const root = document.getElementById("vefeyat-host")?.shadowRoot;
        const box = root?.getElementById("search-query") as HTMLInputElement | null | undefined;
        if (box) {
          box.value = text;
          box.dispatchEvent(new Event("input", { bubbles: true }));
          box.focus();
        }
      },
    }];
  }
  if (prefix === "?") {
    if (!text) return [{ title: "Aranacak sözcükleri yazın (ör. ?umum sigalari)", disabled: "Boş arama" }];
    const works = findWorks(text, 10);
    out.push({ title: "Kütüphane", head: true });
    if (works.length) out.push(...works.map((w) => ({ title: titleOf(w) || "(başlıksız)", sub: `${describe(w)} · sepete koyar, atıf yapmaz`, work: w.key, run: () => {
      closeKomut();
      showView("atif");
      clearBasket();
      addToBasket(w);
      $("basket").querySelector<HTMLInputElement>('[data-f="locator"]')?.focus();
    } })));
    else out.push({ title: "Kütüphanede eşleşme yok", disabled: "Kataloglara bakın (aşağıda)" });
    out.push({ title: "Kataloglar (DİA, makale ve kitap kataloğu, Şamile)", head: true }, { title: `Atıf sekmesinde kataloglarda ara: ${text}`, sub: "Kütüphanede olmayan eserler orada eklenir", run: () => {
      closeKomut();
      showView("atif");
      $<HTMLInputElement>("q").value = text;
      search();
    } });
    return out;
  }
  return rankCommands(prefix, text, recentCommands, favoriteCommands).map(commandRow);
}

/** Enough results at hand: the catalogs are asked only when the user wants them (each search downloads). */
const ENOUGH = 3;

function catalogSection(q: ReturnType<typeof parseQuick>, shown: readonly Item[]): Row[] {
  const words = q.words.trim();
  if (words.length < 3) return [];
  const head: Row = { title: "Kataloglar (kütüphaneye eklemeden atıf)", head: true };
  if (shown.length >= ENOUGH && askedCatalogs !== words) {
    return [head, { title: `Kataloglarda da ara: ${words}`, run: () => {
      askedCatalogs = words;
      render();
    } }];
  }
  const found = catalogWorks(words, refill);
  if (!found) return [head, { title: "Kataloglarda aranıyor…", disabled: "Sonuçlar gelince burada görünür" }];
  const hits = found.hits.filter((x) => !shown.some((w) => w.key === x.item.key));
  // A cilt was typed: an article or a madde (its cilt is the record's own) cannot be what is meant.
  if (q.volume) hits.sort((a, b) => Number(OWN_VOLUME.has(a.item.itemType)) - Number(OWN_VOLUME.has(b.item.itemType)));
  const rows = hits.map((x) => quickRow(x, q));
  if (found.hidden) rows.push({ title: `Gizli alanlardan ${found.hidden.toLocaleString("tr-TR")} sonuç gösterilmiyor`, disabled: "Atıf sekmesinde katalog sonuçlarının üstündeki Alanlar'dan değiştirin." });
  if (found.failed) rows.push({ title: "Kataloglara ulaşılamadı, sonuçlar eksik olabilir", disabled: "Bağlantıyı denetleyin; künyenin tamamını yapıştırarak da atıf yapabilirsiniz" });
  return rows.length ? [head, ...rows] : [];
}

/** Late results: the list is drawn again; the row the user is on stays chosen. */
function refill(): void {
  if (!isOpen() || aliasFor) return;
  const on = rows[cursor];
  const id = (r: Row | undefined) => r && !r.disabled ? `${r.title}|${r.refs?.[0]?.id ?? r.command ?? ""}` : null;
  const was = id(on);
  render();
  const at = was ? rows.findIndex((r) => !r.head && id(r) === was) : -1;
  if (at >= 0 && at !== cursor) {
    cursor = at;
    draw();
  }
}

let previewTimer = 0;
function showPreview(): void {
  window.clearTimeout(previewTimer);
  const row = rows[cursor];
  const p = $("komut-preview");
  if (!row?.refs) {
    p.textContent = ""; // the row already shows its own note; repeating it here doubled the text
    return;
  }
  const refs = row.refs;
  p.textContent = "…";
  previewTimer = window.setTimeout(() => {
    void previewText(refs).then((t) => {
      if (rows[cursor]?.refs === refs) p.textContent = `Atıf: ${t}`;
    }, (e: unknown) => (p.textContent = e instanceof Error ? e.message : String(e)));
  }, 60);
}

function render(): void {
  rows = build($<HTMLInputElement>("komut-q").value);
  cursor = rows.findIndex((r) => !r.head);
  if (cursor < 0) cursor = 0;
  draw();
}

function draw(): void {
  $("komut-list").replaceChildren(...rows.map((r, i) =>
    r.head
      ? h("li", { class: "group-head", role: "presentation" }, r.title)
      : h("li", { role: "option", "aria-selected": String(i === cursor), "aria-disabled": r.disabled ? "true" : undefined, class: r.disabled ? "disabled" : "", onclick: () => ((cursor = i), void choose()) },
          h("div", { class: "r-title" }, r.title), r.sub || r.disabled ? h("div", { class: "r-more" }, r.disabled ?? r.sub ?? "") : null)));
  $("komut-list").querySelectorAll('[role="option"]')[0] && $("komut-list").children[cursor]?.scrollIntoView({ block: "nearest" });
  showPreview();
}

function move(by: number): void {
  if (!rows.some((r) => !r.head)) return;
  let i = cursor;
  do i = (i + by + rows.length) % rows.length;
  while (rows[i]!.head);
  cursor = i;
  draw();
}

async function choose(): Promise<void> {
  const row = rows[cursor];
  if (!row || row.head) return;
  if (row.disabled || !row.run) {
    setMessage(row.disabled ?? "Bu satır çalıştırılamaz.", "info");
    return;
  }
  await run("Komut", async () => {
    await row.run!();
  });
}

async function toggleFavoriteRow(): Promise<void> {
  const row = rows[cursor];
  if (row?.command) {
    favoriteCommands = toggleFavorite(favoriteCommands, row.command);
    await setMeta("komut:favori", favoriteCommands);
    const at = cursor;
    render();
    cursor = Math.min(at, rows.length - 1);
    draw();
  } else if (row?.work) {
    const on = await toggleDocFavorite(row.work);
    setMessage(on ? "Eser belgenin favorilerine eklendi (Atıf sekmesinde boş aramada ilk sırada)." : "Eser belgenin favorilerinden çıkarıldı.", "success");
  }
}

/** The basket's first work, or the work cited last. */
function currentWork(): Item | null {
  const first = S.basket[0];
  return (first && work(first.id)) || lastCitedWork();
}

async function runCommand(id: string): Promise<void> {
  switch (id) {
    case "kaynakca":
      return dispatch("?action=bib");
    case "guncelle":
      return dispatch("?action=refresh");
    case "kisaltmalar":
      return dispatch("?action=abbr");
    case "kaynakca-duzenle":
      showView("belge");
      $<HTMLDetailsElement>("bib-edit").open = true;
      return $("bib-edit").scrollIntoView();
    case "pusula":
      return (await import("./work-map.js")).openCompass();
    case "onceki":
      return (await import("./work-map.js")).previousToBasket();
    case "ic-gonderme":
      return (await import("./icatif.js")).openCrossRefs();
    case "ic-guncelle":
    case "denetle-ic":
      return (await import("./icatif.js")).updateCrossRefs();
    case "gorevler":
      return (await import("./gorev.js")).openTasks();
    case "yeni-gorev":
      return (await import("./gorev.js")).newTaskHere();
    case "denetle-gorev":
      return (await import("./gorev.js")).reportTasks();
    case "kutuphane":
      return dispatch("?action=library");
    case "tercihler":
      return dispatch("?action=prefs");
    case "dergi":
      return (await import("./dergi.js")).openJournal();
    case "duz-metin":
      return dispatch("?action=unlink");
    case "denetle":
      return dispatch("?action=check-doc");
    case "denetle-atif":
      return (await import("./check.js")).checkCitationAtCursor();
    case "yeni-kaynak":
      return dispatch("?action=new");
    case "kisayol": {
      const w = currentWork();
      if (!w) return setMessage("Önce sepete bir eser koyun ya da bir esere atıf yapın.", "info");
      openKomut();
      aliasFor = w;
      $<HTMLInputElement>("komut-q").placeholder = `${titleOf(w)} için kısayol (ör. th)`;
      return render();
    }
    case "favori": {
      const w = currentWork();
      if (!w) return setMessage("Önce sepete bir eser koyun ya da bir esere atıf yapın.", "info");
      const on = await toggleDocFavorite(w.key);
      return setMessage(on ? `${titleOf(w)} belgenin favorilerine eklendi.` : `${titleOf(w)} belgenin favorilerinden çıkarıldı.`, "success");
    }
  }
}

export function wireKomut(run: (query: string) => Promise<void>): void {
  dispatch = run;
  onNotInLibrary(openKomut);
  void getMeta<string[]>("komut:son").then((v) => void (recentCommands = Array.isArray(v) ? v.filter((x) => typeof x === "string") : []), () => undefined);
  void getMeta<string[]>("komut:favori").then((v) => void (favoriteCommands = Array.isArray(v) ? v.filter((x) => typeof x === "string") : []), () => undefined);
  $("komut-open").onclick = () => openKomut();
  const q = $<HTMLInputElement>("komut-q");
  q.oninput = render;
  q.onkeydown = (e) => {
    if (e.key === "ArrowDown") (e.preventDefault(), move(1));
    else if (e.key === "ArrowUp") (e.preventDefault(), move(-1));
    else if (e.key === "Enter") (e.preventDefault(), void choose());
    else if (e.key === "Escape") (e.preventDefault(), closeKomut());
    else if ((e.key === "d" || e.key === "D") && (e.ctrlKey || e.metaKey)) (e.preventDefault(), void toggleFavoriteRow());
  };
  $("komut").addEventListener("mousedown", (e) => {
    if (e.target === $("komut")) closeKomut();
  });
  document.addEventListener("keydown", (e) => {
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && !e.altKey && ((k === "k" && !e.shiftKey) || (k === "p" && e.shiftKey))) {
      e.preventDefault();
      if (isOpen()) closeKomut();
      else openKomut();
    }
  });
}
