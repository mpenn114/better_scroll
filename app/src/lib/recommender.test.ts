import { describe, expect, it } from 'vitest';
import * as R from './recommender';
import type { FeedItem, Topic } from './types';

const NOW = Date.parse('2026-01-10T00:00:00Z');
const b64 = (v: number[]) => btoa(String.fromCharCode(...v.map((x) => x & 255)));
function item(i: number, random: () => number, dim = 8, topic?: Topic): FeedItem {
  const t = topic ?? R.TOPICS[i % R.TOPICS.length];
  const v = Array.from({ length: dim }, () => R.normal(random));
  const n = Math.hypot(...v);
  return {
    id: `i${i}`, url: 'https://example.com', title: `t${i}`, summary: '', source: `src${i % 12}`, sourceName: 'S',
    topic: t, kind: 'news', publishedAt: new Date(NOW - random() * 86_400_000).toISOString(), buzz: random() * 0.3,
    emb: b64(v.map((x) => Math.round((127 * x) / n))),
  };
}

/** Gauss-Jordan solve, for an independent brute-force check. */
function solve(A: number[][], b: number[]) {
  const n = b.length;
  const M = A.map((r, i) => [...r, b[i]]);
  for (let c = 0; c < n; c++)
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c] / M[c][c];
      for (let k = c; k <= n; k++) M[r][k] -= f * M[c][k];
    }
  return M.map((r, i) => r[n] / r[i]);
}
const inverse = (A: number[][]) => {
  const cols = A.map((_, j) => solve(A, A.map((_, i) => +(i === j))));
  return A.map((_, i) => cols.map((c) => c[i]));
};

