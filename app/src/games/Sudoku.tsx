import { useState } from 'react';
import type { SudokuPuzzle } from '../lib/types';
import { Controls, Shell, type GameProps } from './Shell';
import { Grid, where } from './Grid';
import { useGame } from './useGame';
import * as L from './logic/sudoku';

interface State { cells: L.Cell[]; notes: number[] }
const DIGITS = [1, 2, 3, 4, 5, 6];

export default function Sudoku({ puzzle: p, date, storeKey, onBack }: GameProps<SudokuPuzzle>) {
  const g = useGame<State>(storeKey, () => ({ cells: [...p.givens], notes: Array(36).fill(0) }));
  const { cells, notes } = g.rec.data;
  const [sel, setSel] = useState<number | null>(null);
  const [pencil, setPencil] = useState(false);
  const bad = L.conflicts(cells);

  const put = (s: State, extra?: { hints: number }) => g.move(s, true, { ...extra, ...(L.isSolved(p, s.cells) ? { done: true } : {}) });
  function enter(v: number | null, at = sel) {
    if (at === null || p.givens[at] !== null || g.rec.done) return;
    const cur = g.current().data;
    const s = { cells: [...cur.cells], notes: [...cur.notes] };
    if (v === null) { s.cells[at] = null; s.notes[at] = 0; }
    else if (pencil) { if (s.cells[at] !== null) return; s.notes[at] ^= 1 << v; }
    else s.cells[at] = s.cells[at] === v ? null : v;
    put(s);
  }
  function hint() {
    const at = L.hintCell(p, cells, sel);
    if (at < 0) return;
    const next = [...cells];
    next[at] = p.solution[at];
    setSel(at);
    put({ cells: next, notes }, { hints: g.rec.hints + 1 });
  }

  return (
    <Shell id="sudoku" date={date} rec={g.rec} time={g.time} onBack={onBack}>
      <Grid n={6} label="Mini Sudoku board"
        cellLabel={(i) => `${where(i, 6)}, ${cells[i] ?? (notes[i] ? `notes ${DIGITS.filter((d) => notes[i] & (1 << d)).join(' ')}` : 'empty')}${p.givens[i] !== null ? ', fixed' : ''}${bad.has(i) ? ', conflict' : ''}`}
        cellClass={(i) => [
          p.givens[i] !== null ? 'given' : 'entry',
          bad.has(i) ? 'bad' : '',
          sel === null || g.rec.done ? '' : sel === i ? 'sel' : L.peers(sel, i) ? 'peer' : '',
        ].join(' ')}
        renderCell={(i) => cells[i] !== null ? <span key={cells[i]} className={p.givens[i] === null ? 'pop' : ''}>{cells[i]}</span> : notes[i] ? (
          <span className="g-notes" aria-hidden="true">{DIGITS.map((d) => <i key={d}>{notes[i] & (1 << d) ? d : ''}</i>)}</span>
        ) : null}
        over={<svg className="g-over" viewBox="0 0 6 6" preserveAspectRatio="none" aria-hidden="true">
          <path className="g-thick" d="M3 0v6M0 2h6M0 4h6" />
        </svg>}
        onDown={setSel}
        onKeyCell={(i, k) => {
          if (/^[1-6]$/.test(k)) enter(Number(k), i);
          else if (k === 'Backspace' || k === 'Delete') enter(null, i);
        }}
      />
      {!g.rec.done && (
        <div className={`g-pad ${pencil ? 'pencil' : ''}`}>
          {DIGITS.map((d) => <button key={d} className="g-btn" onClick={() => enter(d)} aria-label={`${pencil ? 'Note' : 'Enter'} ${d}`}>{d}</button>)}
        </div>
      )}
      <Controls done={g.rec.done} canUndo={g.rec.history.length > 0} onUndo={g.undo} onHint={hint}
        onReset={() => put({ cells: [...p.givens], notes: Array(36).fill(0) })}>
        <button className="g-btn" onClick={() => enter(null)}>Erase</button>
        <button className={`g-btn ${pencil ? 'primary' : ''}`} aria-pressed={pencil} onClick={() => setPencil(!pencil)}>Notes</button>
      </Controls>
    </Shell>
  );
}
