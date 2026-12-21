/**
 * Yerleşik veritabanı parçalarını üretir (derleme sırasında `scripts/build.mjs` çağırır).
 *
 *   data/builtin/dia.rdf.gz          -> <out>/dia.json
 *   data/builtin/makale-N.jsonl.gz   -> <out>/makale/meta.json, makale/t/<abc>.json, makale/r/<n>.json
 *   data/builtin/kitap-N.jsonl.gz    -> <out>/kitap/meta.json, kitap/t/<abc>.json, kitap/r/<n>.json
 *
 * dia.rdf: TDV İslâm Ansiklopedisi maddelerinin Zotero RDF'i (sabit veritabanı, kullanıcıdan istenmez).
 * makale.jsonl.gz: `katalog/catalog.py builtin-export` çıktısı, satır başına bir ArticleRec.
 * kitap-N.jsonl.gz: `npm run catalog -- builtin-export` çıktısı, satır başına bir BookRec.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import {
  ARTICLE_CATALOG,
  BOOK_CATALOG,
  type BookRec,
  bookWords,
  theologyArticle,
  theologyBook,
  type ArticleMeta,
  type ArticleRec,
  DIA_CATALOG,
  type DiaData,
  type DiaEntry,
  articleWords,
  encodePostings,
  foldKey,
  shardOf,
} from "../src/core/builtin.js";
import { isnadName } from "../src/core/isnadstyle.js";

const unxml = (s: string) =>
  s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(+n)).replace(/&amp;/g, "&");
const tag = (s: string, t: string) => {
  const m = new RegExp(`<${t}>([\\s\\S]*?)</${t}>`).exec(s);
  return m ? unxml(m[1]!).trim() : undefined;
};

const upperPart = (p: string) => /\p{Lu}/u.test(p) && p === p.toLocaleUpperCase("tr") && /\p{L}{2}/u.test(p);

/**
 * Basılı nüshadaki (büyük harfli) başlık İSNAD yazımıyla. Web başlığında aynı sözcük varsa onun yazımı
 * (harf işaretleriyle) alınır; yoksa büyük harfli parça İSNAD ad yazımına çevrilir ve `guessed` döner.
 * "KAZIMIRSKI, Albin (Albert) de Biberstein" + web "Kazimirski, Albert de Biberstein"
 *   -> "Kazimirski, Albin (Albert) de Biberstein".
 */
