/**
 * On-device Bayesian logistic regression with Thompson-sampling ranking.
 *
 * MODEL. theta ~ N(m, S), full covariance. Features x are sparse and keyed by name:
 *   'b'        intercept (1)
 *   'e:<i>'    item embedding, unit vector
 *   't:<topic>', 's:<source>'  one-hot
 *   't:<about>'  the second interest of an item (a Spanish article's subject; 'football' for a football
 *                analytics paper), so that its level and what was learned about it apply too. The key is
 *                the topic's own, so saved models need no migration.
 * P(y = 1 | x, theta) = sigma(x' theta). Priors are independent with a variance per block
 * (PRIOR_VAR). New keys enter at the prior, uncorrelated with everything else.
 *
 * UPDATE (Laplace, weighted likelihood w). The mode of
 *   w [y log sigma(x't) + (1-y) log(1 - sigma(x't))] - (t-m)' S^-1 (t-m) / 2
 * satisfies t = m + a S x with a = w (y - sigma(x't)). So with mu = x'm and s = x'Sx the
 * whole problem is the scalar root of g(a) = a - w (y - sigma(mu + a s)), which is
 * increasing in a: safeguarded Newton finds it, and the mode is exact (not one Newton step
 * in t). The Gaussian approximation at the mode has precision S^-1 + h x x', with
 * h = w p (1-p), so by Sherman-Morrison  S' = S - h (Sx)(Sx)' / (1 + h s).
 *
 * FORGETTING (power-prior discounting). With lambda = 2^(-days / 120), natural parameters
 * are mixed towards the prior N(m0, S0):
 *   P' = lambda P + (1 - lambda) P0,      P = S^-1
 *   P' m' = lambda P m + (1 - lambda) P0 m0
 * It is applied on load, by elapsed days.
 *
 * DOWNVOTE (event 'less'). An explicit "fewer like this", so it is weighted far above the
 * implicit signals. With y = 0 and a low base rate the pull is bounded by about w p, so a
 * small weight would be lost in the Thompson noise. A downvote can be undone (undoDownvote):
 * the Gaussian update added precision h x x' and natural mean k x, with k = a + h x't at the
 * mode, so subtracting exactly those terms removes it even after later updates.
 *
 * EVENTS. Each (item, event type) is counted at most once. Un-liking or un-saving is not
 * un-learned. An 'impression' (seen, not touched) is a weak negative, skipped if the item
 * already has any other event; a later positive on the same item still counts. Opening an
 * article is a weak positive; on closing, 'read' adds weight if it was read in full, a quick
 * 'bounce' adds a weak negative (never after 'read'), and skimming adds nothing.
 *
 * RANKING. One theta ~ N(m, S) per refresh (Cholesky with jitter). Utility = x'theta
 * - ln 2 * age / topicHalfLife + BUZZ * buzz. Items are then chosen greedily (MMR on
 * embedding cosine) under soft topic quotas; politics and current affairs has a soft floor by level and a cap of 18%.
 * Papers are held to roughly 20 to 35% of a session and, of those, football analytics papers between a quarter and 40%; Spanish picks vary their subject.
 */
import { TOPIC_LONG } from './format';
import type { FeedItem, Topic } from './types';

export const TOPICS: Topic[] = ['football', 'cricket', 'chess', 'ai', 'tech', 'stats', 'ml', 'politics', 'spanish'];
export type Level = 'none' | 'some' | 'lots';
export type Levels = Record<Topic, Level>;
export const DEFAULT_LEVELS: Levels = {
  football: 'some', cricket: 'some', chess: 'some', ai: 'lots', tech: 'some', stats: 'lots', ml: 'some', politics: 'some', spanish: 'some',
};
/** Levels stored before a topic existed get its default. */
export const fillLevels = (levels?: Partial<Levels>): Levels => ({ ...DEFAULT_LEVELS, ...levels });

