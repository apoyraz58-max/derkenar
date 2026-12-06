/**
 * DergiPark book reviews (user approval, 6 December 2026). A review in a theology journal is titled with the
 * reviewed book's citation: "Sabri Erturhan, Fıkhî Açıdan Zina ve Cezası, Hikmetevi Yayınları, 1. Baskı, İstanbul
 * 2021, 222 s.". The OAI-PMH interface (/api/public/oai/, allowed by robots.txt; /search is not used) gives each
 * journal as a set. Only the review's title, reviewer, keywords, date, issue and address are kept, never its text.
 * Requests are at least 2.5 seconds apart.
 */
import { appendFile, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createReadStream } from "node:fs";
import { createInterface } from "node:readline";
import { setTimeout } from "node:timers/promises";
import type { Attribution, Claim, RecordInput } from "../model.js";

export const DERGIPARK_OAI = "https://dergipark.org.tr/api/public/oai/";
const DELAY_MS = 2500;

/**
 * Theology and Islamic-studies journals (OAI set → name), chosen by name from DergiPark's 3,181 sets. A book reviewed
 * in one of them is theology evidence ("dergipark-tanitim:<set>"); women's studies, general social-science, Arabic
 * language and other journals that only share a word with these are left out.
 */
export const THEOLOGY_JOURNALS: Record<string, string> = {
  iuilah: "Journal of Istanbul University Faculty of Theology", iuislamtd: "İslam Tetkikleri Dergisi", amauifd: "Amasya Üniversitesi İlahiyat Fakültesi Dergisi",
  atauniilah: "Atatürk Üniversitesi İlahiyat Fakültesi Dergisi", beuifd: "BEÜ İlahiyat Fakültesi Dergisi", beuntujise: "Turkish Journal of Islamic Economics",
  bozifder: "Bozok Üniversitesi İlahiyat Fakültesi Dergisi", comuifd: "Çanakkale Onsekiz Mart Üniversitesi İlahiyat Fakültesi Dergisi",
  cuilah: "Çukurova Üniversitesi İlahiyat Fakültesi Dergisi", cuifd: "Cumhuriyet Üniversitesi İlahiyat Fakültesi Dergisi", da: "Dini Araştırmalar",
  daad: "Dinbilimleri Akademik Araştırma Dergisi", emakalat: "e-Makalat Mezhep Araştırmaları Dergisi", eruifd: "Erciyes Üniversitesi İlahiyat Fakültesi Dergisi",
  hititilahiyat: "Hitit Üniversitesi İlahiyat Fakültesi Dergisi", ifd: "İnönü Üniversitesi İlahiyat Fakültesi Dergisi", ihya: "İhya Uluslararası İslam Araştırmaları Dergisi",
  ilak: "İlahiyat Akademi", islamiilimler: "İslami İlimler Dergisi", itad: "İslam Tarihi Araştırmaları Dergisi",
  ksuifd: "Kahramanmaraş Sütçü İmam Üniversitesi İlahiyat Fakültesi Dergisi", nkuifd: "Namık Kemal Üniversitesi İlahiyat Fakültesi Dergisi",
  sirnakifd: "Şırnak Üniversitesi İlahiyat Fakültesi Dergisi", uluifd: "Uludağ Üniversitesi İlahiyat Fakültesi Dergisi", ydoguilaf: "Yakın Doğu Üniversitesi İlahiyat Fakültesi Dergisi",
  buifd: "Bingöl Üniversitesi İlahiyat Fakültesi Dergisi", gifad: "Gümüşhane Üniversitesi İlahiyat Fakültesi Dergisi", jief: "İslam Ekonomisi ve Finansı Dergisi",
  kiifad: "Kırıkkale İslami İlimler Fakültesi Dergisi", siirtilahiyat: "Siirt Üniversitesi İlahiyat Fakültesi Dergisi", usul: "Usul İslam Araştırmaları",
  yyuifd: "Yüzüncü Yıl Üniversitesi İlahiyat Fakültesi Dergisi", tader: "Tefsir Araştırmaları Dergisi", pauifd: "Pamukkale Üniversitesi İlahiyat Fakültesi Dergisi",
  duifad: "Düzce Üniversitesi İlahiyat Fakültesi Dergisi", maruifd: "Marmara Üniversitesi İlahiyat Fakültesi Dergisi", deuifd: "Dokuz Eylül Üniversitesi İlahiyat Fakültesi Dergisi",
  imad: "İslam Medeniyeti Araştırmaları Dergisi", kader: "KADER Kelam Araştırmaları Dergisi", kafkasilahiyat: "Kafkas Üniversitesi İlahiyat Fakültesi Dergisi",
  neuifd: "Necmettin Erbakan Üniversitesi İlahiyat Fakültesi Dergisi", omuifd: "Ondokuz Mayıs Üniversitesi İlahiyat Fakültesi Dergisi",
  sakaifd: "Sakarya Üniversitesi İlahiyat Fakültesi Dergisi", cuid: "Cumhuriyet İlahiyat Dergisi", "bayburt-ilahiyat": "Bayburt Üniversitesi İlahiyat Fakültesi Dergisi",
  harranilahiyatdergisi: "Harran Üniversitesi İlahiyat Fakültesi Dergisi", ijisef: "Uluslararası İslam Ekonomisi ve Finansı Araştırmaları Dergisi",
  ujte: "Universal Journal of Theology", buiifd: "Bartın Üniversitesi İslami İlimler Fakültesi Dergisi", akademiar: "AKADEMİAR Akademik İslam Araştırmaları Dergisi",
  buiif: "Batman Üniversitesi İslami İlimler Hakemli Dergisi", k7auifd: "Kilis 7 Aralık Üniversitesi İlahiyat Fakültesi Dergisi", kider: "Kocaeli İlahiyat Dergisi",
  marife: "Marife Dini Araştırmalar Dergisi", isad: "İslam Araştırmaları Dergisi", beytulmakdis: "Journal of Islamicjerusalem Studies",
  guifd: "Gaziosmanpaşa Üniversitesi İlahiyat Fakültesi Dergisi", rteuifd: "Recep Tayyip Erdoğan Üniversitesi İlahiyat Fakültesi Dergisi",
  esoguifd: "Eskişehir Osmangazi Üniversitesi İlahiyat Fakültesi Dergisi", katuifd: "Karadeniz Teknik Üniversitesi İlahiyat Fakültesi Dergisi",
  ilted: "İlahiyat Tetkikleri Dergisi", mizan: "Mizanü'l-Hak: İslami İlimler Dergisi", edid: "Edebali İslamiyat Dergisi", tiad: "Türkiye İlahiyat Araştırmaları Dergisi",
  jad: "Journal of Analytic Divinity", kuifd: "Kastamonu Üniversitesi İlahiyat Fakültesi Dergisi", sduifd: "Süleyman Demirel Üniversitesi İlahiyat Fakültesi Dergisi",
  agiid: "Ağrı İslami İlimler Dergisi", tudear: "Türkiye Din Eğitimi Araştırmaları Dergisi", ilahiyat: "İlahiyat", apjir: "Akademik Platform İslami Araştırmalar Dergisi",
  mediad: "Medya ve Din Araştırmaları Dergisi", rumeli: "Rumeli İslam Araştırmaları Dergisi", ulum: "ULUM", tasavvur: "Tasavvur / Tekirdağ İlahiyat Dergisi",
  ifder: "Iğdır Üniversitesi İlahiyat Fakültesi Dergisi", yaduitmed: "Yakın Doğu Üniversitesi İslam Tetkikleri Merkezi Dergisi",
  auifd: "Ankara Üniversitesi İlahiyat Fakültesi Dergisi", udfad: "Din ve Felsefe Araştırmaları", akid: "Afyon Kocatepe Üniversitesi İslami İlimler Fakültesi Dergisi",
  dinbil: "Din ve Bilim - Muş Alparslan Üniversitesi İslami İlimler Fakültesi Dergisi", umde: "UMDE Dini Tetkikler Dergisi", htd: "Hadis Tetkikleri Dergisi",
  darulfunun: "darulfunun ilahiyat", tid: "Trabzon İlahiyat Dergisi", kisbu: "kisbu ilahiyat dergisi", bider: "Bitlis İslamiyat Dergisi", vanid: "Van İlahiyat Dergisi",
  amailad: "Amasya İlahiyat Dergisi", mesned: "Mesned İlahiyat Araştırmaları Dergisi", samer: "Akademik Siyer Dergisi", tdpd: "Türk Din Psikolojisi Dergisi",
  jie: "İslam Ekonomisi Dergisi", tahkik: "Tahkik İslami İlimler Araştırma ve Neşir Dergisi", siyer: "Siyer Araştırmaları Dergisi", baid: "Balıkesir İlahiyat Dergisi",
  tasavvufdergisi: "Tasavvuf İlmi ve Akademik Araştırma Dergisi", firatilahiyat: "Fırat Üniversitesi İlahiyat Fakültesi Dergisi", iiad: "İslami İlimler Araştırmaları Dergisi",
  hid: "Hitit İlahiyat Dergisi", islammedeniyetidergisi: "İslam Medeniyeti Dergisi", kiid: "Kocatepe İslami İlimler Dergisi", hij: "Harran İlahiyat Dergisi",
  ilahiyatarastirmalaridergisi: "İlahiyat Araştırmaları Dergisi", ihad: "İslam Hukuku Araştırmaları Dergisi", is: "Ilahiyat Studies",
  idrak: "İdrak Dini Araştırmalar Dergisi", dicd: "Dicle İlahiyat Dergisi", rusuhder: "RUSUH Uşak Üniversitesi İslami İlimler Fakültesi Dergisi",
  karjief: "Karatay İslam İktisadı ve Finans Dergisi", marufiktisat: "Maruf İktisat İslâm İktisadı Araştırmaları Dergisi", balagh: "BALAGH - Journal of Islamic and Humanities Studies",
  ifdmaku: "Burdur Mehmet Akif Ersoy Üniversitesi İlahiyat Fakültesi Dergisi", disar: "Din Sosyolojisi Araştırmaları", taed: "Tasavvuf Araştırmaları Enstitüsü Dergisi",
  darulhadisdergisi: "Darulhadis İslami Araştırmalar Dergisi", mjrs: "MANAS Journal of Religious Sciences", haid: "Hakkari İlahiyat Dergisi", rid: "Rize İlahiyat Dergisi",
  dinveinsan: "Din ve İnsan Dergisi", burdurilahiyat: "Burdur İlahiyat Dergisi", uluid: "Uludağ İlahiyat Dergisi", duid: "Düzce İlahiyat Dergisi",
  meshk: "Meshk Journal of Religious Musics", aruiad: "ARÜ İlahiyat Araştırmaları Dergisi", dinlertarihi: "Dinler Tarihi",
  kitabiyatilahiyat: "Kitabiyat İlahiyat Araştırmaları İnceleme-Eleştiri Dergisi", gibtuislamad: "GİBTÜ İslami Araştırmalar Dergisi", sinopid: "Sinop İlahiyat Dergisi",
  ahiilahiyat: "Ahi İlahiyat Dergisi", aduilahiyatdergisi: "ADÜ İlahiyat Dergisi", asar: "ÂSÂR Akademik Dinî Araştırmalar Dergisi", oi: "Ordu İlahiyat",
  muamelat: "Muamelat: İslam İktisadı Dergisi", akdenizilahiyatdergisi: "Akdeniz İlahiyat Dergisi", mid: "Mersin İlahiyat Dergisi", adid: "Adıyaman İlahiyat Dergisi",
  bitlisilahiyatdergisi: "Bitlis İlahiyat Dergisi", ibtad: "İslam Bilim Tarihi Araştırmaları Dergisi", ilahiyatname: "ilahiyatname",
  mecelle: "MECELLE İslâmî Araştırmalar Dergisi", nazariyat: "Nazariyat İslam Felsefe ve Bilim Tarihi Araştırmaları Dergisi",
  takrir: "Takrir - Muş Alparslan Üniversitesi İlahiyat Fakültesi Dergisi", hvsad: "Hadis ve Siyer Araştırmaları", paudiv: "Pamukkale Divinity", maide: "Manisa İlahiyat Dergisi",
  homoislamicus: "Homo Islamicus: İslam Ekonomisi Çalışmaları Dergisi",
};

