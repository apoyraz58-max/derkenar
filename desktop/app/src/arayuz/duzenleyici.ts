import { editionIdentity } from "./kimlik.js";
/**
 * Sağ bölme: seçili kaynağın ayrıntıları, düzenlenmesi, notları, ekleri, koleksiyon ve etiketleri
 * ve atıf/kaynakça önizlemesi. Her değişiklik alan bırakılınca kaydedilir (veri işçisinde).
 */
import { cleanNoteHtml } from "../../../../src/addin/pane/notehtml.js";
import { type Collection, type Creator, type Item, changeItemType, creatorTypeLabel, creatorTypesOf, fieldLabel, fieldsOf, itemTypeLabel, itemTypes, newKey, noteText, textToNoteHtml } from "../../../../src/core/zotero.js";
import { accessButtons, openLocal } from "./pdf-erisim.js";
import { call, notify } from "./api.js";
import { clear, h } from "./dom.js";

export interface EditorContext {
  collections(): Collection[];
  onSaved(it: Item): void;
}

/** Güvenli biçimli metin: citeproc ve not HTML'i temizleyiciden geçirilip ayrıştırılarak eklenir. */
function rich(html: string, cls = ""): HTMLElement {
  const el = h("div", { class: `rich ${cls}` });
  const doc = new DOMParser().parseFromString(`<!doctype html><body>${cleanNoteHtml(html)}`, "text/html");
  el.append(...[...doc.body.childNodes].map((n) => document.importNode(n, true)));
  return el;
}

export class Editor {
  readonly el = h("div", { class: "editor", "aria-live": "polite" });
  private item: Item | null = null;
  private saving: Promise<unknown> = Promise.resolve();

  constructor(private readonly ctx: EditorContext) {
    this.empty("Bir kaynak seçin.");
  }

  get current(): Item | null {
    return this.item;
  }

  empty(text: string, ...extra: Node[]) {
    this.item = null;
    clear(this.el, h("div", { class: "empty" }, h("p", {}, text), ...extra));
  }

  async show(key: string) {
    const it = (await call<Item | null>("get", key)) ?? null;
    if (!it) return this.empty("Kaynak bulunamadı.");
    this.item = it;
    this.render();
  }

  /** Bir değişikliği uygular ve kaydeder; işçinin döndürdüğü kayıt yeni hâl olur. */
  private commit(change: (it: Item) => Item, rerender = false) {
    if (!this.item) return;
    const next = change(structuredClone(this.item));
    this.item = next;
    this.saving = this.saving.then(async () => {
      try {
        const saved = await call<Item>("save", next);
        if (this.item?.key === saved.key) this.item = saved;
        this.ctx.onSaved(saved);
        if (!rerender && this.item === saved) {
          const access = this.el.querySelector<HTMLElement>(".ed-access");
          if (access) clear(access, editionIdentity(saved), accessButtons(saved));
        }
        if (rerender) this.render();
      } catch (err) {
        notify((err as Error).message, "error");
      }
    });
  }

