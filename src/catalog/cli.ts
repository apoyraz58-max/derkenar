import { gzipSync } from "node:zlib";
import { readFileSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { cslJson, formatAs } from "../core/exporters.js";
import { renderEdition } from "./citation.js";
import { zoteroRdf } from "../core/zoteroexport.js";
import { loadAuthority } from "./authority.js";
import { Catalog } from "./store.js";
import { serve } from "./panel.js";
import { ingestFile } from "./ingest.js";
import { collectDnbQuery, collectDoab, collectK10plus, collectK10plusQuery, collectOzgur, collectOzgurKbart } from "./sources/collect.js";
import { SOURCES, type PartInput, type SourceId } from "./model.js";
import { collectCrossref, crossrefParts } from "./sources/crossref.js";
import { collectIsam, isamFilters } from "./sources/isam.js";
import { collectDergipark } from "./sources/dergipark.js";
import { collectPublisher, PUBLISHER_SITES } from "./sources/publisher.js";
import { blockQueries, classifyPublishers, missingInBlocks, probeBlocks, theologyPublishers, type PublisherRow } from "./publishers.js";
import { existsSync, mkdirSync, writeFileSync, appendFileSync } from "node:fs";

const HELP = `Künye bibliyografik katalog • Node.js 22.13+
  npm run catalog -- pilot     --db DB [--vefeyat CSV]
  npm run catalog -- ingest    --db DB --source ttk|asbu|k10plus|dnb|doab|crossref|isam|yayinevi|dergipark|tanitim|ozgur|ozgur-kbart|ozgur-kunye|exchange --file DOSYA [--vefeyat CSV] [--limit N] [--only-tr]
  npm run catalog -- collect   --source doab|crossref|dnb|k10plus|isam|yayinevi|dergipark|ozgur|ozgur-kbart --file DOSYA [--isbn ISBN | --query CQL [--limit N]]
             (yayinevi: --site HOST, onaylı yayınevi sitesi; yalnız künye alanları, istekler arası ≥2 sn)
             (dergipark: ilahiyat dergilerinin OAI-PMH kayıtlarından kitap tanıtımları; --site ihad,tader = yalnız bu dergiler; --limit = dergi sayısı; istekler arası ≥2,5 sn)
             (isam: --limit = istenecek liste sayfası; her istek arası 300 sn, robots.txt; --lang tur|ota|… = yalnız o dildeki kitaplar; --lang=-tur,-ota = bu diller dışındakiler; --shelf 3 = ISAM sınıfı; --words "islam hukuku" = kelime araması)
  npm run catalog -- parts     --db DB --file CROSSREF-BOLUM.jsonl   (kitap bölümleri; collect --source crossref --parts ile)
  npm run catalog -- builtin-export --db DB [--file data/builtin]   (yerleşik veritabanı: kitap-N.jsonl.gz)
  npm run catalog -- recheck  --db DB --source KAYNAK [--limit N] [--after N]
  npm run catalog -- approve-title --db DB --raw-id N --id BASKI --reason GEREKÇE
  npm run catalog -- stats     --db DB
  npm run catalog -- show      --db DB --id N
  npm run catalog -- cite      --db DB --id N [--first SAYFA] [--later SAYFA] [--volume CİLT]
  npm run catalog -- export    --db DB --format csl-json|bibtex|ris|zotero-rdf --file DOSYA [--limit N] [--after N]
  npm run catalog -- serve     --db DB [--port PORT]
  npm run catalog -- publishers --db DB [--dir data/catalog/yayinevleri] [--limit N]   (ilahiyat yayınevleri, ISBN blokları, katalog durumu; --limit: Crossref'e sorulacak ilk N yayınevi)
  npm run catalog -- harvest-prefixes [--dir data/catalog/yayinevleri] [--file work/k10plus-onek]   (K10plus'tan ISBN bloklarını toplar; sonra ingest --only-tr)
  npm run catalog -- probe-isbn --db DB [--dir data/catalog/yayinevleri] [--limit N]   (blok boşluklarını Open Library'de yoklar; yalnız ipucu)
`;

async function main() {
  const { positionals: [command], values: o } = parseArgs({
    allowPositionals: true,
    options: {
      db: { type: "string" }, source: { type: "string" }, file: { type: "string" }, vefeyat: { type: "string" },
      limit: { type: "string" }, after: { type: "string" }, format: { type: "string" }, id: { type: "string" },
      "raw-id": { type: "string" }, reason: { type: "string" }, isbn: { type: "string" }, query: { type: "string" }, first: { type: "string" }, later: { type: "string" }, volume: { type: "string" },
      port: { type: "string" }, help: { type: "boolean" }, parts: { type: "boolean" }, "only-tr": { type: "boolean" }, lang: { type: "string" }, shelf: { type: "string" }, words: { type: "string" }, dir: { type: "string" }, site: { type: "string" },
    },
  });
  if (o.help || !command) { console.log(HELP); return; }
  const required = (name: "file" | "db" | "isbn") => {
    if (!o[name]) throw new Error(`--${name} gerekli.`);
    return o[name]!;
  };
  const integer = (value: string, min = 1, max = Number.MAX_SAFE_INTEGER) => {
    const n = Number(value);
    if (!/^\d+$/.test(value) || !Number.isSafeInteger(n) || n < min || n > max) throw new Error(`Geçersiz tamsayı: ${value}`);
    return n;
  };
  const output = (value: unknown) => console.log(JSON.stringify(value, null, 2));
  if (command === "collect") {
    if (o.source === "doab") await collectDoab(required("file"));
    else if (o.source === "ozgur") await collectOzgur(required("file"));
    else if (o.source === "ozgur-kbart") await collectOzgurKbart(required("file"));
    else if (o.source === "crossref") output(await collectCrossref(required("file"), { limit: o.limit ? integer(o.limit) : undefined, delayMs: 500, parts: o.parts }));
    else if (o.source === "dnb" && o.query) {
      output(await collectDnbQuery(o.query, required("file"), { limit: o.limit ? integer(o.limit) : undefined, delayMs: 1000 }));
    }
    else if (o.source === "k10plus" && o.query) {
      output(await collectK10plusQuery(o.query, required("file"), { limit: o.limit ? integer(o.limit) : undefined, delayMs: 1000 }));
    }
    else if (o.source === "k10plus") await collectK10plus(required("isbn"), required("file"));
    else if (o.source === "yayinevi") {
      if (!o.site) throw new Error(`--site gerekli: ${Object.keys(PUBLISHER_SITES).join(", ")}`);
      output(await collectPublisher(o.site, required("file"), { limit: o.limit ? integer(o.limit) : undefined }));
    }
    else if (o.source === "dergipark") output(await collectDergipark(required("file"), { sets: o.site ? o.site.split(",") : undefined, limit: o.limit ? integer(o.limit) : undefined }));
    else if (o.source === "isam") output(await collectIsam(required("file"), { pages: o.limit ? integer(o.limit) : 1, filters: isamFilters(o.lang, o.shelf), words: o.words }));
    else throw new Error("Toplama kaynağı doab, crossref, dnb, k10plus, ozgur veya ozgur-kbart olmalı.");
    return;
  }
  if (command === "publishers") {
    const dir = o.dir ?? "data/catalog/yayinevleri";
    mkdirSync(dir, { recursive: true });
    const rows = theologyPublishers(required("db"));
    const cacheFile = `${dir}/crossref.json`;
    const cache = existsSync(cacheFile) ? JSON.parse(readFileSync(cacheFile, "utf8")) as Record<string, PublisherRow["crossref"] | null> : {};
    writeFileSync(cacheFile, JSON.stringify(await classifyPublishers(rows, { crossref: o.limit ? integer(o.limit, 0) : 0, cache }), null, 1) + "\n");
    const tsv = (v: unknown) => String(v ?? "").replace(/[\t\n]/g, " ");
    writeFileSync(`${dir}/ilahiyat.tsv`, ["yayinevi\tilahiyat_baski\tisbnli\tdurum\tblok_eksik\tcrossref\tk10plus\tdnb\tisam\tdiger_kaynak\tisbn_bloklari\tyazim_varyantlari",
      ...rows.map(r => [r.name, r.theology, r.isbn, r.status, missingInBlocks(r.blocks).missing, r.crossref ? `${r.crossref.id}:${r.crossref.books}` : "", r.sources.k10plus ?? 0, r.sources.dnb ?? 0, r.sources.isam ?? 0,
        Object.entries(r.sources).filter(([k]) => !["k10plus", "dnb", "isam"].includes(k)).map(([k, v]) => `${k}:${v}`).join(" "),
        r.blocks.map(b => `${b.prefix}${b.shared ? "~" : ""}(${b.known})`).join(" "), r.variants.slice(1, 6).join(" | ")].map(tsv).join("\t"))].join("\n") + "\n");
    writeFileSync(`${dir}/bloklar.json`, JSON.stringify(rows.filter(r => r.blocks.length).map(r => ({ name: r.name, variants: r.variants, blocks: r.blocks })), null, 1) + "\n");
    const count = (s: string) => rows.filter(r => r.status === s).length;
    const books = (s: string) => rows.filter(r => r.status === s).reduce((n, r) => n + r.theology, 0);
    const missing = (s: string) => rows.filter(r => r.status === s).reduce((n, r) => n + missingInBlocks(r.blocks).missing, 0);
    output({ publishers: rows.length, theology: rows.reduce((n, r) => n + r.theology, 0), blocks: rows.reduce((n, r) => n + r.blocks.length, 0),
      status: Object.fromEntries(["crossref", "blok-dolu", "onek-taramasi", "blok-paylasimli", "isbn-yok"].map(s => [s, { publishers: count(s), theology: books(s), blockMissing: missing(s) }])) });
    return;
  }
  if (command === "harvest-prefixes") {
    const dir = o.dir ?? "data/catalog/yayinevleri";
    const rows = JSON.parse(readFileSync(`${dir}/bloklar.json`, "utf8")) as PublisherRow[];
    const base = o.file ?? "work/k10plus-onek";
    const results = [];
    for (const [i, query] of blockQueries(rows).entries()) {
      const file = `${base}-${String(i + 1).padStart(3, "0")}.xml`;
      if (existsSync(file)) continue;
      results.push({ file, ...await collectK10plusQuery(query, file, { delayMs: 1000 }) });
    }
    output(results);
    return;
  }
  if (command === "probe-isbn") {
    const dir = o.dir ?? "data/catalog/yayinevleri";
    const rows = JSON.parse(readFileSync(`${dir}/bloklar.json`, "utf8")) as PublisherRow[];
    const leadsFile = `${dir}/ipuclari.jsonl`;
    const db = new Catalog(required("db"), true);
    const known = new Set(db.isbns());
    const missFile = `${dir}/yoklanan-yok.txt`;
    if (existsSync(leadsFile)) for (const line of readFileSync(leadsFile, "utf8").split("\n")) if (line) known.add((JSON.parse(line) as { isbn: string }).isbn);
    if (existsSync(missFile)) for (const line of readFileSync(missFile, "utf8").split("\n")) if (line) known.add(line);
    output(await probeBlocks(rows, known, { limit: o.limit ? integer(o.limit) : 100 }, lead => appendFileSync(leadsFile, JSON.stringify(lead) + "\n"),
      fetch, isbn => appendFileSync(missFile, isbn + "\n")));
    return;
  }
  if (command === "serve") {
    const db = new Catalog(required("db"), true);
    serve(db, integer(o.port ?? "4179", 1, 65535));
    return;
  }
  const sourceArg = () => {
    if (!o.source || !Object.prototype.hasOwnProperty.call(SOURCES, o.source) || o.source === "openlibrary") {
      throw new Error("Arşivlemeye açık kaynak seçin.");
    }
    return o.source as SourceId;
  };
  const db = new Catalog(required("db"), !["ingest", "pilot", "recheck", "approve-title", "parts"].includes(command));
  try {
    switch (command) {
      case "pilot": {
        const authority = o.vefeyat ? loadAuthority(o.vefeyat) : undefined;
        const sources = [
          ["ttk", "data/catalog/pilot/ttk.jsonl"],
          ["asbu", "data/catalog/pilot/asbu.jsonl"],
          ["k10plus", "test/fixtures/k10plus-9786054791712.xml"],
        ] as const;
        for (const [source, file] of sources) {
          const path = fileURLToPath(new URL(`../${file}`, import.meta.url));
          await ingestFile(db, source, path, { authority });
        }
        output(db.stats());
        break;
      }
      case "ingest": {
        const authority = o.vefeyat ? loadAuthority(o.vefeyat) : undefined;
        const result = await ingestFile(db, sourceArg(), required("file"), {
          limit: o.limit ? integer(o.limit) : undefined, authority, onlyTurkey: o["only-tr"],
        });
        output(result);
        break;
      }
      case "parts": {
        let total = 0, linked = 0, batch: PartInput[] = [];
        const flush = () => { const r = db.addParts("crossref", batch); total += r.parts; linked += r.linked; batch = []; };
        for await (const part of crossrefParts(required("file"))) { batch.push(part); if (batch.length === 500) flush(); }
        flush();
        const relinked = db.relinkParts().linked;
        output({ parts: total, linked, relinked });
        break;
      }
      case "builtin-export": {
        // data/builtin/kitap-N.jsonl.gz: denetimi tamamlanmış baskılar (ihtilaflı alanlar işaretli), 100.000'lik parçalar (makale-N.jsonl.gz ile aynı düzen).
        const dir = o.file ?? "data/builtin";
        const per = 100_000;
        let after = 0, part = 0, total = 0, skipped = 0, disputed = 0, lines: string[] = [];
        const flush = async () => {
          if (!lines.length) return;
          part++;
          await writeFile(`${dir}/kitap-${part}.jsonl.gz`, gzipSync(lines.join("\n") + "\n", { level: 9 }));
          lines = [];
        };
        for (;;) {
          const batch = db.builtinBooks(after, 5000);
          for (const r of batch.recs) { lines.push(JSON.stringify(r)); total++; if (r[14]) disputed++; if (lines.length === per) await flush(); }
          skipped += batch.skipped;
          if (batch.after === null) break;
          after = batch.after;
        }
        await flush();
        output({ books: total, disputed, skipped, parts: part, dir });
        break;
      }
      case "recheck":
        output(db.recheckScope(sourceArg(), integer(o.after ?? "0", 0), integer(o.limit ?? "1000", 1, 10000)));
        break;
      case "approve-title":
        output(db.approveTitleVariant(integer(o["raw-id"] ?? ""), integer(o.id ?? ""), o.reason ?? ""));
        break;
      case "stats":
        output(db.stats());
        break;
      case "show": {
        const detail = db.details(integer(o.id ?? ""));
        if (!detail) throw new Error("Baskı bulunamadı.");
        output(detail);
        break;
      }
      case "cite": {
        const item = db.item(integer(o.id ?? ""));
        if (!item) throw new Error("Baskı bulunamadı.");
        const readStyle = (file: string) => readFileSync(new URL(`../data/styles/${file}`, import.meta.url), "utf8");
        output(renderEdition(item, readStyle, o));
        break;
      }
      case "export": {
        const rows = db.ids(integer(o.after ?? "0", 0), integer(o.limit ?? "1000", 1, 10000));
        const items = rows.map(r => db.item(r.id)!);
        let data: string;
        if (o.format === "csl-json") data = cslJson(items);
        else if (o.format === "zotero-rdf") data = zoteroRdf(items, []);
        else if (o.format === "ris" || o.format === "bibtex") data = await formatAs(items, o.format);
        else throw new Error("Geçersiz dışa aktarma biçimi.");
        await writeFile(required("file"), data, { flag: "wx" });
        output({ count: rows.length, after: rows.at(-1)?.id ?? null });
        break;
      }
      default:
        throw new Error(`Komut tanınmadı: ${command}\n${HELP}`);
    }
  } finally { db.close(); }
}

main().catch(error => { console.error(error.message); process.exitCode = 1; });
