import { describe, expect, it } from 'vitest';
import { applyResult, classify, emptyReading, formatOf, isRead, noteOpen, summariseReading, wordsRead } from './reading';
import * as R from './recommender';
import type { FeedItem } from './types';

const base = { measured: true, maxDepth: 1, activeSeconds: 200, words: 900, pages: 0 };
const result = (p: object) => ({ url: 'u', maxDepth: 0.5, activeSeconds: 30, words: 900, openedAt: 1, status: 'ok' as const, ...p });

describe('reading', () => {
  it('classifies by depth and speed', () => {
    expect(classify({ ...base, activeSeconds: 120 })).toBe('full'); // 900 words / 450 wpm
    expect(classify({ ...base, activeSeconds: 119 })).toBe('skimmed');
    expect(classify({ ...base, maxDepth: 0.89 })).toBe('partly');
    expect(classify({ ...base, maxDepth: 0.2 })).toBe('bounced');
    expect(classify({ ...base, words: 119 })).toBe('unmeasured');
    expect(classify({ ...base, measured: false })).toBe('unmeasured');
    expect(classify({ ...base, words: 0, pages: 4, activeSeconds: 240 })).toBe('full');
    expect(classify({ ...base, words: 0, pages: 4, activeSeconds: 239 })).toBe('skimmed');
    expect(formatOf('https://arxiv.org/abs/1', true)).toBe('abstract');
    expect(formatOf('https://arxiv.org/pdf/1', true)).toBe('paper');
  });
  it('merges re-opens, ignores duplicates and unknown urls', () => {
    let s = noteOpen(emptyReading(), 'u', { key: 'a', id: 'a', topic: 'ai', format: 'article' }, Date.parse('2026-03-10T12:00:00'));
    s = applyResult(s, result({ maxDepth: 0.95, activeSeconds: 70 }))!.state;
    expect(applyResult(s, result({ openedAt: 1 }))).toBeNull();
    expect(applyResult(s, result({ url: 'other' }))).toBeNull();
    const second = applyResult(s, result({ openedAt: 2, maxDepth: 0.1, activeSeconds: 60 }))!;
    expect(second.cls).toBe('full');
    expect(second.bounced).toBe(false);
    const sum = summariseReading(second.state, new Set(['2026-03-10']));
    expect([sum.opened, sum.full.article, sum.topics.ai]).toEqual([1, 1, { full: 1, n: 1 }]);
    expect(wordsRead(second.state.records.a)).toBe(855);
  });
  it('counts an item as read once opened, until bounced off', () => {
    const open = (key: string) => noteOpen(emptyReading(), 'u', { key, id: 'a', topic: 'ai', format: 'article' });
    const s = open('a');
    expect(isRead(emptyReading(), 'a')).toBe(false);
    expect(isRead(s, 'a')).toBe(true);
    expect(isRead(applyResult(s, result({ maxDepth: 0.1 }))!.state, 'a')).toBe(false);
    expect(isRead(applyResult(s, result({ maxDepth: 0.1, words: 50 }))!.state, 'a')).toBe(true); // paywall
    expect(isRead(open('a:abs'), 'a')).toBe(false);
  });
  it('does not double count in the recommender', () => {
    const item = { id: 'a', topic: 'ai', source: 's' } as FeedItem;
    let m = R.observe(R.createModel(), item, 'open');
    m = R.observe(m, item, 'read');
    expect(R.observe(m, item, 'read')).toBe(m);
    expect(R.observe(m, item, 'bounce')).toBe(m);
    expect(m.nObs).toBe(2);
    expect([R.EVENTS.open.w, R.EVENTS.read.w, R.EVENTS.bounce.w]).toEqual([0.5, 1.5, 0.3]);
  });
});
