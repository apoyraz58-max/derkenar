/**
 * Aynı eserin birden çok neşri, tahkiki, tercümesi ya da baskısı aynı belgede kullanıldığında
 * sonraki (kısa) atıflarda ayırt edici unsur (İSNAD 2, v1.6):
 *
 * - § 2.8 Kitap-Neşir (s. 74): farklı neşirler → "nşr. Neşredenin adı"
 *   ("Teftâzânî, Şerḥu’l-ʿAḳāʾid, nşr. Ahmed Hicâzî es-Sekkā, 73.").
 * - § 2.9 Kitap-Tahkik (s. 75): farklı tahkikler → "thk. Muhakkikin adı"
 *   ("Saffâr, Telḫîṣü’l-edille, thk. Angelika Brodersen, 2/52.").
 * - Farklı tercümeler → "çev. Mütercimin adı" (aynı ilkenin tercümeye uygulanışı).
 * - Aynı neşir/tahkikin farklı baskıları: kılavuzda açık kural yok; basım yılı, o da aynıysa
 *   basım numarası parantez içinde ("Gazzâlî, el-Müstaṣfâ (1993), 125."). Kullanıcı kararı.
 *
 * Yalnız kısa atıfları aynı çıkacak kitaplar (aynı müellif soyadları ve kısa başlık) arasında
 * çalışır; tek neşir kullanılmışsa hiçbir şey eklenmez. İlk atıf ve kaynakça değişmez: her baskı
 * zaten ayrı kayıttır ve ilk atıfta tam künyesiyle yazılır. Kayıtlar değiştirilmez; işaret yalnız
 * citeproc'a verilen görünümdedir (CSL `references`: rol ve ad; `annote`: baskı).
 */
import { foldText } from "./isnadstyle.js";
import type { CslItem } from "./types.js";
import type { Creator, Item } from "./zotero.js";

type Role = "nasir" | "muhakkik" | "translator";
const ROLES: readonly Role[] = ["nasir", "muhakkik", "translator"];
const LABEL: Record<"tr" | "en", Record<Role, string>> = {
  tr: { nasir: "nşr.", muhakkik: "thk.", translator: "çev." },
  en: { nasir: "ed.", muhakkik: "critical ed.", translator: "trans." },
};
const ROLE_ALIASES: Record<Role, readonly string[]> = { nasir: ["nasir"], muhakkik: ["muhakkik", "seriesEditor"], translator: ["translator"] };

export interface EditionMark {
  /** "nşr. Ahmed Hicâzî es-Sekkā": kısa başlıktan sonra virgülle. */
  role?: string;
  /** "1993" ya da "1993, 2. Basım": kısa başlıktan sonra parantez içinde. */
  print?: string;
}

const nameText = (c: Creator) => (c.name ?? [c.firstName, c.lastName].filter(Boolean).join(" ")).trim();

function namesText(list: readonly Creator[], english: boolean): string {
  const names = list.map(nameText).filter(Boolean);
  return names.length > 3 ? `${names[0]} ${english ? "et al." : "vd."}` : names.join(" - ");
}

/** Kısa atıfta görünen: müellif soyadları + kısa başlık (citeproc'a verilen görünümden). */
function shortKey(csl: CslItem): string | null {
  if (csl.type !== "book") return null;
  const authors = (csl.author ?? []).map((n) => foldText(String(n.family ?? n.literal ?? ""))).filter(Boolean);
  const title = foldText(String(csl["title-short"] ?? csl.title ?? ""));
  return authors.length && title ? `${authors.join("|")}#${title}` : null;
}

function yearText(csl: CslItem): string {
  const d = csl.issued as { literal?: string; raw?: string; "date-parts"?: (number | string)[][] } | undefined;
  if (!d) return "";
  if (d.literal) return d.literal.trim();
  if (d.raw) return d.raw.trim();
  return String(d["date-parts"]?.[0]?.[0] ?? "");
}

function editionText(csl: CslItem, english: boolean): string {
  const e = String(csl.edition ?? "").trim();
  if (!e) return "";
  return /^\d+$/.test(e) ? (english ? `${e}. ed.` : `${e}. Basım`) : e;
}

const counts = (xs: readonly string[]) => xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>());

/**
 * Belgede atıf yapılan kayıtlar için ayırt edici işaretler. `csl` citeproc'a gidecek görünüm,
 * `items` Künye kayıtlarıdır (rollerin tam adları buradan).
 */
export function editionMarks(items: Record<string, Item>, csl: Record<string, CslItem>, cited: Iterable<string>, english = false): Map<string, EditionMark> {
  const groups = new Map<string, string[]>();
  for (const id of new Set(cited)) {
    const view = csl[id];
    const key = view && items[id] ? shortKey(view) : null;
    if (!key) continue;
    groups.set(key, [...(groups.get(key) ?? []), id]);
  }
  const out = new Map<string, EditionMark>();
  const labels = LABEL[english ? "en" : "tr"];
  for (const ids of groups.values()) {
    if (ids.length < 2) continue;
    const role = new Map<string, string>();
    for (const id of ids) {
      for (const r of ROLES) {
        const people = items[id]!.creators.filter((c) => ROLE_ALIASES[r].includes(c.creatorType));
        if (people.length) {
          role.set(id, `${labels[r]} ${namesText(people, english)}`);
          break;
        }
      }
    }
    // Rolü ve adı bu grupta tek olan: "thk. Ad". Aynı muhakkikin baskıları ya da rolsüz baskılar: yıl.
    const roleCount = counts([...role.values()]);
    const byPrint = ids.filter((id) => !(role.has(id) && roleCount.get(role.get(id)!) === 1));
    for (const id of ids) if (!byPrint.includes(id)) out.set(id, { role: role.get(id)! });
    if (!byPrint.length) continue;
    const years = new Map(byPrint.map((id) => [id, yearText(csl[id]!)]));
    const yearCount = counts([...years.values()]);
    for (const id of byPrint) {
      const year = years.get(id)!;
      const print = year && yearCount.get(year) === 1 ? year : [year, editionText(csl[id]!, english)].filter(Boolean).join(", ");
      if (print) out.set(id, { print });
    }
  }
  return out;
}

/** İşaretleri citeproc görünümüne yazar; önceki işaretleri siler. */
export function applyEditionMarks(csl: Record<string, CslItem>, marks: ReadonlyMap<string, EditionMark>): void {
  for (const [id, item] of Object.entries(csl)) {
    delete item.references;
    delete item.annote;
    const m = marks.get(id);
    if (m?.role) item.references = m.role;
    if (m?.print) item.annote = m.print;
  }
}