export const PRIOR_VAR = { b: 0.5, e: 1.5, t: 0.5, s: 0.3 } as const;
export const INTERCEPT_MEAN = -2.2; // logit of roughly a 10% base rate of engaging
export const LEVEL_MEAN: Record<Level, number> = { none: -2, some: 0, lots: 1 };
export const HALF_LIFE_DAYS = 120;
export const RECENCY_HALF_LIFE: Record<Topic, number> = {
  football: 1, cricket: 1.5, politics: 1, chess: 3, ai: 2, tech: 2, stats: 7, ml: 7, spanish: 3,
};
const BUZZ = 0.8;
// Football analytics papers: their share of the papers shown, while there are unseen ones.
export const FOOTBALL_PAPERS = { floor: 0.25, cap: 0.4 };
// Papers of all sorts, as a share of the session: one posterior draw could otherwise fill or empty it of them.
export const PAPERS = { floor: 0.2, cap: 0.35 };
export const isFootballPaper = (item: FeedItem) => item.kind === 'paper' && item.about === 'football';
/** The second interest of an item, if it has one this version knows. */
export const aboutOf = (item: FeedItem): Topic | null =>
  item.about && item.about !== item.topic && TOPICS.includes(item.about) ? item.about : null;
// How much the second interest's own weight counts: it is what a Spanish article is chosen for.
const aboutWeight = (item: FeedItem) => (item.topic === 'spanish' ? 1 : 0.5);
/** Days for recency to halve. Football papers are few and kept for months; so are slow Spanish subjects. */
export function recencyHalfLife(item: FeedItem): number {
  if (isFootballPaper(item)) return 60;
  const about = aboutOf(item);
  if (item.topic === 'spanish' && (about === 'stats' || about === 'chess')) return 10;
  return RECENCY_HALF_LIFE[item.topic];
}
const MMR = 1.2;
export const POLITICS_CAP = 0.18; // politics and current affairs
// Soft floor on its share, so that 'some' means roughly 6 to 8 stories in a 60-card session.
const POLITICS_FLOOR: Record<Level, number> = { none: 0, some: 0.12, lots: 0.17 };
// Topics held to a band of the session whatever the learned scores say. Spanish is practice rather
// than news: 3 or 4 cards in 60 at 'some', up to 9 at 'lots'.
const BANDS: Partial<Record<Topic, { floor: Record<Level, number>; cap: (level: Level) => number }>> = {
  politics: { floor: POLITICS_FLOOR, cap: () => POLITICS_CAP },
  spanish: { floor: { none: 0, some: 0.06, lots: 0.12 }, cap: (l) => (l === 'lots' ? 0.15 : 0.07) },
};

export const EVENTS = {
  like: { y: 1, w: 1.5 },
  save: { y: 1, w: 2 },
  open: { y: 1, w: 0.5 }, // at once; the reader's report follows
  read: { y: 1, w: 1.5 }, // read in full (scroll depth and time)
  bounce: { y: 0, w: 0.3 }, // left within seconds, near the top
  expand: { y: 1, w: 0.4 },
  share: { y: 1, w: 2 },
  less: { y: 0, w: 4 }, // downvote
  impression: { y: 0, w: 0.15 },
} as const;
export type EventType = keyof typeof EVENTS;

export interface Model {
  keys: string[];
  mean: Float64Array;
  cov: Float64Array; // keys.length^2, row-major, symmetric
  levels: Levels;
  embVersion: string;
  nObs: number;
  lastDecay: number; // ms epoch
  logged: Record<string, { t: number; e: EventType[]; d?: Downvote }>;
}
/** What a downvote added to the model, kept so that it can be taken out again. */
export interface Downvote { h: number; k: number; emb: string }

export type Features = [string, number][];

const block = (key: string) => key[0] as keyof typeof PRIOR_VAR;

function priorMean(key: string, levels: Levels): number {
  if (key === 'b') return INTERCEPT_MEAN;
  if (block(key) === 't') return LEVEL_MEAN[levels[key.slice(2) as Topic] ?? 'some'];
  return 0;
}

export function createModel(levels: Levels = DEFAULT_LEVELS, now = Date.now()): Model {
  const m: Model = {
    keys: [], mean: new Float64Array(0), cov: new Float64Array(0),
    levels: { ...levels }, embVersion: '', nObs: 0, lastDecay: now, logged: {},
  };
  return ensureKeys(m, ['b', ...TOPICS.map((t) => `t:${t}`)]);
}

