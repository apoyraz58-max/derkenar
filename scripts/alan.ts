/**
 * Yerleşik katalog kayıtlarının bilim alanı (derlemede, scripts/builtin.ts'in çıktısı üzerinden):
 *
 *   <out>/makale/alan.json, <out>/kitap/alan.json   {count, f: "ssmi-…"}  (src/core/alan.ts)
 *
 * 1. Adı tek bir alanı gösteren dergiler ("… Tıp Fakültesi Dergisi") o alanı alır.
 * 2. Onların başlıklarındaki sözcüklerin alanlara dağılımı öğrenilir (çok terimli Naif Bayes; dış veri ya da servis yok).
 * 3. Öteki dergiler, kitaplar ve kuşkulu durumlar başlıkla (ve derginin öteki başlıklarıyla) sınıflanır; yeterince emin
 *    olunmazsa "-" kalır.
 * 4. İlahiyat sözcükleri taşıyan kayıt her zaman ilahiyattır; tıp/fen dergisindeki beşerî konulu başlık (tıp tarihi …) "-" kalır.
 * Aynı girdi hep aynı sonucu verir.
 */
import { gunzipSync } from "node:zlib";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { type ArticleMeta, type ArticleRec, type BookRec, foldKey, theologyArticle, theologyBook } from "../src/core/builtin.js";
import { FIELD_KEYS, type Field, NOT_HUMANITIES, UNKNOWN, fieldOfVenue } from "../src/core/alan.js";

const N = FIELD_KEYS.length;
/** Yabancı dildeki bağlaç ve edatlar: dergilerin dilini gösterir, alanı değil. */
const EMPTY = new Set("the and for with from into its are was were that this than their our between among under over after before during through about upon not but one two new der die das und von den dem des mit fur aus zur zum ein eine auf bei les des aux par pour dans sur une est avec bir ile icin uzerine ve ya da olarak olan gibi kadar gore".split(" "));
/** Türkçe çekim ekleri için sözcüğün ilk altı harfi. */
export const titleWords = (title: string): string[] => [...new Set(foldKey(title).split(" ").filter((w) => w.length >= 3 && !EMPTY.has(w) && !/^\d+$/.test(w)).map((w) => w.slice(0, 6)))];

export class TitleModel {
  private counts = new Map<string, Uint32Array>();
  private totals = new Float64Array(N);
  add(title: string, field: Field): void {
    const k = FIELD_KEYS.indexOf(field);
    for (const w of titleWords(title)) {
      let c = this.counts.get(w);
      if (!c) this.counts.set(w, (c = new Uint32Array(N)));
      c[k]!++;
      this.totals[k]!++;
    }
  }
  /** Başlıkta alanı öğrenilmiş kaç sözcük var. */
  known(title: string): number {
    return titleWords(title).filter((w) => (this.counts.get(w)?.reduce((a, b) => a + b, 0) ?? 0) >= 20).length;
  }
  /** Alanların olasılığı (toplamı 1). `prior`: derginin öteki başlıklarından gelen dağılım. */
  scores(title: string, prior?: ArrayLike<number>): Float64Array {
    const s = new Float64Array(N);
    const V = this.counts.size;
    for (let k = 0; k < N; k++) s[k] = Math.log(prior ? prior[k]! : 1 / N);
    for (const w of titleWords(title)) {
      const c = this.counts.get(w);
      if (!c || c.reduce((a, b) => a + b, 0) < 5) continue;
      for (let k = 0; k < N; k++) s[k]! += Math.log((c[k]! + 0.5) / (this.totals[k]! + 0.5 * V));
    }
    const top = Math.max(...s);
    let sum = 0;
    for (let k = 0; k < N; k++) sum += s[k] = Math.exp(s[k]! - top);
    for (let k = 0; k < N; k++) s[k]! /= sum;
    return s;
  }
}

const best = (s: ArrayLike<number>): number => {
  let b = 0;
  for (let k = 1; k < N; k++) if (s[k]! > s[b]!) b = k;
  return b;
};
const HARD = new Set<string>(NOT_HUMANITIES);
/** Beşerî ve sosyal alanların toplam olasılığı. */
const humane = (s: ArrayLike<number>): number => FIELD_KEYS.reduce((a, f, k) => a + (HARD.has(f) ? 0 : s[k]!), 0);
/** Yazılacak en küçük olasılık; gizlenmesi beklenen alanlarda daha sıkı. */
const SURE = 0.9;
const SURE_HARD = 0.98;

export function train(recs: readonly ArticleRec[], skip: (venue: string) => boolean = () => false): { model: TitleModel; label: (r: ArticleRec) => Field | null } {
  const byVenue = new Map<string, Field | null>();
  const venueField = (r: ArticleRec) => {
    const v = String(r[3] ?? "");
    if (!byVenue.has(v)) byVenue.set(v, theologyArticle(["", "", "", v] as unknown as ArticleRec) ? "i" : fieldOfVenue(v));
    return byVenue.get(v)!;
  };
  const model = new TitleModel();
  for (const r of recs) {
    const f = venueField(r);
    if (f && !skip(String(r[3] ?? ""))) model.add(r[2] ?? "", f);
  }
  return { model, label: venueField };
}

export function decide(s: ArrayLike<number>): string {
  const k = best(s);
  return s[k]! >= (HARD.has(FIELD_KEYS[k]!) ? SURE_HARD : SURE) ? FIELD_KEYS[k]! : UNKNOWN;
}

