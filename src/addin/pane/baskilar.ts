/**
 * Künye ID Word yüzeyi (W3.04): arama sonucundaki bir kitabın baskıları (kütüphane + yerleşik
 * katalog) ve bu belgede tercih edilen baskı. Çekirdek (`core/baskilar.ts`, otorite) istek üzerine
 * yüklenir; tercih yoksa atıf sepeti hiçbir şey yüklemez.
 */
import type { Edition } from "../../core/baskilar.js";
import { type BookRec, bookItem } from "../../core/builtin.js";
import type { CiteRef } from "../../core/types.js";
import { type Item, creatorLine, titleOf } from "../../core/zotero.js";
import * as word from "../word.js";
import { builtinCandidates } from "./builtin.js";
import { $, S, doc, h, run, serial, setMessage, work } from "./core.js";

type Core = typeof import("../../core/baskilar.js");
let core: Core | null = null;
let loading: Promise<Core> | null = null;
function load(): Promise<Core> {
  return (loading ??= import("../../core/baskilar.js").then((m) => (core = m)));
}

export interface EditionHooks {
  /** Kaydı atıf sepetine koyar (sepet ve sonuçlar yeniden çizilir); pasajda cilt ve sayfasıyla. */
  cite(item: Item, at?: { volume?: string; locator: string }): void;
  /** Sepet yeniden çizilir. */
  redraw(): void;
}
let hooks: EditionHooks | null = null;
export function wireEditions(h: EditionHooks): void {
  hooks = h;
}

async function saveEditions(change: (e: import("../../core/baskilar.js").DocEditions) => import("../../core/baskilar.js").DocEditions): Promise<void> {
  const d = doc();
  const next = change(d.editions ?? {});
  if (Object.keys(next).length) d.editions = next;
  else delete d.editions;
  await serial(() => word.saveState(d));
}

/** Katalog kaydı kütüphanede yoksa İSNAD düzeltmeleriyle eklenir; kütüphanedeki kayıt döner. */
async function libraryItem(e: Edition): Promise<Item | null> {
  if (e.item) return e.item;
  const io = await import("./io.js");
  const [item] = await io.addParsed([bookItem(e.rec as BookRec)]);
  return item ?? null;
}

const HOW_SHORT: Record<string, string> = { iki: "iki kaynakla doğrulanmış", oclc: "WorldCat ile doğrulanmış", kutuphane: "kütüphane kataloğu kaydı", tek: "tek kaynak", ihtilaf: "kaynaklar ayrılıyor" };

function editionRow(e: Edition, key: string, c: Core, redraw: () => void, work: import("../../core/otorite/eser-kayit.js").WorkRef | null): HTMLElement {
  const preferred = doc().editions?.[key]?.item;
  const isPref = Boolean(e.item && preferred === e.item.key);
  const title = e.item ? titleOf(e.item) : (e.rec?.[2] ?? "");
  const tags = [
    c.EDITION_KIND_LABEL[e.kind],
    e.item ? "kütüphanede" : "katalogda",
    e.how ? HOW_SHORT[e.how] ?? e.how : e.item ? "katalog dışı kayıt" : "",
    e.disputed && e.how !== "ihtilaf" ? "ihtilaflı alan var" : "",
  ].filter(Boolean);
  const cite = h("button", { type: "button", class: "link ed-cite" }, "Atıfa ekle");
  cite.onclick = () =>
    void run("Ekleniyor", async () => {
      const item = await libraryItem(e);
      if (!item) return;
      hooks?.cite(item);
      setMessage(`Atıfa eklendi: ${creatorLine(item) || "—"}, ${titleOf(item)} (${e.imprint}).${e.verified ? "" : " Bu baskı katalogda doğrulanmamış; künyeyi kitabın kendisinden denetleyin."}`, e.verified || e.item ? "success" : "warning");
      redraw();
    });
  const pref = h("button", { type: "button", class: "link ed-prefer" }, isPref ? "Tercihi kaldır" : "Bu belgede bu baskıyı kullan");
  pref.onclick = () =>
    void run("Kaydediliyor", async () => {
      if (isPref) {
        await saveEditions((x) => c.clearPreferred(x, key));
        setMessage("Bu belgedeki baskı tercihi kaldırıldı. Var olan atıflar değişmedi.", "success");
      } else {
        const item = await libraryItem(e);
        if (!item) return;
        await saveEditions((x) => c.setPreferred(x, item));
        setMessage(`Bu belgede tercih edilen baskı: ${e.imprint}. Var olan atıflar değişmedi; başka bir baskı atıfa konunca uyarılırsınız.`, "success");
      }
      hooks?.redraw();
      redraw();
    });
  return h(
    "li",
    { class: `ed-row${isPref ? " ed-pref" : ""}`, "data-id": e.id },
    h("div", { class: "r-title" }, `${isPref ? "★ " : ""}${e.imprint}`),
    h("div", { class: "r-more" }, [title, e.contributors].filter(Boolean).join(" · ")),
    h("div", { class: "r-more small" }, tags.join(" · ")),
    work ? ((v) => h("div", { class: "r-more small muted ed-version" }, `Versiyon: ${v.label} · ${v.id}`))(c.editionVersion(e, work)) : null,
    e.editionId ? h("div", { class: "r-more small muted ed-ids" }, `Baskı kimliği: ${e.editionId} · Katalog no.: ${e.catalogId}`) : null,
    h("div", { class: "ed-actions" }, cite, " ", pref),
  );
}

