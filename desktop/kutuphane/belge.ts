/**
 * PDF araştırma verisi (Adım 9A): belge (bir PDF ekinin baskı, cilt, eser ve sayfa eşlemesi
 * bilgisi), işaretler (renkli işaret, altı çizili, açıklama, yer imi), fişler (kaynaklı pasaj)
 * ve eserler.
 *
 * - Özgün PDF'ye hiçbir şey yazılmaz. İşaretler veri tabanında ayrı kayıtlardır ve taşınabilir
 *   bir JSON dosyasına (`kunye-isaretler`) aktarılabilir, geri alınabilir.
 * - Konumlar PDF kullanıcı uzayında (72 dpi, sol alt köşe) dikdörtgenlerdir: yakınlaştırmadan ve
 *   ekran boyutundan bağımsızdır.
 * - Atıfta basılı sayfa kullanılır (src/core/pagemap.ts); basılı sayfası bilinmeyen pasaj için
 *   fiziksel sayfa ayrıca saklanır, basılı sayfa uydurulmaz.
 */
import { mintId } from "../../src/core/otorite/kimlik.js";
import type { WorkRecord } from "../../src/core/otorite/eser.js";
import { type PageMap, IDENTITY, normalizeMap, printedPage } from "../../src/core/pagemap.js";
import { type Item, newKey, now } from "../../src/core/zotero.js";
import type { Envelope } from "../veri/esitleme.js";
import type { LibraryService } from "./servis.js";

export const COLORS = { sari: "#ffd400", yesil: "#5fb236", mavi: "#2ea8e5", pembe: "#ff6666", turuncu: "#f19837", mor: "#a28ae5" } as const;
export type ColorName = keyof typeof COLORS;
export type AnnotationType = "highlight" | "underline" | "note" | "bookmark";

/** Bir PDF ekinin kimliği: hangi kaynağın (baskı) hangi cildi, hangi esere ait, sayfaları. */
export interface DocumentInfo {
  attachmentKey: string;
  /** Baskı: kütüphanedeki kaynak kaydı. */
  itemKey: string;
  /** Eser (birden çok baskının ortak kimliği), isteğe bağlı. */
  workKey?: string;
  /** Cilt numarası ya da adı ("1", "II", "Zeyl"). */
  volume?: string;
  pageMap: PageMap;
  pages?: number;
  /** Eklendiğindeki SHA-256 (özgün dosyanın değişmediğini denetlemek için). */
  sha256?: string;
  fileName?: string;
  size?: number;
  dateModified: string;
}

export interface Annotation {
  key: string;
  attachmentKey: string;
  itemKey: string;
  type: AnnotationType;
  color?: ColorName;
  /** Fiziksel sayfa, 1 tabanlı. */
  page: number;
  /** PDF kullanıcı uzayında [x1, y1, x2, y2] dikdörtgenler; sayfa açıklaması ve yer iminde boş. */
  rects: [number, number, number, number][];
  /** Seçilen metin (işaret ve alt çizgide). */
  text?: string;
  comment?: string;
  dateAdded: string;
  dateModified: string;
}

export interface Fis {
  key: string;
  itemKey: string;
  attachmentKey?: string;
  annotationKey?: string;
  /** Pasaj, kaynaktaki yazımıyla. */
  quote: string;
  comment?: string;
  /** Basılı sayfa ("" bilinmiyor) ve fiziksel sayfa ayrı. */
  page: string;
  physicalPage?: number;
  volume?: string;
  tags: string[];
  dateAdded: string;
  dateModified: string;
}

export interface Work {
  key: string;
  title: string;
  creator?: string;
  note?: string;
  dateModified: string;
}

/** Taşınabilir işaret dosyası (bir PDF için). */
export interface PortableAnnotations {
  format: "kunye-isaretler";
  version: 1;
  exported: string;
  document: { fileName?: string; sha256?: string; pages?: number; volume?: string; pageMap: PageMap };
  item: { key: string; title: string };
  annotations: Annotation[];
  fisler: Fis[];
}

const KEY = /^[A-Za-z0-9_-]{1,40}$/;
const str = (v: unknown, max: number): string | undefined => (typeof v === "string" ? v.slice(0, max) : undefined);
const fin = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);

