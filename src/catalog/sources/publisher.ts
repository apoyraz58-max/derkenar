/**
 * Publisher web sites (user approval, 4 December 2026): only künye fields are
 * kept — title, ISBN, names with roles, edition, year, place, pages, language.
 * Descriptions, prices and images are not stored. robots.txt is honoured by the
 * site list (product pages are allowed on every listed site) and requests are
 * at least two seconds apart.
 *
 * Two ways to read a site:
 * - "woo": the WooCommerce Store API (/wp-json/wc/store/v1/products), whose
 *   product description carries "Etiket : değer" pairs;
 * - "sitemap": product URLs from the site's sitemap, each page read for its
 *   schema.org Book/Product JSON-LD and its "Etiket: değer" künye block.
 */
import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import type { Attribution, Claim, RecordInput } from "../model.js";

export interface PublisherSite {
  /** Publisher name used when a page names none. */
  publisher: string;
  mode: "woo" | "sitemap" | "listing";
  /** Paged book list (listing mode): the page number is appended; product links match `urlFilter`. */
  listing?: string;
  /** Page-title suffix to drop ("… - Kitaplar | DERGAH YAYINLARI"). */
  titleSuffix?: RegExp;
  /** Product sitemaps (sitemap mode). */
  sitemaps?: string[];
  /** Author from the page HTML when no label names it (group 1), e.g. the <title> "Kitap / Yazar - Yayınevi". */
  authorPattern?: RegExp;
  /** Product URLs within a general sitemap. */
  urlFilter?: RegExp;
  /** JSON-LD datePublished is the printing year shown on the page ("Yayın yılı"), not a web posting date. */
  ldDate?: boolean;
  /** Keep the short description as a bibliographic statement (IRCICA: "Prepared by …; Istanbul: IRCICA, 2025"). */
  statement?: boolean;
  /** "Yayın Tarihi" is the first printing's date (Timaş): it dates the edition only when that is the first one. */
  firstDate?: boolean;
  /** "Editör" names the publisher's in-house editor (Timaş: 67 names across 4,000 books), not an editor of the work. */
  houseEditor?: boolean;
  /** Category names that name the imprint (Ankara Okulu also sells Araştırma, Otto, Elis and TISs). */
  imprints?: string[];
}

