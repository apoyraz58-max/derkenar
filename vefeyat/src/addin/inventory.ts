/**
 * Şahıs dökümü: every person mention in the main text and footnotes, with its
 * catalog match, the date written after it and a status. Word-independent;
 * word.ts supplies the paragraph texts. Follows VBA 0.3.41 `VfjPrepare` and
 * `VfjRefreshItem`.
 */
import {
  type Catalog,
  type Match,
  type NameHit,
  NameIndex,
  type Person,
  alreadyHasDate,
  bibliographyFlags,
  summaryFlags,
  headingLike,
  isChapterHeading,
  fieldsOf,
  sentenceAround,
  sharedFields,
  calendarsAgree,
  checkWrittenDate,
  type DateCheck,
  isAdjectiveUse,
  isTitleLike,
  words,
  lowerCaseWords,
  citationSpans,
  collapseLetters,
  containsSpan,
  findMatches,
  findUnknownPeople,
  isValidDate,
  isSentenceInitial,
  spellingVariants,
  surnameAliases,
  EPITHET_KEYS,
  nameKey,
  nameQuery,
  naturalOrder,
  normalize,
  personKey,
  safeCandidate,
  sourceName,
  startsWithDate,
  textName,
} from "../core/index.js";
import { type Confirmations, confirmedPerson, exclusionKey, mentionKey } from "./logic.js";
import { COMMON_WORDS } from "../core/common-words.js";

/** Segment.order of an endnote: ENDNOTE_BASE + its number in the paragraph (footnotes are 1, 2 …). */
export const ENDNOTE_BASE = 1000;

/** "Metin", "Dipnot" or "Sonnot" for a segment. */
export function placeOf(segment: Pick<Segment, "part" | "order"> | undefined): "Metin" | "Dipnot" | "Sonnot" {
  if (!segment || segment.part === "main") return "Metin";
  return segment.order > ENDNOTE_BASE ? "Sonnot" : "Dipnot";
}

/** A paragraph of the main text or of a footnote, in reading order. */
export interface Segment {
  readonly part: "main" | "note";
  /** Main-text paragraph index (for a footnote: the paragraph holding its reference). */
  readonly anchor: number;
  /** Position inside the anchor: 0 for the main paragraph, 1.. for its footnotes. */
  readonly order: number;
  readonly text: string;
  /** Word style of a main-text paragraph (for chapter headings). */
  readonly style?: string;
  /** Spans [start, end) of Künye citations (DERKENAR: content controls) in `text`. */
  readonly citations?: ReadonlyArray<readonly [number, number]>;
}

/**
 * Where Künye's citations stand in a segment: every occurrence of a line of a
 * citation's text (a citation, bibliography or abbreviation list control may run
 * over several paragraphs). Lines shorter than three characters are left out.
 */
export function kunyeSpans(text: string, pieces: Iterable<string>): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const piece of pieces) {
    if (piece.length < 3) continue;
    for (let at = text.indexOf(piece); at >= 0; at = text.indexOf(piece, at + 1)) out.push([at, at + piece.length]);
  }
  return out.sort((a, b) => a[0] - b[0]);
}

/** The lines of Künye control texts, as kunyeSpans looks for them. */
export function kunyeLines(texts: Iterable<string>): Set<string> {
  const out = new Set<string>();
  for (const text of texts) for (const line of text.split(/[\r\n\v\f]+/)) if (line.trim().length >= 3) out.add(line.trim());
  return out;
}

/** Whether [start, end) of a segment stands in a Künye citation. */
export const inCitation = (segment: Segment, start: number, end: number): boolean =>
  Boolean(segment.citations?.some(([s, e]) => start < e && s < end));

export type Status = "match" | "spelling" | "near" | "choose" | "unknown";

