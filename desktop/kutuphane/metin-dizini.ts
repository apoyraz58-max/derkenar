/**
 * Tam metin dizini (Adım 9A): PDF eklerinin sayfa metinleri ayrı bir SQLite dosyasında
 * (`metin-dizini/metin.sqlite`) tutulur. Kütüphane veri tabanından ve atıf motorundan ayrıdır:
 * metin işçisi yazar, veri işçisi hiç açmaz. Dizin türetilmiş veridir; silinirse PDF'lerden
 * yeniden kurulur ve yedeğe girmez.
 *
 * Arama, kütüphane aramasıyla aynı normalleştirmeyi (`fold`: Türkçe İ/ı, Arapça harekeler,
 * transkripsiyon işaretleri) kullanır; FTS5 trigram dizini aday bulur, sonuç sayfa metninde
 * doğrulanır. Sonuç parçaları HTML değil, düz metin parçalarıdır (arayüz güvenle çizer).
 */
import { createRequire } from "node:module";
import type { DatabaseSync as DB } from "node:sqlite";
import { fold } from "../../src/core/search.js";

const { DatabaseSync } = createRequire(import.meta.url)("node:sqlite") as typeof import("node:sqlite");

export type TextSource = "metin" | "ocr";

/**
 * Tam metin için normalleştirme: çekirdeğin `fold`'u ve ayrıca Arapça harekeler, tatvil ve elif
 * biçimleri (أ إ آ ٱ → ا, ى → ي, ة → ه). Çekirdeğin `fold`'u Arapça harekeleri boşluğa çevirir
 * (KI-081); eklentinin aramasını değiştirmemek için burada ayrıca yapılır.
 */
export function foldText(text: string): string {
  return fold(
    text
      .replace(/[\u064B-\u065F\u0670\u0640\u06D6-\u06ED]/g, "")
      .replace(/[\u0623\u0625\u0622\u0671]/g, "\u0627")
      .replace(/\u0649/g, "\u064A")
      .replace(/\u0629/g, "\u0647"),
  );
}

export interface DocState {
  attachmentKey: string;
  itemKey: string;
  sha256: string | null;
  pages: number;
  indexedPages: number;
  /** Metinsiz sayfalar (OCR adayı). */
  empty: number[];
  ocrPages: number;
  state: "bekliyor" | "tam" | "yarim" | "hata";
  error?: string;
  updated: string;
}

export interface Snippet {
  text: string;
  hit: boolean;
}

export interface TextHit {
  attachmentKey: string;
  itemKey: string;
  page: number;
  source: TextSource;
  snippet: Snippet[];
  /** Sayfadaki eşleşme sayısı (ilk sözcük). */
  count: number;
}

export interface TextSearchResult {
  hits: TextHit[];
  /** Belge başına eşleşen sayfa sayısı (sınırdan önce). */
  documents: { attachmentKey: string; itemKey: string; pages: number }[];
  total: number;
  truncated: boolean;
  /** 3 harften kısa sözcükler dizinle aranamaz. */
  tooShort: boolean;
}

export class TextIndex {
  readonly db: DB;

  constructor(path: string) {
    this.db = new DatabaseSync(path);
    this.db.exec(`
      PRAGMA journal_mode=WAL; PRAGMA synchronous=NORMAL;
      CREATE TABLE IF NOT EXISTS docs(att TEXT PRIMARY KEY NOT NULL, item TEXT NOT NULL, sha256 TEXT, pages INTEGER NOT NULL DEFAULT 0,
        indexed_pages INTEGER NOT NULL DEFAULT 0, empty TEXT NOT NULL DEFAULT '[]', ocr_pages INTEGER NOT NULL DEFAULT 0,
        state TEXT NOT NULL DEFAULT 'bekliyor', error TEXT, updated TEXT NOT NULL);
      CREATE TABLE IF NOT EXISTS pages(id INTEGER PRIMARY KEY, att TEXT NOT NULL, page INTEGER NOT NULL, source TEXT NOT NULL, text TEXT NOT NULL, UNIQUE(att, page));
      CREATE VIRTUAL TABLE IF NOT EXISTS pages_fts USING fts5(body, content='', contentless_delete=1, tokenize='trigram');
    `);
  }

  close() { this.db.close(); }

