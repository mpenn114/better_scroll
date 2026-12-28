import { describe, expect, it } from 'vitest';
import { addTime, emptyDay, prune, streak, summarise, Tracker, type Usage } from './usage';

const t = (s: string) => new Date(s).getTime();

describe('usage', () => {
  it('splits an interval at local midnight', () => {
    const u: Usage = {};
    addTime(u, 'feed', t('2026-03-10T23:59:00'), t('2026-03-11T00:02:00'));
    expect(u['2026-03-10'].secs.feed).toBe(60);
    expect(u['2026-03-11'].secs.feed).toBe(120);
  });
  it('stops counting when idle or hidden, and counts sessions', () => {
    const t0 = t('2026-03-10T12:00:00');
    const tr = new Tracker({}, 'feed', t0);
    tr.accrue(t0 + 600_000); // idle after two minutes
    expect(tr.usage['2026-03-10'].secs.feed).toBe(120);
    tr.touch(t0 + 600_000);
    tr.switch('bible', t0 + 610_000);
    tr.hide(t0 + 620_000);
    tr.accrue(t0 + 700_000);
    tr.show(t0 + 1_000_000);
    expect(tr.usage['2026-03-10'].secs).toEqual({ feed: 130, bible: 10 });
    expect(tr.usage['2026-03-10'].sessions).toBe(2);
  });
  it('aggregates a range against the previous one, with streak and pruning', () => {
    const now = t('2026-03-10T12:00:00');
    const u: Usage = {
      '2026-03-10': { ...emptyDay(), secs: { feed: 100, play: 20 }, opened: { ai: 2 } },
      '2026-03-04': { ...emptyDay(), secs: { feed: 60 }, opened: { ai: 1 } },
      '2026-03-03': { ...emptyDay(), secs: { feed: 90 } },
      '2024-01-01': emptyDay(),
    };
    const log = ['2026-03-09T07:00:00', '2026-03-08T07:00:00', '2026-03-06T07:00:00'].map((at) => ({ book: 1, chapter: 1, at, seconds: 1 }));
    const s = summarise(u, log, 7, now);
    expect([s.sum, s.previous, s.byTopic.opened.ai, s.chapters]).toEqual([180, 90, 3, 3]);
    expect(streak(log, now)).toBe(2);
    expect(Object.keys(prune(u, now))).not.toContain('2024-01-01');
  });
});