/** "Baskılar": arama sonucundaki kitabın bilinen baskıları; yalnız istenince katalogda aranır. */
export function openEditions(item: Item): void {
  const box = $("editions");
  box.hidden = false;
  const close = h("button", { type: "button", class: "icon-btn", title: "Kapat", onclick: () => ((box.hidden = true), box.replaceChildren()) }, "✕");
  const head = h("div", { class: "b-head" }, h("strong", {}, `Baskılar: ${titleOf(item)}`), close);
  const status = h("p", { class: "muted small", role: "status" }, "Kütüphanede ve Künye kitap kataloğunda aranıyor…");
  box.replaceChildren(head, status);
  box.scrollIntoView({ block: "nearest" });
  void (async () => {
    const c = await load();
    const key = c.workKeyOfItem(item);
    if (!key) {
      status.textContent = "Bu kayıtta başlık ya da müellif olmadığı için baskıları aranamıyor.";
      return;
    }
    const q = c.editionQuery(item);
    const books = (query: string) => (query.length >= 3 ? builtinCandidates(query, 60).then((r) => r.books).catch(() => [] as BookRec[]) : Promise.resolve([] as BookRec[]));
    // Katalog araması bütün sözcükleri ister: tercüme ya da kısa başlıklı baskı için ilk sözcükle de aranır.
    let recs = await books(q);
    const first = q.split(" ")[0] ?? "";
    if (first !== q && !recs.some((r) => c.workKeyOfRec(r) === key)) recs = [...recs, ...(await books(first))];
    const draw = () => {
      if (box.hidden) return;
      const list = c.editionsFor(key, S.items, recs);
      const verified = list.filter((e) => !e.item && e.verified).length;
      const pref = doc().editions?.[key];
      status.textContent = `${list.length} baskı: ${list.filter((e) => e.item).length} kütüphanede, ${verified} katalogda doğrulanmış, ${list.length - verified - list.filter((e) => e.item).length} katalogda doğrulanmamış.${pref ? ` Bu belgede tercih edilen: ${pref.label}.` : ""}`;
      const note = h("p", { class: "muted small" }, "Başlık ve müellife göre aynı eser olabilecek baskılar; aynı eser oldukları kesinleşmiş değildir ve hiçbir kayıt birleştirilmez. Tercih yalnız bu belgede, sonraki atıflar için geçerlidir; var olan atıfların baskısı ve sayfası değişmez. Farklı başlıklı tercüme ve neşirler burada görünmeyebilir.");
      const records = h("div", { class: "ed-records" });
      const workRef = c.workRefOfItem(item);
      box.replaceChildren(head, status, note, h("ol", { class: "results ed-list" }, ...list.map((e) => editionRow(e, key, c, draw, workRef))), records);
      // Eser ilişkileri ve nispet (AC-W3.04-8): ayrı modül, panel açılınca.
      void import("./eser-iliskileri.js")
        .then((m) => m.workSection(item, draw, (it, at) => hooks?.cite(it, at)))
        .then((section) => { if (section && records.isConnected) records.replaceChildren(section); })
        .catch((e: unknown) => records.replaceChildren(h("p", { class: "warn small" }, `Eser ilişkileri okunamadı: ${e instanceof Error ? e.message : String(e)}`)));
    };
    draw();
  })();
}

/**
 * Sepetteki kayıt bu belgede tercih edilen baskıdan başkaysa uyarı ve "tercih edilene geç".
 * Tercih yoksa (çoğu belge) hiçbir modül yüklenmez.
 */
export function editionHint(ref: CiteRef, w: Item | undefined): HTMLElement | null {
  const editions = doc().editions;
  if (!w || !editions || !Object.keys(editions).length) return null;
  if (!core) {
    void load().then(() => hooks?.redraw());
    return null;
  }
  const other = core.preferredOther(editions, w);
  if (!other) return null;
  const target = work(other.item);
  const swap = target
    ? h("button", { type: "button", class: "link ed-swap", onclick: () => {
        ref.id = target.key;
        S.basketDirty = true;
        hooks?.redraw();
        setMessage(`Atıfta tercih edilen baskı kullanılacak: ${other.label}. Cilt ve sayfayı o baskıya göre denetleyin.`, "warning");
      } }, "Tercih edilen baskıya geç")
    : null;
  return h("p", { class: "issue warning small ed-hint" }, `Bu belgede bu eserin başka bir baskısı tercih edilmiş: ${other.label}. `, swap ?? h("span", { class: "muted" }, "(kayıt kütüphanede bulunamadı)"));
}

/** Denetim: belgede aynı eserin birden çok baskısına ya da tercih dışı baskıya atıf. */
export async function editionFindings(refs: readonly CiteRef[]): Promise<HTMLElement[]> {
  const c = await load();
  const found = c.mixedEditions(refs, (k) => work(k) ?? doc().items[k], doc().editions);
  return found.map((m) =>
    h(
      "li",
      { class: "ed-mixed" },
      h(
        "div",
        { class: "issue warning" },
        h("span", { class: "lvl" }, "Uyarı"),
        ` Belgede "${m.title}" eserinin birden çok baskısına atıf var (aynı eser olabilir): ${m.uses.map((u) => `${c.editionLabel(u.item)}${u.preferred ? " [tercih]" : ""}: ${u.count} atıf`).join("; ")}. Bilerek yapılmadıysa atıfları tek baskıya getirin; Künye var olan atıfları kendiliğinden değiştirmez.`,
      ),
    ),
  );
}
