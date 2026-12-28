import { useEffect, useState, useSyncExternalStore } from 'react';
import type { DailyGames, GameId, Games } from '../lib/types';
import { GAMES } from './meta';
import { Motif } from './art';
import { getRec, getVersion, keyOf, loadProgress, solvedDates, subscribe, type Rec } from './progress';
import { available, formatTime, localDate, longDate, streak } from './logic/days';
import Crowns from './Crowns';
import Duo from './Duo';
import Trail from './Trail';
import Sudoku from './Sudoku';
import ChessGame from './ChessGame';
import Posterior from './Posterior';
import './games.css';

export { loadProgress, subscribe };

export function getTodayStatus(games: Games | null): { id: GameId; name: string; done: boolean }[] {
  const day = games ? available(games.days, localDate())[0] : undefined;
  if (!day) return [];
  return GAMES.map(({ id, name }) => ({ id, name, done: !!getRec(keyOf(day.date, id))?.done }));
}

function status(r: Rec | undefined, id: GameId): string {
  if (!r) return 'New';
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
  const props = { date: day.date, storeKey: keyOf(day.date, id), onBack };
  switch (id) {
    case 'crowns': return <Crowns {...props} puzzle={day.crowns} />;
    case 'duo': return <Duo {...props} puzzle={day.duo} />;
    case 'trail': return <Trail {...props} puzzle={day.trail} />;
    case 'sudoku': return <Sudoku {...props} puzzle={day.sudoku} />;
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

  if (openGame) return <Play key={keyOf(day.date, openGame)} id={openGame} day={day} onBack={() => onOpenGame(null)} />;

  const earlier = days.filter((d) => d.date < today);
  const solved = GAMES.filter((g) => getRec(keyOf(day.date, g.id))?.done).length;
  return (
    <div className="games g-hub">
      <div className="g-title">
        <h1>Puzzles</h1>
        <p>{longDate(day.date)} · {solved} of 6 done</p>
      </div>
      {day !== days[0] && <button className="g-link" onClick={() => pick(null)}>&#8592; Latest puzzles</button>}
      <ul className="g-list">
        {GAMES.map((g) => {
          const r = getRec(keyOf(day.date, g.id));
          const run = streak(solvedDates(g.id), today);
          return (
            <li key={g.id}>
              <button onClick={() => onOpenGame(g.id)}>
                <Motif id={g.id} />
                <span className="g-name">{g.name}</span>
                <span className="g-rule">{g.rule}</span>
                <span className="g-meta">
                  <span className={`g-state ${r?.done ? (r.revealed ? '' : 'won') : r ? 'going' : ''}`}>{status(r, g.id)}</span>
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
                  <span className="g-dim">{GAMES.filter((g) => getRec(keyOf(d.date, g.id))?.done).length}/6</span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
