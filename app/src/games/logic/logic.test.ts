import { describe, expect, it } from 'vitest';
import type { ChessPuzzle } from '../../lib/types';
import * as quiz from './quiz';
import * as target from './target';
import { highlight } from './python';
import { guess, isComplete, rows, score, surname } from './lineup';
import { judge } from './chess';
import { calibration, intervalScore, mass, probabilityScore } from './posterior';
import { available, formatTime, shareText, streak } from './days';

describe('challenge and code scoring', () => {
  it('pays full marks first time, part marks second, less a hint', () => {
    expect(quiz.marks({ tries: [2] }, 2)).toBe(10);
    expect(quiz.marks({ tries: [0, 2] }, 2)).toBe(5);
    expect(quiz.marks({ tries: [2], hint: true }, 2)).toBe(8);
    expect(quiz.marks({ tries: [0, 1], hint: true }, 2)).toBe(0);
    expect(quiz.resolved({ tries: [0] }, 2)).toBe(false);
    expect(quiz.resolved({ tries: [0, 1] }, 2)).toBe(true);
    expect(quiz.challengeScore({ at: 0, q: [{ tries: [1] }, undefined] }, [1, 2])).toBe(10);
    expect(quiz.codeScore({ at: 0, picks: [3, null] }, [3, 0])).toBe(1);
  });
});
describe('target', () => {
  it('allows only positive whole results', () => {
    expect(target.apply(75, '+', 3)).toBe(78);
    expect(target.apply(8, '÷', 2)).toBe(4);
    expect(typeof target.apply(7, '÷', 2)).toBe('string');
    expect(typeof target.apply(3, '−', 3)).toBe('string');
    expect(typeof target.apply(3, '−', 5)).toBe('string');
  });
  it('replays steps into the slot of the second number', () => {
    const r = target.play([75, 8, 3], [{ a: 0, b: 2, op: '+' }, { a: 2, b: 1, op: '×' }]);
    expect(r.slots).toEqual([null, 624, null]);
    expect(r.lines).toEqual(['75 + 3 = 78', '78 × 8 = 624']);
    expect(target.closest([75, 8, 3, ...r.made], 600)).toBe(624);
    expect(target.play([75, 8], [{ a: 0, b: 0, op: '+' }]).lines).toEqual([]); // stale or damaged progress
  });
});
describe('python colouring', () => {
  it('keeps every character and finds the parts', () => {
    const code = 'def f(n):  # "x"\n    s = f\'{n}#\'\n    return len(s) + 10 ____\n\n"""a\nb"""';
    const lines = highlight(code);
    expect(lines.map((l) => l.map((t) => t.text).join('')).join('\n')).toBe(code);
    const kinds = (i: number) => lines[i].filter((t) => t.kind).map((t) => `${t.kind}:${t.text}`);
    expect(kinds(0)).toEqual(['kw:def', 'fn:f', 'com:# "x"']);
    expect(kinds(1)).toEqual(["str:f'{n}#'"]);
    expect(kinds(2)).toEqual(['kw:return', 'fn:len', 'num:10', 'blank:____']);
    expect(kinds(5)).toEqual(['str:b"""']);
  });
});
describe('lineup', () => {
  const pl = (name: string, ...accept: string[]) => ({ name, accept, started: true, position: 'MF' as const, nationality: '', career: [], initials: '' });
  const side = [pl('David Silva', 'silva'), pl('Bernardo Silva', 'silva', 'bernardo'), pl('Martin Ødegaard', 'odegaard'),
    pl('Kevin De Bruyne', 'de bruyne'), pl('Jan Kane', 'kane'), pl('Ed Lane', 'lane'), pl('Trent Alexander-Arnold', 'alexander arnold')];
  const g = (q: string, known: number[] = []) => guess(q, side, new Set(known));
  it('normalises case, accents and punctuation', () => {
    expect(g('ODEGAARD')).toEqual({ kind: 'found', index: 2 });
    expect(g('Alexander Arnold')).toEqual({ kind: 'found', index: 6 });
    expect(g('debruyne')).toEqual({ kind: 'found', index: 3 });
  });
  it('tolerates typos only on long enough, unambiguous names', () => {
    expect(g('odegard')).toEqual({ kind: 'found', index: 2 });
    expect(g('alexandr arnld')).toEqual({ kind: 'found', index: 6 });
    expect(g('kene')).toEqual({ kind: 'wrong' });
    expect(g('sane')).toEqual({ kind: 'wrong' });
  });
  it('asks which of two shared surnames, and reports repeats', () => {
    expect(g('silva')).toEqual({ kind: 'ambiguous' });
    expect(g('silvq')).toEqual({ kind: 'ambiguous' });
    expect(g('d silva')).toEqual({ kind: 'found', index: 0 });
    expect(g('silva', [0])).toEqual({ kind: 'found', index: 1 });
    expect(g('kane', [4])).toEqual({ kind: 'already', index: 4 });
  });
  it('spaces formation lines evenly, goalkeeper at the bottom', () => {
    const at = (y: number) => ({ ...side[0], y });
    expect(rows([at(0.04), at(0.3), at(0.9)])).toEqual([1, 0.5, 0]);
  });
  it('scores by hint level', () => {
    const s = { found: [0, 1], level: [0, 2, 4, 0], wrong: 3 };
    expect(score(s, 4)).toBe(38);
    expect(isComplete(s, 4)).toBe(false);
    expect(surname(side[3])).toBe('De Bruyne');
  });
});
describe('chess', () => {
  const p: ChessPuzzle = { id: 'x', fen: '6k1/5ppp/8/8/8/8/5PPP/RQ4K1 w - - 0 1', moves: ['a1a8'], rating: 600, themes: [] };
  it('accepts any mate and rejects other moves', () => {
    expect(judge(p, 0, 'a1a8')).toBe('mate');
    expect(judge(p, 0, 'b1b8')).toBe('mate');
    expect(judge(p, 0, 'g2g3')).toBe('wrong');
    expect(judge(p, 0, 'a1h8')).toBe('wrong');
  });
});
describe('posterior scoring', () => {
  const d = Array.from({ length: 401 }, (_, i) => { const x = -4 + i / 50; return { x, y: Math.exp((-x * x) / 2) }; });
  it('scores the exact interval best', () => {
    expect(mass(d, -1.2816, 1.2816)).toBeCloseTo(0.8, 2);
    expect(intervalScore(d, -1.2816, 1.2816, -1.2816, 1.2816)).toBe(100);
    expect(intervalScore(d, 0, 0, -1.2816, 1.2816)).toBe(0);
    expect(intervalScore(d, -2.5, 2.5, -1.2816, 1.2816)).toBeLessThan(70);
    expect(probabilityScore(0.7, 0.7)).toBe(100);
    expect(probabilityScore(0.1, 0.9)).toBe(0);
    expect(calibration([{ type: 'interval', score: 50, covered: 0.6 }, { type: 'probability', score: 100 }]))
      .toEqual({ coverage: 0.6, intervals: 1, meanScore: 75, rounds: 2 });
  });
});
describe('days', () => {
  it('never shows the future, and counts streaks', () => {
    expect(available([{ date: '2026-01-03' }, { date: '2026-01-01' }], '2026-01-02')).toEqual([{ date: '2026-01-01' }]);
    expect(streak(new Set(['2025-12-31', '2026-01-01']), '2026-01-02')).toBe(2);
    expect(streak(new Set(['2025-12-31']), '2026-01-02')).toBe(0);
    expect(formatTime(102_000)).toBe('1:42');
    expect(shareText('Chess', '2026-01-01', 102_000, 0, false)).toContain('Solved in 1:42');
  });
});