/** Restrict/extend the state to `keys`: dropping keys marginalises them, adding uses the prior. */
function reindex(m: Model, keys: string[]): Model {
  const old = new Map(m.keys.map((k, i) => [k, i]));
  const n = keys.length;
  const mean = new Float64Array(n);
  const cov = new Float64Array(n * n);
  const from = keys.map((k) => old.get(k) ?? -1);
  for (let i = 0; i < n; i++) {
    const a = from[i];
    mean[i] = a < 0 ? priorMean(keys[i], m.levels) : m.mean[a];
    if (a < 0) cov[i * n + i] = PRIOR_VAR[block(keys[i])];
    else for (let j = 0; j < n; j++) if (from[j] >= 0) cov[i * n + j] = m.cov[a * m.keys.length + from[j]];
  }
  return { ...m, keys, mean, cov };
}

export function ensureKeys(m: Model, keys: string[]): Model {
  const have = new Set(m.keys);
  const missing = [...new Set(keys)].filter((k) => !have.has(k));
  return missing.length ? reindex(m, [...m.keys, ...missing]) : m;
}

/** A new embedding projection makes the learned content weights meaningless: reset them. */
export function setEmbVersion(m: Model, embVersion: string): Model {
  if (m.embVersion === embVersion) return m;
  const next = m.embVersion ? reindex(m, m.keys.filter((k) => block(k) !== 'e')) : m;
  return { ...next, embVersion };
}

/** Changing a level moves the prior mean; the learned deviation from the prior is kept. */
export function setLevels(m: Model, levels: Levels): Model {
  const mean = m.mean.slice();
  m.keys.forEach((k, i) => {
    if (block(k) === 't') mean[i] += priorMean(k, levels) - priorMean(k, m.levels);
  });
  return { ...m, mean, levels: { ...levels } };
}

const embCache = new WeakMap<FeedItem, Float64Array | null>();
/** Decode base64 int8 and re-normalise to unit length. */
export function embedding(item: FeedItem): Float64Array | null {
  let v = embCache.get(item);
  if (v !== undefined) return v;
  v = null;
  if (item.emb) {
    try {
      const bin = atob(item.emb);
      const out = new Float64Array(bin.length);
      let ss = 0;
      for (let i = 0; i < bin.length; i++) {
        out[i] = (bin.charCodeAt(i) << 24) >> 24;
        ss += out[i] * out[i];
      }
      if (ss > 0) {
        const r = 1 / Math.sqrt(ss);
        for (let i = 0; i < out.length; i++) out[i] *= r;
        v = out;
      }
    } catch {
      /* malformed: treat as no embedding */
    }
  }
  embCache.set(item, v);
  return v;
}

export function features(item: FeedItem): Features {
  const x: Features = [['b', 1], [`t:${item.topic}`, 1], [`s:${item.source}`, 1]];
  const about = aboutOf(item);
  if (about) x.push([`t:${about}`, aboutWeight(item)]);
  embedding(item)?.forEach((v, i) => {
    if (v !== 0) x.push([`e:${i}`, v]);
  });
  return x;
}

export const sigmoid = (z: number) => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));

/** Root of a - w (y - sigma(mu + a s)) on the bracket [w(y-1), w y]. */
export function solveMode(mu: number, s: number, y: number, w: number): number {
  let lo = w * (y - 1);
  let hi = w * y;
  let a = 0;
  for (let it = 0; it < 100; it++) {
    const p = sigmoid(mu + a * s);
    const g = a - w * (y - p);
    if (Math.abs(g) < 1e-12) break;
    if (g > 0) hi = a;
    else lo = a;
    let next = a - g / (1 + w * s * p * (1 - p));
    if (!(next > lo && next < hi)) next = (lo + hi) / 2;
    a = next;
  }
  return a;
}

