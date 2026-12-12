import { normalize } from "./normalize.js";

export interface LocalIdentity {
  readonly shortName: string;
  readonly deathDate: string;
  readonly identity?: string;
}

/** Eski belgedeki ilk düzeltmede önceki kimliğin dayanağını koru. */
export function localIdentity(row: LocalIdentity): string {
  const date = row.deathDate.replace(/\s+/g, " ").trim().replace(/^-+$/, "");
  return row.identity ?? (normalize(row.shortName) + "|" + date);
}

export function newLocalIdentity(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return "id:" + Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
