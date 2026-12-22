/**
 * Moving a thesis written with another citation program to Künye without changing what its
 * footnotes say: the pure parts of the conversion (src/addin/pane/foreign.ts does the DOCX).
 */
import type { CslItem, Segment } from "./types.js";
import { fromCsl, toCsl } from "./zotero.js";

const FLAGS = ["italic", "bold", "smallCaps", "superscript", "subscript", "underline"] as const;

const escape = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** Runs → the HTML htmlToSegments reads back: a kept footnote keeps its italics on every later rewrite. */
export function segmentsToHtml(segments: readonly Segment[]): string {
  return segments
    .map((s) => {
      let html = escape(s.text);
      if (s.smallCaps) html = `<span style="font-variant:small-caps;">${html}</span>`;
      if (s.underline) html = `<u>${html}</u>`;
      if (s.superscript) html = `<sup>${html}</sup>`;
      if (s.subscript) html = `<sub>${html}</sub>`;
      if (s.bold) html = `<b>${html}</b>`;
      if (s.italic) html = `<i>${html}</i>`;
      return html;
    })
    .join("");
}

/** Same characters, and the same look on every letter and digit (spaces are not compared). */
export function sameLook(a: readonly Segment[], b: readonly Segment[]): boolean {
  const flat = (list: readonly Segment[]) =>
    list
      .flatMap((s) => {
        const look = FLAGS.map((f) => (s[f] ? 1 : 0)).join("");
        return [...s.text.normalize("NFC").replace(/\s+/gu, "")].map((c) => (/[\p{L}\p{N}]/u.test(c) ? c + look : c));
      })
      .join("");
  return flat(a) === flat(b);
}

/** Data no footnote or bibliography prints: a difference here is not a different künye. */
const UNPRINTED = new Set(["id", "abstract", "note", "keyword", "accessed", "source", "citation-key", "citation-label", "call-number"]);

const LABELS: Record<string, string> = {
  type: "tür", title: "başlık", "title-short": "kısa başlık", author: "yazar", editor: "editör", translator: "çeviren", issued: "tarih",
  publisher: "yayınevi", "publisher-place": "basım yeri", edition: "baskı", volume: "cilt", issue: "sayı", page: "sayfa aralığı",
  "container-title": "dergi/kitap adı", "collection-title": "dizi", language: "dil", URL: "adres", DOI: "DOI",
};

function readable(value: unknown): string {
  if (value === undefined || value === null || value === "") return "—";
  if (Array.isArray(value))
    return value.map((n: Record<string, string>) => n.literal ?? [n.given, n["dropping-particle"], n["non-dropping-particle"], n.family].filter(Boolean).join(" ")).join(", ");
  if (typeof value === "object") {
    const d = value as { "date-parts"?: unknown[][]; literal?: string; raw?: string };
    return d["date-parts"]?.map((p) => p.join(".")).join("–") ?? d.literal ?? d.raw ?? JSON.stringify(value);
  }
  return String(value);
}

/** What a künye prints, in one shape whichever program wrote it. */
export function printed(data: CslItem): Record<string, string> {
  const csl = toCsl(fromCsl(data, "belge"));
  return Object.fromEntries(
    Object.entries(csl)
      .filter(([k, v]) => !UNPRINTED.has(k) && v !== undefined && v !== "")
      .map(([k, v]) => [k, readable(v)] as const)
      .sort(([a], [b]) => (a < b ? -1 : 1)),
  );
}

/** "yayınevi: Dergâh → Ensar": what differs between two künyes of one work. */
export function differences(a: Record<string, string>, b: Record<string, string>): string[] {
  return [...new Set([...Object.keys(a), ...Object.keys(b)])]
    .filter((k) => (a[k] ?? "—") !== (b[k] ?? "—"))
    .map((k) => `${LABELS[k] ?? k}: ${a[k] ?? "—"} → ${b[k] ?? "—"}`);
}

const plain = (s: string) =>
  s.normalize("NFD").replace(/\p{M}+/gu, "").toLocaleLowerCase("tr").replace(/ı/g, "i").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

export interface ListedWork {
  readonly title: string;
  readonly author: string;
}

/**
 * The old bibliography against the works of the new one, by title: lines nothing answers for
 * (a work that would be lost) and works the old one did not have.
 */
export function compareBibliography(old: readonly string[], works: readonly ListedWork[]): { lost: string[]; added: ListedWork[] } {
  const lines = old.filter((l) => plain(l)).map((l) => ({ line: l, text: ` ${plain(l)} ` }));
  const matched = new Set<string>();
  const added: ListedWork[] = [];
  for (const w of works) {
    const full = plain(w.title);
    const main = plain(w.title.split(/[:.]/)[0] ?? "");
    const by = (title: string) => (title ? lines.filter((l) => l.text.includes(` ${title} `)) : []);
    const hits = by(full).length ? by(full) : by(main);
    if (!hits.length) added.push(w);
    // Two works can share a title: the author decides, when any line has it.
    const author = plain(w.author);
    const own = author ? hits.filter((l) => l.text.includes(` ${author} `)) : [];
    for (const l of own.length ? own : hits) matched.add(l.line);
  }
  return { lost: lines.filter((l) => !matched.has(l.line)).map((l) => l.line), added };
}
