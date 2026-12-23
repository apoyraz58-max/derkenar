/**
 * Dergilerin makale şablonlarını depoya alır (W6.02): `node scripts/dergi-sablon.mjs liste.json`.
 * liste.json: [{ id, file, label?, note?, date }] — file, derginin sayfasından indirilen .docx'tir.
 * Makalenin yerleştirilmesinde kullanılmayan her şey atılır: belge özellikleri ve yorumlar (kişi
 * adları), gömülü yazı tipleri, küçük resim, customXml. Metin ve biçim olduğu gibi kalır.
 * Çıktı: data/dergi-sablon/*.docx ve src/core/dergisablonlar.ts. Aynı girdi aynı baytları verir.
 */
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";

const DROP = /^(?:docProps\/|customXml\/|word\/fonts\/|word\/(?:comments\w*|people|vbaData|vbaProject)\.)|\/$/;
const MTIME = new Date(1980, 0, 2);

export function slim(bytes) {
  const files = unzipSync(bytes, { filter: (f) => !DROP.test(f.name) });
  const has = (from, target) => {
    const base = target.startsWith("/") ? "" : from.replace(/_rels\/[^/]+$/, "");
    const path = [];
    for (const s of (base + target.replace(/^\//, "")).split("/")) if (s === "..") path.pop(); else if (s && s !== ".") path.push(s);
    return path.join("/") in files;
  };
  for (const [name, data] of Object.entries(files)) {
    if (!/\.(?:xml|rels)$/.test(name)) continue;
    let text = strFromU8(data);
    const before = text;
    if (name.endsWith(".rels")) {
      text = text.replace(/<Relationship\b[^>]*?(?:\/>|><\/Relationship>)/g, (r) => {
        if (/TargetMode="External"/.test(r)) return r;
        const t = /\bTarget="([^"]*)"/.exec(r)?.[1] ?? "";
        return t.startsWith("#") || has(name, t) ? r : "";
      });
    } else if (name === "[Content_Types].xml") {
      text = text.replace(/<Override\b[^>]*?\/>/g, (o) => ((/PartName="\/([^"]+)"/.exec(o)?.[1] ?? "") in files ? o : ""));
    } else if (name === "word/fontTable.xml") {
      text = text.replace(/<w:embed(?:Regular|Bold|Italic|BoldItalic)\b[^>]*\/>/g, "");
    } else {
      text = text.replace(/<w:comment(?:RangeStart|RangeEnd|Reference)\b[^>]*\/>/g, "").replace(/<w:embedTrueTypeFonts\b[^>]*\/>|<w:saveSubsetFonts\b[^>]*\/>|<w:attachedTemplate\b[^>]*\/>/g, "");
    }
    if (text !== before) files[name] = strToU8(text);
  }
  return zipSync(files, { level: 9, mtime: MTIME });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const root = new URL("../", import.meta.url);
  const out = new URL("data/dergi-sablon/", root);
  mkdirSync(out, { recursive: true });
  const list = JSON.parse(readFileSync(process.argv[2], "utf8"));
  const by = new Map();
  let total = 0;
  for (const x of list) {
    const all = by.get(x.id) ?? by.set(x.id, []).get(x.id);
    const file = `${x.id}${all.length ? `-${all.length + 1}` : ""}.docx`;
    const bytes = slim(readFileSync(x.file));
    total += bytes.length;
    writeFileSync(new URL(file, out), bytes);
    all.push({ file, hash: createHash("sha256").update(bytes).digest("hex").slice(0, 12), date: x.date, ...(x.label ? { label: x.label } : {}), ...(x.note ? { note: x.note } : {}) });
  }
  const body = [...by].sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, l]) => `  ${/^\w+$/.test(id) ? id : JSON.stringify(id)}: [${l.map((x) => `{ ${Object.entries(x).map(([k, v]) => `${k}: ${JSON.stringify(v)}`).join(", ")} }`).join(", ")}],`).join("\n");
  writeFileSync(new URL("src/core/dergisablonlar.ts", root), `/**
 * Künye ile gelen dergi şablonları (data/dergi-sablon/). scripts/dergi-sablon.mjs üretir; elle
 * değiştirilmez. Dosyalar dergilerin kendi sayfalarında yazarlara sunduğu makale şablonlarıdır.
 */
export interface BuiltinTemplate {
  readonly file: string;
  /** Start of the file's SHA-256: a renewed template is fetched again. */
  readonly hash: string;
  /** The day it was taken from the journal's page. */
  readonly date: string;
  /** Which of the journal's templates, when there are several. */
  readonly label?: string;
  readonly note?: string;
}

export const TEMPLATES: Readonly<Record<string, readonly BuiltinTemplate[]>> = {
${body}
};
`);
  console.log(`${list.length} şablon, ${by.size} dergi, ${(total / 1048576).toFixed(1)} MB`);
}
