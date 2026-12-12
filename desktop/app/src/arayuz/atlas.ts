import { atlas, dateLabel, inventory, lineage, type Edge, type Facet, type Inventory, type NodeData, type Snapshot } from "../../../kutuphane/atlas.js";
import { type CatalogRow, fromCatalog } from "../../../../src/core/otorite/sahis.js";
import { PERSON_RELATION_LABEL } from "../../../../src/core/otorite/iliski.js";
import { sourceText } from "../../../../src/core/otorite/ek.js";
import { call } from "./api.js";
import { h, clear } from "./dom.js";
import { degrees } from "./iliskiler.js";

const facets: [Facet, string][] = [["place", "Yer"], ["institution", "Kurum"], ["school", "Mezhep"], ["discipline", "Disiplin"]];
const button = (text: string, onclick: () => void, cls = "btn") => h("button", { class: cls, onclick }, text);
const hint = (text: string) => h("div", { class: "muted small" }, text);
const option = (value: string, text: string) => h("option", { value }, text);
const row = (...items: HTMLElement[]) => h("div", { class: "atlas-row" }, ...items);
const card = (...items: HTMLElement[]) => h("article", { class: "atlas-card" }, ...items);
const label = (n: NodeData) => n.name + " · " + n.id;
const modes = ["Şahıslar", "İlişki ağı", "Silsile", "Kronoloji", "Yer ve kurum", "Eserler", "Belge"] as const;
type Mode = typeof modes[number];

function pages<T>(out: HTMLElement, list: T[], render: (item: T) => HTMLElement) {
  if (!list.length) { out.append(hint("Bu seçimde gösterilecek kayıt bulunamadı.")); return; }
  let start = 0;
  const more = button("Devamını göster", () => show());
  function show() {
    more.remove();
    out.append(...list.slice(start, start + 40).map(render));
    start += 40;
    if (start < list.length) out.append(more);
  }
  show();
}