/** One weighted Bernoulli observation. Returns a new model; the input is untouched. */
export function update(model: Model, x: Features, y: number, w: number): Model {
  const m = ensureKeys(model, x.map(([k]) => k));
  const n = m.keys.length;
  const index = new Map(m.keys.map((k, i) => [k, i]));
  const idx = x.map(([k]) => index.get(k)!);
  const Sx = new Float64Array(n);
  let mu = 0;
  for (let j = 0; j < x.length; j++) {
    const c = idx[j];
    const v = x[j][1];
    mu += v * m.mean[c];
    for (let i = 0; i < n; i++) Sx[i] += m.cov[c * n + i] * v; // cov symmetric
  }
  let s = 0;
  for (let j = 0; j < x.length; j++) s += x[j][1] * Sx[idx[j]];
  const a = solveMode(mu, s, y, w);
  const p = sigmoid(mu + a * s);
  const h = w * p * (1 - p);
  const c = h / (1 + h * s);
  const mean = m.mean.slice();
  const cov = m.cov.slice();
  for (let i = 0; i < n; i++) {
    mean[i] += a * Sx[i];
    for (let j = i; j < n; j++) {
      const v = cov[i * n + j] - c * Sx[i] * Sx[j];
      cov[i * n + j] = v;
      cov[j * n + i] = v;
    }
  }
  return { ...m, mean, cov, nObs: m.nObs + 1 };
}

/** Record an interaction, at most once per (item, event). Returns the same object if ignored. */
export function observe(m: Model, item: FeedItem, event: EventType, now = Date.now()): Model {
  const prev = m.logged[item.id]?.e ?? [];
  if (prev.includes(event) || (event === 'impression' && prev.length > 0) || (event === 'bounce' && prev.includes('read'))) return m;
  const { y, w } = EVENTS[event];
  const next = update(m, features(item), y, w);
  return { ...next, logged: { ...m.logged, [item.id]: { ...m.logged[item.id], t: now, e: [...prev, event] } } };
}

/** observe(.., 'less'), also noting what it added. Returns the same object if already downvoted. */
export function downvote(m: Model, item: FeedItem, now = Date.now()): Model {
  const next = observe(m, item, 'less', now);
  if (next === m) return m;
  const index = new Map(next.keys.map((k, i) => [k, i]));
  const z = features(item).reduce((s, [k, v]) => s + v * next.mean[index.get(k)!], 0);
  const { w } = EVENTS.less;
  const p = sigmoid(z);
  const h = w * p * (1 - p);
  const d = { h, k: -w * p + h * z, emb: next.embVersion };
  return { ...next, logged: { ...next.logged, [item.id]: { ...next.logged[item.id], d } } };
}

/**
 * Remove a downvote's terms (see DOWNVOTE above). By Sherman-Morrison, with s = x'Sx and
 * mu = x'm: S' = S + h (Sx)(Sx)' / (1 - h s), m' = m + Sx (h mu - k) / (1 - h s).
 * Approximations: later events keep the curvature they were fitted with, and after a change
 * of embedding version only the topic, source and intercept parts can be removed.
 */
export function undoDownvote(model: Model, item: FeedItem): Model {
  const entry = model.logged[item.id];
  if (!entry?.e.includes('less')) return model;
  const { d, ...rest } = entry;
  const logged = { ...model.logged };
  const e = entry.e.filter((x) => x !== 'less');
  if (e.length) logged[item.id] = { ...rest, e };
  else delete logged[item.id];
  if (!d) return { ...model, logged }; // recorded by an older version: nothing to subtract
  const x = features(item).filter(([k]) => d.emb === model.embVersion || block(k) !== 'e');
  const m = ensureKeys(model, x.map(([k]) => k));
  const n = m.keys.length;
  const index = new Map(m.keys.map((k, i) => [k, i]));
  const Sx = new Float64Array(n);
  let mu = 0;
  for (const [k, v] of x) {
    const c = index.get(k)!;
    mu += v * m.mean[c];
    for (let i = 0; i < n; i++) Sx[i] += m.cov[c * n + i] * v;
  }
  const s = x.reduce((t, [k, v]) => t + v * Sx[index.get(k)!], 0);
  const rem = 1 - d.h * s;
  if (!(rem > 1e-9)) return { ...model, logged };
  const mean = m.mean.slice();
  const cov = m.cov.slice();
  for (let i = 0; i < n; i++) {
    mean[i] += (Sx[i] * (d.h * mu - d.k)) / rem;
    for (let j = i; j < n; j++) cov[j * n + i] = cov[i * n + j] = cov[i * n + j] + (d.h / rem) * Sx[i] * Sx[j];
  }
  return { ...m, mean, cov, logged, nObs: m.nObs - 1 };
}

