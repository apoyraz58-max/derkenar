/**
 * Aktar: Zotero exports and the Zotero API in, DOI/ISBN lookups, exports out,
 * and the list of where the library's items came from.
 */
import { documentOnly, sameOrigin } from "../../core/hizliatif.js";
import type { SavedSearch } from "../../core/searchquery.js";
import { type BackupExtra, backup, cslJson, formatAs, isBackup, parseBackup } from "../../core/exporters.js";
import { type ZoteroConfig, cleanArxiv, cleanDoi, cleanIsbn, cleanPmid, detectFormat, lookupArxiv, lookupDoi, lookupIsbn, lookupPmid, mergeReimport, parseFile, pushToZotero, splitPasted, syncZotero } from "../../core/importers.js";
import { AUTO, autoFix, checkItem } from "../../core/isnad.js";
import { exportLosses, lossSummary } from "../../core/exportloss.js";
import { report, zoteroCsv, zoteroRdf } from "../../core/zoteroexport.js";
import { type Collection, type Item, creatorLine, emptyItem, now, titleOf } from "../../core/zotero.js";
import { citedKeys } from "./document.js";
import { getMeta, setMeta } from "../store.js";
import { getSecret, setSecret } from "../secret.js";
import { $, S, copyText, doc, download, forget, h, putCollections, putItems, putSearches, run, setMessage, setTagColors, takeSnapshot } from "./core.js";
import { openEditor } from "./editor.js";
import { cleanNoteHtml } from "./notehtml.js";
import { currentView, inCurrentView } from "./library.js";
import { copyFinder, existingCopy, librarySpelling } from "../../core/library.js";
import { diaSpelling } from "./persons.js";


/**
 * Imports keep existing items: a re-import of the same Zotero export updates
 * them in place, except records the user changed in Künye after the file's
 * version was made: those are kept, never overwritten without asking.
 */
async function importItems(items: Item[], collections: Collection[], lossy = false): Promise<{ added: number; updated: number; kept: number }> {
  let added = 0;
  let updated = 0;
  let kept = 0;
  const t = now();
  const merged: Item[] = [];
  for (const i of items) {
    const old = S.byKey.get(i.key);
    if (!old) {
      added++;
      merged.push(i);
      continue;
    }
    if (old.localEdit && (!i.dateModified || old.localEdit > i.dateModified)) {
      kept++;
      continue;
    }
    updated++;
    merged.push({ ...mergeReimport(i, old, lossy), dateAdded: old.dateAdded, dateModified: t, collections: [...new Set([...old.collections, ...i.collections])] });
  }
  if (collections.length) await putCollections(collections);
  await putItems(merged);
  return { added, updated, kept };
}

/** The Google Books key (sealed; an old plain value is moved on first read). */
export function googleKeyValue(): Promise<string> {
  return getSecret("googleBooksKey", { read: () => getMeta<string>("googleBooksKey"), clear: () => setMeta("googleBooksKey", undefined) }).catch(() => "");
}

/** The online library settings with the API key unsealed (old plain keys are moved into sealed storage). */
async function zoteroSettings(): Promise<{ mode: string; kind: string; id: string; apiKey: string } | undefined> {
  const z = await getMeta<{ mode: string; kind: string; id: string; apiKey?: string }>("zotero");
  if (!z) return undefined;
  const apiKey = await getSecret("zoteroKey", { read: async () => z.apiKey, clear: () => setMeta("zotero", { mode: z.mode, kind: z.kind, id: z.id }) }).catch(() => "");
  return { mode: z.mode, kind: z.kind, id: z.id, apiKey };
}

