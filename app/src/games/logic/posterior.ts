export interface Point { x: number; y: number }
const ALPHA = 0.2;

/** Trapezoid weights of a tabulated density, normalised to total mass 1. */
function cdfTable(d: Point[]): Point[] {
  const out = [{ x: d[0].x, y: 0 }];
  for (let i = 1; i < d.length; i++) out.push({ x: d[i].x, y: out[i - 1].y + ((d[i].y + d[i - 1].y) / 2) * (d[i].x - d[i - 1].x) });
  const total = out[out.length - 1].y || 1;
  return out.map((p) => ({ x: p.x, y: p.y / total }));
}
/** Exact-posterior mass inside [lo, hi]. */
export function mass(d: Point[], lo: number, hi: number): number {
  const t = cdfTable(d);
  const F = (x: number) => {
    if (x <= t[0].x) return 0;
    const i = t.findIndex((p) => p.x >= x);
    if (i < 0) return 1;
    const a = t[i - 1], b = t[i];
    return a.y + ((b.y - a.y) * (x - a.x)) / (b.x - a.x || 1);
  };
  return Math.max(0, F(hi) - F(lo));
}
/** Expected 80% interval score of [l, u] under the posterior (smaller is better). */
export function expectedIntervalScore(d: Point[], l: number, u: number): number {
  const t = cdfTable(d);
  let s = 0;
  for (let i = 1; i < t.length; i++) {
    const x = (t[i].x + t[i - 1].x) / 2, w = t[i].y - t[i - 1].y;
    s += w * (u - l + (2 / ALPHA) * (Math.max(0, l - x) + Math.max(0, x - u)));
  }
  return s;
}
/** 100 at the exact interval; 0 once the expected score is twice the optimum or worse. */
export function intervalScore(d: Point[], l: number, u: number, lo: number, hi: number): number {
  const best = expectedIntervalScore(d, lo, hi);
  return Math.round(100 * Math.min(1, Math.max(0, 2 - expectedIntervalScore(d, l, u) / best)));
}
/** Excess expected quadratic loss is (q - p)^2; an error of 0.5 or more scores 0. */
export const probabilityScore = (q: number, p: number) => Math.round(100 * Math.max(0, 1 - 4 * (q - p) ** 2));

export interface RoundResult { type: 'interval' | 'probability'; score: number; lo?: number; hi?: number; p?: number; covered?: number }
export function calibration(results: RoundResult[]) {
  const cov = results.flatMap((r) => (r.covered === undefined ? [] : [r.covered]));
  const mean = (a: number[]) => (a.length ? a.reduce((s, v) => s + v, 0) / a.length : null);
  return { coverage: mean(cov), intervals: cov.length, meanScore: mean(results.map((r) => r.score)), rounds: results.length };
}
