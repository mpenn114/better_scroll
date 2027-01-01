import { describe, expect, it, vi } from 'vitest';
import { creditNivResult, parseNivUrl } from './niv';
import type { Chapter } from '../bible/model';
import { getJSON } from './storage';

const books = [{ id: 'JHN', name: 'John', chapters: 21 }, { id: '1CO', name: '1 Corinthians', chapters: 16 }];
const chapter: Chapter = [['p', [1, Array(500).fill('word').join(' ')]]]; // needs 60 s
const load = { loadIndex: async () => ({ books, translations: [] }), loadBook: async () => Array(21).fill(chapter) };
const url = 'https://www.biblegateway.com/passage/?search=John+3&version=NIVUK';
const result = (p: object) => ({ url, maxDepth: 1, activeSeconds: 61, words: 900, openedAt: Date.parse('2026-03-10T08:00:00Z'), status: 'ok' as const, ...p });

describe('pending NIV reads', () => {
  it('parses the search parameter', () => {
    expect(parseNivUrl(url, books)).toEqual({ book: 'JHN', chapter: 3 });
    expect(parseNivUrl('https://www.biblegateway.com/passage/?search=1+Corinthians+13', books)).toEqual({ book: '1CO', chapter: 13 });
    expect(parseNivUrl('https://www.biblegateway.com/', books)).toBeNull();
  });
  it('logs a long enough read once and announces it', async () => {
    const dispatch = vi.fn();
    vi.stubGlobal('window', { dispatchEvent: dispatch });
    expect(await creditNivResult(result({ activeSeconds: 59 }), load)).toBe(false);
    expect(await creditNivResult(result({ status: 'failed' }), load)).toBe(false);
    expect(await creditNivResult(result({ url: 'https://example.com/?search=John+3' }), load)).toBe(false);
    expect(await creditNivResult(result({}), load)).toBe(true);
    expect(await creditNivResult(result({}), load)).toBe(false);
    expect(await getJSON<unknown[]>('bible.readLog', [])).toEqual([{ book: 'JHN', chapter: 3, at: '2026-03-10T08:00:00.000Z', seconds: 61 }]);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expect(await getJSON('bible.finished', '')).toBe('JHN.3');
    vi.unstubAllGlobals();
  });
});
