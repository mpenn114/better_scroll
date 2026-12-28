import { useState } from 'react';
import type { PosteriorPuzzle, PosteriorRound } from '../lib/types';
import { Markdown } from '../lib/Markdown';
import { Shell, type GameProps } from './Shell';
import { useGame } from './useGame';
import { Slider } from './Slider';
import { allRecs } from './progress';
import { calibration, intervalScore, mass, probabilityScore, type RoundResult } from './logic/posterior';

interface State { results: RoundResult[]; at: number }
const fmt = (v: number) => String(Number(v.toFixed(4)));
const pc = (v: number) => `${Math.round(v * 100)}%`;

/** Decimals worth showing, given the slider step. */
const places = (step: number) => Math.max(0, Math.ceil(-Math.log10(step) - 1e-9));

function Density({ round, lo, hi }: { round: Extract<PosteriorRound, { type: 'interval' }>; lo: number; hi: number }) {
  const W = 320, H = 130;
  const show = (v: number) => String(Number(v.toFixed(places(round.step))));
  const top = Math.max(...round.density.map((d) => d.y)) || 1;
  const x = (v: number) => ((v - round.min) / (round.max - round.min)) * W;
  const y = (v: number) => H - (v / top) * (H - 8);
  const line = round.density.filter((d) => d.x >= round.min && d.x <= round.max).map((d) => `${x(d.x).toFixed(1)},${y(d.y).toFixed(1)}`);
  return (
    <figure className="g-figure">
      <svg viewBox={`-10 0 ${W + 20} ${H + 18}`} role="img" aria-label={`Exact posterior density. Exact 80% interval ${fmt(round.lo)} to ${fmt(round.hi)}; yours ${fmt(lo)} to ${fmt(hi)}.`}>
        <rect className="g-yours" x={x(lo)} width={Math.max(1.5, x(hi) - x(lo))} y="0" height={H} />
        <polyline className="g-curve" points={line.join(' ')} />
        {[round.lo, round.hi].map((v, i) => <line key={i} className="g-exact" x1={x(v)} x2={x(v)} y1="0" y2={H} />)}
        <line className="g-axis" x1="0" x2={W} y1={H} y2={H} />
        {[0, 0.5, 1].map((f) => (
          <text key={f} x={f * W} y={H + 13} textAnchor={f === 0 ? 'start' : f === 1 ? 'end' : 'middle'}>{show(round.min + f * (round.max - round.min))}</text>
        ))}
      </svg>
      <figcaption><span><i className="k-yours" />Yours {show(lo)} to {show(hi)}</span><span><i className="k-exact" />Exact {show(round.lo)} to {show(round.hi)}</span></figcaption>
    </figure>
  );
}

export default function Posterior({ puzzle, date, storeKey, onBack }: GameProps<PosteriorPuzzle>) {
  const g = useGame<State>(storeKey, () => ({ results: [], at: 0 }));
  const { results, at } = g.rec.data;
  const round = puzzle.rounds[at];
  const result = results[at] as RoundResult | undefined;
  const start = (r: PosteriorRound) =>
    r.type === 'interval' ? [0.3, 0.7].map((f) => Number((r.min + Math.round((f * (r.max - r.min)) / r.step) * r.step).toFixed(8))) : [0.5];
  const [draft, setDraft] = useState<{ at: number; v: number[] }>(() => ({ at, v: start(round) }));
  const values = draft.at === at ? draft.v : start(round);

  function submit() {
    let r: RoundResult;
    if (round.type === 'interval') {
      const [lo, hi] = values;
      r = { type: 'interval', lo, hi, score: intervalScore(round.density, lo, hi, round.lo, round.hi), covered: mass(round.density, lo, hi) };
    } else r = { type: 'probability', p: values[0], score: probabilityScore(values[0], round.answer) };
    const next = [...results, r];
    g.commit({ data: { results: next, at }, done: next.length === puzzle.rounds.length });
  }
  const history = calibration(allRecs().filter(([k]) => k.endsWith('|posterior'))
    .flatMap(([k, r]) => (k === storeKey ? results : (r.data as State).results)));
  const total = results.length ? Math.round(results.reduce((s, r) => s + r.score, 0) / results.length) : 0;

  return (
    <Shell id="posterior" date={date} rec={g.rec} time={g.time} onBack={onBack}
      summary={g.rec.done ? `Scored ${total}/100 (rounds ${results.map((r) => r.score).join(', ')})` : undefined}>
      <nav className="g-rounds" aria-label="Rounds">
        {puzzle.rounds.map((_, i) => (
          <button key={i} className={i === at ? 'now' : ''} disabled={i > results.length} aria-current={i === at}
            onClick={() => g.commit({ data: { results, at: i } })}>
            Round {i + 1}{results[i] ? ` · ${results[i].score}` : ''}
          </button>
        ))}
      </nav>
      <div className="g-prose"><Markdown text={round.prompt} /></div>
      <div className="g-data"><span>{round.dataLabel}</span><p>{round.data.map(fmt).join(', ')}</p></div>
      {!result ? (
        <>
          {round.type === 'interval' ? (
            <>
              <p className="g-read"><span>Your 80% interval</span>{fmt(values[0])} to {fmt(values[1])}</p>
              <Slider min={round.min} max={round.max} step={round.step} values={values} labels={['Lower bound', 'Upper bound']} format={fmt} onChange={(v) => setDraft({ at, v })} />
            </>
          ) : (
            <>
              <p className="g-read"><span>Your probability</span>{pc(values[0])}</p>
              <Slider min={0} max={1} step={0.01} values={values} labels={['Probability']} format={pc} onChange={(v) => setDraft({ at, v })} />
            </>
          )}
          <div className="g-actions"><button className="g-btn primary" onClick={submit}>Submit</button></div>
        </>
      ) : (
        <section aria-live="polite">
          <p className="g-score">{result.score}<small> / 100</small></p>
          {round.type === 'interval' ? (
            <>
              <Density round={round} lo={result.lo!} hi={result.hi!} />
              <p className="g-dim">Your interval holds {pc(result.covered!)} of the exact posterior (target 80%).</p>
            </>
          ) : <p>You said <strong>{pc(result.p!)}</strong>; the exact answer is <strong>{pc(round.answer)}</strong>.</p>}
          <div className="g-prose"><Markdown text={round.explain} /></div>
          {at + 1 < puzzle.rounds.length && (
            <div className="g-actions"><button className="g-btn primary" onClick={() => g.commit({ data: { results, at: at + 1 } })}>Next round</button></div>
          )}
        </section>
      )}
      {history.rounds > 0 && (
        <section className="g-history">
          <h2>Your calibration</h2>
          <dl>
            <div><dt>Mean score</dt><dd>{Math.round(history.meanScore!)}</dd></div>
            <div><dt>Coverage of your 80% intervals</dt><dd>{history.coverage === null ? '–' : pc(history.coverage)}</dd></div>
            <div><dt>Rounds played</dt><dd>{history.rounds}</dd></div>
          </dl>
        </section>
      )}
    </Shell>
  );
}
