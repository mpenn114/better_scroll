// The one-row strip at the top of the feed.
import { useMemo } from 'react';
import { ChevronIcon } from '../components/icons';
import { useStore } from '../lib/store';
import type { Topic } from '../lib/types';
import { clock, localDate, spoken, stripMatches, type Match, type Side, type Sport } from './model';
import { openScores } from './open';
import { useScores } from './useScores';
import './scores.css';

/** Scores older than this are not passed off as current. */
const STALE_MS = 10 * 60_000;

export function ScoresStrip({ topic, active, onAll }: { topic: Topic | null; active: boolean; onAll: (sport: Sport) => void }) {
  const { settings } = useStore();
  const show = (sport: Sport) => (topic === null || topic === sport) && settings.levels[sport] !== 'none';
  const today = localDate(Date.now());
  const football = useScores('football', today, active && show('football'));
  const cricket = useScores('cricket', today, active && show('cricket'));
  const stars = useMemo(() => new Set((settings.stars ?? []).map((s) => s.id)), [settings.stars]);

  const current = [show('football') ? football : null, show('cricket') ? cricket : null].flatMap((s) =>
    s?.matches && !(s.failed && Date.now() - s.at > STALE_MS) ? s.matches : []);
  const matches = stripMatches(current, stars);
  if (!show('football') && !show('cricket')) return null;
  if (!matches.length) {
    return (
      <button className="scores-quiet" onClick={() => onAll(show('football') ? 'football' : 'cricket')}>
        <span>{show('football') && show('cricket') ? 'Football and cricket' : show('football') ? 'Football' : 'Cricket'} scores</span>
        <ChevronIcon size={14} />
      </button>
    );
  }

  return (
    <section className="scores-strip" aria-label="Scores">
      <ul>
        {matches.map((m) => <li key={`${m.sport}-${m.id}`}><Chip match={m} /></li>)}
      </ul>
      <button className="scores-all" onClick={() => onAll(topic === 'cricket' || matches[0].sport === 'cricket' ? 'cricket' : 'football')}>
        <span>All<br />scores</span>
        <ChevronIcon size={14} />
      </button>
    </section>
  );
}

function Chip({ match: m }: { match: Match }) {
  return (
    <button className={`score-chip ${m.sport}`} onClick={() => void openScores(m.url, `${m.home.name} v ${m.away.name}`)}
      aria-label={`${spoken(m)}. Open on BBC Sport`}>
      <span className={`chip-status is-${m.phase}`} aria-hidden="true">
        {m.phase === 'live' && <i />}
        <b>{m.phase === 'pre' ? clock(m) : m.label}</b>
        <span>{m.sport === 'cricket' ? m.title || m.comp.name : m.comp.name}</span>
      </span>
      <Row side={m.home} />
      <Row side={m.away} />
    </button>
  );
}

const Row = ({ side }: { side: Side }) => (
  <span className="chip-row" aria-hidden="true">
    <span>{side.short}</span>
    <b>{side.score}{side.pens && <small> ({side.pens})</small>}</b>
  </span>
);
