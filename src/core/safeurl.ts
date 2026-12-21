/**
 * The one filter for URLs that come from data (library records, imports,
 * notes, the document copy) and end up in an `href` or `src` in the pane.
 * Only web, mail and the pane's own blob: addresses pass; `javascript:`,
 * `data:`, `vbscript:`, `file:` and anything unknown are dropped.
 */

/** Schemes a data URL may use in the pane. */
const SAFE = new Set(["http:", "https:", "mailto:"]);

/**
 * The URL if it is safe to put in href/src, otherwise null. `origin` is the
 * pane's own origin: blob: URLs are allowed only when created by the pane,
 * and relative URLs resolve against it. `extra` lets a caller accept one
 * more scheme (notes keep the `zotero:` links other programs write).
 */
export function safeUrl(raw: unknown, origin: string, extra: readonly string[] = []): string | null {
  if (typeof raw !== "string") return null;
  // The WHATWG URL parser is the one the browser uses for href/src, so its
  // reading of the scheme ("java\tscript:", leading spaces …) is the browser's.
  const value = raw.trim();
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value, origin);
  } catch {
    return null;
  }
  const scheme = url.protocol.toLowerCase();
  if (SAFE.has(scheme)) return url.href;
  if (scheme === "blob:") {
    // blob:https://pane.origin/uuid
    try {
      return new URL(url.pathname).origin === new URL(origin).origin ? url.href : null;
    } catch {
      return null;
    }
  }
  if (extra.includes(scheme)) return url.href;
  return null;
}

/** Attributes whose value is a URL the browser may follow or load. */
export const URL_ATTRS = new Set(["href", "src", "action", "formaction", "xlink:href", "poster", "srcset", "data", "background", "cite"]);

/**
 * The type to open an attachment with in a tab, or null when it must be
 * saved instead: HTML, SVG, XML and unknown types could run script with the
 * pane's rights (its library, its storage) if opened from a blob: URL.
 */
export function inlineType(type: string | undefined): string | null {
  const t = (type ?? "").toLowerCase().split(";")[0]?.trim() ?? "";
  return ["application/pdf", "image/png", "image/jpeg", "image/gif", "image/webp"].includes(t) ? t : null;
}
