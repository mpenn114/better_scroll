// All of a day's matches, grouped by competition, with stars.
import { useMemo, useState } from 'react';
import { BackIcon, ChevronIcon } from '../components/icons';
import { Page, Segmented } from '../components/ui';
import { setSettings, useStore } from '../lib/store';
import { addDays, byCompetition, clock, fixturesUrl, localDate, spoken, SPORTS, type Match, type Side, type Sport, type Star } from './model';
import { openScores } from './open';
import { useScores } from './useScores';
import './scores.css';

const dayName = (date: string, opts: Intl.DateTimeFormatOptions) => new Date(`${date}T12:00:00`).toLocaleDateString('en-GB', opts);

export function ScoresPage({ sport: initial, active, onBack }: { sport: Sport; active: boolean; onBack: () => void }) {
  const { settings } = useStore();
  const offered = SPORTS.filter((s) => settings.levels[s] !== 'none');
  const [sport, setSport] = useState<Sport>(offered.includes(initial) ? initial : offered[0] ?? initial);
  const today = localDate(Date.now());
  const [date, setDate] = useState(today);
  const [starring, setStarring] = useState(false);
  const { matches, at, failed, retry } = useScores(sport, date, active);
  const stars = useMemo(() => settings.stars ?? [], [settings.stars]);
  const ids = useMemo(() => new Set(stars.map((s) => s.id)), [stars]);
  const toggle = ({ id, name }: Star) =>
    setSettings({ stars: ids.has(id) ? stars.filter((s) => s.id !== id) : [...stars, { id, name }] });
  const groups = byCompetition(matches ?? [], ids);
  const near = [addDays(today, -1), today, addDays(today, 1)];
  const bbc = () => void openScores(fixturesUrl(sport, date), `${sport === 'football' ? 'Football' : 'Cricket'} scores`);
  const time = new Date(at).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });

  return (
    <Page label="Feed" onBack={onBack}>
      <div className="scores-page">
        <div className="scores-head">
          <h1>Scores</h1>
          <button className="text-btn star-mode" aria-pressed={starring} onClick={() => setStarring(!starring)}>
            {starring ? 'Done' : '☆ Teams'}
          </button>
          {offered.length > 1 && (
            <Segmented label="Sport" value={sport} onChange={setSport} options={[['football', 'Football'], ['cricket', 'Cricket']]} />
          )}
        </div>

        <div className="days">
          <button className="icon-btn" onClick={() => setDate(addDays(date, -1))} aria-label="Previous day"><BackIcon size={18} /></button>
          {near.includes(date) ? near.map((d, i) => (
            <button key={d} className="day" aria-pressed={d === date} onClick={() => setDate(d)}>
              <span>{['Yesterday', 'Today', 'Tomorrow'][i]}</span>
              <small>{dayName(d, { weekday: 'short', day: 'numeric', month: 'short' })}</small>
            </button>
          )) : (
            <>
              <p className="day-picked" aria-live="polite">{dayName(date, { weekday: 'long', day: 'numeric', month: 'long' })}</p>
              <button className="text-btn" onClick={() => setDate(today)}>Today</button>
            </>
          )}
          <button className="icon-btn" onClick={() => setDate(addDays(date, 1))} aria-label="Next day"><ChevronIcon size={18} /></button>
        </div>

        {starring && (
          <div className="star-help">
            <p>Tap a team or competition to star it. Starred ones come first here and in the feed.</p>
            {stars.length > 0 && (
              <ul className="star-list" aria-label="Starred">
                {stars.map((s) => (
                  <li key={s.id}><button onClick={() => toggle(s)} aria-label={`Remove star from ${s.name}`}>★ {s.name} <span aria-hidden="true">×</span></button></li>
                ))}
              </ul>
            )}
          </div>
        )}

        {failed && matches && <p className="scores-note" role="status">Couldn’t update. Showing scores from {time}.</p>}

        {!matches ? (
          failed ? (
            <div className="empty" role="status">
              <h2>Scores unavailable</h2>
              <p>The BBC’s scores could not be loaded.</p>
              <div className="scores-actions">
                <button className="btn" onClick={retry}>Try again</button>
                <button className="btn" onClick={bbc}>Open on BBC Sport</button>
              </div>
            </div>
          ) : (
            <div className="skeleton" role="status" aria-label="Loading scores">{[0, 1, 2].map((i) => <div key={i}><i /><i /><i /></div>)}</div>
          )
        ) : !groups.length ? (
          <div className="empty"><h2>No matches</h2><p>Nothing listed for this day.</p></div>
        ) : (
          groups.map((g) => (
            <section key={g.comp.id} className="comp" aria-label={g.comp.name}>
              <header>
                <h2>{g.comp.name}</h2>
                <StarButton item={g.comp} on={ids.has(g.comp.id)} toggle={toggle} />
              </header>
              <ul>
                {g.matches.map((m) => (
                  <li key={m.id}><Fixture match={m} date={date} ids={ids} starring={starring} toggle={toggle} /></li>
                ))}
              </ul>
            </section>
          ))
        )}

        <footer className="scores-foot">
          <button className="text-btn" onClick={bbc}>This day on BBC Sport</button>
          <p>Scores from BBC Sport{at ? ` · updated ${time}` : ''}. Times are local.</p>
        </footer>
      </div>
    </Page>
  );
}

