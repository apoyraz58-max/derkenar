/**
 * Belge → "Belgedeki Künye verisi": what this document carries (citation
 * state, library backup, Vefeyât's per-document data), removing the backup
 * without touching citations, reviewing another library's backup before
 * anything is added, and the scope of "Düz metne çevir".
 */
import { openTaskReport } from "../../core/gorev.js";
import { creatorLine, titleOf } from "../../core/zotero.js";
import * as word from "../word.js";
import { $, S, adoptCopy, dismissCopyOffer, doc, download, h, removeLibraryCopy, run, setMessage, showView } from "./core.js";

const kb = (n: number): string => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);

interface CopyFacts {
  present: boolean;
  items: number;
  size: number;
  own: boolean;
}

async function copyFacts(): Promise<CopyFacts> {
  const xml = await word.readLibraryCopy().catch(() => null);
  if (!xml) return { present: false, items: 0, size: 0, own: false };
  const { unpackLibrary } = await import("../../core/librarycopy.js");
  const copy = unpackLibrary(xml);
  return { present: true, items: copy?.items.length ?? 0, size: xml.length, own: Boolean(copy && !S.copyOffer && copy.owner) };
}

/** Fills the list and its buttons. */
export async function renderDocData(): Promise<void> {
  const d = doc();
  const settings = word.documentSettings();
  const state = settings.find((s) => s.key === "derkenar");
  const vef = settings.filter((s) => s.key.startsWith("vefeyat."));
  const copy = await copyFacts();
  const rows: [string, string][] = [
    ["Atıf durumu", state ? `${Object.keys(d.citations).length} atıf, ${Object.keys(d.items).length} eserin künyesi (not, etiket, koleksiyon yok) · ${kb(state.size)}` : "Yok"],
    ["Kütüphane yedeği", copy.present ? `${copy.items} kaynak · ${kb(copy.size)} · ${copy.own ? "bu kütüphanenin" : "başka bir kütüphanenin ya da eski sürümün"}` : "Yok"],
    ["Vefeyât verisi", vef.length ? `${vef.map((v) => v.key.replace("vefeyat.", "")).join(", ")} · ${kb(vef.reduce((a, v) => a + v.size, 0))}` : "Yok"],
  ];
  $("doc-data-list").replaceChildren(...rows.flatMap(([k, v]) => [h("dt", {}, k), h("dd", {}, v)]));
  const actions: HTMLElement[] = [];
  let confirmRemoval = false;
  if (copy.present)
    actions.push(
      h("button", {
        type: "button",
        id: "copy-export",
        onclick: () =>
          void run("Yedek hazırlanıyor", async () => {
            const xml = await word.readLibraryCopy();
            const { unpackLibrary } = await import("../../core/librarycopy.js");
            const data = xml && unpackLibrary(xml);
            if (!data) throw new Error("Yedek okunamadı. Özgün belgeyi saklayın.");
            const { backup } = await import("../../core/exporters.js");
            download("kunye-belge-yedegi.json", backup(data.items, data.collections, { searches: data.searches, tagColors: data.tagColors }));
            setMessage("İndirdiğiniz dosyayı kontrol edin. Belgedeki yedek hâlâ duruyor.", "success");
          }),
      }, "Belgedeki yedeği indir"),
      h("button", {
        type: "button",
        id: "copy-remove",
        onclick: () =>
          void run("Yedek kaldırılıyor", async () => {
            if (!confirmRemoval) {
              confirmRemoval = true;
              $("copy-remove").textContent = "Evet, bu belgedeki tüm kütüphane yedeklerini kaldır";
              setMessage("Özgün belgeyi ve yedeği ayrı kaydettiğinizden emin olun. Atıflar korunur.", "warning");
              return;
            }
            const n = await removeLibraryCopy();
            await renderDocData();
            setMessage(n ? "Kütüphane yedeği belgeden kaldırıldı. Atıflar çalışmaya devam eder: atıf yapılan eserlerin künyesi atıf durumunda duruyor." : "Belgede kütüphane yedeği yoktu.", "success");
          }),
      }, "Kütüphane yedeğini belgeden kaldır"),
    );
  if (S.copyOffer) actions.push(h("button", { type: "button", id: "copy-review-open", onclick: () => renderCopyReview() }, "Yedekteki kaynakları göster"));
  $("doc-data-actions").replaceChildren(...actions);
  renderUnlinkScope(Boolean(state), copy.present, vef.length > 0);
}

