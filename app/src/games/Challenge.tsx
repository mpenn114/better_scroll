import { useRef, useState, type FormEvent } from 'react';
import type { ChallengePuzzle } from '../lib/types';
import { Markdown } from '../lib/Markdown';
import { Shell, type GameProps } from './Shell';
import { useGame } from './useGame';
import * as Q from './logic/quiz';

const LETTERS = 'ABCDE';

export default function Challenge({ puzzle, date, storeKey, onBack }: GameProps<ChallengePuzzle>) {
  const qs = puzzle.questions;
  const answers = qs.map((q) => q.answer);
  const g = useGame<Q.ChallengeState>(storeKey, () => ({ at: 0, q: [] }));
  const s = g.rec.data;
  const at = Math.min(s.at, qs.length - 1);
  const q = qs[at];
  const a: Q.Attempt = s.q[at] ?? { tries: [] };
  const over = Q.resolved(a, q.answer), right = Q.solvedIt(a, q.answer);
  const [draft, setDraft] = useState<{ at: number; v: string }>({ at, v: '' });
  const v = draft.at === at ? draft.v : '';
  const set = (next: string) => setDraft({ at, v: next });
  const form = useRef<HTMLFormElement>(null);
  const valid = q.options ? v !== '' : /^\d+$/.test(v) && !a.tries.includes(Number(v));
  const tried = !!v && !q.options && a.tries.includes(Number(v));

  function save(next: Q.Attempt, extra: { hints?: number } = {}) {
    const list = qs.map((_, i) => (i === at ? next : s.q[i]));
    g.commit({ data: { at, q: list }, done: list.every((x, i) => Q.resolved(x, answers[i])), ...extra });
  }
  function submit(e: FormEvent) {
    e.preventDefault();
    if (over || !valid) return;
    (document.activeElement as HTMLElement | null)?.blur();
    save({ ...a, tries: [...a.tries, Number(v)] });
    set('');
  }
  const total = Q.challengeScore(s, answers), max = qs.length * Q.RIGHT;
  const each = qs.map((x, i) => Q.marks(s.q[i], x.answer));

  return (
    <Shell id="challenge" date={date} rec={g.rec} time={g.time} onBack={onBack} heading="Complete"
      summary={g.rec.done ? `Scored ${total}/${max} (${each.join(', ')})` : undefined}>
      <nav className="g-rounds" aria-label="Questions">
        {qs.map((x, i) => {
          const done = Q.resolved(s.q[i], x.answer);
          return (
            <button key={x.id} className={i === at ? 'now' : ''} aria-current={i === at}
              disabled={i > 0 && !Q.resolved(s.q[i - 1], answers[i - 1])} onClick={() => g.commit({ data: { ...s, at: i } })}>
              Question {i + 1}{done && <span className={Q.solvedIt(s.q[i], x.answer) ? 'ok' : 'no'}> · {each[i]}</span>}
            </button>
          );
        })}
      </nav>
      <div className="g-prose"><Markdown text={q.prompt} /></div>
      <form ref={form} onSubmit={submit} noValidate>
        {q.options ? (
          <ol className="g-options" aria-label="Answers">
            {q.options.map((o, i) => {
              const wrong = a.tries.includes(i) && i !== q.answer;
              const cls = over && i === q.answer ? 'right' : wrong ? 'wrong' : !over && v === String(i) ? 'sel' : '';
              return (
                <li key={i}>
                  <button type="button" className={cls} aria-pressed={v === String(i)} disabled={over || wrong} onClick={() => set(String(i))}>
                    <b>{LETTERS[i]}</b><Markdown text={o} inline />
                  </button>
                </li>
              );
            })}
          </ol>
        ) : (
          <label className="g-answer">
            <span>Your answer (a whole number)</span>
            <input inputMode="numeric" enterKeyHint="done" autoComplete="off" value={over ? String(a.tries[a.tries.length - 1]) : v} disabled={over}
              className={over ? (right ? 'right' : 'wrong') : ''}
              onChange={(e) => set(e.target.value.replace(/\D/g, '').slice(0, 9))}
              // the keyboard shrinks the view a moment after focus; bring the box and button back into it
              onFocus={() => setTimeout(() => form.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }), 300)} />
          </label>
        )}
        <p className={`g-status ${a.tries.length && !right ? 'wrong' : right ? 'right' : ''}`} aria-live="polite">
          {right ? `Correct. ${each[at]} marks.`
            : over ? `Not this time. The answer is ${q.options ? LETTERS[q.answer] : q.answer}.`
            : tried ? 'You have already tried that.'
            : a.tries.length ? `Not ${q.options ? LETTERS[a.tries[0]] : a.tries[0]}. One more try, for part marks.` : ''}
        </p>
        {a.hint && <div className="g-note-box"><span>Hint</span><Markdown text={q.hint} /></div>}
        {!over && (
          <div className="g-actions">
            {!a.hint && <button type="button" className="g-btn" onClick={() => save({ ...a, hint: true }, { hints: g.rec.hints + 1 })}>Hint (−{Q.HINT_COST})</button>}
            <button type="submit" className="g-btn primary g-wide" disabled={!valid}>Check answer</button>
          </div>
        )}
      </form>
      {over && (
        <section aria-live="polite">
          <div className="g-note-box"><span>Solution</span><Markdown text={q.solution} /></div>
          {at + 1 < qs.length && (
            <div className="g-actions"><button className="g-btn primary" onClick={() => g.commit({ data: { ...s, at: at + 1 } })}>Next question</button></div>
          )}
        </section>
      )}
    </Shell>
  );
}