  state(att: string): DocState | null {
    const r = this.db.prepare("SELECT * FROM docs WHERE att=?").get(att) as Record<string, string | number | null> | undefined;
    if (!r) return null;
    return {
      attachmentKey: String(r.att), itemKey: String(r.item), sha256: (r.sha256 as string) ?? null, pages: Number(r.pages), indexedPages: Number(r.indexed_pages),
      empty: JSON.parse(String(r.empty)) as number[], ocrPages: Number(r.ocr_pages), state: r.state as DocState["state"], ...(r.error ? { error: String(r.error) } : {}), updated: String(r.updated),
    };
  }

  /** Dizinleme başlar: aynı özetle tamamlanmışsa yeniden yapılmaz (true: yapılmalı). */
  begin(att: string, item: string, sha256: string): boolean {
    const s = this.state(att);
    if (s && s.sha256 === sha256 && s.state === "tam") {
      if (s.itemKey !== item) this.db.prepare("UPDATE docs SET item=? WHERE att=?").run(item, att);
      return false;
    }
    if (s && s.sha256 !== sha256) this.forget(att);
    this.db.prepare("INSERT INTO docs(att,item,sha256,state,updated) VALUES(?,?,?,'yarim',?) ON CONFLICT(att) DO UPDATE SET item=excluded.item, sha256=excluded.sha256, state='yarim', error=NULL, updated=excluded.updated")
      .run(att, item, sha256, new Date().toISOString());
    return true;
  }

  /** Bir sayfanın metni. OCR metni, PDF'nin kendi metnini ezmez (kendi metni varsa). */
  putPage(att: string, page: number, text: string, source: TextSource): void {
    const old = this.db.prepare("SELECT id, source, text FROM pages WHERE att=? AND page=?").get(att, page) as { id: number; source: string; text: string } | undefined;
    if (old && source === "ocr" && old.source === "metin" && old.text) return;
    this.db.exec("BEGIN");
    try {
      if (old) {
        this.db.prepare("DELETE FROM pages_fts WHERE rowid=?").run(old.id);
        this.db.prepare("UPDATE pages SET source=?, text=? WHERE id=?").run(source, text, old.id);
        if (text) this.db.prepare("INSERT INTO pages_fts(rowid, body) VALUES(?,?)").run(old.id, foldText(text));
      } else {
        const id = Number(this.db.prepare("INSERT INTO pages(att,page,source,text) VALUES(?,?,?,?)").run(att, page, source, text).lastInsertRowid);
        if (text) this.db.prepare("INSERT INTO pages_fts(rowid, body) VALUES(?,?)").run(id, foldText(text));
      }
      if (source === "ocr") {
        this.db.prepare("UPDATE docs SET ocr_pages=(SELECT count(*) FROM pages WHERE att=? AND source='ocr' AND text<>''), empty=?, updated=? WHERE att=?")
          .run(att, JSON.stringify((this.state(att)?.empty ?? []).filter((p) => !(p === page && text))), new Date().toISOString(), att);
      } else {
        this.db.prepare("UPDATE docs SET indexed_pages=max(indexed_pages, ?), updated=? WHERE att=?").run(page, new Date().toISOString(), att);
      }
      this.db.exec("COMMIT");
    } catch (e) {
      this.db.exec("ROLLBACK");
      throw e;
    }
  }

  finish(att: string, pages: number, empty: number[], error?: string): void {
    this.db.prepare("UPDATE docs SET pages=?, empty=?, state=?, error=?, updated=? WHERE att=?")
      .run(pages, JSON.stringify(empty), error ? "hata" : "tam", error ?? null, new Date().toISOString(), att);
  }

  forget(att: string): void {
    const ids = this.db.prepare("SELECT id FROM pages WHERE att=?").all(att) as { id: number }[];
    this.db.exec("BEGIN");
    for (const { id } of ids) this.db.prepare("DELETE FROM pages_fts WHERE rowid=?").run(id);
    this.db.prepare("DELETE FROM pages WHERE att=?").run(att);
    this.db.prepare("DELETE FROM docs WHERE att=?").run(att);
    this.db.exec("COMMIT");
  }

  pageText(att: string, page: number): { text: string; source: TextSource } | null {
    return (this.db.prepare("SELECT text, source FROM pages WHERE att=? AND page=?").get(att, page) as { text: string; source: TextSource } | undefined) ?? null;
  }

  /** Dizindeki belgelerin anahtarları (kütüphaneden silinmişleri temizlemek için). */
  attachments(): string[] {
    return (this.db.prepare("SELECT att FROM docs").all() as { att: string }[]).map((r) => r.att);
  }

