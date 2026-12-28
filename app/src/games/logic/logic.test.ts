import { describe, expect, it } from 'vitest';
import type { ChessPuzzle, CrownsPuzzle, DuoPuzzle, SudokuPuzzle, TrailPuzzle } from '../../lib/types';
import * as crowns from './crowns';
import * as duo from './duo';
import * as trail from './trail';
import * as sudoku from './sudoku';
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
describe('sudoku', () => {
  const sol = [1,2,3,4,5,6, 4,5,6,1,2,3, 2,3,4,5,6,1, 5,6,1,2,3,4, 3,4,5,6,1,2, 6,1,2,3,4,5];
  const p: SudokuPuzzle = { givens: Array(36).fill(null), solution: sol };
  it('completes and flags conflicts', () => {
    expect(sudoku.isSolved(p, sol)).toBe(true);
    expect(sudoku.conflicts([1, 1, ...Array(34).fill(null)])).toEqual(new Set([0, 1]));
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
