/**
 * Word'deki şahıs kartı (Adım 11D): seçili şahsın kütüphanedeki eserleri.
 *
 * - "Kendi eserleri": kayıtta yazar (author) olarak geçen ve adı şahsın adlarından birine uyan
 *   kayıtlar. Belirlenimci kurallar:
 *   - kuvvetli: yazarın adı ve soyadı birlikte şahsın çok sözcüklü bir adının içinde geçiyor
 *     ("Gazzâlî, Ebû Hâmid" → "Ebû Hâmid Muhammed b. Muhammed el-Gazzâlî");
 *   - muhtemel: yalnız soyadı yazılmış ve şahsın tek sözcüklü meşhur adına eşit ("Gazzâlî").
 *   Adı yazılmış ama tutmayan yazar eşleşmez (aynı nisbeyi taşıyan başka biri olabilir).
 * - "Başlığında adı geçen": yazarı şahıs olmayan ve başlığında şahsın adı geçen kayıtlar; konusu
 *   şahıs olduğu kesinleştirilmez, arayüz de öyle adlandırmaz (KI-102).
 * - Tahkik, tercüme ve neşir (editor, translator) ayrı gösterilir: eser şahsın kendisinindir ama
 *   kayıt başkasının neşridir; yazar eşleşmesiyle aynı kurallarla bulunur.
 */
import { type CatalogBook, editionGroups } from "./katalog.js";
import { deriveId, isId } from "./kimlik.js";
import { nameKey } from "./ad.js";
import type { Certainty } from "./kaynak.js";
import type { PersonRecord } from "./sahis.js";

export interface LibraryCreator {
  family: string;
  given?: string;
  /** Kütüphane rolü: author, editor, translator, muhakkik … */
  role: string;
}

export interface LibraryWork {
  key: string;
  title: string;
  year?: string;
  publisher?: string;
  edition?: string;
  /** Kütüphane kayıt türü (book, journalArticle, thesis …). */
  itemType: string;
  creators: readonly LibraryCreator[];
}

export interface CardWork {
  work: LibraryWork;
  certainty: Extract<Certainty, "kuvvetli" | "muhtemel">;
  /** Eşleşen yazar ve rolü ("Gazzâlî, Ebû Hâmid · müellif"). */
  as: string;
  /** Şahıs kaydın müellifi mi, yoksa neşreden/muhakkik/mütercim mi. */
  role: "muellif" | "nesir";
}

export interface CardBibliography {
  /** Şahsın kendi eserleri (kütüphanedeki kayıtlar). */
  authored: CardWork[];
  /** Başlığında adı geçen kayıtlar, türüne göre. */
  mentioned: { kitap: LibraryWork[]; makale: LibraryWork[]; tez: LibraryWork[]; diger: LibraryWork[] };
}

const SKIP = /^(?:el|al|ul|il|es|as|us|en|an|un|et|at|ut|ed|ad|ud|er|ar|ur|ez|az|uz|b|bin|bint|binti|l)$/;

/** Bir adın anlamlı sözcükleri (harf-i tarif, "b.", "bin" ve "-l" atılır). */
export function nameTokens(s: string): string[] {
  return nameKey(s).split(" ").filter((t) => t && !SKIP.test(t));
}

const AUTHOR_ROLES = new Set(["author", "bookAuthor", "contributor"]);
const ROLE_LABEL: Record<string, string> = { author: "müellif", bookAuthor: "müellif", contributor: "katkı", editor: "neşreden", muhakkik: "muhakkik", translator: "mütercim", seriesEditor: "dizi editörü" };

/** Yazarın şahısla eşleşme derecesi; eşleşmezse null. */
export function creatorMatch(p: PersonRecord, c: LibraryCreator): CardWork["certainty"] | null {
  return matcher(p)(c);
}

