import type { GameId } from '../lib/types';

export const CROWN = 'M3.2 8.2l4.6 3.6L12 5.2l4.2 6.6 4.6-3.6-1.7 9.3H4.9z';
export const SHIRT = 'M10 2L2 7l3 7 4-1.5V26h14V12.5l4 1.5 3-7-8-5c-1 2.5-3 3.500-6 3.500S11 4.500 10 2z';
export const TRIANGLE = 'M12 4.4c.5 0 .9.25 1.15.7l7.4 12.9c.5.9-.1 2-1.15 2H4.6c-1.05 0-1.65-1.1-1.15-2l7.4-12.9c.25-.45.65-.7 1.15-.7z';

export function CrownGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <path d={CROWN} />
      <rect x="4.9" y="18.6" width="14.2" height="2" rx=".6" />
      <circle cx="3.2" cy="7.4" r="1.5" /><circle cx="12" cy="4.4" r="1.6" /><circle cx="20.8" cy="7.4" r="1.5" />
    </svg>
  );
}

/** Small static emblem for each game, on a 48x48 viewbox. */
export function Motif({ id }: { id: GameId }) {
  const cell = (x: number, y: number, w: number, fill: string) => <rect key={`${x}-${y}`} x={x} y={y} width={w} height={w} fill={fill} />;
  return (
    <svg viewBox="0 0 48 48" className="g-motif" aria-hidden="true">
      <rect className="m-paper" x=".5" y=".5" width="47" height="47" rx="6" />
      {id === 'crowns' && <>
        {cell(8, 8, 16, 'var(--g-r3)')}{cell(24, 8, 16, 'var(--g-r2)')}{cell(8, 24, 16, 'var(--g-r0)')}{cell(24, 24, 16, 'var(--g-r1)')}
        <path className="m-line" d="M8 8h32v32H8zM24 8v32M8 24h32" />
        <g transform="translate(8.5 8) scale(.62)" className="m-ink"><path d={CROWN} /><rect x="4.9" y="18.6" width="14.2" height="2.4" /></g>
        <g transform="translate(24.5 24) scale(.62)" className="m-ink"><path d={CROWN} /><rect x="4.9" y="18.6" width="14.2" height="2.4" /></g>
      </>}
      {id === 'duo' && <>
        <path className="m-thin" d="M24 8v32M8 24h32" />
        <path className="m-line" d="M8 8h32v32H8z" />
        <circle cx="16" cy="16" r="5.5" fill="var(--t-tech)" /><circle cx="32" cy="32" r="5.5" fill="var(--t-tech)" />
        <path transform="translate(24.800 8.500) scale(.6)" fill="var(--t-cricket)" d={TRIANGLE} />
        <path transform="translate(8.800 24.500) scale(.6)" fill="var(--t-cricket)" d={TRIANGLE} />
      </>}
      {id === 'trail' && <>
        <path className="m-path" d="M13 13h22v11H13v11h22" />
        <circle cx="13" cy="13" r="5" className="m-ink" /><circle cx="35" cy="35" r="5" className="m-ink" />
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
