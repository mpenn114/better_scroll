import { describe, expect, it, vi } from 'vitest';
import { compose, eligible } from '../feed/compose';
import * as R from './recommender';
import { checkBackup, downvote, get, openItem, set, toggleLike, undoDownvote } from './store';
import type { FeedItem, Topic } from './types';
import { summarise, type Usage } from './usage';

// The native reader, closed with the menu's Downvote after the article was read to the end.
vi.mock('./open', () => ({
  openInApp: async (url: string) => ({ url, maxDepth: 1, activeSeconds: 600, words: 500, openedAt: 1, status: 'ok', downvote: true }),
  takePending: async () => [],
}));

const b64 = (v: number[]) => btoa(String.fromCharCode(...v.map((x) => x & 255)));
const unit = (v: number[]) => v.map((x) => x / Math.hypot(...v));
const random = R.rng(11);
const noise = () => unit(Array.from({ length: 48 }, () => R.normal(random)));
const theme = noise();
/** cos of about 0.8 with the theme. */
const near = () => {
  const n = noise();
  return theme.map((v, i) => 0.8 * v + 0.6 * n[i]);
};
let next = 0;
const item = (topic: Topic, source: string, v: number[]): FeedItem => ({
  id: `d${next++}`, url: 'https://example.com', title: 't', summary: '', source, sourceName: source, topic, kind: 'news',
  publishedAt: '2026-01-10T00:00:00Z', buzz: 0, emb: b64(unit(v).map((x) => Math.round(127 * x))),
});
const themed = Array.from({ length: 6 }, () => item('football', 'gossip', near()));
const probe = item('football', 'gossip', near());
const sameTopic = item('football', 'other', noise());
const otherTopic = item('chess', 'fide', noise());

const base = R.ensureKeys(R.createModel(), [...themed, probe, sameTopic, otherTopic].flatMap((i) => R.features(i).map(([k]) => k)));
// expected score without the intercept, which is common to every item and so cannot change the order
const score = (m: R.Model, i: FeedItem) => R.functional(m, R.features(i).filter(([k]) => k !== 'b')).mean;
const change = (m: R.Model, i: FeedItem) => score(m, i) - score(base, i);
const close = (a: R.Model, b: R.Model) => {
  expect(a.keys).toEqual(b.keys);
  a.mean.forEach((v, i) => expect(v).toBeCloseTo(b.mean[i], 9));
  a.cov.forEach((v, i) => expect(v).toBeCloseTo(b.cov[i], 9));
};

describe('downvote learning', () => {
  it('visibly lowers a similar item and barely moves another topic', () => {
    const m = R.downvote(base, themed[0]);
    expect(change(m, probe)).toBeLessThan(-0.3);
    expect(Math.abs(change(m, otherTopic))).toBeLessThan(0.1);
    expect(change(m, sameTopic)).toBeGreaterThan(change(m, probe) / 2);
    expect(R.downvote(m, themed[0])).toBe(m);
  });

  it('a handful on one theme pushes it down without wiping out the topic', () => {
    const m = themed.slice(0, 5).reduce((a, i) => R.downvote(a, i), base);
    expect(change(m, probe)).toBeLessThan(-0.9);
    expect(change(m, sameTopic)).toBeGreaterThan(-0.8);
    expect(Math.abs(change(m, otherTopic))).toBeLessThan(0.2);
  });

  it('can be taken out again after later events, and after being saved and reloaded', () => {
    const before = R.observe(base, sameTopic, 'like');
    const down = R.downvote(before, themed[0]);
    close(R.undoDownvote(down, themed[0]), before);
    expect(R.undoDownvote(down, themed[0]).logged).toEqual(before.logged);

    const later = R.observe(down, otherTopic, 'save');
    const undone = R.undoDownvote(R.deserialise(JSON.parse(JSON.stringify(R.serialise(later))))!, themed[0]);
    // not bit-exact (the later event was fitted with the downvote in place), but very close
    const never = R.observe(before, otherTopic, 'save');
    for (const i of [themed[0], probe, sameTopic, otherTopic]) expect(score(undone, i)).toBeCloseTo(score(never, i), 1);
    expect(undone.logged[themed[0].id]).toBeUndefined();
    expect(R.cholesky(undone.cov, undone.keys.length)).not.toBeNull();
  });

  it('keeps an earlier open on the item, and stays removable after forgetting', () => {
    const opened = R.observe(R.createModel(undefined, 0), themed[0], 'open', 0);
    const later = R.forget(R.downvote(opened, themed[0], 0), 30 * 86_400_000);
    close(R.undoDownvote(later, themed[0]), R.forget(opened, 30 * 86_400_000));
  });
});

describe('downvote in the store', () => {
  it('clears a like, hides the item, and undo restores both and the model', () => {
    set({ model: base, liked: {}, hidden: {} });
    toggleLike(themed[0]);
    const { model, liked } = get();
    downvote(themed[0]);
    expect(get().liked).toEqual({});
    expect(get().hidden[themed[0].id]).toBeTruthy();
    undoDownvote(themed[0]);
    expect(get().model).toBe(model);
    expect(get().liked).toEqual(liked);
    expect(get().hidden).toEqual({});
  });

  it('subtracts when the model has moved on, and liking takes a downvote back', () => {
    set({ model: base, liked: {}, hidden: {} });
    downvote(themed[1]);
    downvote(themed[2]);
    toggleLike(themed[1]);
    expect(get().hidden[themed[1].id]).toBeUndefined();
    expect(get().liked[themed[1].id]).toBeTruthy();
    expect(get().model.logged[themed[1].id].e).toEqual(['like']);
    expect(get().model.logged[themed[2].id].e).toEqual(['less']);
  });
});

describe('downvote from the reader', () => {
  it('applies it, and does not count the read in its favour', async () => {
    vi.stubGlobal('document', { getElementById: () => ({}) });
    vi.useFakeTimers();
    set({ model: base, liked: {}, hidden: {}, feed: { version: 1, generatedAt: '', embVersion: '', embDim: 48, items: [themed[3]] } });
    await openItem(themed[3]);
    expect(get().hidden[themed[3].id]).toBeTruthy();
    expect(get().model.logged[themed[3].id].e).toEqual(['open', 'less']);
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
});

describe('downvoted items stay away', () => {
  it('are never ranked or composed, under any filter, including repeats of the id', () => {
    const pool = [themed[0], { ...themed[0], url: 'https://example.com/again' }, probe, otherTopic];
    const hidden = new Set([themed[0].id]);
    for (const topic of [null, 'football'] as const) {
      const out = compose(eligible(pool, hidden, R.DEFAULT_LEVELS, topic), [], [], 60);
      expect(out.some((e) => e.kind === 'item' && e.item.id === themed[0].id)).toBe(false);
      expect(out.length).toBeGreaterThan(0);
    }
  });
});

describe('older data', () => {
  it('accepts a backup and usage from before downvotes', () => {
    const usage: Usage = { '2026-01-10': { secs: {}, sessions: 1, seen: {}, opened: {}, liked: { ai: 1 }, saved: {}, lessons: [] } };
    const old = { ...R.createModel(), logged: { x: { t: 1, e: ['less' as const] } } };
    expect(checkBackup({ app: 'better-scroll', version: 1, data: { usage, hidden: { x: 1 }, model: R.serialise(old) } })).toBeNull();
    expect(summarise(usage, [], 7, Date.parse('2026-01-10T12:00:00')).byTopic.downvoted).toEqual({});
  });
});