/** What a full backup carries beside the records; only what is missing here is filled in. */
async function restoreExtra(extra: BackupExtra): Promise<string[]> {
  const done: string[] = [];
  if (Array.isArray(extra.searches) && extra.searches.length) {
    const have = new Set(S.searches.map((x) => x.key));
    const add = (extra.searches as SavedSearch[]).filter((x) => x && typeof x.key === "string" && !have.has(x.key));
    if (add.length) {
      await putSearches(add);
      done.push(`${add.length} kayıtlı arama`);
    }
  }
  if (Array.isArray(extra.tagColors) && extra.tagColors.length && !S.tagColors.length) {
    await setTagColors(extra.tagColors.filter((x) => x && typeof x.tag === "string" && typeof x.color === "string"));
    done.push("etiket renkleri");
  }
  for (const [key, label] of [["persons", "Şahıslar tablosu"], ["citeTemplates", "atıf şablonları"], ["customStyles", "yüklenen stiller"]] as const) {
    const v = extra[key];
    if (v === undefined || v === null) continue;
    // Never over the table or settings already here.
    if ((await getMeta<unknown>(key)) !== undefined) continue;
    await setMeta(key, v);
    done.push(key === "persons" ? `${label} (pencere yeniden açılınca görünür)` : label);
  }
  // Şahıslarım decisions: only when none are kept here (never over the user's own decisions).
  if (Array.isArray(extra.personDecisions) && extra.personDecisions.length && (await getMeta<unknown>("otorite:kararlar")) === undefined) {
    const { parseDecisions } = await import("../../core/otorite/liste.js");
    const list = parseDecisions(extra.personDecisions);
    if (list.length) {
      await setMeta("otorite:kararlar", list);
      done.push(`${list.length} şahıs kararı (Şahıslarım)`);
    }
  }
  if (extra.editionChoices && (await getMeta("otorite:baski-gruplari")) === undefined) {
    const { parseEditionChoices } = await import("../../core/otorite/kart.js");
    const ids = parseEditionChoices(extra.editionChoices);
    if (ids.length) {
      await setMeta("otorite:baski-gruplari", ids);
      done.push(`${ids.length} baskı grubu`);
    }
  }
  if (extra.personAdditions && (await getMeta<unknown>("otorite:ekler")) === undefined) {
    const { parseAdditions } = await import("../../core/otorite/ek.js");
    const adds = parseAdditions(extra.personAdditions);
    const n = Object.values(adds).reduce((k, l) => k + l.length, 0);
    if (n) {
      await setMeta("otorite:ekler", adds);
      done.push(`${n} şahıs bilgisi (Şahıslarım)`);
    }
  }
  if (extra.personRelations && (await getMeta<unknown>("otorite:iliskiler")) === undefined) {
    const { parseRelations } = await import("../../core/otorite/iliski-kayit.js");
    const list = parseRelations(extra.personRelations);
    if (list.length) {
      await setMeta("otorite:iliskiler", list);
      (await import("./iliskiler.js")).resetRelations();
      done.push(`${list.length} ilmî ilişki fişi (şahıs kartı)`);
    }
  }
  if (extra.workRelations || extra.workAttributions) {
    const m = await import("../../core/otorite/eser-kayit.js");
    let restored = false;
    for (const [value, key, parse, label] of [[extra.workRelations, m.WORK_RELATIONS_KEY, m.parseWorkRelations, "eser ilişkisi"], [extra.workAttributions, m.ATTRIBUTIONS_KEY, m.parseAttributions, "nispet rivayeti"]] as const) {
      if (!value || (await getMeta<unknown>(key)) !== undefined) continue;
      const list = parse(value);
      if (!list.length) continue;
      await setMeta(key, list);
      restored = true;
      done.push(`${list.length} ${label}`);
    }
    if (restored) (await import("./eser-iliskileri.js")).resetWorkRecords();
  }
  if (extra.manuscripts || extra.passages) {
    const m = await import("../../core/otorite/nusha-pasaj.js");
    let restored = false;
    for (const [value, key, parse, label] of [[extra.manuscripts, m.MANUSCRIPTS_KEY, m.parseManuscripts, "nüsha"], [extra.passages, m.PASSAGES_KEY, m.parsePassages, "pasaj"]] as const) {
      if (!value || (await getMeta<unknown>(key)) !== undefined) continue;
      const list = parse(value);
      if (!list.length) continue;
      await setMeta(key, list);
      restored = true;
      done.push(`${list.length} ${label}`);
    }
    if (restored) (await import("./nusha-pasaj.js")).resetManuscriptsAndPassages();
  }
  return done;
}

async function importFiles(files: File[]): Promise<void> {
  // A re-import updates the works already here: the library as it is now is kept first.
  if (S.items.some((i) => !i.deleted)) await takeSnapshot("before-import");
  const imported: Item[] = [];
  let added = 0;
  let updated = 0;
  let kept = 0;
  let colls = 0;
  let skipped = 0;
  const extras: string[] = [];
  for (const f of files) {
    const text = await f.text();
    if (isBackup(text)) {
      const b = parseBackup(text);
      const r = await importItems(b.items, b.collections);
      imported.push(...b.items);
      added += r.added;
      updated += r.updated;
      kept += r.kept;
      colls += b.collections.length;
      skipped += b.skipped;
      if (b.extra) extras.push(...(await restoreExtra(b.extra)));
      continue;
    }
    const r = await parseFile(text, f.name);
    const x = await importItems(r.items, r.collections, r.format !== "zotero-rdf");
    imported.push(...r.items);
    added += x.added;
    updated += x.updated;
    kept += x.kept;
    colls += r.collections.length;
  }
  const notes = [
    kept ? `${kept} kaynakta Künye'deki daha yeni hâliniz korundu (dosyadaki eski hâl yazılmadı)` : "",
    skipped ? `${skipped} bozuk kayıt atlandı` : "",
    extras.length ? `yedekten ayrıca: ${extras.join(", ")}` : "",
  ].filter(Boolean);
  setMessage(`${added} kaynak eklendi${updated ? `, ${updated} kaynak güncellendi` : ""}${colls ? `, ${colls} koleksiyon alındı` : ""}.${notes.length ? ` ${notes.join("; ")}.` : ""}${pendingFixes(imported)}`, kept || skipped ? "warning" : "success");
}