  private render() {
    const it = this.item;
    if (!it) return;
    const types = itemTypes().filter((t) => t !== "attachment").sort((a, b) => itemTypeLabel(a).localeCompare(itemTypeLabel(b), "tr"));
    const typeSel = h("select", { "aria-label": "Kaynak türü", onchange: (e: Event) => this.commit((x) => changeItemType(x, (e.target as HTMLSelectElement).value), true) },
      ...types.map((t) => h("option", { value: t, selected: t === it.itemType }, itemTypeLabel(t))));
    const sections: HTMLElement[] = [];

    const access = h("div", { class: "ed-access" }, editionIdentity(it), accessButtons(it));
    // Alanlar
    const fields = fieldsOf(it.itemType);
    const extraFields = Object.keys(it.fields).filter((f) => !fields.includes(f) && it.fields[f]);
    sections.push(
      h("section", { class: "ed-sec" },
        h("div", { class: "ed-type" }, typeSel, it.deleted ? h("span", { class: "badge warn" }, "Çöpte") : null),
        access,
        h("div", { class: "fields" },
          ...[...fields, ...extraFields].map((f) => {
            const long = f === "title" || f === "abstractNote" || f === "extra";
            const input = long
              ? h("textarea", { rows: f === "title" ? "2" : "3", "aria-label": fieldLabel(f) })
              : h("input", { type: "text", "aria-label": fieldLabel(f) });
            input.value = it.fields[f] ?? "";
            input.addEventListener("change", () => this.commit((x) => {
              const v = input.value.trim();
              if (v) x.fields[f] = v;
              else delete x.fields[f];
              return x;
            }));
            return h("label", { class: `field f-${f}` }, h("span", {}, fieldLabel(f)), input);
          }),
        ),
      ),
    );

    // Yazarlar ve katkıda bulunanlar
    const ctypes = creatorTypesOf(it.itemType);
    const creatorRow = (c: Creator, i: number) => {
      const sel = h("select", { "aria-label": "Rol", onchange: (e: Event) => this.commit((x) => { x.creators[i]!.creatorType = (e.target as HTMLSelectElement).value; return x; }) },
        ...ctypes.map((t) => h("option", { value: t, selected: t === c.creatorType }, creatorTypeLabel(t))));
      const single = c.name !== undefined && !c.lastName;
      const last = h("input", { type: "text", placeholder: single ? "Ad (tek alan)" : "Soyadı", value: single ? c.name : c.lastName ?? "", "aria-label": single ? "Ad" : "Soyadı" });
      const first = h("input", { type: "text", placeholder: "Adı", value: c.firstName ?? "", hidden: single, "aria-label": "Adı" });
      const save = () => this.commit((x) => {
        const cr: Creator = { creatorType: x.creators[i]!.creatorType };
        if (single) cr.name = last.value.trim();
        else {
          cr.lastName = last.value.trim();
          if (first.value.trim()) cr.firstName = first.value.trim();
        }
        x.creators[i] = cr;
        return x;
      });
      last.addEventListener("change", save);
      first.addEventListener("change", save);
      return h("div", { class: "creator" }, sel, last, first,
        h("button", { class: "icon-btn", title: single ? "İki alana böl" : "Tek alana birleştir", onclick: () => this.commit((x) => {
          const cr = x.creators[i]!;
          x.creators[i] = single ? { creatorType: cr.creatorType, lastName: cr.name ?? "" } : { creatorType: cr.creatorType, name: [cr.firstName, cr.lastName].filter(Boolean).join(" ") };
          return x;
        }, true) }, "⇄"),
        h("button", { class: "icon-btn", title: "Kaldır", onclick: () => this.commit((x) => { x.creators.splice(i, 1); return x; }, true) }, "−"));
    };
    sections.push(h("section", { class: "ed-sec" }, h("h3", {}, "Yazarlar ve katkıda bulunanlar"),
      ...it.creators.map(creatorRow),
      h("button", { class: "link-btn", onclick: () => this.commit((x) => { x.creators.push({ creatorType: ctypes[0] ?? "author", lastName: "", firstName: "" }); return x; }, true) }, "+ Kişi ekle")));

    // Koleksiyonlar ve etiketler
    const colls = this.ctx.collections();
    const collName = new Map(colls.map((c) => [c.key, c.name]));
    const addColl = h("select", { "aria-label": "Koleksiyona ekle", onchange: (e: Event) => {
      const v = (e.target as HTMLSelectElement).value;
      if (v) this.commit((x) => { if (!x.collections.includes(v)) x.collections.push(v); return x; }, true);
    } }, h("option", { value: "" }, "+ Koleksiyona ekle…"), ...colls.filter((c) => !it.collections.includes(c.key)).map((c) => h("option", { value: c.key }, c.name)));
    const tagInput = h("input", { type: "text", placeholder: "+ Etiket ekle", "aria-label": "Etiket ekle" });
    tagInput.addEventListener("keydown", (e) => {
      if (e.key !== "Enter") return;
      const t = tagInput.value.trim();
      if (t) this.commit((x) => { if (!x.tags.some((y) => y.tag === t)) x.tags.push({ tag: t }); return x; }, true);
    });
    sections.push(h("section", { class: "ed-sec" }, h("h3", {}, "Koleksiyonlar"),
      h("div", { class: "chips" }, ...it.collections.map((k) => h("span", { class: "chip" }, collName.get(k) ?? "(silinmiş koleksiyon)", h("button", { title: "Çıkar", onclick: () => this.commit((x) => { x.collections = x.collections.filter((c) => c !== k); return x; }, true) }, "×"))), addColl),
      h("h3", {}, "Etiketler"),
      h("div", { class: "chips" }, ...it.tags.map((t) => h("span", { class: `chip${t.type === 1 ? " auto" : ""}` }, t.tag, h("button", { title: "Kaldır", onclick: () => this.commit((x) => { x.tags = x.tags.filter((y) => y.tag !== t.tag); return x; }, true) }, "×"))), tagInput)));

    // Notlar
    const noteEl = (n: Item["notes"][number], i: number) => {
      const box = h("div", { class: "note" }, rich(n.note));
      box.append(h("div", { class: "note-actions" },
        h("button", { class: "link-btn", onclick: () => {
          const ta = h("textarea", { rows: "6", "aria-label": "Not" });
          ta.value = noteText(n.note);
          clear(box, ta, h("div", { class: "note-actions" },
            h("button", { class: "btn small primary", onclick: () => this.commit((x) => { x.notes[i] = { ...x.notes[i]!, note: textToNoteHtml(ta.value), dateModified: new Date().toISOString() }; return x; }, true) }, "Kaydet"),
            h("button", { class: "btn small", onclick: () => this.render() }, "Vazgeç")));
          ta.focus();
        } }, "Düzenle"),
        h("button", { class: "link-btn danger", onclick: () => this.commit((x) => { x.notes.splice(i, 1); return x; }, true) }, "Sil")));
      return box;
    };
    sections.push(h("section", { class: "ed-sec" }, h("h3", {}, `Notlar (${it.notes.length})`), ...it.notes.map(noteEl),
      h("button", { class: "link-btn", onclick: () => this.commit((x) => { x.notes.push({ key: newKey(), note: "<p>Yeni not</p>", dateModified: new Date().toISOString() }); return x; }, true) }, "+ Not ekle")));

    // Ekler
    const atts = it.attachments ?? [];
    sections.push(h("section", { class: "ed-sec" }, h("h3", {}, `Ekler (${atts.length})`),
      ...atts.map((a) => h("div", { class: "att" },
        h("span", { class: "att-ic" }, a.kind === "link" ? "↗" : /pdf/.test(a.contentType ?? "") ? "PDF" : "▤"),
        h("span", { class: "att-title", title: a.url ?? a.fileName ?? "" }, a.title),
        a.kind === "link"
          ? h("button", { class: "btn small", onclick: () => call("openLink", a.url).catch((e: Error) => notify(e.message, "error")) }, "Aç")
          : h("span", { class: "att-actions" },
            /pdf/.test(a.contentType ?? "") || /\.pdf$/i.test(a.fileName ?? "") ? h("button", { class: "btn small", onclick: () => openLocal(it.key, a.key) }, "Künye'de aç") : null,
            h("button", { class: "btn small", onclick: () => call("openAttachment", it.key, a.key, "sistem").catch((e: Error) => notify(e.message, "error")) }, "Sistemde aç")),
        h("button", { class: "icon-btn", title: "Eki kaldır", onclick: async () => {
          if (!window.confirm(`"${a.title}" eki kaldırılsın mı?${a.kind === "file" ? " Dosyanın Künye'deki kopyası silinir." : ""}`)) return;
          await call("removeAttachment", it.key, a.key);
          await this.show(it.key);
        } }, "−"))),
      h("div", { class: "row-actions" },
        h("button", { class: "link-btn", onclick: async () => { await call("addFile", it.key); await this.show(it.key); } }, "+ Dosya ekle"),
        h("button", { class: "link-btn", onclick: () => {
          const url = h("input", { type: "url", placeholder: "https://…", "aria-label": "Bağlantı" });
          const box = h("div", { class: "inline-form" }, url, h("button", { class: "btn small primary", onclick: async () => {
            try {
              await call("addLink", it.key, url.value.trim());
              await this.show(it.key);
            } catch (e) {
              notify((e as Error).message, "error");
            }
          } }, "Ekle"));
          (url as HTMLInputElement).focus();
          sectionAtt.append(box);
        } }, "+ Bağlantı ekle"))));
    const sectionAtt = sections[sections.length - 1]!;

    // Atıf önizlemesi
    const prev = h("div", { class: "preview" }, h("p", { class: "muted" }, "Önizleme hazırlanıyor…"));
    sections.push(h("section", { class: "ed-sec" }, h("h3", {}, "Atıf ve kaynakça önizlemesi"), prev));
    void call<{ style: string; first: string[]; subsequent: string[]; bibliography: string[] }>("preview", [it.key]).then((p) => {
      clear(prev,
        h("div", { class: "pv-label" }, `${p.style} — ilk atıf`), rich(p.first[0] ?? ""),
        h("div", { class: "pv-label" }, "Sonraki atıf"), rich(p.subsequent[0] ?? ""),
        p.bibliography.length ? h("div", { class: "pv-label" }, "Kaynakça") : null, p.bibliography.length ? rich(p.bibliography[0]!) : null);
    }).catch((e: Error) => clear(prev, h("p", { class: "muted" }, `Önizleme yapılamadı: ${e.message}`)));

    const meta = h("p", { class: "muted small" }, `Eklendi ${it.dateAdded.slice(0, 10)} · değişti ${it.dateModified.slice(0, 16).replace("T", " ")} · anahtar ${it.key}`);
    clear(this.el, ...sections, meta);
  }
}
