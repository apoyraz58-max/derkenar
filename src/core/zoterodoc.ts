/**
 * Documents written with Zotero's Word plugin: each citation is a Word field
 *   ADDIN ZOTERO_ITEM CSL_CITATION {"citationID":…,"citationItems":[{"uris":[…/items/ABCD1234],"itemData":{…CSL…},"locator":"45","label":"page","prefix":"bk.",…}],"properties":{"plainCitation":…,"noteIndex":1}}
 * and the bibliography a field "ADDIN ZOTERO_BIBL {…} CSL_BIBLIOGRAPHY".
 * Everything a Künye citation needs is in the field: the works (with their
 * Zotero keys and full CSL data), pages, prefixes.
 */
import type { CiteRef, CslItem } from "./types.js";

export interface ZoteroFieldWork {
  /** Zotero item key (the last part of the item's URI), when there is one. */
  readonly key?: string;
  readonly data: CslItem;
  readonly uri?: string;
  readonly recovered?: true;
  readonly selectedKey?: string;
  readonly ref: Omit<CiteRef, "id">;
}

export type ZoteroField =
  | {
      readonly kind: "citation";
      readonly works: ZoteroFieldWork[];
      readonly text: string;
      readonly noteIndex: number;
      /** The user changed the citation's text by hand in Word (Zotero's dontUpdate): the text is theirs. */
      readonly edited?: true;
    }
  | {
      readonly kind: "bibliography";
      /** Works put in the bibliography without a citation, and cited works taken out of it (item URIs). */
      readonly uncited?: string[];
      readonly omitted?: string[];
    };

export function isZoteroFieldCode(code: string): boolean {
  return /^\s*ADDIN\s+ZOTERO_(ITEM|BIBL)\b/i.test(code);
}

/** The JSON in a field code (from the first "{" to its matching "}"). */
function jsonIn(code: string): unknown {
  const start = code.indexOf("{");
  if (start < 0) return null;
  let depth = 0;
  let inString = false;
  for (let i = start; i < code.length; i++) {
    const ch = code[i]!;
    if (inString) {
      if (ch === "\\") i++;
      else if (ch === '"') inString = false;
    } else if (ch === '"') inString = true;
    else if (ch === "{") depth++;
    else if (ch === "}" && --depth === 0) {
      try {
        return JSON.parse(code.slice(start, i + 1));
      } catch {
        return null;
      }
    }
  }
  return null;
}

interface ZCitation {
  citationItems?: {
    uris?: string[];
    uri?: string[];
    itemData?: CslItem;
    locator?: string;
    label?: string;
    prefix?: string;
    suffix?: string;
    "suppress-author"?: boolean;
  }[];
  properties?: { plainCitation?: string; formattedCitation?: string; noteIndex?: number; dontUpdate?: boolean };
}

type CitationItem = NonNullable<ZCitation["citationItems"]>[number];

function itemUri(ci: CitationItem): string | undefined {
  const uris = ci.uris ?? ci.uri;
  const uri = typeof uris === "string" ? uris : uris?.[0];
  return typeof uri === "string" &&
    /^https?:\/\/(?:www\.)?zotero\.org\/(?:users\/(?:local\/)?|groups\/)[^/]+\/items\/[A-Z0-9]{8}$/i.test(uri)
    ? uri
    : undefined;
}

export type FieldSources = Map<string, CslItem | null>;

/** The item key at the end of an item's URI. */
export function uriKey(uri: string): string {
  return uri.slice(-8).toUpperCase();
}

/** Only complete embedded data from the exact same library and item URI.
 * Conflicting versions make the URI unusable for recovery. */
export function fieldSources(codes: readonly string[]): FieldSources {
  const index: FieldSources = new Map();
  for (const code of codes) {
    const field = parseZoteroField(code);
    if (field?.kind !== "citation") continue;
    for (const { uri, data } of field.works) {
      if (!uri) continue;
      const old = index.get(uri);
      if (old === undefined) index.set(uri, data);
      else if (old && JSON.stringify(old) !== JSON.stringify(data)) index.set(uri, null);
    }
  }
  return index;
}

/** Explain failed fields locally without exposing codes, library paths or identifiers. */
export function fieldIssue(code: string, sources: FieldSources): string {
  const json = jsonIn(code) as ZCitation | null;
  if (!Array.isArray(json?.citationItems) || !json.citationItems.length) return "Atıf kodunda kaynak listesi okunamadı.";
  for (const [i, ci] of json.citationItems.entries()) {
    const prefix = i + 1 + ". kaynak — ";
    if (!ci || typeof ci !== "object") return prefix + "kayıt okunamadı.";
    const uri = itemUri(ci);
    if (!ci.itemData) {
      if (!uri) return prefix + "künye ve doğrulanabilir kayıt bağlantısı yok.";
      if (sources.get(uri) === null) return prefix + "aynı kaydın farklı sürümleri var.";
      if (!sources.has(uri)) return prefix + "künye eksik, belgede aynı kayda bağlı tam bir atıf bulunamadı.";
    } else {
      if (typeof ci.itemData.type !== "string" || !ci.itemData.type.trim()) return prefix + "eser türü eksik.";
      if (typeof ci.itemData.title !== "string" || !ci.itemData.title.trim()) return prefix + "eser başlığı eksik.";
    }
    if ("author-only" in ci && ci["author-only"]) return prefix + "yalnız yazar gösterimi desteklenmiyor.";
    if (ci.locator != null && !["number", "string"].includes(typeof ci.locator)) return prefix + "sayfa veya konum bilgisi okunamadı.";
  }
  return "Atıf biçimi veya alan bilgisi desteklenmiyor.";
}

