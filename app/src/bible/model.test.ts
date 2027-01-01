import { describe, expect, it } from 'vitest';
import {
  MAX_READ_SECONDS, MIN_READ_SECONDS, advance, bookProgress, loggedToday, markMatches, nivUrl, parseReference, quote, readingDay,
  reference, requiredSeconds, search, step, swipeDirection, topVerse, validPlace, versesOf, type Book, type Chapter, migratePrefs } from './model';

const books: Book[] = [
  { id: 'GEN', name: 'Genesis', chapters: 50 },
  { id: 'PSA', name: 'Psalms', chapters: 150 },
  { id: 'OBA', name: 'Obadiah', chapters: 1 },
  { id: 'JHN', name: 'John', chapters: 21 },
  { id: '1JN', name: '1 John', chapters: 5 },
];
const ch: Chapter = [['s', 'Heading'], ['q1', [1, 'The LORD is my shepherd;']], ['q2', 'I shall not want.'], ['b'], ['p', [2, 'He makes me lie down.']]];
const wordy = (n: number): Chapter => [['p', [1, 'word '.repeat(n)]]];

describe('navigation', () => {
  it('moves on only from a finished chapter', () => {
    const at = { t: 'web', b: 'JHN', c: 3, v: 16 };
    expect(advance(books, at, 'JHN.3')).toEqual({ t: 'web', b: 'JHN', c: 4, v: 0 });
    expect(advance(books, { ...at, c: 21 }, 'JHN.21')).toEqual({ t: 'web', b: '1JN', c: 1, v: 0 });
    expect(advance(books, at, 'JHN.2')).toBeNull();
    expect(advance(books, at, '')).toBeNull();
    expect(advance([{ id: 'REV', name: 'Revelation', chapters: 22 }], { ...at, b: 'REV', c: 22 }, 'REV.22')).toBeNull();
  });
  it('crosses book boundaries and stops at the ends', () => {
    expect(step(books, 'GEN', 50, 1)).toEqual({ b: 'PSA', c: 1 });
    expect(step(books, 'JHN', 1, -1)).toEqual({ b: 'OBA', c: 1 });
    expect(step(books, 'GEN', 1, -1)).toBeNull();
    expect(step(books, '1JN', 5, 1)).toBeNull();
  });
  it('repairs a stored place', () => {
    const index = { books, translations: [{ id: 'bsb', name: '', short: '' }] };
    expect(validPlace(index, { t: 'x', b: 'OBA', c: 9, v: 3 })).toEqual({ t: 'bsb', b: 'OBA', c: 1, v: 3 });
  });
});

describe('reading time', () => {
  it('is words / 500 minutes, clamped', () => {
    expect([MIN_READ_SECONDS, MAX_READ_SECONDS]).toEqual([15, 120]);
    expect(requiredSeconds(wordy(20))).toBe(15);
    expect(requiredSeconds(wordy(500))).toBe(60);
    expect(requiredSeconds(wordy(5000))).toBe(120);
  });
  it('starts the day at 6am', () => {
    expect(readingDay(new Date(2026, 0, 1, 5, 59))).toBe('2025-12-31');
    expect(readingDay(new Date(2026, 0, 1, 6, 0))).toBe('2026-1-1');
  });
  it('knows whether a chapter is already logged today', () => {
    const log = [{ book: 'JHN', chapter: 3, at: new Date(2026, 2, 1, 7).toISOString(), seconds: 40 }];
    expect(loggedToday(log, 'JHN', 3, new Date(2026, 2, 2, 5))).toBe(true);
    expect(loggedToday(log, 'JHN', 3, new Date(2026, 2, 2, 7))).toBe(false);
    expect(loggedToday(log, 'JHN', 4, new Date(2026, 2, 1, 8))).toBe(false);
  });
});

describe('text and references', () => {
  it('joins verse continuations and skips headings', () => {
    expect(versesOf(ch)[0]).toEqual({ v: 1, text: 'The LORD is my shepherd; I shall not want.' });
  });
  it('formats ranges and quotes', () => {
    expect(reference(books, 'JHN', 3, [18, 16, 17, 21])).toBe('John 3:16–18, 21');
    expect(quote(books, 'PSA', 23, ch, [2], 'BSB')).toBe('He makes me lie down.\n— Psalm 23:2 (BSB)');
  });
  it('parses typed references', () => {
    expect(parseReference(books, 'jn 3:16')).toEqual({ b: 'JHN', c: 3, v: 16 });
    expect(parseReference(books, '1 john 2')).toEqual({ b: '1JN', c: 2, v: 0 });
    expect(parseReference(books, 'Obadiah 4')).toEqual({ b: 'OBA', c: 1, v: 4 });
    expect(parseReference(books, 'John 30')).toBeNull();
    expect(parseReference(books, 'shepherd')).toBeNull();
  });
  it('builds the NIV link', () => {
    expect(nivUrl(books, '1JN', 2)).toBe('https://www.biblegateway.com/passage/?search=1+John+2&version=NIVUK');
  });
});

describe('search, progress and gestures', () => {
  it('finds all words, phrase matches first', () => {
    const texts = { PSA: [[['p', [1, 'want not, I shall'], [2, 'I shall not want.']]] as Chapter] };
    expect(search(books, texts, 'shall not want').map((h) => h.v)).toEqual([2, 1]);
    expect(search(books, texts, 'a')).toEqual([]);
  });
  it('marks matches without treating input as a pattern', () => {
    expect(markMatches('a (b) c', '(b)')).toEqual([['a ', false], ['(b)', true], [' c', false]]);
  });
  it('counts read chapters', () => {
    expect(bookProgress({ 'JHN.1': 1, 'JHN.3': 1, '1JN.2': 1 }, books[3])).toBe(2);
  });
  it('only treats clear horizontal flicks as swipes', () => {
    expect(swipeDirection(-120, 10, 200)).toBe(1);
    expect(swipeDirection(120, 10, 200)).toBe(-1);
    expect(swipeDirection(-80, 60, 200)).toBe(0);
    expect(swipeDirection(-120, 0, 900)).toBe(0);
  });
  it('picks the verse at the top', () => {
    const at = (a: number, b: number) => [{ v: 4, y: a }, { v: 5, y: b }];
    expect(topVerse(at(0, 90), 60)).toBe(4);
    expect(topVerse(at(-100, 20), 60)).toBe(5);
    expect(topVerse(at(-100, 300), 60)).toBe(4);
    expect(topVerse(at(-300, -100), 60)).toBe(5);
  });
});

describe('reading preferences', () => {
  it('moves the old default size once and keeps chosen sizes', () => {
    expect(migratePrefs({ size: 19, numbers: false })).toEqual({ size: 17, numbers: false, v: 2 });
    expect(migratePrefs({ size: 23, numbers: true }).size).toBe(23);
    expect(migratePrefs({ size: 19, numbers: true, v: 2 }).size).toBe(19);
  });
});