/** After a whole library comes in: how many safe İSNAD fixes wait in Denetim (nothing is changed by itself). */
function pendingFixes(items: readonly Item[]): string {
  let n = 0;
  let works = 0;
  for (const it of items) {
    const k = checkItem(it).filter((i) => i.fix && AUTO.has(i.code)).length;
    n += k;
    if (k) works++;
  }
  return n ? ` İSNAD: ${works} kaynakta ${n} düzeltme öneriliyor (başlık harfleri, yayınevi, yer, yıl, kısa başlık …); Denetim → Bütün kütüphane → "Önerilen düzeltmeleri uygula", kalanlar için "Sırayla düzelt".` : "";
}

/**
 * İSNAD on the way in: the safe fixes (title case, names, publisher's full
 * name, place, year, short title …) are applied to newly added works, in
 * place; returns a sentence for the message. What needs the user's eye stays
 * as warnings in the editor.
 */
export function isnadFix(items: Item[]): string {
  const all = new Set<string>();
  const spelled = new Set<string>();
  const dia = new Set<string>();
  items.forEach((it, i) => {
    const r = autoFix(it);
    for (const c of r.changed) all.add(c);
    // DİA's spelling of the persons in the Şahıslar table, then the library's own spelling ("Gazzâli" → "Gazzâlî").
    const one = [r.item];
    for (const n of diaSpelling(one)) dia.add(n);
    const l = librarySpelling(one[0]!, S.items);
    items[i] = l.item;
    for (const c of l.changed) spelled.add(c);
  });
  const left = items.reduce((n, it) => n + checkItem(it).filter((x) => x.level !== "info").length, 0);
  return (all.size ? ` İSNAD'a göre düzeltildi: ${[...all].join(", ")}.` : "") + (dia.size ? ` DİA yazımıyla: ${[...dia].slice(0, 4).join(", ")}.` : "") + (spelled.size ? ` Kütüphanedeki yazımla: ${[...spelled].slice(0, 4).join(", ")}.` : "") + (left ? ` ${left} uyarı düzenleyicide (yayınevi adı, eksik bilgi …).` : "");
}

/** Works the library has already (same DOI, ISBN, or title, year and author) are not added twice. */
export function splitExisting(items: readonly Item[]): { fresh: Item[]; already: Item[] } {
  const fresh: Item[] = [];
  const already: Item[] = [];
  const finder = copyFinder(S.items);
  for (const it of items) {
    const old = finder.find(it);
    if (old) already.push(old);
    else {
      fresh.push(it);
      finder.add(it);
    }
  }
  return { fresh, already };
}

export function alreadyNote(already: readonly Item[]): string {
  return already.length ? ` ${already.length} kaynak zaten kütüphanedeydi, ikinci kez eklenmedi: ${already.slice(0, 3).map((i) => `${creatorLine(i) || "—"}, ${titleOf(i)}`).join("; ")}${already.length > 3 ? "…" : ""}.` : "";
}

export function showAlready(already: readonly Item[]): void {
  if (already.length === 1) openEditor(already[0]!.key);
  setMessage(already.length === 1 ? `Bu kaynak zaten kütüphanede: ${creatorLine(already[0]!) || "—"}, ${titleOf(already[0]!)}. Kaydı açtım; ikinci kez eklenmedi.` : `Bu ${already.length} kaynağın hepsi zaten kütüphanede; ikinci kez eklenmedi.`, "info");
}

