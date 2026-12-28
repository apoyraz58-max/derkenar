/**
 * Klavye kısayolu manifesti (W1.04 prototipi, `manifest-kisayol.xml`).
 *
 * Word kısayolu yalnız paylaşılan çalışma zamanında (SharedRuntime 1.1) bir
 * işleve bağlar. O manifestte şerit, bağlam menüsü ve kısayollar bölmeyi yeni
 * adresle yeniden yüklemez; hepsi bu sayfada çalışan işlevlerdir. Şeritteki her
 * "taskpane.html?…" düğmesi derlemede `go_<sorgunun onaltılık yazımı>` işlevine
 * çevrilir (scripts/build.mjs), bölme aynı adları burada kaydeder. Olağan
 * manifestte bu işlevleri hiçbir şey çağırmaz.
 */

/** Şeritteki bölme adreslerinin sorguları; manifest.template.xml ile aynı olduğunu test denetler. */
export const RIBBON_QUERIES = [
  "?action=abbr", "?action=bib", "?action=check-doc", "?action=check-lib", "?action=export", "?action=help", "?action=import",
  "?action=info", "?action=insert", "?action=library", "?action=new", "?action=prefs", "?action=refresh", "?action=terms", "?action=titles", "?action=unlink",
  "?vefeyat=1&action=clearSpelling", "?vefeyat=1&action=dia", "?vefeyat=1&action=insert", "?vefeyat=1&action=noproof",
  "?vefeyat=1&action=prefer", "?vefeyat=1&action=shading", "?vefeyat=1&action=spelling",
  "?vefeyat=1&tool=dizin", "?vefeyat=1&tool=dizinkaldir", "?vefeyat=1&tool=dizinsil", "?vefeyat=1&tool=rapor", "?vefeyat=1&tool=temizlik", "?vefeyat=1&tool=tutarlilik",
  "?vefeyat=1&view=ara", "?vefeyat=1&view=denetim", "?vefeyat=1&view=devam", "?vefeyat=1&view=dokum", "?vefeyat=1&view=gecmis", "?vefeyat=1&view=istisna",
  "?vefeyat=1&view=kapsam", "?vefeyat=1&view=kaynak", "?vefeyat=1&view=kimlik", "?vefeyat=1&view=saglik", "?vefeyat=1&view=tercihler", "?vefeyat=1&view=toplu",
] as const;

/** Bir sorgunun işlev adı: Office işlev adları harf, rakam ve alt çizgiden oluşur. */
export function goName(query: string): string {
  return `go_${[...new TextEncoder().encode(query)].map((b) => b.toString(16).padStart(2, "0")).join("")}`;
}

/** Kısayol işlevleri (manifest/shortcuts.json "actions" ile aynı kimlikler). */
export const SHORTCUT_ACTIONS = {
  kunye_atif: "Atıf penceresi",
  kunye_duzenle: "İmleçteki atıfı düzenle",
  kunye_son: "Son kaynağı an",
  kunye_kaynakca: "Kaynakçayı güncelle",
  kunye_denetim: "Belgeyi denetle",
  vefeyat_ara: "Şahıs ara (Vefeyât)",
  vefeyat_ekle: "Ölüm tarihi ekle (Vefeyât)",
} as const;
export type ShortcutAction = keyof typeof SHORTCUT_ACTIONS;

type CommandEvent = { completed: () => void } | undefined;
type OfficeActions = { associate: (name: string, f: (e: CommandEvent) => void) => void };

function register(name: string, handler: (event: CommandEvent) => void): void {
  // Eski işlev dosyaları adı window üzerinde arar; yeniler Office.actions.associate kullanır.
  (window as unknown as Record<string, unknown>)[name] = handler;
  try {
    (Office as unknown as { actions?: OfficeActions }).actions?.associate(name, handler);
  } catch {
    // İşlev çalıştıramayan bir çalışma zamanı (olağan manifest).
  }
}

/**
 * Şerit ve kısayol işlevlerini kaydeder. Office.onReady içinde, ilk beklemeden
 * önce çağrılır: Word işlevi çalışma zamanını başlattığı anda arar.
 * Her işlev önce bölmeyi gösterir, Word'e "bitti" der, işi sonra yapar
 * (uzun bir güncelleme Word'ün komut zaman aşımına takılmaz).
 */
export function registerFunctions(ready: Promise<void>, dispatch: (query: string) => Promise<void>, shortcut: (action: ShortcutAction) => Promise<void>): void {
  const run = (task: () => Promise<void>) => (event: CommandEvent) => {
    const addin = (Office as unknown as { addin?: { showAsTaskpane: () => Promise<void> } }).addin;
    void (addin?.showAsTaskpane() ?? Promise.resolve())
      .catch(() => undefined)
      .then(() => event?.completed());
    void ready.then(task).catch(() => undefined);
  };
  for (const query of RIBBON_QUERIES) register(goName(query), run(() => dispatch(query)));
  for (const action of Object.keys(SHORTCUT_ACTIONS) as ShortcutAction[]) register(action, run(() => shortcut(action)));
}
