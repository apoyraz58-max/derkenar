import { describe, expect, it } from "vitest";
import { filterTasks, newTask, openTaskReport, readTasks, taskTitle, type Gorev } from "../src/core/gorev.js";
import { emptyState, parseState, documentState } from "../src/core/docstate.js";

const t = (id: string, over: Partial<Gorev> = {}): Gorev => ({ ...newTask({ type: "kaynak", priority: "orta", snippet: `metin ${id}`, place: "metin" }, `2026-12-0${id.length}`, id), ...over });

describe("kaynaklandırma görevleri", () => {
  it("bozuk kaydı atar, eksik alanı uydurmadan tamamlar", () => {
    const raw = [t("a", { bookmark: "_KunyeG_x" }), { id: "b", type: "yok", snippet: "" }, null, { id: "c", type: "sayfa", snippet: "s", priority: "?", bookmark: "Kotu" }];
    const r = readTasks(raw);
    expect(r.map((x) => x.id)).toEqual(["a", "c"]);
    expect(r[1]).toEqual({ id: "c", type: "sayfa", priority: "orta", status: "acik", snippet: "s", place: "metin", created: "" });
    expect(readTasks("x")).toEqual([]);
  });

  it("türe, önceliğe, duruma ve bölüme göre süzer; açık ve yüksek öncelik önce", () => {
    const list = [t("a", { priority: "dusuk" }), t("bb", { priority: "yuksek", type: "sayfa", section: "Giriş" }), t("ccc", { status: "tamam" })];
    expect(filterTasks(list, {}).map((x) => x.id)).toEqual(["bb", "a", "ccc"]);
    expect(filterTasks(list, { status: "acik", type: "kaynak" }).map((x) => x.id)).toEqual(["a"]);
    expect(filterTasks(list, { section: "Giriş" }).map((x) => x.id)).toEqual(["bb"]);
    expect(filterTasks(list, { priority: "yuksek" }).map((x) => x.id)).toEqual(["bb"]);
  });

  it("teslim öncesi açık görev raporu", () => {
    expect(openTaskReport(undefined)).toBe("");
    expect(openTaskReport([t("a", { status: "tamam" })])).toBe("");
    expect(openTaskReport([t("a"), t("bb", { priority: "yuksek", type: "nispet" }), t("c")])).toBe("3 açık kaynaklandırma görevi (1 yüksek öncelikli): 2 × kaynak bulunacak, 1 × müellif/eser nispeti doğrulanacak.");
    expect(taskTitle(t("a", { note: "Beyrut baskısı" }))).toBe("Kaynak bulunacak: Beyrut baskısı");
  });

  it("belge ayarında saklanır ve yeniden okunur", () => {
    const s = emptyState();
    s.tasks = [t("a", { bookmark: "_KunyeG_1" })];
    const back = parseState(JSON.stringify(documentState(s)));
    expect(readTasks(back.tasks)).toEqual(s.tasks);
  });
});
