// Content Security Policy of the Künye pane (taskpane.html, commands.html).
// Data in the library or a document can never become script: only the
// pane's own files and Office.js run, and the pane talks only to the
// services listed under connect-src (each one a feature of the pane).
// Keep this list in sync with the fetches in src/ (smoke reports violations).
const connect = [
  "'self'",
  "blob:",
  "data:",
  // Online library sync (and the desktop program's local API).
  "https://api.zotero.org",
  "http://localhost:23119",
  "http://127.0.0.1:23119",
  // DOI, PubMed, arXiv lookups (doi.org redirects to the registration agency).
  "https://api.crossref.org",
  "https://doi.org",
  "https://data.crossref.org",
  "https://api.datacite.org",
  "https://data.datacite.org",
  "https://eutils.ncbi.nlm.nih.gov",
  "https://export.arxiv.org",
  // ISBN lookups.
  "https://sru.k10plus.de",
  "https://services.dnb.de",
  "https://www.googleapis.com",
  "https://openlibrary.org",
  // Vefeyât: Wikidata search.
  "https://www.wikidata.org",
  "https://query.wikidata.org",
];
const office = ["https://appsforoffice.microsoft.com", "https://*.office.com", "https://*.officeapps.live.com", "https://*.microsoft.com"];

// KI-066 (docs/KI-066-DENEME.md): the test channel alone may reach the Künye Masaüstü prototype's
// local API, so the connection can be tried in real Word. The stable channel's policy is unchanged.
export const DESKTOP_PORTS = [41760, 41761, 41762, 41763];
const desktopTest = DESKTOP_PORTS.flatMap((p) => [`http://127.0.0.1:${p}`, `http://localhost:${p}`]);

/** The pane's policy; channel "deneme" adds the desktop prototype's ports (KI-066). */
export function cspFor(channel = "kararli") {
  const extra = channel === "deneme" ? ` ${desktopTest.join(" ")}` : "";
  return [
  "default-src 'self'",
  // wasm-unsafe-eval: the text recognizer (WebAssembly); no eval, no inline script.
  `script-src 'self' 'wasm-unsafe-eval' ${office.join(" ")}`,
  "worker-src 'self' blob:",
  `connect-src ${connect.join(" ")} ${office.join(" ")}${extra}`,
  "img-src 'self' data: blob:",
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  `frame-src 'self' ${office.join(" ")}`,
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'none'",
  ].join("; ");
}

export const CSP = cspFor("kararli");
export const cspMeta = (channel = "kararli") => `<meta http-equiv="Content-Security-Policy" content="${cspFor(channel)}" />`;
export const CSP_META = cspMeta("kararli");
