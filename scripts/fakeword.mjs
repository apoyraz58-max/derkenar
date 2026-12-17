// The fake Word (Office.js) used by the smoke test and the performance laboratory.
// It keeps the document as a flow of text, citation controls and footnotes, and
// implements only the WordApi calls src/addin/word.ts uses. It has no layout, no
// pages and no real latency: timings in it are not Word's (docs/BENCHMARKS.md).
export const FAKE = String.raw`
(() => {
  // Settings survive a reload only when a test puts them in sessionStorage.__settings (read once).
  const kept = sessionStorage.getItem("__settings");
  sessionStorage.removeItem("__settings");
  window.__initialSettings = kept ? JSON.parse(kept) : {};
  const doc = (window.__doc = { flow: [], cursor: 0, settings: kept ? JSON.parse(kept) : {}, selected: null, nextId: 1, footnotes: true });
  const font = () => ({});
  const runText = (runs) => runs.map((r) => r.text).join("");
  function makeCC(kind) {
    const cc = { id: doc.nextId++, tag: "", title: "", appearance: "", kind, runs: [], paras: [[]], deleted: false,
      load() { return cc; },
      get text() { return kind === "block" ? cc.paras.map(runText).join("\r") : runText(cc.runs); },
      insertText(t, where) {
        const run = { text: t, font: {} };
        if (kind === "block") { const p = cc.paras[cc.paras.length - 1]; if (where === "Replace") p.length = 0; p.push(run); }
        else { if (where === "Replace") cc.runs = []; cc.runs.push(run); }
        return { font: run.font };
      },
      getRange(loc) { return {
        select() { doc.selected = null; const i = doc.flow.findIndex((x) => x.cc === cc || (x.fn && x.fn.controls.includes(cc))); doc.cursor = i + 1; },
        compareLocationWith() { return { value: "Before" }; },
        insertFootnote() {
          const fn = { controls: [], text: "" };
          const i = doc.flow.findIndex((x) => x.cc === cc);
          doc.flow.splice(i + 1, 0, { fn });
          return { body: { getRange() { return { insertText(t) { return { insertContentControl() { const n = makeCC("inline"); n.runs = [{ text: t, font: {} }]; fn.controls.push(n); return n; } }; } }; } } };
        },
        expandTo: cursorGap,
      }; },
      select() { doc.selected = cc; },
      clear() { cc.paras = [[]]; cc.runs = []; },
      get paragraphs() { return { getFirst: () => para(cc, 0) }; },
      insertParagraph(t, where) { cc.paras.push(t ? [{ text: t, font: {} }] : []); return para(cc, cc.paras.length - 1); },
      delete(keep) {
        cc.deleted = true;
        if (keep === false) {
          const i = doc.flow.findIndex((x) => x.cc === cc);
          if (i >= 0) { doc.flow.splice(i, 1); return; }
          for (const x of doc.flow) if (x.fn) { const j = x.fn.controls.indexOf(cc); if (j >= 0) { x.fn.controls.splice(j, 1); return; } }
        }
        for (const x of doc.flow) {
          if (x.cc === cc) { x.kind = "text"; x.text = cc.text; delete x.cc; }
          if (x.fn) { const i = x.fn.controls.indexOf(cc); if (i >= 0) { x.fn.controls.splice(i, 1); x.fn.text += cc.text; } }
        }
      },
    };
    return cc;
  }
  function para(cc, i) {
    return { leftIndent: 0, firstLineIndent: 0, insertText(t) { const run = { text: t, font: {} }; cc.paras[i].push(run); return { font: run.font }; } };
  }
  const collection = (items) => ({ items, load() { return this; } });
  const bodyControls = () => doc.flow.filter((x) => x.cc).map((x) => x.cc);
  function insertAtCursor(entry) { doc.flow.splice(doc.cursor, 0, entry); doc.cursor++; }
  const noteAtCursor = () => (doc.noteCursor == null ? null : doc.flow.filter((x) => x.fn)[doc.noteCursor].fn);
  const cursorGap = () => ({ text: doc.noteGap ?? "", load() { return this; }, delete() { doc.noteGap = ""; } });
  const selection = {
    get isEmpty() { return !doc.selText; },
    get text() { return doc.selText ?? ""; },
    search(t, o) { return body.search(t, o); },
    load() { return this; },
    insertText(t) {
      const sel = doc.fieldSel;
      if (!sel && doc.plainInsert) {
        // Plain text typed at the cursor (a person's name with the death date).
        insertAtCursor({ kind: "text", text: t });
        return { insertParagraph(p) { insertAtCursor({ kind: "text", text: p }); return { getRange() { return this; } }; } };
      }
      if (!sel) throw new Error("no field selected");
      doc.fieldSel = null;
      return {
        insertContentControl() { const cc = makeCC("inline"); cc.runs = [{ text: t, font: {} }]; sel.replace({ cc }); return cc; },
        paragraphs: { getFirst() { return { styleBuiltIn: "", insertContentControl() { const cc = makeCC("block"); cc.paras = [[{ text: t, font: {} }]]; sel.replace({ cc, block: true }); return cc; } }; } },
      };
    },
    get parentBody() {
      const fn = noteAtCursor();
      return {
        type: doc.bodyType ?? (fn ? "Footnote" : "MainDoc"),
        load() { return this; },
        contentControls: collection(fn ? fn.controls : []),
        getRange() { return { expandTo() { return { text: fn ? fn.controls.map((c) => c.text).join("") + fn.text + (doc.noteGap ?? "") : "", load() { return this; } }; } }; },
      };
    },
    getRange() {
      return {
        insertText(t) {
          const fn = noteAtCursor();
          if (fn) return { insertContentControl() { const cc = makeCC("inline"); cc.runs = [{ text: t, font: {} }]; fn.text += doc.noteGap ?? ""; fn.controls.push(cc); return cc; } };
          return { insertContentControl() { const cc = makeCC("inline"); cc.runs = [{ text: t, font: {} }]; insertAtCursor({ cc }); return cc; } };
        },
        insertFootnote() {
          if (noteAtCursor()) throw Object.assign(new Error("Word: NotAllowed"), { code: "NotAllowed" });
          const fn = { controls: [], text: "" };
          insertAtCursor({ fn });
          return { body: { getRange() { return { insertText(t) { return { insertContentControl() { const cc = makeCC("inline"); cc.runs = [{ text: t, font: {} }]; fn.controls.push(cc); return cc; } }; } }; } } };
        },
      };
    },
    get parentContentControlOrNullObject() {
      const cc = doc.selected;
      return cc ? Object.assign(cc, { isNullObject: false }) : { isNullObject: true, load() { return this; } };
    },
    get paragraphs() {
      const paragraph = () => ({
        styleBuiltIn: "",
        getRange() { return { expandTo() {
          const fn = noteAtCursor();
          const ref = doc.referenceCursor == null ? [] : body.footnotes.items.slice(doc.referenceCursor, doc.referenceCursor + 1);
          return {
            contentControls: collection(fn ? (doc.omitParagraphControl ? [] : fn.controls) : doc.inlineCursor == null ? [] : bodyControls().slice(doc.inlineCursor, doc.inlineCursor + 1)),
            footnotes: collection(doc.endRef ? [] : ref),
            endnotes: collection(doc.endRef ? ref : []),
          };
        } }; },
        insertParagraph(t) {
          const p = paragraph();
          p.text = t;
          p.insertContentControl = () => { const cc = makeCC("block"); cc.paras = [[{ text: t, font: {} }]]; insertAtCursor({ cc }); return cc; };
          Promise.resolve().then(() => { if (!p.wrapped && p.styleBuiltIn !== "Normal") insertAtCursor({ kind: "text", text: "\n# " + t + "\n" }); });
          const orig = p.insertContentControl;
          p.insertContentControl = () => { p.wrapped = true; return orig(); };
          return p;
        },
      });
      return { getFirst: paragraph, getLast: paragraph };
    },
  };
  // Fields of another citation program: in the text and in footnotes.
  const fieldProxy = (code, replace) => ({ code, select() { doc.fieldSel = { replace }; }, load() { return this; } });
  const body = {
    get text() { return doc.flow.map((x) => (x.cc ? x.cc.text : x.fn ? "" : x.text ?? "")).join(""); },
    load() { return this; },
    get fields() {
      return collection(doc.flow.filter((x) => x.field).map((x) => fieldProxy(x.field.code, (n) => { const i = doc.flow.indexOf(x); doc.flow[i] = n.block ? { cc: n.cc } : { cc: n.cc }; })));
    },
    get contentControls() {
      const c = collection(bodyControls());
      c.getByTag = (tag) => collection(bodyControls().filter((x) => x.tag === tag));
      return c;
    },
    get footnotes() {
      return collection(doc.flow.filter((x) => x.fn).map((x) => {
        const ccs = collection(x.fn.controls);
        ccs.getByTag = (tag) => collection(x.fn.controls.filter((c) => c.tag === tag));
        return {
          body: { getRange() { return { insertText(t) { x.fn.text = ""; x.fn.controls = []; return { insertContentControl() { const n = makeCC("inline"); n.runs = [{ text: t, font: {} }]; x.fn.controls.push(n); return n; } }; } }; }, contentControls: ccs, get fields() { return collection((x.fn.fields ?? []).map((f) => fieldProxy(f.code, (n) => { x.fn.fields.splice(x.fn.fields.indexOf(f), 1); x.fn.controls.push(n.cc); }))); }, get text() { return x.fn.controls.map((c) => c.text).join("") + x.fn.text + (x.fn.fields ?? []).map((f) => f.text).join(""); }, load() { return this; } },
          delete() { doc.flow.splice(doc.flow.indexOf(x), 1); },
          reference: { getRange() { return { expandTo: cursorGap }; }, insertText(t) { return { insertContentControl() { const n = makeCC("inline"); n.runs = [{ text: t, font: {} }]; doc.flow.splice(doc.flow.indexOf(x), 0, { cc: n }); return n; } }; } },
        };
      }));
    },
    get endnotes() { return collection([]); },
    // Word's search over the plain text of the body (not inside controls); a range re-finds its occurrence when replaced.
    search(t) {
      // Real Word: at most 255 characters, else the sync fails; "^^" is a literal "^".
      if (t.length > 255) throw new Error("SearchStringInvalidOrTooLong");
      t = t.replace(/\^\^/g, "^");
      const occurrences = () => doc.flow.flatMap((x) => { if (x.cc || x.fn || typeof x.text !== "string") return []; const out = []; let i = 0; while ((i = x.text.indexOf(t, i)) >= 0) { out.push({ x, off: i }); i += t.length; } return out; });
      return collection(occurrences().map((_, n) => ({
        parentContentControlOrNullObject: { isNullObject: true, tag: "", load() { return this; } },
        insertText(nt, where) {
          const { x, off } = occurrences()[n];
          if (where === "After") { x.text = x.text.slice(0, off + t.length) + nt + x.text.slice(off + t.length); return {}; }
          const after = x.text.slice(off + t.length);
          x.text = x.text.slice(0, off);
          const cc = makeCC("inline");
          cc.runs = [{ text: nt, font: {} }];
          doc.flow.splice(doc.flow.indexOf(x) + 1, 0, { cc }, { kind: "text", text: after });
          return { insertContentControl() { return cc; } };
        },
      })));
    },
  };
  // doc.syncDelay (ms) models Word's round trip for the performance laboratory; the smoke test leaves it 0.
  const context = { document: { body, getSelection: () => selection }, sync: async () => { doc.syncs = (doc.syncs ?? 0) + 1; if (doc.syncDelay) await new Promise((r) => setTimeout(r, doc.syncDelay)); } };
  window.Word = { run: async (fn) => fn(context), Style: { heading1: "Heading1", normal: "Normal" } };
  // Real Office: several handlers may be added only if their function names differ; a second
  // handler with the same name (two anonymous arrows included) is refused with a failed status.
  const selHandlers = [];
  const selHandler = () => selHandlers.forEach((h) => h());
  window.Office = {
    onReady: (cb) => Promise.resolve().then(() => cb({ host: "Word" })),
    AsyncResultStatus: { Succeeded: "succeeded", Failed: "failed" },
    EventType: { DocumentSelectionChanged: "sel" },
    context: {
      requirements: { isSetSupported: (name, v) => name === "WordApi" && (v !== "1.5" || doc.footnotes) },
      document: {
        settings: { get: (k) => doc.settings[k] ?? null, set: (k, v) => (doc.settings[k] = v), remove: (k) => delete doc.settings[k], saveAsync: (cb) => cb({ status: "succeeded" }), refreshAsync: (cb) => cb?.({ status: "succeeded" }) },
        addHandlerAsync: (_t, h, cb) => {
          const ok = !selHandlers.some((x) => x.name === h.name);
          if (ok) selHandlers.push(h);
          cb?.({ status: ok ? "succeeded" : "failed", error: ok ? undefined : { message: "duplicate handler" } });
        },
      },
    },
  };
  window.__makeCC = makeCC;
  // Performance laboratory: a large document is fetched (synchronously, before the pane starts)
  // from sessionStorage.__flowUrl: [{ t: text } | { fn: [{ tag, text }], t?: text after }].
  const flowUrl = sessionStorage.getItem("__flowUrl");
  if (flowUrl) {
    const xhr = new XMLHttpRequest();
    xhr.open("GET", flowUrl, false);
    xhr.send();
    const data = JSON.parse(xhr.responseText);
    if (data.settings) Object.assign(doc.settings, data.settings);
    for (const x of data.flow) {
      if (x.fn) doc.flow.push({ fn: { controls: x.fn.map((c) => { const cc = makeCC("inline"); cc.tag = c.tag; cc.runs = [{ text: c.text, font: {} }]; return cc; }), text: "" } });
      else doc.flow.push({ kind: "text", text: x.t });
    }
    doc.cursor = doc.flow.length;
  }
  window.__dumpFlow = () => ({ settings: doc.settings, flow: doc.flow.map((x) => x.fn ? { fn: x.fn.controls.map((c) => ({ tag: c.tag, text: c.text })) } : x.cc ? { t: x.cc.text } : { t: x.text ?? "" }) });
  const xmlParts = () => JSON.parse(sessionStorage.getItem("__xml") || "[]");
  const saveParts = (p) => sessionStorage.setItem("__xml", JSON.stringify(p));
  Office.context.document.customXmlParts = {
    addAsync(xml, cb) { const p = xmlParts(); const id = Math.random().toString(36).slice(2); p.push({ id, xml }); saveParts(p); cb({ status: "succeeded", value: {} }); },
    getByNamespaceAsync(ns, cb) {
      const found = xmlParts().filter((x) => x.xml.includes(ns)).map((x) => ({
        id: x.id, builtIn: false,
        getXmlAsync: (c) => c({ status: "succeeded", value: x.xml }),
        deleteAsync: (c) => { saveParts(xmlParts().filter((y) => y.id !== x.id)); c && c({ status: "succeeded" }); },
      }));
      cb({ status: "succeeded", value: found });
    },
  };
  window.__select = (cc) => { doc.selected = cc; selHandler(); };
  window.__text = () => doc.flow.map((x) => x.cc ? (x.cc.kind === "block" ? "\n[KAYNAKÇA]\n" + x.cc.paras.map(runText).join("\n") + "\n" : "{" + x.cc.text + "}") : x.fn ? "[^" + x.fn.controls.map((c) => c.text).join("") + x.fn.text + (x.fn.fields ?? []).map((f) => "<" + f.text + ">").join("") + "]" : x.field ? "<" + x.field.text + ">" : x.text).join("");
  window.__notes = () => doc.flow.filter((x) => x.fn).map((x) => x.fn.controls.map((c) => c.text).join(" | ") + x.fn.text);
})();
`;