function cleanRects(v: unknown): Annotation["rects"] {
  if (!Array.isArray(v)) return [];
  return v.slice(0, 500).filter((r): r is [number, number, number, number] => Array.isArray(r) && r.length === 4 && r.every(fin)).map((r) => r.map((n) => Math.round(n * 100) / 100) as [number, number, number, number]);
}

function cleanMap(v: unknown): PageMap {
  const m = v as Partial<PageMap> | undefined;
  if (!m || !Array.isArray(m.segments)) return IDENTITY;
  const styles = new Set(["arabic", "roman", "Roman", "alpha", "Alpha", "none"]);
  return normalizeMap({
    source: m.source === "pdf" || m.source === "user" ? m.source : "identity",
    segments: m.segments.slice(0, 200).filter((s) => s && fin(s.from) && styles.has(s.style)).map((s) => ({
      from: Math.floor(s.from), style: s.style, ...(fin(s.start) ? { start: Math.floor(s.start) } : {}), ...(typeof s.prefix === "string" && s.prefix ? { prefix: s.prefix.slice(0, 20) } : {}),
    })),
  });
}

const data = <T>(e: Envelope | undefined) => (e?.data ?? undefined) as T | undefined;
const asRecord = (x: object) => x as unknown as Record<string, unknown>;

export class DocumentService {
  constructor(private readonly lib: LibraryService) {}

  private pdf(itemKey: string, attachmentKey: string): { item: Item } {
    if (!KEY.test(itemKey) || !KEY.test(attachmentKey)) throw new Error("Geçersiz anahtar.");
    const item = this.lib.get(itemKey);
    const a = item?.attachments?.find((x) => x.key === attachmentKey);
    if (!item || !a || a.kind !== "file") throw new Error("Ek bulunamadı.");
    if (!/\.pdf$/i.test(a.fileName ?? "") && a.contentType !== "application/pdf") throw new Error("Ek bir PDF değil.");
    return { item };
  }

  /** Belgenin bilgisi; ilk açılışta varsayılan (eşlemesiz) bilgi döner, yazılmaz. */
  document(itemKey: string, attachmentKey: string): DocumentInfo {
    this.pdf(itemKey, attachmentKey);
    const have = data<DocumentInfo>(this.lib.store.byKey("document", attachmentKey));
    if (have) return { ...have, pageMap: cleanMap(have.pageMap) };
    const a = this.lib.get(itemKey)!.attachments!.find((x) => x.key === attachmentKey)!;
    return { attachmentKey, itemKey, pageMap: IDENTITY, ...(a.fileName ? { fileName: a.fileName } : {}), ...(a.size ? { size: a.size } : {}), dateModified: now() };
  }

  /** Belge bilgisini günceller. Sayfa eşlemesi PDF'den geliyorsa kullanıcınınkini ezmez (`pageMapReset` hariç). */
  saveDocument(itemKey: string, attachmentKey: string, patch: Partial<DocumentInfo> & { pageMapReset?: boolean }): DocumentInfo {
    const cur = this.document(itemKey, attachmentKey);
    const next: DocumentInfo = { ...cur, dateModified: now() };
    if ("volume" in patch) {
      const v = str(patch.volume, 40)?.trim();
      if (v) next.volume = v;
      else delete next.volume;
    }
    if ("workKey" in patch) {
      if (patch.workKey && KEY.test(patch.workKey) && this.lib.store.byKey("work", patch.workKey)) next.workKey = patch.workKey;
      else delete next.workKey;
    }
    if (patch.pageMap) {
      const m = cleanMap(patch.pageMap);
      // `pageMapReset`: kullanıcı kendi düzeltmesini bilerek bırakıp PDF etiketlerine döner.
      if (patch.pageMapReset === true || !(m.source === "pdf" && cur.pageMap.source === "user")) next.pageMap = m;
    }
    if (fin(patch.pages) && patch.pages > 0) next.pages = Math.floor(patch.pages);
    if (typeof patch.sha256 === "string" && /^[0-9a-f]{64}$/.test(patch.sha256)) next.sha256 = patch.sha256;
    this.lib.store.put("document", attachmentKey, asRecord(next));
    return next;
  }

