/**
 * Where the pane runs. On its own (vefeyat/taskpane.html) everything is the
 * page itself. Inside Künye the pane lives in a shadow root of Künye's
 * Vefeyât tab: element lookups go to that root, files are fetched from
 * Künye's vefeyat/ folder, and work that follows the Word selection waits
 * while the tab is hidden.
 */
import type { TableRow } from "./persons.js";

export interface Host {
  /** Künye's tab sets this; null means the page itself. */
  root: Document | ShadowRoot | null;
  /** Prefix for files the pane fetches ("" on its own, "vefeyat/" in Künye). */
  base: string;
  /** True inside Künye: Künye boots Office, checks for updates and shows the version. */
  embedded: boolean;
  /** Whether the pane can be seen (Künye: its tab is open). */
  visible: () => boolean;
  /** Künye's Şahıslar table (the user's own), used as one more catalog. */
  table: readonly TableRow[];
}

export const host: Host = { root: null, base: "", embedded: false, visible: () => true, table: [] };

/** The document or shadow root the pane's elements are in. */
export const paneRoot = (): Document | ShadowRoot => host.root ?? document;
