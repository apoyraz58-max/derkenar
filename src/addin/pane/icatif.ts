/**
 * Akıllı iç atıflar (W2.04) on the Belge tab: cross-reference fields to headings, captions and
 * footnotes (hidden bookmarks + REF / PAGEREF / NOTEREF), updating and checking them, and a scan
 * for references written by hand. What this Word cannot do is said, not pretended.
 */
import { findHandRefs } from "../../core/icatif.js";
import { fold } from "../../core/search.js";
import { type RefForm, type Target, type TargetKind, crossRefs, goToTarget, insertCrossRef, listTargets, selectCrossRef, selectText, supports, textsByPlace } from "../yapi.js";
import { $, h, run, serial, setMessage, showView } from "./core.js";

let targets: Target[] = [];

function status(text: string): void {
  $("xref-status").textContent = text;
}

function drawTargets(): void {
  const q = fold($<HTMLInputElement>("xref-q").value.trim());
  const shown = targets.filter((t) => !q || fold(t.text).includes(q)).slice(0, 200);
  // The row goes to the target (the document is not changed); "Gönderme koy" writes the reference at the cursor.
  $("xref-list").replaceChildren(...shown.map((t) => h("li", { class: "xref-row" },
    h("button", { type: "button", class: "link xref-go", title: "Belgede bu hedefe gider; belge değişmez", onclick: () => void run("Hedefe gidiliyor", () => serial(() => goToTarget(t))) },
      `${t.kind === "footnote" ? `${t.index + 1}. dipnot: ` : t.level ? `${"  ".repeat(t.level - 1)}` : ""}${t.text.slice(0, 120)}`),
    " ",
    h("button", { type: "button", class: "link xref-put", title: "İmlecin olduğu yere bu hedefe gönderme koyar (Word alanı)", onclick: () => void run("Gönderme ekleniyor", () => insert(t)) }, "Gönderme koy"))));
  if (!shown.length) $("xref-list").append(h("li", { class: "muted small" }, targets.length ? "Aramaya uyan hedef yok." : "Hedef bulunamadı."));
}

async function showTargets(): Promise<void> {
  const kind = $<HTMLSelectElement>("xref-kind").value as TargetKind;
  targets = await serial(() => listTargets(kind));
  $("xref-q").hidden = false;
  status(targets.length ? `${targets.length} hedef. Metne basınca belgede oraya gidilir; “Gönderme koy” imlecin olduğu yere gönderme yazar (önce imleci göndermenin yazılacağı yere koyun).` : kind === "heading" ? "Belgede Başlık 1–9 biçemli paragraf yok. Bölüm başlıklarına Word'ün başlık biçemini verin." : kind === "caption" ? "Belgede Resim Yazısı (Caption) biçemli tablo/şekil yazısı yok. Word'de Başvurular → Resim Yazısı Ekle ile ekleyin." : "Belgede dipnot yok.");
  drawTargets();
}

async function insert(t: Target): Promise<void> {
  const form = $<HTMLSelectElement>("xref-form").value as RefForm;
  if (form === "note" && t.kind !== "footnote") return setMessage("Dipnot numarası yalnız dipnot hedefinde kullanılır; başka bir yazılış seçin.", "info");
  const result = await serial(() => insertCrossRef(t, form));
  setMessage(`Gönderme eklendi: “${result.trim().slice(0, 80)}”. Word alanıdır; sayfa ve numaralar değişince Güncelle ve doğrula'ya basın.`, "success");
}

async function update(change: boolean): Promise<void> {
  const list = await serial(() => crossRefs(change));
  const bad = list.filter((x) => x.broken);
  $("xref-q").hidden = true;
  $("xref-list").replaceChildren(...list.map((x) => h("li", { class: `xref-row${x.broken ? " bad" : ""}` },
    h("button", { type: "button", class: "link", onclick: () => void run("Gönderme seçiliyor", async () => {
      if (!(await serial(() => selectCrossRef(x.at, x.code)))) setMessage("Belge değişmiş; listeyi yeniden okuyun.", "warning");
    }) }, `${x.inNote ? `${x.inNote}. dipnotta` : "Metinde"} · ${x.kind === "PageRef" ? "sayfa" : x.kind === "NoteRef" ? "dipnot no." : "metin"} → “${x.result.trim().slice(0, 60)}”`),
    x.broken ? ` — ${x.broken}` : "", x.kunye ? "" : h("span", { class: "muted small" }, " (Word'ün kendi göndermesi)"))));
  status(list.length ? `${list.length} gönderme ${change ? "güncellendi" : "okundu"}; ${bad.length ? `${bad.length} tanesi bozuk (hedef silinmiş ya da Word hata veriyor).` : "hepsinin hedefi yerinde."}` : "Belgede çapraz başvuru alanı yok.");
  if (bad.length) setMessage(`${bad.length} iç gönderme bozuk; listede kırmızıyla gösterildi.`, "warning");
}

async function handScan(): Promise<void> {
  const texts = await serial(() => textsByPlace());
  const found = findHandRefs(texts);
  $("xref-q").hidden = true;
  const rank = { error: 0, warning: 1, info: 2 };
  found.sort((a, b) => rank[a.level] - rank[b.level]);
  $("xref-list").replaceChildren(...found.slice(0, 300).map((x) => h("li", { class: `xref-row${x.level === "error" ? " bad" : ""}` },
    h("button", { type: "button", class: "link", onclick: () => void run("Seçiliyor", async () => {
      if (!(await serial(() => selectText(x.text, x.note)))) setMessage("Metin bulunamadı; belge değişmiş olabilir.", "warning");
    }) }, `${x.note ? `${x.note}. dipnot` : "Metin"}: “${x.text}”`), ` — ${x.message}`)));
  status(found.length ? `${found.length} elle yazılmış gönderme bulundu (${found.filter((x) => x.level === "error").length} kesin hatalı). Belgede bir şey değişmedi.` : "Elle yazılmış gönderme bulunmadı.");
}

/** Künye Komut ">ic-gonderme". */
export function openCrossRefs(): void {
  showView("belge");
  const box = $<HTMLDetailsElement>("xref-box");
  box.open = true;
  box.scrollIntoView({ block: "start" });
  $("xref-kind").focus();
  if (!supports("1.5")) status("Bu Word sürümü alan ekleyemiyor (WordApi 1.5 gerekli). Göndermeleri Word'ün Başvurular → Çapraz Başvuru komutuyla ekleyin; Künye onları da doğrular.");
}

/** Künye Komut ">ic-guncelle" and "!ic": update (when Word can) and check. */
export async function updateCrossRefs(): Promise<void> {
  openCrossRefs();
  await update(supports("1.5"));
}

export function wireCrossRefs(): void {
  $("xref-targets-btn").onclick = () => void run("Hedefler okunuyor", showTargets);
  $("xref-update").onclick = () => void run("Göndermeler güncelleniyor", () => update(supports("1.5")));
  $("xref-hand").onclick = () => void run("Taranıyor", handScan);
  $("xref-q").oninput = drawTargets;
  $("xref-kind").onchange = () => {
    targets = [];
    $("xref-list").replaceChildren();
    $("xref-q").hidden = true;
    const kind = $<HTMLSelectElement>("xref-kind").value;
    $<HTMLSelectElement>("xref-form").value = kind === "footnote" ? "note" : "text";
  };
}
