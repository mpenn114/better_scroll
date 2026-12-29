export type Op = '+' | '−' | '×' | '÷';
export const OPS: Op[] = ['+', '−', '×', '÷'];
/** A step combines the tile in slot a with the tile in slot b; the result takes b's slot. */
export interface Step { a: number; b: number; op: Op }
export interface TargetState { steps: Step[]; away?: number }

export function apply(x: number, op: Op, y: number): number | string {
  if (op === '+') return x + y;
  if (op === '×') return x * y;
  if (op === '−') return x > y ? x - y : `${x} − ${y} would not leave a positive number.`;
  return x % y === 0 ? x / y : `${x} ÷ ${y} is not a whole number.`;
}

/** Replay steps over the starting numbers: the six slots now, the steps as text and every value made. */
export function play(numbers: number[], steps: Step[]) {
  const slots: (number | null)[] = [...numbers];
  const lines: string[] = [];
  const made: number[] = [];
  for (const { a, b, op } of steps) {
    const x = slots[a], y = slots[b];
    if (a === b || x == null || y == null) break;
    const v = apply(x, op, y);
    if (typeof v !== 'number') break;
    slots[a] = null;
    slots[b] = v;
    lines.push(`${x} ${op} ${y} = ${v}`);
    made.push(v);
  }
  return { slots, lines, made };
}

/** The value nearest the target among the starting numbers and everything made. */
export const closest = (values: number[], target: number) =>
  values.reduce((best, v) => (Math.abs(v - target) < Math.abs(best - target) ? v : best));
