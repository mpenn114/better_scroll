import type { TrailPuzzle } from '../../lib/types';
import { adjacent } from './grid';

export const numberAt = (p: TrailPuzzle) => new Map(p.numbers.map((x) => [x.cell, x.k]));
export const startCell = (p: TrailPuzzle) => p.numbers.find((x) => x.k === 1)!.cell;
export const walled = (p: TrailPuzzle, a: number, b: number) =>
  p.walls.some((w) => (w.a === a && w.b === b) || (w.a === b && w.b === a));

export function canExtend(p: TrailPuzzle, path: number[], cell: number): boolean {
  const end = path[path.length - 1];
  if (path.includes(cell) || !adjacent(end, cell, p.n) || walled(p, end, cell)) return false;
  const nums = numberAt(p), k = nums.get(cell);
  const seen = path.filter((c) => nums.has(c)).length;
  if (nums.get(end) === p.numbers.length) return false;
  return k === undefined || k === seen + 1;
}
/** Pointer entering (or tapping) a cell: truncate to it if already on the path, else extend if legal. */
export function step(p: TrailPuzzle, path: number[], cell: number): number[] {
  const at = path.indexOf(cell);
  if (at >= 0) return at === path.length - 1 ? path : path.slice(0, at + 1);
  return canExtend(p, path, cell) ? [...path, cell] : path;
}
export function isSolved(p: TrailPuzzle, path: number[]): boolean {
  if (path.length !== p.n * p.n || new Set(path).size !== path.length || path[0] !== startCell(p)) return false;
  for (let i = 1; i < path.length; i++)
    if (!adjacent(path[i - 1], path[i], p.n) || walled(p, path[i - 1], path[i])) return false;
  const nums = numberAt(p);
  const order = path.flatMap((c) => (nums.has(c) ? [nums.get(c)!] : []));
  return order.length === p.numbers.length && order.every((k, i) => k === i + 1) && nums.get(path[path.length - 1]) === p.numbers.length;
}
/** Keep the correct prefix and add one more correct cell. */
export function hint(p: TrailPuzzle, path: number[]): number[] {
  let i = 0;
  while (i < path.length && path[i] === p.solution[i]) i++;
  return p.solution.slice(0, i + 1);
}
