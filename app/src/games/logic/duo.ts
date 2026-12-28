import type { DuoPuzzle } from '../../lib/types';

export type Cell = 0 | 1 | null;
const N = 6;

export function conflicts(p: DuoPuzzle, cells: Cell[]): Set<number> {
  const bad = new Set<number>();
  for (let k = 0; k < N; k++) {
    const lines = [
      Array.from({ length: N }, (_, j) => k * N + j),
      Array.from({ length: N }, (_, j) => j * N + k),
    ];
    for (const line of lines) {
      for (let j = 0; j + 2 < N; j++) {
        const [a, b, c] = [line[j], line[j + 1], line[j + 2]];
        if (cells[a] !== null && cells[a] === cells[b] && cells[b] === cells[c]) [a, b, c].forEach((i) => bad.add(i));
      }
      for (const v of [0, 1]) {
        const same = line.filter((i) => cells[i] === v);
        if (same.length > N / 2) same.forEach((i) => bad.add(i));
      }
    }
  }
  for (const e of p.edges) {
    const a = cells[e.a], b = cells[e.b];
    if (a !== null && b !== null && (a === b) !== (e.rel === '=')) { bad.add(e.a); bad.add(e.b); }
  }
  return bad;
}
export const isSolved = (p: DuoPuzzle, cells: Cell[]) =>
  cells.length === N * N && cells.every((v, i) => v !== null && (p.givens[i] === null || p.givens[i] === v)) && conflicts(p, cells).size === 0;

export function hint(p: DuoPuzzle, cells: Cell[]): Cell[] {
  let i = cells.findIndex((v, j) => v !== null && v !== p.solution[j]);
  if (i < 0) i = cells.findIndex((v) => v === null);
  const next = [...cells];
  if (i >= 0) next[i] = p.solution[i];
  return next;
}
