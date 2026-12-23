/**
 * Yerleşik veritabanı: eklentiyle birlikte yayımlanan, kullanıcının hiçbir dosya yüklemesi
 * gerekmeyen iki kaynak.
 *
 *   - TDV İslâm Ansiklopedisi (DİA) maddeleri: `data/builtin/dia.rdf.gz` (Zotero RDF) derleme
 *     sırasında `dia.json` olur; tek dosya, ilk aramada iner.
 *   - Künye makale kataloğu: DergiPark, TR Dizin ve İSAM'dan birleştirilen makalelerin yalnız
 *     kesin olanları (DOI'si kayıt ajansında doğrulanmış, iki kaynakta tutan ya da yayın kaydı derginin
 *     arşiviyle doğrulanmış). Çok büyük olduğu için parçalıdır: arama sözcüğünün ilk üç harfine göre
 *     dizin parçası, kayıtlar biner biner parça. Arama yalnız gereken parçaları indirir.
 *
 * Bu dosya Word'den bağımsızdır: kayıt biçimleri, İSNAD kaydına dönüşüm, arama anahtarı ve dizin
 * kodlaması burada; indirme `src/addin/pane/builtin.ts`'te, parçaların üretimi `scripts/builtin.ts`'te.
 */
import { type Creator, type Item, emptyItem, newKey, now, typeField } from "./zotero.js";

// ---------------------------------------------------------------- arama anahtarı

