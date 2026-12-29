import { useState } from 'react';
import type { TargetPuzzle } from '../lib/types';
import { Shell, type GameProps } from './Shell';
import { useGame } from './useGame';
import * as T from './logic/target';

const NAMES: Record<T.Op, string> = { '+': 'plus', '−': 'minus', '×': 'times', '÷': 'divided by' };

export default function Target({ puzzle: p, date, storeKey, onBack }: GameProps<TargetPuzzle>) {
  const g = useGame<T.TargetState>(storeKey, () => ({ steps: [] }));
  const { steps, away } = g.rec.data;
  const { done, revealed, hints } = g.rec;
  const { slots, lines, made } = T.play(p.numbers, steps);
  const best = T.closest([...p.numbers, ...made], p.target);
  const off = Math.abs(best - p.target);
  const [sel, setSel] = useState<number | null>(null);
  const [op, setOp] = useState<T.Op | null>(null);
  const [warn, setWarn] = useState('');
  const [sure, setSure] = useState(false);
  const clear = () => { setSel(null); setOp(null); setWarn(''); setSure(false); };

  function tap(i: number) {
    setWarn('');
    setSure(false);
    if (sel === null || (op === null && sel !== i)) { setSel(i); return; }
    if (sel === i) { setSel(null); setOp(null); return; }
    const v = T.apply(slots[sel]!, op!, slots[i]!);
    if (typeof v !== 'number') { setWarn(v); setOp(null); return; }
    clear();
    g.move({ steps: [...steps, { a: sel, b: i, op: op! }] }, true, v === p.target ? { done: true } : {});
  }
  const left = slots.filter((x) => x !== null).length;
  const hint = hints ? p.solution[0].split(' =')[0] : '';
  const status = warn || (sel !== null ? `${slots[sel]}${op ? ` ${op} …` : ': choose an operation'}`
    : hint ? `One way starts with ${hint}.` : steps.length ? `Closest so far: ${best}${off ? `, ${off} away` : ''}` : 'Tap a number, a sign, then a number.');

  return (
    <Shell id="target" date={date} rec={g.rec} time={g.time} onBack={onBack}
      summary={done ? (revealed ? `Got to ${best}, ${away} away from ${p.target}` : `Made ${p.target} in ${steps.length} step${steps.length === 1 ? '' : 's'}`) : undefined}
      share={done && revealed ? `${away} away from the target` : undefined}>
      <div className="g-goal">
        <span>Target</span>
        <strong>{p.target}</strong>
      </div>
      <ol className={`g-steps ${done && !revealed ? 'won' : ''}`} aria-label="Your steps" aria-live="polite">
        {Array.from({ length: done ? lines.length : 5 }, (_, i) => <li key={i}>{lines[i]}</li>)}
      </ol>
      {!done && (
        <>
          <p className={`g-status ${warn ? 'wrong' : ''}`} aria-live="polite">{status}</p>
          <div className="g-tiles" role="group" aria-label="Numbers">
            {slots.map((v, i) => (v === null ? <span key={i} className="g-tile gone" aria-hidden="true" /> : (
              <button key={`${i}-${v}`} type="button" className={`g-tile ${sel === i ? 'sel' : ''} ${steps.length && steps[steps.length - 1].b === i ? 'pop' : ''}`}
                aria-pressed={sel === i} onClick={() => tap(i)}>{v}</button>
            )))}
          </div>
          <div className="g-ops" role="group" aria-label="Operations">
            {T.OPS.map((o) => (
              <button key={o} type="button" className={op === o ? 'sel' : ''} aria-label={NAMES[o]} aria-pressed={op === o}
                disabled={sel === null || left < 2} onClick={() => { setOp(o); setWarn(''); }}>{o}</button>
            ))}
          </div>
          <div className="g-actions">
            <button className="g-btn" disabled={!g.rec.history.length} onClick={() => { clear(); g.undo(); }}>Undo</button>
            <button className="g-btn" disabled={!steps.length} onClick={() => { clear(); g.move({ steps: [] }); }}>Reset</button>
            <button className="g-btn" disabled={!!hints} onClick={() => { clear(); g.commit({ hints: 1 }); }}>Hint</button>
          </div>
          <div className="g-actions">
            <button className="g-btn" disabled={!steps.length}
              onClick={() => (sure ? g.commit({ data: { steps, away: off }, done: true, revealed: true }) : setSure(true))}>
              {sure ? `Tap again to finish ${off} away` : steps.length ? `Settle for ${best} and see a solution` : 'Settle for closest'}
            </button>
          </div>
        </>
      )}
      {done && lines.join() !== p.solution.join() && (
        <section className="g-solution">
          <h2>{revealed ? 'One solution' : 'Another way'}</h2>
          <ol className="g-steps">{p.solution.map((line) => <li key={line}>{line}</li>)}</ol>
        </section>
      )}
    </Shell>
  );
}
