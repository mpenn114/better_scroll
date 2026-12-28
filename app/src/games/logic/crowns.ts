import type { CrownsPuzzle } from '../../lib/types';
import { rc } from './grid';

export const EMPTY = 0, MARK = 1, CROWN = 2;

/** True if crowns at cells a and b break a rule. */
export function attacks(p: CrownsPuzzle, a: number, b: number): boolean {
  const [ar, ac] = rc(a, p.n), [br, bc] = rc(b, p.n);
  return ar === br || ac === bc || p.regions[a] === p.regions[b] || (Math.abs(ar - br) <= 1 && Math.abs(ac - bc) <= 1);
}
const crownCells = (cells: number[]) => cells.flatMap((v, i) => (v === CROWN ? [i] : []));

export function conflicts(p: CrownsPuzzle, cells: number[]): Set<number> {
  const q = crownCells(cells), bad = new Set<number>();
  for (const a of q) for (const b of q) if (a !== b && attacks(p, a, b)) bad.add(a);
  return bad;
}
export const isSolved = (p: CrownsPuzzle, cells: number[]) => crownCells(cells).length === p.n && conflicts(p, cells).size === 0;

/** Cells ruled out by the crowns already placed. */
export function autoMarks(p: CrownsPuzzle, cells: number[]): Set<number> {
  const out = new Set<number>();
  for (const q of crownCells(cells)) cells.forEach((v, i) => { if (v !== CROWN && i !== q && attacks(p, q, i)) out.add(i); });
  return out;
}
export function hint(p: CrownsPuzzle, cells: number[]): number[] {
  const target = p.solution.map((c, r) => r * p.n + c).find((i) => cells[i] !== CROWN);
  const next = [...cells];
  const good = new Set(p.solution.map((c, r) => r * p.n + c));
  if (target === undefined) return next.map((v, i) => (v === CROWN && !good.has(i) ? EMPTY : v));
  next.forEach((v, i) => { if (v === CROWN && !good.has(i) && attacks(p, target, i)) next[i] = EMPTY; });
  next[target] = CROWN;
  // once every true crown is down, clear any leftover wrong ones
  if ([...good].every((i) => next[i] === CROWN)) next.forEach((v, i) => { if (v === CROWN && !good.has(i)) next[i] = EMPTY; });
  return next;
}
