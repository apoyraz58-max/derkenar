/**
 * Note HTML sanitizer. Notes come from imports, sync, other people's
 * documents and the user; only formatting survives. Kept apart from the
 * editor so the smoke test can run it alone in a real browser parser.
 */
import { safeUrl } from "../../core/safeurl.js";

const ALLOWED = new Set(["P", "BR", "B", "STRONG", "I", "EM", "U", "S", "SUP", "SUB", "H1", "H2", "H3", "UL", "OL", "LI", "BLOCKQUOTE", "A", "SPAN", "DIV", "PRE", "CODE"]);
/** Elements dropped with everything inside them (their text is not note text). */
const DROP = new Set(["SCRIPT", "STYLE", "TEMPLATE", "IFRAME", "FRAME", "FRAMESET", "OBJECT", "EMBED", "APPLET", "NOSCRIPT", "NOEMBED", "NOFRAMES", "TEXTAREA", "TITLE", "XMP", "PLAINTEXT", "SELECT", "OPTION", "SVG", "MATH", "HEAD", "META", "LINK", "BASE"]);
/** Deeper than this is not a real note; the rest is kept as plain text. */
const MAX_DEPTH = 64;

/**
 * Keeps only safe formatting (no scripts, styles or event handlers).
 *
 * The parsed note is never edited in place: a new tree is built from it,
 * copying text and the allowed elements only (with at most a filtered href).
 * Nothing from the input is ever moved into the output, so nesting tricks
 * (`<x><y><img onerror>`) cannot leave an element behind, however deep.
 */
export function cleanNoteHtml(html: string): string {
  const parsed = new DOMParser().parseFromString(`<!doctype html><body>${html}`, "text/html");
  const out = document.implementation.createHTMLDocument("");
  const root = out.createElement("div");
  const copy = (from: Node, to: Element, depth: number): void => {
    for (const child of [...from.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) {
        to.append(out.createTextNode(child.nodeValue ?? ""));
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue; // comments, CDATA, processing instructions
      const el = child as Element;
      const tag = el.tagName.toUpperCase();
      if (DROP.has(tag) || el.namespaceURI !== "http://www.w3.org/1999/xhtml") continue;
      if (depth >= MAX_DEPTH) {
        to.append(out.createTextNode(el.textContent ?? ""));
        continue;
      }
      if (!ALLOWED.has(tag)) {
        // Unknown wrapper: keep what it contains, not the element.
        copy(el, to, depth + 1);
        continue;
      }
      const made = out.createElement(tag === "DIV" ? "p" : tag.toLowerCase());
      if (tag === "A") {
        const href = safeUrl(el.getAttribute("href"), location.href, ["zotero:"]);
        if (href) made.setAttribute("href", href);
      }
      copy(el, made, depth + 1);
      to.append(made);
    }
  };
  copy(parsed.body, root, 0);
  return root.innerHTML.trim();
}