/** Adds records pasted as RIS, BibTeX or CSL JSON text. */
async function pasteRecords(): Promise<void> {
  const box = $<HTMLTextAreaElement>("new-paste");
  const text = box.value.trim();
  if (!text) throw new Error("Künyeyi ya da künye listesini yapıştırın (İSNAD, APA …; RIS, BibTeX, DİA Atıf metni de olur).");
  const { isDia, parseDia } = await import("../../core/dia.js");
  const dia = isDia(text) ? parseDia(text) : null;
  let items: Item[] = [];
  let source = "manual";
  let left: string[] = [];
  const unsureNotes: string[] = [];
  // References written out may stand beside the records: both are read.
  let plain = "";
  if (dia) {
    items = [dia];
    source = "dia";
  } else if (detectFormat(text) !== "unknown") {
    const parts = splitPasted(text);
    plain = parts.plain;
    const r = await parseFile(parts.records, "yapıştırılan");
    items = r.items;
  } else {
    plain = text;
    source = "serbest";
  }
  const fromRecords = items.length;
  if (plain) {
    // Serbest künye: each line a reference in İSNAD, APA … — split into fields.
    const { expandSameAuthor, parseReference, splitReferences } = await import("../../core/freetext.js");
    for (const line of expandSameAuthor(splitReferences(plain))) {
      const r = parseReference(line);
      if (!r) {
        left.push(line);
        continue;
      }
      items.push(r.item);
      if (r.unsure.length) unsureNotes.push(`${creatorLine(r.item) || titleOf(r.item).slice(0, 30)}: ${r.unsure.join(", ")}`);
    }
    if (!items.length) throw new Error("Künye okunamadı. Her satıra bir künye yazın (ör. İSNAD: \"Ad Soyad, Başlık (Yer: Yayınevi, Yıl).\" ya da \"Soyad, Ad. Başlık. Yer: Yayınevi, Yıl.\").");
  }
  if (!items.length) throw new Error("Metinde kaynak bulunamadı.");
  const v = currentView();
  items = items.map((i, n) => ({ ...i, source: n < fromRecords ? source : "serbest", collections: v.kind === "collection" ? [v.key] : i.collections }));
  const fixedNote = isnadFix(items);
  const { fresh, already } = splitExisting(items);
  box.value = left.join("\n");
  if (!fresh.length) {
    if (left.length) throw new Error(`Okunamayan ${left.length} satır kutuda kaldı.`);
    return showAlready(already);
  }
  items = fresh;
  await putItems(items);
  const unsure = unsureNotes.length ? ` Bakmanız gerekenler — ${unsureNotes.slice(0, 4).join("; ")}${unsureNotes.length > 4 ? " …" : ""}.` : "";
  const leftNote = left.length ? ` Okunamayan ${left.length} satır kutuda kaldı.` : "";
  setMessage(`${items.length} kaynak eklendi${items.length === 1 ? `: ${creatorLine(items[0]!)}, ${titleOf(items[0]!)}` : ""}.${fixedNote}${alreadyNote(already)}${unsure}${leftNote}`, already.length || left.length || unsure ? "warning" : "success");
  if (items.length === 1) openEditor(items[0]!.key);
}

function zoteroConfig(): ZoteroConfig {
  const local = $<HTMLSelectElement>("z-mode").value === "local";
  const id = $<HTMLInputElement>("z-id").value.trim();
  const apiKey = $<HTMLInputElement>("z-key").value.trim();
  if (!local && !/^\d+$/.test(id)) throw new Error("Kullanıcı veya grup numarasını yazın (yalnız rakam).");
  return local ? { library: "users/0", base: "http://localhost:23119/api" } : { library: `${$<HTMLSelectElement>("z-kind").value}/${id}`, apiKey: apiKey || undefined };
}

async function syncFromZotero(): Promise<void> {
  const local = $<HTMLSelectElement>("z-mode").value === "local";
  const id = $<HTMLInputElement>("z-id").value.trim();
  const apiKey = $<HTMLInputElement>("z-key").value.trim();
  const cfg = zoteroConfig();
  const saved = await getMeta<{ library: string; base?: string; version: number }>("zoteroVersion");
  const since = saved && saved.library === cfg.library && saved.base === cfg.base ? saved.version : 0;
  const status = $("z-status");
  if (S.items.some((i) => !i.deleted)) await takeSnapshot("before-import");
  const page = await syncZotero(cfg, since, fetch, (done, total) => (status.textContent = `${done} / ${total}`)).catch((e: unknown) => {
    if (local && e instanceof TypeError) throw new Error("Bu bilgisayardaki atıf programına ulaşılamadı: program açık mı, yerel API izni verildi mi?");
    throw e;
  });
  const source = `zotero:${cfg.library}`;
  // Edits made in Künye and not yet sent are kept unless Zotero changed the item too.
  // Changed on both sides: your version stays, the online one waits in "Çakışmalar" for your choice.
  const conflicts: Item[] = [];
  const items = page.items.flatMap((i) => {
    const old = S.byKey.get(i.key);
    // The online library has no citation-system choice: Künye's is kept.
    if (!old?.dirty) return [old ? mergeReimport(i, old, false) : i];
    if (old.version === i.version) return [old];
    conflicts.push({ ...mergeReimport(i, old, false), attachments: old.attachments });
    return [];
  });
  if (conflicts.length) {
    const waiting = (await getMeta<Record<string, Item>>("syncConflicts")) ?? {};
    for (const c of conflicts) waiting[c.key] = c;
    await setMeta("syncConflicts", waiting);
  }
  const stale = since === 0 ? S.items.filter((i) => i.source === source && !page.items.some((p) => p.key === i.key)).map((i) => i.key) : [];
  await putCollections(page.collections);
  await forget([...stale, ...page.deletedKeys]);
  await putItems(items, [...stale, ...page.deletedKeys]);
  await setMeta("zoteroVersion", { library: cfg.library, base: cfg.base, version: page.version });
  const known = new Set((await getMeta<string[]>("zoteroCollections")) ?? []);
  for (const c of page.collections) known.add(c.key);
  await setMeta("zoteroCollections", [...known]);
  await setMeta("zotero", { mode: local ? "local" : "web", kind: $<HTMLSelectElement>("z-kind").value, id });
  await setSecret("zoteroKey", apiKey);
  status.textContent = `Son eşitleme: ${new Date().toLocaleString("tr-TR")}`;
  const msg = since ? `${page.items.length} değişen, ${page.deletedKeys.length} silinen kaynak işlendi.` : `${page.items.length} kaynak ve ${page.collections.length} koleksiyon çevrimiçi kütüphaneden alındı.`;
  setMessage(conflicts.length ? `${msg} ${conflicts.length} kaynak hem Künye'de hem çevrimiçi kütüphanede değişmişti; Künye'deki hâliniz korundu, hangisinin kalacağını aşağıdaki Çakışmalar listesinden seçin.` : msg, conflicts.length ? "warning" : "success");
  renderPushCount();
  await renderConflicts();
}

