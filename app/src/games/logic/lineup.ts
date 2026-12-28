import type { LineupPlayer } from '../../lib/types';

export interface LineupState { found: number[]; level: number[]; wrong: number }
export const REVEALED = 4; // hint levels: 1 nationality, 2 career, 3 initials, 4 name revealed
const POINTS = [10, 7, 5, 2, 0];

const LETTERS: Record<string, string> = { ø: 'o', ł: 'l', đ: 'd', ð: 'd', ß: 'ss', æ: 'ae', œ: 'oe', ı: 'i', þ: 'th' };
export const normalise = (s: string) =>
  s.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[øłđðßæœıþ]/g, (c) => LETTERS[c])
    .replace(/['’`.]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
const compact = (s: string) => normalise(s).replace(/ /g, '');

function keys(p: LineupPlayer): string[] {
  const words = normalise(p.name).split(' ');
  const initialled = words.length > 1 ? [words[0][0] + words.slice(1).join('')] : [];
  return [...new Set([p.name, ...p.accept, ...initialled].map(compact).filter(Boolean))];
}
/** Edit distance counting a swap of neighbouring letters as one typo. */
export function distance(a: string, b: string): number {
  const d = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i ? (j ? 0 : i) : j)));
  for (let i = 1; i <= a.length; i++)
    for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
  return d[a.length][b.length];
}
const allowed = (key: string) => (key.length >= 9 ? 2 : key.length >= 5 ? 1 : 0);

export type Guess = { kind: 'found'; index: number } | { kind: 'already'; index: number } | { kind: 'ambiguous' } | { kind: 'wrong' };

/** `known` holds players already filled in (found or revealed). */
export function guess(input: string, players: LineupPlayer[], known: Set<number>): Guess {
  const q = compact(input);
  if (!q) return { kind: 'wrong' };
  const all = players.map((p, index) => {
    let best = Infinity;
    for (const k of keys(p)) {
      const d = distance(q, k);
      if (d <= allowed(k) && d < best) best = d;
    }
    return { index, best };
  });
  const min = Math.min(...all.map((m) => m.best));
  if (min === Infinity) return { kind: 'wrong' };
  const tied = all.filter((m) => m.best === min).map((m) => m.index);
  // a typo equally close to two different names is not accepted; a shared name is ambiguous
  if (min > 0 && tied.length > 1) {
    const shared = keys(players[tied[0]]).some((k) => distance(q, k) === min && tied.every((i) => keys(players[i]).includes(k)));
    if (!shared) return { kind: 'wrong' };
  }
  const open = tied.filter((i) => !known.has(i));
  if (!open.length) return { kind: 'already', index: tied[0] };
  return open.length === 1 ? { kind: 'found', index: open[0] } : { kind: 'ambiguous' };
}

/** Screen height (0 top, 1 bottom) per player: lines are spaced evenly so labels never collide. */
export function rows(players: LineupPlayer[]): number[] {
  const ys = players.filter((p) => p.started).map((p) => p.y ?? 0.5).sort((a, b) => a - b);
  const lines: number[][] = [];
  for (const y of ys) {
    const line = lines[lines.length - 1];
    if (line && y - line[line.length - 1] < 0.1) line.push(y);
    else lines.push([y]);
  }
  return players.map((p) => {
    const y = p.y ?? 0.5;
    const at = lines.findIndex((l) => l.includes(y));
    if (at < 0 || lines.length < 2) return 0.5;
    const mean = lines[at].reduce((a, b) => a + b, 0) / lines[at].length;
    return 1 - at / (lines.length - 1) - (y - mean) * 0.2;
  });
}

export const points = (s: LineupState, i: number) => (s.found.includes(i) ? POINTS[s.level[i] ?? 0] : 0);
/** Percentage of the maximum, every player counting equally. */
export const score = (s: LineupState, n: number) =>
  Math.round((10 * Array.from({ length: n }, (_, i) => points(s, i)).reduce((a, b) => a + b, 0)) / n);
export const known = (s: LineupState, i: number) => s.found.includes(i) || s.level[i] === REVEALED;
export const isComplete = (s: LineupState, n: number) => Array.from({ length: n }, (_, i) => i).every((i) => known(s, i));
export const hintsUsed = (s: LineupState) => s.level.reduce((a, b) => a + (b ?? 0), 0);
export const surname = (p: LineupPlayer) => {
  const w = p.name.split(' ');
  if (w.length === 1) return p.name;
  // keep particles with the surname: "van Dijk", "De Bruyne"
  const at = w.findIndex((x, i) => i > 0 && /^(van|von|de|der|den|da|di|dos|del|le|la|el|al|mac|ter)$/i.test(x));
  return w.slice(at > 0 ? at : -1).join(' ');
};
