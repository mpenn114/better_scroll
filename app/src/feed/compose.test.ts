import { describe, expect, it } from 'vitest';
import { compose, eligible } from './compose';
import * as R from '../lib/recommender';
import { SESSION_SIZE } from '../config';
import type { FeedItem, Topic } from '../lib/types';

const items = Array.from({ length: 100 }, (_, i) => ({ id: `${i}` }) as FeedItem);

describe('compose', () => {
  it('counts interstitials towards the session and places one every 8 cards', () => {
    const out = compose(items, [], [{ id: 'code', name: 'Code', done: false }, { id: 'target', name: 'Target', done: true }], SESSION_SIZE);
    expect(out).toHaveLength(60);
    expect(out[7].kind).toBe('game');
    expect(out.filter((e) => e.kind !== 'item')).toHaveLength(1);
  });
});

const NOW = Date.parse('2026-12-29T00:00:00Z');
function make(id: string, topic: Topic, extra: Partial<FeedItem> = {}): FeedItem {
  return {
    id, url: 'https://example.com', title: id, summary: '', source: `s-${topic}`, sourceName: 'S', topic, kind: 'news',
    publishedAt: new Date(NOW - 86_400_000).toISOString(), buzz: 0, ...extra,
  };
}
const pool = [
  ...Array.from({ length: 80 }, (_, i) => make(`p${i}`, i % 2 ? 'stats' : 'ml', { kind: 'paper' })),
  ...Array.from({ length: 45 }, (_, i) => make(`f${i}`, i % 3 ? 'stats' : 'ml', {
    kind: 'paper', about: 'football', source: 'arxiv-football', publishedAt: new Date(NOW - (10 + i * 3) * 86_400_000).toISOString(),
  })),
  ...Array.from({ length: 200 }, (_, i) => make(`n${i}`, (['football', 'cricket', 'chess', 'ai', 'tech'] as const)[i % 5])),
  ...(['football', 'ai', 'stats', 'chess', 'politics'] as const).flatMap((about) =>
    Array.from({ length: 8 }, (_, i) => make(`es-${about}${i}`, 'spanish', { about, lang: 'es', buzz: about === 'ai' ? 0.5 : 0 }))),
];
function session(theta: [string, number][] = [], levels = R.DEFAULT_LEVELS, items = pool) {
  return R.rank(eligible(items, new Set(), levels, null), new Map(theta), { now: NOW, levels }).slice(0, 60);
}
const shares = (out: FeedItem[]) => {
  const papers = out.filter((i) => i.kind === 'paper');
  return { papers: papers.length, football: papers.filter(R.isFootballPaper).length / papers.length };
};

describe('football papers', () => {
  it('make up a quarter to 40% of the papers, whatever was learned', () => {
    for (const theta of [[], [['t:football', -3]], [['t:football', 4]], [['s:arxiv-football', -6]], [['s:arxiv-football', 8]]] as [string, number][][]) {
      const got = shares(session(theta));
      expect(got.papers).toBeGreaterThan(8);
      expect(got.football).toBeGreaterThanOrEqual(0.22);
      expect(got.football).toBeLessThanOrEqual(0.43);
    }
  });

  it('vanish when football is off, and have no floor when statistics is', () => {
    expect(session([], { ...R.DEFAULT_LEVELS, football: 'none' }).some((i) => i.about === 'football' || i.topic === 'football')).toBe(false);
    const out = session([['s:arxiv-football', -20]], { ...R.DEFAULT_LEVELS, stats: 'none' });
    expect(out.filter(R.isFootballPaper)).toHaveLength(0);
  });

  it('give way once the unseen ones run out', () => {
    const out = session([], R.DEFAULT_LEVELS, pool.filter((i) => !R.isFootballPaper(i) || i.id === 'f0'));
    expect(out.filter(R.isFootballPaper)).toHaveLength(1);
    expect(shares(out).papers).toBeGreaterThan(8);
  });
});

describe('Spanish picks', () => {
  const spanish = (theta: [string, number][] = [], levels = R.DEFAULT_LEVELS) => session(theta, levels).filter((i) => i.topic === 'spanish');

  it('vary their subject even when one scores higher', () => {
    const out = spanish();
    expect(out.length).toBeGreaterThanOrEqual(3);
    expect(new Set(out.slice(0, 3).map((i) => i.about)).size).toBe(3);
  });

  it('follow the level and what was learned about the subject', () => {
    expect(spanish([], { ...R.DEFAULT_LEVELS, football: 'none' }).every((i) => i.about !== 'football')).toBe(true);
    expect(spanish([['t:chess', 4]])[0].about).toBe('chess');
  });

  it('learn about the subject from the article', () => {
    const it0 = pool.find((i) => i.id === 'es-chess0')!;
    const m = R.observe(R.createModel(), it0, 'like');
    expect(m.mean[m.keys.indexOf('t:chess')]).toBeGreaterThan(0);
    const down = R.undoDownvote(R.downvote(m, pool.find((i) => i.id === 'f0')!), pool.find((i) => i.id === 'f0')!);
    for (const [i, k] of m.keys.entries()) expect(down.mean[down.keys.indexOf(k)]).toBeCloseTo(m.mean[i], 6);
  });
});
