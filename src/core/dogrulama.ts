/**
 * Kaynak doğrulama (W3.06): kullanıcının elle yazdığı ya da dışarıdan aldığı bir künyenin Künye'nin
 * kataloglarındaki (kitap, makale, DİA, Şamile) adaylarla alan alan karşılaştırılması.
 *
 * Sonuç altı kategoriden biridir. Katalogda bulunamamak kaynağın uydurma olduğunu göstermez:
 * "Doğrulanamadı" yalnız "Künye'nin kataloglarında karşılığı yok" demektir. Düzeltmeler önerilir,
 * kullanıcı onaylamadan kayda yazılmaz (`applyCorrection`).
 *
 * Bu dosya Word'den ve ağdan bağımsızdır; adayları pencere toplar.
 */
import { foldKey, queryWords } from "./builtin.js";
import { type Creator, type Item, creatorLine, titleOf } from "./zotero.js";

export type Verdict = "dogrulanmis" | "muhtemel" | "celisen" | "baski-belirsiz" | "inceleme" | "dogrulanamadi";

export const VERDICT_LABEL: Record<Verdict, string> = {
  dogrulanmis: "Doğrulanmış",
  muhtemel: "Muhtemel eşleşme",
  celisen: "Bibliyografik bilgileri çelişkili",
  "baski-belirsiz": "Baskısı belirsiz",
  inceleme: "İnceleme gerekli",
  dogrulanamadi: "Doğrulanamadı",
};

/** A catalog record offered for comparison. */
export interface Candidate {
  readonly item: Item;
  /** Where it is from, for the user ("Künye kitap kataloğu, kayıt no. KTP…"). */
  readonly source: string;
  /** How the catalog verified it ("en az iki bağımsız kaynakta tutuyor"), when known. */
  readonly how?: string;
  /**
   * Fields the catalog's own sources disagree on, with every value given ("publisher" → ["A", "B"];
   * "creators" → ["Soyadı, Adı; …", …]). Such a field is never reported as verified.
   */
  readonly disputes?: Readonly<Record<string, readonly string[]>>;
}

/** "ihtilafli": the catalog's sources disagree on this field; the record's value is one of theirs or the field is left to the user. */
export type FieldState = "ayni" | "farkli" | "eksik-bende" | "eksik-katalogda" | "ihtilafli";

export interface FieldCheck {
  readonly field: string;
  readonly label: string;
  readonly mine: string;
  readonly catalog: string;
  readonly state: FieldState;
}

export interface Verification {
  readonly verdict: Verdict;
  /** The record compared with (none when nothing matched). */
  readonly candidate?: Candidate;
  /** How it was matched: "DOI", "ISBN", "başlık ve yazar", "başlık". */
  readonly matchedBy?: string;
  readonly fields: readonly FieldCheck[];
  /** Other editions of the same work (Baskısı belirsiz). */
  readonly editions: readonly Candidate[];
  readonly note: string;
}

const FIELDS: readonly [string, string][] = [
  ["title", "Başlık"],
  ["publicationTitle", "Dergi"],
  ["encyclopediaTitle", "Ansiklopedi"],
  ["publisher", "Yayınevi"],
  ["place", "Yer"],
  ["date", "Yıl"],
  ["edition", "Baskı"],
  ["volume", "Cilt"],
  ["issue", "Sayı"],
  ["pages", "Sayfa"],
  ["numberOfVolumes", "Cilt sayısı"],
  ["DOI", "DOI"],
  ["ISBN", "ISBN"],
];

/** Fields that tell editions of one book apart. */
const EDITION_FIELDS = ["publisher", "place", "date", "edition"] as const;

const fold = (s: string): string => foldKey(s ?? "").replace(/\s+/g, " ").trim();
const bareDoi = (d: string): string => d.trim().toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, "").replace(/^doi:\s*/, "");

/** ISBN-10 and ISBN-13 of one book compare equal ("975-..." = "978975..."). */
export function isbnKey(s: string): string[] {
  return (s ?? "").split(/[;,\s]+/).map((x) => x.replace(/[^0-9Xx]/g, "").toUpperCase()).filter((x) => x.length === 10 || x.length === 13).map((x) => (x.length === 13 ? x.slice(3, 12) : x.slice(0, 9)));
}

/** The years a date names: "1318/1900" → 1318 and 1900; "2004-05" → 2004. */
export function years(s: string): number[] {
  return [...(s ?? "").matchAll(/(?<!\d)(\d{3,4})(?!\d)/g)].map((m) => Number(m[1]));
}