function matcher(p: PersonRecord) {
  const names = p.names.map((n) => nameTokens(n.value)).filter((t) => t.length);
  const famous = p.names.filter((n) => n.type === "meshur").map((n) => nameTokens(n.value));
  return (c: LibraryCreator): CardWork["certainty"] | null => {
    const family = nameTokens(c.family);
    if (!family.length) return null;
    const given = nameTokens(c.given ?? "");
    if (given.length) {
      const all = [...given, ...family];
      // Ad ve soyad birlikte, çok sözcüklü bir adın içinde (sıra gözetilmeden).
      return names.some((n) => n.length >= 2 && all.every((t) => n.includes(t)) && family.every((t) => n.includes(t))) ? "kuvvetli" : null;
    }
    // Yalnız soyadı: tek sözcüklü meşhur ad ya da (aynı sözcüklerle) bir ad.
    return famous.some((n) => n.length === family.length && n.every((t, i) => t === family[i])) ? "muhtemel" : null;
  };
}

const typeOf = (itemType: string): keyof CardBibliography["mentioned"] =>
  itemType === "book" || itemType === "bookSection" ? "kitap" : itemType === "journalArticle" || itemType === "magazineArticle" ? "makale" : itemType === "thesis" ? "tez" : "diger";

/** Şahsın kütüphanedeki eserleri ve başlığında adı geçenler. */
export function cardBibliography(p: PersonRecord, library: Iterable<LibraryWork>, limit = 50): CardBibliography {
  const out: CardBibliography = { authored: [], mentioned: { kitap: [], makale: [], tez: [], diger: [] } };
  // Başlıkta aramak için: en az iki sözcüklü ya da altı harften uzun adlar (kısa nisbe her yerde geçer).
  const keys = [...new Set(p.names.map((n) => nameTokens(n.value).join(" ")))].filter((k) => k.split(" ").length >= 2 || k.length >= 6);
  const match = matcher(p);
  for (const w of library) {
    let best: CardWork | null = null;
    for (const c of w.creators) {
      const m = match(c);
      if (!m) continue;
      const as = `${[c.family, c.given].filter(Boolean).join(", ")} · ${ROLE_LABEL[c.role] ?? c.role}`;
      const cand: CardWork = { work: w, certainty: m, as, role: AUTHOR_ROLES.has(c.role) ? "muellif" : "nesir" };
      // Müellif olarak eşleşme tahkik/tercüme eşleşmesinden, kuvvetli muhtemelden önce gelir.
      const rank = (x: CardWork) => (x.role === "muellif" ? 0 : 2) + (x.certainty === "kuvvetli" ? 0 : 1);
      if (!best || rank(cand) < rank(best)) best = cand;
    }
    if (best) {
      if (out.authored.length < limit) out.authored.push(best);
      continue;
    }
    if (!keys.length) continue;
    const t = ` ${nameTokens(w.title).join(" ")} `;
    if (keys.some((k) => t.includes(` ${k} `))) {
      const list = out.mentioned[typeOf(w.itemType)];
      if (list.length < limit) list.push(w);
    }
  }
  const byYear = (a: { year?: string }, b: { year?: string }) => (b.year ?? "").localeCompare(a.year ?? "");
  out.authored.sort((a, b) => (a.certainty === b.certainty ? byYear(a.work, b.work) : a.certainty === "kuvvetli" ? -1 : 1));
  for (const l of Object.values(out.mentioned)) l.sort(byYear);
  return out;
}

/** Öneri kimliği kitapların tam içeriğini izler. Başlık veya müellif değişirse yeniden sorulur. */
export function cardEditions(person: string, rows: readonly CardWork[]) {
  const books: CatalogBook[] = [];
  const byKey = new Map<string, CardWork>();
  for (const row of rows) {
    const w = row.work;
    if (row.role !== "muellif" || w.itemType !== "book" || byKey.has(w.key)) continue;
    const creators = w.creators.filter((c) => c.role === "author").map((c) => ({ ...c, role: "author" as const }));
    if (!creators.length) continue;
    books.push({ id: w.key, title: w.title, creators });
    byKey.set(w.key, row);
  }
  return editionGroups(books).filter((g) => !g.key.endsWith("|")).map(({ books }) => {
    const members = books.map((b) => byKey.get(b.id)!);
    const fingerprint = members.map(({ work: w }) => JSON.stringify([w.key, w.title, w.creators, w.year, w.edition, w.publisher])).sort();
    return { id: deriveId("eser", "kart-baski", JSON.stringify([person, fingerprint])), members };
  });
}

export function parseEditionChoices(raw: unknown): string[] {
  return Array.isArray(raw) ? [...new Set(raw.filter((v): v is string => typeof v === "string" && isId(v, "eser")))] : [];
}