export const PUBLISHER_SITES: Record<string, PublisherSite> = {
  "www.ankaraokulu.com.tr": { publisher: "Ankara Okulu Yayınları", mode: "woo", imprints: ["Ankara Okulu Yayınları", "Araştırma Yayınları", "Otto Yayınları", "Elis Yayınları", "TISs Yayınları"] },
  "www.ircica.org": { publisher: "IRCICA", mode: "woo", statement: true },
  "www.beyanyayinlari.com": { publisher: "Beyan Yayınları", mode: "sitemap", sitemaps: ["https://www.beyanyayinlari.com/sitemap.xml"], urlFilter: /\/kitap\// },
  "www.nesilyayinlari.com": { publisher: "Nesil Yayınları", mode: "sitemap", sitemaps: ["https://www.nesilyayinlari.com/sitemap.xml"], authorPattern: /<title>[^<]*? \/ ([^<]+?) - Nesil Yayınları\s*<\/title>/,
    titleSuffix: /\s*(?:\/[^/]*)?-\s*Nesil Yayınları$/ },
  "www.dergah.com.tr": { publisher: "Dergâh Yayınları", mode: "listing", listing: "https://www.dergah.com.tr/kitaplar?page=", urlFilter: /^https:\/\/www\.dergah\.com\.tr\/kitaplar\/[a-z0-9-]+$/,
    titleSuffix: /\s*-\s*Kitaplar\s*\|\s*DERGAH YAYINLARI$/i, authorPattern: /<div class="title">[^<]*<span>([^<]+)<\/span>/ },
  "www.kuramer.org": { publisher: "KURAMER", mode: "sitemap", sitemaps: ["https://www.kuramer.org/sitemap.xml"], urlFilter: /\/yayinlar\/kitaplar\/./, ldDate: true },
  "www.ensarnesriyat.com.tr": { publisher: "Ensar Neşriyat", mode: "listing", listing: "https://www.ensarnesriyat.com.tr/uretici/ensar-nesriyat?page=",
    urlFilter: /^https:\/\/www\.ensarnesriyat\.com\.tr\/urun\/[a-z0-9-]+$/, authorPattern: /<title>[^<]*? - ([^<\-]+?) - \d{13} - /, titleSuffix: /\s+-\s+[^-]+?\s+-\s+\d{13}\s+-\s+KİTAP\s*\|.*$/ },
  "www.klasikyayinlari.com": { publisher: "Klasik Yayınları", mode: "listing", listing: "https://www.klasikyayinlari.com/Kitaplar?tab=0&PageSize=20&page=",
    urlFilter: /^https:\/\/www\.klasikyayinlari\.com\/Kitap\/\d+\/[^/?#]+$/, titleSuffix: /\s*-\s*Klasik Yayınları$/ },
  "timas.com.tr": { publisher: "Timaş Yayınları", mode: "sitemap", sitemaps: ["https://timas.com.tr/xml/sitemap/product.xml"], firstDate: true, houseEditor: true },
  "erkamyayinlari.com": { publisher: "Erkam Yayınları", mode: "sitemap", sitemaps: ["https://erkamyayinlari.com/sitemap/products/0.xml", "https://erkamyayinlari.com/sitemap/products/1.xml"] },
  "www.ketebe.com": { publisher: "Ketebe Yayınları", mode: "sitemap", sitemaps: ["https://www.ketebe.com/xml/sitemap/product.xml"] },
};

export interface PublisherCard {
  v: 1; site: string; url: string; fetched: string;
  name?: string; labels: Record<string, string>; ld?: Record<string, unknown>; categories?: string[]; statement?: string;
}

// Labels of a Turkish künye block; a value runs to the next label.
const LABELS = ["Ürün No", "ISBN", "Barkod", "Baskı Sayısı", "Baskı", "Basım Yeri ve Yılı", "Basım Yeri", "Basım Yılı", "Basım Tarihi", "İlk Basım Tarihi",
  "Yayın Tarihi", "Yayın Yılı", "İlk Baskı Tarihi", "Baskı Tarihi", "Kağıt Kalite", "Kağıt Türü", "Kağıt Cinsi", "Cilt Tipi", "Kapak Türü", "Kağıt Tipi", "Sayfa Adedi", "Sayfa Sayısı", "Boyut", "Ebat", "Eser Dili", "Orijinal Dili", "Dili", "Dil",
  "Yazar", "Yazarı", "Yazarlar", "Çevirmen", "Mütercim", "Tercüme", "Hazırlayan", "Editör", "Derleyen", "Tahkik", "Muhakkik", "Sadeleştiren", "Şerh", "Resimleyen",
  "Yayınevi", "Türü", "Yayın No", "Kategori", "Seri", "Dizi", "Orijinal Adı", "Özgün Adı", "Stok Kodu", "Sayfa", "Kitaplık", "Dizi Editörleri", "Dizi Editörü", "Etiket & Anahtar Kelime", "Tüm Kitap Bilgileri",
  // Not kept; they only end the value before them.
  "G. Yayın Yönetmeni", "Genel Yayın Yönetmeni", "Yayın Yönetmeni", "Kapak Tasarımı", "Kapak Tasarım", "Sayfa Düzeni", "Boyut Bilgisi", "Kapak Bilgisi", "Cilt Bilgisi", "Kağıt Bilgisi", "Set Bilgisi", "Teması", "Tema", "Yaş Aralığı", "Yaş Grubu",
  "Kitap Boyutları", "Seri Adı", "Kapak", "Kağıt", "Ölçü", "Fiyatı", "Fiyat"];
const STOP = /(?:%\d+\s*indirim|\d+[.,]\d+\s*TL\b|Sepete Ekle|Kargo|Taksit|Favori|Paylaş|Devamı|Sosyal Medya|Online Satış|İletişim Adresi|Yayın Grubu|Yorumlar\s*\(|Yorum yaz|Yazarın Diğer|₺\s*\d|Nereden alabilirim)/iu;

/** "Etiket : değer" pairs of a flat künye text; the first occurrence of a label wins. */
export function labelPairs(text: string): Record<string, string> {
  const flat = text.replace(/\s+/g, " ");
  const pattern = new RegExp(`(?<![\\p{L}])(${LABELS.map(l => l.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})\\s*:\\s*`, "gu");
  const hits = [...flat.matchAll(pattern)];
  const out: Record<string, string> = {};
  hits.forEach((m, i) => {
    const end = hits[i + 1]?.index ?? flat.length;
    let value = flat.slice(m.index! + m[0].length, end);
    const stop = STOP.exec(value);
    if (stop) value = value.slice(0, stop.index);
    value = value.trim().replace(/[;,]$/, "").slice(0, 200);
    if (value && !(m[1]! in out)) out[m[1]!] = value;
  });
  return out;
}

const decode = (s: string) => s.replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
  .replace(/&#x([0-9a-f]+);/gi, (_, n: string) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&(amp|quot|apos|lt|gt|nbsp);/g, (_, e: string) => ({ amp: "&", quot: "\"", apos: "'", lt: "<", gt: ">", nbsp: " " } as Record<string, string>)[e]!);
const text = (html: string) => decode(html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/(?:p|div|li|tr)>/gi, "\n").replace(/<[^>]+>/g, " "));

const BOOK_KEYS = ["name", "author", "isbn", "gtin13", "datePublished", "publisher", "numberOfPages", "inLanguage", "bookEdition", "translator", "editor"];
/** The künye subset of a page's schema.org Book/Product JSON-LD. */
export function bookLd(html: string): Record<string, unknown> | undefined {
  for (const m of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g)) {
    let data: unknown;
    try { data = JSON.parse(m[1]!); } catch { continue; }
    for (const node of [data, ...((data as { "@graph"?: unknown[] })?.["@graph"] ?? [])].flat()) {
      const type = (node as { "@type"?: string | string[] })?.["@type"];
      if (![type].flat().some(t => t === "Book" || t === "Product")) continue;
      return Object.fromEntries(BOOK_KEYS.filter(k => (node as Record<string, unknown>)[k] !== undefined).map(k => [k, (node as Record<string, unknown>)[k]]));
    }
  }
  return undefined;
}

/** A product page reduced to its künye fields. */
export function pageCard(site: string, url: string, html: string, fetched = new Date().toISOString().slice(0, 10)): PublisherCard {
  const body = html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ");
  const ld = bookLd(html);
  const title = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(body)?.[1] ?? /<meta[^>]+(?:property|name)=["']og:title["'][^>]+content=["']([^"']+)["']/i.exec(html)?.[1] ??
    (PUBLISHER_SITES[site]?.titleSuffix ? /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] : undefined);
  const labels = labelPairs(text(body));
  // Ticimax storefronts (Erkam) keep the künye as product features in embedded JSON: {"tanim":"268",…,"ozellikTanim":"Sayfa Sayısı"}.
  const TICIMAX: Record<string, string> = { "Yazar": "Yazar", "Çevirmen": "Çevirmen", "Hazırlayan": "Hazırlayan", "Editör": "Editör", "Sayfa Sayısı": "Sayfa Sayısı",
    "ISBN No": "ISBN", "ISBN": "ISBN", "Baskı Tarihi": "Baskı Tarihi", "Basım Yılı": "Basım Yılı", "Baskı": "Baskı", "Yayın No": "Yayın No", "Marka": "Yayınevi", "Dil": "Dil" };
  for (const m of html.matchAll(/"tanim":"([^"]*)","kod":"[^"]*","sira":\d+,"ozellikID":\d+,"pid":\d+,"resim":[^,]*,"resimYolu":[^,]*,"renkKodu":[^,]*,"ozellikTanim":"([^"]*)"/g)) {
    const label = TICIMAX[m[2]!];
    if (label && m[1]!.trim() && !(label in labels)) labels[label] = decode(m[1]!).trim();
  }
  // Some sites name the author only as a link beside the title (<a class="writer">).
  const writers = [...body.matchAll(/<a[^>]+class=["'](?:writer|author)["'][^>]*>([\s\S]*?)<\/a>/gi)].map(m => text(m[1]!).trim()).filter(Boolean);
  if (!labels.Yazar && writers.length) labels.Yazar = [...new Set(writers)].join(", ");
  const config = PUBLISHER_SITES[site];
  const fromPage = config?.authorPattern?.exec(html)?.[1];
  if (!labels.Yazar && fromPage && text(fromPage).trim()) labels.Yazar = text(fromPage).trim();
  let name = title ? text(title).trim().replace(config?.titleSuffix ?? /$^/, "").trim() : undefined;
  // "Alimlerimiz - 1 - Y. Selman Tan": a product name that ends with the author named in the künye.
  if (name && labels.Yazar && name.endsWith(` - ${labels.Yazar}`)) name = name.slice(0, -(` - ${labels.Yazar}`).length).trim();
  return { v: 1, site, url, fetched, name, labels, ...ld ? { ld } : {} };
}

type WooProduct = { name: string; permalink: string; description?: string; short_description?: string; categories?: { name: string }[] };
/** A Store API product reduced to its künye fields. */
export function wooCard(site: string, product: WooProduct, config: PublisherSite, fetched = new Date().toISOString().slice(0, 10)): PublisherCard {
  const statement = config.statement ? text(product.short_description ?? "").split("\n").map(s => s.trim()).filter(Boolean).join(" / ") : undefined;
  return { v: 1, site, url: product.permalink, fetched, name: decode(product.name), labels: labelPairs(text(product.description ?? "")),
    categories: product.categories?.map(c => decode(c.name)), ...statement ? { statement } : {} };
}

type Fetch = typeof fetch;
const HEADERS = { "User-Agent": "Derkenar-Catalog/0.1 (bibliyografik kunye; kullanici onayli)" };
const pause = (ms: number) => new Promise(r => setTimeout(r, ms));

/** Collects a listed site into a JSONL file, resuming after the URLs it already holds. */
export async function collectPublisher(site: string, file: string, options: { limit?: number; delayMs?: number } = {}, fetchFn: Fetch = fetch) {
  const config = PUBLISHER_SITES[site];
  if (!config) throw new Error(`Onaylı yayınevi sitesi değil: ${site}`);
  const delay = Math.max(options.delayMs ?? 2000, 2000);
  const have = new Set<string>();
  if (existsSync(file)) for (const line of readFileSync(file, "utf8").split("\n")) if (line) have.add((JSON.parse(line) as PublisherCard).url);
  const get = async (url: string) => {
    const response = await fetchFn(url, { headers: HEADERS, signal: AbortSignal.timeout(60_000) });
    if (!response.ok) { await response.body?.cancel(); throw new Error(`${url}: HTTP ${response.status}`); }
    return response;
  };
  let written = 0;
  const limit = options.limit ?? Number.MAX_SAFE_INTEGER;
  if (config.mode === "woo") {
    for (let page = 1; written < limit; page++) {
      const response = await get(`https://${site}/wp-json/wc/store/v1/products?per_page=100&page=${page}`);
      const products = await response.json() as WooProduct[];
      for (const p of products) if (!have.has(p.permalink) && written < limit) { appendFileSync(file, JSON.stringify(wooCard(site, p, config)) + "\n"); have.add(p.permalink); written++; }
      if (page >= Number(response.headers.get("x-wp-totalpages") ?? page) || !products.length) break;
      await pause(delay);
    }
    return { site, written, total: have.size };
  }
  const urls: string[] = [];
  if (config.listing) {
    for (let page = 1, last = 1; page <= last; page++) {
      const html = await (await get(config.listing + page)).text();
      const before = urls.length;
      for (const m of html.matchAll(/href="\s*([^"\s]+)\s*"/g)) {
        const u = new URL(decode(m[1]!), `https://${site}/`).href;
        if (config.urlFilter?.test(u) && !urls.includes(u)) urls.push(u);
      }
      for (const m of html.matchAll(/[?&]page=(\d+)/g)) last = Math.max(last, Number(m[1]));
      // Pages without page links (client-rendered pagers) are read until one adds no new book.
      if (urls.length > before && page === last && !/[?&]page=\d/.test(html)) last = page + 1;
      await pause(delay);
    }
  }
  for (const sitemap of config.sitemaps ?? []) {
    const xml = await (await get(sitemap)).text();
    urls.push(...[...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map(m => decode(m[1]!)).filter(u => new URL(u).host === site && (!config.urlFilter || config.urlFilter.test(u))));
    await pause(delay);
  }
  let failed = 0;
  for (const url of urls) {
    if (have.has(url)) continue;
    if (written >= limit) break;
    try {
      const html = await (await get(url)).text();
      appendFileSync(file, JSON.stringify(pageCard(site, url, html)) + "\n");
      have.add(url);
      written++;
    } catch { failed++; }
    await pause(delay);
  }
  return { site, urls: urls.length, written, failed, total: have.size };
}

const ROLE_LABELS: [string[], string][] = [
  [["Yazar", "Yazarı", "Yazarlar"], "author"], [["Çevirmen", "Mütercim", "Tercüme"], "translator"], [["Hazırlayan"], "hazirlayan"],
  [["Editör", "Derleyen"], "editor"], [["Tahkik", "Muhakkik"], "muhakkik"], [["Sadeleştiren"], "sadelestiren"]];

// "Dilek BAŞERER YILDIRIM" → "Dilek Başerer Yıldırım"; mixed-case parts ("el-Cüşemî", "McGrath") stay as written.
const caseWord = (w: string) => /^\p{Lu}[\p{Lu}'’.-]+$/u.test(w) ? w.charAt(0) + w.slice(1).toLocaleLowerCase("tr") : w;
const person = (name: string) => {
  const parts = name.trim().split(/\s+/).map(caseWord);
  return parts.length > 1 ? { lastName: parts.pop()!, firstName: parts.join(" ") } : { name: name.trim() };
};
const names = (value: string) => value.split(/\s*(?:,|;|\s-\s|\s&\s|\sve\s)\s*/u).map(n => n.replace(/^(?:Prof\.|Doç\.|Dr\.|Öğr\.\s*Üyesi|Arş\.\s*Gör\.|Yrd\.)\s*/giu, "").trim())
  .filter(n => /^\p{L}[\p{L}.'’\- ]{2,}$/u.test(n) && n.split(/\s+/).length <= 5);
const ldNames = (value: unknown): string[] => [value].flat().flatMap(v => typeof v === "string" ? [v] : typeof (v as { name?: unknown })?.name === "string" ? [(v as { name: string }).name] : []);

/** A publisher card as catalog claims; every field keeps the label it came from. */
export function publisherRecord(card: PublisherCard, raw: string): RecordInput {
  const config = PUBLISHER_SITES[card.site];
  const fields: Claim[] = [];
  const add = (field: string, value: unknown, path: string) => { const v = typeof value === "string" || typeof value === "number" ? String(value).trim() : ""; if (v) fields.push({ field, value: v, path }); };
  const l = card.labels;
  const rawTitle = (card.ld?.name as string | undefined) ?? card.name;
  // "Alimlerimiz - 1 - Y. Selman Tan": the author named in the künye is not part of the title.
  const authorTail = l.Yazar ? ` - ${l.Yazar}` : "";
  add("title", authorTail && rawTitle?.endsWith(authorTail) ? rawTitle.slice(0, -authorTail.length) : rawTitle, card.ld?.name ? "JSON-LD name" : "ürün adı");
  // The visible block and the JSON-LD can disagree (a copied block); both are kept, and the catalog sends two ISBNs to review.
  const digits = (v?: unknown) => typeof v === "string" || typeof v === "number" ? String(v).replace(/[^\dX]/gi, "") : "";
  // "978-625-7005-67-8 (1. Cilt) 978-625-7005-68-5 (2. Cilt)", "… (Takım)": each ISBN-shaped token is a claim; words are not.
  for (const isbn of (l.ISBN ?? "").match(/\b97[89][\d-]{10,16}\b|\b\d[\d-]{8,11}[\dX]\b/g) ?? []) add("ISBN", isbn, "ISBN");
  // A JSON-LD gtin13 outside the 978/979 ISBN ranges is the shop's own barcode (Timaş "1520501986614"), not an ISBN.
  const ldCode = (card.ld?.isbn ?? card.ld?.gtin13) as string | undefined;
  const ldIsbn = isbnShaped(ldCode) ? ldCode : undefined;
  if (ldIsbn && !fields.some(f => f.field === "ISBN" && digits(f.value) === digits(ldIsbn))) add("ISBN", ldIsbn, "JSON-LD isbn");
  const imprint = config?.imprints?.find(i => card.categories?.includes(i));
  // A group store (Timaş) names each book's own imprint in its JSON-LD publisher ("Timaş Tarih", "Kapı Yayınları").
  const ldPublisher = typeof (card.ld?.publisher as { name?: unknown } | undefined)?.name === "string" ? ((card.ld!.publisher as { name: string }).name).trim() : undefined;
  const house = l.Yayınevi ?? ldPublisher ?? imprint ?? config?.publisher;
  const housePath = l.Yayınevi ? "Yayınevi" : ldPublisher ? "JSON-LD publisher" : imprint ? "kategori (yayınevi)" : "yayınevi sitesi";
  add("publisher", house, housePath);
  // The publisher itself as subject evidence: model.ts counts a whole house as theology only by user decision.
  if (house) add("subject", `yayinevi-tum:${house}`, housePath);
  // "Ankara 2026", "İstanbul, 2019"
  const placeYear = /^(.*?)[\s,/]*(\d{4})$/.exec(l["Basım Yeri ve Yılı"] ?? "");
  add("place", placeYear?.[1] ?? l["Basım Yeri"], placeYear ? "Basım Yeri ve Yılı" : "Basım Yeri");
  const year = (s?: string) => /\b(1[89]\d\d|20\d\d)\b/.exec(s ?? "")?.[1];
  // "Mayıs 1977 8. Baskı - Nisan 2019": first printing, then this edition and its date.
  const later = /(\d+)\.\s*Baskı\s*[-–]\s*[^\d]*(\d{4})/u.exec(l["Basım Yılı"] ?? l["Basım Tarihi"] ?? "");
  const edition = later?.[1] ?? /\d+/.exec(l["Baskı Sayısı"] ?? l.Baskı ?? "")?.[0];
  add("edition", edition, later ? "Basım Yılı (N. Baskı)" : l["Baskı Sayısı"] ? "Baskı Sayısı" : "Baskı");
  // The first-printing date dates this edition only when it is the first one.
  const firstOnly = config?.firstDate && edition !== "1";
  const date = later?.[2] ?? year(placeYear?.[2]) ?? year(l["Basım Yılı"]) ?? year(l["Basım Tarihi"]) ?? year(l["Baskı Tarihi"]) ?? (firstOnly ? undefined : year(l["Yayın Tarihi"])) ?? year(l["Yayın Yılı"]) ??
    (edition === "1" ? year(l["İlk Basım Tarihi"]) ?? year(l["İlk Baskı Tarihi"]) : undefined) ?? (config?.ldDate ? year(String(card.ld?.datePublished ?? "")) : undefined);
  add("date", date, "basım yılı");
  add("numPages", /\d+/.exec(l["Sayfa Adedi"] ?? l["Sayfa Sayısı"] ?? l.Sayfa ?? String(card.ld?.numberOfPages ?? ""))?.[0], "Sayfa");
  // A language value can run into neighbouring text; keep only a leading language name.
  const ldLanguage = ({ tr: "Türkçe", ar: "Arapça", en: "İngilizce" } as Record<string, string>)[String(card.ld?.inLanguage ?? "")];
  add("language", /^\p{L}+(?:ca|ce|ça|çe)\b/iu.exec(l["Eser Dili"] ?? l.Dili ?? l.Dil ?? "")?.[0] ?? ldLanguage, l["Eser Dili"] ?? l.Dili ?? l.Dil ? "Dil" : "JSON-LD inLanguage");
  // Co-publications printed abroad (IRCICA: Astana, Tashkent) are not Turkish editions; statement sites need a Turkish place.
  const TR_PLACE = /^(?:[İI]stanbul|Ankara|[İI]zmir|Bursa|Konya|Kayseri|Erzurum|Samsun|Sakarya|Trabzon)$/u;
  const placeClaim = () => fields.find(f => f.field === "place")?.value;
  add("format", "Basılı", "ürün");
  // The site's own subject headings (WooCommerce categories, "Kategori", "Türü", "Seri"): kept as evidence; model.ts
  // decides which of them are theology. Trailing labels the page runs into ("Seri Adı : …", "Cilt Bilgisi: …") are cut.
  const headings = [...card.categories ?? [], ...["Kategori", "Türü", "Seri", "Dizi"].map(k => l[k])]
    .map(h => h?.split(/\s+(?:Dizi Editörleri|Dizi Editörü|Seri Adı|Kapak Bilgisi|Cilt Bilgisi|Kağıt Bilgisi|Çizer|Yayın Danışmanı)(?![\p{L}])/u)[0]!.trim()).filter(Boolean);
  for (const h of new Set(headings)) add("subject", `yayinevi:${h}`, "site kategorisi");
  if (card.statement) {
    add("note", card.statement, "kısa açıklama (künye bildirimi)");
    // Segments: "Istanbul: IRCICA, 2025; 6 volumes" or "IRCICA, Istanbul, 2015" or "… and IRCICA, 2024"; "xix+1287 p." / "39, 281, 45 pp."
    const parts = card.statement.split(/\s+\/\s+/);
    // An imprint segment starts with its place ("Istanbul, 2023", "Astana: …, 2023"); a conference date ("June 2023, Kaduna") does not.
    const MONTH = /^(?:January|February|March|April|May|June|July|August|September|October|November|December)\b/;
    const placed = parts.map(p => /^([\p{Lu}][\p{L}]+)(?:\s*[:,]\s*[^/]*?)?[,.]?\s*((?:1[89]|20)\d\d)\b/u.exec(p.trim())).find(m => m && !MONTH.test(m[1]!) && !/^(?:IRCICA|Foreword|Preface|Editors?|Edited|Prepared|Translation|Translated|Proceedings|Responsible|Introduction)$/.test(m[1]!));
    const imprint = parts.find(p => /\bIRCICA\b/.test(p) && /\b(?:1[89]|20)\d\d\b/.test(p));
    if (!fields.some(f => f.field === "place")) add("place", placed?.[1] ?? (imprint ? /(?<!\p{L})(Istanbul|İstanbul)(?!\p{L})/u.exec(imprint)?.[1] : undefined), "künye bildirimi (yer)");
    if (!fields.some(f => f.field === "date")) add("date", placed?.[2] ?? (imprint ? [...imprint.matchAll(/\b((?:1[89]|20)\d\d)\b/g)].at(-1)?.[1] : undefined), "künye bildirimi (yıl)");
    const pages = parts.map(p => p.replace(/\b(?:1[89]|20)\d\d\s*,\s*(?=\d)/g, "")).map(p => /(?:^|[\s,])([\dxivlc]+(?:\s*[+,]\s*[\dxivlc]+)*)\s*(?:pp?\.|pages\b)(?:\s|,|$)/i.exec(p)?.[1]).find(Boolean);
    if (pages && !fields.some(f => f.field === "numPages")) add("numPages", pages.replace(/\s+/g, " "), "künye bildirimi (sayfa)");
  }
  if (!config?.statement || TR_PLACE.test(placeClaim() ?? ""))
    add("country", "TR", "yayınevi sitesi (Türkiye'deki yayınevi)");
  const creators: Attribution[] = [];
  const seen = new Set<string>();
  const push = (role: string, name: string, path: string) => {
    const key = `${role}:${name.toLocaleLowerCase("tr")}`;
    if (seen.has(key)) return;
    seen.add(key);
    creators.push({ creator: { creatorType: role, ...person(name) }, kind: "person", path });
  };
  for (const [labels, role] of ROLE_LABELS) for (const label of labels) if (l[label] && !(label === "Editör" && config?.houseEditor)) for (const n of names(l[label]!)) push(role, n, label);
  if (!creators.some(c => c.creator.creatorType === "author")) for (const n of ldNames(card.ld?.author)) for (const m of names(n)) push("author", m, "JSON-LD author");
  // IRCICA statements: "Prepared by Ahmed Mukhtar Adam / Foreword by …" — forewords are not contributors of the edition.
  const statementRoles: Record<string, string> = { Prepared: "hazirlayan", Edited: "editor", Editor: "editor", Editors: "editor", Translated: "translator", Translator: "translator", Compiled: "editor" };
  for (const m of (card.statement ?? "").matchAll(/\b(Prepared|Edited|Translated|Compiled)(?: for publication)? by:?\s*([^/;]+)|\b(Editors?|Translator):\s*([^/;]+)/g)) {
    const key = m[1] ?? m[3]!;
    for (const n of names((m[2] ?? m[4]!).replace(/\b(?:Prof|Assoc|Asst|Dr)\.\s*/g, ""))) push(statementRoles[key]!, n, `künye bildirimi (${key})`);
  }
  return { id: card.url, url: card.url, raw, fields, creators };
}

// Shop products that are not an edition: bundles of separate books ("Osmanlı Padişahları Seti (8 Kitap)"), tote bags,
// blank notebooks, magazine issues. Only when no ISBN names an edition; a multi-volume set with its own ISBN stays.
const NOT_BOOK = /(?<!\p{L})(?:Set(?:i)?|(?:Bez\s+)?Çanta(?:sı|lı)?|(?:Büyük|Küçük|Çizgili|Kareli|Noktalı)\s+Defter|Dergisi\s+\d+\.?\s*Sayı|Puzzle)(?!\p{L})/iu;
const isbnShaped = (v: unknown) => typeof v === "string" || typeof v === "number" ? /\b97[89]\d{10}\b|\b\d{9}[\dX]\b/i.test(String(v).replace(/-/g, "")) : false;

/** A product card that is not a book edition (see NOT_BOOK). */
export function notBook(card: PublisherCard): boolean {
  const name = (card.ld?.name as string | undefined) ?? card.name ?? "";
  return NOT_BOOK.test(name) && ![card.labels.ISBN, card.ld?.isbn, card.ld?.gtin13].some(isbnShaped);
}

export async function* publisherFile(file: string): AsyncGenerator<RecordInput> {
  for await (const line of createInterface({ input: createReadStream(file, "utf8"), crlfDelay: Infinity })) {
    if (!line.trim()) continue;
    const card = JSON.parse(line) as PublisherCard;
    if (!notBook(card)) yield publisherRecord(card, line);
  }
}