/** Another library's backup: listed with check boxes; only ticked records are added. */
export function renderCopyReview(): void {
  const offer = S.copyOffer;
  const box = $("copy-review");
  if (!offer) {
    box.replaceChildren();
    return;
  }
  const have = new Set(S.items.map((i) => i.key));
  const fresh = offer.copy.items.filter((i) => !i.deleted && !have.has(i.key));
  const ticked = new Set(fresh.map((i) => i.key));
  const rows = fresh.slice(0, 500).map((it) =>
    h("li", {}, h("label", { class: "inline" }, h("input", { type: "checkbox", checked: true, onchange: (e: Event) => ((e.target as HTMLInputElement).checked ? ticked.add(it.key) : ticked.delete(it.key)) }), ` ${creatorLine(it) || "—"}, ${titleOf(it)}`)),
  );
  box.replaceChildren(
    h("p", { class: "small" }, fresh.length ? `Kütüphanenizde olmayan ${fresh.length} kaynak${fresh.length > 500 ? " (ilk 500'ü listelendi; ekle düğmesi hepsini değil, işaretlileri ekler)" : ""}. Kütüphanenizdeki kayıtların üzerine yazılmaz; eklemeden önce geri yükleme noktası alınır.` : "Yedekteki kaynakların hepsi kütüphanenizde var."),
    h("ul", { class: "plain-list", id: "copy-review-list" }, ...rows),
    ...(fresh.length
      ? [
          h("button", {
            type: "button",
            id: "copy-adopt",
            class: "primary",
            onclick: () =>
              void run("Kütüphaneye ekleniyor", async () => {
                const n = await adoptCopy(new Set([...ticked].filter((k) => rows.length === fresh.length || fresh.slice(0, 500).some((i) => i.key === k))));
                dismissCopyOffer();
                box.replaceChildren();
                await renderDocData();
                setMessage(`${n} kaynak kütüphanenize eklendi.`, "success");
              }),
          }, "İşaretlileri kütüphaneme ekle"),
        ]
      : []),
  );
}

function renderUnlinkScope(state: boolean, copy: boolean, vefeyat: boolean): void {
  const n = Object.keys(doc().citations).length;
  const items = [
    `${n} atıf, kaynakça ve kısaltmalar listesi düz metne döner; metin aynen kalır. Word'de Geri Al ile dönülebilir (kaydetmeden önce).`,
    state ? "İşaretliyse: atıf durumu (eser künyeleri) belge ayarından silinir; Künye bu belgede atıfları bir daha tanıyamaz." : "Belge ayarında atıf durumu yok.",
    copy ? "İşaretliyse: belgedeki kütüphane yedeği silinir." : "Belgede kütüphane yedeği yok.",
    vefeyat ? "Vefeyât verisi yalnız ikinci kutu işaretliyse silinir; Vefeyât'ın tarih alanları için Vefeyât sekmesinde Teslim öncesi temizle." : "Vefeyât verisi yok.",
    "Kütüphaneniz (bu bilgisayardaki) hiçbir durumda değişmez.",
  ];
  const tasks = openTaskReport(doc().tasks);
  if (tasks) items.unshift(`Teslimden önce: ${tasks} Atıf durumu silinirse görevler de silinir (Belge → Kaynaklandırma görevleri).`);
  $("unlink-scope").replaceChildren(...items.map((t) => h("li", {}, t)));
}

/** After "Düz metne çevir": removes what the user ticked; returns what was removed, for the message. */
export async function cleanupAfterUnlink(): Promise<string[]> {
  const removed: string[] = [];
  const keys: string[] = [];
  if ($<HTMLInputElement>("unlink-data").checked) {
    if (await removeLibraryCopy().catch(() => 0)) removed.push("kütüphane yedeği");
    keys.push("derkenar", "Office.AutoShowTaskpaneWithDocument");
    removed.push("atıf durumu");
  }
  if ($<HTMLInputElement>("unlink-vefeyat").checked) {
    const vef = word.documentSettings().filter((s) => s.key.startsWith("vefeyat.")).map((s) => s.key);
    keys.push(...vef);
    if (vef.length) removed.push("Vefeyât verisi");
  }
  if (keys.length) await word.removeSettings(keys);
  return removed;
}

export function wireDocData(): void {
  $("copy-offer-show")?.addEventListener("click", () => {
    showView("belge");
    void renderDocData().then(renderCopyReview);
    $("doc-data").scrollIntoView();
  });
  $("copy-offer-close")?.addEventListener("click", dismissCopyOffer);
}
