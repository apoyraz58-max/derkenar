/**
 * Kaynaklar arası tam metin araması ve fiş listesi (Adım 9A). Arama metin işçisinin dizinine
 * gider; sonuç parçaları düz metindir. Tıklanan sonuç okuyucuda o sayfada açılır.
 */
import { bridge, call, notify } from "./api.js";
import { clear, h } from "./dom.js";
import type { TextSearch } from "./okuyucu.js";

export type OpenPdf = (itemKey: string, att: string, page?: number) => void;

export function textSearchModule(open: OpenPdf): HTMLElement {
  const q = h("input", { type: "search", class: "search", dir: "auto", placeholder: "PDF'lerin tam metninde ara (Türkçe, Arapça; harekesiz de bulur)", "aria-label": "Tam metinde ara" });
  const status = h("span", { class: "muted" });
  const out = h("div", { class: "module-body" });
  const drawStatus = async () => {
    const s = await call<{ documents: number; pages: number; ocrPages: number; running: string | null; waiting: number }>("textState");
    status.textContent = `${s.documents} PDF, ${s.pages} sayfa dizinli${s.ocrPages ? ` (${s.ocrPages} OCR)` : ""}${s.running ? ` · dizinleniyor, ${s.waiting} bekliyor` : ""}`;
  };
  let seq = 0;
  const run = async () => {
    const my = ++seq;
    const query = q.value.trim();
    if (!query) { clear(out, h("p", { class: "muted" }, "PDF eklerinin metni ayrı bir dizinde tutulur ve kütüphane aramasından bağımsızdır. Metni olmayan (taranmış) sayfalar OCR ile aranabilir yapılabilir.")); return; }
    const t = performance.now();
    const r = await call<TextSearch>("textSearch", query, { limit: 300 });
    if (my !== seq) return;
    const ms = Math.round(performance.now() - t);
    if (r.tooShort) { clear(out, h("p", { class: "muted" }, "En az 3 harfli bir sözcük yazın.")); return; }
    if (!r.hits.length) { clear(out, h("p", { class: "muted" }, "Sonuç yok.")); return; }
    const byDoc = new Map<string, typeof r.hits>();
    for (const x of r.hits) byDoc.set(x.attachmentKey, [...(byDoc.get(x.attachmentKey) ?? []), x]);
    clear(out, h("p", { class: "muted" }, `${(r as { atLeast?: boolean }).atLeast ? "en az " : ""}${r.total} sayfa, ${r.documents.length} PDF · ${ms} ms${r.truncated ? " · ilk 300 sonuç" : ""}`),
      ...r.documents.map((d) => {
        const it = r.items[d.itemKey];
        const hits = byDoc.get(d.attachmentKey) ?? [];
        return h("section", { class: "hit-doc" },
          h("h3", { dir: "auto" }, [it?.creator, it?.title, it?.year].filter(Boolean).join(", ") || "Adsız kaynak", h("span", { class: "muted" }, ` · ${d.pages} sayfa`)),
          h("ul", { class: "hit-list" }, ...hits.slice(0, 20).map((x) => h("li", {}, h("button", { class: "linkish", onclick: () => open(x.itemKey, x.attachmentKey, x.page) },
            h("strong", {}, `fiz. ${x.page}`), x.source === "ocr" ? h("span", { class: "badge", title: "Metin tanıma ile bulundu; doğrulayın" }, "OCR") : null,
            h("div", { class: "snippet", dir: "auto" }, ...x.snippet.map((p) => (p.hit ? h("mark", {}, p.text) : p.text))))))),
          hits.length > 20 ? h("p", { class: "muted" }, `… ${hits.length - 20} sayfa daha; PDF'yi açıp içinde arayın.`) : null);
      }));
  };
  let timer = 0;
  q.addEventListener("input", () => { clearTimeout(timer); timer = window.setTimeout(() => void run().catch((e: Error) => notify(e.message, "error")), 250); });
  bridge.on("metin", (m) => { if ((m as { event: string }).event !== "ilerleme") void drawStatus(); });
  void drawStatus();
  void run();
  return h("div", { class: "module" },
    h("div", { class: "toolbar" }, q,
      h("button", { class: "btn", title: "Bütün PDF eklerini dizinler (yalnız değişenler yeniden okunur)", onclick: async () => { const r = await call<{ queued: number }>("textIndexAll"); notify(`${r.queued} PDF dizinleme kuyruğunda.`, "info"); void drawStatus(); } }, "Tümünü dizinle")),
    h("div", { class: "module-sub" }, status), out);
}

