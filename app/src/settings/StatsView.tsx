import { useState } from 'react';
import { Segmented } from '../components/ui';
import { allRecs } from '../games/progress';
import { TOPIC_NAMES, topicColour } from '../lib/format';
import type { ReadEntry } from '../lib/gate';
import { FAST_WPM, FULL_DEPTH, MIN_N_FOR_RATE, summariseReading, type ReadClass } from '../lib/reading';
import { TOPICS } from '../lib/recommender';
import { clearReading, useStore } from '../lib/store';
import { clearUsage, getUsage, SECTIONS, streak, summarise, type Section } from '../lib/usage';

const NAMES: Record<Section, string> = { feed: 'Feed', learn: 'Learn', play: 'Play', bible: 'Bible', you: 'You' };
const CLASSES: [ReadClass, string][] = [
  ['full', 'Read in full'], ['skimmed', 'Skimmed'], ['partly', 'Partly read'], ['bounced', 'Bounced'], ['unmeasured', 'Not measured'],
];
const RANGES = { '1': 1, '7': 7, '30': 30 } as const;

export function duration(secs: number): string {
  const m = Math.round(secs / 60);
  if (secs > 0 && m < 1) return '<1 min';
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
}
const shortDate = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const sumOf = (r: Partial<Record<string, number>>) => Object.values(r).reduce<number>((a, b) => a + (b ?? 0), 0);
const s = (n: number) => (n === 1 ? '' : 's');

/** Labelled horizontal bars; the value is printed, so colour carries nothing on its own. */
/** With `share`, values are fractions and each bar is drawn against a full 0 to 100% track. */
function Bars({ rows, share }: { share?: boolean; rows: { key: string; label: string; value: number; text: string; colour?: string }[] }) {
  const max = share ? 1 : Math.max(1e-9, ...rows.map((r) => r.value));
  return (
    <ul className="bars">
      {rows.map((r) => (
        <li key={r.key}>
          <span>{r.label}</span>
          <span className={share ? 'track full' : 'track'}>{r.value > 0 && <i style={{ width: `${(100 * r.value) / max}%`, background: r.colour }} />}</span>
          <b>{r.text}</b>
        </li>
      ))}
    </ul>
  );
}