/** Lower-triangular L with L L' = A; returns null if A is not positive definite. */
export function cholesky(A: Float64Array, n: number, jitter = 0): Float64Array | null {
  const L = new Float64Array(n * n);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j <= i; j++) {
      let sum = A[i * n + j] + (i === j ? jitter : 0);
      for (let k = 0; k < j; k++) sum -= L[i * n + k] * L[j * n + k];
      if (i === j) {
        if (!(sum > 0)) return null;
        L[i * n + i] = Math.sqrt(sum);
      } else L[i * n + j] = sum / L[j * n + j];
    }
  }
  return L;
}

function choleskyJittered(A: Float64Array, n: number): Float64Array {
  for (const jitter of [0, 1e-10, 1e-8, 1e-6, 1e-4, 1e-2]) {
    const L = cholesky(A, n, jitter);
    if (L) return L;
  }
  const L = new Float64Array(n * n); // fall back to the marginal variances
  for (let i = 0; i < n; i++) L[i * n + i] = Math.sqrt(Math.max(A[i * n + i], 0));
  return L;
}

/** Inverse of a symmetric positive definite matrix, via Cholesky. */
function invertSPD(A: Float64Array, n: number): Float64Array {
  const L = choleskyJittered(A, n);
  const Li = new Float64Array(n * n); // L^-1, lower triangular
  for (let j = 0; j < n; j++) {
    Li[j * n + j] = 1 / L[j * n + j];
    for (let i = j + 1; i < n; i++) {
      let sum = 0;
      for (let k = j; k < i; k++) sum -= L[i * n + k] * Li[k * n + j];
      Li[i * n + j] = sum / L[i * n + i];
    }
  }
  const out = new Float64Array(n * n);
  for (let i = 0; i < n; i++)
    for (let j = i; j < n; j++) {
      let sum = 0;
      for (let k = j; k < n; k++) sum += Li[k * n + i] * Li[k * n + j];
      out[i * n + j] = out[j * n + i] = sum;
    }
  return out;
}

export function forget(m: Model, now = Date.now()): Model {
  const days = (now - m.lastDecay) / 86_400_000;
  if (days < 0.5) return m;
  const lambda = Math.pow(2, -days / HALF_LIFE_DAYS);
  const n = m.keys.length;
  const P = invertSPD(m.cov, n);
  const eta = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    let Pm = 0;
    for (let j = 0; j < n; j++) Pm += P[i * n + j] * m.mean[j];
    const p0 = 1 / PRIOR_VAR[block(m.keys[i])];
    eta[i] = lambda * Pm + (1 - lambda) * p0 * priorMean(m.keys[i], m.levels);
  }
  for (let i = 0; i < n * n; i++) P[i] *= lambda;
  for (let i = 0; i < n; i++) P[i * n + i] += (1 - lambda) / PRIOR_VAR[block(m.keys[i])];
  const cov = invertSPD(P, n);
  const mean = new Float64Array(n);
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) mean[i] += cov[i * n + j] * eta[j];
  // The double-counting log only needs to cover items that can still be in the feed.
  // A downvote's stored terms are discounted like the rest of the data.
  const logged = Object.fromEntries(
    Object.entries(m.logged)
      .filter(([, v]) => now - v.t < 90 * 86_400_000)
      .map(([id, v]) => [id, v.d ? { ...v, d: { ...v.d, h: lambda * v.d.h, k: lambda * v.d.k } } : v]),
  );
  return { ...m, mean, cov, logged, lastDecay: now };
}

