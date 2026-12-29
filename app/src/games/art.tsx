import type { GameId } from '../lib/types';

export const SHIRT = 'M10 2L2 7l3 7 4-1.5V26h14V12.5l4 1.5 3-7-8-5c-1 2.5-3 3.500-6 3.500S11 4.500 10 2z';

/** Small static emblem for each game, on a 48x48 viewbox. */
export function Motif({ id }: { id: GameId }) {
  const cell = (x: number, y: number, w: number, fill: string) => <rect key={`${x}-${y}`} x={x} y={y} width={w} height={w} fill={fill} />;
  return (
    <svg viewBox="0 0 48 48" className="g-motif" aria-hidden="true">
      <rect className="m-paper" x=".5" y=".5" width="47" height="47" rx="6" />
      {id === 'challenge' && <>
        <path className="m-area" d="M9 38L31 10v28z" />
        <path className="m-line" d="M9 38L31 10v28zM26 38v-5h5M16 38a7 7 0 0 0-2.700-5.500" />
        <text x="39" y="20">?</text>
      </>}
      {id === 'code' && <>
        <path className="m-line" d="M14 10l-6 6 6 6M34 10l6 6-6 6M27 8l-6 16" />
        <path className="m-code" d="M9 31h14M15 36h20" />
        <path className="m-code accent" d="M27 31h11M15 41h9" />
      </>}
      {id === 'target' && <>
        <circle className="m-line" cx="24" cy="24" r="16" />
        <circle className="m-thin" cx="24" cy="24" r="10" />
        <circle cx="24" cy="24" r="4.500" fill="var(--accent)" />
        <path className="m-thin" d="M24 4v8M24 36v8M4 24h8M36 24h8" />
      </>}
      {id === 'lineup' && <>
        <path className="m-thin" d="M8 7h32v34H8zM8 24h32M18 7v5h12V7M18 41v-5h12v5" />
        {[[24, 35], [15, 27], [33, 27], [24, 19], [15, 11], [33, 11]].map(([x, y]) => (
          <path key={`${x}${y}`} className="m-ink" transform={`translate(${x - 5} ${y - 4.5}) scale(.31)`} d={SHIRT} />
        ))}
      </>}
      {id === 'chess' && <>
        {[0, 1, 2, 3].flatMap((r) => [0, 1, 2, 3].map((c) => cell(8 + c * 8, 8 + r * 8, 8, (r + c) % 2 ? 'var(--g-sq-d)' : 'var(--g-sq-l)')))}
        <path transform="translate(8 6) scale(.74)" className="m-knight" d="M11 37c0-10 5-13 9-17l-7 4-5-2-1-5 9-8 3-6 4 5c11 1 15 12 14 29z" />
      </>}
      {id === 'posterior' && <>
        <path className="m-area" d="M17 38V24c2-7 4-12 7-12s5 5 7 12v14z" />
        <path className="m-line" d="M7 38c10 0 11-26 17-26s7 26 17 26M7 38h34" />
      </>}
    </svg>
  );
}