/** Alanı adından anlaşılmayan dergilerin başlıklarının ortalama dağılımı. */
export function venuePriors(recs: readonly ArticleRec[], model: TitleModel, unlabelled: (r: ArticleRec) => boolean): Map<string, Float64Array> {
  const out = new Map<string, Float64Array>();
  for (const r of recs) {
    if (!unlabelled(r)) continue;
    const v = String(r[3] ?? "");
    let p = out.get(v);
    if (!p) out.set(v, (p = new Float64Array(N).fill(0.5)));
    const s = model.scores(r[2] ?? "");
    for (let k = 0; k < N; k++) p[k]! += s[k]!;
  }
  for (const p of out.values()) {
    const sum = p.reduce((a, b) => a + b, 0);
    for (let k = 0; k < N; k++) p[k]! /= sum;
  }
  return out;
}

export function articleFields(recs: readonly ArticleRec[], trained = train(recs)): string {
  const { model, label } = trained;
  const priors = venuePriors(recs, model, (r) => !label(r));
  return recs.map((r) => {
    if (theologyArticle(r)) return "i";
    const f = label(r);
    if (f) return HARD.has(f) && humane(model.scores(r[2] ?? "")) > 0.5 ? UNKNOWN : f;
    return decide(model.scores(r[2] ?? "", priors.get(String(r[3] ?? ""))));
  }).join("");
}

/** Kitap kataloğunun çoğu beşerî ve edebî eserdir: tıp/fen saymak için başlığın bunu ağır basarak söylemesi gerekir. */
const BOOK_PRIOR = FIELD_KEYS.map((f) => (HARD.has(f) ? 0.01 : 0.97 / (N - HARD.size)));

export function bookFields(recs: readonly BookRec[], model: TitleModel): string {
  return recs.map((r) => {
    // ISAM'dan yalnız din sınıfı ve İslam hukuku toplanır (src/catalog/sources/isam.ts).
    if (theologyBook(r) || String(r[13] ?? "").split(",").includes("isam")) return "i";
    const f = fieldOfVenue(String(r[3] ?? ""));
    const s = model.scores(r[2] ?? "", BOOK_PRIOR);
    if (f && HARD.has(f)) return humane(s) > 0.5 ? UNKNOWN : f;
    // "Kalp Ağrısı" (roman): iki sözcüklük başlık tıp dergilerinin sözcükleriyle de kurulabilir.
    const d = decide(s);
    return HARD.has(d) && model.known(r[2] ?? "") < 3 ? UNKNOWN : d;
  }).join("");
}

/**
 * Kayıtlar, derlenmiş katalogdaki numaralarıyla. Binlerce küçük parçayı okumak yerine kaynak dosyalardan, paketleyicinin
 * sırasıyla (ilahiyat kayıtları önce) kurulur; sıranın aynı olduğu parçalardan örnekle denetlenir, değilse derleme durur.
 */
function readRecords<R extends readonly unknown[]>(root: URL, out: URL, name: string, first: (r: R) => boolean): R[] | null {
  const dir = new URL(`${name}/`, out);
  if (!existsSync(new URL("meta.json", dir))) return null;
  const meta = JSON.parse(readFileSync(new URL("meta.json", dir), "utf8")) as ArticleMeta;
  const src = new URL("data/builtin/", root);
  const no = (f: string) => Number(/\d+/.exec(f)?.[0] ?? 0);
  const all = readdirSync(src).filter((f) => new RegExp(`^${name}(-\\d+)?\\.jsonl\\.gz$`).test(f)).sort((a, b) => no(a) - no(b))
    .flatMap((f) => gunzipSync(readFileSync(new URL(f, src))).toString("utf8").split("\n")).filter((l) => l.trim()).map((l) => JSON.parse(l) as R);
  const head: R[] = [];
  const rest: R[] = [];
  for (const r of all) (first(r) ? head : rest).push(r);
  const recs = head.concat(rest);
  const chunks = Math.ceil(meta.count / meta.per);
  const edge = Math.floor(head.length / meta.per);
  const step = Math.max(1, Math.floor(chunks / 40));
  const wrong = recs.length !== meta.count || [edge, chunks - 1, ...Array.from({ length: Math.ceil(chunks / step) }, (_, i) => i * step)].some((n) => {
    const c = JSON.parse(readFileSync(new URL(`${meta.records ?? "r"}/${n}.json`, dir), "utf8")) as R[];
    return c.some((r, i) => r[0] !== recs[n * meta.per + i]?.[0]);
  });
  if (wrong) throw new Error(`${name}: kayıt sırası derlenmiş katalogla aynı değil (scripts/builtin.ts sırası değişmiş olabilir)`);
  return recs;
}

export function writeFields(root: URL, out: URL): string[] {
  const articles = readRecords<ArticleRec>(root, out, "makale", theologyArticle);
  if (!articles) return [];
  const notes: string[] = [];
  const trained = train(articles);
  const write = (name: string, f: string) => {
    writeFileSync(new URL(`${name}/alan.json`, out), JSON.stringify({ count: f.length, f }));
    const n: Record<string, number> = {};
    for (const c of f) n[c] = (n[c] ?? 0) + 1;
    notes.push(`Alan (${name}): ${Object.entries(n).sort((a, b) => b[1] - a[1]).map(([k, v]) => `${k} %${((100 * v) / f.length).toFixed(1)}`).join(", ")}`);
  };
  write("makale", articleFields(articles, trained));
  const books = readRecords<BookRec>(root, out, "kitap", theologyBook);
  if (books) write("kitap", bookFields(books, trained.model));
  return notes;
}
