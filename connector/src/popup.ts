/**
 * Künye Connector penceresi. Kullanıcı düğmeye bastığında açık sayfanın üstverisini okur
 * (activeTab), künyeyi gösterir, kullanıcı düzeltir ve onaylarsa kaydeder: Künye Masaüstü
 * açık ve eşleştirilmişse ona, değilse dosya ya da pano olarak. Hiçbir şey kendiliğinden
 * kaydedilmez; takip, analitik ya da masaüstü dışında bir sunucuya istek yoktur.
 */
import { backup, cslJson } from "../../src/core/exporters.js";
import { type Candidate, extractCandidates } from "../../src/core/sayfa-kunye.js";
import type { Creator, Item } from "../../src/core/zotero.js";
import { type Link, discover, pair, post } from "./kopru.js";
import { collectSnapshot } from "./sayfa.js";

const $ = (id: string) => document.getElementById(id)!;
function h(tag: string, attrs: Record<string, unknown> = {}, ...kids: (Node | string | null | false | undefined)[]): HTMLElement {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k.startsWith("on") && typeof v === "function") el.addEventListener(k.slice(2), v as EventListener);
    else if (v === true) el.setAttribute(k, "");
    else if (v !== false && v !== undefined && v !== null) el.setAttribute(k, String(v));
  }
  for (const c of kids) if (c) el.append(c);
  return el;
}
const note = (text: string, kind: "ok" | "warn" | "err" | "" = "") => h("p", { class: `note ${kind}` }, text);

const HOST = { origins: ["http://127.0.0.1/*"] };
const LABELS: [string, string][] = [
  ["title", "Başlık"], ["publicationTitle", "Dergi"], ["bookTitle", "Kitap"], ["encyclopediaTitle", "Ansiklopedi"], ["university", "Üniversite"],
  ["publisher", "Yayınevi"], ["place", "Yer"], ["date", "Tarih"], ["volume", "Cilt"], ["issue", "Sayı"], ["pages", "Sayfa"], ["edition", "Baskı"],
  ["DOI", "DOI"], ["ISBN", "ISBN"], ["ISSN", "ISSN"], ["language", "Dil"],
];
const TYPES: [string, string][] = [["journalArticle", "Makale"], ["book", "Kitap"], ["bookSection", "Kitap bölümü"], ["thesis", "Tez"], ["encyclopediaArticle", "Ansiklopedi maddesi"], ["conferencePaper", "Bildiri"], ["webpage", "Web sayfası"]];

let link: Link | null = null;

async function loadLink(): Promise<Link | null> {
  const s = await chrome.storage.local.get("link");
  return (s.link as Link | undefined) ?? null;
}

const creatorsText = (cs: readonly Creator[]) => cs.filter((c) => c.creatorType === "author").map((c) => c.name ?? [c.lastName, c.firstName].filter(Boolean).join(", ")).join("; ");
function creatorsFrom(text: string, old: readonly Creator[]): Creator[] {
  const others = old.filter((c) => c.creatorType !== "author");
  const authors = text.split(";").map((x) => x.trim()).filter(Boolean).map((n): Creator => {
    const [last, first] = n.split(",").map((x) => x.trim());
    return first ? { creatorType: "author", lastName: last!, firstName: first } : { creatorType: "author", name: last! };
  });
  return [...authors, ...others];
}

