import { useState, type ReactNode } from 'react';
import { Share } from '@capacitor/share';
import { GAMES } from './meta';
import type { GameId } from '../lib/types';
import { formatTime, shareText, streak, localDate, longDate } from './logic/days';
import { solvedDates, type Rec } from './progress';

export interface GameProps<P> { puzzle: P; date: string; storeKey: string; onBack: () => void }

export function Shell({ id, date, rec, time, onBack, summary, share: shareLine, heading, children }: {
  id: GameId; date: string; rec: Rec<unknown>; time: number; onBack: () => void; summary?: string; share?: string; heading?: string; children: ReactNode;
}) {
  const game = GAMES.find((g) => g.id === id)!;
  const [note, setNote] = useState('');
  async function share() {
    const text = shareText(game.name, date, rec.elapsed, rec.hints, rec.revealed, shareLine ?? summary);
    try {
      if ((await Share.canShare()).value) await Share.share({ text });
      else { await navigator.clipboard.writeText(text); setNote('Copied to clipboard'); }
    } catch (e) {
      if ((e as Error).name === 'AbortError') return;
      try { await navigator.clipboard.writeText(text); setNote('Copied to clipboard'); } catch { setNote(text); }
    }
  }
  const run = streak(solvedDates(id), localDate());
  return (
    <div className={`games game g-${id} ${rec.done && !rec.revealed ? 'is-done' : ''}`}>
      <header className="g-head">
        <button className="g-link" onClick={onBack} aria-label="Back to all games">&#8592; Puzzles</button>
        <span className="g-timer" role="timer">{formatTime(time)}</span>
      </header>
      <div className="g-title">
        <h1>{game.name}</h1>
        <p>{longDate(date)}{rec.hints ? ` · ${rec.hints} hint${rec.hints > 1 ? 's' : ''}` : ''}</p>
      </div>
      {children}
      {rec.done && (
        <section className="g-done" aria-live="polite">
          <h2>{rec.revealed ? 'Solution shown' : id === 'posterior' ? 'Complete' : heading ?? 'Solved'}</h2>
          <dl>
            <div><dt>Time</dt><dd>{formatTime(rec.elapsed)}</dd></div>
            <div><dt>Hints</dt><dd>{rec.hints}</dd></div>
            <div><dt>Streak</dt><dd>{run}</dd></div>
          </dl>
          {summary && <p>{summary}</p>}
          <div className="g-actions">
            <button className="g-btn primary" onClick={share}>Share result</button>
            <button className="g-btn" onClick={onBack}>More puzzles</button>
          </div>
          {note && <p className="g-dim g-pre">{note}</p>}
        </section>
      )}
      <details className="g-help">
        <summary>How to play</summary>
        <ul>{game.help.map((h) => <li key={h}>{h}</li>)}</ul>
      </details>
    </div>
  );
}

export function Controls({ done, canUndo, onUndo, onHint, onReset, children }: {
  done: boolean; canUndo: boolean; onUndo?: () => void; onHint?: () => void; onReset?: () => void; children?: ReactNode;
}) {
  if (done) return null;
  return (
    <div className="g-actions">
      {onUndo && <button className="g-btn" onClick={onUndo} disabled={!canUndo}>Undo</button>}
      {children}
      {onHint && <button className="g-btn" onClick={onHint}>Hint</button>}
      {onReset && <button className="g-btn" onClick={onReset}>Reset</button>}
    </div>
  );
}