export interface InventoryRow {
  readonly id: number;
  readonly segment: number;
  readonly part: "main" | "note";
  /** 0-based offset in the segment text. */
  readonly start: number;
  readonly length: number;
  /** Literal text, including a Turkish ending. */
  readonly text: string;
  readonly candidates: readonly Person[];
  /** Set when the identity is certain (single strong match). */
  readonly person: Person | null;
  /** Date already written right after the name, or "". */
  readonly date: string;
  readonly status: Status;
  /** First certain mention of this person in its part (main text, or footnotes and endnotes), in reading order. */
  readonly first: boolean;
  /** In a title or heading line, or left out as a summary: never a first mention. */
  readonly heading?: boolean;
  /** Inside a Künye citation: counted, but never a first mention, and no date or spelling is offered there. */
  readonly citation?: boolean;
  /** Chapter number (0 before the first chapter heading). */
  readonly chapter: number;
  /** First certain mention of this person in its part within its chapter ("Her bölümde ilk kullanım"). */
  readonly firstInChapter: boolean;
  /** Identity taken from a confirmation saved in the document. */
  readonly confirmed: boolean;
  /**
   * How the identity was settled: the catalog alone, the user's confirmation,
   * the death date written after the name, or another certain mention of one
   * of the candidates in the document.
   */
  readonly resolved: "catalog" | "confirmed" | "date" | "context" | "topic" | null;
  /** For "topic": the shared field(s), e.g. "tefsir". */
  readonly topic?: string;
  /** The date written after the name against the catalog: "different", "inconsistent" (hijri vs Gregorian) or "ok". */
  readonly dateCheck: DateCheck;
}

const LINK_WORDS = new Set(["b", "bin", "bint", "ibn", "ibni", "el", "er", "es", "et", "ez", "en", "ed", "es", "ebu", "ebul", "ebi"]);

/** Every name word written ("Ebû Hâmid el-Gazzâlî") occurs in one of the person's names. */
const ownWords = new WeakMap<Person, Set<string>>();

function wordsContained(person: Person, literal: string): boolean {
  if (!/\s/.test(literal.trim())) return false;
  let own = ownWords.get(person);
  if (!own) {
    own = new Set([person.shortName, person.fullName, person.originalName].flatMap((name) => normalize(name).split(" ")).filter(Boolean));
    ownWords.set(person, own);
  }
  const written = normalize(nameQuery(literal)).split(" ").filter((w) => w && !LINK_WORDS.has(w));
  return written.length >= 2 && written.every((w) => own.has(w));
}

/** Date text right after a name: "(ö. 505/1111)" etc., or "". */
export function followingDate(after: string): string {
  const trimmed = after.replace(/^[  ]+/, "");
  if (!startsWithDate(trimmed)) return "";
  const closing = trimmed.indexOf(")");
  return closing > 0 && closing < 80 ? trimmed.slice(0, closing + 1) : "";
}

/** Whether the selected spelling already is the catalog spelling (`VfjSpellingMatches`). */
export function spellingMatches(person: Person, literal: string): boolean {
  const bare = nameQuery(literal);
  if ([person.shortName, person.fullName, person.originalName].some((name) => name === bare || textName(name) === bare)) return true;
  if (sourceName(person, bare) === bare) return true;
  // A usual short form built from the person's own name words: "Ebû Hâmid el-Gazzâlî".
  return wordsContained(person, literal);
}

/**
 * Person mentions of one paragraph. Main text: strict matches with context
 * rules. Footnotes (VBA test harness `FootnotePeople`): citation islands are
 * computed from all catalog spellings and strict matches inside them dropped.
 */
