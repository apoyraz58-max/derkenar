// End-to-end smoke test of the built task pane in Chromium with a fake Word.
// It checks the UI wiring, not Word itself: the fake implements only the
// WordApi calls word.ts uses. Run after `npm run build`:  npm run smoke
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");
// EMBED=1: the same checks against Künye's Vefeyât tab (Künye's dist/addin, the pane in a
// shadow root of #vefeyat-host, its files under vefeyat/). Run after Künye's `npm run build`.
const EMBED = process.env.EMBED === "1";
const dist = new URL(EMBED ? "../../dist/addin/" : "../dist/addin/", import.meta.url);
const shotPath = process.env.SMOKE_SCREENSHOT;

const CSV = [
  "Kısa Ad;Tam Ad;Orijinal Ad;Vefat Tarihi;Tanıtım;Kaynak Link",
  "Gazzâlî;Ebû Hâmid Muhammed b. Muhammed el-Gazzâlî;الغزالي;(ö. 505/1111);Eş'arî kelâmcısı, Şâfiî fakihi, mutasavvıf.;https://islamansiklopedisi.org.tr/gazzali",
  "Fahreddin er-Râzî;Ebû Abdillâh Fahreddîn Muhammed b. Ömer er-Râzî;;(ö. 606/1210);Eş'arî kelâmcısı, müfessir.;https://islamansiklopedisi.org.tr/fahreddin-er-razi",
  "Ebû Bekir er-Râzî;Ebû Bekir Muhammed b. Zekeriyyâ er-Râzî;;(ö. 313/925);Tabip ve filozof.;https://islamansiklopedisi.org.tr/razi-ebu-bekir",
  "Pezdevî, Ebü’l-Usr;Ebü’l-Hasen Ebü’l-Usr Fahrü’l-İslâm Alî b. Muhammed b. el-Hüseyn b. Abdilkerîm el-Pezdevî;;(ö. 482/1089);Hanefî fakihi.;https://islamansiklopedisi.org.tr/pezdevi-ebul-usr",
  "Pezdevî, Ebü’l-Yüsr;Sadrü’l-İslâm Ebü’l-Yüsr Muhammed b. Muhammed b. el-Hüseyn b. Abdilkerîm el-Pezdevî;;(ö. 493/1100);Mâtürîdî kelâmcısı.;https://islamansiklopedisi.org.tr/pezdevi-ebul-yusr",
].join("\r\n");

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".png": "image/png", ".svg": "image/svg+xml", ".json": "application/json", ".map": "application/json" };
let serveCatalog = true;
const server = createServer(async (req, res) => {
  try {
    const original = req.url;
    if (EMBED && req.url.startsWith("/vefeyat/")) req.url = req.url.slice("/vefeyat".length);
    else if (EMBED) req.url = "/\0" + req.url; // Künye's own files: never one of the routes below
    // Ek kataloglar: one small field catalog (a DİA person in it must give way to DİA).
    if (req.url.startsWith("/catalogs.json")) {
      res.writeHead(200, { "content-type": "application/json" });
      return res.end(JSON.stringify([{ id: "deneme", title: "Deneme alanı", file: "catalogs/deneme.csv", count: 2 }]));
    }
    if (req.url.startsWith("/catalogs/deneme.csv")) {
      res.writeHead(200, { "content-type": "text/csv; charset=utf-8" });
      return res.end(["Kısa Ad;Tam Ad;Orijinal Ad;Vefat Tarihi;Tanıtım;Kaynak Link", "Émile Durkheim;---;---;(1858-1917);Fransız sosyolog;https://www.wikidata.org/wiki/Q15948", "Gazzâlî;---;---;(ö. 505/1111);Wikidata kopyası;https://www.wikidata.org/wiki/Q9546", "Ahmed Kemal;Yapay Ahmed Kemal;---;(1840-1900);Türk şair;https://www.wikidata.org/wiki/Q900", "Ahmed Kemal;---;---;(1847-1905);Türk tarihçi;https://www.wikidata.org/wiki/Q901", "Ahmed Kemal;---;---;(1854-1910);Türk iktisatçı;https://www.wikidata.org/wiki/Q902", "Ahmed Kemal;---;---;(1861-1915);Türk hukukçu;https://www.wikidata.org/wiki/Q903", "Ahmed Kemal;---;---;(1868-1920);Türk ressam;https://www.wikidata.org/wiki/Q904", "Ahmed Kemal;---;---;(1875-1925);Türk besteci;https://www.wikidata.org/wiki/Q905", "Ahmed Kemal;---;---;(1882-1930);Türk gazeteci;https://www.wikidata.org/wiki/Q906", "Ahmed Kemal;---;---;(1889-1935);Türk subay;https://www.wikidata.org/wiki/Q907", "Ahmed Kemal;---;---;(1896-1940);Türk hekim;https://www.wikidata.org/wiki/Q908"].join("\r\n"));
    }
    if (req.url.startsWith("/catalog.csv")) {
      if (!serveCatalog) return res.writeHead(404).end();
      res.writeHead(200, { "content-type": "text/csv; charset=utf-8" });
      return res.end(CSV);
    }
    const path = new URL(`.${new URL(original, "http://x").pathname}`, dist);
    res.writeHead(200, { "content-type": types[extname(path.pathname)] ?? "application/octet-stream" });
    res.end(await readFile(path));
  } catch {
    res.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}/`;

const FAKE_OFFICE = String.raw`
(() => {
  const doc = (window.__doc = Object.assign({ text: "", sel: [0, 0], controls: [], settings: {}, fields: [], api: [], notes: [] }, window.__docInit || {}));
  try { Object.assign(doc.settings, JSON.parse(sessionStorage.getItem("__fakeSettings") || "{}")); } catch {}
  // Stories: the main text is doc itself; every footnote or endnote is its own story.
  for (const note of doc.notes) { note.controls = note.controls || []; note.fields = note.fields || []; }
  doc.selStory = doc;
  const shift = (st, at, by) => {
    st.controls.forEach((c) => { if (c.range.s >= at) { c.range.s += by; c.range.e += by; } });
    st.fields.forEach((f) => { if (f.s >= at) { f.s += by; f.e += by; } });
  };
  const paraOf = (offset) => doc.text.slice(0, offset).split("\r").length - 1;
  const noteItem = (note) => {
    const at = doc.text.split("\r").slice(0, note.para + 1).join("\r").length;
    return { body: bodyOf(note), get reference() { return new R(at, at, doc); }, load() { return this; } };
  };
  const notesIn = (kind, from, to) => ({ items: doc.notes.filter((n) => n.kind === kind && n.para >= from && n.para <= to).map(noteItem), load() { return this; } });
  const bodyOf = (st) => ({
    get text() { return st.text; },
    search: (needle, options) => new R(0, st.text.length, st).search(needle, options),
    getRange: (loc) => new R(0, st.text.length, st).getRange(loc),
    get contentControls() { return { items: st.controls.filter((c) => c.range.s >= 0), load() { return this; } }; },
    get fields() { return { items: [], load() { return this; } }; },
    type: st === doc ? "MainDoc" : st.kind === "end" ? "Endnote" : "Footnote",
    load() { return this; },
  });
  window.__R = (a, b) => new R(a, b);
  class R {
    constructor(s, e, st = doc) { this.s = s; this.e = e; this.st = st; }
    load() { return this; }
    get text() { return this.st.text.slice(this.s, this.e); }
    get paragraphs() {
      const t = this.st.text;
      const end = t.indexOf("\r", this.e);
      const start = t.lastIndexOf("\r", this.s - 1) + 1;
      const whole = () => new R(start, end < 0 ? t.length : end, this.st);
      return { getLast: whole, getFirst: whole };
    }
    get footnotes() { doc.rangeReads = (doc.rangeReads || 0) + 1; return this.st === doc ? notesIn("foot", paraOf(this.s), paraOf(this.e)) : { items: [], load() { return this; } }; }
    get endnotes() { return this.st === doc ? notesIn("end", paraOf(this.s), paraOf(this.e)) : { items: [], load() { return this; } }; }
    get parentBody() { return bodyOf(this.st); }
    getRange(loc) {
      if (loc === "End" || loc === "After") return new R(this.e, this.e, this.st);
      if (loc === "Start" || loc === "Before") return new R(this.s, this.s, this.st);
      return new R(this.s, this.e, this.st);
    }
    expandTo(r) { if (doc.expandFails) doc.pendingFailure = true; return new R(Math.min(this.s, r.s), Math.max(this.e, r.e), this.st); }
    insertText(t, loc) {
      const st = this.st;
      if (loc === "After") { st.text = st.text.slice(0, this.e) + t + st.text.slice(this.e); shift(st, this.e, t.length); return new R(this.e, this.e + t.length, st); }
      if (loc === "Replace") { st.text = st.text.slice(0, this.s) + t + st.text.slice(this.e); shift(st, this.e, t.length - (this.e - this.s)); return new R(this.s, this.s + t.length, st); }
      throw new Error("unsupported insert " + loc);
    }
    insertContentControl() {
      const range = this;
      const st = this.st;
      const control = { load() { return this; }, id: doc.controls.length + doc.notes.reduce((n, x) => n + x.controls.length, 0) + 1, tag: "", title: "", appearance: "", range,
        getRange(loc) { return loc === "After" ? new R(this.range.e, this.range.e, st) : loc === "Before" ? new R(this.range.s, this.range.s, st) : this.range; },
        get paragraphs() { return new R(this.range.s, this.range.e, st).paragraphs; },
        get text() { return st.text.slice(this.range.s, this.range.e); },
        insertText(t) { this.range = this.range.insertText(t, "Replace"); },
        delete(keep) { if (!keep) new R(this.range.s, this.range.e, st).delete(); this.range = new R(-1, -1, st); },
        select() { doc.sel = [this.range.s, this.range.e]; doc.selStory = st; } };
      st.controls.push(control);
      return control;
    }
    get contentControls() { return { items: this.st.controls.filter((c) => c.range.s >= this.s && c.range.e <= this.e && c.range.s >= 0), load() { return this; } }; }
    get parentContentControlOrNullObject() {
      const c = this.st.controls.find((c) => c.range.s <= this.s && this.e <= c.range.e && c.range.e > c.range.s);
      return c ? Object.assign(Object.create(c), { isNullObject: false, load() { return this; } }) : { isNullObject: true, load() { return this; } };
    }
    delete() { const st = this.st; st.text = st.text.slice(0, this.s) + st.text.slice(this.e); shift(st, this.e, -(this.e - this.s)); st.controls.forEach((c) => { if (c.range.s >= this.s && c.range.e <= this.e) { c.range.s = c.range.e = -1; } }); }
    select(mode) { doc.sel = mode === "Start" ? [this.s, this.s] : [this.s, this.e]; doc.selStory = this.st; }
    search(needle) {
      // Real Word: at most 255 characters, else the sync fails.
      if (needle.length > 255) throw new Error("SearchStringInvalidOrTooLong");
      const items = [];
      const n = needle.replace(/\^\^/g, "^");
      const hay = this.st.text.slice(this.s, this.e);
      for (let i = hay.indexOf(n); i >= 0; i = hay.indexOf(n, i + 1)) items.push(new R(this.s + i, this.s + i + n.length, this.st));
      return { items, load() { return this; } };
    }
    compareLocationWith(o) {
      const value = this.e < o.s ? "Before" : this.e === o.s ? "AdjacentBefore" : this.s >= o.e ? "After" : "Overlaps";
      return { value };
    }
  }
  const search = (needle) => {
    const items = [];
    const hay = doc.text.toLocaleLowerCase("tr");
    const n = needle.replace(/\^\^/g, "^").toLocaleLowerCase("tr");
    for (let i = hay.indexOf(n); i >= 0; i = hay.indexOf(n, i + 1)) items.push(new R(i, i + n.length));
    return { items, load() { return this; } };
  };
  window.Word = {
    run: async (fn) => {
      doc.runs = (doc.runs || 0) + 1;
      const items = [];
      let at = 0;
      for (const part of doc.text.split("\r")) {
        const range = new R(at, at + part.length);
        items.push({ text: part, uniqueLocalId: "p" + items.length, getRange: () => range, load() { return this; } });
        at += part.length + 1;
      }
      const paragraphs = { items, load() { return this; } };
      const sections = { items: [{ getHeader: () => ({ text: "", load() { return this; } }), getFooter: () => ({ text: "", load() { return this; } }) }], load() { return this; } };
      const fields = { get items() {
        return doc.fields.filter((f) => !f.gone).map((f) => ({ code: f.code, get result() { return new R(f.s, f.e); },
          delete() { doc.text = doc.text.slice(0, f.s) + doc.text.slice(f.e); const by = f.e - f.s, at = f.s; f.gone = true; shift(doc, at + 1, -by); } }));
      }, load() { return this; } };
      doc.handlers = doc.handlers || { changed: [], added: [], deleted: [] };
      const events = (kind) => ({ add: (h) => { doc.handlers[kind].push(h); } });
      // Real Word (seen in a long thesis): a request Word refuses fails at sync, and once a
      // sync of the batch has failed, Word.run comes back with nothing even if the batch caught it.
      let failed = false;
      const context = { document: { sections, onParagraphChanged: events("changed"), onParagraphAdded: events("added"), onParagraphDeleted: events("deleted"),
        getParagraphByUniqueLocalId: (id) => items[Number(id.slice(1))], getSelection: () => {
          // A Word that cannot read the selection (seen in a long thesis): the batch fails with a TypeError.
          if (doc.emptyRange) return new R(doc.sel[0], doc.sel[0]);
          if (doc.selectionFails) throw new TypeError("Cannot read properties of undefined (reading 'text')");
          return new R(doc.sel[0], doc.sel[1], doc.selStory || doc);
        }, body: { search, paragraphs, fields, get footnotes() { return notesIn("foot", 0, 1e9); }, get endnotes() { return notesIn("end", 0, 1e9); }, get contentControls() { if (doc.citationsFail) doc.pendingFailure = true; return { items: doc.controls.filter((c) => c.range.s >= 0), load() { return this; } }; } } }, sync: async (value) => {
        if (doc.pendingFailure) { doc.pendingFailure = false; failed = true; throw new Error("InvalidArgument"); }
        return value;
      } };
      // Like Office.js, pass the batch result through the instrumented sync.
      const result = await fn(context);
      return failed ? undefined : context.sync(result);
    },
  };
  window.Office = {
    HostType: { Word: "Word" },
    addin: { showAsTaskpane: async () => { window.__shown = (window.__shown || 0) + 1; } },
    actions: doc.api.includes("KeyboardShortcuts 1.1") ? {
      associate: () => {},
      getShortcuts: async () => ({ go_action_insert: null, go_action_spelling: "Alt+Shift+Y", ...(window.__keys || {}) }),
      areShortcutsInUse: async (keys) => keys.map((k) => ({ shortcut: k, inUse: k === "Alt+Shift+A" })),
      replaceShortcuts: async (m) => { window.__keys = { ...(window.__keys || {}), ...m }; },
    } : undefined,
    EventType: { DocumentSelectionChanged: "selection" },
    CoercionType: { Text: "text" },
    AsyncResultStatus: { Succeeded: "succeeded", Failed: "failed" },
    onReady: (cb) => setTimeout(() => cb({ host: "Word" }), 0),
    context: {
      requirements: { isSetSupported: (name, version) => doc.api.includes(name + " " + version) },
      document: {
        settings: {
          get: (k) => doc.settings[k] ?? null,
          set: (k, v) => { doc.settings[k] = v; },
          remove: (k) => { delete doc.settings[k]; },
          saveAsync: (cb) => { try { sessionStorage.setItem("__fakeSettings", JSON.stringify(doc.settings)); } catch {} cb({ status: "succeeded" }); },
          refreshAsync: (cb) => cb({ status: "succeeded" }),
        },
        // Real Office: several handlers only with different function names; a duplicate name is refused.
        addHandlerAsync: (_type, handler, cb) => {
          const list = (window.__selHandlers = window.__selHandlers || []);
          const ok = !list.some((h) => h.name === handler.name);
          if (ok) list.push(handler);
          window.__select = (s, e) => { doc.sel = [s, e]; list.forEach((h) => h()); };
          window.__fireSelection = () => list.forEach((h) => h());
          cb?.({ status: ok ? "succeeded" : "failed", error: ok ? undefined : { message: "duplicate handler" } });
        },
        // The older interface: the selected text only.
        getSelectedDataAsync: (_type, cb) => {
          doc.plainReads = (doc.plainReads || 0) + 1;
          const value = doc.text.slice(doc.sel[0], doc.sel[1]);
          if (doc.deferPlain) doc.reply = () => cb({ status: "succeeded", value });
          else cb({ status: "succeeded", value });
        },
        // The document as a .docx (File API): doc.docx holds its bytes (Künye's import of old Vefeyât data).
        getFileAsync: (_type, options, cb) => {
          const data = doc.docx || [];
          const size = options.sliceSize;
          doc.fileReads = (doc.fileReads || 0) + 1;
          cb({ status: "succeeded", value: { size: data.length, sliceCount: Math.max(1, Math.ceil(data.length / size)), getSliceAsync: (i, done) => done({ status: "succeeded", value: { data: data.slice(i * size, (i + 1) * size) } }), closeAsync: (done) => done && done({ status: "succeeded" }) } });
        },
      },
    },
    FileType: { Compressed: "compressed" },
  };
  // Content controls already in the document: [start, end, tag].
  for (const [s, e, tag] of doc.initControls || []) new R(s, e, doc).insertContentControl().tag = tag;
})();
`;



const checks = [];
const check = (label, condition, detail = "") => {
  checks.push({ label, ok: Boolean(condition), detail });
  if (process.env.SMOKE_DEBUG && !condition) console.error("FAIL", label, String(detail).slice(0, 800));
};

// In EMBED mode every selector and in-page lookup goes into Vefeyât's shadow root.
const SELECTOR_METHODS = new Set(["textContent", "click", "isVisible", "waitForSelector", "$$eval", "isHidden", "check", "uncheck", "fill", "selectOption", "isDisabled", "getAttribute", "$$", "$", "isChecked", "isEnabled", "inputValue", "$eval", "setInputFiles", "locator", "focus", "press", "type", "hover", "innerText"]);
const inShadow = (source) => source
  .replace(/\bdocument\.(getElementById|querySelectorAll|querySelector)\b/g, '(document.getElementById("vefeyat-host").shadowRoot).$1')
  .replace(/\bdocument\.activeElement\b/g, '(document.getElementById("vefeyat-host").shadowRoot).activeElement');
const openTab = async (tab) => {
  await tab.waitForTimeout(300);
  await tab.click("#tab-vefeyat");
  await tab.waitForTimeout(600);
};
const embedded = (tab) => new Proxy(tab, {
  get(target, name) {
    if (name === "raw") return target;
    const value = Reflect.get(target, name);
    if (typeof value !== "function") return value;
    if (SELECTOR_METHODS.has(name)) return (selector, ...rest) => value.call(target, typeof selector === "string" ? `#vefeyat-host >> ${selector}` : selector, ...rest);
    if (name === "evaluate" || name === "waitForFunction") return (fn, ...rest) => value.call(target, typeof fn === "function" ? (0, eval)(`(${inShadow(fn.toString())})`) : fn, ...rest);
    if (name === "reload") return async (...args) => { const result = await value.apply(target, args); await openTab(target); return result; };
    return value.bind(target);
  },
});