describe('recommender', () => {
  it('rank-one Laplace update matches brute-force MAP and Hessian', () => {
    const random = R.rng(1);
    const x: R.Features = [['b', 1], ['e:0', 0.6], ['e:1', -0.8], ['s:a', 1]];
    let m = R.ensureKeys(R.createModel(), x.map(([k]) => k));
    for (let i = 0; i < 10; i++) m = R.update(m, [['b', 1], ['e:0', R.normal(random)], ['s:a', 1]], +(random() < 0.5), 1);
    for (const [y, w] of [[1, 2], [0, 0.15], [0, 2], [1, 30]]) {
      const n = m.keys.length;
      const xd = m.keys.map((k) => x.find(([j]) => j === k)?.[1] ?? 0);
      const P = inverse(m.keys.map((_, i) => Array.from(m.cov.subarray(i * n, i * n + n))));
      const objective = (t: number[]) => {
        const p = R.sigmoid(xd.reduce((s, v, i) => s + v * t[i], 0));
        const d = t.map((v, i) => v - m.mean[i]);
        return w * (y * Math.log(p) + (1 - y) * Math.log(1 - p)) - 0.5 * d.reduce((s, v, i) => s + v * P[i].reduce((a, q, j) => a + q * d[j], 0), 0);
      };
      // Newton with backtracking on the full objective
      let t = Array.from(m.mean);
      for (let it = 0; it < 60; it++) {
        const p = R.sigmoid(xd.reduce((s, v, i) => s + v * t[i], 0));
        const grad = t.map((_, i) => w * (y - p) * xd[i] - P[i].reduce((s, v, j) => s + v * (t[j] - m.mean[j]), 0));
        const H = P.map((r, i) => r.map((v, j) => v + w * p * (1 - p) * xd[i] * xd[j]));
        const step = solve(H, grad);
        let a = 1;
        while (a > 1e-6 && !(objective(t.map((v, i) => v + a * step[i])) >= objective(t))) a /= 2;
        t = t.map((v, i) => v + a * step[i]);
      }
      const p = R.sigmoid(xd.reduce((s, v, i) => s + v * t[i], 0));
      const S = inverse(P.map((r, i) => r.map((v, j) => v + w * p * (1 - p) * xd[i] * xd[j])));
      const got = R.update(m, x, y, w);
      got.mean.forEach((v, i) => expect(v).toBeCloseTo(t[i], 6));
      got.cov.forEach((v, k) => expect(v).toBeCloseTo(S[Math.floor(k / n)][k % n], 6));
    }
  });

  it('keeps the covariance positive definite over 2000 updates', () => {
    const random = R.rng(2);
    let m = R.createModel();
    for (let i = 0; i < 2000; i++)
      m = R.update(m, R.features(item(i % 300, random)), +(random() < 0.4), 0.15 + random() * 2);
    expect(R.cholesky(m.cov, m.keys.length)).not.toBeNull();
    expect(m.mean.every(Number.isFinite)).toBe(true);
  });

  it('learns a synthetic preference', () => {
    const random = R.rng(3);
    const taste = (it: FeedItem) => {
      const e = R.embedding(it)!;
      return R.sigmoid(5 * e[0] - 4 * e[1] + (it.topic === 'chess' ? 2 : 0) - 1);
    };
    const pool = Array.from({ length: 300 }, (_, i) => item(i, random));
    const quality = (m: R.Model) => {
      const top = R.rank(pool, new Map(m.keys.map((k, i) => [k, m.mean[i]])), { now: NOW, quotas: false }).slice(0, 30);
      return top.reduce((s, it) => s + taste(it), 0) / 30;
    };
    let m = R.ensureKeys(R.createModel(), pool.flatMap((p) => R.features(p).map(([k]) => k)));
    const before = quality(m);
    for (let i = 0; i < 600; i++) {
      const it = item(1000 + i, random);
      m = R.update(m, R.features(it), +(random() < taste(it)), 1);
    }
    expect(quality(m)).toBeGreaterThan(before + 0.2);
    expect(quality(m)).toBeGreaterThan(0.7);
  });

  it('counts each item and event once, and skips impressions after interaction', () => {
    const it0 = item(0, R.rng(4));
    let m = R.observe(R.createModel(), it0, 'like');
    expect(R.observe(m, it0, 'like')).toBe(m);
    expect(R.observe(m, it0, 'impression')).toBe(m);
    m = R.observe(m, it0, 'save');
    expect(m.nObs).toBe(2);
  });

  it('forgetting mixes precisions towards the prior', () => {
    const m = R.update(R.createModel(undefined, 0), [['b', 1]], 1, 5);
    // only the intercept is uncorrelated with the rest, so the scalar formula applies
    const later = R.forget(m, R.HALF_LIFE_DAYS * 86_400_000);
    const i = m.keys.indexOf('b');
    const k = i * m.keys.length + i;
    const P = 0.5 / m.cov[k] + 0.5 / R.PRIOR_VAR.b;
    expect(later.cov[k]).toBeCloseTo(1 / P, 9);
    expect(later.mean[i]).toBeCloseTo(((0.5 * m.mean[i]) / m.cov[k] + (0.5 * R.INTERCEPT_MEAN) / R.PRIOR_VAR.b) / P, 9);
  });

  it('round-trips through persistence and resets embeddings on a new version', () => {
    let m = R.setEmbVersion(R.createModel(), 'v1');
    m = R.observe(m, item(1, R.rng(5)), 'save');
    const back = R.deserialise(JSON.parse(JSON.stringify(R.serialise(m))))!;
    expect(back).toEqual(m);
    const reset = R.setEmbVersion(back, 'v2');
    expect(reset.keys.some((k) => k.startsWith('e:'))).toBe(false);
    expect(reset.keys).toContain('s:src1');
    expect(R.deserialise({ v: 1 })).toBeNull();
  });

  it('caps politics and current affairs at 18%, with about 6 to 8 in 60 by default', () => {
    const random = R.rng(6);
    const pool = Array.from({ length: 600 }, (_, i) => item(i, random, 8, i % 2 ? 'politics' : R.TOPICS[(i / 2) % 7]));
    const out = R.rank(pool, new Map([['t:politics', 10]]), { now: NOW });
    for (const n of [25, 60, 100, 200]) {
      const politics = out.slice(0, n).filter((i) => i.topic === 'politics').length;
      expect(politics).toBeLessThanOrEqual(Math.max(1, Math.floor(0.18 * n)));
    }
    expect(new Set(out.map((i) => i.id)).size).toBe(out.length);
    // indifferent or even negative: the default level still brings some in
    for (const taste of [0, -1.5]) {
      const n = R.rank(pool, new Map([['t:politics', taste]]), { now: NOW }).slice(0, 53).filter((i) => i.topic === 'politics').length;
      expect(n).toBeGreaterThanOrEqual(6);
      expect(n).toBeLessThanOrEqual(9);
    }
  });

  it('ranks 600 items in under 100ms', () => {
    const random = R.rng(7);
    const pool = Array.from({ length: 600 }, (_, i) => item(i, random, 64));
    let m = R.createModel();
    for (let i = 0; i < 50; i++) m = R.update(m, R.features(pool[i]), i % 2, 1);
    R.rank(pool, R.sampleTheta(m, pool, random), { now: NOW }); // warm up
    const theta = R.sampleTheta(m, pool, random);
    const t0 = performance.now();
    R.rank(pool, theta, { now: NOW });
    expect(performance.now() - t0).toBeLessThan(100);
  });
});
