/**
 * Eski Vefeyât eklentisinin belgeye yazdığı veriler. Word belge ayarlarını eklenti
 * kimliğine göre ayrı tutar: Vefeyât'ın şahısları, yazım tercihleri, istisnaları,
 * kimlik onayları, denetim yeri ve ayarları Künye'den Office.js ile okunamaz. Ama
 * hepsi .docx dosyasının içinde, word/webextensions/webextensionN.xml bölümünde
 * Vefeyât'ın kimliğiyle duruyor: Künye belgenin dosyasını (getFileAsync) okuyup
 * o bölümden alır ve kendi ayarlarına katar.
 */
import { strFromU8, unzipSync } from "fflate";

/** Vefeyât'ın yayımlanan ve beta eklentilerinin kimlikleri. */
export const OLD_VEFEYAT_IDS = ["6f3c2a4e-8b1d-4c7a-9e52-0d9a7b3e5f21", "6f3c2a4e-8b1d-4c7a-9e52-0d9a7b3e5f23"];

/** Vefeyât'ın belge ayarları (vefeyat/src/addin/word.ts). */
export const VEFEYAT_KEYS = [
  "vefeyat.persons",
  "vefeyat.spellings",
  "vefeyat.exclusions",
  "vefeyat.confirmations",
  "vefeyat.audit",
  "vefeyat.prefix",
  "vefeyat.dateForm",
  "vefeyat.scope",
  "vefeyat.nameForm",
  "vefeyat.auditMode",
] as const;

/** Künye'nin, aktarmanın yapıldığını belgeye yazdığı ayar. */
export const IMPORTED_KEY = "vefeyat.imported";

const unescapeXml = (s: string): string =>
  s.replace(/&(quot|apos|lt|gt|amp|#\d+|#x[0-9a-f]+);/gi, (_, e: string) => {
    const k = e.toLowerCase();
    if (k === "quot") return '"';
    if (k === "apos") return "'";
    if (k === "lt") return "<";
    if (k === "gt") return ">";
    if (k === "amp") return "&";
    return String.fromCodePoint(k.startsWith("#x") ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10));
  });

const attr = (tag: string, name: string): string | null => {
  const m = new RegExp(`\\s${name}="([^"]*)"`).exec(tag);
  return m ? unescapeXml(m[1]!) : null;
};

const normId = (id: string): string => id.replace(/[{}]/g, "").trim().toLowerCase();

/**
 * One webextension part: the settings it holds if it belongs to one of `ids`.
 * Office keeps each setting JSON-encoded in a we:property value.
 */
export function webExtensionSettings(xml: string, ids: readonly string[] = OLD_VEFEYAT_IDS): Record<string, unknown> | null {
  const reference = /<(?:\w+:)?reference\b[^>]*>/.exec(xml)?.[0];
  const id = reference ? attr(reference, "id") : null;
  if (!id || !ids.map(normId).includes(normId(id))) return null;
  const out: Record<string, unknown> = {};
  for (const m of xml.matchAll(/<(?:\w+:)?property\b[^>]*>/g)) {
    const name = attr(m[0], "name");
    const value = attr(m[0], "value");
    if (!name || value === null) continue;
    try {
      out[name] = JSON.parse(value);
    } catch {
      out[name] = value;
    }
  }
  return out;
}

/** Vefeyât's settings in a .docx file (its bytes), or null when the file has none. */
export function oldVefeyatSettings(docx: Uint8Array, ids: readonly string[] = OLD_VEFEYAT_IDS): Record<string, unknown> | null {
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(docx, { filter: (f) => /^word\/webextensions\/webextension\d*\.xml$/i.test(f.name) && f.originalSize < 20 * 1024 * 1024 });
  } catch {
    return null;
  }
  let found: Record<string, unknown> | null = null;
  for (const name of Object.keys(files).sort()) {
    const settings = webExtensionSettings(strFromU8(files[name]!), ids);
    if (!settings) continue;
    found = { ...(found ?? {}), ...settings };
  }
  if (!found) return null;
  const own = Object.fromEntries(Object.entries(found).filter(([k]) => (VEFEYAT_KEYS as readonly string[]).includes(k)));
  return Object.keys(own).length ? own : null;
}

const asJson = (v: unknown): unknown => {
  if (typeof v !== "string") return v;
  try {
    return JSON.parse(v);
  } catch {
    return v;
  }
};

/**
 * What to write into Künye's settings: an old value where Künye has none; lists
 * (şahıslar, istisnalar) joined, maps (yazımlar, onaylar) joined with Künye's entries
 * winning; a single setting Künye already has stays as it is.
 */
export function mergeOldSettings(old: Record<string, unknown>, current: (key: string) => unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(old)) {
    const now = current(key);
    if (now === null || now === undefined || now === "") {
      out[key] = value;
      continue;
    }
    const a = asJson(value);
    const b = asJson(now);
    const stringified = typeof now === "string";
    let merged: unknown = null;
    if (Array.isArray(a) && Array.isArray(b)) {
      const seen = new Set(b.map((x) => JSON.stringify(x)));
      const extra = a.filter((x) => !seen.has(JSON.stringify(x)));
      if (extra.length) merged = [...b, ...extra];
    } else if (a && b && typeof a === "object" && typeof b === "object" && !Array.isArray(a) && !Array.isArray(b)) {
      const extra = Object.keys(a).filter((k) => !(k in b));
      if (extra.length) merged = { ...(a as object), ...(b as object) };
    }
    if (merged !== null) out[key] = stringified ? JSON.stringify(merged) : merged;
  }
  return out;
}

/** A short Turkish account of what was taken over (entries Künye already had are not counted). */
export function importSummary(taken: Record<string, unknown>, current: (key: string) => unknown = () => null): string {
  const size = (raw: unknown): number => {
    const v = asJson(raw);
    return Array.isArray(v) ? v.length : v && typeof v === "object" ? Object.keys(v).length : 0;
  };
  const count = (key: string): number => (key in taken ? size(taken[key]) - size(current(key)) : 0);
  const parts: string[] = [];
  if (count("vefeyat.persons")) parts.push(`${count("vefeyat.persons")} kendi şahsınız`);
  if (count("vefeyat.spellings")) parts.push(`${count("vefeyat.spellings")} yazım tercihi`);
  if (count("vefeyat.exclusions")) parts.push(`${count("vefeyat.exclusions")} istisna`);
  if (count("vefeyat.confirmations")) parts.push(`${count("vefeyat.confirmations")} kimlik onayı`);
  const settings = ["vefeyat.prefix", "vefeyat.dateForm", "vefeyat.scope", "vefeyat.nameForm", "vefeyat.auditMode"].filter((k) => k in taken).length;
  if (settings) parts.push(`${settings} ayar`);
  if ("vefeyat.audit" in taken) parts.push("denetimde kalınan yer");
  return parts.length ? `Eski Vefeyât eklentisinin bu belgedeki verileri alındı: ${parts.join(", ")}.` : "";
}
