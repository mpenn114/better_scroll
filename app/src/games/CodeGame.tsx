import { useState } from 'react';
import type { CodePuzzle } from '../lib/types';
import { Markdown } from '../lib/Markdown';
import { Shell, type GameProps } from './Shell';
import { useGame } from './useGame';
import { codeScore, type CodeState } from './logic/quiz';
import { highlight, type Token } from './logic/python';

const ASK = { output: 'What does it print?', bug: 'Find the bug', blank: 'Fill the blank', cost: 'Running time' };

const Line = ({ tokens }: { tokens: Token[] }) => (
  <code>{tokens.map((t, i) => (t.kind ? <span key={i} className={`py-${t.kind}`}>{t.text}</span> : t.text))}</code>
);

export default function CodeGame({ puzzle, date, storeKey, onBack }: GameProps<CodePuzzle>) {
  const rounds = puzzle.rounds;
  const answers = rounds.map((r) => r.answer);
  const g = useGame<CodeState>(storeKey, () => ({ at: 0, picks: rounds.map(() => null) }));
  const s = g.rec.data;
  const at = Math.min(s.at, rounds.length - 1);
  const r = rounds[at];
  const pick = s.picks[at] ?? null;
  const over = pick !== null, right = pick === r.answer;
  const [draft, setDraft] = useState<{ at: number; v: number | null }>({ at, v: null });
  const v = draft.at === at ? draft.v : null;
  const set = (next: number) => setDraft({ at, v: next });
  const bug = r.kind === 'bug';
  // once answered, a blank is shown filled in
  const answer = over && r.kind === 'blank' ? r.options![r.answer] : undefined;
  const lines = highlight(r.code).map((tokens) => tokens.map((t) => (t.kind === 'blank' && answer !== undefined ? { ...t, text: answer } : t)));

  function submit() {
    if (over || v === null) return;
    const picks = rounds.map((_, i) => (i === at ? v : s.picks[i] ?? null));
    g.commit({ data: { at, picks }, done: picks.every((x) => x !== null) });
  }
  const total = codeScore(s, answers);

  return (
    <Shell id="code" date={date} rec={g.rec} time={g.time} onBack={onBack} heading="Complete"
      summary={g.rec.done ? `Got ${total} of ${rounds.length} right` : undefined}>
      <nav className="g-rounds" aria-label="Rounds">
        {rounds.map((x, i) => (
          <button key={x.id} className={i === at ? 'now' : ''} aria-current={i === at}
            disabled={i > 0 && s.picks[i - 1] == null} onClick={() => g.commit({ data: { ...s, at: i } })}>
            Round {i + 1}{s.picks[i] != null && <span className={s.picks[i] === x.answer ? 'ok' : 'no'}> · {s.picks[i] === x.answer ? '✓' : '✗'}</span>}
          </button>
        ))}
      </nav>
      <p className="g-kind">{ASK[r.kind]}</p>
      <h2 className="g-puzzle-title">{r.title}</h2>
      <div className="g-prose"><Markdown text={r.prompt} /></div>
      <div className="g-listing">
        <ol className={bug ? 'pickable' : ''} aria-label="Python code">
          {lines.map((tokens, i) => {
            const n = i + 1;
            const body = <><i aria-hidden="true">{n}</i><Line tokens={tokens} /></>;
            if (!bug) return <li key={i}>{body}</li>;
            const cls = over && n === r.answer ? 'right' : over && n === pick ? 'wrong' : !over && n === v ? 'sel' : '';
            return (
              <li key={i}>
                <button type="button" className={cls} aria-pressed={n === (pick ?? v)} aria-label={`Line ${n}: ${tokens.map((t) => t.text).join('')}`}
                  disabled={over} onClick={() => set(n)}>{body}</button>
              </li>
            );
          })}
        </ol>
      </div>
      {r.options && (
        <ol className="g-options mono" aria-label="Answers">
          {r.options.map((o, i) => (
            <li key={i}>
              <button type="button" className={over && i === r.answer ? 'right' : over && i === pick ? 'wrong' : !over && i === v ? 'sel' : ''}
                aria-pressed={i === (pick ?? v)} disabled={over} onClick={() => set(i)}>{o}</button>
            </li>
          ))}
        </ol>
      )}
      {over ? (
        <section aria-live="polite">
          <p className={`g-status ${right ? 'right' : 'wrong'}`}>{right ? 'Correct.' : bug ? `Not quite. The bug is on line ${r.answer}.` : 'Not quite.'}</p>
          <div className="g-note-box"><span>Explanation</span><Markdown text={r.explain} /></div>
          {at + 1 < rounds.length && (
            <div className="g-actions"><button className="g-btn primary" onClick={() => g.commit({ data: { ...s, at: at + 1 } })}>Next round</button></div>
          )}
        </section>
      ) : (
        <div className="g-actions">
          <button className="g-btn primary" disabled={v === null} onClick={submit}>
            {bug ? (v === null ? 'Tap the wrong line' : `Submit line ${v}`) : 'Submit'}
          </button>
        </div>
      )}
    </Shell>
  );
}