/** Sends Künye's changes (and, if asked, items entered here) to the Zotero library. */
async function pushChanges(): Promise<void> {
  const cfg = zoteroConfig();
  if (!cfg.base && !cfg.apiKey) throw new Error("Göndermek için yazma izni olan bir API anahtarı gerekir.");
  const source = `zotero:${cfg.library}`;
  const includeNew = $<HTMLInputElement>("z-push-new").checked;
  const items = S.items.filter((i) => !i.deleted && ((i.source === source && i.dirty) || (includeNew && !i.source.startsWith("zotero:") && i.source !== "belge")));
  if (!items.length) {
    setMessage("Çevrimiçi kütüphaneye gönderilecek değişiklik yok.", "info");
    return;
  }
  const known = new Set((await getMeta<string[]>("zoteroCollections")) ?? []);
  const res = await pushToZotero(cfg, items, known);
  await putItems(res.saved);
  const saved = await getMeta<{ library: string; base?: string; version: number }>("zoteroVersion");
  if (saved && saved.library === cfg.library && res.version) await setMeta("zoteroVersion", { ...saved, version: Math.max(saved.version, res.version) });
  renderPushCount();
  setMessage(`${res.saved.length} kaynak çevrimiçi kütüphaneye gönderildi.${res.failed.length ? ` ${res.failed.length} kaynak gönderilemedi: ${res.failed[0]!.message}` : ""}`, res.failed.length ? "warning" : "success");
}

/** Sync conflicts: each record with both versions' titles and the choice. */
export async function renderConflicts(): Promise<void> {
  const waiting = (await getMeta<Record<string, Item>>("syncConflicts").catch(() => undefined)) ?? {};
  const list = Object.values(waiting);
  const box = $("z-conflicts");
  if (!list.length) {
    box.replaceChildren();
    return;
  }
  const settle = async (key: string, take: "online" | "mine") => {
    const all = (await getMeta<Record<string, Item>>("syncConflicts")) ?? {};
    const online = all[key];
    const mine = S.byKey.get(key);
    if (!online) return;
    if (take === "online" || !mine) await putItems([online]);
    // Keeping yours: it takes the online version number, so "Gönder" writes it over the online one.
    else await putItems([{ ...mine, version: online.version, dirty: true }]);
    delete all[key];
    await setMeta("syncConflicts", all);
    await renderConflicts();
    renderPushCount();
  };
  box.replaceChildren(
    h("p", { class: "small" }, h("strong", {}, `Çakışmalar (${list.length}): `), "bu kayıtlar hem Künye'de hem çevrimiçi kütüphanede değişti. Seçene kadar Künye'deki hâliniz durur."),
    h(
      "ul",
      { class: "plain-list small", id: "z-conflict-list" },
      ...list.map((online) => {
        const mine = S.byKey.get(online.key);
        return h(
          "li",
          {},
          h("div", {}, `Künye'de: ${mine ? `${creatorLine(mine) || "—"}, ${titleOf(mine)}` : "(silinmiş)"}`),
          h("div", {}, `Çevrimiçi: ${creatorLine(online) || "—"}, ${titleOf(online)}`),
          h("button", { type: "button", class: "link", onclick: () => void run("Kaydediliyor", () => settle(online.key, "mine")) }, "Benimkini koru"),
          " · ",
          h("button", { type: "button", class: "link", onclick: () => void run("Kaydediliyor", () => settle(online.key, "online")) }, "Çevrimiçi hâlini al"),
        );
      }),
    ),
  );
}