export function printedTitle(printed: string, web = ""): { title: string; guessed: boolean } {
  if (foldKey(printed) === foldKey(web)) return { title: web, guessed: false };
  const core = (w: string) => w.replace(/^[(\["“‘]+|[)\]"”’,;:.]+$/g, "");
  const webWords = new Map(web.split(/\s+/).reverse().map((w) => [foldKey(w), core(w)]));
  let guessed = false;
  const title = printed
    .split(/(\s+)/)
    .map((w) => {
      if (!/\p{Lu}{2}/u.test(w)) return w;
      const lead = /^[(\["“‘]+/.exec(w)?.[0] ?? "";
      const tail = /[)\]"”’,;:.]+$/.exec(w)?.[0] ?? "";
      const same = webWords.get(foldKey(w));
      if (same) return lead + same + tail;
      guessed = true;
      // "ACÂİBÜ’l-MAHLÛKAT": tire ve kesme işaretinden bölünür; Arapça harf-i tarif ("’l", "el-") küçük kalır.
      return w.split(/([-’'])/).map((p) => (upperPart(p) ? isnadName(p) : p)).join("");
    })
    .join("");
  return { title, guessed };
}

/** dia.rdf -> DİA maddeleri. Tarihi cildin basım yılından farklı ya da cilt/yıl/sayfası eksik maddeler işaretlenir. */
export function diaFromRdf(xml: string): DiaData {
  const attach = new Map<string, { title: string; url: string }>();
  for (const m of xml.matchAll(/<z:Attachment rdf:about="#(item_\d+)">([\s\S]*?)<\/z:Attachment>/g)) {
    const url = tag(m[2]!, "rdf:value");
    if (url) attach.set(m[1]!, { title: tag(m[2]!, "dc:title") ?? "", url });
  }
  const memo = new Map<string, string>();
  for (const m of xml.matchAll(/<bib:Memo rdf:about="#(item_\d+)">([\s\S]*?)<\/bib:Memo>/g)) {
    const html = tag(m[2]!, "rdf:value") ?? "";
    const alias = /<strong>([\s\S]*?)<\/strong>/.exec(html)?.[1]?.trim();
    if (alias) memo.set(m[1]!, alias.replace(/<[^>]+>/g, ""));
  }
  const entries: DiaEntry[] = [];
  const pending = new Map<DiaEntry, string[]>();
  for (const m of xml.matchAll(/<rdf:Description rdf:about="#item_(\d+)">([\s\S]*?)<\/rdf:Description>/g)) {
    const body = m[2]!;
    if (tag(body, "z:itemType") !== "encyclopediaArticle") continue;
    const part = /<dcterms:isPartOf>([\s\S]*?)<\/dcterms:isPartOf>/.exec(body)?.[1] ?? "";
    const own = body.replace(/<dcterms:isPartOf>[\s\S]*?<\/dcterms:isPartOf>/, "").replace(/<dc:publisher>[\s\S]*?<\/dc:publisher>/, "");
    const web = tag(own, "dc:title");
    if (!web) continue;
    const abs = tag(own, "dcterms:abstract") ?? "";
    const printed = /Bu madde basılı nüshada "([^"]+)" başlığıyla yer almıştır\.?/.exec(abs)?.[1];
    const desc = abs.split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("Bu madde basılı nüshada")).join(" ");
    const authors: [string, string][] = [];
    for (const p of own.matchAll(/<foaf:Person>([\s\S]*?)<\/foaf:Person>/g)) {
      const last = tag(p[1]!, "foaf:surname");
      if (last) authors.push([last, tag(p[1]!, "foaf:givenName") ?? ""]);
    }
    const pt = printed ? printedTitle(printed, web) : { title: web, guessed: false };
    const e: DiaEntry = { n: +m[1]!, t: pt.title, a: authors };
    if (e.t !== web) e.w = web;
    const notes: string[] = [];
    if (pt.guessed) notes.push(`basılı başlık ("${printed}") web başlığından farklı; harf yazımı denetlenmeli`);
    const v = tag(part, "prism:volume");
    if (v) e.v = v.replace(/\s+/g, "").toLocaleUpperCase("tr").replace(/^EK(\d)/, "EK-$1");
    const y = tag(own, "dc:date");
    if (y) e.y = y;
    const place = tag(body, "vcard:locality");
    if (place) e.p = place;
    const pg = tag(own, "bib:pages");
    if (pg) e.pg = pg.replace(/[–—]/g, "-");
    const ed = tag(own, "prism:edition");
    if (ed) e.e = ed;
    if (desc) e.d = desc;
    for (const l of own.matchAll(/<link:link rdf:resource="#(item_\d+)"\/>/g)) {
      const a = attach.get(l[1]!);
      if (!a) continue;
      if (/\.pdf($|\?)/i.test(a.url) && a.url.includes("/dosya/")) e.pdf = a.url.replace(/^https?:\/\/[^/]+\/dosya\//, "");
      else if (a.url.startsWith("https://islamansiklopedisi.org.tr/")) e.web = a.url.slice("https://islamansiklopedisi.org.tr/".length);
    }
    const al = [...own.matchAll(/<dcterms:isReferencedBy rdf:resource="#(item_\d+)"\/>/g)].map((r) => memo.get(r[1]!)).filter((x): x is string => !!x);
    if (al.length) e.al = [...new Set(al)];
    if (notes.length) pending.set(e, notes);
    entries.push(e);
  }
  // Cildin basım yılı ve yeri: o cildin maddelerinin çoğunun yazdığı.
  const byVol = new Map<string, Map<string, number>>();
  for (const e of entries) {
    if (!e.v || !e.y) continue;
    const k = `${e.y}|${e.p ?? ""}|${e.e ?? ""}`;
    const m = byVol.get(e.v) ?? new Map<string, number>();
    m.set(k, (m.get(k) ?? 0) + 1);
    byVol.set(e.v, m);
  }
  const usual = new Map([...byVol].map(([v, m]) => [v, [...m].sort((a, b) => b[1] - a[1])[0]![0]]));
  for (const e of entries) {
    const r: string[] = [...(pending.get(e) ?? [])];
    if (!e.v || !e.y || !e.pg) r.push(`basılı künyede ${[!e.v && "cilt", !e.y && "yıl", !e.pg && "sayfa"].filter(Boolean).join(", ")} yok`);
    else {
      const [uy, up] = usual.get(e.v)!.split("|");
      if (uy !== e.y || (up && e.p && up !== e.p)) r.push(`tarih/yer cildin basımından farklı (${e.v}. cilt: ${up ? `${up} ` : ""}${uy}); madde sonradan güncellenmiş olabilir`);
    }
    if (!e.a.length) r.push("yazar yok");
    if (r.length) e.r = r;
  }
  entries.sort((a, b) => a.t.localeCompare(b.t, "tr"));
  return { name: DIA_CATALOG, source: `dia.rdf (${entries.length} madde)`, entries };
}

/** Makale kataloğu parçaları: kayıtlar biner biner, dizin sözcüklerin ilk üç harfine göre. */
export function articleShards(lines: string[], per = RECORDS_PER_CHUNK, maxDf = Infinity, maxShard = MAX_SHARD_BYTES) {
  return catalogShards(lines, articleWords, (n) => ({ name: ARTICLE_CATALOG, source: `${n} kesin makale` }), per, maxDf, theologyArticle, maxShard);
}

/** Kitap kataloğu parçaları: makalelerle aynı düzen (`kitap/meta.json`, `kitap/t/`, `kitap/r/`). */
export function bookShards(lines: string[], per = RECORDS_PER_CHUNK, maxShard = MAX_SHARD_BYTES) {
  return catalogShards<BookRec>(lines, bookWords, (n) => ({ name: BOOK_CATALOG, source: `${n} denetlenmiş kitap baskısı` }), per, Infinity, theologyBook, maxShard);
}

/** Bir kayıt parçasındaki kayıt sayısı: arama ilk 40 adayın parçalarını indirir, küçük parça az bayt demektir (BENCHMARKS, W3.01). */
export const RECORDS_PER_CHUNK = 50;
/** Bu boyutu aşan dizin parçası bir harf daha uzun öneklere bölünür (`meta.split`). */
export const MAX_SHARD_BYTES = 64 * 1024;

/**
 * Büyük dizin parçasını böler: `p` önekli sözcükler `p` + bir harf önekli alt parçalara ayrılır;
 * tam `p` olan sözcük `p` adlı parçada kalır. Alt parça yine büyükse o da bölünür.
 * Sözcük, kimlik ve postalama aynen kalır; yalnız dosyalara dağılım değişir.
 */
export function splitShards(shards: Map<string, Record<string, string>>, maxBytes: number): string[] {
  const split: string[] = [];
  const queue = [...shards.keys()];
  while (queue.length) {
    const p = queue.pop()!;
    const sh = shards.get(p)!;
    if (JSON.stringify(sh).length <= maxBytes) continue;
    const words = Object.keys(sh);
    if (words.every((w) => w.length <= p.length)) continue;
    const parts = new Map<string, Record<string, string>>();
    for (const w of words) {
      const k = w.length > p.length ? w.slice(0, p.length + 1) : p;
      const part = parts.get(k) ?? {};
      part[w] = sh[w]!;
      parts.set(k, part);
    }
    shards.delete(p);
    split.push(p);
    for (const [k, part] of parts) {
      shards.set(k, part);
      if (k !== p) queue.push(k);
    }
  }
  return split.sort();
}

function catalogShards<R>(lines: string[], words: (r: R) => string[], label: (n: number) => { name: string; source: string }, per = RECORDS_PER_CHUNK, maxDf = Infinity, first?: (r: R) => boolean, maxShard = MAX_SHARD_BYTES) {
  const parsed = lines.filter((l) => l.trim()).map((l) => JSON.parse(l) as R);
  // İlahiyat/din bilimleri kayıtları önce: dizindeki ilk adaylar (aramada sıralanan ilk 40) onlardan dolar.
  const recs = first ? [...parsed.filter(first), ...parsed.filter((r) => !first(r))] : parsed;
  const post = new Map<string, number[]>();
  recs.forEach((r, i) => {
    for (const w of words(r)) {
      const l = post.get(w);
      if (l) l.push(i);
      else post.set(w, [i]);
    }
  });
  const shards = new Map<string, Record<string, string>>();
  for (const [w, ids] of post) {
    if (ids.length > maxDf) continue; // (sınır yok: sık ad ve sözcükler de aranabilsin)
    const s = shardOf(w);
    const sh = shards.get(s) ?? {};
    sh[w] = encodePostings(ids);
    shards.set(s, sh);
  }
  const split = splitShards(shards, maxShard);
  const chunks: R[][] = [];
  for (let i = 0; i < recs.length; i += per) chunks.push(recs.slice(i, i + per));
  const meta: ArticleMeta = { ...label(recs.length), count: recs.length, per, shards: [...shards.keys()].sort() };
  if (split.length) meta.split = split;
  if (per !== 250) meta.records = `r${per}`; // 250: eski düzen, "r/"
  return { meta, shards, chunks };
}

function writeShards(out: URL, name: string, built: { meta: ArticleMeta; shards: Map<string, Record<string, string>>; chunks: unknown[][] }) {
  const dir = new URL(`${name}/`, out);
  mkdirSync(new URL("t/", dir), { recursive: true });
  const records = built.meta.records ?? "r";
  mkdirSync(new URL(`${records}/`, dir), { recursive: true });
  writeFileSync(new URL("meta.json", dir), JSON.stringify(built.meta));
  for (const [s, sh] of built.shards) writeFileSync(new URL(`t/${s}.json`, dir), JSON.stringify(sh));
  built.chunks.forEach((c, i) => writeFileSync(new URL(`${records}/${i}.json`, dir), JSON.stringify(c)));
}

/** data/builtin/<ad>-1.jsonl.gz, <ad>-2.jsonl.gz, … (ya da tek <ad>.jsonl.gz) sırayla, satır satır. */
function readParts(root: URL, name: string): string[] {
  const dir = new URL("data/builtin/", root);
  if (!existsSync(dir)) return [];
  const re = new RegExp(`^${name}(-\\d+)?\\.jsonl\\.gz$`);
  return readdirSync(dir).filter((f) => re.test(f)).sort((a, b) => (+(/\d+/.exec(a)?.[0] ?? 0)) - (+(/\d+/.exec(b)?.[0] ?? 0)))
    .flatMap((f) => gunzipSync(readFileSync(new URL(f, dir))).toString("utf8").split("\n"));
}

export function writeBuiltin(root: URL, out: URL, opts: { per?: number; maxShard?: number } = {}): string[] {
  const notes: string[] = [];
  mkdirSync(out, { recursive: true });
  const diaPath = new URL("data/builtin/dia.rdf.gz", root);
  if (existsSync(diaPath)) {
    const dia = diaFromRdf(gunzipSync(readFileSync(diaPath)).toString("utf8"));
    writeFileSync(new URL("dia.json", out), JSON.stringify(dia));
    notes.push(`DİA: ${dia.entries.length} madde (${dia.entries.filter((e) => e.r).length} işaretli)`);
  }
  const articles = readParts(root, "makale");
  if (articles.length) {
    const built = articleShards(articles, opts.per, Infinity, opts.maxShard);
    writeShards(out, "makale", built);
    notes.push(`Makale: ${built.meta.count} kayıt, ${built.shards.size} dizin parçası (${built.meta.split?.length ?? 0} bölünmüş önek), ${built.chunks.length} kayıt parçası`);
  }
  const books = readParts(root, "kitap");
  if (books.length) {
    const built = bookShards(books, opts.per, opts.maxShard);
    writeShards(out, "kitap", built);
    notes.push(`Kitap: ${built.meta.count} kayıt, ${built.shards.size} dizin parçası (${built.meta.split?.length ?? 0} bölünmüş önek), ${built.chunks.length} kayıt parçası`);
  }
  return notes;
}