interface Fis { key: string; itemKey: string; attachmentKey?: string; quote: string; comment?: string; page: string; physicalPage?: number; volume?: string; tags: string[]; dateAdded: string }

export function fisModule(open: OpenPdf): HTMLElement {
  const q = h("input", { type: "search", class: "search", dir: "auto", placeholder: "Fişlerde ara (pasaj, açıklama, etiket)", "aria-label": "Fişlerde ara" });
  const out = h("div", { class: "module-body" });
  let all: Fis[] = [];
  let items: Record<string, { title: string; creator: string; year: string }> = {};
  const draw = () => {
    const t = q.value.trim().toLocaleLowerCase("tr");
    const rows = t ? all.filter((f) => [f.quote, f.comment ?? "", ...f.tags].join(" ").toLocaleLowerCase("tr").includes(t)) : all;
    if (!rows.length) { clear(out, h("p", { class: "muted" }, all.length ? "Eşleşen fiş yok." : "Henüz fiş yok. PDF'de bir pasajı seçip \"Fiş\" deyin.")); return; }
    clear(out, h("p", { class: "muted" }, `${rows.length} fiş`), h("ul", { class: "fis-list" }, ...rows.slice(0, 500).map((f) => {
      const it = items[f.itemKey];
      const cite = h("div", { class: "fis-cite muted" }, "…");
      void call<string>("fisCitation", f.key).then((html) => { cite.textContent = new DOMParser().parseFromString(`<body>${html}`, "text/html").body.textContent ?? ""; }).catch(() => { cite.textContent = [it?.creator, it?.title].filter(Boolean).join(", "); });
      const report = h("p", { role: "status", class: "muted" });
      const verify = h("button", { class: "btn small", onclick: async () => {
        verify.disabled = true;
        try {
          const notes = await call<string[]>("tabakatCheck", f.key);
          report.textContent = notes.join(" ") + " Bu kontrol şahıs teşhisini doğrulamaz.";
        } catch (e) { report.textContent = (e as Error).message; }
        finally { verify.disabled = false; }
      } }, "Tahkik · pasajı denetle");
      const tabakat = f.tags.includes("Tabakat") && f.attachmentKey && f.physicalPage;
      return h("li", { class: "fis" },
        h("blockquote", { dir: "auto" }, f.quote),
        f.comment ? h("div", { class: "fis-comment", dir: "auto" }, f.comment) : null,
        cite, tabakat ? report : null,
        h("div", { class: "row-actions" },
          h("span", { class: "muted" }, f.page ? `s. ${f.page}` : f.physicalPage ? `fiz. ${f.physicalPage} (basılı sayfa bilinmiyor)` : ""),
          ...f.tags.map((t) => h("span", { class: "badge" }, t)),
          h("span", { class: "grow" }),
          tabakat ? verify : null,
          f.attachmentKey ? h("button", { class: "btn small", onclick: () => open(f.itemKey, f.attachmentKey!, f.physicalPage) }, "PDF'de göster") : null,
          h("button", { class: "btn small", onclick: () => void navigator.clipboard.writeText(`“${f.quote}” ${cite.textContent ?? ""}`).then(() => notify("Kopyalandı.", "success")) }, "Kopyala"),
          h("button", { class: "btn small danger", onclick: async () => { if (!window.confirm("Fiş silinsin mi?")) return; await call("deleteFis", f.key); await load(); } }, "Sil")));
    })));
  };
  const load = async () => {
    all = await call<Fis[]>("fisler");
    items = await call<typeof items>("summaries", [...new Set(all.map((f) => f.itemKey))]);
    draw();
  };
  q.addEventListener("input", draw);
  bridge.on("isaret", () => void load());
  void load();
  return h("div", { class: "module" }, h("div", { class: "toolbar" }, q), out);
}