export function renderPushCount(): void {
  const n = S.items.filter((i) => i.dirty && !i.deleted).length;
  $("z-push-count").textContent = n ? `${n} değişiklik gönderilmeyi bekliyor.` : "";
}

/**
 * Turkish publishers often put the ISBN into the DOI (10.70458/fcr.9786258910605)
 * and do not always register it. When the DOI is not found, the ISBN inside it is tried.
 */
export async function lookupDoiOrIsbn(doi: string): Promise<Item> {
  try {
    return await lookupDoi(doi);
  } catch (e) {
    const isbn = /97[89]\d{10}/.exec(doi.replace(/-/g, ""))?.[0];
    if (!isbn) throw e;
    try {
      const item = await lookupIsbn(isbn);
      item.fields.DOI = doi;
      return item;
    } catch {
      throw new Error(`${e instanceof Error ? e.message : String(e)} DOI'deki ISBN (${isbn}) ile de bulunamadı; kitabı elle girin (Yeni Kaynak → Kitap).`);
    }
  }
}

async function lookup(box = "new-lookup"): Promise<void> {
  const lines = $<HTMLTextAreaElement>(box).value.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  if (!lines.length) throw new Error("DOI (10.xxxx/…), ISBN, PMID veya arXiv numarası yazın.");
  const found: Item[] = [];
  const failed: string[] = [];
  const reasons: string[] = [];
  const googleKey = (await googleKeyValue()) || undefined;
  for (const line of lines) {
    const doi = cleanDoi(line);
    const arxiv = doi ? null : cleanArxiv(line);
    const pmid = doi || arxiv ? null : cleanPmid(line);
    const isbn = doi || arxiv || pmid ? null : cleanIsbn(line);
    try {
      if (doi) found.push(await lookupDoiOrIsbn(doi));
      else if (arxiv) found.push(await lookupArxiv(arxiv));
      else if (pmid) found.push(await lookupPmid(pmid));
      else if (isbn) found.push(await lookupIsbn(isbn, fetch, googleKey));
      else {
        failed.push(line);
        reasons.push(`"${line}" DOI, ISBN, PMID ya da arXiv numarası olarak tanınmadı.`);
      }
    } catch (e) {
      failed.push(line);
      reasons.push(e instanceof Error ? e.message : String(e));
    }
  }
  const v = currentView();
  if (v.kind === "collection") for (const f of found) f.collections = [v.key];
  const fixedNote = isnadFix(found);
  const { fresh, already } = splitExisting(found);
  found.splice(0, found.length, ...fresh);
  if (!found.length && already.length && !failed.length) {
    $<HTMLTextAreaElement>(box).value = "";
    return showAlready(already);
  }
  await putItems(found);
  $<HTMLTextAreaElement>(box).value = failed.join("\n");
  // A single ISBN no catalogue knows: open a book record with the ISBN in it.
  if (!found.length && lines.length === 1 && cleanIsbn(lines[0]!) && !cleanDoi(lines[0]!)) {
    const book = emptyItem("book", "manual");
    book.fields.ISBN = cleanIsbn(lines[0]!)!;
    const old = existingCopy(book, S.items);
    if (old) return showAlready([old]);
    if (v.kind === "collection") book.collections = [v.key];
    await putItems([book]);
    $<HTMLTextAreaElement>(box).value = "";
    openEditor(book.key, true);
    setMessage(`${reasons.join(" ")} ISBN'i yazılı bir Kitap kaydı açıldı; künyeyi kitaptan girin.`, "warning");
    return;
  }
  if (!found.length) throw new Error(reasons.join(" "));
  setMessage(`${found.length} kaynak eklendi${found.length === 1 ? `: ${creatorLine(found[0]!)}, ${titleOf(found[0]!)}` : ""}.${fixedNote}${alreadyNote(already)}${failed.length ? ` Eklenemeyen ${failed.length} satır kutuda bırakıldı: ${reasons.join(" ")}` : ""}`, failed.length || already.length ? "warning" : "success");
  // One work found: open it, so it can be checked and completed at once.
  if (found.length === 1) openEditor(found[0]!.key);
}

/** Added from the citation search: by DOI or ISBN; an existing copy is used instead of a second one. */
export async function addByIdentifier(id: string): Promise<Item[]> {
  const doi = cleanDoi(id);
  const googleKey = (await googleKeyValue()) || undefined;
  const found = doi ? await lookupDoiOrIsbn(doi) : await lookupIsbn(cleanIsbn(id)!, fetch, googleKey);
  return addParsed([found]);
}

/** Copies with the İSNAD fixes of newly added works; nothing is stored. */
export function prepared(items: readonly Item[]): Item[] {
  const list = items.map((i) => ({ ...i }));
  isnadFix(list);
  return list;
}

