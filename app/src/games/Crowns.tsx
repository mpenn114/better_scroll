import { useEffect, useRef, useState } from 'react';
import type { CrownsPuzzle } from '../lib/types';
import { getJSON, setJSON } from '../lib/storage';
import { Controls, Shell, type GameProps } from './Shell';
import { Grid, where } from './Grid';
import { CrownGlyph } from './art';
import { useGame } from './useGame';
import * as L from './logic/crowns';

const NAMES = ['empty', 'crossed', 'crown'];

export default function Crowns({ puzzle: p, date, storeKey, onBack }: GameProps<CrownsPuzzle>) {
  const g = useGame<number[]>(storeKey, () => Array(p.n * p.n).fill(L.EMPTY));
  const [auto, setAuto] = useState(false);
  useEffect(() => { void getJSON('games.autoCross', false).then(setAuto); }, []);
  const gesture = useRef<{ start: number; dragged: boolean; erase: boolean; pushed: boolean } | null>(null);
  const cells = g.rec.data, done = g.rec.done;
  const autos = auto && !done ? L.autoMarks(p, cells) : new Set<number>();
  const bad = L.conflicts(p, cells);

  const put = (next: number[], push: boolean, extra?: { hints: number }) =>
    g.move(next, push, { ...extra, ...(L.isSolved(p, next) ? { done: true } : {}) });

  function paint(list: number[]) {
    const gs = gesture.current!;
    const next = [...g.current().data];
    let changed = false;
    for (const i of list) {
      if (next[i] === (gs.erase ? L.MARK : L.EMPTY)) { next[i] = gs.erase ? L.EMPTY : L.MARK; changed = true; }
    }
    if (changed) { put(next, !gs.pushed); gs.pushed = true; }
  }
  function up() {
    const gs = gesture.current;
    gesture.current = null;
    if (!gs || gs.dragged) return;
    const data = g.current().data, i = gs.start;
    const next = [...data];
    next[i] = data[i] === L.EMPTY && auto && L.autoMarks(p, data).has(i) ? L.CROWN : (data[i] + 1) % 3;
    put(next, true);
  }
  const lines: string[] = [];
  for (let i = 0; i < p.n * p.n; i++) {
    const r = Math.floor(i / p.n), c = i % p.n;
    if (c + 1 < p.n && p.regions[i] !== p.regions[i + 1]) lines.push(`M${c + 1} ${r}v1`);
    if (r + 1 < p.n && p.regions[i] !== p.regions[i + p.n]) lines.push(`M${c} ${r + 1}h1`);
  }

  return (
    <Shell id="crowns" date={date} rec={g.rec} time={g.time} onBack={onBack}>
      <Grid n={p.n} label="Crowns board"
        cellLabel={(i) => `${where(i, p.n)}, region ${p.regions[i] + 1}, ${cells[i] === 0 && autos.has(i) ? 'ruled out' : NAMES[cells[i]]}${bad.has(i) ? ', conflict' : ''}`}
        cellClass={(i) => `r${p.regions[i] % 10} ${bad.has(i) ? 'bad' : ''}`}
        renderCell={(i) => cells[i] === L.CROWN ? <CrownGlyph className="g-crown pop" /> : (cells[i] === L.MARK && !done) || autos.has(i) ? (
          <svg viewBox="0 0 24 24" className={`g-cross ${cells[i] === L.MARK ? 'pop' : 'auto'}`} aria-hidden="true"><path d="M8.5 8.5l7 7M15.5 8.5l-7 7" /></svg>
        ) : null}
        over={<svg className="g-over" viewBox={`0 0 ${p.n} ${p.n}`} preserveAspectRatio="none" aria-hidden="true">
          <path className="g-thick" d={lines.join('')} />
        </svg>}
        onDown={(i) => { gesture.current = done ? null : { start: i, dragged: false, erase: g.current().data[i] === L.MARK, pushed: false }; }}
        onEnter={(i) => {
          const gs = gesture.current;
          if (!gs) return;
          const first = !gs.dragged;
          gs.dragged = true;
          paint(first ? [gs.start, i] : [i]);
        }}
        onUp={up}
      />
      <Controls done={done} canUndo={g.rec.history.length > 0} onUndo={g.undo}
        onHint={() => put(L.hint(p, cells), true, { hints: g.rec.hints + 1 })}
        onReset={() => put(Array(p.n * p.n).fill(L.EMPTY), true)} />
      {!done && (
        <label className="g-check">
          <input type="checkbox" checked={auto} onChange={(e) => { setAuto(e.target.checked); void setJSON('games.autoCross', e.target.checked); }} />
          Auto-cross ruled-out squares
        </label>
      )}
    </Shell>
  );
}
