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
        // The space before a citation in the text (it goes when the citation moves into a note).
        get paragraphs() { return { getFirst: () => ({ getRange: () => ({ expandTo: () => {
          const x = doc.flow[doc.flow.findIndex((y) => y.cc === cc) - 1];
          const text = x && typeof x.text === "string" ? x.text : "";
          return { text, load() { return this; }, search: () => collection(/ $/.test(text) ? [{ delete() { x.text = x.text.slice(0, -1); } }] : []) };
        } }) }) }; },
      }; },
      select() { doc.selected = cc; },
      clear() { cc.paras = [[]]; cc.runs = []; },
      get paragraphs() { return { getFirst: () => para(cc, 0) }; },
      insertBreak(type) { cc.breakBefore = type; },
      insertParagraph(t, where) { if (where === "Before") { const n = { kind: "text", text: t }; doc.flow.splice(doc.flow.findIndex((x) => x.cc === cc), 0, n); return doc.paraAt(doc.flow.indexOf(n)); } cc.paras.push(t ? [{ text: t, font: {} }] : []); return para(cc, cc.paras.length - 1); },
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
    return { get style() { return cc.paraStyle ?? "Normal"; }, load() { return this; }, set leftIndent(v) { cc.indentWrites = (cc.indentWrites ?? 0) + 1; }, set firstLineIndent(v) {}, insertText(t) { const run = { text: t, font: {} }; cc.paras[i].push(run); return { font: run.font }; } };
  }
  const collection = (items) => ({ items, load() { return this; } });
  const bodyControls = () => doc.flow.filter((x) => x.cc).map((x) => x.cc);
  function insertAtCursor(entry) { doc.flow.splice(doc.cursor, 0, entry); doc.cursor++; }
  const noteAtCursor = () => (doc.noteCursor == null ? null : doc.flow.filter((x) => x.fn)[doc.noteCursor].fn);
  const cursorGap = () => ({ text: doc.noteGap ?? "", load() { return this; }, delete() { doc.noteGap = ""; } });
  // Evre 2 (yapi.ts): ranges over flow positions, hidden bookmarks and cross-reference fields.
  // A flow text entry with "style" is a styled paragraph (Heading1, Caption …). Pages do not exist:
  // a PAGEREF field shows "1".
  doc.bookmarks = {};
  const posOf = (entry) => doc.flow.indexOf(entry);
  const markPos = (b) => b.fn ? doc.flow.findIndex((x) => x.fn === b.fn) : posOf(b.entry);
  const noteNo = (fnEntry) => doc.flow.filter((x) => x.fn).indexOf(fnEntry) + 1;
  function fieldText(f) {
    const m = /^(\w+)\s+(\S+)/.exec(f.code);
    const b = m && doc.bookmarks[m[2]];
    if (!b || markPos(b) < 0) return "Hata! Başvuru kaynağı bulunamadı.";
    if (m[1] === "PAGEREF") return "1";
    if (m[1] === "NOTEREF") return String(noteNo(doc.flow[markPos(b)]));
    return b.fn ? String(noteNo(doc.flow[markPos(b)])) : b.entry.text ?? "";
  }
  const refField = (f) => ({ get code() { return f.code; }, result: { get text() { return f.text; }, load() { return this; }, select() { doc.selected = null; } }, updateResult() { f.text = fieldText(f); }, load() { return this; } });
  function range(start, end, fnEntry) {
    const r = {
      start, end, isNullObject: false,
      get text() { return fnEntry ? "" : doc.flow.slice(start, end).map((x) => (x.cc ? x.cc.text : x.fn ? "" : x.field ? x.field.text : x.text ?? "")).join(""); },
      load() { return r; },
      // Kavram dizini: an entry's page (x.page), or the pages on both sides of a break at x.breakAt.
      get pages() { const x = doc.flow[start] ?? {}; const p = x.page ?? 1; return collection(x.breakAt === undefined ? [{ index: p }] : [{ index: p }, { index: p + 1 }]); },
      search(t) { const x = doc.flow[start]; const out = []; for (let i = x.text.indexOf(t); i >= 0; i = x.text.indexOf(t, i + t.length)) out.push({ text: t, pages: collection([{ index: (x.page ?? 1) + (i >= x.breakAt ? 1 : 0) }]) }); return collection(out); },
      insertContentControl() { refuse("wrap"); const cc = makeCC("block"); cc.paras = doc.flow.slice(start, end).map((x) => [{ text: x.text, font: x.fmt?.font ?? {} }]); cc.styles = doc.flow.slice(start, end).map((x) => x.style); doc.flow.splice(start, end - start, { cc }); return cc; },
      getRange(loc) { return loc === "Start" ? range(start, start) : loc === "End" ? range(end, end) : r; },
      expandTo(o) { return range(Math.min(start, o.start), Math.max(end, o.end)); },
      get footnotes() { return collection(doc.flow.slice(start, end).filter((x) => x.fn).map((x) => ({ type: "Footnote" }))); },
      get endnotes() { return collection([]); },
      get contentControls() { return collection(doc.flow.slice(start, end).filter((x) => x.cc).map((x) => x.cc)); },
      getBookmarks() { return { value: Object.entries(doc.bookmarks).filter(([, b]) => { const i = markPos(b); return i >= start && i < Math.max(end, start + 1) && (fnEntry ? b.fn === fnEntry.fn : !b.fn); }).map(([n]) => n) }; },
      insertBookmark(name) { refuse("bookmark"); doc.bookmarks[name] = fnEntry ? { fn: fnEntry.fn } : { entry: doc.flow[start], last: doc.flow[end - 1] }; },
      // Paragraphs and tables of a bookmark over several paragraphs (the front matter).
      get paragraphs() { return collection(doc.flow.slice(start, end).filter((x) => x.kind === "text").map((x) => paraAt(doc.flow.indexOf(x)))); },
      get tables() { return collection(doc.flow.slice(start, end).filter((x) => x.tableAfter).map((x) => { const values = x.tableAfter; return { values, delete() { const o = doc.flow.find((y) => y.tableAfter === values) ?? doc.orphans?.find((y) => y.tableAfter === values); if (o) delete o.tableAfter; } }; })); },
      insertField(_loc, type, text) {
        const f = { code: String(type).toUpperCase() + " " + text, text: "", ref: true };
        f.text = fieldText(f);
        doc.flow.splice(end, 0, { field: f });
        if (doc.cursor >= end) doc.cursor++;
        return refField(f);
      },
      select(loc) { doc.selected = null; doc.noteCursor = null; doc.cursor = loc === "Start" ? start : end; },
      compareLocationWith(o) { return { value: end <= o.start ? (end === o.start ? "AdjacentBefore" : "Before") : start >= o.end ? "After" : "Overlaps" }; },
    };
    return r;
  }
  const cursorRange = () => range(doc.cursor, doc.cursor);
  // Paragraph layout (W6.02): kept in x.fmt, written only when a value is set; Word's defaults otherwise.
  const LAYOUT = { alignment: "Left", lineSpacing: 12, spaceBefore: 0, spaceAfter: 8, firstLineIndent: 0, leftIndent: 0, rightIndent: 0 };
  const FONT = { name: "Calibri", size: 11, bold: false, italic: false };
  const stored = (get, defaults) => Object.defineProperties({ load() { return this; } }, Object.fromEntries(Object.keys(defaults).map((k) => [k, { enumerable: true, get: () => (k in get() ? get()[k] : typeof defaults[k] === "function" ? defaults[k]() : defaults[k]), set: (v) => { get()[k] = v; doc.layoutWrites = (doc.layoutWrites ?? 0) + 1; } }])));
  // A footnote's paragraph, and words of a paragraph with several fonts (x.words: [{ text, font }]).
  const wordRanges = (x) => collection((x.words ?? []).map((w) => ({ get text() { return w.text; }, load() { return this; }, font: stored(() => w.font, FONT) })));
  const loose = (x) => Object.defineProperties({ get text() { return typeof x.text === "string" ? x.text : ""; }, styleBuiltIn: "FootnoteText", style: "Dipnot Metni", tableNestingLevel: 0, isListItem: false, load() { return this; }, getTextRanges: () => wordRanges(x), font: layout(x).font }, Object.getOwnPropertyDescriptors(stored(() => (x.fmt ??= {}), LAYOUT)));
  const entryOf = (t) => ({ kind: "text", text: t });
  // With x.words the paragraph's font is what its words have in common, "" / null when they differ.
  const common = (x, k, none) => (new Set(x.words.map((w) => w.font[k])).size === 1 ? x.words[0].font[k] : none);
  // Künye's paragraph styles (Document.addStyle). Applying one drops the direct formatting that covers
  // more than half of the paragraph, as Word does.
  doc.styles = {};
  const ofStyle = (x, part, defaults) => Object.fromEntries(Object.keys(defaults).map((k) => [k, () => doc.styles[x.named]?.[part][k] ?? defaults[k]]));
  // doc.refuse: calls this Word refuses ("style", "table", "break", "insert").
  const refuse = (what) => { if (doc.refuse?.includes(what)) throw Object.assign(new Error("Word: GeneralException"), { code: "GeneralException", debugInfo: { errorLocation: what } }); };
  function applyStyle(x, name) {
    refuse("style");
    if (name !== null && !doc.styles[name]) throw new Error("Word: ItemNotFound " + name);
    if (name === null) delete x.named; // null: Normal
    else x.named = name;
    doc.layoutWrites = (doc.layoutWrites ?? 0) + 1;
    if (!x.words) { x.fmt = {}; return; }
    const total = x.words.reduce((a, w) => a + w.text.length, 0);
    for (const k of Object.keys(FONT)) {
      const by = new Map();
      for (const w of x.words) by.set(w.font[k] ?? FONT[k], (by.get(w.font[k] ?? FONT[k]) ?? 0) + w.text.length);
      const [value, n] = [...by].sort((a, b) => b[1] - a[1])[0];
      if (n * 2 > total) for (const w of x.words) if ((w.font[k] ?? FONT[k]) === value) w.font[k] = doc.styles[name]?.font[k] ?? FONT[k];
    }
  }
  const styleObject = (name) => ({ isNullObject: false, nameLocal: name, load() { return this; }, font: stored(() => doc.styles[name].font, FONT), paragraphFormat: stored(() => doc.styles[name].format, LAYOUT) });
  const layout = (x) => ({ font: x.words
    ? { load() { return this; }, get name() { return common(x, "name", ""); }, set name(v) { for (const w of x.words) w.font.name = v; }, get size() { return common(x, "size", null); }, set size(v) { for (const w of x.words) w.font.size = v; }, get bold() { return common(x, "bold", null) ?? false; }, get italic() { return x.words.some((w) => w.font.italic) ? (x.words.every((w) => w.font.italic) ? true : null) : false; } }
    : stored(() => ((x.fmt ??= {}).font ??= {}), ofStyle(x, "font", FONT)) });
  const paraAt = (i) => { const x = doc.flow[i]; return Object.defineProperties({ get text() { return x.text ?? ""; }, get styleBuiltIn() { return x.style && /^(Heading[1-9]|Caption)$/.test(x.style) ? x.style : "Normal"; }, get style() { return x.named ?? x.styleName ?? x.style ?? "Normal"; }, set style(v) { applyStyle(x, v); }, getRange(loc) { return range(i, i + 1).getRange(loc); }, load() { return this; }, tableNestingLevel: x.inTable ? 1 : 0, isListItem: false, getTextRanges: () => wordRanges(x), set styleBuiltIn(v) { if (v === "Normal" && x.named) applyStyle(x, null); else x.style = v; },
    getPrevious() { return paraAt(doc.flow.indexOf(x) - 1); },
    // A table after a deleted paragraph stays in the document, as in Word.
    delete() { const i = doc.flow.indexOf(x); if (x.tableAfter) (doc.orphans ??= []).push(x); for (const b of Object.values(doc.bookmarks)) { if (b.entry === x && b.last !== x) b.entry = doc.flow[i + 1]; else if (b.last === x) b.last = doc.flow[i - 1]; } doc.flow.splice(i, 1); },
    insertParagraph(t, where) { refuse("insert"); const n = entryOf(t); doc.flow.splice(doc.flow.indexOf(x) + (where === "Before" ? 0 : 1), 0, n); return paraAt(doc.flow.indexOf(n)); },
    insertBreak(type) { refuse("break"); x.breakAfter = type; }, insertTable(rows, cols, where, values) { refuse("table"); x.tableAfter = values; return { font: {} }; }, font: layout(x).font }, Object.getOwnPropertyDescriptors(stored(() => { x.fmt ??= {}; return x.fmt; }, ofStyle(x, "format", LAYOUT)))); };
  doc.paraAt = paraAt;
  const selection = {
    get pages() { return collection([{ index: doc.selPage ?? 1 }]); },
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
    get start() { return doc.cursor; },
    get end() { return doc.cursor; },
    getRange(loc) {
      return {
        start: doc.cursor, end: doc.cursor,
        insertField(l, type, text) { return cursorRange().insertField(l, type, text); },
        insertText(t) {
          const fn = noteAtCursor();
          if (fn) return { insertContentControl() { const cc = makeCC("inline"); cc.runs = [{ text: t, font: {} }]; fn.text += doc.noteGap ?? ""; fn.controls.push(cc); return cc; } };
          return { insertContentControl() { const cc = makeCC("inline"); cc.runs = [{ text: t, font: {} }]; insertAtCursor({ cc }); return cc; } };
        },
        insertFootnote() {
          if (noteAtCursor()) throw Object.assign(new Error("Word: NotAllowed"), { code: "NotAllowed" });
          const fn = { controls: [], text: "" };
          insertAtCursor({ fn });
          return { reference: { getRange() { return { select() { doc.noteCursor = null; doc.cursor = doc.flow.findIndex((x) => x.fn === fn) + 1; doc.cursorAfterMark = true; } }; } }, body: { getRange() { return { insertText(t) { return { insertContentControl() { const cc = makeCC("inline"); cc.runs = [{ text: t, font: {} }]; fn.controls.push(cc); return cc; } }; } }; } } };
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
        get text() { const x = doc.flow[Math.max(0, doc.cursor - 1)]; return x ? (x.cc ? x.cc.text : x.text ?? "") : ""; },
        load() { return this; },
        getRange(loc) { if (loc === "Content" || loc === "Whole") return range(Math.max(0, doc.cursor - 1), Math.max(1, doc.cursor)); return { expandTo() {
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
    get paragraphs() { return collection(doc.flow.map((x, i) => (x.kind === "text" || x.style ? i : -1)).filter((i) => i >= 0).map(paraAt)); },
    getRange(loc) { return loc === "Start" ? range(0, 0) : loc === "End" ? range(doc.flow.length, doc.flow.length) : range(0, doc.flow.length); },
    get text() { return doc.flow.map((x) => (x.cc ? x.cc.text : x.fn ? "" : x.text ?? "")).join(""); },
    load() { return this; },
    insertParagraph(t) { const n = entryOf(t); doc.flow.push(n); return paraAt(doc.flow.length - 1); },
    get fields() {
      return collection(doc.flow.filter((x) => x.field).map((x) => x.field.ref ? refField(x.field) : fieldProxy(x.field.code, (n) => { const i = doc.flow.indexOf(x); doc.flow[i] = n.block ? { cc: n.cc } : { cc: n.cc }; })));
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
          type: "Footnote",
          body: { get paragraphs() { return collection([loose((x.fn.layout ??= { get text() { return x.fn.controls.map((c) => c.text).join("") + x.fn.text; } }))]); }, getRange(loc) { const whole = range(posOf(x), posOf(x) + 1, x); return { getBookmarks: whole.getBookmarks, insertBookmark: whole.insertBookmark, compareLocationWith() { const i = doc.noteCursor == null ? -1 : doc.flow.filter((y) => y.fn).indexOf(x); return { value: i === doc.noteCursor ? "Contains" : "Unrelated" }; }, insertText(t) { x.fn.text = ""; x.fn.controls = []; return { insertContentControl() { const n = makeCC("inline"); n.runs = [{ text: t, font: {} }]; x.fn.controls.push(n); return n; } }; } }; }, search(t, o) { const hay = o && o.matchCase === false ? x.fn.text.toLocaleLowerCase("tr") : x.fn.text; const needle = o && o.matchCase === false ? t.toLocaleLowerCase("tr") : t; const letter = (c) => c !== undefined && /[\p{L}\p{M}]/u.test(c); const out = []; let i = 0; while ((i = hay.indexOf(needle, i)) >= 0) { if ((!(o && (o.matchPrefix || o.matchWholeWord)) || !letter(hay[i - 1])) && (!(o && o.matchWholeWord) || !letter(hay[i + t.length]))) { const off = i; out.push({ parentContentControlOrNullObject: { isNullObject: true, tag: "", load() { return this; } }, select() { doc.searchSelected = { text: x.fn.text.slice(off, off + t.length), note: true }; }, insertText(nt) { x.fn.text = x.fn.text.slice(0, off) + nt + x.fn.text.slice(off + t.length); return {}; } }); } i += t.length; } return collection(out); }, contentControls: ccs, get fields() { return collection((x.fn.fields ?? []).map((f) => fieldProxy(f.code, (n) => { x.fn.fields.splice(x.fn.fields.indexOf(f), 1); x.fn.controls.push(n.cc); }))); }, get text() { return x.fn.controls.map((c) => c.text).join("") + x.fn.text + (x.fn.fields ?? []).map((f) => f.text).join(""); }, load() { return this; } },
          delete() { doc.flow.splice(doc.flow.indexOf(x), 1); },
          reference: { select() { doc.selected = null; doc.noteCursor = null; doc.cursor = posOf(x); }, get start() { return posOf(x); }, get end() { return posOf(x) + 1; }, compareLocationWith(o) { return range(posOf(x), posOf(x) + 1).compareLocationWith(o); }, insertBookmark(name) { doc.bookmarks[name] = { fn: x.fn }; }, getBookmarks() { return { value: Object.entries(doc.bookmarks).filter(([, b]) => b.fn === x.fn).map(([n]) => n) }; }, getRange() { return { expandTo: cursorGap }; }, insertText(t) { const at = () => doc.flow.indexOf(x); const put = (s) => ({ insertContentControl() { const n = makeCC("inline"); n.runs = [{ text: s, font: {} }]; doc.flow.splice(at(), 0, { cc: n }); return n; } }); if (t.trim()) return put(t); doc.flow.splice(at(), 0, { kind: "text", text: t }); return { font: {}, insertText: put }; } },
        };
      }));
    },
    get endnotes() { return collection([]); },
    // Word's search over the plain text of the body (not inside controls); a range re-finds its occurrence when replaced.
    search(t, o) {
      // Real Word: at most 255 characters, else the sync fails; "^^" is a literal "^".
      if (t.length > 255) throw new Error("SearchStringInvalidOrTooLong");
      t = t.replace(/\^\^/g, "^");
      // matchCase: false folds case (Turkish); matchPrefix: the text must start a word.
      const fold = (s) => (o && o.matchCase === false ? s.toLocaleLowerCase("tr") : s);
      const isLetter = (c) => c !== undefined && /[\p{L}\p{M}]/u.test(c);
      const startsWord = (s, i) => !(o && (o.matchPrefix || o.matchWholeWord)) || !isLetter(s[i - 1]);
      const endsWord = (s, i) => !(o && o.matchWholeWord) || !isLetter(s[i + t.length]);
      const occurrences = () => doc.flow.flatMap((x) => { if (x.cc || x.fn || typeof x.text !== "string") return []; const out = []; const hay = fold(x.text), needle = fold(t); let i = 0; while ((i = hay.indexOf(needle, i)) >= 0) { if (startsWord(hay, i) && endsWord(hay, i)) out.push({ x, off: i }); i += t.length; } return out; });
      // Italic places of a text are kept in x.italic ([start, end] pairs); null: only a part is italic, as in Word.
      const slant = (x, a, b) => Object.defineProperties({}, { italic: { get: () => { const on = Array.from({ length: b - a }, (_, i) => (x.italic ?? []).some(([p, q]) => a + i >= p && a + i < q)); return on.every(Boolean) ? true : on.some(Boolean) ? null : false; }, set: (v) => { if (!v) throw new Error("fakeword: italic off"); (x.italic ??= []).push([a, b]); } } });
      return collection(occurrences().map((_, n) => ({
        load() { return this; },
        get font() { const o = occurrences()[n]; return slant(o.x, o.off, o.off + t.length); },
        search(t2) { const o = occurrences()[n]; const i = o.x.text.slice(o.off, o.off + t.length).indexOf(t2); return collection(i < 0 ? [] : [{ text: t2, font: slant(o.x, o.off + i, o.off + i + t2.length) }]); },
        get text() { const o = occurrences()[n]; return o ? o.x.text.slice(o.off, o.off + t.length) : t; },
        select() { const { x, off } = occurrences()[n]; doc.searchSelected = { text: x.text.slice(off, off + t.length), n }; },
        parentContentControlOrNullObject: { isNullObject: true, tag: "", load() { return this; } },
        insertText(nt, where) {
          const { x, off } = occurrences()[n];
          if (where === "After") { x.text = x.text.slice(0, off + t.length) + nt + x.text.slice(off + t.length); return {}; }
          // Replace: plain text in place; a content control is made only when asked for (a citation).
          x.text = x.text.slice(0, off) + nt + x.text.slice(off + t.length);
          return {
            insertContentControl() {
              const after = x.text.slice(off + nt.length);
              x.text = x.text.slice(0, off);
              const cc = makeCC("inline");
              cc.runs = [{ text: nt, font: {} }];
              doc.flow.splice(doc.flow.indexOf(x) + 1, 0, { cc }, { kind: "text", text: after });
              return cc;
            },
          };
        },
      })));
    },
  };
  // doc.syncDelay (ms) models Word's round trip for the performance laboratory; the smoke test leaves it 0.
  doc.noteStyle = { font: {}, format: {} };
  doc.pages = [{}];
  const noteStyle = { isNullObject: false, nameLocal: "Dipnot Metni", load() { return this; }, font: stored(() => doc.noteStyle.font, { name: "Calibri", size: 10, bold: false }), paragraphFormat: stored(() => doc.noteStyle.format, { ...LAYOUT, spaceAfter: 0 }) };
  doc.headStyles = {};
  const headStyle = (l) => { const s = (doc.headStyles[l] ??= { font: {}, format: {} }); return { isNullObject: false, nameLocal: "Başlık " + l, load() { return this; }, font: stored(() => s.font, { name: "Calibri Light", size: 18 - 2 * l, bold: false, color: "#2F5496" }), paragraphFormat: stored(() => s.format, { ...LAYOUT, spaceBefore: 12, spaceAfter: 0 }) }; };
  const PAGE = { pageWidth: 595.3, pageHeight: 841.9, topMargin: 70.85, rightMargin: 70.85, bottomMargin: 70.85, leftMargin: 70.85, differentFirstPageHeaderFooter: false, oddAndEvenPagesHeaderFooter: false };
  const withFirst = (items) => ({ ...collection(items), getFirst: () => items[0] });
  // Headers and footers of the first section: { text, fmt }, a page number field shown as "7".
  doc.pageLines = {};
  const pageLine = (key) => {
    const x = (doc.pageLines[key] ??= { text: "" });
    const p = Object.defineProperties({ insertText(t, loc) { refuse("header"); x.text = loc === "Start" ? t + x.text : x.text + t; }, getRange: () => ({ insertField(_l, type) { refuse("pagefield"); if (type !== "Page") throw new Error("field " + type); x.text += "7"; } }), font: stored(() => ((x.fmt ??= {}).font ??= {}), FONT) }, Object.getOwnPropertyDescriptors(stored(() => (x.fmt ??= {}), LAYOUT)));
    return { get text() { return x.text; }, load() { return this; }, clear() { x.text = ""; }, paragraphs: { getFirst: () => p } };
  };
  const document_ = {
    body,
    // A Turkish Word: the style is found by its Turkish name only.
    getStyles: () => ({ getByNameOrNullObject: (n) => (n === "Dipnot Metni" ? noteStyle : /^Başlık [1-3]$/.test(n) ? headStyle(Number(n.at(-1))) : doc.styles[n] ? styleObject(n) : { isNullObject: true, load() { return this; } }) }),
    addStyle(n) { if (doc.styles[n]) throw new Error("Word: style exists"); doc.styles[n] = { font: {}, format: {} }; return styleObject(n); },
    get sections() { return withFirst(doc.pages.map((_, i) => ({ pageSetup: stored(() => doc.pages[i], PAGE), getHeader: (t) => pageLine("header" + t), getFooter: (t) => pageLine("footer" + t) }))); },
    getSelection: () => selection,
    get activeWindow() { return { activate() {}, setFocus() { if (doc.desktop === "reddeder") throw new Error("Word: NotImplemented"); doc.focused = (doc.focused ?? 0) + 1; } }; },
    getBookmarkRangeOrNullObject(name) {
      const b = doc.bookmarks[name];
      const i = b ? markPos(b) : -1;
      if (i < 0) return { isNullObject: true, load() { return this; } };
      return range(i, b.last && posOf(b.last) >= i ? posOf(b.last) + 1 : i + 1, b.fn ? doc.flow[i] : undefined);
    },
    deleteBookmark(name) { delete doc.bookmarks[name]; },
  };
  const context = { document: document_, sync: async () => { doc.syncs = (doc.syncs ?? 0) + 1; if (doc.syncDelay) await new Promise((r) => setTimeout(r, doc.syncDelay)); } };
  window.Word = { run: async (fn) => fn(context), Style: { heading1: "Heading1", normal: "Normal" } };
  // Real Office: several handlers may be added only if their function names differ; a second
  // handler with the same name (two anonymous arrows included) is refused with a failed status.
  const selHandlers = [];
  const selHandler = () => selHandlers.forEach((h) => h());
  window.__fireSelection = selHandler;
  window.Office = {
    onReady: (cb) => Promise.resolve().then(() => cb({ host: "Word" })),
    AsyncResultStatus: { Succeeded: "succeeded", Failed: "failed" },
    EventType: { DocumentSelectionChanged: "sel" },
    context: {
      requirements: { isSetSupported: (name, v) => (name === "WordApiDesktop" && Boolean(doc.desktop)) || name === "WordApi" && (v !== "1.5" || doc.footnotes) },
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