/** Publisher names without the words that only say "publisher" ("Ensar Neşriyat" = "Ensar Yayınları"). */
function publisherKey(s: string): string {
  return fold(s)
    .replace(/\b(yayinlari|yayinevi|yayincilik|yayin|yay|nesriyat|nesriyati|kitabevi|matbaasi|basimevi|ltd|sti|as|inc|press|verlag|publishing|publishers|yayinlar)\b/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function pagesKey(s: string): string {
  return (s ?? "").replace(/[–—]/g, "-").replace(/\s+/g, "").replace(/^(ss?\.|pp?\.)/i, "");
}

const titleWords = (s: string): string[] => fold(s).split(" ").filter((w) => w.length > 1);

/** Share of the shorter title's words found in the other (0 … 1); a subtitle left out still matches well. */
export function titleSimilarity(a: string, b: string): number {
  const x = titleWords(a);
  const y = titleWords(b);
  if (!x.length || !y.length) return 0;
  const [short, long] = x.length <= y.length ? [x, new Set(y)] : [y, new Set(x)];
  return short.filter((w) => long.has(w)).length / short.length;
}

/** The title before its subtitle ("Ana başlık: alt başlık", "Ana başlık - alt başlık"). */
const mainTitle = (s: string): string => (s ?? "").split(/\s*[:;]\s+|\s+[-–—]\s+/)[0] ?? "";

/**
 * "exact": the same words, or one is the other without its subtitle; "subset": one title's words all
 * in the other (words added or left out); "similar": most of them; "": not the same title.
 */
export function titleMatch(a: string, b: string): "exact" | "subset" | "similar" | "" {
  const fa = fold(a);
  const fb = fold(b);
  if (!fa || !fb) return "";
  const ma = fold(mainTitle(a));
  const mb = fold(mainTitle(b));
  if (fa === fb || [...titleWords(a)].sort().join(" ") === [...titleWords(b)].sort().join(" ") || (ma && (ma === fb || ma === mb)) || (mb && mb === fa)) return "exact";
  const sim = titleSimilarity(a, b);
  return sim === 1 ? "subset" : sim >= 0.75 ? "similar" : "";
}

function surnames(cs: readonly Creator[]): string[] {
  return cs
    .filter((c) => c.creatorType === "author" || c.creatorType === "editor")
    .map((c) => fold(c.lastName ?? c.name ?? "").split(" ").filter((w) => w.length > 1).at(-1) ?? "")
    .filter(Boolean);
}

function sameAuthor(a: Item, b: Item): boolean | null {
  const x = surnames(a.creators);
  const y = new Set(surnames(b.creators));
  if (!x.length || !y.size) return null;
  return x.some((s) => y.has(s));
}

function compareField(field: string, mine: string, theirs: string): FieldState {
  const m = (mine ?? "").trim();
  const t = (theirs ?? "").trim();
  if (!m && !t) return "ayni";
  if (!m) return "eksik-bende";
  if (!t) return "eksik-katalogda";
  switch (field) {
    case "DOI":
      return bareDoi(m) === bareDoi(t) ? "ayni" : "farkli";
    case "ISBN": {
      const a = isbnKey(m);
      const b = new Set(isbnKey(t));
      return a.length && b.size ? (a.some((k) => b.has(k)) ? "ayni" : "farkli") : fold(m) === fold(t) ? "ayni" : "farkli";
    }
    case "date": {
      const a = years(m);
      const b = new Set(years(t));
      return a.length && b.size ? (a.some((y) => b.has(y)) ? "ayni" : "farkli") : "ayni";
    }
    case "publisher":
      return publisherKey(m) === publisherKey(t) || (publisherKey(m).length >= 4 && (publisherKey(t).includes(publisherKey(m)) || publisherKey(m).includes(publisherKey(t)))) ? "ayni" : "farkli";
    case "pages":
      return pagesKey(m) === pagesKey(t) ? "ayni" : "farkli";
    case "title":
      return titleMatch(m, t) === "exact" ? "ayni" : "farkli";
    default:
      return fold(m) === fold(t) ? "ayni" : "farkli";
  }
}

/** How strongly a candidate is the same work as the record (0: not at all). */
function score(mine: Item, c: Item): { score: number; by: string } {
  const doi = bareDoi(mine.fields.DOI ?? "");
  if (doi && bareDoi(c.fields.DOI ?? "") === doi) return { score: 100, by: "DOI" };
  const isbn = isbnKey(mine.fields.ISBN ?? "");
  if (isbn.length && isbnKey(c.fields.ISBN ?? "").some((k) => isbn.includes(k))) return { score: 95, by: "ISBN" };
  const t = titleMatch(titleOf(mine), titleOf(c));
  const author = sameAuthor(mine, c);
  if (author === false || !t) return { score: 0, by: "" };
  if (t === "exact" && author) return { score: 80, by: "başlık ve yazar" };
  if (t === "exact" && titleWords(titleOf(mine)).length >= 3) return { score: 60, by: "başlık" };
  if (author) return { score: t === "subset" ? 55 : 50, by: t === "subset" ? "başlığın bir kısmı ve yazar" : "benzer başlık ve yazar" };
  return { score: 0, by: "" };
}

function fieldChecks(mine: Item, cand: Candidate): FieldCheck[] {
  const c = cand.item;
  const disputes = cand.disputes ?? {};
  const out: FieldCheck[] = [];
  for (const [field, label] of FIELDS) {
    const m = mine.fields[field] ?? "";
    const t = c.fields[field] ?? "";
    const alt = disputes[field];
    if (!m && !t && !alt) continue;
    const state = compareField(field, m, t);
    // The catalog's sources disagree: a record that has one of their values (or the shown one) is not in conflict with "the catalog".
    if (alt?.length && m && (state === "ayni" || alt.some((v) => compareField(field, m, v) === "ayni"))) {
      out.push({ field, label, mine: m, catalog: alt.join(" / "), state: "ihtilafli" });
      continue;
    }
    out.push({ field, label, mine: m, catalog: alt?.length ? alt.join(" / ") : t, state });
  }
  const ma = creatorLine(mine);
  const ca = creatorLine(c);
  if (ma || ca) {
    const same = sameAuthor(mine, c);
    const alt = Object.entries(disputes).filter(([k]) => k.startsWith("creators")).flatMap(([, v]) => v);
    const state: FieldState = !ma ? "eksik-bende" : !ca ? "eksik-katalogda" : same === false ? "farkli" : alt.length ? "ihtilafli" : "ayni";
    out.unshift({ field: "creators", label: "Yazar", mine: ma, catalog: alt.length && state === "ihtilafli" ? alt.join(" / ") : ca, state });
  }
  return out;
}

const NOT_FOUND = "Künye'nin kataloglarında karşılığı bulunamadı. Bu, kaynağın yanlış ya da uydurma olduğunu göstermez: katalog her yayını kapsamaz. Künyeyi kitabın kendisinden ya da kütüphane kaydından doğrulayın.";

/**
 * Compares a record with the catalog records found for it. Candidates of another item type are
 * still compared (a book typed as an article), but never merged: the result only reports.
 */
export function verifyItem(mine: Item, candidates: readonly Candidate[]): Verification {
  const scored = candidates
    .filter((c) => c.item.key !== mine.key || c.source)
    .map((c) => ({ c, ...score(mine, c.item) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);
  const best = scored[0];
  if (!best) return { verdict: "dogrulanamadi", fields: [], editions: [], note: NOT_FOUND };
  // Editions: the same work (title and author) in other prints.
  const sameWork = scored.filter((x) => x.score >= 60 && x.by !== "DOI" && x.by !== "ISBN");
  const editions = best.by === "DOI" || best.by === "ISBN" ? [] : distinctEditions(sameWork.map((x) => x.c));
  const fields = fieldChecks(mine, best.c);
  const conflicts = fields.filter((f) => f.state === "farkli");
  if (editions.length > 1) {
    // Which print the record means: the one whose edition fields all agree, if exactly one.
    const fitting = editions.filter((e) => EDITION_FIELDS.every((f) => compareField(f, mine.fields[f] ?? "", e.item.fields[f] ?? "") !== "farkli"));
    const told = EDITION_FIELDS.filter((f) => (mine.fields[f] ?? "").trim()).length;
    if (fitting.length !== 1 || told < 2) {
      return {
        verdict: "baski-belirsiz",
        candidate: fitting[0] ?? best.c,
        matchedBy: best.by,
        fields: fieldChecks(mine, fitting[0] ?? best.c),
        editions,
        note: `Bu eserin katalogda ${editions.length} baskısı var; kayıttaki ${told ? "bilgiler birini ayırt etmeye yetmiyor" : "yayınevi, yer ve yıl boş"}. Kullandığınız baskıyı seçin.`,
      };
    }
    const chosen = fitting[0]!;
    const f2 = fieldChecks(mine, chosen);
    const c2 = f2.filter((f) => f.state === "farkli");
    return finish(chosen, best.by, f2, c2, editions, best.score);
  }
  return finish(best.c, best.by, fields, conflicts, editions, best.score);
}

/** Ayrılan ama karşılaştırılmayan alanların adı (atıfa girmez). */
const UNCOMPARED_LABEL: Record<string, string> = { numPages: "sayfa sayısı", language: "dil", series: "seri", seriesNumber: "seri no.", abstractNote: "özet" };

/**
 * Katalogdaki kaynakların ayrıldığı ama karşılaştırılmayan alanlar (sayfa sayısı …): sonuç
 * "Doğrulanmış" olsa da notta açıkça yazılır (KI-161).
 */
function uncomparedDisputes(c: Candidate): string {
  const compared = new Set(FIELDS.map(([f]) => f));
  const rest = Object.entries(c.disputes ?? {}).filter(([k, v]) => !compared.has(k) && !k.startsWith("creators") && v.length > 1);
  if (!rest.length) return "";
  return ` Katalogdaki kaynaklar karşılaştırılmayan ${rest.length > 1 ? "şu alanlarda" : "şu alanda"} ayrılıyor: ${rest.map(([k, v]) => `${UNCOMPARED_LABEL[k] ?? k} (${v.join(" / ")})`).join("; ")}; bu alan atıfa girmez, gerekirse yayının kendisinden denetleyin.`;
}

function finish(c: Candidate, by: string, fields: FieldCheck[], all: FieldCheck[], editions: Candidate[], strength: number): Verification {
  const v = judge(c, by, fields, all, editions, strength);
  const extra = uncomparedDisputes(c);
  return extra ? { ...v, note: v.note + extra } : v;
}

function judge(c: Candidate, by: string, fields: FieldCheck[], all: FieldCheck[], editions: Candidate[], strength: number): Verification {
  const strong = strength >= 80;
  // Matched by its title: a title not quite the catalog's is why the match is weak, not a further conflict.
  const conflicts = by === "DOI" || by === "ISBN" ? all : all.filter((f) => f.field !== "title");
  const disputed = fields.filter((f) => f.state === "ihtilafli");
  if (strong && !conflicts.length && disputed.length) {
    return { verdict: "muhtemel", candidate: c, matchedBy: by, fields, editions, note: `Aynı yayın (${by}), ama katalogdaki kaynaklar şu alanlarda ayrılıyor: ${disputed.map((f) => f.label).join(", ")}. Kayıttaki değer kaynaklardan biriyle tutuyor; hangisinin doğru olduğunu yayının kendisinden denetleyin.` };
  }
  if (strong && !conflicts.length) {
    const missing = fields.filter((f) => f.state === "eksik-bende").length;
    return { verdict: "dogrulanmis", candidate: c, matchedBy: by, fields, editions, note: `Katalog kaydıyla tutuyor (${by}).${missing ? ` Kayıtta eksik ${missing} alan katalogdan tamamlanabilir.` : ""}` };
  }
  if (strong) return { verdict: "celisen", candidate: c, matchedBy: by, fields, editions, note: `Aynı yayın (${by}); şu alanlar katalogdakinden farklı: ${conflicts.map((f) => f.label).join(", ")}. Hangisinin doğru olduğunu yayının kendisinden denetleyin.` };
  if (!conflicts.length) return { verdict: "muhtemel", candidate: c, matchedBy: by, fields, editions, note: `Muhtemelen aynı yayın (${by}); kesin eşleşme için yazar, yıl ya da kimlik numarası (ISBN, DOI) eksik.` };
  return { verdict: "inceleme", candidate: c, matchedBy: by, fields, editions, note: `Benzer bir kayıt bulundu (${by}) ama ${conflicts.map((f) => f.label).join(", ")} farklı: aynı yayın olmayabilir. İnceleyin.` };
}

/** One candidate per print (publisher, place, year, edition). */
function distinctEditions(cs: readonly Candidate[]): Candidate[] {
  const seen = new Map<string, Candidate>();
  for (const c of cs) {
    const k = [publisherKey(c.item.fields.publisher ?? ""), fold(c.item.fields.place ?? ""), years(c.item.fields.date ?? "").join("/"), fold(c.item.fields.edition ?? "")].join("|");
    if (!seen.has(k)) seen.set(k, c);
  }
  return [...seen.values()];
}

/** The catalog's value for one field, written into the record (only when the user asks). */
export function applyCorrection(item: Item, check: FieldCheck, from: Item): Item {
  if (check.field === "creators") return check.state === "eksik-bende" ? { ...item, creators: from.creators.map((c) => ({ ...c })) } : item;
  return { ...item, fields: { ...item.fields, [check.field]: check.catalog } };
}

/** Search words for finding a record's candidates: the title's leading words and the first author's surname. */
export function candidateQuery(item: Item): string {
  const t = queryWords(titleOf(item)).filter((w) => w.length >= 3).slice(0, 5);
  const a = surnames(item.creators)[0];
  return [...t, ...(a && a.length >= 3 ? [a] : [])].join(" ");
}
