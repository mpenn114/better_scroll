import type { SudokuPuzzle } from '../../lib/types';
import { rc } from './grid';

export type Cell = number | null;
const box = (r: number, c: number) => Math.floor(r / 2) * 2 + Math.floor(c / 3);

export function peers(a: number, b: number): boolean {
  if (a === b) return false;
  const [ar, ac] = rc(a, 6), [br, bc] = rc(b, 6);
  return ar === br || ac === bc || box(ar, ac) === box(br, bc);
}
export function conflicts(cells: Cell[]): Set<number> {
  const bad = new Set<number>();
  cells.forEach((v, i) => cells.forEach((w, j) => { if (v !== null && v === w && peers(i, j)) bad.add(i); }));
  return bad;
}
export const isSolved = (p: SudokuPuzzle, cells: Cell[]) =>
  cells.length === 36 &&
  cells.every((v, i) => v !== null && v >= 1 && v <= 6 && (p.givens[i] === null || p.givens[i] === v)) &&
  conflicts(cells).size === 0;

/** Cell to correct: the preferred one if wrong or empty, else the first wrong, else the first empty. */
export function hintCell(p: SudokuPuzzle, cells: Cell[], prefer: number | null): number {
  if (prefer !== null && cells[prefer] !== p.solution[prefer]) return prefer;
  const wrong = cells.findIndex((v, i) => v !== null && v !== p.solution[i]);
  return wrong >= 0 ? wrong : cells.findIndex((v) => v === null);
}