  /** Bir kaynağın PDF'leri ciltleriyle (çok ciltli eser: her cilt ayrı dosya). */
  volumes(itemKey: string): { attachmentKey: string; title: string; volume?: string; pages?: number }[] {
    const item = this.lib.get(itemKey);
    if (!item) return [];
    const docs = new Map(this.lib.store.byRef("document", "itemKey", itemKey).map((e) => [e.key, e.data as unknown as DocumentInfo]));
    return (item.attachments ?? [])
      .filter((a) => a.kind === "file" && /\.pdf$/i.test(a.fileName ?? ""))
      .map((a) => {
        const d = docs.get(a.key);
        return { attachmentKey: a.key, title: a.title, ...(d?.volume ? { volume: d.volume } : {}), ...(d?.pages ? { pages: d.pages } : {}) };
      })
      .sort((x, y) => (x.volume ?? "").localeCompare(y.volume ?? "", "tr", { numeric: true }) || x.title.localeCompare(y.title, "tr"));
  }

  // ------------------------------------------------------------ işaretler

  annotations(attachmentKey: string): Annotation[] {
    if (!KEY.test(attachmentKey)) return [];
    return this.lib.store.byRef("annotation", "attachmentKey", attachmentKey).map((e) => e.data as unknown as Annotation).sort((a, b) => a.page - b.page || (b.rects[0]?.[3] ?? 0) - (a.rects[0]?.[3] ?? 0));
  }

  saveAnnotation(raw: Partial<Annotation>): Annotation {
    const itemKey = String(raw.itemKey ?? ""), attachmentKey = String(raw.attachmentKey ?? "");
    this.pdf(itemKey, attachmentKey);
    const types: AnnotationType[] = ["highlight", "underline", "note", "bookmark"];
    if (!types.includes(raw.type as AnnotationType)) throw new Error("Geçersiz işaret türü.");
    if (!fin(raw.page) || raw.page < 1) throw new Error("Geçersiz sayfa.");
    const key = raw.key && KEY.test(raw.key) ? raw.key : newKey();
    const old = data<Annotation>(this.lib.store.byKey("annotation", key));
    if (old && old.attachmentKey !== attachmentKey) throw new Error("İşaret başka bir belgeye ait.");
    const rects = cleanRects(raw.rects);
    if ((raw.type === "highlight" || raw.type === "underline") && !rects.length) throw new Error("İşaretin konumu yok.");
    const t = now();
    const a: Annotation = {
      key, attachmentKey, itemKey, type: raw.type as AnnotationType, page: Math.floor(raw.page), rects,
      ...(raw.color && raw.color in COLORS ? { color: raw.color } : raw.type === "highlight" || raw.type === "underline" ? { color: "sari" as const } : {}),
      ...(str(raw.text, 20_000) ? { text: str(raw.text, 20_000)! } : {}),
      ...(str(raw.comment, 20_000) ? { comment: str(raw.comment, 20_000)! } : {}),
      dateAdded: old?.dateAdded ?? t, dateModified: t,
    };
    this.lib.store.put("annotation", key, asRecord(a));
    return a;
  }

  deleteAnnotation(key: string): void {
    const e = KEY.test(key) ? this.lib.store.byKey("annotation", key) : undefined;
    if (e) this.lib.store.purge(e.uid);
  }

  // ------------------------------------------------------------ fişler

  fisler(filter: { itemKey?: string; attachmentKey?: string } = {}): Fis[] {
    const rows = filter.attachmentKey ? this.lib.store.byRef("fis", "attachmentKey", filter.attachmentKey)
      : filter.itemKey ? this.lib.store.byRef("fis", "itemKey", filter.itemKey)
      : this.lib.store.ofKind("fis");
    return rows.map((e) => e.data as unknown as Fis).sort((a, b) => b.dateAdded.localeCompare(a.dateAdded));
  }