/** Records read elsewhere (search box, a pasted reference): İSNAD fixes, no duplicates; the library's own copy when it has one. */
export async function addParsed(items: Item[]): Promise<Item[]> {
  // Cited in this document before it entered the library: it keeps that key, so it stays one work there.
  const cited = documentOnly(doc().items, (k) => S.byKey.has(k));
  const list = prepared(items).map((i) => {
    const same = sameOrigin(i, [], cited);
    return same ? { ...i, key: same.key } : i;
  });
  const { fresh, already } = splitExisting(list);
  if (fresh.length) await putItems(fresh);
  return [...already, ...fresh];
}

function exportScope(): Item[] {
  const scope = $<HTMLSelectElement>("ex-scope").value;
  if (scope === "collection") return S.items.filter(inCurrentView);
  if (scope === "selected") return [...S.selected].map((k) => S.byKey.get(k)).filter((x): x is Item => Boolean(x));
  if (scope === "document") return [...citedKeys()].map((k) => S.byKey.get(k) ?? doc().items[k]).filter((x): x is Item => Boolean(x));
  return S.items.filter((i) => !i.deleted);
}

const LOSS_FORMATS: Record<string, string> = { rdf: "RDF", csl: "CSL JSON", ris: "RIS", bibtex: "BibTeX" };
/** Records read back to find what a format loses; enough to show the pattern without a long wait. */
const LOSS_SAMPLE = 500;

/**
 * Reads the exported text back with Künye's own importer and tells what did
 * not come back (fields, roles, notes, collections). Backup, CSV and report
 * are not checked: the backup is lossless, the others are not for re-import.
 */
async function checkLosses(x: { name: string; text: string }): Promise<{ text: string; lost: boolean } | null> {
  const format = LOSS_FORMATS[$<HTMLSelectElement>("ex-format").value];
  if (!format) return null;
  const items = exportScope();
  try {
    const sample = items.slice(0, LOSS_SAMPLE);
    const text = sample.length === items.length ? x.text : (await exportText(sample)).text;
    const losses = exportLosses(sample, (await parseFile(text, x.name)).items);
    return { text: lossSummary(format, losses, sample.length, items.length), lost: losses.length > 0 };
  } catch (e) {
    return { text: `Dosya geri okunarak denetlenemedi (${e instanceof Error ? e.message : String(e)}).`, lost: true };
  }
}

async function exportText(only?: readonly Item[]): Promise<{ name: string; text: string; type: string }> {
  const items = only ?? exportScope();
  if (!items.length) throw new Error("Dışa aktarılacak kaynak yok.");
  const date = new Date().toISOString().slice(0, 10);
  switch ($<HTMLSelectElement>("ex-format").value) {
    case "backup": {
      if ($<HTMLSelectElement>("ex-scope").value === "library") {
        // The whole library, losslessly: trash too, and what is kept beside the records (no API keys, no files).
        const [persons, citeTemplates, customStyles, tombstones, personDecisions, personAdditions, editionChoices, personRelations, workRelations, workAttributions, manuscripts, passages] = await Promise.all(["persons", "citeTemplates", "customStyles", "tombstones", "otorite:kararlar", "otorite:ekler", "otorite:baski-gruplari", "otorite:iliskiler", "otorite:eser-iliskileri", "otorite:nispetler", "otorite:nushalar", "otorite:pasajlar"].map((k) => getMeta<unknown>(k)));
        return {
          name: `kunye-yedek-${date}.json`,
          text: backup(S.items, S.collections, { searches: S.searches, tagColors: S.tagColors, persons, citeTemplates, customStyles, tombstones: tombstones as Record<string, string> | undefined, personDecisions, personAdditions, editionChoices, personRelations, workRelations, workAttributions, manuscripts, passages }),
          type: "application/json",
        };
      }
      const keys = new Set(items.flatMap((i) => i.collections));
      return { name: `kunye-yedek-${date}.json`, text: backup(items, S.collections.filter((c) => keys.has(c.key))), type: "application/json" };
    }
    case "rdf": {
      const keys = new Set(items.flatMap((i) => i.collections));
      return { name: `kunye-${date}.rdf`, text: zoteroRdf(items, S.collections.filter((c) => keys.has(c.key))), type: "application/rdf+xml" };
    }
    case "csv":
      return { name: `kunye-${date}.csv`, text: zoteroCsv(items), type: "text/csv" };
    case "report":
      return { name: `kunye-rapor-${date}.html`, text: report(items, S.collections, cleanNoteHtml), type: "text/html" };
    case "csl":
      return { name: `kunye-${date}.json`, text: cslJson(items), type: "application/json" };
    case "ris":
      return { name: `kunye-${date}.ris`, text: await formatAs(items, "ris"), type: "application/x-research-info-systems" };
    default:
      return { name: `kunye-${date}.bib`, text: await formatAs(items, "bibtex"), type: "application/x-bibtex" };
  }
}