/** Only allow replacing missing metadata. Never change a valid reference,
 * its position in the cluster, or any of the citation-specific attributes. */
export function missingEntries(code: string, sources: FieldSources): number[] {
  const json = jsonIn(code) as ZCitation | null;
  if (!Array.isArray(json?.citationItems)) return [];
  return json.citationItems.flatMap((ci, i) => {
    if (!ci || typeof ci !== "object" || Array.isArray(ci)) return [];
    if (ci.itemData == null && sources.get(itemUri(ci) ?? "")) return [];
    const data = ci.itemData;
    return typeof data?.type === "string" && data.type.trim() && typeof data.title === "string" && data.title.trim() ? [] : [i];
  });
}

export function parseZoteroField(code: string, sources?: FieldSources, selected?: ReadonlyMap<number, CslItem>): ZoteroField | null {
  if (!isZoteroFieldCode(code)) return null;
  if (/^\s*ADDIN\s+ZOTERO_BIBL\b/i.test(code)) {
    const bib = jsonIn(code);
    if (!bib || typeof bib !== "object" || Array.isArray(bib)) return null;
    // Uncited and omitted works are carried over; a hand-written (custom) entry cannot be, and is never dropped.
    const lists: { uncited?: string[]; omitted?: string[] } = {};
    for (const [k, v] of Object.entries(bib)) {
      if (!["omitted", "uncited", "custom"].includes(k) || !Array.isArray(v)) return null;
      if (!v.length) continue;
      if (k === "custom") return null;
      const uris = v.map((uri: unknown) => itemUri({ uris: Array.isArray(uri) ? uri : [uri] } as CitationItem));
      if (uris.some((u) => !u)) return null;
      lists[k as "uncited" | "omitted"] = uris as string[];
    }
    return { kind: "bibliography", ...lists };
  }
  const json = jsonIn(code) as ZCitation | null;
  if (
    !Array.isArray(json?.citationItems) ||
    !json.citationItems.length ||
    (json.properties?.plainCitation != null && typeof json.properties.plainCitation !== "string")
  )
    return null;
  // An incomplete cluster must fail as a whole, even when the rest is valid.
  const recovered = new Set<CitationItem>();
  const manual = new Map<CitationItem, string>();
  if (selected?.size) {
    const missing = missingEntries(code, sources ?? new Map());
    for (const [i, data] of selected) {
      const ci = json.citationItems[i];
      if (!ci || !missing.includes(i) || !data.id) return null;
      ci.itemData = data;
      manual.set(ci, data.id);
    }
  }
  for (const ci of json.citationItems) {
    if (!ci || typeof ci !== "object") return null;
    if (typeof ci.uri === "string") ci.uri = [ci.uri];
    if (typeof ci.locator === "number" && Number.isFinite(ci.locator)) ci.locator = String(ci.locator);
    const uri = itemUri(ci);
    const donor = uri && sources?.get(uri);
    if (ci.itemData == null && donor) {
      ci.itemData = donor;
      recovered.add(ci);
    }
    if (
      !ci?.itemData ||
      typeof ci.itemData.type !== "string" ||
      !ci.itemData.type.trim() ||
      typeof ci.itemData.title !== "string" ||
      !ci.itemData.title.trim() ||
      [ci.locator, ci.label, ci.prefix, ci.suffix].some((v) => v != null && typeof v !== "string") ||
      [ci.uris, ci.uri].some((v) => v != null && (!Array.isArray(v) || v.some((x) => typeof x !== "string"))) ||
      ("author-only" in ci && ci["author-only"])
    )
      return null;
  }
  const works: ZoteroFieldWork[] = json.citationItems.map((ci) => {
    const uri = (ci.uris ?? ci.uri ?? [])[0] ?? "";
    const key = /\/items\/([A-Z0-9]{8})$/i.exec(uri)?.[1];
    const ref: Omit<CiteRef, "id"> & Record<string, unknown> = {};
    // İSNAD's "1/45": a cilt and a page.
    const loc = ci.locator?.trim();
    const label = ci.label && ci.label !== "page" ? ci.label : undefined;
    const slash = loc && !label ? /^(\d+)\/(.+)$/.exec(loc) : null;
    if (slash) {
      ref.volume = slash[1];
      ref.locator = slash[2];
    } else if (loc) ref.locator = loc;
    if (label) ref.label = label;
    if (ci.prefix) ref.prefix = ci.prefix;
    if (ci.suffix) ref.suffix = ci.suffix;
    if (ci["suppress-author"]) ref["suppress-author"] = true;
    return {
      ...(key ? { key: key.toUpperCase() } : {}),
      uri: itemUri(ci),
      ...(manual.has(ci) ? { selectedKey: manual.get(ci) } : {}),
      ...(recovered.has(ci) ? { recovered: true as const } : {}),
      data: ci.itemData!,
      ref,
    };
  });
  if (!works.length) return null;
  return {
    kind: "citation",
    works,
    text: json.properties?.plainCitation ?? "",
    noteIndex: json.properties?.noteIndex ?? 0,
    ...(json.properties?.dontUpdate ? { edited: true as const } : {}),
  };
}
