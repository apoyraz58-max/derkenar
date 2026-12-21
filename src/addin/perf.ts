/**
 * The pane's measurement record (performance laboratory, docs/BENCHMARKS.md).
 *
 * It separates Künye's own work from Word's: every Word.run is timed, and
 * inside it the time spent waiting on context.sync() (the round trip to
 * Word) is counted apart. Operations (refresh, insert, search, start-up)
 * write a span with their total, their Word share and their own details.
 *
 * Always on, cheap (a few performance.now() calls per Word call), kept in
 * memory only (the last 2.000 spans), never sent anywhere. The Bilgi tab can
 * copy it as JSON for a real-Word measurement; the fake-Word harness reads
 * it from window.__kunyePerf.
 */

export interface Span {
  readonly name: string;
  /** ms since the pane's page started loading. */
  readonly at: number;
  /** Total wall time, ms. */
  readonly ms: number;
  /** Of that, waiting on Word (context.sync), ms. */
  readonly wordMs: number;
  /** Round trips to Word (context.sync calls). */
  readonly syncs: number;
  readonly detail?: Readonly<Record<string, number | string>>;
}

// 2.000: a long real-Word session (typing with the watcher on, then the scenario steps) fits.
const MAX = 2000;
const spans: Span[] = [];
/** Running totals since the pane opened: what any span can take a difference of. */
export const clock = { wordMs: 0, syncs: 0, runs: 0 };

export function record(span: Span): void {
  spans.push(span);
  if (spans.length > MAX) spans.splice(0, spans.length - MAX);
}

/** Times an operation; Word time and round trips are the difference of the running totals. */
export async function measure<T>(name: string, fn: () => Promise<T>, detail?: (result: T) => Record<string, number | string>): Promise<T> {
  const t0 = performance.now();
  const w0 = clock.wordMs;
  const s0 = clock.syncs;
  const result = await fn();
  record({ name, at: Math.round(t0), ms: performance.now() - t0, wordMs: clock.wordMs - w0, syncs: clock.syncs - s0, ...(detail ? { detail: detail(result) } : {}) });
  return result;
}

/** A point in time (start-up steps), as a zero-length span. */
export function mark(name: string, detail?: Record<string, number | string>): void {
  record({ name, at: Math.round(performance.now()), ms: 0, wordMs: clock.wordMs, syncs: clock.syncs, ...(detail ? { detail } : {}) });
}

type Run = (...args: unknown[]) => Promise<unknown>;

/**
 * Wraps Word.run once: the batch function gets a context whose sync() is
 * timed. Works the same with Office.js and with the test harness's fake.
 */
export function instrumentWord(): void {
  const w = (globalThis as { Word?: { run: Run; __kunyePerf?: true } }).Word;
  if (!w || w.__kunyePerf) return;
  const original = w.run.bind(w) as Run;
  w.run = (...args: unknown[]) => {
    const i = args.length - 1;
    const batch = args[i];
    if (typeof batch === "function") {
      args[i] = (context: { sync: ((...args: unknown[]) => Promise<unknown>) & { __timed?: true } }) => {
        // Office.js gives every run a new context; a reused one (the test harness's fake) is
        // timed once only, else the wrappers would stack and count each round trip many times.
        if (context.sync.__timed) return (batch as (c: unknown) => unknown)(context);
        const sync = context.sync.bind(context);
        // Word.run can pass its batch result through a final sync(value).
        context.sync = Object.assign(async (...values: unknown[]) => {
          const t = performance.now();
          try {
            return await sync(...values);
          } finally {
            clock.wordMs += performance.now() - t;
            clock.syncs++;
          }
        }, { __timed: true as const });
        return (batch as (c: unknown) => unknown)(context);
      };
    }
    clock.runs++;
    return original(...args);
  };
  w.__kunyePerf = true;
}

/** The record as JSON: environment and spans (no document text, no library data). */
export function perfReport(version: string): string {
  const nav = navigator as Navigator & { deviceMemory?: number };
  const mem = (performance as Performance & { memory?: { usedJSHeapSize: number; totalJSHeapSize: number } }).memory;
  return JSON.stringify(
    {
      version,
      date: new Date().toISOString(),
      // Wall clock of "at" 0, to line spans up with the real-Word measurement tool's record.
      timeOrigin: new Date(performance.timeOrigin).toISOString(),
      userAgent: nav.userAgent,
      platform: (() => {
        try {
          return `${Office.context.diagnostics.platform} ${Office.context.diagnostics.version}`;
        } catch {
          return "?";
        }
      })(),
      cores: nav.hardwareConcurrency,
      deviceMemoryGb: nav.deviceMemory,
      heapMb: mem ? Math.round(mem.usedJSHeapSize / 2 ** 20) : undefined,
      totals: { ...clock },
      spans,
    },
    null,
    1,
  );
}

(globalThis as { __kunyePerf?: unknown }).__kunyePerf = { spans, clock, clear: () => spans.splice(0) };
