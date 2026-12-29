import { useEffect, useState, useSyncExternalStore } from 'react';
import type { DailyGames, GameId, Games } from '../lib/types';
import { gamesFor } from './meta';
import { Motif } from './art';
import { getRec, getVersion, keyOf, loadProgress, solvedDates, subscribe, type Rec } from './progress';
import { available, formatTime, localDate, longDate, streak } from './logic/days';
import Challenge from './Challenge';
import CodeGame from './CodeGame';
import Target from './Target';
import Lineup from './Lineup';
import ChessGame from './ChessGame';
import Posterior from './Posterior';
import { score as lineupScore, type LineupState } from './logic/lineup';
import { challengeScore, codeScore, RIGHT, type ChallengeState, type CodeState } from './logic/quiz';
import type { TargetState } from './logic/target';
import './games.css';

export { loadProgress, subscribe };

// Progress is tied to what was played, so a regenerated puzzle starts afresh.
function saveKey(day: DailyGames, id: GameId): string {
  const key = keyOf(day.date, id);
  if (id === 'challenge') return `${key}|${day.challenge.questions.map((q) => q.id).join()}`;
  if (id === 'code') return `${key}|${day.code.rounds.map((r) => r.id).join()}`;
  if (id === 'target') return `${key}|${day.target.target}:${day.target.numbers.join()}`;
  return key;
}
// Team Sheet appends the match id itself.
const recFor = (day: DailyGames, id: GameId) =>
  getRec(saveKey(day, id) + (id === 'lineup' ? `|${day.lineup.matchId}` : ''));

export function getTodayStatus(games: Games | null): { id: GameId; name: string; done: boolean }[] {
  const day = games ? available(games.days, localDate())[0] : undefined;
  if (!day) return [];
  return gamesFor(day).map(({ id, name }) => ({ id, name, done: !!recFor(day, id)?.done }));
}

function status(r: Rec | undefined, day: DailyGames, id: GameId): string {
  if (!r) return 'New';
  if (r.done && id === 'challenge') {
    const { questions } = day.challenge;
    return `Score ${challengeScore(r.data as ChallengeState, questions.map((q) => q.answer))}/${questions.length * RIGHT}`;
  }
  if (r.done && id === 'code') {
    const { rounds } = day.code;
    return `Score ${codeScore(r.data as CodeState, rounds.map((x) => x.answer))}/${rounds.length}`;
  }
  if (r.done && r.revealed && id === 'target') return `${(r.data as TargetState).away} away`;
  if (r.done && id === 'lineup') {
    const data = r.data as LineupState;
    return `Score ${lineupScore(data, data.level.length)}`;
  }
  if (r.done && id === 'posterior') {
    const { results } = r.data as { results: { score: number }[] };
    return `Score ${Math.round(results.reduce((sum, x) => sum + x.score, 0) / results.length)}`;
  }
  if (r.done) return r.revealed ? 'Revealed' : `Solved in ${formatTime(r.elapsed)}`;
  return 'In progress';
}

// Which day is being browsed; kept across remounts so leaving a game returns to it.
let chosen: string | null = null;

function Play({ id, day, onBack }: { id: GameId; day: DailyGames; onBack: () => void }) {
  const props = { date: day.date, storeKey: saveKey(day, id), onBack };
  switch (id) {
    case 'challenge': return <Challenge {...props} puzzle={day.challenge} />;
    case 'code': return <CodeGame {...props} puzzle={day.code} />;
    case 'target': return <Target {...props} puzzle={day.target} />;
    case 'lineup': return <Lineup {...props} puzzle={day.lineup} />;
    case 'chess': return <ChessGame {...props} puzzle={day.chess} />;
    case 'posterior': return <Posterior {...props} puzzle={day.posterior} />;
  }
}

export default function GamesScreen({ games, openGame, onOpenGame }: {
  games: Games | null; openGame: GameId | null; onOpenGame: (id: GameId | null) => void;
}) {
  useSyncExternalStore(subscribe, getVersion);
  const [loaded, setLoaded] = useState(false);
  const [date, setDate] = useState(chosen);
  const [, setNow] = useState(localDate);
  useEffect(() => { void loadProgress().then(() => setLoaded(true)); }, []);
  useEffect(() => {
    const refresh = () => setNow(localDate());
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);
  useEffect(() => { window.scrollTo(0, 0); }, [openGame]);

  const today = localDate();
  const days = games ? available(games.days, today) : [];
  if (!loaded || !games) return <div className="games"><p className="g-dim">Loading puzzles…</p></div>;
  if (!days.length) return <div className="games"><div className="g-title"><h1>Puzzles</h1><p>None available yet. Check back after the next refresh.</p></div></div>;
  const day = days.find((d) => d.date === date) ?? days[0];
  const pick = (d: string | null) => { chosen = d; setDate(d); window.scrollTo(0, 0); };

  // an invitation or a newer data file may name a game this day does not have
  if (openGame && openGame in day) return <Play key={saveKey(day, openGame)} id={openGame} day={day} onBack={() => onOpenGame(null)} />;

  const earlier = days.filter((d) => d.date < today);
  const list = gamesFor(day);
  const solved = list.filter((g) => recFor(day, g.id)?.done).length;
  return (
    <div className="games g-hub">
      <div className="g-title">
        <h1>Puzzles</h1>
        <p>{longDate(day.date)} · {solved} of {list.length} done</p>
      </div>
      {day !== days[0] && <button className="g-link" onClick={() => pick(null)}>&#8592; Latest puzzles</button>}
      <ul className="g-list">
        {list.map((g) => {
          const r = recFor(day, g.id);
          const run = streak(solvedDates(g.id), today);
          return (
            <li key={g.id}>
              <button onClick={() => onOpenGame(g.id)}>
                <Motif id={g.id} />
                <span className="g-name">{g.name}</span>
                <span className="g-rule">{g.rule}</span>
                <span className="g-meta">
                  <span className={`g-state ${r?.done ? (r.revealed ? '' : 'won') : r ? 'going' : ''}`}>{status(r, day, g.id)}</span>
                  {run > 0 && <span>Streak {run}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {earlier.length > 0 && (
        <section>
          <h2>Previous days</h2>
          <ul className="g-archive">
            {earlier.map((d) => (
              <li key={d.date}>
                <button aria-current={d === day} onClick={() => pick(d === days[0] ? null : d.date)}>
                  <span>{longDate(d.date)}</span>
                  <span className="g-dim">{gamesFor(d).filter((g) => recFor(d, g.id)?.done).length}/{gamesFor(d).length}</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