/** Stacked minutes per day by section. Tap a day to read its values. */
function DayChart({ rows }: { rows: ReturnType<typeof summarise>['rows'] }) {
  const [picked, setPicked] = useState<number | null>(null);
  const [table, setTable] = useState(false);
  const top = Math.max(1, ...rows.map((r) => r.total / 60));
  const step = [1, 2, 5, 10, 20, 30, 60, 120, 240].find((v) => top / v <= 3) ?? 480;
  const max = Math.ceil(top / step) * step;
  const H = 140;
  const W = 320;
  const slot = (W - 28) / rows.length;
  const width = Math.min(24, slot - 2);
  const day = rows[Math.min(picked ?? rows.length - 1, rows.length - 1)];
  const yOf = (v: number) => H - (v / max) * (H - 8);
  return (
    <figure className="chart">
      <ul className="legend">
        {SECTIONS.map((k) => <li key={k}><i style={{ background: `var(--s-${k})` }} />{NAMES[k]}</li>)}
      </ul>
      <svg viewBox={`0 0 ${W} ${H + 22}`} width="100%" role="img" aria-label="Minutes per day, stacked by section. A table follows.">
        {Array.from({ length: max / step + 1 }, (_, i) => i * step).map((v) => (
          <g key={v}>
            <line x1="28" x2={W} y1={yOf(v)} y2={yOf(v)} stroke="var(--line)" />
            <text x="22" y={yOf(v) + 3.5} textAnchor="end">{v}</text>
          </g>
        ))}
        {rows.map((r, i) => {
          const x = 28 + i * slot + (slot - width) / 2;
          let y = H;
          const parts = SECTIONS.filter((k) => r.secs[k]);
          return (
            <g key={r.date} onClick={() => setPicked(i)} opacity={picked === null || picked === i ? 1 : 0.45}>
              <title>{`${shortDate(r.date)}: ${duration(r.total)}`}</title>
              <rect x={28 + i * slot} y="0" width={slot} height={H + 22} fill="transparent" />
              {parts.map((k, j) => {
                const h = ((r.secs[k] ?? 0) / 60 / max) * (H - 8);
                y -= h;
                const d = Math.max(0, h - (j ? 2 : 0)); // 2px surface gap between segments
                const c = j === parts.length - 1 ? Math.min(4, d, width / 2) : 0;
                return (
                  <path key={k} fill={`var(--s-${k})`}
                    d={`M${x} ${y + d}V${y + c}Q${x} ${y} ${x + c} ${y}H${x + width - c}Q${x + width} ${y} ${x + width} ${y + c}V${y + d}Z`} />
                );
              })}
              {(rows.length <= 7 || i % 7 === (rows.length - 1) % 7) && (
                <text x={x + width / 2} y={H + 15} textAnchor="middle">
                  {rows.length <= 7 ? new Date(`${r.date}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short' }) : shortDate(r.date)}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      <figcaption aria-live="polite">
        <b>{shortDate(day.date)}: {duration(day.total)}</b>
        {SECTIONS.filter((k) => day.secs[k]).map((k) => <span key={k}> · {NAMES[k]} {duration(day.secs[k]!)}</span>)}
      </figcaption>
      <button className="text-btn" aria-expanded={table} onClick={() => setTable(!table)}>{table ? 'Hide table' : 'Show as table'}</button>
      {table && (
        <table>
          <thead><tr><th>Day</th>{SECTIONS.map((k) => <th key={k}>{NAMES[k]}</th>)}</tr></thead>
          <tbody>
            {[...rows].reverse().map((r) => (
              <tr key={r.date}><th>{shortDate(r.date)}</th>{SECTIONS.map((k) => <td key={k}>{Math.round((r.secs[k] ?? 0) / 60)}</td>)}</tr>
            ))}
          </tbody>
        </table>
      )}
    </figure>
  );
}

export function StatsView({ readLog }: { readLog: ReadEntry[] }) {
  const { reading, spanish } = useStore();
  const [range, setRange] = useState<keyof typeof RANGES>('7');
  const [confirm, setConfirm] = useState(false);
  const [, setCleared] = useState(0);
  const now = Date.now();
  const n = RANGES[range];
  const u = summarise(getUsage(), readLog, n, now);
  const inRange = new Set(u.rows.map((r) => r.date));
  const r = summariseReading(reading, inRange);
  const puzzles = allRecs().filter(([, p]) => p.done && !p.revealed && p.doneOn && inRange.has(p.doneOn)).length;
  const inFull = r.full.article + r.full.paper;
  const opened = TOPICS.map((t) => ({ t, n: u.byTopic.opened[t] ?? 0 })).filter((x) => x.n).sort((a, b) => b.n - a.n);
  const totalOpened = opened.reduce((a, x) => a + x.n, 0);
  const finish = TOPICS.filter((t) => r.topics[t]);
  const wordCount = Object.keys(spanish.words).length;
  const reviewed = u.rows.reduce((a, row) => a + (spanish.reviews[row.date] ?? 0), 0);
  const empty = !wordCount && !reviewed && u.sum < 60 && !totalOpened && !u.chapters && !u.lessons && !puzzles && !r.opened && !r.abstractsOpened;
  const change = u.previous >= 60 ? Math.round((100 * (u.sum - u.previous)) / u.previous) : null;
  const before = n === 1 ? 'yesterday' : `the previous ${n} days`;

  return (
    <div className="page-pad stats">
      <h1>Your time here</h1>
      <Segmented label="Period" value={range} options={[['1', 'Today'], ['7', '7 days'], ['30', '30 days']]} onChange={setRange} />
      {empty ? (
        <div className="empty"><h2>Nothing recorded yet</h2><p>Time and reading show up here as you use the app. It all stays on this phone.</p></div>
      ) : (
        <>
          <section className="headline">
            <b>{inFull}</b>
            <span>read in full</span>
            <small>
              {r.full.article} article{s(r.full.article)} · {r.full.paper} paper{s(r.full.paper)}
              {r.abstractsOpened > 0 && ` · ${r.full.abstract} abstract${s(r.full.abstract)} read`}
            </small>
          </section>
          <p className="note">In full means {FULL_DEPTH * 100}% of the way down, no faster than {FAST_WPM} words a minute (PDFs: a minute a page).</p>

          <h3 className="sect">Articles and papers opened</h3>
          {r.opened ? (
            <>
              <Bars rows={CLASSES.map(([c, label]) => ({ key: c, label, value: r.classes[c], text: String(r.classes[c]), colour: c === 'unmeasured' ? 'var(--ink-2)' : undefined }))} />
              <p className="note">
                Measured {r.measured} of {r.opened}. The rest could not be: paywalls, consent pages, failed loads or an outside browser.
                About {r.words.toLocaleString('en-GB')} words read.
              </p>
            </>
          ) : <p className="note">None opened in this period.</p>}

          {finish.length > 0 && (
            <>
              <h3 className="sect">Finish rate by topic</h3>
              <Bars share rows={finish.map((t) => {
                const { full, n: m } = r.topics[t]!;
                const enough = m >= MIN_N_FOR_RATE;
                return { key: t, label: TOPIC_NAMES[t], value: enough ? full / m : 0, text: enough ? `${Math.round((100 * full) / m)}% of ${m}` : `n = ${m}`, colour: topicColour(t) };
              })} />
              <p className="note">A rate needs at least {MIN_N_FOR_RATE} measured opens.</p>
            </>
          )}

          <h3 className="sect">Time</h3>
          <div className="tiles">
            <div><b>{duration(u.sum)}</b><span>total</span></div>
            {n > 1 && <div><b>{duration(u.average)}</b><span>a day on average</span></div>}
            <div><b>{u.sessions}</b><span>session{s(u.sessions)}</span></div>
          </div>
          <p className="note">
            {change === null ? `Nothing recorded for ${before} to compare with.` : `${change === 0 ? 'The same as' : `${Math.abs(change)}% ${change > 0 ? 'more' : 'less'} than`} ${before}.`}
          </p>
          {n > 1 ? <DayChart rows={u.rows} /> : (
            <Bars rows={SECTIONS.map((k) => ({ key: k, label: NAMES[k], value: u.rows[0].secs[k] ?? 0, text: duration(u.rows[0].secs[k] ?? 0), colour: `var(--s-${k})` }))} />
          )}

          {totalOpened > 0 && (
            <>
              <h3 className="sect">Opened, by topic</h3>
              <Bars share rows={opened.map((x) => ({ key: x.t, label: TOPIC_NAMES[x.t], value: x.n / totalOpened, text: `${Math.round((100 * x.n) / totalOpened)}%`, colour: topicColour(x.t) }))} />
              <p className="note">Cards seen {sumOf(u.byTopic.seen)}, liked {sumOf(u.byTopic.liked)}, saved {sumOf(u.byTopic.saved)}, downvoted {sumOf(u.byTopic.downvoted)}.</p>
            </>
          )}

          <h3 className="sect">Beyond the feed</h3>
          <div className="tiles">
            <div><b>{u.chapters}</b><span>chapter{s(u.chapters)}</span></div>
            <div><b>{streak(readLog, now)}</b><span>day reading streak</span></div>
            <div><b>{u.lessons}</b><span>lesson{s(u.lessons)}</span></div>
            <div><b>{puzzles}</b><span>puzzle{s(puzzles)}</span></div>
          </div>
          {(wordCount > 0 || reviewed > 0) && (
            <>
              <h3 className="sect">Español</h3>
              <div className="tiles">
                <div><b>{wordCount}</b><span>word{s(wordCount)} saved</span></div>
                <div><b>{reviewed}</b><span>review{s(reviewed)} in this period</span></div>
              </div>
            </>
          )}
        </>
      )}
      <p className="note">
        Clearing removes recorded time and reading figures only. It keeps chapters read and your streak, puzzle history, lesson
        progress, saved and liked items, and what the feed has learned about you.
      </p>
      {confirm ? (
        <div className="confirm">
          <p>Delete recorded time and reading figures?</p>
          <button className="btn danger" onClick={() => { void clearUsage(); clearReading(); setConfirm(false); setCleared((c) => c + 1); }}>Clear stats</button>
          <button className="btn" onClick={() => setConfirm(false)}>Keep them</button>
        </div>
      ) : <button className="btn" onClick={() => setConfirm(true)}>Clear stats</button>}
    </div>
  );
}