/** Aramada harf işaretleri, büyük/küçük ve Türkçe i/ı ayrımı yok ("Gazzâlî" = "gazzali"). */
export function foldKey(s: string): string {
  return s
    .replace(/[İIı]/g, "i")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[ʿʾ‘’'`ʻʼ]/g, "")
    .replace(/(^|\s)(el|er|ez|es|eş|en|et|ed|al)-/g, "$1")
    .replace(/[^a-z0-9\s]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Dizinde yer almayan çok sık sözcükler. */
const STOP = new Set(
  "ve ile icin bir olarak uzerine hakkinda gore kadar sonra once olan the and for with from into its their des der die das les une von".split(" "),
);

/** Bir metnin dizin sözcükleri: en az üç harf, sık sözcükler hariç. */
export function indexWords(s: string): string[] {
  return [...new Set(foldKey(s).split(" "))].filter((w) => w.length >= 3 && !STOP.has(w));
}

/** Arama sözcükleri: her biri kaydın bir sözcüğünün başı olmalı ("gazz ihya"). */
export function queryWords(q: string): string[] {
  return [...new Set(foldKey(q).split(" "))].filter((w) => w.length >= 2 && !STOP.has(w));
}

/** Dizin parçasının adı: sözcüğün ilk üç harfi. */
export const shardOf = (word: string) => word.slice(0, 3);

// ---------------------------------------------------------------- DİA

export const DIA_NAME = "Türkiye Diyanet Vakfı İslâm Ansiklopedisi";
export const DIA_CATALOG = "TDV İslâm Ansiklopedisi";
const DIA_PDF = "https://cdn2.islamansiklopedisi.org.tr/dosya/";
const DIA_WEB = "https://islamansiklopedisi.org.tr/";

export interface DiaEntry {
  /** Maddenin RDF'teki numarası (item_2525). */
  n: number;
  /** Künyede kullanılan başlık: basılı nüshadaki başlık (web başlığı farklıysa `w`). */
  t: string;
  w?: string;
  /** Yazarlar: [soyadı, adı]. */
  a: [string, string][];
  v?: string;
  y?: string;
  p?: string;
  pg?: string;
  e?: string;
  /** Basılı nüsha PDF'i (DIA_PDF'ten sonrası) ve web sayfası (DIA_WEB'ten sonrası). */
  pdf?: string;
  web?: string;
  /** "bk." göndermeleriyle bu maddeye yönlenen başlıklar. */
  al?: string[];
  /** Maddenin kısa tanımı ("(1808-1887) Polonya asıllı Fransız şarkiyatçısı."). */
  d?: string;
  /** Denetlenmesi gerekenler (ör. tarih cildin basım yılından farklı). */
  r?: string[];
}

export interface DiaData {
  name: string;
  source: string;
  entries: DiaEntry[];
}

function creator([last, first]: [string, string]): Creator {
  return first ? { creatorType: "author", lastName: last, firstName: first } : { creatorType: "author", lastName: last };
}

/** DİA maddesi İSNAD kaydı olarak: basılı madde (cilt, yıl, yer, sayfa), web ve PDF bağlantı eki olarak. */
export function diaItem(e: DiaEntry): Item {
  const item = emptyItem("encyclopediaArticle", "yerlesik:dia");
  const f = item.fields;
  f.title = e.t;
  f[typeField("encyclopediaArticle", "publicationTitle") ?? "encyclopediaTitle"] = DIA_NAME;
  if (e.v) f.volume = e.v;
  if (e.y) f.date = e.y;
  if (e.p) f.place = e.p;
  f.publisher = "TDV Yayınları";
  if (e.pg) f.pages = e.pg;
  if (e.e) f.edition = e.e;
  f.libraryCatalog = DIA_CATALOG;
  if (e.d) f.abstractNote = e.d;
  item.creators = e.a.map(creator);
  f.extra = [
    `Kaynak: ${DIA_CATALOG}, madde no. ${e.n}`,
    ...(e.w ? [`Web başlığı: ${e.w}`] : []),
    ...(e.r?.length ? [`Kontrol: ${e.r.join("; ")}`] : []),
  ].join("\n");
  const t = now();
  item.attachments = [
    ...(e.pdf ? [{ key: newKey(), kind: "link" as const, title: "Matbu nüsha (PDF)", url: DIA_PDF + e.pdf, dateAdded: t }] : []),
    ...(e.web ? [{ key: newKey(), kind: "link" as const, title: "Tam metin (Web sayfası)", url: DIA_WEB + e.web, dateAdded: t }] : []),
  ];
  return item;
}

const diaKeys = new WeakMap<DiaEntry, { head: string; all: string }>();
function diaKey(e: DiaEntry) {
  let k = diaKeys.get(e);
  if (!k) {
    const head = foldKey(`${e.t} ${e.w ?? ""} ${(e.al ?? []).join(" ")}`);
    k = { head: ` ${head} `, all: ` ${head} ${foldKey(e.a.map((x) => `${x[1]} ${x[0]}`).join(" "))} ` };
    diaKeys.set(e, k);
  }
  return k;
}

/**
 * DİA maddeleri: sorgunun her sözcüğü maddenin başlığında (ya da "bk." göndermesinde, yazarında) bir
 * sözcüğün başı. Başlığı sorguyla başlayan maddeler önce gelir ("gazzali" → "Gazzâlî", sonra "Gazzâlî, Ahmed").
 */
export function searchDia(q: string, data: DiaData, limit = 6): DiaEntry[] {
  const words = queryWords(q);
  if (!words.length || words.join("").length < 3) return [];
  const lead = ` ${words.join(" ")}`;
  const hits: { e: DiaEntry; rank: number }[] = [];
  for (const e of data.entries) {
    const k = diaKey(e);
    if (!words.every((w) => k.all.includes(` ${w}`))) continue;
    const rank = k.head.startsWith(`${lead} `) ? 0 : k.head.startsWith(lead) ? 1 : words.every((w) => k.head.includes(` ${w}`)) ? 2 : 3;
    hits.push({ e, rank });
  }
  hits.sort((x, y) => x.rank - y.rank || x.e.t.length - y.e.t.length);
  return hits.slice(0, limit).map((h) => h.e);
}

// ---------------------------------------------------------------- makale kataloğu

export const ARTICLE_CATALOG = "Künye makale kataloğu";

/** Makale kaydı (dizi, kısa olsun diye):
 *  [katalog no, yazarlar "Soyadı|Adı;…", başlık, dergi, yıl, ay, cilt, sayı, ilk sayfa, son sayfa,
 *   makale no, DOI (yalnız doğrulanmış), ISSN, dil, doğrulama yolu] */
export type ArticleRec = [string, string, string, string, number | null, number | null, string, string, string, string, string, string, string, string, string, string?];

/**
 * Makalenin açılabilir bağlantıları (kayıttaki 16. alan, kısa biçim, ";" ile):
 *   p:<dosya no>   DergiPark PDF'i (dergipark.org.tr/tr/download/article-file/<no>)
 *   u:<adres>      yayıncının kendi sitesindeki PDF/tam metin (Crossref kaydındaki bağlantı)
 *   d:<dergi>/<no> DergiPark makale sayfası
 *   t:<no>         TR Dizin kaydı
 *   i:<no>         İSAM kaydı (makale.isam.org.tr/handle/123456789/<no>)
 * Doğrulanmış DOI (12. alan) yayıncı sayfası olarak araya girer. Öncelik makalenin yayımlandığı yer:
 * oradaki PDF (DergiPark ya da yayıncı), oradaki makale sayfası (DergiPark ya da DOI); yoksa TR Dizin, İSAM.
 */
export interface ArticleLink {
  title: string;
  url: string;
  pdf?: boolean;
  /** The link's text when it is neither "PDF" nor "Aç" ("Şamile"). */
  label?: string;
}

export function articleLinks(r: ArticleRec): ArticleLink[] {
  const out: ArticleLink[] = [];
  const toks = (r[15] ?? "").split(";").filter(Boolean);
  const get = (k: string) => toks.filter((t) => t.startsWith(`${k}:`)).map((t) => t.slice(2));
  for (const id of get("p")) if (/^\d+$/.test(id)) out.push({ title: "Tam metin (PDF)", url: `https://dergipark.org.tr/tr/download/article-file/${id}`, pdf: true });
  for (const u of get("u")) if (/^https?:\/\//.test(u)) out.push({ title: /\.pdf($|\?)|\/pdf[/?]/i.test(u) ? "Tam metin (yayıncı PDF'i)" : "Tam metin (yayıncı)", url: u.replace(/%3B/g, ";"), pdf: /\.pdf($|\?)|\/pdf[/?]/i.test(u) });
  for (const id of get("d")) if (/^[\w.-]+\/\d+$/.test(id)) out.push({ title: "Makale sayfası (DergiPark)", url: `https://dergipark.org.tr/tr/pub/${id.replace("/", "/article/")}` });
  if (r[11]) out.push({ title: "Yayıncı sayfası (DOI)", url: `https://doi.org/${r[11]}` });
  for (const id of get("t")) if (/^\d+$/.test(id)) out.push({ title: "TR Dizin kaydı", url: `https://search.trdizin.gov.tr/tr/yayin/detay/${id}` });
  for (const id of get("i")) if (/^\d+$/.test(id)) out.push({ title: "İSAM kaydı", url: `https://makale.isam.org.tr/handle/123456789/${id}` });
  return out;
}

export const VERIFIED_HOW: Record<string, string> = {
  ajans: "DOI kayıt ajansında doğrulandı",
  iki: "en az iki kaynakta tutuyor",
  arsiv: "yayın kaydı derginin sayı arşiviyle doğrulandı",
  tek: "tek kaynakta (ikinci bir kaynakla doğrulanmadı)",
};

export function articleAuthors(r: ArticleRec): [string, string][] {
  return r[1] ? r[1].split(";").map((p) => {
    const [l, f] = p.split("|");
    return [l ?? "", f ?? ""];
  }) : [];
}

export function articleItem(r: ArticleRec): Item {
  const [id, , title, journal, year, month, vol, iss, sp, ep, ano, doi, issn, lang, how] = r;
  const item = emptyItem("journalArticle", "yerlesik:makale");
  const f = item.fields;
  f.title = title;
  if (journal) f.publicationTitle = journal;
  if (vol) f.volume = vol;
  if (iss) f.issue = iss;
  const pages = sp && ep && ep !== sp ? `${sp}-${ep}` : sp || ano;
  if (pages) f.pages = pages;
  if (year) f.date = month ? `${year}-${String(month).padStart(2, "0")}` : String(year);
  if (doi) f.DOI = doi;
  if (issn) f.ISSN = issn;
  if (lang) f.language = lang;
  f.libraryCatalog = ARTICLE_CATALOG;
  f.extra = [`Kaynak: ${ARTICLE_CATALOG}, kayıt no. ${id}`, ...(VERIFIED_HOW[how] ? [`Doğrulama: ${VERIFIED_HOW[how]}`] : [])].join("\n");
  item.creators = articleAuthors(r).map(creator);
  // Bağlantılar ek olarak (İSNAD künyesine yazılmaz; künye düzenleyicisinde tıklanır)
  const t = now();
  const links = articleLinks(r);
  if (links.length) item.attachments = links.map((l) => ({ key: newKey(), kind: "link" as const, title: l.title, url: l.url, dateAdded: t }));
  return item;
}

/** Bir makalenin dizin sözcükleri: başlık ve yazarların adı ve soyadı ("abdurrahman poyraz" da bulur). */
export function articleWords(r: ArticleRec): string[] {
  return indexWords(`${r[2]} ${articleAuthors(r).map((a) => `${a[1]} ${a[0]}`).join(" ")}`);
}

/**
 * Aday makalelerin sıralaması: sorgu sözcüğünü tam (önek değil) içeren ilk yazar en önde, sonra herhangi bir
 * yazarın adı/soyadı, sonra başlık sözcüğü; eşitse dizindeki sıra (yeni yıl önce) korunur.
 */
/**
 * İlahiyat ve din bilimleri yayınları: dergi/yayınevi adında ya da başlıkta alanın sözcükleri geçen kayıtlar.
 * Yerleşik makale ve kitap sonuçlarında bunlar önce gelir, sonra öteki alanlar.
 */
const THEO_VENUE = new RegExp(" (ilahiyat[a-z0-9]*|islam[a-z0-9]*|dini?|dinler[a-z0-9]*|kuran[a-z0-9]*|kur an|hadis[a-z0-9]*|tefsir[a-z0-9]*|tasavvuf[a-z0-9]*|kelam[a-z0-9]*|fikih[a-z0-9]*|fikhi[a-z0-9]*|siyer[a-z0-9]*|diyanet[a-z0-9]*|theolog[a-z0-9]*|religio[a-z0-9]*|divinity|ulum|ulumu|marife[a-z0-9]*|mezhep[a-z0-9]*|akaid|nazariyat|sufi[a-z0-9]*|quran[a-z0-9]*|koran[a-z0-9]*|muslim[a-z0-9]*|islamiyat[a-z0-9]*|isam|kayihan|ragbet|iz yayincilik|ankara okulu|otto|hikmetevi|kitabiyat|kuramer|marifet|seriat|tdv|ifav|ilim yayma|semerkand|erkam|endulus|darulhadis|hikmet|mesned|mutalaa|sirat|tetkikleri|eskiyeni|bilimname|cumhuriyet ilahiyat|kader|usul islam|ekev|nubihar|turkiye diyanet|mana yayin[a-z0-9]*|siyer yayin[a-z0-9]*|ensar|beyan yayin[a-z0-9]*|insan yayin[a-z0-9]*|klasik yayin[a-z0-9]*) ");
const THEO_TITLE = new RegExp(" (kuran[a-z0-9]*|kur an[a-z0-9]*|kurani|tefsir[a-z0-9]*|hadis[a-z0-9]*|peygamber[a-z0-9]*|siyer[a-z0-9]*|sahabe[a-z0-9]*|fikh[a-z0-9]*|fikih[a-z0-9]*|fukaha[a-z0-9]*|fetva[a-z0-9]*|ictihad[a-z0-9]*|mezhep[a-z0-9]*|mezheb[a-z0-9]*|hanefi[a-z0-9]*|safii[a-z0-9]*|maliki[a-z0-9]*|hanbeli[a-z0-9]*|kelam[a-z0-9]*|mutezil[a-z0-9]*|esari[a-z0-9]*|maturidi[a-z0-9]*|akaid[a-z0-9]*|tevhid[a-z0-9]*|ilahiyat[a-z0-9]*|diyanet[a-z0-9]*|vahiy[a-z0-9]*|vahy[a-z0-9]*|nubuvvet[a-z0-9]*|ahiret[a-z0-9]*|ibadet[a-z0-9]*|tasavvuf[a-z0-9]*|sufi[a-z0-9]*|sufizm[a-z0-9]*|tarikat[a-z0-9]*|mutasavvif[a-z0-9]*|medrese[a-z0-9]*|ulema[a-z0-9]*|muhaddis[a-z0-9]*|mufessir[a-z0-9]*|kiraat[a-z0-9]*|tecvid[a-z0-9]*|isnad[a-z0-9]*|rivayet[a-z0-9]*|din|dini|dinin|dinde|dinden|dine|dinler[a-z0-9]*|dindar[a-z0-9]*|islam[a-z0-9]*|musluman[a-z0-9]*|religion[a-z0-9]*|religious[a-z0-9]*|theolog[a-z0-9]*|islamic[a-z0-9]*|muslim[a-z0-9]*|quran[a-z0-9]*|qur an[a-z0-9]*|hadith[a-z0-9]*|sufism|sharia[a-z0-9]*|fiqh|kalam|allah[a-z0-9]*|hz|gazzali[a-z0-9]*|velayetname[a-z0-9]*|mevlevi[a-z0-9]*|bektasi[a-z0-9]*|alevi[a-z0-9]*|cami|camii|camisi|camileri|mescid[a-z0-9]*|namaz[a-z0-9]*|oruc[a-z0-9]*|zekat[a-z0-9]*|hacc[a-z0-9]*|vaaz[a-z0-9]*|hutbe[a-z0-9]*|imam hatip[a-z0-9]*|christian[a-z0-9]*|hristiyan[a-z0-9]*|yahudi[a-z0-9]*|judaism|tevrat[a-z0-9]*|incil[a-z0-9]*|bible[a-z0-9]*|church[a-z0-9]*|kilise[a-z0-9]*|misyoner[a-z0-9]*|ateizm[a-z0-9]*|deizm[a-z0-9]*|sekulerl[a-z0-9]*|laiklik[a-z0-9]*|ehl i sunnet|ehli sunnet|selef[a-z0-9]*|tabiun|mutekellim[a-z0-9]*|felsefe i islam|ibn sina[a-z0-9]*|farabi[a-z0-9]*|ibn arabi[a-z0-9]*|ibn haldun[a-z0-9]*|ibn teymiyye[a-z0-9]*|mevlana[a-z0-9]*) ");
const theo = (title: string, venue: string) => THEO_VENUE.test(` ${foldKey(venue)} `) || THEO_TITLE.test(` ${foldKey(title)} `);
/** Makale ilahiyat/din bilimleri alanından mı (dergi adı ya da başlık). */
export const theologyArticle = (r: ArticleRec): boolean => theo(r[2] ?? "", String(r[3] ?? ""));
/** Kitap ilahiyat/din bilimleri alanından mı (yayınevi ya da başlık). */
export const theologyBook = (r: BookRec): boolean => theo(r[2] ?? "", String(r[3] ?? ""));

export function rankArticles(q: string, recs: readonly ArticleRec[]): ArticleRec[] {
  const words = queryWords(q).filter((w) => w.length >= 3);
  const score = (r: ArticleRec) => {
    const au = articleAuthors(r);
    const first = new Set(foldKey(au[0] ? `${au[0][1]} ${au[0][0]}` : "").split(" "));
    const all = new Set(foldKey(au.map((a) => `${a[1]} ${a[0]}`).join(" ")).split(" "));
    const title = new Set(foldKey(r[2]).split(" "));
    return words.reduce((s, w) => s + (first.has(w) ? 4 : all.has(w) ? 2 : title.has(w) ? 1 : 0), 0);
  };
  const named = (r: ArticleRec) => words.length >= 2 && words.every((w) => new Set(foldKey(articleAuthors(r).map((a) => `${a[1]} ${a[0]}`).join(" ")).split(" ")).has(w));
  // İlahiyat yayınları önce; ad ve soyadıyla aranan yazarın (her sözcük yazar adında) öteki alanlardaki yayınları da onlarla birlikte.
  return recs.map((r, i) => ({ r, i, s: score(r), t: theologyArticle(r) || named(r) ? 1 : 0 })).sort((a, b) => b.t - a.t || b.s - a.s || a.i - b.i).map((x) => x.r);
}

/**
 * Yazarın adı kaynakta yalnız baş harfle yazılmışsa ("Erturhan, S.") sorgudaki ad sözcüğüyle ("sabri") tutar mı:
 * aynı yazarın soyadı sorgunun öbür sözcüklerinden biriyle başlamalı, adı baş harf(ler)den oluşmalı.
 */
export function initialMatch(r: ArticleRec, word: string, others: readonly string[]): boolean {
  const w = foldKey(word);
  return articleAuthors(r).some(([last, first]) => {
    const f = first.trim();
    if (!/^(\p{L}\.\s*)+$/u.test(f)) return false;
    const initials = f.split(/[.\s]+/).filter(Boolean).map((x) => foldKey(x));
    const lastKey = foldKey(last).split(" ");
    return initials.some((i) => i && w.startsWith(i)) && others.some((o) => lastKey.some((l) => l.startsWith(o)));
  });
}

/** Makale kataloğunun parçalama bilgisi (`makale/meta.json`). */
export interface ArticleMeta {
  name: string;
  source: string;
  count: number;
  /** Bir kayıt parçasındaki kayıt sayısı. */
  per: number;
  /** Var olan dizin parçaları. */
  shards: string[];
  /** Bir harf daha uzun öneklere bölünmüş parçalar (yoksa hepsi üç harflik; eski yayınlar). */
  split?: string[];
  /**
   * Kayıt parçalarının klasörü (yoksa "r"). Parça boyutu değişince klasör de değişir: önbellekte
   * kalmış eski meta yeni dosyaları yanlış bölmeyle okuyup başka kaydı göstermesin, bulamasın.
   */
  records?: string;
}

/** Sıralı kayıt numaraları, art arda farkları 36 tabanında: [3, 10, 47] → "3,7,11". */
export function encodePostings(ids: readonly number[]): string {
  let prev = 0;
  return ids.map((id) => {
    const s = (id - prev).toString(36);
    prev = id;
    return s;
  }).join(",");
}

export function decodePostings(s: string): number[] {
  let prev = 0;
  return s ? s.split(",").map((d) => (prev += parseInt(d, 36))) : [];
}

/** Sıralı listelerin kesişimi. */
export function intersect(a: readonly number[], b: readonly number[]): number[] {
  const out: number[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i]! < b[j]!) i++;
    else if (a[i]! > b[j]!) j++;
    else {
      out.push(a[i]!);
      i++;
      j++;
    }
  }
  return out;
}

/** Bir dizin parçasında sözcükle başlayan bütün dizin sözcüklerinin kayıtları (sıralı, tekil). */
export function postingsFor(word: string, shard: Record<string, string>): number[] {
  const lists: number[][] = [];
  for (const [tok, enc] of Object.entries(shard)) if (tok.startsWith(word)) lists.push(decodePostings(enc));
  if (lists.length === 1) return lists[0]!;
  return [...new Set(lists.flat())].sort((x, y) => x - y);
}

/**
 * Kütüphanedeki bir kaydın açılabilir bağlantısı: önce PDF eki, sonra ilk bağlantı eki, sonra DOI, sonra URL alanı.
 * (Yerleşik veritabanından eklenen kayıtlar bağlantılarını ek olarak taşır; öbür kayıtlarda DOI/URL kullanılır.)
 */
export function itemOpenLink(item: Item): ArticleLink | null {
  const links = (item.attachments ?? []).filter((a) => a.kind === "link" && a.url && /^https?:\/\//.test(a.url));
  const pdf = links.find((a) => /pdf/i.test(a.title) || /\.pdf($|\?)|\/download\/article-file\//i.test(a.url!));
  if (pdf) return { title: pdf.title, url: pdf.url!, pdf: true };
  if (links[0]) return { title: links[0].title, url: links[0].url! };
  const doi = (item.fields.DOI ?? "").trim().replace(/^https?:\/\/(dx\.)?doi\.org\//i, "");
  if (/^10\.\d{4,9}\//.test(doi)) return { title: "Yayıncı sayfası (DOI)", url: `https://doi.org/${doi}` };
  const url = (item.fields.url ?? "").trim();
  if (/^https?:\/\//.test(url)) return { title: "Web sayfası", url, pdf: /\.pdf($|\?)/i.test(url) };
  return null;
}

const bareDoi = (d: string) => d.trim().toLowerCase().replace(/^https?:\/\/(dx\.)?doi\.org\//, "");
const titleKey = (t: string) => foldKey(t).replace(/[^\p{L}\p{N}]+/gu, "");

/**
 * Kütüphanedeki bir makalenin yerleşik katalogdaki karşılığı: katalog numarası, DOI ya da
 * başlık + yıl (±1) tutan kayıt. Eski kayıtlara bağlantı (PDF, makale sayfası) getirmek için.
 */
export function matchArticle(item: Item, recs: readonly ArticleRec[]): ArticleRec | null {
  const src = builtinSource(item);
  const cid = src?.startsWith(`${ARTICLE_CATALOG}#`) ? src.slice(ARTICLE_CATALOG.length + 1) : "";
  if (cid) {
    const r = recs.find((x) => x[0] === cid);
    if (r) return r;
  }
  const doi = bareDoi(item.fields.DOI ?? "");
  if (doi) {
    const r = recs.find((x) => x[11] && bareDoi(x[11]) === doi);
    if (r) return r;
  }
  const t = titleKey(item.fields.title ?? "");
  const y = Number(/\d{4}/.exec(item.fields.date ?? "")?.[0] ?? 0);
  if (t.length < 12) return null;
  return recs.find((x) => titleKey(x[2]) === t && (!y || !x[4] || Math.abs(x[4] - y) <= 1)) ?? null;
}

/** Kayda katalogdaki bağlantılardan eksik olanları ekler; yeni bağlantı yoksa null. */
export function withArticleLinks(item: Item, r: ArticleRec): Item | null {
  const have = new Set((item.attachments ?? []).map((a) => a.url).filter(Boolean));
  const doi = bareDoi(item.fields.DOI ?? "");
  const t = now();
  const add = articleLinks(r)
    .filter((l) => !have.has(l.url) && !(doi && l.url === `https://doi.org/${doi}`))
    .map((l) => ({ key: newKey(), kind: "link" as const, title: l.title, url: l.url, dateAdded: t }));
  return add.length ? { ...item, attachments: [...(item.attachments ?? []), ...add] } : null;
}

/** Bir kaydın yerleşik veritabanındaki yeri ("TDV İslâm Ansiklopedisi#2525", "Künye makale kataloğu#DKR0000001"). */
export function builtinSource(item: Item): string | null {
  const m = /^Kaynak: (.+?), (?:madde|kayıt) no\. (\S+)$/m.exec(item.fields.extra ?? "");
  return m ? `${m[1]}#${m[2]}` : null;
}

// ---------------------------------------------------------------- kitap kataloğu

export const BOOK_CATALOG = "Künye kitap kataloğu";

/** Kitap kaydı (dizi): [katalog no, katkılar "Soyadı|Adı|rol;…" (rol: a yazar, e editör, t mütercim),
 *  başlık, yayınevi, yer, yıl, baskı, cilt, sayfa sayısı, ISBN, DOI, dil, doğrulama yolu, kaynaklar ("k10plus,dnb")] */
/**
 * Kaynaklar arasında ihtilaflı alanlar (W3.01): alan adı ve o alanda kaynakların verdiği değerler;
 * ilk değer kayıtta gösterilendir (kaynak önceliğiyle seçilen). Yazarlar `creators:<rol>` alanında,
 * "Soyadı, Adı; …" biçiminde. Yalnız ihtilaflı baskıda bulunur.
 */
export type BookDispute = [field: string, values: [value: string, sources: string][]];

export type BookRec = [string, string, string, string, string, string, string, string, string, string, string, string, string, string, BookDispute[]?];

export const BOOK_VERIFIED_HOW: Record<string, string> = {
  iki: "en az iki bağımsız kaynakta tutuyor",
  oclc: "çift kayıt ortak WorldCat numarasıyla doğrulandı",
  kutuphane: "kütüphane kataloğu kaydı (K10plus ya da DNB)",
  tek: "tek kaynakta, yalnız yayınevi bildirimi (ikinci bir kaynakla doğrulanmadı)",
  ihtilaf: "en az iki bağımsız kaynakta var, ama bazı alanlarda ayrılıyorlar",
};

const DISPUTE_LABEL: Record<string, string> = {
  title: "Başlık", publisher: "Yayınevi", place: "Yer", date: "Yıl", edition: "Baskı", volume: "Cilt", numPages: "Sayfa sayısı", language: "Dil",
  "creators:author": "Yazar", "creators:editor": "Editör", "creators:translator": "Çevirmen",
};
export const disputeLabel = (field: string): string => DISPUTE_LABEL[field] ?? field;

/** İhtilaflı alanlar (yoksa boş): yayımlanmış kayıtta kaynakların ayrıldığı yerler. */
export function bookDisputes(r: BookRec): BookDispute[] {
  return Array.isArray(r[14]) ? r[14].filter((d) => Array.isArray(d) && d[1]?.length > 1) : [];
}

/** "Yayınevi: A (isam) / B (k10plus)" — kullanıcıya ve kayda yazılan özet. */
export function disputeText(d: BookDispute): string {
  return `${disputeLabel(d[0])}: ${d[1].map(([v, s]) => `${v || "boş"} (${s})`).join(" / ")}`;
}

const BOOK_ROLE: Record<string, Creator["creatorType"]> = { a: "author", e: "editor", t: "translator" };

export function bookCreators(r: BookRec): Creator[] {
  return r[1] ? r[1].split(";").map((p) => {
    const [l = "", f = "", role = "a"] = p.split("|");
    const creatorType = BOOK_ROLE[role] ?? "author";
    return f ? { creatorType, lastName: l, firstName: f } : { creatorType, lastName: l };
  }) : [];
}

export function bookItem(r: BookRec): Item {
  const [id, , title, publisher, place, date, edition, volume, pages, isbn, doi, lang, how, sources] = r;
  const item = emptyItem("book", "yerlesik:kitap");
  const f = item.fields;
  f.title = title;
  if (publisher) f.publisher = publisher;
  if (place) f.place = place;
  if (date) f.date = date;
  if (edition) f.edition = edition;
  if (volume) f.volume = volume;
  if (pages) f.numPages = pages;
  if (isbn) f.ISBN = isbn;
  if (doi) f.DOI = doi;
  if (lang) f.language = lang;
  f.libraryCatalog = BOOK_CATALOG;
  f.extra = [
    `Kaynak: ${BOOK_CATALOG}, kayıt no. ${id}`,
    ...(BOOK_VERIFIED_HOW[how] ? [`Doğrulama: ${BOOK_VERIFIED_HOW[how]}`] : []),
    ...(sources ? [`Künye kaynakları: ${sources}`] : []),
    ...bookDisputes(r).map((d) => `Kaynaklar arasında ihtilaf: ${disputeText(d)}`),
  ].join("\n");
  item.creators = bookCreators(r);
  return item;
}

/** Bir kitabın dizin sözcükleri: başlık ve katkıda bulunanların adı ve soyadı. */
export function bookWords(r: BookRec): string[] {
  return indexWords(`${r[2]} ${bookCreators(r).map((c) => `${c.firstName ?? ""} ${c.lastName ?? ""}`).join(" ")}`);
}

/** Aday kitapların sıralaması: makalelerdeki gibi yazar önde, sonra başlık; eşitse dizin sırası. */
export function rankBooks(q: string, recs: readonly BookRec[]): BookRec[] {
  const words = queryWords(q).filter((w) => w.length >= 3);
  const score = (r: BookRec) => {
    const cr = bookCreators(r);
    const first = new Set(foldKey(cr[0] ? `${cr[0].firstName ?? ""} ${cr[0].lastName ?? ""}` : "").split(" "));
    const all = new Set(foldKey(cr.map((c) => `${c.firstName ?? ""} ${c.lastName ?? ""}`).join(" ")).split(" "));
    const title = new Set(foldKey(r[2]).split(" "));
    return words.reduce((s, w) => s + (first.has(w) ? 4 : all.has(w) ? 2 : title.has(w) ? 1 : 0), 0);
  };
  const named = (r: BookRec) => words.length >= 2 && words.every((w) => new Set(foldKey(bookCreators(r).map((c) => `${c.firstName ?? ""} ${c.lastName ?? ""}`).join(" ")).split(" ")).has(w));
  // İlahiyat yayınları önce; ad ve soyadıyla aranan yazarın (her sözcük yazar adında) öteki alanlardaki yayınları da onlarla birlikte.
  return recs.map((r, i) => ({ r, i, s: score(r), t: theologyBook(r) || named(r) ? 1 : 0 })).sort((a, b) => b.t - a.t || b.s - a.s || a.i - b.i).map((x) => x.r);
}

/** Katalog sonuçlarının sıralaması: ilgi (arama sırası), yazar ya da başlık (A–Z), yıl (yeni önce). */
export type CatalogSort = "ilgi" | "yazar" | "baslik" | "yil";
export const CATALOG_SORT_LABEL: Record<CatalogSort, string> = { ilgi: "İlgiye göre", yazar: "Yazara göre (A–Z)", baslik: "Başlığa göre (A–Z)", yil: "Yıla göre (yeni önce)" };

const trOrder = new Intl.Collator("tr", { sensitivity: "base", numeric: true });
/** Alfabetik sıra anahtarı: baştaki tırnak ve ayn/hemze işaretleri ile harf-i tarif ("el-", "er-" …) sayılmaz. */
export function sortKey(s: string): string {
  return s
    .trim()
    .replace(/^[\s"“”«»'ʿʾ‘’`ʻʼ([]+/, "")
    .replace(/^(?:el|er|ez|es|eş|en|et|ed|al|ad|an|ar|as|at|az|aş)[-‑]\s*/i, "")
    .replace(/[ʿʾ‘’'`ʻʼ]/g, "");
}
/** Kayıttaki ilk dört haneli yıl; yoksa null. */
const yearOf = (s: string | number | null | undefined): number | null => {
  const m = String(s ?? "").match(/\d{4}/);
  return m ? Number(m[0]) : null;
};

/**
 * Sonuçları seçilen ölçüte göre sıralar (yeni dizi; "ilgi" sırayı korur). Eşitlikte ve eksik
 * alanda (yazarsız, yılsız kayıt sona) ilgi sırası korunur.
 */
function sortBy<R>(recs: readonly R[], mode: CatalogSort, author: (r: R) => string, title: (r: R) => string, year: (r: R) => number | null): R[] {
  if (mode === "ilgi") return [...recs];
  const rows = recs.map((r, i) => ({ r, i }));
  const text = (get: (r: R) => string) => (a: { r: R; i: number }, b: { r: R; i: number }) => {
    const x = sortKey(get(a.r)), y = sortKey(get(b.r));
    return (x ? 0 : 1) - (y ? 0 : 1) || trOrder.compare(x, y);
  };
  const cmp =
    mode === "yazar" ? (a: { r: R; i: number }, b: { r: R; i: number }) => text(author)(a, b) || text(title)(a, b)
    : mode === "baslik" ? text(title)
    : (a: { r: R; i: number }, b: { r: R; i: number }) => {
        const x = year(a.r), y = year(b.r);
        return (x === null ? 1 : 0) - (y === null ? 1 : 0) || (y ?? 0) - (x ?? 0);
      };
  return rows.sort((a, b) => cmp(a, b) || a.i - b.i).map((x) => x.r);
}

export function sortBooks(recs: readonly BookRec[], mode: CatalogSort): BookRec[] {
  return sortBy(recs, mode, (r) => bookCreators(r)[0]?.lastName ?? "", (r) => r[2], (r) => yearOf(r[5]));
}

export function sortArticles(recs: readonly ArticleRec[], mode: CatalogSort): ArticleRec[] {
  return sortBy(recs, mode, (r) => articleAuthors(r)[0]?.[0] ?? "", (r) => r[2], (r) => yearOf(r[4]));
}