export function atlasModule() {
  const body = h("div", { class: "module-body atlas" });
  const filters = h("div", { class: "atlas-row" }), nav = h("div", { class: "atlas-row" });
  const output = h("div"), stats = h("div", { class: "atlas-stats", role: "status" });
  const feedback = h("div", { role: "alert" });
  const error = (e: unknown) => clear(feedback, (e as Error).message);
  let mode: Mode = "Şahıslar", doc: Inventory | undefined, focus = "", backwards = false;
  let pivot = "";
  let data: Snapshot = { people: [], slips: [], works: [] };
  let graph = atlas(data);
  const extra = new Map<string, CatalogRow>();
  const picks = facets.map(([kind, name]) => ({ kind, name, select: h("select", { "aria-label": name, onchange: draw }) }));
  const onlyDoc = h("input", { type: "checkbox", onchange: draw });
  const search = h("input", { type: "search", class: "search", placeholder: "Katalogdan şahıs ekle", "aria-label": "Atlas kataloğunda ara" });
  const results = h("div");
  let ticket = 0;
  search.oninput = () => { ticket++; clear(results); };
  async function find() {
    const current = ++ticket;
    try {
      const found = await call<CatalogRow[]>("vefeyatSearch", search.value);
      if (current !== ticket) return;
      clear(results);
      for (const p of found) {
        const id = fromCatalog(p)?.id;
        if (!id) continue;
        results.append(button([p.shortName, p.deathDate, p.description, id].filter(Boolean).join(" · "), () => {
          extra.set(id, p);
          search.value = "";
          clear(results);
          reset();
          mode = "Şahıslar";
          rebuild();
        }, "atlas-hit"));
      }
      if (!results.childElementCount) results.append(hint("En az iki harfle başka bir ad deneyin."));
    } catch (e) { error(e); }
  }
  search.onkeydown = (e) => { if (e.key === "Enter") void find(); };
  const paste = h("textarea", { rows: 3, "aria-label": "Şahıs dökümü", placeholder: "Word’de Şahıs dökümü → Panoya kopyala. Süzülmüşse yalnız görünen satırlar alınır." });
  const panel = h("details", {}, h("summary", {}, "Word dökümü al"),
    hint("Döküm yalnız bu sekmede tutulur. Panoyu uygulama okumaz. Kişisel metni yapıştırmadan önce kontrol edin."), paste,
    row(button("Dökümü göster", () => {
      try {
        doc = inventory(paste.value);
        paste.value = "";
        panel.open = false;
        reset();
        onlyDoc.checked = true;
        mode = "Belge";
        rebuild();
      } catch (e) { error(e); }
    })));
  function reset() {
    focus = "";
    pivot = "";
    onlyDoc.checked = false;
    for (const f of picks) f.select.value = "";
  }
  function rebuild() {
    clear(feedback);
    graph = atlas(data, [...extra.values()], doc);
    const nodes = [...graph.nodes.values()];
    for (const f of picks) {
      const before = f.select.value;
      const values = new Set(nodes.flatMap((n) => n.facts.filter((a) => a.kind === f.kind).map((a) => a.value)));
      clear(f.select, option("", f.name + " · tümü"), ...[...values].sort((a, b) => a.localeCompare(b, "tr")).map((s) => option(s, s)));
      if (values.has(before)) f.select.value = before;
      f.select.disabled = !values.size;
    }
    clear(filters, ...picks.map((f) => f.select), button("Süzgeçleri temizle", () => { reset(); draw(); }));
    if (doc) filters.append(h("label", {}, onlyDoc, " Yalnız belgedekiler"), button("Dökümü kaldır", () => {
      doc = undefined; paste.value = ""; reset(); mode = "Şahıslar"; rebuild();
    }));
    draw();
  }
  const person = (id: string) => button(graph.nodes.get(id)!.name, () => {
    focus = id; mode = "Silsile"; draw();
  }, "btn on");
  function connection(e: Edge) {
    const r = e.relation;
    return card(row(person(r.from), h("strong", {}, PERSON_RELATION_LABEL[r.type] + " →"), person(r.to)),
      hint(r.from + " → " + r.to),
      h("div", {}, [degrees[r.certainty], dateLabel(r.date), r.place, e.institution, e.title, r.work].filter(Boolean).join(" · ")),
      hint(r.sources.map(sourceText).join(" · ")), ...e.warnings.map((w) => h("div", { class: "notice" }, w)));
  }
  function draw() {
    const people = [...graph.nodes.values()].filter((n) => (!onlyDoc.checked || n.cited + n.mentioned) &&
      picks.every((f) => !f.select.value || n.facts.some((a) => a.kind === f.kind && a.value === f.select.value)))
      .sort((a, b) => a.name.localeCompare(b.name, "tr"));
    const ids = new Set(people.map((n) => n.id));
    const edges = graph.edges.filter((e) => ids.has(e.relation.from) && ids.has(e.relation.to));
    clear(stats, people.length + " şahıs · " + edges.length + " kaynaklı ilişki" + (doc ? " · Dökümden " + doc.total + " satır, kimliği eşleşmeyen " + doc.unknown : ""));
    clear(nav, ...modes.map((m) => button(m, () => { mode = m; draw(); }, m === mode ? "btn on" : "btn")));
    clear(output);
    if (mode === "Şahıslar") {
      if (!people.length) output.append(h("p", {}, "Yukarıdan şahıs arayın, Word dökümü alın veya Vefeyât’ta İlmî ilişkiler bölümüne bir kaynak ekleyin."));
      pages(output, people, (n) => card(row(person(n.id), hint(n.id)),
        ...n.dates.map((d) => hint([d.kind, dateLabel(d.date), degrees[d.certainty], d.source].join(" · "))),
        ...n.facts.map((a) => hint([a.role, a.value, degrees[a.certainty], a.source].join(" · ")))));
    } else if (mode === "İlişki ağı") {
      const linked = new Set(edges.flatMap(({ relation }) => [relation.from, relation.to]));
      if (!linked.has(pivot)) pivot = edges[0]?.relation.from ?? "";
      const select = h("select", { "aria-label": "Ağ merkezi" }, ...people.filter((n) => linked.has(n.id)).map((n) => option(n.id, label(n))));
      select.value = pivot;
      select.onchange = () => { pivot = select.value; draw(); };
      const around = edges.filter((e) => e.relation.from === pivot || e.relation.to === pivot);
      const side = (incoming: boolean) => {
        const column = h("div");
        const links = around.filter((e) => (e.relation.to === pivot) === incoming);
        if (!links.length) return hint("Kayıt yok");
        pages(column, links, ({ relation: r }) => {
          const id = incoming ? r.from : r.to;
          return h("div", { class: "atlas-link" },
            button(graph.nodes.get(id)!.name, () => { pivot = id; draw(); }, "btn"),
            hint(id), hint(PERSON_RELATION_LABEL[r.type] + " · " + degrees[r.certainty]));
        });
        return column;
      };
      if (pivot) output.append(hint("Oklar kayıt yönünü gösterir. Bir komşuyu seçerek ağı onun çevresinde açın."),
        row(h("label", {}, "Merkez ", select)),
        h("div", { class: "atlas-network" }, side(true), h("b", {}, "→"), person(pivot), h("b", {}, "→"), side(false)),
        h("h3", {}, "Merkezdeki şahsın kaynaklı bağlantıları · " + around.length));
      pages(output, around, connection);
    } else if (mode === "Silsile") {
      if (!ids.has(focus)) focus = edges.find((e) => e.relation.type === "hoca-talebe")?.relation.from ?? people[0]?.id ?? "";
      const select = h("select", { "aria-label": "Silsile başlangıcı" }, ...people.map((n) => option(n.id, label(n))));
      select.value = focus;
      select.onchange = () => { focus = select.value; draw(); };
      output.append(row(select, ...[true, false].map((b) => button(b ? "Hocaları" : "Talebeleri", () => {
        backwards = b; draw();
      }, backwards === b ? "btn on" : "btn"))), hint("Her basamak bir hoca-talebe kaydıdır. Aradaki şahıs süzülürse zincir kesilir."));
      pages(output, lineage(edges, focus, backwards), (step) => h("div", { class: "atlas-step", style: "margin-inline-start:" + Math.min(step.depth - 1, 5) * 12 + "px" },
        hint(step.depth + ". basamak" + (step.repeated ? " · Daha önce gösterildi, bu kol burada duruyor." : "")), connection(step.edge)));
    } else if (mode === "Kronoloji") {
      const events = people.flatMap((n) => n.dates.map((d) => ({ date: d.date, title: label(n) + " · " + d.kind, source: d.source, certainty: d.certainty })));
      for (const { relation: r } of edges) if (r.date) events.push({ date: r.date, title: graph.nodes.get(r.from)!.name + " → " + graph.nodes.get(r.to)!.name + " · " + PERSON_RELATION_LABEL[r.type], source: r.sources.map(sourceText).join(" · "), certainty: r.certainty });
      output.append(hint("Milâdî yıl · ≈ yaklaşık veya şüpheli aralık. Tarihsiz ilişkiler ağda görülebilir."));
      events.sort((a, b) => (a.date.range?.min ?? Infinity) - (b.date.range?.min ?? Infinity));
      pages(output, events, (e) => h("div", { class: "atlas-step" }, h("strong", {}, dateLabel(e.date)), h("div", {}, e.title), hint(degrees[e.certainty] + " · " + e.source)));
    } else if (mode === "Yer ve kurum") {
      for (const [kind, name] of facets.slice(0, 2)) {
        const groups = new Map<string, Set<string>>();
        for (const n of people) for (const f of n.facts) if (f.kind === kind) {
          if (!groups.has(f.value)) groups.set(f.value, new Set());
          groups.get(f.value)!.add(n.id);
        }
        const sorted = [...groups].sort((a, b) => b[1].size - a[1].size);
        output.append(h("h3", {}, name + " · farklı şahıs sayısı"));
        pages(output, sorted, ([value, group]) => card(row(button(value, () => {
          picks.find((f) => f.kind === kind)!.select.value = value; mode = "Şahıslar"; draw();
        }), h("strong", {}, String(group.size))), h("meter", { min: 0, max: people.length, value: group.size, "aria-label": value })));
      }
    } else if (mode === "Eserler") {
      output.append(h("h3", {}, "Kaynaklı müellif nispetleri"));
      pages(output, people.flatMap((n) => n.works.map((w) => ({ n, w }))), ({ n, w }) =>
        card(row(person(n.id), h("strong", {}, w.title)), hint([w.work, degrees[w.certainty], ...w.sources].join(" · "))));
      output.append(h("h3", {}, "İlişkide geçen eserler"), hint("Bir eseri okumak müelliflik kanıtı değildir."));
      pages(output, edges.filter((e) => !!e.relation.work), connection);
    } else {
      if (!doc) panel.open = true;
      const persons = people.filter((n) => n.cited || n.mentioned);
      output.append(hint("Künye atıf alanında geçen ad müellifliği kanıtlamaz. Elle yazılan atıflar diğer anılmalara dahildir."));
      for (const cited of [true, false]) {
        const list = persons.filter((n) => !!n.cited === cited).sort((a, b) => b.cited + b.mentioned - a.cited - a.mentioned);
        output.append(h("h3", {}, (cited ? "Atıf alanında" : "Yalnız anılan") + " · " + list.length));
        pages(output, list, (n) => card(row(person(n.id), hint(n.id)), h("div", {}, "Atıf alanı " + n.cited + " · Diğer anılmalar " + n.mentioned + (n.uncertain ? " · Doğrulanmalı " + n.uncertain : ""))));
      }
    }
  }
  async function refresh() {
    try { data = await call<Snapshot>("atlasSnapshot"); rebuild(); } catch (e) { error(e); }
  }
  body.append(row(h("h2", {}, "Vefeyât Atlası"), button("Yenile", refresh)),
    hint("Yerel kayıtlar ve bu sekmeye eklediğiniz şahıslar. Çağdaşlık görüşme kanıtı değildir."),
    row(search, button("Katalogda bul", find), button("Eklenenleri temizle", () => { extra.clear(); rebuild(); })), results, panel, feedback, filters, stats, nav, output);
  void refresh();
  return h("div", { class: "module" }, body);
}
