import type { DuoPuzzle } from '../lib/types';
import { Controls, Shell, type GameProps } from './Shell';
import { Grid, where } from './Grid';
import { TRIANGLE } from './art';
import { useGame } from './useGame';
import * as L from './logic/duo';

const NAMES = ['circle', 'triangle'];

export default function Duo({ puzzle: p, date, storeKey, onBack }: GameProps<DuoPuzzle>) {
  const g = useGame<L.Cell[]>(storeKey, () => [...p.givens]);
  const cells = g.rec.data;
  const bad = L.conflicts(p, cells);
  const put = (next: L.Cell[], extra?: { hints: number }) => g.move(next, true, { ...extra, ...(L.isSolved(p, next) ? { done: true } : {}) });

  return (
    <Shell id="duo" date={date} rec={g.rec} time={g.time} onBack={onBack}>
      <Grid n={6} label="Duo board"
        cellLabel={(i) => `${where(i, 6)}, ${cells[i] === null ? 'empty' : NAMES[cells[i]!]}${p.givens[i] !== null ? ', fixed' : ''}${bad.has(i) ? ', conflict' : ''}${p.edges.filter((e) => e.a === i || e.b === i).map((e) => `, ${e.rel === '=' ? 'matches' : 'differs from'} ${where(e.a === i ? e.b : e.a, 6)}`).join('')}`}
        cellClass={(i) => `${p.givens[i] !== null ? 'given' : ''} ${bad.has(i) ? 'bad' : ''}`}
        renderCell={(i) => cells[i] === 0 ? (
          <svg viewBox="0 0 24 24" className="g-circle pop" aria-hidden="true"><circle cx="12" cy="12" r="8.4" /></svg>
        ) : cells[i] === 1 ? (
          <svg viewBox="0 0 24 24" className="g-triangle pop" aria-hidden="true"><path d={TRIANGLE} /></svg>
        ) : null}
        over={<svg className="g-over" viewBox="0 0 6 6" aria-hidden="true">
          {p.edges.map((e, k) => {
            const x = ((e.a % 6) + (e.b % 6)) / 2 + 0.5, y = (Math.floor(e.a / 6) + Math.floor(e.b / 6)) / 2 + 0.5;
            return (
              <g key={k} className="g-edge" transform={`translate(${x} ${y})`}>
                <circle r=".16" />
                <path d={e.rel === '=' ? 'M-.07 -.035h.14M-.07 .035h.14' : 'M-.055 -.055l.11 .11M.055 -.055l-.11 .11'} />
              </g>
            );
          })}
        </svg>}
        onDown={(i) => {
          if (p.givens[i] !== null || g.rec.done) return;
          const next = [...g.current().data];
          next[i] = next[i] === null ? 0 : next[i] === 0 ? 1 : null;
          put(next);
        }}
      />
      <Controls done={g.rec.done} canUndo={g.rec.history.length > 0} onUndo={g.undo}
        onHint={() => put(L.hint(p, cells), { hints: g.rec.hints + 1 })}
        onReset={() => put([...p.givens])} />
    </Shell>
  );
}
