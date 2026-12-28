import { describe, expect, it } from 'vitest';
import type { ChessPuzzle, CrownsPuzzle, DuoPuzzle, TrailPuzzle } from '../../lib/types';
import * as crowns from './crowns';
import * as duo from './duo';
import * as trail from './trail';
import { guess, isComplete, rows, score, surname } from './lineup';
import { judge } from './chess';
import { calibration, intervalScore, mass, probabilityScore } from './posterior';
import { available, formatTime, shareText, streak } from './days';

describe('crowns', () => {
  const p: CrownsPuzzle = { n: 4, regions: [0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3], solution: [1, 3, 0, 2] };
  const place = (cells: number[]): number[] => Array.from({ length: 16 }, (_, i) => (cells.includes(i) ? 2 : 0));
  it('judges by the rules', () => {
    expect(crowns.isSolved(p, place([1, 7, 8, 14]))).toBe(true);
    expect(crowns.isSolved(p, place([2, 4, 11, 13]))).toBe(true); // not the stored solution
    expect(crowns.isSolved(p, place([0, 5, 10, 15]))).toBe(false);
    expect(crowns.conflicts(p, place([0, 5]))).toEqual(new Set([0, 5]));
  });
  it('hints reach a solution from a wrong board', () => {
    let c = place([0]);
    for (let i = 0; i < 4; i++) c = crowns.hint(p, c);
    expect(crowns.isSolved(p, c)).toBe(true);
  });
});
describe('duo', () => {
  const solution = [0, 0, 1, 0, 1, 1, 1, 1, 0, 1, 0, 0] as (0 | 1)[];
  const p: DuoPuzzle = { n: 6, givens: Array(36).fill(null), edges: [{ a: 0, b: 1, rel: '=' }], solution: [] };
  it('finds triples, counts and edges', () => {
    const c = Array<duo.Cell>(36).fill(null);
    solution.forEach((v, i) => (c[i] = v));
    expect(duo.conflicts(p, c).size).toBe(0);
    c[1] = 1;
    expect(duo.conflicts(p, c).has(0)).toBe(true);
    expect(duo.isSolved(p, c)).toBe(false);
  });
});
describe('trail', () => {
  const p: TrailPuzzle = { n: 2, numbers: [{ cell: 0, k: 1 }, { cell: 2, k: 2 }], walls: [{ a: 0, b: 2 }], solution: [0, 1, 3, 2] };
  it('respects walls, truncates and completes', () => {
    expect(trail.step(p, [0], 2)).toEqual([0]);
    expect(trail.step(p, [0, 1, 3], 0)).toEqual([0]);
    expect(trail.isSolved(p, [0, 1, 3, 2])).toBe(true);
    expect(trail.isSolved(p, [0, 1, 3])).toBe(false);
    expect(trail.hint(p, [0, 2])).toEqual([0, 1]);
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
    expect(shareText('Crowns', '2026-01-01', 102_000, 0, false)).toContain('Solved in 1:42');
  });
});
