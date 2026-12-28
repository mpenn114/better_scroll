export const rc = (i: number, n: number) => [Math.floor(i / n), i % n] as const;
export function adjacent(a: number, b: number, n: number): boolean {
  const [ar, ac] = rc(a, n), [br, bc] = rc(b, n);
  return Math.abs(ar - br) + Math.abs(ac - bc) === 1;
}
