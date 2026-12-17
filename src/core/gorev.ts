/**
 * Kaynaklandırma görevleri (W2.05): what is still to be done for a passage, kept in the
 * document's Künye setting and tied to a place in the text by a hidden bookmark (yapi.ts).
 * Pure: the model, reading old or damaged data, filters and the open-task report.
 */

export const GOREV_TURLERI = {
  "kaynak": "Kaynak bulunacak",
  "sayfa": "Sayfa doğrulanacak",
  "baski": "Baskı kontrol edilecek",
  "ibare": "İbare kontrol edilecek",
  "tercume": "Tercüme yapılacak",
  "karsit": "Karşıt görüş araştırılacak",
  "literatur": "Literatür genişletilecek",
  "nispet": "Müellif/eser nispeti doğrulanacak",
} as const;

export type GorevTuru = keyof typeof GOREV_TURLERI;
export type Oncelik = "yuksek" | "orta" | "dusuk";
export type GorevDurum = "acik" | "tamam";

export const ONCELIK: Record<Oncelik, string> = { yuksek: "Yüksek", orta: "Orta", dusuk: "Düşük" };

export interface Gorev {
  id: string;
  type: GorevTuru;
  priority: Oncelik;
  status: GorevDurum;
  /** The user's own words (optional). */
  note?: string;
  /** Hidden bookmark (_KunyeG_…); absent where Word cannot add bookmarks. */
  bookmark?: string;
  /** The anchored text when the task was made, to tell a changed or deleted place. */
  snippet: string;
  place: "metin" | "dipnot" | "sonnot";
  /** The citation the cursor was in, if any (its permanent id). */
  citation?: string;
  /** Section heading at the last reading (yapi.readStructure). */
  section?: string;
  created: string;
  done?: string;
}

const TYPES = new Set(Object.keys(GOREV_TURLERI));
const PRIOS = new Set(["yuksek", "orta", "dusuk"]);

/** Tasks from the document setting; damaged entries are dropped, never guessed. */
export function readTasks(raw: unknown): Gorev[] {
  if (!Array.isArray(raw)) return [];
  const out: Gorev[] = [];
  for (const t of raw) {
    if (!t || typeof t !== "object") continue;
    const g = t as Record<string, unknown>;
    if (typeof g.id !== "string" || !TYPES.has(g.type as string) || typeof g.snippet !== "string") continue;
    out.push({
      id: g.id,
      type: g.type as GorevTuru,
      priority: PRIOS.has(g.priority as string) ? (g.priority as Oncelik) : "orta",
      status: g.status === "tamam" ? "tamam" : "acik",
      snippet: g.snippet,
      place: g.place === "dipnot" || g.place === "sonnot" ? g.place : "metin",
      created: typeof g.created === "string" ? g.created : "",
      ...(typeof g.note === "string" && g.note ? { note: g.note } : {}),
      ...(typeof g.bookmark === "string" && g.bookmark.startsWith("_KunyeG_") ? { bookmark: g.bookmark } : {}),
      ...(typeof g.citation === "string" ? { citation: g.citation } : {}),
      ...(typeof g.section === "string" ? { section: g.section } : {}),
      ...(typeof g.done === "string" ? { done: g.done } : {}),
    });
  }
  return out;
}

export function newTask(fields: Omit<Gorev, "id" | "status" | "created">, at: string, id: string): Gorev {
  return { ...fields, id, status: "acik", created: at };
}

export interface GorevFiltre {
  type?: GorevTuru | "";
  priority?: Oncelik | "";
  status?: GorevDurum | "";
  section?: string;
}

const RANK: Record<Oncelik, number> = { yuksek: 0, orta: 1, dusuk: 2 };

/** Open first, then by priority, then oldest first. */
export function filterTasks(tasks: readonly Gorev[], f: GorevFiltre): Gorev[] {
  return tasks
    .filter((t) => (!f.type || t.type === f.type) && (!f.priority || t.priority === f.priority) && (!f.status || t.status === f.status) && (!f.section || t.section === f.section))
    .sort((a, b) => (a.status === b.status ? 0 : a.status === "acik" ? -1 : 1) || RANK[a.priority] - RANK[b.priority] || a.created.localeCompare(b.created));
}

export function taskTitle(t: Gorev): string {
  return `${GOREV_TURLERI[t.type]}${t.note ? `: ${t.note}` : ""}`;
}

/** "3 açık görev (1 yüksek öncelikli): 2 kaynak bulunacak, 1 sayfa doğrulanacak." or "". */
export function openTaskReport(tasks: readonly Gorev[] | undefined): string {
  const open = (tasks ?? []).filter((t) => t.status === "acik");
  if (!open.length) return "";
  const by = new Map<GorevTuru, number>();
  for (const t of open) by.set(t.type, (by.get(t.type) ?? 0) + 1);
  const high = open.filter((t) => t.priority === "yuksek").length;
  return `${open.length} açık kaynaklandırma görevi${high ? ` (${high} yüksek öncelikli)` : ""}: ${[...by].map(([k, n]) => `${n} × ${GOREV_TURLERI[k].toLocaleLowerCase("tr")}`).join(", ")}.`;
}