function StarButton({ item, on, toggle }: { item: Star; on: boolean; toggle: (s: Star) => void }) {
  return (
    <button className="star" aria-pressed={on} aria-label={`Star ${item.name}`} onClick={() => toggle(item)}>{on ? '★' : '☆'}</button>
  );
}

function Fixture({ match: m, date, ids, starring, toggle }: {
  match: Match; date: string; ids: Set<string>; starring: boolean; toggle: (s: Star) => void;
}) {
  const open = () => void openScores(m.url, `${m.home.name} v ${m.away.name}`);
  const meta = [m.title, m.day].filter(Boolean).join(' · ');
  // A one-day game listed under its UK date may start on another local one.
  const elsewhere = m.first === m.last && m.first !== date;
  const status = m.phase === 'pre' ? clock(m) : m.label;
  const row = (s: Side) => (
    <span className="side">
      <span className="side-name">{ids.has(s.id) && <i aria-hidden="true">★ </i>}{m.sport === 'cricket' && s.name.length > 18 ? s.short : s.name}</span>
      {m.sport === 'cricket' && s.overs && m.phase !== 'done' && <small>{s.overs} ov</small>}
      <b>{s.score}{s.pens && <small> ({s.pens})</small>}</b>
    </span>
  );
  const goals = (s: Side) => s.scorers.length > 0 && <span className="scorers"><em>{s.short}</em> {s.scorers.join('; ')}</span>;
  if (starring) {
    return (
      <div className="team-picks">
        {[m.home, m.away].map((t) => (
          <button key={t.id} aria-pressed={ids.has(t.id)} aria-label={`Star ${t.name}`} onClick={() => toggle(t)}>
            <span aria-hidden="true">{ids.has(t.id) ? '★' : '☆'}</span>{t.name}
          </button>
        ))}
      </div>
    );
  }
  return (
    <div className={`fixture is-${m.phase}`}>
      <button className="fixture-open" onClick={open} aria-label={`${spoken(m)}. Open on BBC Sport`}>
        <span className="fixture-status" aria-hidden="true">
          <b>{m.phase === 'live' && <i />}{status}</b>
          {elsewhere && <small>{dayName(m.first, { day: 'numeric', month: 'short' })}</small>}
        </span>
        <span className="fixture-body" aria-hidden="true">
          {m.sport === 'cricket' && meta && <span className="fixture-meta">{meta}</span>}
          {row(m.home)}
          {row(m.away)}
          {m.note && <span className="fixture-note">{m.note}</span>}
          {goals(m.home)}
          {goals(m.away)}
        </span>
      </button>
    </div>
  );
}
