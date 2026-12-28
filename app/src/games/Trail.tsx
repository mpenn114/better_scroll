import { useRef } from 'react';
import type { TrailPuzzle } from '../lib/types';
import { Controls, Shell, type GameProps } from './Shell';
import { Grid, where } from './Grid';
import { useGame } from './useGame';
import * as L from './logic/trail';

export default function Trail({ puzzle: p, date, storeKey, onBack }: GameProps<TrailPuzzle>) {
  const g = useGame<number[]>(storeKey, () => [L.startCell(p)]);
  const path = g.rec.data, nums = L.numberAt(p), n = p.n;
  const pushed = useRef(false);
  const put = (next: number[], push: boolean, extra?: { hints: number }) =>
    g.move(next, push, { ...extra, ...(L.isSolved(p, next) ? { done: true } : {}) });
  function go(cell: number) {
    const cur = g.current().data;
    const next = L.step(p, cur, cell);
    if (next === cur) return;
    put(next, !pushed.current);
    pushed.current = true;
  }
  const xy = (c: number) => [(c % n) + 0.5, Math.floor(c / n) + 0.5];
  const points = path.map((c) => xy(c).join(',')).join(' ');
  const end = path[path.length - 1];

  return (
    <Shell id="trail" date={date} rec={g.rec} time={g.time} onBack={onBack}>
      <Grid n={n} label="Trail board"
        cellLabel={(i) => {
          const at = path.indexOf(i);
          const walls = p.walls.filter((w) => w.a === i || w.b === i).map((w) => `, wall to ${where(w.a === i ? w.b : w.a, n)}`).join('');
          return `${where(i, n)}${nums.has(i) ? `, number ${nums.get(i)}` : ''}${at >= 0 ? `, path step ${at + 1}` : ''}${walls}`;
        }}
        cellClass={(i) => (path.includes(i) ? 'on' : '')}
        renderCell={(i) => nums.has(i) ? <span className={`g-num ${path.includes(i) ? 'on' : ''}`}>{nums.get(i)}</span> : null}
        under={<svg className="g-over g-under" viewBox={`0 0 ${n} ${n}`} aria-hidden="true">
          {path.length > 1 && <polyline className="g-path" points={points} />}
          {!g.rec.done && <circle className="g-head-dot" cx={xy(end)[0]} cy={xy(end)[1]} r=".2" />}
        </svg>}
        over={<svg className="g-over" viewBox={`0 0 ${n} ${n}`} aria-hidden="true">
          {p.walls.map((w, k) => {
            const [a, b] = [Math.min(w.a, w.b), Math.max(w.a, w.b)];
            const r = Math.floor(b / n), c = b % n;
            return b - a === 1 && Math.floor(a / n) === r
              ? <path key={k} className="g-wall" d={`M${c} ${r}v1`} />
              : <path key={k} className="g-wall" d={`M${c} ${r}h1`} />;
          })}
        </svg>}
        onDown={(i) => { pushed.current = false; go(i); }}
        onEnter={go}
      />
      <Controls done={g.rec.done} canUndo={g.rec.history.length > 0} onUndo={g.undo}
        onHint={() => put(L.hint(p, path), true, { hints: g.rec.hints + 1 })}
        onReset={() => put([L.startCell(p)], true)} />
    </Shell>
  );
}
