// Original piece set on a 45x45 viewbox: a filled silhouette plus a few detail strokes.
const BASE = 'M10.5 34.5h24c1.2 0 2 .8 2 2V39h-28v-2.500c0-1.200.8-2 2-2z';
const SHAPES: Record<string, { body: string; detail?: string }> = {
  p: { body: 'M22.500 9a6 6 0 0 1 3.800 10.600c1.600.5 3 1.500 3 2.900h-4c.2 4.600 2.200 8 5.700 12H14c3.500-4 5.500-7.400 5.700-12h-4c0-1.400 1.400-2.400 3-2.900A6 6 0 0 1 22.500 9z' },
  r: { body: 'M11.500 8h5v3.500h3.500V8h5v3.500h3.500V8h5v9l-3.500 3 .8 10.500 2.700 4h-22l2.700-4L15 20l-3.500-3z', detail: 'M15 20h15M14.200 30.500h16.600' },
  n: { body: 'M13.500 34.500c0-8 6.500-10.500 8.500-16l-6.500 4.500c-1.500 2.500-4 3-6 1.500-1.800-1.400-1.600-3.200-.5-4.700l7-8.300 1.5-5 4.500 3.500c9.500.5 13.500 9.500 12.500 24.500z', detail: 'M24 11c6 2.500 8 9 7.500 19' },
  b: { body: 'M22.500 5a2.800 2.800 0 0 1 1.700 5c4.300 3 7.300 7.300 7.300 11.800 0 3.200-1.500 5.500-3.500 7l2 5.700H15l2-5.700c-2-1.500-3.500-3.800-3.500-7 0-4.500 3-8.800 7.300-11.800a2.800 2.800 0 0 1 1.700-5z', detail: 'M22.500 16v8M18.500 20h8M17 28.800h11' },
  q: { body: 'M9 13l6 9.500 1.500-13 6 12.500 6-12.500 1.500 13 6-9.500-4 17.500 1.500 4h-22l1.500-4z', detail: 'M13 30.500h19' },
  k: { body: 'M21 4h3v3.500h3.500v3H24V15c1.500-1.500 3.500-2.500 6-2.500 4.5 0 7.500 3.500 7.500 7.500 0 5-5 7-7 10.500l1 4H13.500l1-4c-2-3.500-7-5.500-7-10.5 0-4 3-7.500 7.500-7.500 2.500 0 4.500 1 6 2.500v-4.500h-3.500v-3H21z', detail: 'M22.500 17v12M14.500 30.500c5-2 11-2 16 0' },
};
export const PIECE_NAMES: Record<string, string> = { p: 'pawn', r: 'rook', n: 'knight', b: 'bishop', q: 'queen', k: 'king' };

export function Piece({ type, color }: { type: string; color: 'w' | 'b' }) {
  const s = SHAPES[type];
  return (
    <svg viewBox="0 0 45 45" className={`g-piece ${color}`} aria-hidden="true">
      <path d={s.body} />
      <path d={BASE} />
      {type === 'q' && [[8.5, 11.5], [16.5, 8], [28.5, 8], [36.5, 11.5]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="2.6" />)}
      {s.detail && <path className="detail" d={s.detail} />}
      {type === 'n' && <circle className="eye" cx="19" cy="13.500" r="1.5" />}
    </svg>
  );
}
