import { type ArticleLink, itemOpenLink } from "../../../../src/core/builtin.js";
import type { Item } from "../../../../src/core/zotero.js";
import { call, notify } from "./api.js";
import { h } from "./dom.js";

export function openLocal(itemKey: string, att: string) {
  document.dispatchEvent(new CustomEvent("kunye:pdf", { detail: { itemKey, att } }));
}

function external(link: ArticleLink, local = false) {
  return h("button", {
    class: "btn small", title: `${link.title} · Tarayıcıda aç · ${link.url}`,
    onclick: () => call("openLink", link.url).catch((e: Error) => notify(e.message, "error")),
  }, link.pdf ? (local ? "Web PDF" : "PDF aç") : "Kaynağı aç");
}

/** Katalogda ekleme yapmadan, kütüphanede kayıt değiştirmeden erişim. */
function webLink(item: Item): ArticleLink | null {
  const link = itemOpenLink(item);
  const url = item.fields.url?.trim();
  if (!link?.pdf && url && /^https?:\/\//i.test(url) && /\.pdf(?:[?#]|$)|\/download\/article-file\//i.test(url)) {
    return { title: "Tam metin", url, pdf: true };
  }
  return link;
}

export function webButton(item: Item) {
  const link = webLink(item);
  return link ? external(link) : null;
}

export function accessButtons(item: Item) {
  if (item.deleted) return null;
  const files = (item.attachments ?? []).filter((a) => a.kind === "file" &&
    (a.contentType === "application/pdf" || /\.pdf$/i.test(a.fileName ?? "")));
  const box = h("div", { class: "row-actions pdf-access" });
  if (files.length) {
    const pick = files.length > 1 ? h("select", { "aria-label": "PDF dosyası" },
      ...files.map((a) => h("option", { value: a.key }, a.title || a.fileName || "PDF"))) : null;
    if (pick) box.append(pick);
    box.append(h("button", { class: "btn small primary", title: "Künye okuyucusunda aç",
      onclick: () => openLocal(item.key, pick?.value ?? files[0]!.key) }, "PDF aç"));
  }
  const web = webLink(item);
  if (web) box.append(external(web, !!files.length));
  if (item.itemType === "journalArticle" && !web?.pdf) {
    const find = h("button", { class: "btn small", title: "Yerleşik makale kataloğunda ara", onclick: async () => {
      find.disabled = true;
      find.textContent = "Aranıyor…";
      try {
        const link = await call<ArticleLink | null>("articlePdf", item.key);
        if (!find.isConnected) return;
        if (link) find.replaceWith(external(link, !!files.length));
        else notify("Eşleşen PDF bulunamadı. Yerleşik katalogdaki çevrimiçi arama ayarını kontrol edebilirsiniz.", "info");
      } catch (err) {
        if (find.isConnected) notify((err as Error).message, "error");
      } finally {
        find.disabled = false;
        find.textContent = "PDF bul";
      }
    } }, "PDF bul");
    box.append(find);
  }
  return box.childElementCount ? box : null;
}