function download(name: string, text: string, type: string) {
  const a = h("a", { href: URL.createObjectURL(new Blob([text], { type })), download: name }) as HTMLAnchorElement;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

/** Düzenleme formu; `read()` güncel künyeyi verir. */
function editor(item: Item, ev: Record<string, string>) {
  const type = h("select", { id: "f-tur", "aria-label": "Tür" }, ...TYPES.map(([v, t]) => h("option", { value: v, ...(v === item.itemType ? { selected: true } : {}) }, t))) as HTMLSelectElement;
  const authors = h("textarea", { id: "f-yazar", "aria-label": "Yazarlar" }) as HTMLTextAreaElement;
  authors.value = creatorsText(item.creators);
  const inputs = new Map<string, HTMLInputElement>();
  const rows = LABELS.filter(([k]) => item.fields[k] !== undefined || ["title", "date"].includes(k)).map(([k, label]) => {
    const i = h("input", { type: "text", id: `f-${k}`, "aria-label": label }) as HTMLInputElement;
    i.value = item.fields[k] ?? "";
    inputs.set(k, i);
    return h("label", {}, h("span", {}, label), h("div", {}, i, ev[k] ? h("div", { class: "ev" }, `kaynak: ${ev[k]}`) : null));
  });
  const box = h("div", {}, h("label", {}, h("span", {}, "Tür"), type), h("label", {}, h("span", {}, "Yazarlar"), h("div", {}, authors, h("div", { class: "ev" }, "Soyadı, Adı; Soyadı, Adı"))), ...rows);
  const read = (): Item => {
    const fields = { ...item.fields };
    for (const [k, i] of inputs) {
      const v = i.value.trim();
      if (v) fields[k] = v;
      else delete fields[k];
    }
    return { ...item, itemType: type.value, fields, creators: creatorsFrom(authors.value, item.creators) };
  };
  return { box, read };
}

async function render(cands: Candidate[]) {
  const main = $("icerik");
  if (!cands.length) {
    main.replaceChildren(note("Bu sayfada künye bilgisi (citation, Dublin Core, JSON-LD, COinS) bulunamadı. Künye uydurulmaz: makalenin ya da kitabın kendi sayfasında yeniden deneyin.", "warn"));
    return;
  }
  let cur = 0;
  const pick = cands.length > 1 ? h("select", { "aria-label": "Sayfadaki kayıtlar" }, ...cands.map((c, i) => h("option", { value: i }, c.item.fields.title?.slice(0, 80) ?? `Kayıt ${i + 1}`))) as HTMLSelectElement : null;
  const slot = h("div");
  const check = h("div", { "aria-live": "polite" });
  let ed = editor(cands[0]!.item, cands[0]!.evidence);
  let chosenCatalog: Item | null = null;
  const pdf = h("input", { type: "checkbox", id: "pdf" }) as HTMLInputElement;
  const pdfRow = h("label", { class: "choice" }, pdf, h("span", {}, "Sayfanın bildirdiği PDF'yi de kaydet (yalnız erişiminiz olan açık dosya)"));

  const show = async () => {
    const c = cands[cur]!;
    ed = editor(c.item, c.evidence);
    chosenCatalog = null;
    slot.replaceChildren(c.confidence === "dusuk" ? note(c.diaSlug ? "DİA maddesi: künye Künye'nin DİA kataloğundan alınacak." : "Sayfada yalnız başlık var: künyeyi kaydetmeden önce tamamlayın.", "warn") : "", ed.box);
    pdfRow.hidden = !c.pdfUrl;
    pdf.checked = false;
    check.replaceChildren();
    if (!link) return;
    try {
      const r = await post<{ existing?: { key: string; title: string }; suggestions: { from: string; item: Item }[] }>(link, "/connector/denetle", { item: ed.read(), ...(c.doi ? { doi: c.doi } : {}) }, 8000);
      if (r.existing) check.append(note(`Bu kaynak kütüphanenizde zaten var: “${r.existing.title}”. Kaydederseniz yeni kayıt açılmaz.`, "ok"));
      if (r.suggestions.length) {
        const opts = [h("label", { class: "choice" }, h("input", { type: "radio", name: "kaynak", value: "-1", ...(c.diaSlug ? {} : { checked: true }), onchange: () => { chosenCatalog = null; } }), h("span", {}, "Sayfadaki künye"))];
        r.suggestions.forEach((s, i) => opts.push(h("label", { class: "choice" }, h("input", { type: "radio", name: "kaynak", value: String(i), ...(c.diaSlug && i === 0 ? { checked: true } : {}), onchange: () => { chosenCatalog = s.item; } }),
          h("span", {}, `Künye kataloğu (${s.from === "dia" ? "DİA" : s.from}): ${s.item.fields.title ?? ""}${s.item.fields.date ? `, ${s.item.fields.date}` : ""}`))));
        if (c.diaSlug) chosenCatalog = r.suggestions[0]!.item;
        check.append(h("div", {}, h("p", { class: "small" }, "Künye kataloğunda doğrulanmış künyesi var:"), ...opts));
      } else if (c.diaSlug) check.append(note("Bu madde Künye'nin DİA kataloğunda bulunamadı; sayfa başlığı yalnız taslaktır.", "warn"));
    } catch (e) {
      check.append(note((e as Error).message, "err"));
      if ((e as { unpaired?: boolean }).unpaired) {
        link = null;
        await chrome.storage.local.remove("link");
        footer();
      }
    }
  };
  pick?.addEventListener("change", () => { cur = Number(pick.value); void show(); });

  const save = h("button", { class: "primary", id: "kaydet" }, "Künye'ye kaydet") as HTMLButtonElement;
  save.addEventListener("click", async () => {
    if (!link) return;
    save.disabled = true;
    const item = chosenCatalog ?? ed.read();
    if (!item.fields.title) {
      check.replaceChildren(note("Başlık boş olamaz.", "err"));
      save.disabled = false;
      return;
    }
    try {
      const r = await post<{ key: string; created: boolean; title: string; pdf?: string; pdfHata?: string }>(link, "/connector/kaydet", { item, ...(pdf.checked && cands[cur]!.pdfUrl ? { pdfUrl: cands[cur]!.pdfUrl } : {}) }, 180_000);
      check.replaceChildren(note(r.created ? `Kaydedildi: “${r.title}”.` : `Kütüphanede zaten vardı: “${r.title}” (yeni kayıt açılmadı).`, "ok"), r.pdf === "kaydedilmedi" ? note(`PDF kaydedilmedi: ${r.pdfHata ?? ""}`, "warn") : r.pdf ? note("PDF eklendi.", "ok") : "");
    } catch (e) {
      check.replaceChildren(note((e as Error).message, "err"));
    } finally {
      save.disabled = false;
    }
  });
  const file = h("button", { id: "dosya", title: "Word'deki Künye ya da Künye Masaüstü içe aktarır" }, "Dosya olarak indir");
  file.addEventListener("click", () => download(`kunye-${Date.now()}.json`, backup([chosenCatalog ?? ed.read()], []), "application/json"));
  const copy = h("button", { id: "kopyala", title: "CSL JSON" }, "Panoya kopyala");
  copy.addEventListener("click", () => void navigator.clipboard.writeText(cslJson([chosenCatalog ?? ed.read()])).then(() => check.replaceChildren(note("CSL JSON panoya kopyalandı.", "ok"))));
  main.replaceChildren(...(pick ? [pick] : []), slot, pdfRow, check, h("div", { class: "actions" }, ...(link ? [save] : []), file, copy));
  await show();
}

function footer() {
  const f = $("alt");
  $("durum").textContent = link ? "Masaüstüne bağlı" : "Masaüstüne bağlı değil";
  if (link) {
    f.replaceChildren(h("button", { class: "small", onclick: async () => { await chrome.storage.local.remove("link"); link = null; location.reload(); } }, "Bağlantıyı unut"));
    return;
  }
  const code = h("input", { type: "text", id: "kod", placeholder: "Masaüstündeki kod", maxlength: "8", "aria-label": "Eşleştirme kodu" }) as HTMLInputElement;
  const msg = h("span", { class: "small muted", "aria-live": "polite" });
  const go = h("button", { id: "esles" }, "Masaüstüne bağlan");
  go.addEventListener("click", async () => {
    try {
      // 127.0.0.1 izni yalnız burada ve kullanıcı tıklayınca istenir.
      if (!(await chrome.permissions.contains(HOST)) && !(await chrome.permissions.request(HOST))) return void (msg.textContent = "İzin verilmedi.");
      const base = await discover();
      if (!base) return void (msg.textContent = "Künye Masaüstü bulunamadı: uygulamayı açın, Eşitleme sekmesinde Connector bağlantısını açın.");
      link = await pair(base, code.value);
      await chrome.storage.local.set({ link });
      location.reload();
    } catch (e) {
      msg.textContent = (e as Error).message;
    }
  });
  f.replaceChildren(code, go, msg);
}

async function start() {
  link = (await chrome.permissions.contains(HOST)) ? await loadLink() : null;
  footer();
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id || !/^https?:/.test(tab.url ?? "")) {
    $("icerik").replaceChildren(note("Yalnız web sayfalarında çalışır.", "warn"));
    return;
  }
  try {
    const [res] = await chrome.scripting.executeScript({ target: { tabId: tab.id }, func: collectSnapshot });
    await render(extractCandidates(res!.result as ReturnType<typeof collectSnapshot>));
  } catch (e) {
    $("icerik").replaceChildren(note(`Sayfa okunamadı: ${(e as Error).message}`, "err"));
  }
}

void start();
