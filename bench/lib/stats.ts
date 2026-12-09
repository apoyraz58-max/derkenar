/**
 * Summary statistics for a list of samples (ms, bytes …). P99 is given only
 * when there are at least 100 samples; below that it would be the maximum
 * under another name.
 */
export interface Summary {
  readonly n: number;
  readonly mean: number;
  readonly p50: number;
  readonly p95: number | null;
  readonly p99: number | null;
  readonly min: number;
  readonly max: number;
}

/** Nearest-rank percentile of sorted samples. */
export function percentile(sorted: readonly number[], p: number): number {
  if (!sorted.length) return NaN;
  const rank = Math.ceil((p / 100) * sorted.length);
  return sorted[Math.min(sorted.length, Math.max(1, rank)) - 1]!;
}

export function summarize(samples: readonly number[]): Summary {
  const s = [...samples].sort((a, b) => a - b);
  const n = s.length;
  const round = (x: number) => Math.round(x * 100) / 100;
  return {
    n,
    mean: round(s.reduce((a, b) => a + b, 0) / (n || 1)),
    p50: round(percentile(s, 50)),
    // With fewer than 20 samples P95 is the maximum; it is still shown, the table says n.
    p95: n >= 2 ? round(percentile(s, 95)) : null,
    p99: n >= 100 ? round(percentile(s, 99)) : null,
    min: round(s[0] ?? NaN),
    max: round(s[n - 1] ?? NaN),
  };
}

/** "1.234" (Turkish thousands), ms with no decimals above 100. */
export function fmt(x: number | null): string {
  if (x === null || Number.isNaN(x)) return "—";
  const digits = Math.abs(x) >= 100 ? 0 : Math.abs(x) >= 10 ? 1 : 2;
  return x.toLocaleString("tr-TR", { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}