/** Small seeded generator (mulberry32). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const normal = (r: () => number) => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(2 * Math.PI * r());

export type Theta = Map<string, number>;

export function sampleTheta(model: Model, items: FeedItem[], random: () => number): Theta {
  const keys = new Set<string>();
  for (const it of items) for (const [k] of features(it)) keys.add(k);
  const m = ensureKeys(model, [...keys]);
  const n = m.keys.length;
  const L = choleskyJittered(m.cov, n);
  const z = Float64Array.from({ length: n }, () => normal(random));
  return new Map(
    m.keys.map((k, i) => {
      let v = m.mean[i];
      for (let j = 0; j <= i; j++) v += L[i * n + j] * z[j];
      return [k, v];
    }),
  );
}

// Preprints can be announced well after their submission date, so their recency runs from firstSeen.
const ageDays = (item: FeedItem, now: number) =>
  Math.max(0, (now - Date.parse((item.kind === 'paper' && item.firstSeen) || item.publishedAt)) / 86_400_000) || 0;

export function utility(item: FeedItem, theta: Theta, now: number): number {
  let z = 0;
  for (const [k, v] of features(item)) z += v * (theta.get(k) ?? 0);
  return z - (Math.LN2 * ageDays(item, now)) / recencyHalfLife(item) + BUZZ * item.buzz;
}

const dot = (a: Float64Array, b: Float64Array) => {
  let s = 0;
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) s += a[i] * b[i];
  return s;
};

export interface RankOptions {
  now?: number;
  quotas?: boolean; // false when the user has filtered to one topic
  levels?: Levels;
  mmrDepth?: number; // positions chosen greedily; the rest are in utility order
}

export function rank(items: FeedItem[], theta: Theta, opts: RankOptions = {}): FeedItem[] {
  const { now = Date.now(), quotas = true, levels = DEFAULT_LEVELS, mmrDepth = 140 } = opts;
  const pool = items
    .map((item) => ({ item, u: utility(item, theta, now), e: embedding(item), sim: 0, used: false }))
    .sort((a, b) => b.u - a.u);
  const weight = { none: 0.3, some: 1.5, lots: 3 };
  const present = [...new Set(items.map((i) => i.topic))];
  const total = present.reduce((s, t) => s + weight[levels[t]], 0);
  const count: Partial<Record<Topic, number>> = {};
  const out: FeedItem[] = [];
  const shareFootball = quotas && levels.football !== 'none' && levels.stats !== 'none';
  let papers = 0;
  let footballPapers = 0;
  const subjects = [...new Set(items.filter((i) => i.topic === 'spanish').map((i) => i.about ?? i.topic))];
  const spanish: Partial<Record<Topic, number>> = {}; // Spanish picks by subject
  while (out.length < Math.min(mmrDepth, pool.length)) {
    const k = out.length + 1;
    let best: (typeof pool)[number] | undefined;
    let bestScore = -Infinity;
    // The best paper of each sort, to swap in when the football share is off.
    let football: typeof best;
    let other: typeof best;
    let footballScore = -Infinity;
    let otherScore = -Infinity;
    const least = Math.min(...subjects.map((s) => spanish[s] ?? 0));
    for (const c of pool) {
      if (c.used) continue;
      let score = c.u - MMR * Math.max(0, c.sim);
      if (quotas) {
        const t = c.item.topic;
        const next = (count[t] ?? 0) + 1;
        const band = BANDS[t];
        if (band && next > Math.max(1, Math.floor(band.cap(levels[t]) * k))) continue;
        const target = band ? band.cap(levels[t]) : Math.min(1, (1.5 * weight[levels[t]]) / total);
        score -= 4 * Math.max(0, next / Math.max(k, 5) - target);
        if (band && next <= Math.round(band.floor[levels[t]] * k)) score += 6;
        if (t === 'spanish') score -= Math.min(4, 2 * ((spanish[c.item.about ?? t] ?? 0) - least));
      }
      if (c.item.kind === 'paper') {
        if (quotas) {
          score -= 20 * Math.max(0, (papers + 1) / Math.max(k, 5) - PAPERS.cap);
          if (papers + 1 <= Math.round(PAPERS.floor * k)) score += 5; // below the floors of whole topics
        }
        if (isFootballPaper(c.item)) {
          if (score > footballScore) [football, footballScore] = [c, score];
        } else if (score > otherScore) [other, otherScore] = [c, score];
      }
      if (score > bestScore) {
        best = c;
        bestScore = score;
      }
    }
    if (!best) break; // only capped items remain
    if (shareFootball && best.item.kind === 'paper') {
      if (!isFootballPaper(best.item)) {
        if (football && footballPapers < Math.round(FOOTBALL_PAPERS.floor * (papers + 1))) best = football;
      } else if (other && footballPapers + 1 > Math.max(1, Math.floor(FOOTBALL_PAPERS.cap * (papers + 1)))) best = other;
    }
    if (best.item.kind === 'paper') {
      papers++;
      if (isFootballPaper(best.item)) footballPapers++;
    }
    if (best.item.topic === 'spanish') {
      const s = best.item.about ?? 'spanish';
      spanish[s] = (spanish[s] ?? 0) + 1;
    }
    best.used = true;
    out.push(best.item);
    count[best.item.topic] = (count[best.item.topic] ?? 0) + 1;
    if (best.e) for (const c of pool) if (!c.used && c.e) c.sim = Math.max(c.sim, dot(best.e, c.e));
  }
  // The tail keeps the caps: those topics are only let in as the list grows.
  for (const c of pool) {
    if (c.used) continue;
    const t = c.item.topic;
    const band = BANDS[t];
    if (quotas && band) {
      const next = (count[t] ?? 0) + 1;
      if (next > Math.floor(band.cap(levels[t]) * (out.length + 1))) continue;
      count[t] = next;
    }
    out.push(c.item);
  }
  return out;
}

/** Posterior mean and sd of a linear functional x'theta. */
export function functional(m: Model, x: Features): { mean: number; sd: number } {
  const full = ensureKeys(m, x.map(([k]) => k));
  const n = full.keys.length;
  const index = new Map(full.keys.map((k, i) => [k, i]));
  const idx = x.map(([k]) => index.get(k)!);
  let mean = 0;
  let v = 0;
  for (let j = 0; j < x.length; j++) {
    mean += x[j][1] * full.mean[idx[j]];
    for (let l = 0; l < x.length; l++) v += x[j][1] * x[l][1] * full.cov[idx[j] * n + idx[l]];
  }
  return { mean, sd: Math.sqrt(Math.max(0, v)) };
}