const browser = await chromium.launch();
try {
  const context = await browser.newContext({ viewport: { width: 360, height: 900 }, deviceScaleFactor: shotPath ? 2 : 1 });
  const errors = [];
  const open = async (query, text = "", needle = "", options = {}) => {
    const at = options.last ? text.lastIndexOf(needle) : text.indexOf(needle);
    const tab = await context.newPage();
    tab.on("pageerror", (error) => errors.push(error.message));
    await tab.route("https://appsforoffice.microsoft.com/**", (route) => route.fulfill({ contentType: "text/javascript", body: FAKE_OFFICE }));
    await tab.addInitScript((init) => { window.__docInit = init; }, {
      text,
      sel: needle && at >= 0 ? [at, at + needle.length] : [0, 0],
      settings: options.settings ?? {},
      fields: options.fields ?? [],
      notes: options.notes ?? [],
      api: options.api ?? [],
      docx: options.docx ?? null,
      initControls: options.controls ?? [],
      expandFails: options.expandFails ?? false,
      selectionFails: options.selectionFails ?? false,
      emptyRange: options.emptyRange ?? false,
      citationsFail: options.citationsFail ?? false,
    });
    // In Künye a Vefeyât ribbon button opens taskpane.html?vefeyat=1&<query>: the pane shows the Vefeyât tab itself.
    if (options.zerkesi) {
      const rows = (await readFile(new URL("../data/catalog.csv", import.meta.url), "utf8")).split(/\r?\n/).filter(row => row.startsWith("Zerkeşî,"));
      await tab.route("**/catalog.csv*", r => r.fulfill({ contentType: "text/csv; charset=utf-8", body: [CSV, ...rows].join("\r\n") }));
    }
    const embedQuery = EMBED && query ? `?vefeyat=1&${query.slice(1)}` : query;
    await tab.goto(`${base}${options.page ?? "taskpane.html"}${embedQuery}`);
    await tab.waitForTimeout(600);
    if (EMBED && !options.page) {
      if (query) await tab.waitForTimeout(600);
      else await openTab(tab);
      return embedded(tab);
    }
    return tab;
  };
  const docText = (tab) => tab.evaluate(() => window.__doc.text);
  const select = async (tab, needle, nth = 0) => {
    const current = await docText(tab);
    let at = -1;
    for (let i = 0; i <= nth; i++) at = current.indexOf(needle, at + 1);
    await tab.evaluate(([s, e]) => window.__select(s, e), [at, at + needle.length]);
    await tab.waitForTimeout(400);
  };

  // Main window: catalog published with the add-in loads by itself.
  const text = "Gazzâlî bu görüşü savunur.\rSonra Gazzâlî der ki Gazali'nin eseri.\rRâzî de katılır.";
  const page = await open("", text);
  check("embedded catalog loads automatically", (await page.textContent("#view-secili")) !== null && (await page.isHidden("#no-catalog")));
  check("no settings tab in the window", (await page.$$(".tabs")).length === 0);
  // Lakap + nisba, written joined: "Fahrülislâm el-Pezdevî" is in the catalog as "Fahrü’l-İslâm … el-Pezdevî".
  const lakapTab = await open("", "Fahrülislâm el-Pezdevî bu meseleyi ele alır.", "Fahrülislâm el-Pezdevî");
  const lakap = (await lakapTab.textContent("#view-secili")).replace(/\s+/g, " ");
  check("joined lakap + nisba is found and the right bearer chosen", lakap.includes("Ebü’l-Usr") && lakap.includes("482/1089") && !(await lakapTab.isDisabled("#insert")), lakap.slice(0, 300));
  await lakapTab.close();
  // Many bearers of one name: five shown, the rest behind a link, with a search box.
  const manyTab = await open("", "Ahmed Kemal bu yazıyı yazdı.", "Ahmed Kemal", { api: ["WordApi 1.5"],
    notes: [{ kind: "foot", para: 0, text: "Yapay Ahmed Kemal" }, { kind: "end", para: 0, text: "Baskı 2020" }] });
  if (EMBED) {
    const before = await docText(manyTab);
    check("no automatic paragraph note reads", await manyTab.evaluate(() => !window.__doc.rangeReads));
    await manyTab.click("#candidates button:has-text('Paragraf ve dipnotlarla')");
    await manyTab.waitForSelector("#candidates [role=status] p");
    const evidence = await manyTab.textContent("#candidates [role=status]");
    check("on demand only: selected paragraph and attached notes", evidence.includes("2 dipnot/sonnot") && evidence.includes("tam adı metinde") && before === await docText(manyTab), evidence);
  }
  const firstFive = (await manyTab.$$("#candidates .candidate")).length;
  check("long candidate list shortened to five", firstFive === 5 && (await manyTab.textContent("#candidates .more-candidates")).includes("Daha fazla göster (4)"), String(firstFive));
  await manyTab.click("#candidates .more-candidates");
  await manyTab.fill("#candidate-filter", "hekim");
  const visible = await manyTab.$$eval("#candidates .candidate", (n) => n.filter((x) => !x.hidden).map((x) => x.textContent));
  check("candidate search narrows the open list", visible.length === 1 && visible[0].includes("hekim"), visible.join(" | "));
  await manyTab.fill("#candidate-filter", "yokböyle");
  check("candidate search says when nothing fits", await manyTab.isVisible("#candidates .filter-empty"));
  await manyTab.close();
  // Wikidata'da ara: a name no catalog has is looked up on Wikidata and added as a record of one's own.
  const wdTab = await open("", "Hasan et-Türâbî bunu savundu.", "Hasan et-Türâbî");
  await wdTab.route("https://www.wikidata.org/**", (route) => route.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ search: [{ id: "Q469299" }] }) }));
  await wdTab.route("https://query.wikidata.org/**", (route) =>
    route.fulfill({
      contentType: "application/sparql-results+json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({ results: { bindings: [{ p: { value: "http://www.wikidata.org/entity/Q469299" }, links: { value: "34" }, death: { value: "2016-03-05T00:00:00Z" }, dprec: { value: "11" }, birth: { value: "1932-02-01T00:00:00Z" }, bprec: { value: "11" }, tr: { value: "Hasan el-Turabi" }, en: { value: "Hasan al-Turabi" }, enDesc: { value: "Sudanese politician" }, c: { value: "http://www.wikidata.org/entity/Q1049" } }] } }),
    }),
  );
  check("a name no catalog has offers Wikidata'da ara", (await wdTab.textContent("#candidates")).includes("Katalogda bu adla eşleşen şahıs yok") && (await wdTab.isVisible("#wikidata-search")));
  await wdTab.click("#wikidata-search");
  await wdTab.waitForSelector("#wikidata-results .wikidata-hit");
  check("Wikidata hits listed in DİA's spelling, with their dates", (await wdTab.textContent("#wikidata-results")).includes("Hasan et-Turabi (1932-2016)") && (await wdTab.textContent("#wikidata-results")).includes("Wikidata: Hasan el-Turabi"), await wdTab.textContent("#wikidata-results"));
  await wdTab.click("#wikidata-results .wikidata-hit button");
  await wdTab.waitForTimeout(300);
  check("the added Wikidata person is chosen for the selection", (await wdTab.textContent("#candidates")).includes("Hasan et-Turabi") && (await wdTab.textContent("#candidates")).includes("kendi kaydınız") && !(await wdTab.isDisabled("#insert")), await wdTab.textContent("#candidates"));
  await wdTab.click("#insert");
  await wdTab.waitForTimeout(200);
  check("the added person links to its Wikidata item", (await wdTab.getAttribute("#detail-link", "href")) === "https://www.wikidata.org/wiki/Q469299" && (await wdTab.isVisible("#detail-link")));
  check("its date goes into the text", (await docText(wdTab)).includes("Hasan et-Türâbî (1932-2016)"), await docText(wdTab));
  await wdTab.close();
  const keyTab = await open("", "Ahmed Kemal bu yazıyı yazdı.", "Ahmed Kemal");
  if (EMBED) {
    await keyTab.click("#candidates button:has-text('Paragraf ve dipnotlarla')");
    await keyTab.waitForSelector("#candidates [role=status] p");
    check("paragraph only without WordApi 1.5", (await keyTab.textContent("#candidates [role=status]")).includes("Yalnız paragraf")
      && await keyTab.evaluate(() => !window.__doc.rangeReads));
  }
  await keyTab.focus("#candidate-0");
  await keyTab.keyboard.press("ArrowDown");
  await keyTab.keyboard.press("ArrowDown");
  const walked = await keyTab.evaluate(() => ({ rows: document.querySelectorAll("#candidates .candidate").length, focus: document.activeElement?.id, chosen: document.querySelector("#candidates .chosen")?.querySelector("input")?.id }));
  check("arrow keys walk the candidates without shortening the list", walked.rows === 5 && walked.focus === "candidate-2" && walked.chosen === "candidate-2", JSON.stringify(walked));
  await keyTab.keyboard.press("Enter");
  await keyTab.waitForTimeout(200);
  check("Enter on a candidate adds the date", (await docText(keyTab)).includes("Ahmed Kemal (ö. 1854-1910)") || (await docText(keyTab)).includes("Ahmed Kemal (1854-1910)"), await docText(keyTab));
  await keyTab.close();
  // Real Word refuses the ranges around some selections: the name is still read, and the ribbon's quick insert still works.
  const refusedTab = await open("?action=insert", "Gazzâlî bu görüşü savunur.", "Gazzâlî", { expandFails: true });
  check("name is read when Word refuses the text around the selection (ribbon quick insert)", (await docText(refusedTab)).includes("Gazzâlî (ö. 505/1111)"), `${await docText(refusedTab)} | ${await refusedTab.textContent("#message")}`);
  await refusedTab.close();
  // Word cannot read the selection at all: the plain selected text still finds the person.
  const plainTab = await open("?action=insert", "Gazzâlî bu görüşü savunur.", "Gazzâlî", { selectionFails: true });
  const plain = (await plainTab.textContent("#view-secili")).replace(/\s+/g, " ");
  check("person found from the plain selected text when Word refuses the selection", plain.includes("505/1111") && !plain.includes("Metinde bir şahıs adı seçin"), `${plain.slice(0, 200)} | ${await plainTab.textContent("#message")}`);
  await plainTab.close();
  {
    const tab = await open("", "Zerkeşî burada.", "Zerkeşî", { zerkesi: true });
    await tab.check("#candidate-0");
    await tab.click("#insert");
    await tab.waitForFunction(() => window.__doc.text.includes("(ö."));
    const text = await docText(tab);
    check("validated selection survives final sync and Ekle writes once at the selected name",
      text === "Zerkeşî (ö. 794/1392) burada.", text);
    await tab.close();
  }
  // Word can return an empty Range without throwing even when a name is highlighted.
  {
    const sample = "Zerkeşî, bazı usûlcülerin görüşünü aktarır. Gazzâlî";
    const empty = await open("?action=insert", sample, "Zerkeşî", { emptyRange: true, zerkesi: true });
    const candidates = await empty.textContent("#candidates");
    check("empty Range still lists both Zerkeşî candidates without writing", (await empty.textContent("#selected-name")) === "Zerkeşî" && candidates.includes("Bedreddin") && candidates.includes("Şemseddin") && (await docText(empty)) === sample, candidates);
    await empty.evaluate(() => window.__select(0, 0));
    await empty.waitForTimeout(400);
    await empty.click("#search-by-name");
    await empty.fill("#search-query", "Zerkeşî");
    await empty.press("#search-query", "Enter");
    check("manual search works with no selection", (await empty.textContent("#search-results")).includes("Bedreddin"));
    await empty.click("#back");
    await empty.waitForTimeout(300);
    await empty.evaluate(() => { window.__doc.sel = [0, 7]; });
    await empty.click("#read-again");
    await empty.waitForSelector("#candidate-0");
    check("retry reads a selection even without a change event", (await empty.textContent("#selected-name")) === "Zerkeşî");
    await empty.evaluate(() => { window.__doc.deferPlain = true; window.__doc.sel = [0, 0]; });
    await empty.click("#read-again");
    await empty.waitForFunction(() => !!window.__doc.reply);
    const calls = await empty.evaluate(() => { window.__doc.emptyRange = false; return window.__doc.plainReads; });
    await select(empty, "Gazzâlî");
    await empty.evaluate(() => window.__doc.reply());
    await empty.waitForTimeout(100);
    check("late empty reply cannot erase a newer selection and normal reads skip fallback", (await empty.textContent("#selected-name")) === "Gazzâlî" && (await empty.evaluate(() => window.__doc.plainReads)) === calls);
    await empty.close();
  }
  // İsim yazımı with a double-click selection (the name and the space after it).
  const spellTab = await open("", "Bu konuda Gazali'nin eseri önemlidir.", "Gazali'nin ");
  await spellTab.check("#candidate-0");
  await spellTab.selectOption("#spelling", "Gazzâlî");
  await spellTab.click("#respell");
  await spellTab.waitForTimeout(300);
  check("İsim yazımı works when the space after the name is selected too", (await docText(spellTab)) === "Bu konuda Gazzâlî'nin eseri önemlidir.", await docText(spellTab));
  await spellTab.close();
  check("settings summary at the top", (await page.textContent("#settings-summary")) === "Kısaltma: ö. · Yalnız ilk kullanım · Ad biçimi: Her seferinde sor");

  await select(page, "Gazzâlî");
  check("single strong candidate chosen", await page.isEnabled("#insert"));
  await page.click("#insert");
  await page.waitForTimeout(200);
  check("date inserted at first mention", (await docText(page)).startsWith("Gazzâlî (ö. 505/1111) bu görüşü"), await docText(page));
  check("hidden tagged control", await page.evaluate(() => window.__doc.controls[0]?.appearance === "Hidden" && /^vefeyat:date:[0-9a-f]{8}$/.test(window.__doc.controls[0].tag)));

  await select(page, "Gazzâlî", 1);
  await page.click("#insert");
  await page.waitForTimeout(300);
  check("a person who already has a date gets no second one", (await page.isVisible("#dated")) && (await page.isHidden("#earlier")) && (await page.isHidden("#move-date")) && (await page.textContent("#dated-text")).includes("(ö. 505/1111)"), await page.textContent("#dated-text"));
  check("nothing written for the second mention", !(await docText(page)).includes("Gazzâlî (ö. 505/1111) der"), await docText(page));
  await page.click("#goto-dated");
  await page.waitForTimeout(200);
  check("Tarihe git selects the dated mention", (await page.evaluate(() => window.__doc.sel[0])) === 0 && (await page.isHidden("#dated")));

  await select(page, "Gazzâlî", 0);
  await page.click("#insert");
  await page.waitForTimeout(200);
  check("existing date is not duplicated", (await page.textContent("#message")).includes("zaten katalogdakiyle aynı") && (await docText(page)).split("(ö. 505/1111)").length === 2, await docText(page));

  await select(page, "Gazali'nin");
  const weak = (await page.textContent("#view-secili")).replace(/\s+/g, " ");
  check("weak spelling is not chosen automatically (at most suggested from the document, to verify)", !(await page.isVisible("#details")) || weak.includes("doğrulayın"), weak.slice(0, 300));
  await page.check("#candidate-0");
  const options = await page.$$eval("#spelling option", (o) => o.map((x) => x.value));
  check("spelling suggestion offered", options[0] === "" && options[1] === "Gazzâlî", options.join(" | "));
  check("current spelling is what is selected; nothing to change yet", (await page.isDisabled("#respell")) && (await page.$eval("#spelling", (e) => e.selectedOptions[0].textContent)).startsWith("Gazali'nin"));
  check("chosen candidate is marked", (await page.textContent(".candidate.chosen")).includes("seçili"));
  await page.selectOption("#spelling", "Gazzâlî");
  check("picking a spelling shows what will be written", (await page.textContent("#spelling-preview")).includes("Gazali'nin → Gazzâlî'nin") && !(await page.isDisabled("#respell")));
  await page.click("#respell");
  await page.waitForTimeout(300);
  check("no offer when the spelling is nowhere else", await page.isHidden("#respell-confirm"));
  check("spelling replaced with ending kept", (await docText(page)).includes("Gazzâlî'nin eseri"), await docText(page));

  // Ribbon Tercihler menus write document settings through the function file.
  {
  const commands = await open("", "", "", { page: "commands.html" });
  await commands.waitForFunction(() => typeof window.set_prefix_v === "function");
  const done = await commands.evaluate(() => new Promise((resolve) => window.set_prefix_v({ completed: () => resolve(window.__doc.settings["vefeyat.prefix"]) })));
  check("Kısaltma menu stores the setting", done === "v");
  check("all 19 setting commands registered", (await commands.evaluate(() => Object.keys(window).filter((k) => k.startsWith("set_")).length)) === 19);
  await commands.close();
  }

  await page.evaluate(() => { window.__doc.settings["vefeyat.prefix"] = "v"; window.__doc.settings["vefeyat.nameForm"] = "full"; });
  await select(page, "Râzî");
  check("window shows changed settings", (await page.textContent("#settings-summary")).includes("Kısaltma: v.") && (await page.textContent("#settings-summary")).includes("Tam / uzun ad"));
  const candidates = await page.$$eval("#candidates .candidate strong", (n) => n.map((x) => x.textContent));
  check("homonyms listed, well-known first", candidates[0]?.startsWith("Fahreddin er-Râzî") && candidates.length === 2, candidates.join(" | "));
  check("choice required for homonyms", !(await page.isEnabled("#insert")));
  await page.check("#candidate-0");
  check("chosen candidate shown alone, others behind a link", (await page.$$("#candidates .candidate")).length === 1 && (await page.textContent("#candidates .more-candidates")).includes("Diğer adayları göster (1)"));
  await page.click("#candidates .more-candidates");
  check("other candidates open on request", (await page.$$("#candidates .candidate")).length === 2);
  await page.click("#candidates .more-candidates");
  check("Ad biçimi puts the full name first", (await page.$$eval("#spelling option", (o) => o[1]?.textContent ?? "")).includes("Tam / uzun ad"));
  if (shotPath) await page.screenshot({ path: shotPath, fullPage: true });
  await page.click("#insert");
  await page.waitForTimeout(200);
  check("Kısaltma applied to the new date", (await docText(page)).includes("Râzî (v. 606/1210) de"), await docText(page));
  check("no page errors", errors.length === 0, errors.join("; "));
  await page.close();

  // Tarih ekleme setting.
  let tab = await open("", "Gazzâlî önce. Sonra Gazzâlî.", "Gazzâlî", { last: true, settings: { "vefeyat.scope": "none" } });
  await tab.click("#insert");
  await tab.waitForTimeout(200);
  check("Yalnız denetle never writes", (await tab.textContent("#message")).includes("Yalnız denetle") && (await docText(tab)) === "Gazzâlî önce. Sonra Gazzâlî.");
  await tab.close();
  tab = await open("", "Gazzâlî önce. Sonra Gazzâlî.", "Gazzâlî", { last: true, settings: { "vefeyat.scope": "all" } });
  await tab.click("#insert");
  await tab.waitForTimeout(200);
  check("Bütün kullanımlar skips the earlier-mention warning", (await docText(tab)) === "Gazzâlî önce. Sonra Gazzâlî (ö. 505/1111).", await docText(tab));
  await tab.close();

  // A pane opened from Word's cache reloads itself once when a newer build is published (Künye does this itself).
  if (!EMBED) {
    const page = await context.newPage();
    page.on("pageerror", (error) => errors.push(error.message));
    await page.route("https://appsforoffice.microsoft.com/**", (route) => route.fulfill({ contentType: "text/javascript", body: FAKE_OFFICE }));
    await page.route("**/version.json*", (route) => route.fulfill({ contentType: "application/json", body: JSON.stringify({ version: "9.9.9.9" }) }));
    await page.goto(`${base}taskpane.html?view=yardim`);
    await page.waitForURL(/_v=9\.9\.9\.9/, { timeout: 5000 });
    await page.waitForTimeout(800);
    const url = page.url();
    check("stale pane reloads once with the new version", url.includes("_v=9.9.9.9") && url.includes("view=yardim") && (await page.textContent("#message")).includes("eski kopyayı"), url);
    await page.close();
  }
  // Kendi şahıslarım: a name the catalog lacks is added from the selected-name window and then dated.
  tab = await open("", "Asım Köksal bu konuyu inceler.", "Asım Köksal");
  await tab.waitForSelector("#candidates button");
  await tab.click("#candidates button");
  await tab.waitForSelector("#view-katalog:not([hidden])");
  const prefilled = await tab.inputValue("#local-short");
  await tab.fill("#local-date", "1913-1998");
  await tab.fill("#local-description", "Tarihçi");
  await tab.click("#local-add");
  await tab.waitForFunction(() => (window.__doc.settings["vefeyat.persons"] || "").includes("Asım Köksal"));
  // Inside Künye the own records are in the single list "Şahıslarım" (drawn by Künye once the window is open).
  if (EMBED) await tab.waitForSelector("#own-list li:has-text('Asım Köksal')", { timeout: 5000 }).catch(() => {});
  const ownList = await tab.textContent(EMBED ? "#own-persons" : "#locals-list");
  check("own person added from the selected-name window", prefilled === "Asım Köksal" && ownList.includes("(1913-1998)") && (!EMBED || ownList.includes("kendi kaydı")), ownList);
  const ownSelector = EMBED ? "#own-list li" : "#locals-list li";
  const ownRow = tab.locator(ownSelector).filter({ hasText: "Asım Köksal" }).first();
  const oldKP = await ownRow.getAttribute("data-id");
  const seed = () => tab.evaluate(() => JSON.parse(window.__doc.settings["vefeyat.persons"])[0].identity);
  const oldSeed = await seed();
  await ownRow.getByText("Düzenle", { exact: true }).click();
  await tab.fill("#local-date", "1912-1998");
  await tab.click("#local-add");
  await ownRow.filter({ hasText: "1912-1998" }).waitFor();
  check("local date correction keeps the original identity", !!oldSeed && oldSeed === await seed() && (!EMBED || (oldKP?.startsWith("KP-") && oldKP === await ownRow.getAttribute("data-id"))));
  await ownRow.getByText("Düzenle", { exact: true }).click();
  await tab.fill("#local-date", "1913-1998");
  await tab.click("#local-add");
  await ownRow.filter({ hasText: "1913-1998" }).waitFor();
  await tab.evaluate(() => history.replaceState(null, "", "?action=insert"));
  await tab.reload();
  await tab.waitForFunction(() => window.__doc.text.includes("1998"), null, { timeout: 5000 }).catch(() => {});
  check("own person is dated like a catalog entry", (await docText(tab)) === "Asım Köksal (1913-1998) bu konuyu inceler.", await docText(tab));
  await tab.close();
  // Ribbon buttons.
  tab = await open("?action=insert", "İlk kez Gazzâlî burada.", "Gazzâlî");
  check("ribbon insert writes at once when unambiguous", (await docText(tab)) === "İlk kez Gazzâlî (ö. 505/1111) burada.", await docText(tab));
  await tab.close();
  // The first click dates Gazzâlî. Word then omits the change event entirely.
  {
    const follow = await open("?action=insert", "Gazzâlî burada. Zerkeşî ve Pezdevî.", "Gazzâlî", { zerkesi: true });
    const dated = await docText(follow);
    const silentSelect = async (name) => follow.evaluate((name) => {
      const at = window.__doc.text.indexOf(name);
      window.__doc.sel = [at, at + name.length];
    }, name);
    const started = Date.now();
    await silentSelect("Zerkeşî");
    await follow.waitForFunction(() => document.getElementById("selected-name")?.textContent === "Zerkeşî", null, { timeout: 4500 });
    console.log("    Bildirimsiz seçim (ms)", Date.now() - started);
    const names = await follow.textContent("#candidates");
    check("after a date, the open pane follows a silent selection without another ribbon command",
      dated.includes("505/1111") && names.includes("Bedreddin") && names.includes("Şemseddin") && (await docText(follow)) === dated);
    await follow.check("#candidate-1");
    await follow.waitForTimeout(1200);
    check("unchanged selection keeps the chosen person", await follow.isChecked("#candidate-1"));
    await select(follow, "Pezdevî");
    check("next normal selection still updates the pane without writing", (await follow.textContent("#selected-name")) === "Pezdevî" && (await docText(follow)) === dated);
    if (EMBED) await follow.raw.click("#tab-atif");
    else await follow.click("#search-by-name");
    await silentSelect("Zerkeşî");
    const reads = await follow.evaluate(() => window.__doc.plainReads);
    await follow.waitForTimeout(1500);
    check("no background selection reads outside the selected-name view", (await follow.evaluate(() => window.__doc.plainReads)) === reads);
    await follow.close();
  }
  // Keyboard-shortcut manifest: buttons and the shortcut are functions in the open pane.
  tab = await open("", "Giriş. İlk kez Gazzâlî burada.");
  await select(tab, "Gazzâlî");
  const completed = await tab.evaluate(() => new Promise((resolve) => window.go_action_insert({ completed: () => resolve(true) })));
  await tab.waitForTimeout(500);
  check("shortcut function shows the pane and inserts the date", completed && (await tab.evaluate(() => window.__shown)) === 1 && (await docText(tab)) === "Giriş. İlk kez Gazzâlî (ö. 505/1111) burada.", await docText(tab));
  await tab.evaluate(() => window.go_view_dokum(undefined));
  await tab.waitForTimeout(500);
  check("ribbon function switches the open pane to Şahıs dökümü", await tab.isVisible("#view-dokum"));
  await tab.evaluate(() => new Promise((resolve) => window.set_prefix_v({ completed: resolve })));
  check("Tercihler functions also live in the pane", (await tab.evaluate(() => window.__doc.settings["vefeyat.prefix"])) === "v");
  await tab.waitForSelector("#prefix-offer:not([hidden])", { timeout: 3000 }).catch(() => {});
  check("Kısaltma change offers to convert the document's dates", (await tab.textContent("#prefix-offer-text")).includes("1 Vefeyât tarihi"), await tab.textContent("#prefix-offer-text"));
  await tab.click("#prefix-convert");
  await tab.waitForTimeout(400);
  check("dates converted to the new Kısaltma", (await docText(tab)) === "Giriş. İlk kez Gazzâlî (v. 505/1111) burada.", await docText(tab));
  await tab.close();
  // A date already after the name: Güncelle.
  tab = await open("", "Gazzâlî (ö. 505/1112) der.", "Gazzâlî");
  await tab.click("#insert");
  await tab.waitForTimeout(300);
  check("existing different date offers Güncelle", await tab.isVisible("#existing") && (await tab.textContent("#existing-text")).includes("(ö. 505/1111)"));
  await tab.click("#update-date");
  await tab.waitForTimeout(300);
  check("Güncelle replaces the written date with a Vefeyât date", (await docText(tab)) === "Gazzâlî (ö. 505/1111) der." && (await tab.evaluate(() => window.__doc.controls.filter((c) => c.range.e > c.range.s && c.tag.startsWith("vefeyat:date:")).length)) === 1, await docText(tab));
  await tab.evaluate(() => { window.__doc.settings["vefeyat.prefix"] = "v"; });
  await select(tab, "Gazzâlî");
  await tab.click("#insert");
  await tab.waitForTimeout(300);
  await tab.click("#update-date");
  await tab.waitForTimeout(300);
  check("Güncelle on a Vefeyât date replaces it with its control", (await docText(tab)) === "Gazzâlî (v. 505/1111) der." && (await tab.evaluate(() => window.__doc.controls.filter((c) => c.range.e > c.range.s).length)) === 1, await docText(tab));
  await select(tab, "Gazzâlî");
  await tab.click("#insert");
  await tab.waitForTimeout(300);
  await tab.close();
  // A long thesis: Şahıs dökümü must not freeze the window (work is handed back to the browser).
  {
    const names = ["Gazzâlî", "Fahreddin er-Râzî", "İbn Sînâ", "Cüveynî", "Şâfiî", "Zemahşerî"];
    const filler = "Fıkıh usûlünün mahiyetine ilişkin görüşler, usûlcülerin bu ilim için yaptıkları tariflerden de anlaşılabilir.";
    const big = Array.from({ length: 3000 }, (_, k) => `${filler} ${names[k % names.length]} bu konuda şöyle der${k % 3 ? "" : " (1993: 45)"}. ${filler}`).join("\r");
    tab = await open("", big);
    await tab.waitForTimeout(1500);
    await tab.evaluate(() => {
      window.__longest = 0;
      let last = performance.now();
      window.__beat = setInterval(() => { const now = performance.now(); window.__longest = Math.max(window.__longest, now - last); last = now; }, 10);
    });
    const t0 = Date.now();
    await tab.evaluate(() => window.go_view_dokum(undefined));
    await tab.waitForFunction(() => /\d+ geçiş/.test(document.getElementById("inventory-summary")?.textContent ?? ""), null, { timeout: 60000 });
    const took = Date.now() - t0;
    const longest = await tab.evaluate(() => { clearInterval(window.__beat); return Math.round(window.__longest); });
    console.log(`    3000 paragraf: döküm ${took} ms, en uzun donma ${longest} ms`);
    check("long thesis: inventory keeps the window responsive", longest < 1000, `${longest} ms`);
    await tab.close();
  }
  // The date stands on a later mention: it moves to the selected, earlier one.
  tab = await open("", "Önce Gazzâlî der.\rSonra Gazzâlî (ö. 505/1111) yazar.", "Gazzâlî");
  await tab.click("#insert");
  await tab.waitForTimeout(400);
  check("an earlier mention offers to move the date here", (await tab.isVisible("#dated")) && (await tab.isVisible("#move-date")), await tab.textContent("#dated-text"));
  await tab.click("#move-date");
  await tab.waitForTimeout(400);
  check("Tarihi buraya taşı: one date, at the first mention", (await docText(tab)) === "Önce Gazzâlî (ö. 505/1111) der.\rSonra Gazzâlî yazar.", await docText(tab));
  await tab.close();
  // Şahıs dökümü süzgeci and name search.
  // Word refuses reading the citations: the inventory is still made (the names in citations are not told apart then).
  tab = await open("?view=dokum", "Gazzâlî der.\rSonra Gazali'nin eseri.\rFahreddin er-Râzî (ö. 606/1210) de.", "", { citationsFail: true });
  const refusedRows = await tab.waitForFunction(() => document.querySelectorAll("#inventory-list li").length === 3, null, { timeout: 5000 }).then(() => true, () => false);
  check("Şahıs dökümü is made when Word refuses reading the citations", refusedRows, await tab.textContent("#message"));
  await tab.close();
  tab = await open("?view=dokum", "Gazzâlî der.\rSonra Gazali'nin eseri.\rFahreddin er-Râzî (ö. 606/1210) de.");
  await tab.waitForFunction(() => document.querySelectorAll("#inventory-list li").length === 3);
  const filterLabels = await tab.$$eval("#inventory-filter option", (o) => o.map((x) => x.textContent));
  await tab.selectOption("#inventory-filter", "undated");
  const undated = await tab.$$eval("#inventory-list li strong", (n) => n.map((x) => x.textContent));
  await tab.selectOption("#inventory-filter", "all");
  await tab.fill("#inventory-search", "gazali");
  await tab.waitForTimeout(400);
  const searched = await tab.$$eval("#inventory-list li strong", (n) => n.map((x) => x.textContent));
  check("Şahıs dökümü filters by status and searches by name", filterLabels[0] === "Tümü (3)" && undated.join() === "Gazzâlî" && searched.join() === "Gazzâlî,Gazali'nin", `${filterLabels} | ${undated} | ${searched}`);
  await tab.close();
  // One choice for every uncertain mention of the same spelling.
  tab = await open("", "Râzî der.\rSonra Râzî'nin eseri.\rRâzî yine der.", "Râzî");
  check("apply-to-all appears once a bearer is chosen among several", (await tab.isHidden("#apply-all")));
  await tab.check("#candidate-1");
  await tab.click("#apply-all");
  await tab.waitForTimeout(500);
  check("apply-to-all confirms every uncertain mention of the spelling", (await tab.textContent("#message")).includes("3 belirsiz geçişi") && Object.keys(JSON.parse(await tab.evaluate(() => window.__doc.settings["vefeyat.confirmations"] ?? "{}"))).length === 3, await tab.textContent("#message"));
  await tab.evaluate(() => window.go_view_dokum(undefined));
  await tab.waitForFunction(() => /geçiş/.test(document.getElementById("inventory-summary")?.textContent ?? ""));
  check("the inventory takes the confirmations", (await tab.textContent("#inventory-summary")).includes("0 doğrulanacak"), await tab.textContent("#inventory-summary"));
  await tab.close();
  // İsim yazımı → Tümünü değiştir: every mention of this spelling of this person, endings kept, in notes too.
  tab = await open("", "Gazzâlî der.\rSonra Gazali'nin eseri.\rGazali yine der; Gazali'ye göre.\rKAYNAKÇA\rGazali, Ebû Hâmid. el-Mustasfâ. Beyrut 1993.", "Gazali'nin", { api: ["WordApi 1.5"], notes: [{ kind: "foot", para: 1, text: "Gazali, el-Mustasfâ'da da böyle der." }] });
  await tab.waitForTimeout(300);
  if (await tab.isHidden("#details")) await tab.check("#candidate-0");
  await tab.selectOption("#spelling", "Gazzâlî");
  await tab.click("#respell-all");
  await tab.waitForSelector("#respell-confirm:not([hidden])", { timeout: 5000 }).catch(() => {});
  const plan = await tab.textContent("#respell-confirm-text");
  check("Tümünü değiştir says how many mentions change before doing it", plan.includes("belgede 5 geçiş değişecek (1 tanesi dipnot/sonnotta, 1 tanesi atıf ya da kaynakçada)") && (await docText(tab)).includes("Gazali'nin"), plan);
  await tab.click("#respell-all-go");
  await tab.waitForTimeout(500);
  const notesText = await tab.evaluate(() => window.__doc.notes.map((n) => n.text).join(" | "));
  check("Tümünü değiştir changes every mention, endings kept, citations in notes too", (await docText(tab)) === "Gazzâlî der.\rSonra Gazzâlî'nin eseri.\rGazzâlî yine der; Gazzâlî'ye göre.\rKAYNAKÇA\rGazzâlî, Ebû Hâmid. el-Mustasfâ. Beyrut 1993." && notesText.includes("Gazzâlî, el-Mustasfâ"), `${await docText(tab)} || ${notesText} || ${await tab.textContent("#message")}`);
  await tab.close();
  // Değiştir, then the rest: the same spelling elsewhere is counted and changed at one click; Künye's own citation is neither counted nor changed.
  {
    const cited = "Gazali, el-Mustasfâ, 45.";
    const text = `Gazzâlî der.\rSonra Gazali'nin eseri.\rGazali yine der; Gazali'ye göre. ${cited}\rGazâlî başka yazımdır.`;
    const at = text.indexOf(cited);
    tab = await open("", text, "Gazali'nin", { api: ["WordApi 1.5"], controls: [[at, at + cited.length, "DERKENAR:C:abc"]], notes: [{ kind: "foot", para: 1, text: "Gazali da böyle der." }] });
    await tab.waitForTimeout(300);
    if (await tab.isHidden("#details")) await tab.check("#candidate-0");
    await tab.selectOption("#spelling", "Gazzâlî");
    await tab.click("#respell");
    await tab.waitForSelector("#respell-confirm:not([hidden])", { timeout: 5000 }).catch(() => {});
    await tab.waitForTimeout(500);
    const offer = await tab.textContent("#respell-confirm");
    check("Değiştir offers the other mentions with their count", (await tab.isVisible("#respell-confirm")) && offer.includes('belgede 4 yerde daha farklı yazılmış: "Gazali", "Gazâlî"') && offer.includes("1 tanesi dipnot/sonnotta") && offer.includes("Künye atıflarındaki 1 yer") && offer.includes("Tümünü değiştir (4)"), offer);
    check("nothing else is changed before the click", (await docText(tab)).includes("Gazali yine der"), await docText(tab));
    if (process.env.SHOT_RESPELL) await tab.screenshot({ path: process.env.SHOT_RESPELL });
    await tab.click("#respell-all-go");
    await tab.waitForTimeout(500);
    const notes = await tab.evaluate(() => window.__doc.notes.map((n) => n.text).join(" | "));
    check("the rest is changed at one click, Künye's citation left as it is", (await docText(tab)) === `Gazzâlî der.\rSonra Gazzâlî'nin eseri.\rGazzâlî yine der; Gazzâlî'ye göre. ${cited}\rGazzâlî başka yazımdır.` && notes.includes("Gazzâlî da böyle"), `${await docText(tab)} | ${notes} | ${await tab.textContent("#message")}`);
    check("the offer is gone afterwards", await tab.isHidden("#respell-confirm"));
    await (tab.raw ?? tab).close();
  }
  // Sorun bildir: versions, settings and recent messages; never the document text.
  tab = await open("?view=yardim", "Gizli tez metni: Gazzâlî der.", "Gazzâlî");
  await tab.fill("#report-note", "Tarih eklenmedi.");
  await tab.waitForTimeout(200);
  const report = await tab.inputValue("#report-text");
  check("Sorun bildir lists version, settings and the note, not the document text", report.includes("Ne oldu: Tarih eklendi".slice(0, 10)) && report.includes("Vefeyât: ") && report.includes("Ayarlar: Kısaltma") && report.includes("Tarih eklenmedi.") && !report.includes("Gizli tez metni"), report.slice(0, 300));
  await tab.click("#report-mail").catch(() => {});
  check("e-mail link goes to the beta address", (await tab.getAttribute("#report-mail", "href")).startsWith("mailto:apoyraz@cumhuriyet.edu.tr?subject="));
  await tab.close();
  // A title before the name: found without it, kept when the spelling changes.
  tab = await open("", "Gazzâlî der.\rSonra İmam Gazali'nin eseri.", "İmam Gazali'nin");
  await tab.waitForTimeout(300);
  if (await tab.isHidden("#details")) await tab.check("#candidate-0");
  await tab.selectOption("#spelling", "Gazzâlî");
  check("a title before the name: the preview keeps it", (await tab.textContent("#spelling-preview")).includes("İmam Gazali'nin → İmam Gazzâlî'nin"), await tab.textContent("#spelling-preview"));
  await tab.click("#respell");
  await tab.waitForTimeout(300);
  check("Değiştir keeps the title", (await docText(tab)) === "Gazzâlî der.\rSonra İmam Gazzâlî'nin eseri.", await docText(tab));
  await tab.close();
  // Ek kataloglar: Durkheim comes from the field catalog; Gazzâlî stays DİA's.
  tab = await open("?view=katalog", "Durkheim ve Gazzâlî der.", "");
  await tab.waitForSelector("#extras:not([hidden])", { timeout: 3000 }).catch(() => {});
  check("extra catalogs are on from the first run", (await tab.isChecked("#extras-list input")) && (await tab.textContent("#catalog-status")).includes("+ 10 kişi ek kataloglardan"), await tab.textContent("#catalog-status"));
  await tab.uncheck("#extras-list input");
  await tab.waitForTimeout(600);
  const off = (await tab.textContent("#message")).includes("kataloğu çıkarıldı") && !(await tab.textContent("#catalog-status")).includes("ek kataloglardan");
  await tab.check("#extras-list input");
  await tab.waitForTimeout(600);
  check("an extra catalog can be turned off and on again", off && (await tab.textContent("#message")).includes("Deneme alanı kataloğu eklendi") && (await tab.textContent("#catalog-status")).includes("+ 10 kişi ek kataloglardan"), `${await tab.textContent("#message")} | ${await tab.textContent("#catalog-status")}`);
  await select(tab, "Durkheim");
  const durkheim = (await tab.textContent("#view-secili")).replace(/\s+/g, " ");
  check("a Wikidata person is found, with its source and link", durkheim.includes("Émile Durkheim") && durkheim.includes("Wikidata") && (await tab.textContent("#detail-link")) === "Wikidata kaydını aç", durkheim.slice(0, 200));
  await select(tab, "Gazzâlî");
  check("DİA is authoritative where the catalogs meet", (await tab.getAttribute("#detail-link", "href")).startsWith("https://islamansiklopedisi.org.tr/") && (await tab.$$("#candidates .candidate")).length === 1);
  await tab.close();
  // A double click selects the space after the name: the date still goes right after the name.
  tab = await open("", "Gazzâlî'nin farklı eserleri.", "Gazzâlî'nin ");
  await tab.click("#insert");
  await tab.waitForTimeout(300);
  check("date goes after the name, not after the selected space", (await docText(tab)) === "Gazzâlî'nin (ö. 505/1111) farklı eserleri.", await docText(tab));
  await tab.close();
  tab = await open("", "Gazzâlî'ninfarklı eserleri.", "Gazzâlî'nin");
  await tab.click("#insert");
  await tab.waitForTimeout(300);
  check("a space is kept between the date and the next word", (await docText(tab)) === "Gazzâlî'nin (ö. 505/1111) farklı eserleri.", await docText(tab));
  await tab.close();
  // Belge sağlığı: broken spacing around a Vefeyât date (old double-click bug).
  tab = await open("", "Gazzâlî'nin farklı eserleri.", "Gazzâlî'nin");
  await tab.click("#insert");
  await tab.waitForTimeout(300);
  await tab.evaluate(() => {
    // "Gazzâlî'nin (ö. 505/1111) farklı" → "Gazzâlî'nin  (ö. 505/1111)farklı"
    const c = window.__doc.controls.find((x) => x.range.e > x.range.s);
    window.__R(c.range.e, c.range.e + 1).delete();
    window.__R(c.range.s, c.range.s).insertText(" ", "Replace");
  });
  check("spacing broken as in the report", (await docText(tab)) === "Gazzâlî'nin  (ö. 505/1111)farklı eserleri.", await docText(tab));
  await tab.evaluate(() => window.go_view_saglik(undefined));
  await tab.waitForSelector("#spacing:not([hidden])", { timeout: 3000 }).catch(() => {});
  check("Belge sağlığı reports the broken spacing", (await tab.textContent("#spacing-text")).includes("1 tarihin çevresinde boşluk bozuk"), await tab.textContent("#spacing-text"));
  await tab.click("#spacing-fix");
  await tab.waitForTimeout(500);
  check("Boşlukları düzelt restores one space on each side", (await docText(tab)) === "Gazzâlî'nin (ö. 505/1111) farklı eserleri." && await tab.isHidden("#spacing"), await docText(tab));
  await tab.close();
  // The date deleted by hand leaves an empty control (Word shows its placeholder): removed right after the edit.
  tab = await open("", "Gazzâlî der.", "Gazzâlî", { api: ["WordApi 1.6"] });
  await tab.click("#insert");
  await tab.waitForTimeout(300);
  await tab.evaluate(() => {
    const c = window.__doc.controls.find((x) => x.range.e > x.range.s);
    window.__R(c.range.s, c.range.e).delete();
    c.range.s = c.range.e = window.__doc.text.indexOf(" der");
    for (const h of window.__doc.handlers.changed) h({ uniqueLocalIds: ["p0"] });
  });
  await tab.waitForTimeout(800);
  check("empty date control is removed right after the edit", (await tab.evaluate(() => window.__doc.controls.filter((c) => c.range.s >= 0).length)) === 0 && (await docText(tab)) === "Gazzâlî der.", await docText(tab));
  await tab.close();
  tab = await open("", "Gazzâlî (ö. 505/1111) der.", "Gazzâlî");
  await tab.evaluate(() => { window.__doc.settings["vefeyat.prefix"] = "o"; });
  await select(tab, "Gazzâlî");
  await tab.click("#insert");
  await tab.waitForTimeout(300);
  check("same date: says it is already current", (await tab.textContent("#message")).includes("zaten katalogdakiyle aynı") && await tab.isHidden("#existing"));
  await tab.close();
  tab = await open("?view=kisayol", "Metin.", "", { api: ["KeyboardShortcuts 1.1"] });
  await tab.waitForSelector("#shortcuts:not([hidden])", { timeout: 3000 }).catch(() => {});
  const keyOptions = await tab.$$eval("#shortcuts-list select[data-action=go_action_insert] option", (o) => o.map((x) => x.value));
  check("Klavye kısayolları lists conflicts and only free keys", (await tab.textContent("#shortcuts-summary")).includes("1 kısayol kullanılamıyor") && !keyOptions.includes("Alt+Shift+A") && !keyOptions.includes("Alt+Shift+Y") && keyOptions.includes("Alt+Shift+C"), keyOptions.slice(0, 5).join(","));
  check("another command's default key is never offered", !keyOptions.includes("Alt+Shift+B") && keyOptions.includes("Alt+Shift+C"), keyOptions.slice(0, 5).join(","));
  await tab.selectOption("#shortcuts-list select[data-action=go_action_insert]", "Alt+Shift+C");
  await tab.click("#shortcuts-save");
  await tab.waitForTimeout(300);
  check("chosen shortcut is saved in Word", (await tab.evaluate(() => window.__keys?.go_action_insert)) === "Alt+Shift+C");
  await tab.click("#shortcuts-reset");
  await tab.waitForTimeout(300);
  check("reset returns every command to its default", (await tab.evaluate(() => Object.values(window.__keys).every((v) => v === null) && Object.keys(window.__keys).length === 6)));
  await tab.close();
  tab = await open("?view=tercihler", "Metin.");
  check("no shortcut section without shortcut support", await tab.isHidden("#shortcuts"));
  await tab.close();
  tab = await open("?action=insert", "Râzî der ki.", "Râzî");
  check("ribbon insert asks for a choice with homonyms", (await tab.textContent("#message")).includes("Birden fazla aday") && (await docText(tab)) === "Râzî der ki.");
  await tab.close();
  tab = await open("?action=insert", "Gazzâlî önce. Sonra Gazzâlî.", "Gazzâlî", { last: true });
  check("ribbon insert still warns about an earlier mention", (await tab.isVisible("#earlier")) && (await docText(tab)) === "Gazzâlî önce. Sonra Gazzâlî.");
  await tab.close();
  // A date written after an ambiguous name picks its bearer in the selected-name window.
  tab = await open("", "Bu konuda Râzî (ö. 313/925) farklı düşünür.", "Râzî");
  await tab.waitForSelector(".candidate.chosen");
  check("written date picks and marks the homonym", (await tab.textContent(".candidate.chosen")).includes("Ebû Bekir") && (await tab.textContent(".candidate.chosen")).includes("metindeki ölüm tarihine göre"), await tab.textContent(".candidate.chosen"));
  await tab.close();
  // Another person with the same short name earlier is no earlier mention.
  tab = await open("?action=insert", "Fahreddin er-Râzî tefsir yazdı. Ebû Bekir er-Râzî tıpta meşhurdur.", "Ebû Bekir er-Râzî");
  check("an earlier homonym does not count as an earlier mention", !(await tab.isVisible("#earlier")) && (await docText(tab)) === "Fahreddin er-Râzî tefsir yazdı. Ebû Bekir er-Râzî (ö. 313/925) tıpta meşhurdur.", await docText(tab));
  await tab.close();
  tab = await open("?tool=dizin");
  check("Teslim menu opens the tools window", (await tab.isVisible("#view-teslim")) && (await tab.getAttribute("#tool-dizin", "class")) === "focus" && (await tab.textContent("#view-title")) === "Teslim araçları");
  await tab.click("#run-tutarlilik");
  await tab.waitForSelector("#consistency-out:not([hidden])");
  check("Tutarlılık raporu runs on the document", ((await tab.textContent("#consistency-out")) ?? "").length > 0);
  await tab.click("#back");
  check("back returns to the selected name", await tab.isVisible("#view-secili"));
  await tab.close();
  tab = await open("?view=ara");
  await tab.fill("#search-query", "Râzî");
  await tab.click("#search-form button");
  await tab.waitForTimeout(200);
  const hits = await tab.$$eval("#search-results li strong", (n) => n.map((x) => x.textContent));
  check("Şahıs ara lists catalog matches", hits.length === 2 && hits[0].startsWith("Fahreddin er-Râzî"), hits.join(" | "));
  await tab.close();
  tab = await open("?view=tercihler");
  check("Tercihler window opens", (await tab.textContent("#view-title")) === "Tercihler" && (await tab.isVisible("#view-tercihler")));
  await tab.fill("#prefs-text", JSON.stringify({ format: "vefeyat-tercihler", version: 1, settings: { prefix: "v" }, spellings: {}, exclusions: ["deneme"], confirmations: {} }));
  await tab.click("#prefs-apply");
  await tab.waitForFunction(() => window.__doc.settings["vefeyat.prefix"] === "v");
  check("Tercihleri al applies settings and lists", (await tab.evaluate(() => window.__doc.settings["vefeyat.exclusions"])) === '["deneme"]');
  await tab.close();
  tab = await open("?view=saglik");
  await tab.waitForFunction(() => !document.getElementById("health-summary").textContent.startsWith("Denetleniyor"));
  check("Belge sağlığı reports the document's dates", (await tab.isVisible("#view-saglik")) && (await tab.textContent("#health-summary")).length > 0, await tab.textContent("#health-summary"));
  await tab.close();
  // A document from the VBA add-in: its ADDIN date field becomes a Vefeyât date.
  {
    const text = "Bu konuda Gazzâlî (ö. 505/1111) der ki.";
    const at = text.indexOf(" (ö.");
    tab = await open("?view=saglik", text, "", { fields: [{ code: " ADDIN Vefeyat.Date.D0123.P1 ", s: at, e: at + " (ö. 505/1111)".length }], api: ["WordApi 1.4"] });
    await tab.waitForSelector("#legacy:not([hidden])");
    await tab.click("#legacy-convert");
    await tab.waitForFunction(() => window.__doc.fields.every((f) => f.gone));
    const result = await tab.evaluate(() => ({ text: window.__doc.text, tags: window.__doc.controls.map((c) => c.tag + "=" + window.__doc.text.slice(c.range.s, c.range.e)) }));
    check("VBA dates are converted to Vefeyât dates", result.text === text && result.tags.length === 1 && result.tags[0].endsWith("= (ö. 505/1111)") && result.tags[0].startsWith("vefeyat:date:"), JSON.stringify(result));
  }
  await tab.close();
  // Toplu düzeltme inserts the first-mention date; history and health follow it.
  tab = await open("?view=toplu", "Gazzâlî der ki.\rSonra Gazzâlî yine der.");
  await tab.waitForFunction(() => !document.getElementById("bulk-summary").textContent.includes("hazırlanıyor"));
  const bulkItems = await tab.locator("#bulk-list li").count();
  await tab.click("#bulk-apply");
  await tab.waitForFunction(() => window.__doc.text.includes("(ö. 505/1111)"));
  // The history is written when the whole run is over.
  await tab.waitForFunction(() => (document.getElementById("message")?.textContent ?? "").includes("öneri uygulandı"), null, { timeout: 5000 }).catch(() => {});
  check("Toplu düzeltme adds only the first-mention date", bulkItems === 1 && (await docText(tab)) === "Gazzâlî (ö. 505/1111) der ki.\rSonra Gazzâlî yine der.", JSON.stringify(await docText(tab)));
  await tab.evaluate(() => { history.replaceState(null, "", "?view=gecmis"); });
  await tab.reload();
  await tab.waitForSelector("#view-gecmis:not([hidden])");
  await tab.locator("#history-list").getByText("Gazzâlî (ö. 505/1111)", { exact: false }).first().waitFor({ state: "attached", timeout: 5000 }).catch(() => {});
  check("İşlem geçmişi lists the change after reopening", ((await tab.textContent("#history-list")) ?? "").includes("Gazzâlî (ö. 505/1111)"));
  await tab.close();
  // Toplu düzeltme offers a wrong written date unchecked and corrects it once checked.
  tab = await open("?view=toplu", "Gazzâlî (ö. 506/1112) der ki.");
  await tab.waitForFunction(() => !document.getElementById("bulk-summary").textContent.includes("hazırlanıyor"));
  const fixUnchecked = !(await tab.isChecked("#bulk-list li input"));
  await tab.check("#bulk-list li input");
  await tab.click("#bulk-apply");
  await tab.waitForFunction(() => window.__doc.text.includes("505/1111"));
  check("a wrong written date is offered unchecked and corrected", fixUnchecked && (await docText(tab)) === "Gazzâlî (ö. 505/1111) der ki.", await docText(tab));
  await tab.close();
  // İlk geçiş bakımı: a new earlier mention receives the date, the later one loses it (with approval).
  tab = await open("?view=toplu", "Gazzâlî burada anılır.\rSonra Gazzâlî (ö. 505/1111) der ki.");
  await tab.waitForFunction(() => !document.getElementById("bulk-summary").textContent.includes("hazırlanıyor"));
  const moveOffered = (await tab.textContent("#bulk-summary")).includes("İlk geçiş değişikliği: 1") && (await tab.isChecked("#bulk-list li input"));
  await tab.click("#bulk-apply");
  await tab.waitForFunction(() => window.__doc.text.startsWith("Gazzâlî (ö."));
  check("a date moves to the new first mention once approved", moveOffered && (await docText(tab)) === "Gazzâlî (ö. 505/1111) burada anılır.\rSonra Gazzâlî der ki.", await docText(tab));
  await tab.close();
  // After an edit the window tells that a first mention moved (paragraph events, WordApi 1.6).
  tab = await open("", "Sonra Gazzâlî (ö. 505/1111) der ki.", "Gazzâlî", { api: ["WordApi 1.6"] });
  await tab.evaluate(() => window.__fireSelection?.());
  await tab.waitForTimeout(2600);
  await tab.evaluate(() => {
    window.__doc.text = "Gazzâlî burada anılır.\rSonra Gazzâlî (ö. 505/1111) der ki.";
    for (const h of window.__doc.handlers.added) h({ uniqueLocalIds: ["p0"] });
    window.__fireSelection?.();
  });
  await tab.waitForSelector("#firstuse-notice:not([hidden])", { timeout: 6000 }).catch(() => {});
  check("an edit that moves a first mention is reported", ((await tab.textContent("#firstuse-text")) ?? "").includes("Gazzâlî") && (await docText(tab)).includes("Sonra Gazzâlî (ö. 505/1111)"), await tab.textContent("#firstuse-text"));
  await tab.close();
  // Footnotes and endnotes (WordApi 1.5): read, selected, kept apart, and dated in their own right.
  {
    const notes = [
      { kind: "foot", para: 0, text: "Fahreddin er-Râzî de böyle der." },
      { kind: "end", para: 1, text: "Gazzâlî'nin görüşü için bk. Gazzâlî, el-Mustasfâ, I, 45." },
    ];
    tab = await open("?view=dokum", "Gazzâlî der.\rSonra başka bir konu.", "", { api: ["WordApi 1.5"], notes });
    await tab.waitForFunction(() => document.querySelectorAll("#inventory-list li").length === 3);
    const summary = await tab.textContent("#inventory-summary");
    const badges = await tab.$$eval("#inventory-list .badge", (b) => b.map((x) => x.textContent));
    check("footnotes and endnotes are read and labelled", summary.includes("okunan: 1 dipnot, 1 sonnot") && badges.join(",") === "Metin,Dipnot,Sonnot" && (await tab.textContent("#inventory-list")).includes("Gazzâlî'nin"), `${summary} | ${badges}`);
    await tab.click("#inventory-list li:nth-child(2)");
    await tab.waitForTimeout(300);
    const picked = await tab.evaluate(() => (window.__doc.selStory === window.__doc ? "main" : window.__doc.selStory.kind) + ":" + window.__doc.selStory.text.slice(...window.__doc.sel));
    check("a note row selects the name inside the note", picked === "foot:Fahreddin er-Râzî", picked);
    await tab.close();
  }
  {
    const notes = [
      { kind: "foot", para: 0, text: "Gazzâlî der." },
      { kind: "foot", para: 0, text: "Gazzâlî (ö. 505/1111) de der." },
    ];
    tab = await open("?view=toplu", "Gazzâlî (ö. 505/1111) metinde.", "", { api: ["WordApi 1.5"], notes });
    await tab.waitForFunction(() => !document.getElementById("bulk-summary").textContent.includes("hazırlanıyor"));
    const offered = (await tab.textContent("#bulk-summary")).includes("İlk geçiş değişikliği: 1");
    await tab.click("#bulk-apply");
    await tab.waitForFunction(() => window.__doc.notes[0].text.includes("505/1111"), null, { timeout: 5000 }).catch(() => {});
    const texts = await tab.evaluate(() => [window.__doc.text, ...window.__doc.notes.map((n) => n.text)]);
    check("notes keep their own first mention: the date moves inside the notes", offered && texts.join(" | ") === "Gazzâlî (ö. 505/1111) metinde. | Gazzâlî (ö. 505/1111) der. | Gazzâlî de der.", texts.join(" | "));
    await tab.close();
  }
  {
    const notes = [
      { kind: "foot", para: 0, text: "Gazzâlî der." },
      { kind: "foot", para: 0, text: "Sonra Gazzâlî de der." },
    ];
    tab = await open("", "Giriş paragrafı.", "", { api: ["WordApi 1.5"], notes });
    await tab.evaluate(() => {
      const note = window.__doc.notes[1];
      window.__doc.selStory = note;
      window.__doc.sel = [note.text.indexOf("Gazzâlî"), note.text.indexOf("Gazzâlî") + "Gazzâlî".length];
      window.__fireSelection();
    });
    await tab.waitForSelector("#details:not([hidden])");
    await tab.click("#insert");
    await tab.waitForTimeout(600);
    check("in a note, an earlier note mention is an earlier mention", (await tab.isVisible("#earlier")) && !(await tab.evaluate(() => window.__doc.notes[1].text.includes("("))));
    await tab.close();
  }
  {
    // A main-text mention before does not count for the first note mention: the date goes into the note.
    tab = await open("", "Gazzâlî metinde.", "", { api: ["WordApi 1.5"], notes: [{ kind: "foot", para: 0, text: "Gazzâlî der." }] });
    await tab.evaluate(() => {
      const note = window.__doc.notes[0];
      window.__doc.selStory = note;
      window.__doc.sel = [0, "Gazzâlî".length];
      window.__fireSelection();
    });
    await tab.waitForSelector("#details:not([hidden])");
    await tab.click("#insert");
    await tab.waitForFunction(() => window.__doc.notes[0].text.includes("505/1111"), null, { timeout: 5000 }).catch(() => {});
    check("the first note mention is dated although the main text named him before", !(await tab.isVisible("#earlier")) && (await tab.evaluate(() => window.__doc.notes[0].text)) === "Gazzâlî (ö. 505/1111) der.", await tab.evaluate(() => window.__doc.notes[0].text));
    await tab.close();
  }
  // Şahıs değil: the phrase leaves the inventory and appears in Belge istisnaları.
  tab = await open("", "Gazzâlî der ki.", "Gazzâlî");
  await tab.waitForSelector("#not-person:not([hidden])");
  await tab.click("#not-person");
  await tab.waitForSelector("#excluded-note:not([hidden])");
  await tab.evaluate(() => history.replaceState(null, "", "?view=istisna"));
  await tab.reload();
  await tab.waitForSelector("#view-istisna:not([hidden])");
  // The list is filled after the document settings are read: wait for it, not only for the view.
  await tab.waitForFunction(() => (document.querySelector("#exclusion-list")?.textContent ?? "").includes("gazzali"), null, { timeout: 5000 }).catch(() => {});
  check("Şahıs değil is stored as a document exclusion", ((await tab.textContent("#exclusion-list")) ?? "").includes("gazzali"), await tab.textContent("#exclusion-list"));
  await tab.evaluate(() => history.replaceState(null, "", "?view=kapsam"));
  await tab.reload();
  await tab.waitForFunction(() => !document.getElementById("coverage-list").textContent.includes("Okunuyor"));
  check("Denetim kapsamı reports scanned parts", ((await tab.textContent("#coverage-list")) ?? "").includes("Ana metin: 1 paragraf"), await tab.textContent("#coverage-list"));
  await tab.close();
  tab = await open("?action=dia", "Gazzâlî der ki.", "Gazzâlî");
  check("DİA maddesini aç offers the article link", (await tab.getAttribute("#detail-link", "href")) === "https://islamansiklopedisi.org.tr/gazzali");
  await tab.close();
  // Identity confirmations are remembered in the document.
  tab = await open("", "Giriş paragrafı.\rBu konuda Râzî de katılır.", "Râzî");
  await tab.check("#candidate-1");
  await tab.click("#insert");
  await tab.waitForTimeout(300);
  check("chosen homonym gets its date", (await docText(tab)).includes("Râzî (ö. 313/925) de"), await docText(tab));
  check("choice saved in the document", (await tab.evaluate(() => window.__doc.settings["vefeyat.confirmations"] || "")).includes("Ebû Bekir er-Râzî"));
  await select(tab, "Giriş");
  await select(tab, "Râzî");
  check("confirmed choice is preselected next time", (await tab.isChecked("#candidate-1")) && (await tab.textContent("#candidates")).includes("bu geçiş için onayladınız"));
  await tab.close();

  // Şahıs dökümü and Tüm belgeyi denetle on a whole document.
  tab = await open("?view=dokum", "Gazzâlî (ö. 506/1112) der ki.");
  await tab.waitForFunction(() => document.querySelectorAll("#inventory-list li").length > 0);
  check("a wrong written date is reported", (await tab.textContent("#inventory-summary")).includes("1 tarih uyarısı") && (await tab.textContent("#inventory-list")).includes("katalogdan farklı"), await tab.textContent("#inventory-summary"));
  await tab.close();
  // Katalogda yok → Wikidata'da toplu ara: the names no catalog has, looked up and added in one go.
  tab = await open("?view=dokum", "Gazzâlî der.\rDüşünür Hasan et-Türâbî bunu savundu.\rSonra düşünür Hasan et-Türâbî yine yazdı.");
  await tab.route("https://www.wikidata.org/**", (route) => route.fulfill({ contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify({ search: [{ id: "Q469299" }] }) }));
  await tab.route("https://query.wikidata.org/**", (route) =>
    route.fulfill({
      contentType: "application/sparql-results+json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({ results: { bindings: [{ p: { value: "http://www.wikidata.org/entity/Q469299" }, links: { value: "34" }, death: { value: "2016-03-05T00:00:00Z" }, dprec: { value: "11" }, birth: { value: "1932-02-01T00:00:00Z" }, bprec: { value: "11" }, tr: { value: "Hasan el-Turabi" }, en: { value: "Hasan al-Turabi" }, c: { value: "http://www.wikidata.org/entity/Q1049" }, ar: { value: "حسن الترابي" } }] } }),
    }),
  );
  await tab.waitForFunction(() => /geçiş/.test(document.getElementById("inventory-summary")?.textContent ?? ""));
  check("Şahıs dökümü offers Wikidata for names no catalog has", (await tab.isVisible("#wikidata-bulk")) && (await tab.textContent("#wikidata-bulk-summary")).includes("1 ad"), await tab.textContent("#wikidata-bulk-summary"));
  await tab.click("#wikidata-bulk-search");
  await tab.waitForSelector("#wikidata-bulk-0");
  const proposal = await tab.$eval("#wikidata-bulk-0", (s) => s.options[s.selectedIndex]?.textContent ?? "");
  check("a sure hit is proposed, in DİA's spelling with long vowels", proposal.startsWith("Hasan et-Turâbî (1932-2016)"), proposal);
  await tab.click("#wikidata-bulk-add");
  await tab.waitForFunction(() => !(document.getElementById("inventory-list")?.textContent ?? "").includes("Katalogda yok"), null, { timeout: 5000 }).catch(() => {});
  check("the added people are found in the document", (await tab.textContent("#inventory-list")).includes("Hasan et-Turâbî") && !(await tab.textContent("#inventory-list")).includes("Katalogda yok") && (await tab.isHidden("#wikidata-bulk")), await tab.textContent("#inventory-list"));
  await tab.close();
  // With paragraph events, a changed paragraph is read again by itself.
  tab = await open("?view=dokum", "Gazzâlî der.\rFahreddin er-Râzî der.", "", { api: ["WordApi 1.6"] });
  await tab.waitForFunction(() => document.querySelectorAll("#inventory-list li").length === 2);
  const runsBefore = await tab.evaluate(() => window.__doc.runs);
  await tab.click("#inventory-refresh");
  await tab.waitForTimeout(300);
  check("an unchanged document is not read again", (await tab.evaluate(() => window.__doc.runs)) === runsBefore, `${runsBefore} → ${await tab.evaluate(() => window.__doc.runs)}`);
  await tab.evaluate(() => {
    window.__doc.text = "Gazzâlî der.\rFahreddin er-Râzî ve Ebû Bekir er-Râzî der.";
    for (const h of window.__doc.handlers.changed) h({ uniqueLocalIds: ["p1"] });
  });
  await tab.click("#inventory-refresh");
  await tab.waitForFunction(() => document.querySelectorAll("#inventory-list li").length === 3);
  check("a changed paragraph is read again", ((await tab.textContent("#inventory-list")) ?? "").includes("Ebû Bekir er-Râzî"));
  await tab.evaluate(() => {
    window.__doc.text = "Yeni giriş.\rGazzâlî der.\rFahreddin er-Râzî ve Ebû Bekir er-Râzî der.\rSonra Gazzâlî de.";
    for (const h of window.__doc.handlers.added) h({ uniqueLocalIds: ["p3"] });
  });
  await tab.click("#inventory-refresh");
  await tab.waitForFunction(() => document.querySelectorAll("#inventory-list li").length === 4);
  check("an added paragraph means a full read", ((await tab.textContent("#inventory-list")) ?? "").includes("Sonra") || (await tab.$$eval("#inventory-list li", (l) => l.length)) === 4);
  await tab.close();
  const book = "Gazali bu görüşü savunur.\rGazzâlî (ö. 505/1111) ise farklı düşünür. Râzî de katılır.\rSonra Gazzâlî'nin talebeleri gelir.";
  tab = await open("?view=dokum", book);
  await tab.waitForFunction(() => document.querySelectorAll("#inventory-list li").length > 0);
  const listed = await tab.$$eval("#inventory-list li strong", (n) => n.map((x) => x.textContent));
  check("Şahıs dökümü lists every mention", listed.join("|") === "Gazali|Gazzâlî|Râzî|Gazzâlî'nin", listed.join("|"));
  check("inventory summary", (await tab.textContent("#inventory-summary")).startsWith("4 geçiş · 1 kesin şahıs · 1 doğrulanacak"), await tab.textContent("#inventory-summary"));
  {
    const [download] = await Promise.all([tab.waitForEvent("download", { timeout: 5000 }), tab.click("#inventory-xlsx")]);
    const saved = await download.path();
    const bytes = saved ? (await readFile(saved)).subarray(0, 2).toString() : "";
    check("Şahıs dökümü saves as an Excel file", download.suggestedFilename() === "Adsiz-belge-sahis-dokumu.xlsx" && bytes === "PK", download.suggestedFilename());
  }
  await tab.click("#inventory-list li:nth-child(3)");
  await tab.waitForTimeout(200);
  check("clicking a row selects it in the document", (await tab.evaluate(() => window.__doc.text.slice(...window.__doc.sel))) === "Râzî");
  await tab.click("#inventory-act");
  await tab.waitForTimeout(400);
  check("row action opens the selected-name window", (await tab.isVisible("#view-secili")) && (await tab.textContent("#selected-name")) === "Râzî");
  await tab.close();
  tab = await open("?view=denetim", book);
  await tab.waitForTimeout(400);
  check("audit visits mentions in order", (await tab.isVisible("#audit-bar")) && (await tab.textContent("#audit-position")).startsWith("Denetim: 1 / 3") && (await tab.textContent("#selected-name")) === "Gazali" && (await tab.textContent("#audit-position")).includes("kimlik belgedeki diğer geçişlerden"), await tab.textContent("#audit-position"));
  await tab.click("#audit-next");
  await tab.waitForTimeout(400);
  // The dated Gazzâlî is a repeat of the person met first as "Gazali": its date is out of place, so the audit stops.
  check("audit stops at a date given at a repeat mention", (await tab.textContent("#selected-name")) === "Gazzâlî" && (await tab.textContent("#audit-position")).startsWith("Denetim: 2 / 3") && (await tab.textContent("#audit-position")).includes("fazla tarih"), await tab.textContent("#audit-position"));
  await tab.click("#audit-next");
  await tab.waitForTimeout(400);
  check("audit moves to the next mention", (await tab.textContent("#selected-name")) === "Râzî" && (await tab.textContent("#audit-next")) === "Bitir");
  await tab.close();
  // Önceki geçişe git during an audit: the date goes to the earlier mention, and the audit goes on.
  tab = await open("?view=denetim", "Fahreddin er-Râzî der.\rEbû Bekir er-Râzî de.\rRâzî de katılır.\rGazzâlî yazar.");
  await tab.waitForTimeout(500);
  for (let k = 0; k < 2; k++) {
    await tab.click("#audit-next");
    await tab.waitForTimeout(400);
  }
  const fahr = await tab.$$eval("#candidates .candidate", (rows) => rows.find((r) => r.textContent.includes("Fahreddin"))?.querySelector("input")?.id ?? "");
  if (fahr) await tab.check(`#${fahr}`);
  await tab.click("#insert");
  await tab.waitForTimeout(400);
  check("audit: a choice with an undated earlier mention offers to go there", await tab.isVisible("#earlier"));
  await tab.click("#go-earlier");
  await tab.waitForTimeout(400);
  check("Önceki geçişe git shows the earlier mention in the window", (await tab.textContent("#selected-name")) === "Fahreddin er-Râzî" && !(await tab.isDisabled("#insert")), await tab.textContent("#selected-name"));
  await tab.click("#insert");
  await tab.waitForFunction(() => document.getElementById("selected-name")?.textContent === "Gazzâlî", null, { timeout: 4000 }).catch(() => {});
  check("the date goes to the earlier mention and the audit goes on", (await docText(tab)).startsWith("Fahreddin er-Râzî (ö. 606/1210) der.") && (await tab.textContent("#selected-name")) === "Gazzâlî" && (await tab.textContent("#audit-position")).startsWith("Denetim: 4 / 4"), `${await docText(tab)} | ${await tab.textContent("#selected-name")} | ${await tab.textContent("#audit-position")} | ${await tab.textContent("#message")}`);
  await tab.close();
  // Önceki geçişe git, then Sonraki without adding a date: the audit goes on from where it was.
  tab = await open("?view=denetim", "Fahreddin er-Râzî der.\rEbû Bekir er-Râzî de.\rRâzî de katılır.\rGazzâlî yazar.");
  await tab.waitForTimeout(500);
  for (let k = 0; k < 2; k++) {
    await tab.click("#audit-next");
    await tab.waitForTimeout(400);
  }
  const fahr2 = await tab.$$eval("#candidates .candidate", (rows) => rows.find((r) => r.textContent.includes("Fahreddin"))?.querySelector("input")?.id ?? "");
  if (fahr2) await tab.check(`#${fahr2}`);
  await tab.click("#insert");
  await tab.waitForTimeout(400);
  await tab.click("#go-earlier");
  await tab.waitForTimeout(400);
  await tab.click("#audit-next");
  await tab.waitForTimeout(500);
  check("after Önceki geçişe git, Sonraki goes on from the audit's place", (await tab.textContent("#selected-name")) === "Gazzâlî" && (await tab.textContent("#audit-position")).startsWith("Denetim: 4 / 4"), `${await tab.textContent("#selected-name")} | ${await tab.textContent("#audit-position")}`);
  await tab.close();
  // A second date for the same person (İlk kullanım): the audit stops there and offers to take it away.
  tab = await open("?view=denetim", "Fahreddin er-Râzî (ö. 606/1210) der.\rSonra Fahreddin er-Râzî (ö. 606/1210) yine der.\rGazzâlî yazar.");
  await tab.waitForTimeout(500);
  await tab.click("#audit-next");
  await tab.waitForTimeout(500);
  check("the audit stops at a repeat mention with a second date", (await tab.textContent("#audit-position")).includes("fazla tarih") && (await tab.isVisible("#extra-date")) && (await tab.textContent("#extra-date-text")).includes("ilk geçişinde"), `${await tab.textContent("#audit-position")}`);
  await tab.click("#drop-date");
  await tab.waitForFunction(() => document.getElementById("selected-name")?.textContent === "Gazzâlî", null, { timeout: 4000 }).catch(() => {});
  check("Buradaki tarihi kaldır takes the second date away and the audit goes on", (await docText(tab)) === "Fahreddin er-Râzî (ö. 606/1210) der.\rSonra Fahreddin er-Râzî yine der.\rGazzâlî yazar." && (await tab.textContent("#selected-name")) === "Gazzâlî", `${JSON.stringify(await docText(tab))} | ${await tab.textContent("#selected-name")}`);
  await tab.close();
  // Öz / Abstract: their names are not first mentions; the audit stops in the text itself.
  tab = await open("?view=denetim", "ÖZ\rBu çalışmada Gazzâlî ele alınmaktadır.\rAnahtar Kelimeler: Gazzâlî, bilgi.\rAbstract\rThis study is on Gazzâlî.\rKeywords: Ghazali.\rGİRİŞ\rGazzâlî bu konuyu işler.");
  await tab.waitForTimeout(500);
  const firstStop = await tab.evaluate(() => window.__doc.text.slice(0, window.__doc.sel[0]));
  check("Öz and Abstract are passed over: the first stop is in the text", firstStop.endsWith("GİRİŞ\r") && (await tab.textContent("#audit-position")).startsWith("Denetim: 1 / 1"), `${JSON.stringify(firstStop.slice(-30))} | ${await tab.textContent("#audit-position")}`);
  await tab.close();
  // An unknown name stops the audit once; Şahıs değil and Ölüm tarihi ekle move it on by themselves.
  tab = await open("?view=denetim", "Düşünür Hasan Mehmetoğlu der.\rSonra düşünür Hasan Mehmetoğlu yine der.\rGazzâlî de katılır.\rŞair Kara Kitap okur.\rŞair Kara Kitap yine okur.\rFahreddin er-Râzî yazar.");
  await tab.waitForTimeout(500);
  const stops = await tab.textContent("#audit-position");
  check("an unknown name stops the audit once, not at every mention", stops.startsWith("Denetim: 1 / 4") && (await tab.textContent("#selected-name")) === "Hasan Mehmetoğlu", stops);
  await tab.click("#audit-next");
  await tab.waitForTimeout(400);
  check("skipping an unknown name goes on to the next one", (await tab.textContent("#selected-name")) === "Gazzâlî" && (await tab.textContent("#audit-position")).startsWith("Denetim: 2 / 4"), await tab.textContent("#selected-name"));
  await tab.click("#insert");
  await tab.waitForFunction(() => document.getElementById("selected-name")?.textContent !== "Gazzâlî", null, { timeout: 4000 }).catch(() => {});
  check("Ölüm tarihi ekle moves the audit on by itself", (await docText(tab)).includes("Gazzâlî (ö. 505/1111) de") && (await tab.textContent("#selected-name")).startsWith("Kara") && (await tab.textContent("#audit-position")).startsWith("Denetim: 3 / 4"), `${await tab.textContent("#selected-name")} | ${await tab.textContent("#audit-position")}`);
  await tab.click("#not-person");
  await tab.waitForTimeout(500);
  check("Şahıs değil moves the audit on by itself (its stops leave the count)", (await tab.textContent("#selected-name")) === "Fahreddin er-Râzî" && (await tab.textContent("#audit-position")).startsWith("Denetim: 3 / 3"), `${await tab.textContent("#selected-name")} | ${await tab.textContent("#audit-position")}`);
  await tab.close();

  tab = await open("?view=yardim");
  check("Kılavuz opens the guide", await tab.isVisible("#view-yardim"));
  await tab.close();

  // Katalog: user's own CSV replaces the published one until reset.
  tab = await open("?view=katalog");
  check("catalog window shows the published catalog", (await tab.textContent("#catalog-status")).includes("eklentiyle gelen katalog"));
  await tab.setInputFiles("#catalog-file", { name: "benim.csv", mimeType: "text/csv", buffer: Buffer.from(CSV.split("\r\n").slice(0, 2).join("\r\n"), "utf8") });
  await tab.waitForTimeout(300);
  await tab.close();
  tab = await open("?view=katalog");
  check("user CSV persists", (await tab.textContent("#catalog-status")).includes("1 şahıs · sizin seçtiğiniz dosya: benim.csv"), await tab.textContent("#catalog-status"));
  await tab.click("#reset-catalog");
  await tab.waitForTimeout(300);
  check("reset returns to the published catalog", (await tab.textContent("#catalog-status")).includes("5 şahıs · eklentiyle gelen katalog"), await tab.textContent("#catalog-status"));
  await tab.close();

  // SMOKE_VIEWS=<folder>: a screenshot of every window at pane width, to look for cramped layouts.
  if (process.env.SMOKE_VIEWS) {
    const text = "Gazzâlî der.\rSonra Gazali'nin eseri ve Râzî.\rFahreddin er-Râzî (ö. 606/1210) de böyle der.";
    for (const query of ["?view=dokum", "?view=toplu", "?view=saglik", "?view=teslim", "?view=katalog", "?view=tercihler", "?view=yardim", "?view=ara", "?view=gecmis", "?view=kimlik", "?view=istisna", "?view=kapsam"]) {
      const shot = await open(query, text, "Râzî", { api: ["WordApi 1.6", "KeyboardShortcuts 1.1"] });
      await shot.waitForTimeout(800);
      await shot.screenshot({ path: `${process.env.SMOKE_VIEWS}/${query.slice(6)}.png`, fullPage: true });
      await shot.close();
    }
    console.log("views written");
  }
  // A name inside a Künye citation (a content control tagged DERKENAR:C:…): no date, no new spelling there.
  {
    const text = "Gazzâlî, el-Mustasfâ, 45.";
    const cite = await open("", text, "Gazzâlî", { controls: [[0, text.length, "DERKENAR:C:abc"]] });
    await cite.click("#insert");
    await cite.waitForTimeout(300);
    check("no death date inside a Künye citation", (await docText(cite)) === text && (await cite.textContent("#message")).includes("Künye atıfının içinde"), `${await docText(cite)} | ${await cite.textContent("#message")}`);
    await (cite.raw ?? cite).close();
  }

  // Şahıs dökümü counts a name inside a Künye citation but offers no date there; the first mention is the text's own.
  {
    const cited = "Yılmaz, Gazzâlî'de Akıl ve İman, İstanbul: Dergâh.";
    const text = `Bkz. ${cited}\rGazzâlî der.`;
    const inv = await open("?view=dokum", text, "", { controls: [[5, 5 + cited.length, "DERKENAR:C:abc"]] });
    await inv.waitForFunction(() => document.querySelectorAll("#inventory-list li").length === 2);
    const items = await inv.$$eval("#inventory-list li", (n) => n.map((x) => x.textContent));
    await inv.selectOption("#inventory-filter", "undated");
    const undated = await inv.$$eval("#inventory-list li", (n) => n.map((x) => x.textContent));
    check("Şahıs dökümü marks a name in a Künye citation and dates the text's own first mention", items[0].includes("Künye atıfında") && !items[0].includes("İlk geçişte") && undated.length === 1 && undated[0].startsWith("Gazzâlî") && !undated[0].includes("Künye"), `${items} | ${undated}`);
    await (inv.raw ?? inv).close();
  }

  // Künye: the old Vefeyât add-in's data in this document (its webextension part in the .docx) is taken over.
  if (EMBED) {
    const { strToU8, zipSync } = require("fflate");
    const esc = (v) => JSON.stringify(v).replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
    const part = (props) => `<we:webextension xmlns:we="http://schemas.microsoft.com/office/webextensions/webextension/2010/11" id="{1}"><we:reference id="{6F3C2A4E-8B1D-4C7A-9E52-0D9A7B3E5F21}" version="0.4.1.0" store="x" storeType="Filesystem"/><we:properties>${Object.entries(props).map(([k, v]) => `<we:property name="${k}" value="${esc(v)}"/>`).join("")}</we:properties></we:webextension>`;
    const docx = [...zipSync({ "word/document.xml": strToU8("<w:document/>"), "word/webextensions/webextension1.xml": strToU8(part({ "vefeyat.persons": JSON.stringify([{ shortName: "Asım Köksal", fullName: "Mustafa Asım Köksal", originalName: "", date: "(1913-1998)", description: "Tarihçi" }]), "vefeyat.prefix": "v" })) })];
    const text = "Gazzâlî (ö. 505/1111) der. Asım Köksal da yazar.";
    // A document with a Vefeyât date: the data comes over by itself when the tab opens.
    let vf = await open("", text, "Asım Köksal", { docx, controls: [[8, 22, "vefeyat:date:gazzali"]] });
    await vf.waitForTimeout(500);
    const settings = await vf.raw.evaluate(() => window.__doc.settings);
    check("Künye takes over the old Vefeyât data by itself", (settings["vefeyat.persons"] || "").includes("Asım Köksal") && settings["vefeyat.prefix"] === "v" && /^\d{4}-/.test(settings["vefeyat.imported"] || ""), JSON.stringify(settings));
    check("and says so in Künye's message line", (await vf.raw.textContent("#message")).includes("1 kendi şahsınız"), await vf.raw.textContent("#message"));
    check("the person taken over is found at the selection", (await vf.textContent("#candidates")).includes("Asım Köksal"), await vf.textContent("#candidates"));
    await vf.raw.close();
    // Without Vefeyât dates the file is not read; Eski Vefeyât verilerini al reads it.
    vf = await open("", "Asım Köksal yazar.", "Asım Köksal", { docx });
    const reads = await vf.raw.evaluate(() => window.__doc.fileReads || 0);
    await vf.raw.click("#vefeyat-import");
    await vf.waitForTimeout(600);
    check("no file read without Vefeyât dates; the button takes the data over", reads === 0 && (await vf.raw.evaluate(() => window.__doc.settings["vefeyat.persons"] || "")).includes("Asım Köksal") && (await vf.raw.textContent("#message")).includes("Eski Vefeyât"), `${reads} | ${await vf.raw.textContent("#message")}`);
    check("the button's person is in the working catalog at once", (await vf.textContent("#candidates")).includes("Asım Köksal"), await vf.textContent("#candidates"));
    await vf.raw.click("#vefeyat-import");
    await vf.waitForTimeout(400);
    check("a second time there is nothing new", (await vf.raw.textContent("#message")).includes("zaten var"), await vf.raw.textContent("#message"));
    await vf.raw.close();
  }

  // Künye: the Şahıslar table (Künye's own, the user's file) is one more catalog for the Vefeyât tab.
  if (EMBED) {
    const vf = await open("", "Ebû Deneme Örnekî bunu yazar.", "Ebû Deneme Örnekî");
    await vf.waitForTimeout(400);
    const before = await vf.textContent("#candidates");
    const csv = 'Kısa Ad (DİA),Tam Ad (DİA),Vefat,EI3 Transliterasyonu (Kısa Ad),Grup\n"Örnekî, Ebû Deneme",Ebû Deneme Örnekî,(ö. 600/1203),Örnekī,Arap\n';
    await vf.raw.setInputFiles("#persons-file", { name: "sahislar.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await vf.waitForTimeout(800);
    const after = await vf.textContent("#candidates");
    check("Künye's Şahıslar table gives the Vefeyât tab its persons and dates", !before.includes("600/1203") && after.includes("(ö. 600/1203)") && after.includes("Şahıslar tablosu"), `${before} | ${after}`);
    await vf.raw.close();
  }

  // Künye: Şahıslarım, the Şahıslar table and the document's own records in one list (Adım 11).
  if (EMBED) {
    const vf = await open("?view=katalog", "Gazzâlî der.", "Gazzâlî");
    const csv = 'Kısa Ad (DİA),Tam Ad (DİA),Vefat,EI3 Transliterasyonu (Kısa Ad),Grup,Bağlantı\nGazzâlî,,(ö. 505/1111),al-Ghazālī,Arap,\n"Örnekî, Ebû Deneme",Ebû Deneme Örnekî,(ö. 600/1203),Örnekī,Arap,\nFahreddin er-Râzî,,(ö. 605/1209),Fakhr al-Dīn al-Rāzī,Arap,https://islamansiklopedisi.org.tr/fahreddin-er-razi\n';
    await vf.raw.setInputFiles("#persons-file", { name: "sahislar.csv", mimeType: "text/csv", buffer: Buffer.from(csv) });
    await vf.waitForSelector("#own-list li:has-text('Örnekî')", { timeout: 8000 }).catch(() => {});
    const entry = (name) => vf.locator("#own-list li", { hasText: name }).first();
    const gazzali = await entry("Gazzâlî").textContent().catch(() => "");
    const razi = await entry("Fahreddin").textContent().catch(() => "");
    check("Şahıslarım: table and own records in one list, each with a Künye ID", (await vf.textContent("#own-list")).includes("Örnekî") && /KP-[0-9A-Z]{12}[0-9A-Z*~$=]/.test(gazzali), await vf.textContent("#own-persons"));
    check("Şahıslarım: a same-named catalog person is offered, not merged", gazzali.includes("Aynı kişi olabilir: Gazzâlî") && !gazzali.includes("DİA maddesi"), gazzali);
    if (process.env.OWN_SHOT) await vf.raw.screenshot({ path: process.env.OWN_SHOT, fullPage: true });
    check("Şahıslarım: a linked row joins its DİA entry and a different date is shown as disputed", razi.includes("DİA") && razi.includes("İhtilaflı ölüm tarihi") && razi.includes("605/1209") && razi.includes("606/1210"), razi);
    await entry("Gazzâlî").locator("button", { hasText: "Aynı kişi" }).click();
    await vf.waitForSelector("#own-list li:has-text('Birleştirmeyi geri al')", { timeout: 5000 }).catch(() => {});
    const merged = await entry("Gazzâlî").textContent();
    check("Şahıslarım: 'Aynı kişi' merges into the DİA entry, undoably", merged.includes("DİA maddesi") && merged.includes("al-Ghazālī") && !merged.includes("Aynı kişi olabilir"), merged);
    await vf.raw.reload();
    await vf.waitForTimeout(1200);
    const again = await open("?view=katalog");
    await again.waitForSelector("#own-list li:has-text('Birleştirmeyi geri al')", { timeout: 8000 }).catch(() => {});
    check("Şahıslarım: the decision is kept on this computer", (await again.locator("#own-list li", { hasText: "Gazzâlî" }).first().textContent().catch(() => "")).includes("Birleştirmeyi geri al"));
    await again.locator("#own-list li", { hasText: "Gazzâlî" }).first().locator("button", { hasText: "Birleştirmeyi geri al" }).click();
    await again.waitForSelector("#own-list li:has-text('Aynı kişi olabilir: Gazzâlî')", { timeout: 5000 }).catch(() => {});
    const g = () => again.locator("#own-list li", { hasText: "Gazzâlî" }).first();
    check("Şahıslarım: undoing the merge brings the suggestion back", (await g().textContent()).includes("Aynı kişi olabilir"));
    await g().locator("button", { hasText: "Farklı kişiler" }).click();
    await again.waitForSelector("#own-list li:has-text('farklı kişi (geri al)')", { timeout: 5000 }).catch(() => {});
    check("Şahıslarım: 'Farklı kişiler' silences the suggestion", !(await g().textContent()).includes("Aynı kişi olabilir"), await g().textContent());
    // Vefeyât now offers the table's Gazzâlî next to the catalog's: the user said they are two persons.
    await again.raw.close();
    const pick = await open("", "Gazzâlî der.", "Gazzâlî");
    await pick.waitForTimeout(600);
    check("Vefeyât offers both persons once they are kept apart", (await pick.textContent("#candidates")).includes("Şahıslar tablosu"), await pick.textContent("#candidates"));
    const undo = await open("?view=katalog");
    await undo.waitForSelector("#own-list li:has-text('farklı kişi (geri al)')", { timeout: 8000 }).catch(() => {});
    await undo.locator("#own-list li", { hasText: "Gazzâlî" }).first().locator("button", { hasText: "farklı kişi (geri al)" }).click();
    await undo.waitForSelector("#own-list li:has-text('Aynı kişi olabilir: Gazzâlî')", { timeout: 5000 }).catch(() => {});
    check("Şahıslarım: 'farklı kişiler' can be undone", (await undo.locator("#own-list li", { hasText: "Gazzâlî" }).first().textContent()).includes("Aynı kişi olabilir"));
    // 11H: cross-script search. Latin transcription variants and Arabic script find the same person; the level is shown.
    await undo.fill("#own-search", "Gazali"); // al-Ghazālī would be the same spelling minus diacritics
    await undo.waitForTimeout(300);
    const latin = await undo.textContent("#own-list").catch(() => "");
    check("Şahıslarım: 'Gazali' finds Gazzâlî with the level shown", latin.includes("Gazzâlî") && latin.includes("yazım farkıyla"), latin.slice(0, 300));
    await undo.fill("#own-search", "الغزالي");
    await undo.waitForTimeout(300);
    const arabic = await undo.textContent("#own-list").catch(() => "");
    check("Şahıslarım: Arabic-script query finds Gazzâlî only as a candidate", arabic.includes("Gazzâlî") && arabic.includes("aday, doğrulayın") && !arabic.includes("Fahreddin"), arabic.slice(0, 300));
    await undo.fill("#own-search", "");
    await undo.waitForTimeout(300);
    // Sourced information on a person: a rivayet rejected (not deleted), a madhhab only with a source, an external id checked.
    const razi2 = () => undo.locator("#own-list li", { hasText: "Fahreddin" }).first();
    await razi2().locator("button", { hasText: "Ayrıntı" }).click();
    await razi2().locator(".own-details").waitFor({ timeout: 5000 }).catch(() => {});
    await razi2().locator("button", { hasText: "Bu rivayeti reddet" }).last().click();
    await undo.waitForSelector("#own-list li:has-text('reddedildi')", { timeout: 5000 }).catch(() => {});
    const rejected = await razi2().textContent();
    check("Şahıslarım: a rejected rivayet stays, marked, and the dispute goes", rejected.includes("605/1209 (Şahıslar tablosu) · reddedildi") && !rejected.includes("İhtilaflı ölüm tarihi"), rejected);
    const form = () => razi2().locator("form.own-add");
    await form().locator("select[name=field]").selectOption("madhhab");
    await form().locator("input[name=value]").fill("Şâfiî");
    await form().locator("button[type=submit]").click();
    await undo.waitForTimeout(300);
    check("Şahıslarım: a madhhab without a source is refused", (await undo.raw.textContent("#message")).includes("kaynaksız eklenemez") && !(await razi2().textContent()).includes("Mezhep: Şâfiî"), await undo.raw.textContent("#message"));
    await form().locator("input[name=source]").fill("Yapay Tabakat");
    await form().locator("input[name=volume]").fill("II");
    await form().locator("input[name=page]").fill("45");
    await form().locator("button[type=submit]").click();
    await undo.waitForSelector("#own-list li:has-text('Mezhep: Şâfiî')", { timeout: 5000 }).catch(() => {});
    if (process.env.OWN_SHOT2) await razi2().screenshot({ path: process.env.OWN_SHOT2 });
    check("Şahıslarım: a sourced madhhab is added with its volume and page", (await razi2().textContent()).includes("Mezhep: Şâfiî (kaynak: Yapay Tabakat, II, 45 · kuvvetli)"), await razi2().textContent());
    await form().locator("select[name=field]").selectOption("external");
    await form().locator("select[name=role]").selectOption("wikidata");
    await form().locator("input[name=value]").fill("Q-bozuk");
    await form().locator("input[name=source]").fill("");
    await form().locator("input[name=volume]").fill("");
    await form().locator("input[name=page]").fill("");
    await form().locator("button[type=submit]").click();
    await undo.waitForTimeout(300);
    check("Şahıslarım: an invalid external id is refused", (await undo.raw.textContent("#message")).includes("Geçersiz WIKIDATA"), await undo.raw.textContent("#message"));
    await undo.raw.reload();
    await undo.waitForTimeout(1200);
    const kept = await open("?view=katalog");
    await kept.waitForSelector("#own-list li:has-text('Fahreddin')", { timeout: 8000 }).catch(() => {});
    const r3 = () => kept.locator("#own-list li", { hasText: "Fahreddin" }).first();
    await r3().locator("button", { hasText: "Ayrıntı" }).click();
    await r3().locator(".own-details").waitFor({ timeout: 5000 }).catch(() => {});
    check("Şahıslarım: added information and the rejection are kept on this computer", (await r3().textContent()).includes("Mezhep: Şâfiî") && (await r3().textContent()).includes("reddedildi"), await r3().textContent());
    await r3().locator(".own-facts li", { hasText: "Şâfiî" }).locator("button", { hasText: "Kaldır" }).click();
    await kept.waitForTimeout(500);
    await r3().locator("button", { hasText: "Reddi geri al" }).click();
    await kept.waitForTimeout(500);
    const back = await r3().textContent();
    check("Şahıslarım: one's own information can be removed and a rejection undone", !back.includes("Mezhep: Şâfiî") && back.includes("İhtilaflı ölüm tarihi"), back);
    await kept.raw.close();
    await pick.raw.close();
    // Künye: the person card in the selected-name window (11D): identity, sourced information, own works.
    const card = await open("", "Bu konuda Fahreddin er-Râzî der.", "Fahreddin er-Râzî");
    const bib = "@book{a,title={Mefâtîhu'l-gayb},author={Râzî, Fahreddin},year={1981}}\n@article{b,title={Fahreddin er-Râzî'de nübüvvet},author={Deneme, Yapay},year={2010},journal={Yapay Dergi}}\n@book{c,title={Başka bir kitap},author={Örnek, Yazar},year={2000}}\n@book{d,title={Yapay eser},author={Râzî, Fahreddin},year={2001},publisher={Bir}}\n@book{e,title={Yapay eser},author={Râzî, Fahreddin},year={2002},publisher={İki}}\n";
    const noteBook = { key: "NOT00001", itemType: "book", fields: { title: "Notlu kitap" },
      creators: [{ creatorType: "author", firstName: "Fahreddin", lastName: "Râzî" }],
      notes: [{ key: "NOT00002", note: "<p>Yapay kart notu</p>", dateModified: "2026-01-01" }] };
    await card.raw.setInputFiles("#file", [
      { name: "kutuphane.bib", mimeType: "application/x-bibtex", buffer: Buffer.from(bib) },
      { name: "not.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify({ derkenar: 1, items: [noteBook], collections: [] })) },
    ]);
    await card.raw.waitForTimeout(1200);
    await openTab(card.raw);
    await card.waitForSelector("#person-card:not([hidden]) details.person-card", { timeout: 5000 }).catch(() => {});
    check("person card: offered closed in the selected-name window", (await card.isVisible("#person-card details.person-card")) && !(await card.evaluate(() => document.querySelector("#person-card details").open)));
    await card.click("#person-card summary");
    await card.waitForSelector("#person-card .own-details", { timeout: 5000 }).catch(() => {});
    const cardText = (await card.textContent("#person-card")) ?? "";
    if (process.env.CARD_SHOT) await card.locator("#person-card").screenshot({ path: process.env.CARD_SHOT });
    check("person card: Künye ID, origins and the rivayet list", /KP-[0-9A-Z]{12}[0-9A-Z*~$=]/.test(cardText) && cardText.includes("DİA") && cardText.includes("605/1209"), cardText);
    check("person card: the person's own work and a work naming them in its title, kept apart", /eserleri.*Mefâtîhu'l-gayb.*Başlığında adı geçen.*nübüvvet/s.test(cardText) && !cardText.includes("Başka bir kitap"), cardText);
    await card.locator("#person-card li", { hasText: "Mefâtîhu" }).locator("button", { hasText: "Sepete ekle" }).click();
    await card.raw.waitForTimeout(300);
    check("person card: a work goes into the basket", ((await card.raw.textContent("#message")) ?? "").includes("sepete eklendi") || ((await card.raw.textContent("body")) ?? "").includes("sepete eklendi"), await card.raw.textContent("#message"));
    const part = (selector) => card.locator("#person-card " + selector);
    check("person card: suggestion only, notes still deferred", await part(".card-suggestion").count() === 1 && !cardText.includes("Yapay kart notu"));
    await part(".card-suggestion button").click({ timeout: 5000 });
    await part(".card-editions").waitFor();
    check("person card: separate editions after approval", await part(".card-editions li").count() === 2);
    await part(".card-editions > button").click();
    await part(".card-suggestion").waitFor();
    check("person card: grouping undone", await part(".card-editions").count() === 0);
    await part(".card-notes summary").click();
    await part(".card-notes p").first().waitFor({ timeout: 3000 }).catch(() => {});
    check("person card: related note on demand", (await part(".card-notes").textContent()).includes("Yapay kart notu"));
    const kp = cardText.match(/KP-[0-9A-Z]{12}[0-9A-Z*~$=]/)[0];
    const loaded = () => card.raw.evaluate(() => performance.getEntriesByType("resource").some((r) => r.name.includes("/kart-verisi-")));
    check("person card: file reader still unloaded", !(await loaded()));
    const file = { format: "kunye-sahis-karti", version: 1,
      claims: [{ person: kp, work: "KE-0000000000000", title: "Yapay nispet", certainty: "ihtilafli", sources: ["Yapay kaynak"], editions: [] }],
      slips: [{ persons: [kp], item: { key: "TEST0001", title: "Yapay kitap" }, quote: "<b>Fiş</b>", page: "34", volume: "II" }] };
    for (let i = 2; i <= 31; i++) file.slips.push({ ...file.slips[0], quote: "Yapay fiş " + i });
    await part(".card-desktop input").setInputFiles({ name: "kart.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(file)) });
    await part(".card-claims summary").click({ timeout: 5000 });
    await part(".card-slips summary").click();
    await part(".card-slips p").first().waitFor();
    check("person card: file reader loaded on demand and only first page rendered", await loaded() && await part(".card-slips p").count() === 30);
    await part(".card-slips button").click();
    check("person card: next page without duplicates", await part(".card-slips p").count() === 31 && (await part(".card-slips").textContent()).includes("Yapay fiş 31"));
    check("person card: sourced and disputed", /Yapay nispet.*ihtilaflı.*Yapay kaynak/s.test(await part(".card-claims").textContent()));
    check("person card: slip as literal text", /c. II, s. 34.*<b>Fiş<\/b>/s.test(await part(".card-slips").textContent()));
    await part(".card-desktop button").filter({ hasText: "Dosyayı kapat" }).click();
    await part(".card-notes").waitFor();
    check("person card: session closed", await part(".card-slips").count() === 0);
    const cf = () => card.locator("#person-card form.own-add");
    await cf().locator("select[name=field]").selectOption("madhhab");
    await cf().locator("input[name=value]").fill("Şâfiî");
    await cf().locator("input[name=source]").fill("Yapay Tabakat");
    await cf().locator("button[type=submit]").click();
    await card.waitForSelector("#person-card :text('Mezhep: Şâfiî')", { timeout: 5000 }).catch(() => {});
    check("person card: sourced information can be added from the card", ((await card.textContent("#person-card")) ?? "").includes("Mezhep: Şâfiî (kaynak: Yapay Tabakat"), await card.textContent("#person-card"));
    // W3.03: sourced scholarly relations with a chronology verdict; the other party only from the catalog.
    const rel = () => card.locator("#person-card .card-relations");
    check("person card: dates in the header and an empty relations section", /ö\. 60[56]\/12(09|10)/.test(await part(".card-life").textContent()) && (await rel().textContent()).includes("Kaynaklı ilişki eklenmemiş"), await part(".meta").first().textContent());
    await rel().locator(".rel-add summary").click();
    const rf = () => rel().locator(".rel-add form");
    await rf().locator("select[name=relation]").selectOption("karsilasma:from");
    await rf().locator("input[name=other]").fill("Pezdevî");
    const offered = await rf().locator("datalist option").evaluateAll((os) => os.map((o) => o.value));
    check("person card: the other party is offered from the catalog with its date", offered.includes("Pezdevî, Ebü’l-Usr (ö. 482/1089)") && offered.includes("Pezdevî, Ebü’l-Yüsr (ö. 493/1100)"), offered.join(" | "));
    await rf().locator("input[name=other]").fill("Pezdevî, Ebü’l-Usr (ö. 482/1089)");
    await rf().locator("input[name=source]").fill("Yapay Tabakat");
    await rf().locator("input[name=date]").fill("600/1203");
    await rf().locator("button[type=submit]").click();
    await card.raw.waitForTimeout(300);
    const refused = (await card.raw.textContent("#message")) ?? "";
    check("person card: a chronologically impossible relation is refused with its reason", refused.includes("imkânsız") && refused.includes("ölümünden sonra") && (await rel().locator("li").count()) === 1, refused);
    await rf().locator("select[name=relation]").selectOption("reddiye:to");
    await rf().locator("input[name=date]").fill("");
    await rf().locator("input[name=source]").fill("");
    await rf().locator("button[type=submit]").click();
    await card.raw.waitForTimeout(300);
    check("person card: an unsourced relation is refused", ((await card.raw.textContent("#message")) ?? "").includes("kaynaksız"), await card.raw.textContent("#message"));
    await rf().locator("input[name=source]").fill("Yapay Tabakat");
    await rf().locator("input[name=page]").fill("12");
    await rf().locator("button[type=submit]").click();
    await card.waitForSelector("#person-card .card-relations li:has-text('Reddiye yazdığı')", { timeout: 5000 }).catch(() => {});
    const relText = (await rel().textContent()) ?? "";
    check("person card: a sourced relation is listed with its direction, source and chronology", relText.includes("Reddiye yazdığı: Pezdevî, Ebü’l-Usr (ö. 482/1089)") && relText.includes("kaynak: Yapay Tabakat, 12") && relText.includes("Kronoloji: Kronolojik çelişki bulunmadı."), relText);
    const stored = await card.raw.evaluate(() => new Promise((res) => { const r = indexedDB.open("derkenar"); r.onsuccess = () => { const db = r.result; const names = [...db.objectStoreNames]; const st = names.includes("meta") ? "meta" : names[0]; const g = db.transaction(st).objectStore(st).get("otorite:iliskiler"); g.onsuccess = () => res(JSON.stringify(g.result ?? null)); g.onerror = () => res("hata"); }; r.onerror = () => res("hata"); }));
    check("person card: the relation is kept in the existing meta store", stored.includes("reddiye") && stored.includes("Yapay Tabakat"), stored.slice(0, 300));
    await rel().locator("li", { hasText: "Reddiye yazdığı" }).locator("button", { hasText: "Kaldır" }).click();
    await card.waitForSelector("#person-card .card-relations li:has-text('Kaynaklı ilişki eklenmemiş')", { timeout: 5000 }).catch(() => {});
    check("person card: a relation slip can be removed", (await rel().textContent()).includes("Kaynaklı ilişki eklenmemiş"), await rel().textContent());
    await select(card, "Bu konuda");
    await select(card, "Fahreddin er-Râzî");
    await card.raw.waitForTimeout(400);
    check("person card: stays open for the next selection", await card.evaluate(() => document.querySelector("#person-card details")?.open === true));
    await card.locator("#person-card button", { hasText: "Yerleşik katalogda" }).click();
    await card.raw.waitForTimeout(300);
    check("person card: searching the built-in catalog opens the Atıf tab with the name", (await card.raw.inputValue("#q")) === "Fahreddin er-Râzî" && (await card.raw.isVisible("#q")), await card.raw.inputValue("#q"));
    await card.raw.close();
  }

  // Künye: one Veri bilgisi and one Kullanım kılavuzu for the whole add-in; both lead into the Vefeyât tab.
  if (EMBED) {
    const pg = await open("", "Gazzâlî der.", "Gazzâlî", { page: "taskpane.html?action=info" });
    await pg.waitForTimeout(400);
    const shadow = (sel) => pg.evaluate((s) => { const el = document.getElementById("vefeyat-host").shadowRoot?.querySelector(s); return el ? { hidden: el.hidden, display: getComputedStyle(el).display, text: el.textContent } : null; }, sel);
    const before = await pg.textContent("#info-vefeyat");
    await pg.click("#info-vefeyat-open");
    await pg.waitForTimeout(1200);
    const katalog = await shadow("#view-katalog");
    check("Veri bilgisi has the death-date catalog and opens Vefeyât's catalog window", before.includes("ilk açıldığında") && (await pg.isVisible("#view-vefeyat")) && katalog && !katalog.hidden, `${before} | ${JSON.stringify(katalog)}`);
    await pg.click("#go-info");
    await pg.waitForTimeout(600);
    const after = await pg.textContent("#info-vefeyat");
    check("once loaded, Veri bilgisi tells which catalog and settings Vefeyât uses", /şahıs · eklentiyle gelen katalog/.test(after) && after.includes("Kısaltma: ö."), after);
    await pg.click("#go-help");
    await pg.waitForTimeout(300);
    const guide = await pg.textContent("#help-vefeyat");
    await pg.click("#help-vefeyat-open");
    await pg.waitForTimeout(600);
    const help = await shadow("#view-yardim");
    const shortcuts = await shadow("#view-yardim section.vf-own");
    const kunyeText = await shadow("#view-yardim .vf-kunye");
    check("Kullanım kılavuzu covers death dates and opens Vefeyât's guide, which names Künye's ribbon", guide.includes("Tarih ekleme") && help && !help.hidden && shortcuts?.display === "none" && kunyeText?.display === "inline", `${JSON.stringify(shortcuts)} | ${JSON.stringify(kunyeText)}`);
    await pg.close();
  }

  // Without a published catalog the window asks for a CSV.
  serveCatalog = false;
  const fresh = await browser.newContext({ viewport: { width: 360, height: 900 } });
  const bare = await fresh.newPage();
  await bare.route("https://appsforoffice.microsoft.com/**", (route) => route.fulfill({ contentType: "text/javascript", body: FAKE_OFFICE }));
  await bare.goto(`${base}taskpane.html`);
  await bare.waitForTimeout(600);
  if (EMBED) await openTab(bare);
  check("without a catalog the window asks for a CSV", await (EMBED ? embedded(bare) : bare).isVisible("#no-catalog"));
  await fresh.close();
  check("no page errors in other windows", errors.length === 0, errors.join("; "));
} finally {
  await browser.close();
  server.close();
}

for (const c of checks) console.log(`${c.ok ? "PASS" : "FAIL"}  ${c.label}${c.ok || !c.detail ? "" : `  -> ${c.detail}`}`);
const failed = checks.filter((c) => !c.ok).length;
console.log(`${checks.length - failed}/${checks.length} smoke checks passed`);
process.exit(failed ? 1 : 0);