export function renderSources(): void {
  const counts = new Map<string, number>();
  for (const i of S.items) if (!i.deleted) counts.set(i.source, (counts.get(i.source) ?? 0) + 1);
  $("sources").replaceChildren(
    ...[...counts].sort().map(([source, n]) =>
      h(
        "li",
        {},
        h("span", {}, `${sourceName(source)} — ${n}`),
        h("button", {
          type: "button",
          class: "link",
          onclick: () =>
            void run("Çöpe taşınıyor", async () => {
              await putItems(S.items.filter((i) => i.source === source).map((i) => ({ ...i, deleted: true, dateModified: now() })), [], true);
              setMessage(`${sourceName(source)} kaynakları çöp kutusuna taşındı.`, "success");
            }),
        }, "Çöpe at"),
      ),
    ),
  );
}

export function sourceName(source: string): string {
  if (source.startsWith("zotero:")) return `Çevrimiçi kütüphane (${source.slice(7)})`;
  if (source.startsWith("file:")) return `Dosya: ${source.slice(5)}`;
  return ({ doi: "DOI ile eklenenler", isbn: "ISBN ile eklenenler", manual: "Elle girilenler", belge: "Belgelerden alınanlar", dia: "DİA maddeleri", serbest: "Yapıştırılan künyeler", dipnot: "Elle yazılmış dipnotlardan", kaynakca: "Elle yazılmış kaynakçadan", sayfa: "Fotoğraf ve PDF'ten" } as Record<string, string>)[source] ?? source;
}

export async function restoreZoteroForm(): Promise<void> {
  const z = await zoteroSettings();
  if (!z) return;
  $<HTMLSelectElement>("z-mode").value = z.mode;
  $<HTMLSelectElement>("z-kind").value = z.kind;
  $<HTMLInputElement>("z-id").value = z.id;
  $<HTMLInputElement>("z-key").value = z.apiKey;
  $<HTMLSelectElement>("z-mode").dispatchEvent(new Event("change"));
}

export function wireIo(): void {
  const mode = $<HTMLSelectElement>("z-mode");
  mode.onchange = () => {
    for (const el of document.querySelectorAll<HTMLElement>(".web-only")) el.hidden = mode.value === "local";
    for (const el of document.querySelectorAll<HTMLElement>(".local-only")) el.hidden = mode.value !== "local";
  };
  $("z-push").onclick = () => void run("Gönderiliyor", pushChanges);
  $<HTMLFormElement>("zotero-form").onsubmit = (e) => {
    e.preventDefault();
    void run("Eşitleniyor", syncFromZotero);
  };
  $<HTMLInputElement>("file").onchange = () =>
    void run("İçe aktarılıyor", async () => {
      await importFiles([...($<HTMLInputElement>("file").files ?? [])]);
      $<HTMLInputElement>("file").value = "";
    });
  // Yeni kaynak: the same ways of adding, in one place.
  $<HTMLFormElement>("new-lookup-form").onsubmit = (e) => {
    e.preventDefault();
    void run("Aranıyor", () => lookup("new-lookup"));
  };
  void googleKeyValue().then((k) => ($<HTMLInputElement>("google-key").value = k));
  $<HTMLInputElement>("google-key").onchange = () =>
    void run("Kaydediliyor", async () => {
      await setSecret("googleBooksKey", $<HTMLInputElement>("google-key").value.trim());
      await setMeta("googleBooksKey", undefined);
      setMessage("Google Books anahtarı bu bilgisayarda saklandı.", "success");
    });
  $<HTMLFormElement>("new-paste-form").onsubmit = (e) => {
    e.preventDefault();
    void run("Ekleniyor", pasteRecords);
  };
  $<HTMLInputElement>("new-file").onchange = () =>
    void run("İçe aktarılıyor", async () => {
      await importFiles([...($<HTMLInputElement>("new-file").files ?? [])]);
      $<HTMLInputElement>("new-file").value = "";
    });
  $("ex-download").onclick = () =>
    void run("Hazırlanıyor", async () => {
      const x = await exportText();
      download(x.name, x.text, x.type);
      const loss = await checkLosses(x);
      setMessage(`${x.name} hazırlandı. İndirme başlamadıysa "Panoya kopyala"yı kullanın.${loss ? ` ${loss.text}` : ""}`, loss?.lost ? "warning" : "success");
    });
  $("ex-copy").onclick = () =>
    void run("Hazırlanıyor", async () => {
      const x = await exportText();
      await copyText(x.text);
      const loss = await checkLosses(x);
      setMessage(`Panoya kopyalandı.${loss ? ` ${loss.text}` : ""}`, loss?.lost ? "warning" : "success");
    });
}
