/** Salt okunur şahıs kartı aktarımı. Ad benzerliği nispet sayılmaz. */
import { isId } from "./kimlik.js";
import { CERTAINTIES, type Certainty } from "./kaynak.js";

export interface CardLink {
  key: string;
  title: string;
  catalog?: string;
}
export interface Attribution {
  person: string;
  work: string;
  title: string;
  certainty: Certainty;
  sources: string[];
  editions: CardLink[];
}
export interface Slip {
  item: CardLink;
  persons: string[];
  quote: string;
  comment?: string;
  volume?: string;
  page?: string;
}
export interface CardData {
  format: "kunye-sahis-karti";
  version: 1;
  claims: Attribution[];
  slips: Slip[];
}

export const MAX_CARD_BYTES = 8_000_000;
const text = (s: unknown): s is string => typeof s === "string" && !!s.trim();
const person = (v: unknown) => text(v) && isId(v, "sahis");
const link = (v: CardLink) => v && text(v.key) && text(v.title) && (v.catalog === undefined || text(v.catalog));

/** Dosya bir kez okunur. Hatalı dosya önceki oturum verisinin üstüne yazılmaz. */
export function parseCardData(raw: string): CardData {
  const data = JSON.parse(raw) as CardData;
  if (data?.format !== "kunye-sahis-karti" || data.version !== 1 ||
      !Array.isArray(data.claims) || !Array.isArray(data.slips) ||
      !data.claims.every((c) => c && person(c.person) && text(c.work) && isId(c.work, "eser") &&
        text(c.title) && CERTAINTIES.includes(c.certainty) && Array.isArray(c.sources) &&
        c.sources.length && c.sources.every(text) && Array.isArray(c.editions) && c.editions.every(link)) ||
      !data.slips.every((s) => s && link(s.item) && text(s.quote) && Array.isArray(s.persons) &&
        s.persons.every(person) && [s.volume, s.page, s.comment].every((v) => v === undefined || typeof v === "string"))) {
    throw new Error("Şahıs kartı dosyası geçersiz.");
  }
  return data;
}

/** Yerel anahtarlar başka kütüphanelerde çakışabilir. Katalog numarası varsa o önceliklidir. */
export function linkKey(item: CardLink): string {
  return item.catalog ? "k:" + item.catalog : JSON.stringify([item.key, item.title]);
}

/** Kart açıldığında yalnız ilgili kimlikleri ara. Dosyanın tamamı seçimde bir kez dizinlenir. */
export function indexCardData(data: CardData) {
  const claims = new Map<string, Attribution[]>(), byPerson = new Map<string, Slip[]>(), byBook = new Map<string, Slip[]>();
  const assigned = new Map<string, Set<string>>();
  function add<T>(map: Map<string, T[]>, key: string, value: T) {
    const rows = map.get(key);
    if (rows) rows.push(value);
    else map.set(key, [value]);
  }
  for (const c of data.claims) {
    add(claims, c.person, c);
    for (const book of c.editions) {
      const k = linkKey(book);
      const persons = assigned.get(k) ?? new Set<string>();
      persons.add(c.person);
      assigned.set(k, persons);
    }
  }
  for (const s of data.slips) {
    for (const id of s.persons) add(byPerson, id, s);
    if (!s.persons.length) add(byBook, linkKey(s.item), s);
  }
  return (ids: string[], library: CardLink[]) => {
    const own = ids.flatMap((id) => claims.get(id) ?? []);
    const related = new Set(own.flatMap((c) => c.editions.map(linkKey)));
    for (const item of library) {
      const key = linkKey(item);
      if (!assigned.has(key)) related.add(key);
    }
    const slips = new Set(ids.flatMap((id) => byPerson.get(id) ?? []));
    for (const key of related) for (const s of byBook.get(key) ?? []) slips.add(s);
    return { own, related: (item: CardLink) => related.has(linkKey(item)), slips: [...slips] };
  };
}