  /**
   * Seçilen pasajdan fiş: basılı sayfa belgenin eşlemesinden hesaplanır (verilmezse), cilt
   * belgeden alınır. Kaynak ve ek doğrulanır; pasaj boş olamaz.
   */
  saveFis(raw: Partial<Fis>): Fis {
    const itemKey = String(raw.itemKey ?? "");
    if (!KEY.test(itemKey) || !this.lib.get(itemKey)) throw new Error("Kaynak bulunamadı.");
    const quote = str(raw.quote, 50_000)?.trim();
    if (!quote) throw new Error("Fişin pasajı boş.");
    let doc: DocumentInfo | undefined;
    if (raw.attachmentKey) {
      this.pdf(itemKey, raw.attachmentKey);
      doc = this.document(itemKey, raw.attachmentKey);
    }
    const physical = fin(raw.physicalPage) && raw.physicalPage >= 1 ? Math.floor(raw.physicalPage) : undefined;
    const page = typeof raw.page === "string" ? raw.page.trim().slice(0, 40) : doc && physical ? printedPage(doc.pageMap, physical) : "";
    const key = raw.key && KEY.test(raw.key) ? raw.key : newKey();
    const old = data<Fis>(this.lib.store.byKey("fis", key));
    const t = now();
    const vol = str(raw.volume, 40)?.trim() || doc?.volume;
    const f: Fis = {
      key, itemKey, quote, page,
      ...(raw.attachmentKey ? { attachmentKey: raw.attachmentKey } : {}),
      ...(raw.annotationKey && KEY.test(raw.annotationKey) ? { annotationKey: raw.annotationKey } : {}),
      ...(str(raw.comment, 20_000)?.trim() ? { comment: str(raw.comment, 20_000)!.trim() } : {}),
      ...(physical ? { physicalPage: physical } : {}),
      ...(vol ? { volume: vol } : {}),
      tags: Array.isArray(raw.tags) ? [...new Set(raw.tags.filter((x): x is string => typeof x === "string" && !!x.trim()).map((x) => x.trim().slice(0, 100)))] : [],
      dateAdded: old?.dateAdded ?? t, dateModified: t,
    };
    this.lib.store.put("fis", key, asRecord(f));
    return f;
  }

  deleteFis(key: string): void {
    const e = KEY.test(key) ? this.lib.store.byKey("fis", key) : undefined;
    if (e) this.lib.store.purge(e.uid);
  }

  /** Fişin atfı: kaynak + cilt + basılı sayfa, seçili stille (önizleme; belgeye yazılmaz). */
  fisCitation(key: string, style?: string, locale?: string): string {
    const f = data<Fis>(this.lib.store.byKey("fis", key));
    if (!f) throw new Error("Fiş bulunamadı.");
    return this.lib.cite(f.itemKey, { ...(f.page ? { locator: f.page } : {}), ...(f.volume ? { volume: f.volume } : {}) }, style, locale);
  }

  // ------------------------------------------------------------ eserler

  works(): Work[] {
    return this.lib.store.ofKind("work").map(({ key, data }) => {
      const row = data as unknown as Work & Partial<WorkRecord>;
      if (!row.titles) return row;
      // Uzak kopyadan yalnız otorite alanları da gelebilir.
      const title = (row.titles.find((t) => t.type === "meshur") ?? row.titles[0]!).value;
      return { ...row, key, title, dateModified: row.modified ?? row.dateModified };
    }).sort((a, b) => a.title.localeCompare(b.title, "tr"));
  }

  saveWork(raw: Partial<Work>): Work {
    const title = str(raw.title, 1000)?.trim();
    if (!title) throw new Error("Eserin adı boş.");
    const key = raw.key && KEY.test(raw.key) ? raw.key : newKey();
    const w: Work = { key, title, ...(str(raw.creator, 500)?.trim() ? { creator: str(raw.creator, 500)!.trim() } : {}), ...(str(raw.note, 5000)?.trim() ? { note: str(raw.note, 5000)!.trim() } : {}), dateModified: now() };
    const old = this.lib.store.byKey("work", key);
    if (old && !raw.key) throw new Error("Eser anahtarı çakıştı.");
    const data = { ...old?.data, ...asRecord(w) };
    if ("creator" in raw && !w.creator) delete data.creator;
    if ("note" in raw && !w.note) delete data.note;
    if (!old) {
      const record: WorkRecord = {
        id: mintId("eser"), titles: [{ type: "meshur", value: title }], modified: w.dateModified,
        attributions: [], composed: [], subjects: [], relations: [], external: [],
      };
      Object.assign(data, record);
    } else if (old.data?.id) {
      const record = old.data as unknown as WorkRecord;
      const main = record.titles.find((t) => t.type === "meshur") ?? record.titles[0];
      data.titles = record.titles.map((t) => t === main ? { ...t, value: title } : t);
      data.modified = w.dateModified;
    }
    this.lib.store.put("work", key, data);
    return w;
  }

