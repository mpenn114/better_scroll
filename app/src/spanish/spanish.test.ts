import { describe, expect, it } from 'vitest';
import { compose } from '../feed/compose';
import * as R from '../lib/recommender';
import { checkBackup } from '../lib/store';
import type { FeedItem } from '../lib/types';
import { lookup, normalise, shardName, withoutClitics } from './dict';
import { retrievability, review } from './srs';
import * as W from './words';

const NOW = Date.parse('2026-03-10T12:00:00Z');
const DAY = 86_400_000;

describe('dictionary', () => {
  const data: Record<string, Record<string, [string, string, string, string][]>> = {
    ha: { hablar: [['hablar', 'verb', 'to speak', '']] },
    da: { da: [['dar', 'verb', 'gives', 'present, 3rd sg']] },
    el: { el: [['el', 'article', 'the', '']] },
    va: { vamos: [['ir', 'verb', 'we go', '']] },
    di: { diciendo: [['decir', 'verb', 'saying', '']] },
  };
  const load = async (n: string) => data[n] ?? {};

  it('normalises and names shards', () => {
    expect(normalise('¿Ñandú?')).toBe('ñandú');
    expect(normalise('Cafe\u0301,')).toBe('café');
    expect(['ñu', 'árbol', 'a', 'a-b', '2x'].map(shardName)).toEqual(['nu', 'ar', 'a_', 'a_', '__']);
  });
  it('falls back through attached pronouns to verbs only', async () => {
    expect(withoutClitics('dámelo')).toContain('da');
    expect((await lookup('Hablarle', load))[0].lemma).toBe('hablar');
    expect((await lookup('dámelo', load))[0].lemma).toBe('dar');
    expect((await lookup('diciéndole', load))[0].lemma).toBe('decir');
    expect((await lookup('vámonos', load))[0].lemma).toBe('ir');
    expect(await lookup('ellos', load)).toEqual([]); // "el" is not a verb
    expect(await lookup('constructor', load)).toEqual([]);
  });
});

describe('scheduler', () => {
  it('spaces successes further apart and brings lapses back', () => {
    const first = review(undefined, 3, NOW);
    expect(Math.round((first.due - NOW) / DAY)).toBe(4);
    const second = review(first, 3, first.due);
    expect(second.s).toBeGreaterThan(first.s);
    const lapse = review(second, 1, second.due);
    expect(lapse.due - second.due).toBe(10 * 60_000);
    expect(lapse.s).toBeLessThan(second.s);
    expect(lapse.lapses).toBe(1);
    const [hard, good, easy] = ([2, 3, 4] as const).map((g) => review(first, g, first.due).s);
    expect(hard).toBeLessThan(good);
    expect(good).toBeLessThan(easy);
    expect(retrievability(first.s, first.s)).toBeCloseTo(0.9, 6);
  });
});

const entry = { lemma: 'ciudad', pos: 'noun', gloss: 'city', form: '' };

describe('words', () => {
  it('saves, keeps history on re-saving, counts reviews and cuts a cloze', () => {
    let s = W.addWord(W.emptySpanish(), W.makeWord('Ciudad', entry, { sentence: 'La ciudad es grande.' }, NOW));
    expect(W.dueWords(s, NOW)).toHaveLength(1);
    s = W.rate(s, 'ciudad|noun', 3, NOW);
    expect(W.dueWords(s, NOW)).toHaveLength(0);
    s = W.addWord(s, W.makeWord('ciudad', entry, {}, NOW + DAY));
    expect(s.words['ciudad|noun'].card?.reps).toBe(1);
    expect(Object.values(s.reviews)).toEqual([1]);
    expect(W.cloze({ word: 'ciudad', sentence: 'La ciudadanía de la Ciudad.' })).toEqual(['La ciudadanía de la ', 'Ciudad', '.']);
    expect(W.cloze({ word: 'ño', sentence: 'año' })).toBeNull();
  });
  it('takes the reader’s changes and ignores junk', () => {
    const s = W.applySaved(W.emptySpanish(), [{ id: 'a|b', word: 'a', gloss: 'x', at: 5 }, { id: '__proto__', word: 'a', gloss: 'x' }, null, { id: 'c' }], NOW);
    expect(Object.keys(s.words)).toEqual(['a|b']);
    expect(W.applySaved(s, [{ id: 'a|b', removed: true }]).words).toEqual({});
  });
});

describe('the new topic', () => {
  const { spanish: _, ...old } = R.DEFAULT_LEVELS;

  it('fills levels stored before it existed', () => {
    const saved = R.serialise({ ...R.createModel(), levels: old as R.Levels });
    expect(R.deserialise(saved)!.levels.spanish).toBe('some');
  });
  it('accepts old backups and checks saved words', () => {
    const backup = (data: object) => ({ app: 'better-scroll', version: 1, exportedAt: '', data });
    expect(checkBackup(backup({ settings: { levels: old } }))).toBeNull();
    expect(checkBackup(backup({ spanish: { words: { a: {} }, reviews: {} } }))).toMatch(/words/);
  });
  it('is 3 or 4 cards in 60 by default, follows the level, and leaves taste to order within', () => {
    const random = R.rng(5);
    const pool: FeedItem[] = Array.from({ length: 500 }, (_, i) => ({
      id: `${i}`, url: 'https://e.com', title: '', summary: '', source: `s${i % 9}`, sourceName: 'S',
      topic: i % 8 === 0 ? 'spanish' : R.TOPICS[i % 7], kind: 'news', publishedAt: new Date(NOW - random() * DAY).toISOString(), buzz: 0,
    }));
    const n = (spanish: R.Level, taste: number) =>
      R.rank(pool, new Map([['t:spanish', taste]]), { now: NOW, levels: { ...R.DEFAULT_LEVELS, spanish } })
        .slice(0, 60).filter((i) => i.topic === 'spanish').length;
    for (const taste of [-2, 0, 5]) {
      expect(n('some', taste)).toBeGreaterThanOrEqual(3);
      expect(n('some', taste)).toBeLessThanOrEqual(4);
    }
    expect(n('lots', 0)).toBeGreaterThanOrEqual(6);
    expect(n('lots', 5)).toBeLessThanOrEqual(9);
  });
  it('gets one review card, counted in the session', () => {
    const items = Array.from({ length: 100 }, (_, i) => ({ id: `${i}` }) as FeedItem);
    const out = compose(items, [], [], 60, 3);
    expect(out).toHaveLength(60);
    expect(out.filter((e) => e.kind === 'review')).toHaveLength(1);
  });
});