export function notePeopleOrMatches(segment: Pick<Segment, "part" | "text">, index: NameIndex): Match[] {
  // Citation islands ("Gazzâlî, el-Mustasfâ, I, 45", "(Gazzâlî, 1993: 45)")
  // are left out in both parts; the rest of the paragraph or footnote is read.
  // In the main text only islands with a digit count: a paragraph without one has none to look for.
  const names = segment.part === "main" && !/\d/.test(segment.text) ? [] : findMatches(segment.text, index, false).map((h): NameHit => [h.start, h.length, h.text]);
  let spans = citationSpans(segment.text, names);
  if (segment.part === "main") {
    // Main text narrates more than it cites: only islands with a locator
    // (page, volume, year) count, and "Gazzâlî (1993: 45) vurgular" keeps
    // its subject.
    spans = spans.filter(([a, b]) => {
      const island = segment.text.slice(a, b);
      return /\d/.test(island) && !/^[^,(]+\(\s*\d{4}/.test(island);
    });
  }
  return findMatches(segment.text, index, true, segment.part !== "note").filter((hit) => !containsSpan(spans, hit.start, hit.length));
}

/** Fields of the mention's sentence; when it names none, of its paragraph. */
function mentionFields(text: string, start: number, length: number): Set<string> {
  const sentence = fieldsOf(sentenceAround(text, start, length));
  return sentence.size > 0 ? sentence : fieldsOf(text);
}

interface Draft {
  segment: number;
  part: "main" | "note";
  start: number;
  length: number;
  text: string;
  candidates: readonly Person[];
  person: Person | null;
  resolved: "catalog" | "confirmed" | "date" | "context" | "topic" | null;
  after: string;
  /** Fields of the sentence around the mention (tefsir, tıp …). */
  fields: Set<string>;
  topic?: string;
  chapter: number;
  /** In a title or heading line: not a first mention (a heading takes no date). */
  heading: boolean;
  /** Inside a Künye citation. */
  citation: boolean;
}

/**
 * Letters of a name as Turkish spelling sees them: case, circumflexes, macrons,
 * dots below and ayn/hamza marks go; ı/i, ş/s, ç/c, ğ/g, ö/o, ü/u stay apart.
 */
function letters(value: string): string {
  return nameQuery(value)
    .toLocaleLowerCase("tr")
    .normalize("NFD")
    .replace(/[\u0302\u0304\u0301\u0300\u0323\u0331]/g, "")
    .replace(/[‘’'ʿʾ`\s-]/g, "")
    .normalize("NFC");
}

/**
 * A one-word mention that is not certain on its own, though the catalog has a
 * single bearer: another Turkish letter than the catalog's ("Halı" for Hâlî,
 * "Kanı" for Kânî), or an ordinary word at the start of a sentence ("Bahar
 * bu konuda…"). A written date, a confirmation or a certain mention elsewhere
 * in the document still settles it.
 */
export function doubtfulWord(text: string, start: number, written: string, person: Person): boolean {
  const query = nameQuery(written).trim();
  if (/\s/.test(query)) return false;
  // "Peygamber", "Mevlânâ": an epithet of one person, not an ordinary word.
  if (EPITHET_KEYS.has(nameKey(query))) return false;
  // The person's one-word names: short name, other spellings ("Aristoteles"), a Western surname ("Durkheim").
  const own = [person.shortName, naturalOrder(person.shortName), ...spellingVariants(person.fullName), ...surnameAliases(person.shortName, person.source)].filter(
    (n) => n && !/\s/.test(textName(n).trim()),
  );
  if (own.length > 0 && !own.some((n) => letters(textName(n)) === letters(query))) return true;
  // A word written with circumflexes ("Şâfiî", "Bâkî") is a transcribed name, not the ordinary word.
  if (/[âîûÂÎÛāīūĀĪŪ]/u.test(query)) return false;
  return isSentenceInitial(text, start) && COMMON_WORDS.has(nameKey(query));
}

export function buildInventory(
  segments: readonly Segment[],
  catalog: Catalog,
  index = new NameIndex(catalog.people),
  confirmations: Confirmations = {},
  exclusions: readonly string[] = [],
  spellings: Readonly<Record<string, string>> = {},
): InventoryRow[] {
  const steps = inventorySteps(segments, catalog, index, confirmations, exclusions, spellings);
  let step = steps.next();
  while (!step.done) step = steps.next();
  return step.value;
}

/**
 * buildInventory for the pane: the same work, handed back to the browser
 * every few milliseconds so the window stays responsive on a long thesis,
 * with the number of paragraphs done for a progress bar.
 */
export async function buildInventoryAsync(
  segments: readonly Segment[],
  catalog: Catalog,
  index = new NameIndex(catalog.people),
  confirmations: Confirmations = {},
  exclusions: readonly string[] = [],
  spellings: Readonly<Record<string, string>> = {},
  progress: (done: number, total: number) => void = () => {},
): Promise<InventoryRow[]> {
  const steps = inventorySteps(segments, catalog, index, confirmations, exclusions, spellings);
  let pause = Date.now();
  let step = steps.next();
  while (!step.done) {
    if (Date.now() - pause > 40) {
      progress(step.value, segments.length);
      await new Promise((resolve) => setTimeout(resolve, 0));
      pause = Date.now();
    }
    step = steps.next();
  }
  return step.value;
}

function* inventorySteps(
  segments: readonly Segment[],
  catalog: Catalog,
  index: NameIndex,
  confirmations: Confirmations,
  exclusions: readonly string[],
  spellings: Readonly<Record<string, string>>,
): Generator<number, InventoryRow[]> {
  const excluded = new Set(exclusions);
  const ordered = segments
    .map((segment, i) => ({ segment, i }))
    .sort((a, b) => a.segment.anchor - b.segment.anchor || a.segment.order - b.segment.order);
  const rows: InventoryRow[] = [];
  const drafts: Draft[] = [];
  const seen = new Set<string>();
  const mains = ordered.filter((o) => o.segment.part === "main");
  const flags = bibliographyFlags(mains.map((o) => o.segment.text));
  const bibliography = new Set(mains.filter((_, k) => flags[k]).map((o) => o.segment.anchor));
  // Öz / Abstract: its names are not first mentions; the text's own are.
  const summary = summaryFlags(mains.map((o) => o.segment.text), mains.map((o) => o.segment.style ?? ""));
  mains.forEach((o, k) => {
    if (summary[k]) bibliography.add(o.segment.anchor);
  });
  const lowerWords = lowerCaseWords(segments.map((s) => s.text));
  let chapter = 0;
  let done = 0;
  for (const { segment, i } of ordered) {
    yield done++;
    if (segment.part === "main" && isChapterHeading(segment.text, segment.style)) chapter++;
    if (bibliography.has(segment.anchor)) continue;
    const known = notePeopleOrMatches(segment, index);
    const unknown = findUnknownPeople(segment.text, index).filter(
      (u) => !known.some((k) => u.start < k.start + k.length && k.start < u.start + u.length),
    );
    const hits = [...known, ...unknown].sort((a, b) => a.start - b.start);
    const title = segment.part === "main" && isTitleLike(segment.text);
    for (const hit of hits) {
      if (excluded.size > 0 && excluded.has(exclusionKey(hit.text))) continue;
      if (isAdjectiveUse(segment.text, hit.start, hit.length, hit.text, lowerWords)) continue;
      // In a heading every word is capitalised: a one-word match that the
      // document also writes in lower case is that word ("Hayatı ve Eserleri").
      if (title && !/\s/.test(nameQuery(hit.text).trim()) && lowerWords.has(words(nameQuery(hit.text)).trim())) continue;
      let candidates = hit.key ? index.rank(hit.key, nameQuery(hit.text)) : [];
      const after = segment.text.slice(hit.start + hit.length);
      let person: Person | null = null;
      let resolved: Draft["resolved"] = null;
      let start = hit.start;
      let literal = hit.text;
      // "F. er-Râzî": an initial before the name picks the bearer whose other name starts with it.
      const initial = /(^|[\s(])(\p{Lu})\.\s?$/u.exec(segment.text.slice(Math.max(0, hit.start - 4), hit.start));
      if (initial && candidates.length > 1) {
        const letter = normalize(initial[2] as string);
        const head = normalize(nameQuery(hit.text)).split(" ").filter((w) => !LINK_WORDS.has(w))[0] ?? "";
        // The word the initial stands for comes right before the written name: "Fahreddin er-Râzî".
        const fits = candidates.filter((c) =>
          [c.shortName, naturalOrder(c.shortName), c.fullName].some((name) => {
            // Words of a künye ("Ebü’l-Fazl") are not abbreviated to an initial.
            const raw = normalize(name).split(" ").filter(Boolean);
            const list = raw.filter((w, k) => !LINK_WORDS.has(w) && w !== "l" && !["ebu", "ebi", "ebul", "ummu", "l"].includes(raw[k - 1] ?? ""));
            const at = list.indexOf(head);
            return at > 0 && (list[at - 1] as string).startsWith(letter);
          }),
        );
        if (fits.length === 1) {
          const at = segment.text.lastIndexOf(initial[2] as string, hit.start);
          start = at;
          literal = segment.text.slice(at, hit.start + hit.length);
          candidates = fits;
          person = fits[0] as Person;
          resolved = "catalog";
        }
      }
      const safe = safeCandidate(candidates, hit.text);
      const only = safe ?? (candidates.length === 1 && wordsContained(candidates[0] as Person, hit.text) ? (candidates[0] as Person) : null);
      if (!person && only && !doubtfulWord(segment.text, hit.start, hit.text, only)) {
        person = only;
        resolved = "catalog";
      }
      if (!person) {
        const key = mentionKey(hit.text, segment.text.slice(0, hit.start), after);
        person = confirmedPerson(confirmations, key, candidates);
        if (person) resolved = "confirmed";
      }
      if (!person && candidates.length >= 1) {
        // "Râzî (ö. 313/925)": the date written after the name picks the bearer.
        const dated = candidates.filter((c) => isValidDate(c.deathDate) && alreadyHasDate(after, c.deathDate));
        if (dated.length === 1) {
          person = dated[0] as Person;
          resolved = "date";
        }
      }
      drafts.push({
        segment: i, part: segment.part, start, length: hit.start + hit.length - start, text: literal, candidates, person, resolved, after,
        fields: person || candidates.length < 2 ? new Set() : mentionFields(segment.text, hit.start, hit.length),
        chapter,
        heading: segment.part === "main" && headingLike(segment.text, segment.style ?? ""),
        citation: inCitation(segment, start, hit.start + hit.length),
      });
    }
  }
  // Document context: among a mention's candidates, the only one the document
  // names for certain elsewhere (full name, date or confirmation) is meant.
  const known = new Set(drafts.filter((d) => d.person).map((d) => personKey(d.person as Person)));
  const lastAt = new Map<string, number>(); // person key -> last draft index with that identity from the text itself
  drafts.forEach((draft, at) => {
    if (draft.person) {
      lastAt.set(personKey(draft.person), at);
      return;
    }
    if (draft.candidates.length === 0) return;
    const inDocument = draft.candidates.filter((c) => known.has(personKey(c)));
    if (inDocument.length === 1) {
      draft.person = inDocument[0] as Person;
      draft.resolved = "context";
    } else if (inDocument.length > 1) {
      // Several bearers in the document: the one named last before this
      // mention first, then the others; the choice stays with the user.
      const lastSeen = (c: Person) => lastAt.get(personKey(c)) ?? -1;
      inDocument.sort((a, b) => lastSeen(b) - lastSeen(a));
      // The sentence's subject decides between bearers the document names: "Râzî tefsirinde…".
      const scored = inDocument.map((c) => ({ c, shared: sharedFields(draft.fields, c.description) }));
      const best = Math.max(0, ...scored.map((s) => s.shared.length));
      const top = scored.filter((s) => s.shared.length === best);
      if (best > 0 && top.length === 1) {
        draft.person = (top[0] as { c: Person }).c;
        draft.resolved = "topic";
        draft.topic = (top[0] as { shared: string[] }).shared.join(", ");
        inDocument.sort((a, b) => (a === draft.person ? -1 : b === draft.person ? 1 : 0));
      }
      draft.candidates = [...inDocument, ...draft.candidates.filter((c) => !known.has(personKey(c)))];
    } else if (draft.fields.size > 0) {
      // No bearer named elsewhere: the subject only orders the candidates.
      const score = (c: Person) => sharedFields(draft.fields, c.description).length;
      draft.candidates = [...draft.candidates].sort((a, b) => score(b) - score(a));
    }
  });
  for (const draft of drafts) {
    const person = draft.person;
    let date = followingDate(draft.after);
    if (!date && person && alreadyHasDate(draft.after, person.deathDate)) date = person.deathDate;
    let status: Status;
    if (draft.candidates.length === 0) status = "unknown";
    else if (person) {
      const preferred = spellings[personKey(person)];
      const ok = preferred ? nameQuery(draft.text) === preferred : spellingMatches(person, draft.text);
      status = ok ? "match" : "spelling";
    } else if (draft.candidates.length === 1) status = "near";
    else status = "choose";
    let first = false;
    let firstInChapter = false;
    if (person && !draft.heading && !draft.citation) {
      // The main text and the notes each have their own first mention; a title or heading line
      // ("Gazzâlî'de Bilgi") is not one: the first mention in the text itself takes the date.
      const key = `${draft.part}|${personKey(person)}`;
      first = !seen.has(key);
      seen.add(key);
      const inChapter = `${draft.part}|${draft.chapter}|${personKey(person)}`;
      firstInChapter = !seen.has(inChapter);
      seen.add(inChapter);
    }
    rows.push({
      id: rows.length,
      segment: draft.segment,
      part: draft.part,
      start: draft.start,
      length: draft.length,
      text: draft.text,
      candidates: draft.candidates,
      person,
      date,
      status,
      first,
      heading: draft.heading,
      ...(draft.citation ? { citation: true } : {}),
      chapter: draft.chapter,
      firstInChapter,
      confirmed: draft.resolved === "confirmed",
      resolved: draft.resolved,
      ...(draft.topic ? { topic: draft.topic } : {}),
      dateCheck: person && date && isValidDate(person.deathDate) ? checkWrittenDate(date, person.deathDate) : date ? (calendarsAgree(date) ? "ok" : "inconsistent") : null,
    });
  }
  return rows;
}

export function hasDateIssue(row: Pick<InventoryRow, "dateCheck">): boolean {
  return row.dateCheck === "different" || row.dateCheck === "inconsistent";
}

/** First mention under the scope setting: per chapter with "Her bölümde ilk kullanım". */
export function isFirstUse(row: Pick<InventoryRow, "first" | "firstInChapter">, scope: string): boolean {
  return scope === "chapter" ? row.firstInChapter : row.first;
}

/** Catalog column text for a row. */
export function catalogLabel(row: InventoryRow): string {
  if (row.person) return textName(row.person.shortName);
  if (row.candidates.length === 1) return `${textName((row.candidates[0] as Person).shortName)} (?)`;
  if (row.candidates.length > 1) return `${row.candidates.length} aday; seçim gerekli`;
  return "Katalogda yok";
}

/** Status text for a row, with date hints as in the VBA inventory. */
export function statusLabel(row: InventoryRow, scope = "first"): string {
  const base: Record<Status, string> = {
    match: "Kaynak yazımıyla uyumlu",
    spelling: "Uyarı: kaynak yazımı farklı",
    near: "Yakın eşleşme; doğrulayın",
    choose: "Birden fazla şahıs eşleşiyor",
    unknown: "Katalogda yok",
  };
  let text = base[row.status];
  // Künye's citation stays as Künye wrote it: no date, no respelling, no date warning there.
  if (row.citation) return `${text} · Künye atıfında: tarih eklenmez, yazım değişmez`;
  if (row.confirmed) text += " · onaylı kimlik";
  if (row.dateCheck === "different" && row.person) text += ` · Uyarı: metindeki tarih katalogdan farklı (katalog: ${row.person.deathDate})`;
  if (row.dateCheck === "inconsistent") text += ` · Uyarı: yazılan hicrî ve milâdî yıl birbirini tutmuyor${row.person ? ` (katalog: ${row.person.deathDate})` : ""}`;
  if (row.person && row.date && (scope === "first" || scope === "chapter") && !isFirstUse(row, scope)) {
    text += scope === "chapter" ? " · Uyarı: fazla tarih (bölümdeki ilk geçiş başka yerde)" : " · Uyarı: fazla tarih (ilk geçiş başka yerde)";
  }
  if (row.resolved === "date") text += " · kimlik yazılı tarihten";
  if (row.resolved === "context") text += " · kimlik belgedeki diğer geçişlerden";
  if (row.resolved === "topic") text += ` · kimlik konudan (${row.topic}); doğrulayın`;
  if (row.person && !isValidDate(row.person.deathDate)) text += " · Kaynakta tarih yok";
  else if (row.person && isFirstUse(row, scope) && !row.date) text += scope === "chapter" ? " · Bölümdeki ilk geçişte tarih yok" : " · İlk geçişte tarih yok";
  return text;
}

export interface InventorySummary {
  readonly mentions: number;
  readonly people: number;
  readonly firstWithoutDate: number;
  readonly spelling: number;
  readonly uncertain: number;
  /** Written dates that differ from the catalog or whose two calendars disagree. */
  readonly dateIssues: number;
}

export function summarize(rows: readonly InventoryRow[], scope = "first"): InventorySummary {
  const people = new Set(rows.filter((r) => r.person).map((r) => personKey(r.person as Person)));
  return {
    mentions: rows.length,
    people: people.size,
    firstWithoutDate: rows.filter((r) => isFirstUse(r, scope) && !r.date && r.person && isValidDate(r.person.deathDate)).length,
    spelling: rows.filter((r) => r.status === "spelling").length,
    uncertain: rows.filter((r) => r.status === "near" || r.status === "choose").length,
    dateIssues: rows.filter((r) => hasDateIssue(r)).length,
  };
}

// ---- Şahıs dökümü süzgeci ----

export type InventoryFilter = "all" | "problems" | "verify" | "undated" | "spelling" | "dates" | "unknown";

export const FILTER_LABELS: Readonly<Record<InventoryFilter, string>> = {
  all: "Tümü",
  problems: "Sorunlular",
  verify: "Doğrulanacak",
  undated: "İlk geçişte tarih yok",
  spelling: "Yazım uyarısı",
  dates: "Tarih uyarısı",
  unknown: "Katalogda yok",
};

function undatedFirst(row: InventoryRow, scope: string): boolean {
  return isFirstUse(row, scope) && !row.date && row.person !== null && isValidDate(row.person.deathDate);
}

/** Whether a row belongs to a filter of the Şahıs dökümü. */
export function inFilter(row: InventoryRow, filter: InventoryFilter, scope = "first"): boolean {
  if (row.citation && filter !== "all" && filter !== "unknown") return false;
  switch (filter) {
    case "all":
      return true;
    case "verify":
      return row.status === "near" || row.status === "choose";
    case "undated":
      return undatedFirst(row, scope);
    case "spelling":
      return row.status === "spelling";
    case "dates":
      return hasDateIssue(row);
    case "unknown":
      return row.status === "unknown";
    case "problems":
      return row.status !== "match" || hasDateIssue(row) || undatedFirst(row, scope);
  }
}

/**
 * The rows a filter and a name search leave. The search ignores case,
 * circumflexes and Turkish letters and looks at the written name and the
 * catalog's short name ("gazali" finds "Gazzâlî'nin").
 */
export function filterRows(rows: readonly InventoryRow[], filter: InventoryFilter, query = "", scope = "first"): InventoryRow[] {
  const wanted = collapseLetters(normalize(query).split(" ").join(""));
  return rows.filter((row) => {
    if (!inFilter(row, filter, scope)) return false;
    if (!wanted) return true;
    const names = [row.text, row.person?.shortName ?? "", ...row.candidates.slice(0, 3).map((c) => c.shortName)];
    return names.some((n) => collapseLetters(normalize(n).split(" ").join("")).includes(wanted));
  });
}
