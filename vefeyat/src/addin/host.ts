/**
 * Where the pane runs. On its own (vefeyat/taskpane.html) everything is the
 * page itself. Inside Künye the pane lives in a shadow root of Künye's
 * Vefeyât tab: element lookups go to that root, files are fetched from
 * Künye's vefeyat/ folder, and work that follows the Word selection waits
 * while the tab is hidden.
 */
import type { Person } from "../core/index.js";
import type { LocalPerson, TableRow } from "./persons.js";

/** What Künye's single person list ("Şahıslarım") needs from Vefeyât. */
export interface OwnPersonsContext {
  /** Catalog rows (DİA and the extra catalogs), without the Şahıslar table and the document's own records. */
  readonly catalog: readonly Person[];
  /** The document's own records (Kendi şahıslarım). */
  readonly locals: readonly LocalPerson[];
  /** Puts an own record into the form below the list. */
  edit(shortName: string): void;
  /** Removes an own record from the document. */
  remove(shortName: string): Promise<void>;
}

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
  /** Şahıslar table names the user said are not the catalog person of the same name: kept as persons of their own. */
  distinctTable: readonly string[];
  /** Künye draws one list of the Şahıslar table and the document's own records in this container; null on its own. */
  ownPersons: ((container: HTMLElement, context: OwnPersonsContext) => void) | null;
  /** Künye draws the selected person's card (identity, sourced information, works) in this container; null on its own. */
  explain?: (alias: string, candidates: readonly Person[], locals: readonly LocalPerson[], text: string, confirmed: Person | null) => Promise<string[]>;
  personCard: ((container: HTMLElement, context: PersonCardContext) => void) | null;
  /** Teslim öncesi temizle inside Künye: Künye turns its citations and bibliography into plain text; returns what it did, for the message. */
  finalizeCitations?: () => Promise<string>;
}

/** What Künye's person card needs: the person Vefeyât resolved the selected name to. */
export interface PersonCardContext {
  readonly person: Person;
  /** The working catalog (DİA, extra catalogs, the Şahıslar table and the document's own records). */
  readonly catalog: readonly Person[];
  readonly locals: readonly LocalPerson[];
}

export const host: Host = { root: null, base: "", embedded: false, visible: () => true, table: [], distinctTable: [], ownPersons: null, personCard: null };

/** A ribbon path in a message: Vefeyât's own tab on its own, Künye's groups inside Künye. */
export const ribbonPath = (own: string, kunye: string): string => (host.embedded ? kunye : own);

/** The document or shadow root the pane's elements are in. */
export const paneRoot = (): Document | ShadowRoot => host.root ?? document;