  /** Bir esere bağlı bütün PDF'ler (farklı baskılar ve ciltler). */
  workDocuments(workKey: string): DocumentInfo[] {
    return this.lib.store.ofKind("document").map((e) => e.data as unknown as DocumentInfo).filter((d) => d.workKey === workKey);
  }

  // ------------------------------------------------------------ ek silinince

  /** Ek kaldırılırken belge ve işaretleri silinir; fişler pasajı taşıdığı için kalır (ek bağı düşer). */
  forgetAttachment(attachmentKey: string): { annotations: number } {
    const anns = this.lib.store.byRef("annotation", "attachmentKey", attachmentKey);
    for (const e of anns) this.lib.store.purge(e.uid);
    const d = this.lib.store.byKey("document", attachmentKey);
    if (d) this.lib.store.purge(d.uid);
    for (const e of this.lib.store.byRef("fis", "attachmentKey", attachmentKey)) {
      const f = { ...(e.data as unknown as Fis) };
      delete f.attachmentKey;
      delete f.annotationKey;
      this.lib.store.put("fis", f.key, asRecord(f));
    }
    return { annotations: anns.length };
  }

  // ------------------------------------------------------------ taşınabilir işaretler

  exportAnnotations(itemKey: string, attachmentKey: string): PortableAnnotations {
    const { item } = this.pdf(itemKey, attachmentKey);
    const d = this.document(itemKey, attachmentKey);
    return {
      format: "kunye-isaretler", version: 1, exported: now(),
      document: { ...(d.fileName ? { fileName: d.fileName } : {}), ...(d.sha256 ? { sha256: d.sha256 } : {}), ...(d.pages ? { pages: d.pages } : {}), ...(d.volume ? { volume: d.volume } : {}), pageMap: d.pageMap },
      item: { key: item.key, title: item.fields.title ?? "" },
      annotations: this.annotations(attachmentKey),
      fisler: this.fisler({ attachmentKey }),
    };
  }

  /**
   * Taşınabilir dosyayı bir PDF'ye alır. Dosyanın özeti farklıysa (başka bir PDF ya da değişmiş
   * dosya) `force` olmadan alınmaz: konumlar başka bir dosyada yanlış yere düşer.
   */
  importAnnotations(itemKey: string, attachmentKey: string, raw: unknown, force = false): { added: number; updated: number; fisler: number; mismatch: boolean } {
    const p = raw as Partial<PortableAnnotations>;
    if (!p || p.format !== "kunye-isaretler" || p.version !== 1 || !Array.isArray(p.annotations)) throw new Error("Künye işaret dosyası değil.");
    const d = this.document(itemKey, attachmentKey);
    const mismatch = !!(p.document?.sha256 && d.sha256 && p.document.sha256 !== d.sha256);
    if (mismatch && !force) throw new Error("İşaretler başka bir PDF dosyasına ait (özet farklı); konumlar yanlış yere düşebilir.");
    let added = 0, updated = 0, fisler = 0;
    for (const a of p.annotations) {
      const had = a?.key && this.lib.store.byKey("annotation", a.key);
      if (had && (had.data as unknown as Annotation).attachmentKey !== attachmentKey) continue;
      this.saveAnnotation({ ...a, itemKey, attachmentKey });
      had ? updated++ : added++;
    }
    for (const f of p.fisler ?? []) {
      this.saveFis({ ...f, itemKey, attachmentKey });
      fisler++;
    }
    if (p.document?.pageMap && d.pageMap.source !== "user") this.saveDocument(itemKey, attachmentKey, { pageMap: cleanMap(p.document.pageMap) });
    return { added, updated, fisler, mismatch };
  }
}
