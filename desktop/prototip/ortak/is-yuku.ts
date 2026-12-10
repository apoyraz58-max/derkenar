/**
 * İki kabuğun (Electron, Tauri) ve Node'un aynı biçimde çalıştırdığı iş yükü: Künye çekirdeği
 * değiştirilmeden kullanılır. Çıktının özeti üç ortamda karşılaştırılır (motor eşliği).
 */
import { commitPlan, planRefresh } from "../../../src/core/docstate.js";
import { Renderer } from "../../../src/core/engine.js";
import { htmlToText } from "../../../src/core/html.js";
import { SearchIndex } from "../../../src/core/search.js";
import { library, thesis } from "../../../bench/lib/corpus.js";

export interface Report {
  ortam: string;
  atif: number;
  kaynakca: number;
  ozet: string;
  ornek: string[];
  sureMs: { motor: number; atiflar: number; arama: number; aramaDizini: number };
  aramaSonuc: number;
}

/** FNV-1a 32 bit: çıktının ortamlar arası karşılaştırılması için. */
export function fnv(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

export function runWorkload(style: string, locales: (l: string) => string | undefined, ortam: string, now: () => number): Report {
  let t = now();
  const renderer = new Renderer(style, locales);
  const motor = now() - t;
  const th = thesis({ citations: 300 });
  t = now();
  const plan = planRefresh(th.state, th.found, renderer);
  commitPlan(th.state, plan);
  const bib = renderer.bibliography()?.entries ?? [];
  const atiflar = now() - t;
  const notes = th.found.map((f) => htmlToText(th.state.rendered[f.id] ?? ""));
  const entries = bib.filter((e) => !e.heading).map((e) => htmlToText(e.html));
  const lib = library(10_000, 3);
  t = now();
  const idx = new SearchIndex(lib);
  const aramaDizini = now() - t;
  t = now();
  const hits = idx.search("maturidi tevhid", 20);
  const arama = now() - t;
  return {
    ortam, atif: notes.length, kaynakca: entries.length, ozet: fnv([...notes, ...entries].join("\n")),
    ornek: notes.slice(0, 3), sureMs: { motor, atiflar, arama, aramaDizini }, aramaSonuc: hits.length,
  };
}