export interface ReviewCard {
  v: 1; set: string; id: string; url: string;
  titles: string[]; reviewers: string[]; keywords: string[]; date: string; issue: string; language: string;
}

const cdata = (s: string) => s.replace(/^\s*<!\[CDATA\[/, "").replace(/\]\]>\s*$/, "").replace(/\s+/g, " ").trim();
const all = (record: string, tag: string) => [...record.matchAll(new RegExp(`<dc:${tag}[^>]*>([\\s\\S]*?)</dc:${tag}>`, "g"))].map(m => decode(cdata(m[1]!))).filter(Boolean);
const decode = (s: string) => s.replace(/&#0?39;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

// A citation title names a year and a publisher, page count, edition or ISBN.
const CITATION = /(?<!\d)(?:1[5-9]|20)\d\d(?!\d)/;
const CITATION_MARK = /(?:yay[ıi]n|yay\.|neşr|nesr|kitab|kitapçılık|matbaa|press|verlag|brill|routledge|\bs\.|\bsy?f\.|sayfa|\bpp?\.|pages|ISBN|bask[ıi]|\bbs\.)/iu;
const REVIEW_KEYWORD = /kitap\s*(?:tan[ıi]t|incele|değerlendir|kritiğ|eleştir)|book\s*review|tan[ıi]t[ıi]m|değerlendirme|review/iu;

/** OAI records of one ListRecords page that look like book reviews. */
export function reviewCards(xml: string, set: string): ReviewCard[] {
  const out: ReviewCard[] = [];
  for (const record of xml.split("<record>").slice(1)) {
    const titles = all(record, "title");
    const keywords = all(record, "subject").flatMap(s => s.split(/\s*,\s*/)).filter(Boolean);
    const citation = titles.some(t => CITATION.test(t) && CITATION_MARK.test(t));
    if (!citation && !(keywords.some(k => REVIEW_KEYWORD.test(k)) && titles.some(t => CITATION.test(t)))) continue;
    const id = /<identifier>oai:dergipark\.org\.tr:article\/(\d+)<\/identifier>/.exec(record)?.[1];
    if (!id) continue;
    const url = all(record, "identifier").find(u => /\/article\/\d+$/.test(u)) ?? `https://dergipark.org.tr/tr/pub/${set}/article/${id}`;
    out.push({ v: 1, set, id, url, titles, reviewers: all(record, "creator"), keywords, date: all(record, "date")[0] ?? "", issue: all(record, "source")[0] ?? "", language: all(record, "language")[0] ?? "" });
  }
  return out;
}

async function* lines(file: string) {
  for await (const line of createInterface({ input: createReadStream(file, "utf8"), crlfDelay: Infinity })) if (line.trim()) yield line;
}

/** Harvests the reviews of the listed journals; a journal finished earlier ({"done": set}) is not asked again. */
export async function collectDergipark(file: string, options: { sets?: string[]; limit?: number; delayMs?: number } = {}, fetchFn: typeof fetch = fetch) {
  if (!file.endsWith(".jsonl")) throw new Error("DergiPark anlık görüntüsü için .jsonl uzantısı kullanın.");
  const done = new Set<string>();
  const seen = new Set<string>();
  if (existsSync(file)) for await (const line of lines(file)) {
    const o = JSON.parse(line) as { done?: string; id?: string };
    if (o.done) done.add(o.done); else if (o.id) seen.add(o.id);
  }
  const sets = (options.sets ?? Object.keys(THEOLOGY_JOURNALS)).filter(s => !done.has(s));
  const delay = options.delayMs ?? DELAY_MS;
  let requests = 0, written = 0, finished = 0;
  const get = async (url: string) => {
    for (let attempt = 0; ; attempt++) {
      await setTimeout(delay);
      requests++;
      const response = await fetchFn(url, { signal: AbortSignal.timeout(120_000), headers: { "User-Agent": "Derkenar-Catalog/0.1 (OAI-PMH kitap tanitimi kunyeleri)" } });
      if (response.ok) return response.text();
      if (attempt < 2 && [429, 500, 502, 503, 504].includes(response.status)) { await setTimeout(30_000 * (attempt + 1)); continue; }
      throw new Error(`DergiPark yanıt vermedi (${response.status}): ${url}`);
    }
  };
  for (const set of sets) {
    if (options.limit !== undefined && finished >= options.limit) break;
    let token: string | undefined;
    do {
      const xml = await get(token ? `${DERGIPARK_OAI}?verb=ListRecords&resumptionToken=${encodeURIComponent(token)}`
        : `${DERGIPARK_OAI}?verb=ListRecords&metadataPrefix=oai_dc&set=${encodeURIComponent(set)}`);
      if (/<error code="noRecordsMatch"/.test(xml)) break;
      if (/<error /.test(xml)) throw new Error(`DergiPark OAI hatası (${set}): ${/<error[^>]*>([^<]*)/.exec(xml)?.[1] ?? ""}`);
      const cards = reviewCards(xml, set).filter(c => !seen.has(c.id));
      for (const c of cards) seen.add(c.id);
      if (cards.length) await appendFile(file, cards.map(c => JSON.stringify(c) + "\n").join(""));
      written += cards.length;
      token = /<resumptionToken[^>]*>([^<]+)<\/resumptionToken>/.exec(xml)?.[1];
    } while (token);
    await appendFile(file, JSON.stringify({ done: set, at: new Date().toISOString().slice(0, 10) }) + "\n");
    finished++;
  }
  return { sets: sets.length, finished, requests, written };
}

export async function readReviewCards(file: string): Promise<ReviewCard[]> {
  const out: ReviewCard[] = [];
  for (const line of (await readFile(file, "utf8")).split("\n")) {
    if (!line.trim()) continue;
    const o = JSON.parse(line) as ReviewCard & { done?: string };
    if (!o.done) out.push(o);
  }
  return out;
}

// ---------------------------------------------------------------- reading a citation title

export interface Citation {
  authors: string[]; title: string; roles: { role: string; name: string }[];
  publisher?: string; place?: string; date?: string; edition?: string; numPages?: string; volumes?: string; isbn: string[];
}

const YEAR = String.raw`(?:1[5-9]|20)\d\d`;
// "İ" has no simple case folding to "i", so the capital forms are spelled out ("KİTAP", "NEŞRİYAT").
const PUBLISHER_WORD = /(?:yay[ıi]n(?:lar[ıi]|lar|ev[iİ]|c[ıi]l[ıi]k|cılık)?|yay\.|neşr[iİ]yat|nesr[iİ]yat|k[iİ]tabev[iİ]|k[iİ]tapev[iİ]|k[iİ]tapçılık|k[iİ]tap(?:lar[ıi])?\b|matbaas[ıi]|basımev[iİ]|press|publications?|publishers?|publishing|verlag|brill|routledge|vakf[ıi]|merkez[iİ]|başkanlığı|akadem[iİ]|dâru|daru|dar\s?ü?l|el-cîl|\(?İSAM\)?|ISAM|İFAV|DİB|TDV|TTK|IRCICA|KURAMER)/iu;
const ROLE_PHRASE: [RegExp, string][] = [
  [/^(?:çev(?:iren|irenler|irmen)?|trc|ter|tercüme(?:\s+eden)?|terc|mütercim|translated\s+by|trans)\.?\s*:?\s*/iu, "translator"],
  [/^(?:thk|tahkik|tah|muhakkik|ed\.\s*by|edited\s+by)\.?\s*:?\s*/iu, "muhakkik"],
  [/^(?:neşre\s+)?haz(?:ırlayan(?:lar)?|\.)?\s*:?\s*/iu, "hazirlayan"],
  [/^(?:der(?:leyen|\.)|ed(?:itör|s?\.)|editor)\s*:?\s*/iu, "editor"],
];
const HONORIFIC = /^(?:(?:Prof|Doç|Dr|Yrd|Öğr|Arş|Gör|Üyesi|Assoc|Asst|Ass)\.?\s*)+/giu;
const personLike = (s: string) => /^[\p{L}'’‘ʿʾ.\- ]+$/u.test(s) && s.split(/\s+/).length <= 6 && s.length >= 3 && !PUBLISHER_WORD.test(s);
const placeYear = new RegExp(String.raw`^(?:([\p{Lu}][\p{L}\-–' ]*?)\s*,?\s*(?:\d{3,4}\s*/\s*)?(${YEAR})|(${YEAR})\s*,?\s*([\p{Lu}][\p{L}\-–' ]*?))$`, "u");

/**
 * The reviewed book's künye from a review title, or null when the title is not a citation. Only what the title states
 * is returned; a part that cannot be placed (a place without year, a name that is not a person) is left out.
 */
export function reviewCitation(text: string): Citation | null {
  const roles: { role: string; name: string }[] = [];
  let authors: string[] = [];
  let t = text.replace(/\s+/g, " ").replace(/\]$/, "").trim();
  const isbn = [...t.matchAll(/ISBN(?:-1[03])?\s*:?\s*([\dXx][\d\-– Xx]{8,20}[\dXx])/g)].map(m => m[1]!.replace(/[\s–]/g, "-"));
  t = t.replace(/[,.;]?\s*ISBN(?:-1[03])?\s*:?\s*[\dXx][\d\-– Xx]{8,20}[\dXx]/g, "");
  const pages = new RegExp(String.raw`(?:^|[\s,.;(])((?:[\dxivlcXIVLC]+\s*\+\s*)?\d+)\s*(?:s\.|sayfa|Sayfa|SAYFA|sy?f\.|pp?\.|pages|Pages)(?=[\s,.;)\]]|$)`, "u").exec(t);
  const pagesAfter = pages ? null : /[\s,.;)]s\.\s*(\d+)\s*\.?(?=[\s,.;]|$)/u.exec(t);
  const numPages = (pages?.[1] ?? pagesAfter?.[1])?.replace(/\s+/g, "");
  if (pages) t = t.slice(0, pages.index) + t.slice(pages.index + pages[0].length);
  else if (pagesAfter) t = t.slice(0, pagesAfter.index) + t.slice(pagesAfter.index + pagesAfter[0].length);
  const editionMatch = /[,.]?\s*(\d+)\s*\.\s*bask[ıiIİ]|[,.]?\s*(ilk|İlk|İLK|ikinci|İkinci|İKİNCİ|Üçüncü|ÜÇÜNCÜ|Dördüncü|DÖRDÜNCÜ|Beşinci|BEŞİNCİ)\s+bask[ıiIİ]/iu.exec(t);
  const edition = editionMatch ? editionMatch[1] ?? String(["ilk", "ikinci", "üçüncü", "dördüncü", "beşinci"].indexOf(editionMatch[2]!.toLocaleLowerCase("tr")) + 1) : undefined;
  if (editionMatch) t = t.replace(editionMatch[0], "");
  const volumeMatch = /[,.]?\s*(?:(\d+)\s*(?:cilt|c\.)|(I-[IVX]+))(?=[\s,.;]|$)/u.exec(t);
  const volumes = volumeMatch ? volumeMatch[1] ?? volumeMatch[2] : undefined;
  if (volumeMatch) t = t.replace(volumeMatch[0], "");
  t = t.replace(/[,.]?\s*(?:Karton|Ciltli|Sert)\s+Kapak/giu, "").replace(/[\s,.;]+$/, "");
  if (!new RegExp(YEAR).test(t)) return null;

  let publisher: string | undefined, place: string | undefined, date: string | undefined;
  // "Place: Publisher, Year" (also inside parentheses or after a period).
  let colon = new RegExp(String.raw`(?:[,.(?!]|\)\s)\s*([\p{Lu}][\p{L}\-–' ]{1,40}?)\s*:\s*([^:,()]{2,120}?)\s*,\s*(?:\d{3,4}\s*/\s*)?(${YEAR})\)?`, "u").exec(t);
  let head: string;
  if (colon && (ROLE_PHRASE.some(([re]) => re.test(colon![1]!)) || /notlar|çevirmen|editör|hazırlayan/iu.test(colon[1]!))) colon = null;
  if (colon) {
    place = colon[1]!.trim(); publisher = colon[2]!.trim(); date = colon[3];
    // The mark before the place belongs to the title when it is "?", "!" or ")".
    head = t.slice(0, colon.index + (/[?!)]/.test(t[colon.index]!) ? 1 : 0));
  } else {
    const parts = t.split(/\s*,\s*/);
    // From the end: place-year, year, publisher; any order among the last three segments.
    let cut = parts.length;
    for (let i = parts.length - 1; i >= Math.max(1, parts.length - 4); i--) {
      const p = parts[i]!.replace(/\.$/, "").trim();
      // "Hikmetevi Yayınları İstanbul 2019", "Necmettin Erbakan Üniversitesi Kültür Yayınları Konya 2018"
      const tail = new RegExp(String.raw`^(.*${PUBLISHER_WORD.source}.*?)\s+([\p{Lu}][\p{L}]+)\s*,?\s+(${YEAR})$`, "iu").exec(p);
      if (tail && !date && !PUBLISHER_WORD.test(tail[tail.length - 2]!)) { publisher ??= tail[1]!.trim(); place ??= tail[tail.length - 2]; date = tail[tail.length - 1]; cut = i; continue; }
      const py = placeYear.exec(p);
      if (py && !date) { date = py[2] ?? py[3]; const pl = (py[1] ?? py[4])?.trim(); if (pl && !PUBLISHER_WORD.test(pl)) place ??= pl; else if (pl) publisher ??= pl; cut = i; continue; }
      if (new RegExp(`^${YEAR}$`).test(p) && !date) { date = p; cut = i; continue; }
      if (!publisher && i >= 2 && PUBLISHER_WORD.test(p) && (date !== undefined || i >= parts.length - 3)) { publisher = p; cut = i; continue; }
      if (date && !place && /^[\p{Lu}][\p{L}\-– ]{2,30}$/u.test(p) && !PUBLISHER_WORD.test(p) && i === cut - 1 && i > 1 && placeLike(p)) { place = p; cut = i; continue; }
      break;
    }
    if (!date) return null;
    head = parts.slice(0, cut).join(", ");
  }
  if (!publisher && !place) return null;

  // Head: "Author, Title, çev. X, Y" or "Last, First. Title".
  let title: string;
  // "Türkan, Mustafa. Hicrî Altıncı Asır …": a one- or two-word surname, then at most three given names.
  const chicago = /^([\p{Lu}][\p{L}'’\-]+(?: [\p{Lu}][\p{L}'’\-]+)?),\s*((?:[\p{Lu}][\p{L}'’\-]*\.?\s?){1,3}?)\.\s+(.+)$/u.exec(head);
  // "ZİHİN: KISA BİR GİRİŞ (ÇEV. DENİZ SARAÇ)": a role in parentheses.
  for (const m of head.matchAll(/\s*\(\s*((?:çev|trc|tercüme|thk|tahkik|haz|der)\.?\s*:?\s*)([^()]+)\)/giu)) {
    const hit = ROLE_PHRASE.find(([re]) => re.test(m[1]!));
    if (!hit) continue;
    for (const n of m[2]!.split(/\s*(?:,|\bve\b|&|–|;)\s*/u).map(x => x.replace(HONORIFIC, "").trim())) if (personLike(n)) roles.push({ role: hit[1], name: n });
    head = head.replace(m[0], "");
  }
  let joiner = ", ";
  let segments = head.split(/\s*,\s*/).filter((x, i, a) => i === 0 || x !== a[i - 1]);
  // "HÜSEYİN ADEM TÜLÜCE. TAŞKÖPRÜLÜZÂDE’NİN VARLIK VE BİLGİ ANLAYIŞI": author, title and roles end with periods.
  const periods = head.split(/\.\s+/);
  if (segments.length === 1 && periods.length > 1 && personLike(periods[0]!.replace(HONORIFIC, "")) && periods[0]!.split(/\s+/).length <= 4) { segments = periods; joiner = ". "; }
  // "Başlık, Yazar: Şemseddin Es-Sehâvî", "Başlık, yazar Ülfet GÖRGÜLÜ"
  const labelled = segments.findIndex((x, i) => i > 0 && /^yazar(?:ı|lar)?\s*:?\s+/iu.test(x));
  if (labelled > 0) {
    authors = [segments[labelled]!.replace(/^yazar(?:ı|lar)?\s*:?\s+/iu, "").replace(HONORIFIC, "").trim()].filter(personLike);
    segments.splice(labelled, 1);
    const roleAt = segments.findIndex(x => ROLE_PHRASE.some(([re]) => re.test(x)));
    title = (roleAt === -1 ? segments : segments.slice(0, roleAt)).join(joiner);
    if (roleAt !== -1) for (const x of segments.slice(roleAt)) {
      const hit = ROLE_PHRASE.find(([re]) => re.test(x));
      if (hit) for (const n of x.replace(hit[0], "").split(/\s*(?:\bve\b|&|–|;)\s*/u).map(y => y.replace(HONORIFIC, "").trim())) if (personLike(n)) roles.push({ role: hit[1], name: n });
    }
  } else if (chicago && personLike(chicago[1]!) && personLike(chicago[2]!.trim())) {
    authors = [`${chicago[2]!.trim()} ${chicago[1]!.trim()}`];
    title = chicago[3]!;
  } else {
    const first = segments[0]!.replace(HONORIFIC, "").replace(/\s*\((?:ö|öl|v|d)\.?\s*[^)]*\)/u, "").trim();
    const possessive = /[’'](?:n?[ıiuü]n)\b|nin\b|nın\b/u;
    const words = (x: string) => x.trim().split(/\s+/).length;
    const second = segments[1]?.replace(HONORIFIC, "").trim() ?? "";
    if (segments.length === 2 && words(first) >= 4 && personLike(second) && words(second) <= 3) {
      // "Afîfüddin Tilimsânî’nin İlâhî İsimler Nazariyesi, Orkhan Musakhanov (İstanbul: …)": title first, author after.
      authors = [second]; segments.pop();
    } else if (segments.length > 1 && personLike(first) && words(first) <= 5 && !possessive.test(first)) { authors = [first]; segments.shift(); }
    // Unlabelled names ("İslam, Prof. Dr. Mehmet Dağ, …") end the title; a publisher left in the head is taken.
    const firstRole = segments.findIndex(x => ROLE_PHRASE.some(([re]) => re.test(x)));
    const honor = segments.findIndex((x, i) => i > 0 && /^(?:Prof|Doç|Dr|Yrd)\./u.test(x));
    if (honor > 0 && (firstRole === -1 || honor < firstRole)) segments.splice(honor, segments.length);
    const inHead = segments.findIndex((x, i) => i > 0 && PUBLISHER_WORD.test(x) && !ROLE_PHRASE.some(([re]) => re.test(x)));
    if (inHead > 0) { publisher ??= segments[inHead]; segments.splice(inHead, 1); }
    // Role segments and the names after them end the title.
    const roleAt = segments.findIndex(s => ROLE_PHRASE.some(([re]) => re.test(s)));
    const titleParts = roleAt === -1 ? segments : segments.slice(0, roleAt);
    if (roleAt !== -1) {
      let role = "";
      for (const s of segments.slice(roleAt)) {
        const hit = ROLE_PHRASE.find(([re]) => re.test(s));
        if (hit) role = hit[1];
        const rest = (hit ? s.replace(hit[0], "") : s).replace(HONORIFIC, "");
        for (const n of rest.split(/\s*(?:\bve\b|&|–|;)\s*/u).map(x => x.replace(HONORIFIC, "").trim())) if (role && personLike(n)) roles.push({ role, name: n });
      }
    }
    title = titleParts.join(joiner);
  }
  title = title.replace(/^[“"]|[”"]$/g, "").replace(/[\s.,:;]+$/, "").trim();
  // A title ending in a publisher word ran into the imprint ("… Gelişimii Etüt Yayınları"): not placed.
  if (/(?:yay[ıi]nlar[ıi]|yay[ıi]nevi|yay[ıi]nc[ıi]l[ıi]k|neşriyat)$/iu.test(title)) return null;
  if (title.length < 3 || /^(?:çev|thk|haz|der)\b/iu.test(title)) return null;
  return { authors, title, roles, publisher: publisher?.replace(/^\(|\)$/g, "").replace(/[.\s]+$/, ""), place, date, edition, numPages, volumes, isbn };
}

const placeLike = (p: string) => p.split(/\s+/).length <= 3;

// "Sabri Erturhan" → { firstName, lastName }; "eş-Şâtıbî", "Fazlurrahman" → { name }. Capitals are softened ("ÖZDEMİR").
const caseWord = (w: string) => /^\p{Lu}[\p{Lu}'’.-]+$/u.test(w) && w.length > 2 ? w.charAt(0) + w.slice(1).toLocaleLowerCase("tr") : w;
const person = (name: string) => {
  const parts = name.trim().split(/\s+/).map(caseWord);
  return parts.length > 1 ? { lastName: parts.pop()!, firstName: parts.join(" ") } : { name: parts[0]! };
};

/** A review card as catalog claims of the reviewed book; every field cites the review title it was read from. */
export function dergiparkRecord(card: ReviewCard, raw: string): RecordInput | null {
  const text = card.titles.find(t => reviewCitation(t)) ?? "";
  const c = reviewCitation(text);
  if (!c) return null;
  const fields: Claim[] = [];
  const path = `DergiPark kitap tanıtımı başlığı (${card.issue || THEOLOGY_JOURNALS[card.set] || card.set})`;
  const add = (field: string, value?: string) => { if (value?.trim()) fields.push({ field, value: value.trim(), path }); };
  add("title", c.title);
  add("publisher", c.publisher);
  add("place", c.place);
  add("date", c.date);
  add("edition", c.edition);
  add("numPages", c.numPages);
  if (c.volumes && /^\d+$/.test(c.volumes)) add("numberOfVolumes", c.volumes);
  for (const i of c.isbn) add("ISBN", i);
  add("format", "Basılı");
  if (THEOLOGY_JOURNALS[card.set]) fields.push({ field: "subject", value: `dergipark-tanitim:${card.set}`, path: `İlahiyat dergisinde kitap tanıtımı: ${THEOLOGY_JOURNALS[card.set]}` });
  fields.push({ field: "note", value: `Tanıtım: ${card.reviewers.join("; ")}${card.reviewers.length ? ", " : ""}${card.issue}${card.date ? ` (${card.date.slice(0, 4)})` : ""}, ${card.url}`, path: "tanıtım yazısı" });
  const creators: Attribution[] = [
    ...c.authors.map(a => ({ creator: { creatorType: "author", ...person(a) }, kind: "person" as const, path })),
    ...c.roles.map(r => ({ creator: { creatorType: r.role, ...person(r.name) }, kind: "person" as const, path })),
  ];
  return { id: card.id, url: card.url, raw, fields, creators };
}

export async function* dergiparkFile(file: string): AsyncGenerator<RecordInput> {
  for await (const line of lines(file)) {
    const o = JSON.parse(line) as ReviewCard & { done?: string };
    if (o.done) continue;
    const record = dergiparkRecord(o, line);
    if (record) yield record;
  }
}