export interface Reason { label: string; mean: number; sd?: number }

/** Additive parts of the expected utility (posterior mean, no sampling noise), largest first. */
export function explain(m: Model, item: FeedItem, now = Date.now()): Reason[] {
  const x = features(item);
  const group = (label: string, p: string) => ({ label, ...functional(m, x.filter(([k]) => k.startsWith(p))) });
  const parts: Reason[] = [
    group(`Topic: ${TOPIC_LONG[item.topic]}${aboutOf(item) ? ` and ${TOPIC_LONG[aboutOf(item)!]}` : ''}`, 't:'),
    group(`Source: ${item.sourceName}`, 's:'),
    ...(item.emb ? [group('Content: similarity to things you liked or passed over', 'e:')] : []),
    { label: 'Recency', mean: (-Math.LN2 * ageDays(item, now)) / recencyHalfLife(item) },
    { label: 'Buzz: how widely it is covered', mean: BUZZ * item.buzz },
  ];
  return parts.sort((a, b) => Math.abs(b.mean) - Math.abs(a.mean));
}

// ---- persistence -------------------------------------------------------------------------

export interface SavedModel extends Omit<Model, 'mean' | 'cov'> { v: 1; mean: string; cov: string /* upper triangle */ }

function toB64(a: Float64Array): string {
  const bytes = new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}
const fromB64 = (s: string) => new Float64Array(Uint8Array.from(atob(s), (c) => c.charCodeAt(0)).buffer);

export function serialise(m: Model): SavedModel {
  const n = m.keys.length;
  const tri = new Float64Array((n * (n + 1)) / 2);
  for (let i = 0, k = 0; i < n; i++) for (let j = i; j < n; j++) tri[k++] = m.cov[i * n + j];
  return { ...m, v: 1, mean: toB64(m.mean), cov: toB64(tri) };
}

export function deserialise(s: unknown): Model | null {
  try {
    const { v, mean: ms, cov: cs, ...rest } = s as SavedModel;
    const n = rest.keys.length;
    const mean = fromB64(ms);
    const tri = fromB64(cs);
    if (v !== 1 || mean.length !== n || tri.length !== (n * (n + 1)) / 2) return null;
    if (![...mean, ...tri].every(Number.isFinite) || !rest.levels || !rest.logged) return null;
    const cov = new Float64Array(n * n);
    for (let i = 0, k = 0; i < n; i++) for (let j = i; j < n; j++) cov[i * n + j] = cov[j * n + i] = tri[k++];
    return { ...rest, levels: fillLevels(rest.levels), mean, cov };
  } catch {
    return null;
  }
}