  /**
   * Sözcüklerin hepsi aynı sayfada geçmeli (VE). `attachmentKey` verilirse yalnız o belgede,
   * sonuç sayfa sırasıyla; verilmezse bütün belgelerde, uygunluk sırasıyla.
   */
  search(query: string, opts: { attachmentKey?: string; limit?: number } = {}): TextSearchResult {
    const limit = Math.min(Math.max(opts.limit ?? 100, 1), 2000);
    const words = [...new Set(foldText(query).split(" ").filter(Boolean))].slice(0, 12);
    const long = words.filter((w) => [...w].length >= 3);
    const empty: TextSearchResult = { hits: [], documents: [], total: 0, truncated: false, tooShort: words.length > 0 && !long.length };
    if (!long.length) return empty;
    const match = long.map((w) => `"${w.replace(/"/g, "")}"`).join(" AND ");
    const sql = opts.attachmentKey
      ? "SELECT p.id, p.att, p.page, p.source, p.text, d.item FROM pages_fts f JOIN pages p ON p.id=f.rowid JOIN docs d ON d.att=p.att WHERE pages_fts MATCH ? AND p.att=? ORDER BY p.page"
      : "SELECT p.id, p.att, p.page, p.source, p.text, d.item FROM pages_fts f JOIN pages p ON p.id=f.rowid JOIN docs d ON d.att=p.att WHERE pages_fts MATCH ? ORDER BY f.rank";
    const rows = (opts.attachmentKey ? this.db.prepare(sql).all(match, opts.attachmentKey) : this.db.prepare(sql).all(match)) as { att: string; page: number; source: TextSource; text: string; item: string }[];
    const hits: TextHit[] = [];
    const perDoc = new Map<string, { attachmentKey: string; itemKey: string; pages: number }>();
    for (const r of rows) {
      const f = foldText(r.text);
      if (!words.every((w) => f.includes(w))) continue; // kısa sözcükler de sayfada geçmeli
      const d = perDoc.get(r.att) ?? { attachmentKey: r.att, itemKey: r.item, pages: 0 };
      d.pages++;
      perDoc.set(r.att, d);
      if (hits.length < limit) hits.push({ attachmentKey: r.att, itemKey: r.item, page: r.page, source: r.source, snippet: snippet(r.text, words), count: occurrences(f, words[0]!) });
    }
    const total = [...perDoc.values()].reduce((n, d) => n + d.pages, 0);
    return { hits, documents: [...perDoc.values()].sort((a, b) => b.pages - a.pages), total, truncated: total > hits.length, tooShort: false };
  }

  stats(): { documents: number; pages: number; bytes: number } {
    const d = this.db.prepare("SELECT count(*) n FROM docs").get() as { n: number };
    const p = this.db.prepare("SELECT count(*) n, coalesce(sum(length(text)),0) b FROM pages").get() as { n: number; b: number };
    return { documents: d.n, pages: p.n, bytes: p.b };
  }
}

function occurrences(hay: string, needle: string): number {
  let n = 0;
  for (let i = hay.indexOf(needle); i >= 0 && n < 999; i = hay.indexOf(needle, i + needle.length)) n++;
  return n;
}

/** Eşleşmenin çevresinden ±12 sözcük; eşleşen sözcükler işaretli. */
export function snippet(text: string, words: string[], radius = 12): Snippet[] {
  const tokens = text.split(/(\s+)/).filter((t) => t.length);
  const isWord = (t: string) => !/^\s+$/.test(t);
  const folded = tokens.map((t) => (isWord(t) ? foldText(t) : ""));
  const hit = (i: number) => folded[i] !== "" && words.some((w) => folded[i]!.includes(w));
  let first = folded.findIndex((f) => f && words.some((w) => f.includes(w)));
  if (first < 0) first = 0;
  const wordIdx = tokens.map((t, i) => (isWord(t) ? i : -1)).filter((i) => i >= 0);
  const pos = wordIdx.indexOf(first);
  const from = wordIdx[Math.max(0, pos - radius)] ?? 0;
  const to = wordIdx[Math.min(wordIdx.length - 1, pos + radius)] ?? tokens.length - 1;
  const out: Snippet[] = [];
  if (from > 0) out.push({ text: "… ", hit: false });
  for (let i = from; i <= to; i++) {
    const t = tokens[i]!.replace(/\s+/g, " ");
    const h = isWord(tokens[i]!) && hit(i);
    const last = out[out.length - 1];
    if (last && last.hit === h) last.text += t;
    else out.push({ text: t, hit: h });
  }
  if (to < tokens.length - 1) out.push({ text: " …", hit: false });
  return out;
}
