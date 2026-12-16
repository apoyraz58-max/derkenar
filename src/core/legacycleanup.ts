/** Read-only checks. Nothing in this module writes a Word range or rewrites a DOCX. */
import { unzipSync } from "fflate";
import { LIBRARY_NS, type LibraryCopy } from "./librarycopy.js";

export function payload(xml: string): string | undefined {
  const body = xml.trim().replace(/^<\?xml [^?]*\?>\s*/, "");
  const prefix = `<derkenar xmlns="${LIBRARY_NS}" v="1">`;
  if (!body.startsWith(prefix) || !body.endsWith("</derkenar>")) return;
  const data = body.slice(prefix.length, -11);
  if (data && !/[^A-Za-z0-9+/=]/.test(data)) return data;
  return undefined;
}

/** Only an exact subset of the local library qualifies. An old copy may lack an owner. */
export function redundant(copy: LibraryCopy, local: Omit<LibraryCopy, "v" | "saved">): boolean {
  if (
    !local.owner ||
    (copy.owner !== undefined && copy.owner !== local.owner) ||
    !copy.items.length ||
    !Number.isFinite(Date.parse(copy.saved)) ||
    Object.keys(copy).some((k) => !["v", "saved", "items", "collections", "searches", "tagColors", "owner", "deleted"].includes(k))
  )
    return false;
  const deleted = new Set(local.deleted);
  if ((copy.deleted ?? []).some((k) => !deleted.has(k))) return false;
  function matches<T extends { key: string }>(rows: T[], current: T[]) {
    if (!Array.isArray(rows) || rows.length > current.length) return false;
    const byKey = new Map(current.map((x) => [x.key, x]));
    for (const row of rows) {
      if (!row.key || JSON.stringify(row) !== JSON.stringify(byKey.get(row.key))) return false;
      byKey.delete(row.key);
    }
    return true;
  }
  return (
    Array.isArray(copy.tagColors) &&
    JSON.stringify(copy.tagColors) === JSON.stringify(local.tagColors) &&
    matches(copy.collections, local.collections) &&
    matches(copy.searches, local.searches) &&
    matches(copy.items, local.items)
  );
}

/** Match the Office GUID to the package, and reject bindings even in headers or notes. */
export function safePackage(file: Uint8Array, id: string, expected: string): boolean {
  const guid = id.replace(/^\{(.*)\}$/, "$1").toLowerCase();
  if (!/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/.test(guid) || !expected) return false;
  const seen = new Set<string>();
  let size = 0;
  const parts = unzipSync(file, {
    filter: (f) => {
      const key = f.name.toLowerCase();
      if (seen.has(key) || /_xmlsignatures|vbaproject|\\|(?:^|\/)(?:\.\.?|__proto__|constructor|prototype)(?:\/|$)/.test(key))
        throw Error("unsafe");
      seen.add(key);
      if (!/\.(xml|rels)$/.test(key)) return false;
      if ((size += f.originalSize) > 64 * 1024 * 1024) throw Error("large");
      return true;
    },
  });
  const decoder = new TextDecoder("utf-8", { fatal: true });
  const text = (name: string) => decoder.decode(parts[name]);
  if (!parts["word/document.xml"] || !text("[Content_Types].xml").includes("wordprocessingml.document.main+xml")) return false;
  let found = 0;
  let properties = 0;
  for (const name of Object.keys(parts)) {
    const s = text(name);
    if (
      /\x00|<!DOCTYPE|dataBinding|storeItemID|documentProtection|writeProtection|trackRevisions|digital-signature|macroEnabled/i.test(
        s,
      )
    )
      return false;
    if (/^customXml\/item\d+\.xml$/.test(name) && s.includes(LIBRARY_NS)) {
      if (payload(s) !== expected || ++found !== 1) return false;
      const base = name.slice("customXml/".length);
      const links = text("word/_rels/document.xml.rels").match(/<Relationship\s[^>]*>/g) ?? [];
      const refs = links.filter((link) => link.includes('Target="../customXml/' + base + '"'));
      if (refs.length !== 1 || !refs[0]!.includes('/customXml"') || refs[0]!.includes("TargetMode")) return false;
      const rel = text("customXml/_rels/" + base + ".rels");
      const props = base.replace("item", "itemProps");
      if (
        (rel.match(/<Relationship\s/g) ?? []).length !== 1 ||
        rel.includes("TargetMode") ||
        !rel.includes('Target="' + props + '"') ||
        !rel.includes('/customXmlProps"')
      )
        return false;
      const meta = text("customXml/" + props);
      if (!meta.includes(LIBRARY_NS) || !meta.toLowerCase().includes('itemid="{' + guid + '}"')) return false;
    }
    if (s.toLowerCase().includes(guid)) {
      if (!/^customXml\/itemProps\d+\.xml$/.test(name) || ++properties !== 1) return false;
    }
  }
  return found === 1 && properties === 1;
}
