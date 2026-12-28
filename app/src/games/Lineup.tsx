import { useEffect, useRef, useState, type FormEvent, type PointerEvent } from 'react';
import type { LineupPlayer, LineupPuzzle } from '../lib/types';
import { Shell, type GameProps } from './Shell';
import { useGame } from './useGame';
import { SHIRT } from './art';
import { formatTime, longDate } from './logic/days';
import * as L from './logic/lineup';

const POSITION = { GK: 'goalkeeper', DF: 'defender', MF: 'midfielder', FW: 'forward' };
const NEXT = ['Nationality', 'Career history', 'Initials', 'Reveal player'];
const COST = ['worth 7 if found after', 'worth 5 if found after', 'worth 2 if found after', 'scores nothing'];
const keep = (e: PointerEvent) => e.preventDefault(); // taps must not close the keyboard

/** Visible viewport, which shrinks when the on-screen keyboard is up. */
function useViewport() {
  const read = () => ({ h: window.visualViewport?.height ?? window.innerHeight, top: window.visualViewport?.offsetTop ?? 0 });
  const [v, set] = useState(read);
  useEffect(() => {
    const on = () => set(read());
    const vv = window.visualViewport;
    vv?.addEventListener('resize', on);
    vv?.addEventListener('scroll', on);
    window.addEventListener('resize', on);
    return () => { vv?.removeEventListener('resize', on); vv?.removeEventListener('scroll', on); window.removeEventListener('resize', on); };
  }, []);
  return v;
}

function Career({ career }: { career: LineupPlayer['career'] }) {
  return (
    <ol className="g-career">
      {career.map((c, i) => <li key={i}><span>{c.from}{c.to === c.from ? '' : `–${c.to ?? ''}`}</span>{c.club}</li>)}
    </ol>
  );
}

export default function Lineup({ puzzle: p, date, storeKey, onBack }: GameProps<LineupPuzzle>) {
  const n = p.players.length;
  const depth = L.rows(p.players);
  const g = useGame<L.LineupState>(`${storeKey}|${p.matchId}`, () => ({ found: [], level: Array(n).fill(0), wrong: 0 }));
  const s = g.rec.data, done = g.rec.done;
  const [text, setText] = useState('');
  const [note, setNote] = useState<{ tone: 'good' | 'warn'; text: string } | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [focus, setFocus] = useState(false);
  const [sure, setSure] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const vv = useViewport();
  // the keyboard was dismissed (Android back) without the input losing focus: leave the docked layout
  const lastHeight = useRef(vv.h);
  useEffect(() => {
    if (vv.h - lastHeight.current > 120) input.current?.blur();
    lastHeight.current = vv.h;
  }, [vv.h]);
  const docked = !done && (focus || vv.h < 500);
  const team = p.side === 'home' ? p.home : p.away;
  const knownCount = p.players.filter((_, i) => L.known(s, i)).length;

  const put = (next: L.LineupState, extra: { revealed?: boolean } = {}) =>
    g.commit({ data: next, hints: L.hintsUsed(next), ...extra, ...(L.isComplete(next, n) || extra.revealed ? { done: true } : {}) });

  function submit(e: FormEvent) {
    e.preventDefault();
    if (!text.trim() || done) return;
    const cur = g.current().data;
    const r = L.guess(text, p.players, new Set(p.players.map((_, i) => i).filter((i) => L.known(cur, i))));
    if (r.kind === 'found') {
      put({ ...cur, found: [...cur.found, r.index] });
      setNote({ tone: 'good', text: `${p.players[r.index].name} is in.` });
      setText('');
      if (open === r.index) setOpen(null);
    } else if (r.kind === 'already') {
      setNote({ tone: 'warn', text: `${p.players[r.index].name} is already on the sheet.` });
      setText('');
    } else if (r.kind === 'ambiguous') {
      setNote({ tone: 'warn', text: 'More than one player by that name. Add a first name or initial.' });
    } else {
      put({ ...cur, wrong: cur.wrong + 1 });
      setNote({ tone: 'warn', text: `No ${text.trim()} on this team sheet.` });
      input.current?.select();
    }
  }
  function buy(i: number) {
    const cur = g.current().data;
    const level = [...cur.level];
    level[i] = Math.min(L.REVEALED, level[i] + 1);
    put({ ...cur, level });
  }

  function shirt(i: number) {
    const pl = p.players[i];
    const found = s.found.includes(i), shown = found || s.level[i] === L.REVEALED || done;
    const level = s.level[i] ?? 0;
    const state = found ? 'found' : shown ? 'missed' : 'open';
    const tag = shown ? L.surname(pl) : level >= 3 ? pl.initials : level >= 1 ? pl.nationality : '';
    return (
      <button key={i} type="button" className={`g-shirt ${state} ${open === i ? 'sel' : ''}`} onPointerDown={keep}
        onClick={() => setOpen(open === i ? null : i)}
        style={pl.started ? { left: `${11 + (pl.x ?? 0.5) * 78}%`, top: `${10 + depth[i] * 80}%` } : undefined}
        aria-label={`${pl.shirt !== undefined ? `Number ${pl.shirt}, ` : ''}${POSITION[pl.position]}${pl.started ? '' : `, came on ${pl.minuteOn ?? ''} minutes`}: ${shown ? pl.name : `not yet found${tag ? `, ${tag}` : ''}`}`}>
        <svg viewBox="0 0 32 28" aria-hidden="true">
          <path d={SHIRT} />
          <text x="16" y="19">{pl.shirt ?? (shown ? '' : '?')}</text>
        </svg>
        <span className={`g-tag ${shown ? '' : 'hint'}`}>{tag || '\u00a0'}</span>
        {!shown && level > 0 && <span className="g-pips" aria-hidden="true">{Array.from({ length: level }, (_, k) => <i key={k} />)}</span>}
      </button>
    );
  }

  const sel = open === null ? null : p.players[open];
  const level = open === null ? 0 : s.level[open] ?? 0;
  const selShown = open !== null && (L.known(s, open) || done);
  const panel = sel && (
    <section className="g-sheet" aria-label="Player" onPointerDown={keep}>
      <header>
        <strong>{selShown ? sel.name : `${sel.shirt !== undefined ? `No. ${sel.shirt} · ` : ''}${POSITION[sel.position]}`}</strong>
        <button type="button" className="g-x" aria-label="Close" onClick={() => setOpen(null)}>&#215;</button>
      </header>
      {(level >= 1 || selShown) && <p><span className="g-label">Nationality</span>{sel.nationality}</p>}
      {(level >= 3 && !selShown) && <p><span className="g-label">Initials</span>{sel.initials}</p>}
      {(level >= 2 || selShown) && <Career career={sel.career} />}
      {!selShown && level < L.REVEALED && (
        <button type="button" className="g-btn g-buy" onClick={() => buy(open!)}>
          {NEXT[level]}<small>{COST[level]}</small>
        </button>
      )}
    </section>
  );

  const starters = p.players.map((pl, i) => [pl, i] as const).filter(([pl]) => pl.started);
  const subs = p.players.map((pl, i) => [pl, i] as const).filter(([pl]) => !pl.started);
  const total = L.score(s, n);

  return (
    <Shell id="lineup" date={date} rec={g.rec} time={g.time} onBack={onBack} heading="Full time"
      summary={done ? `Score ${total} · found ${s.found.length} of ${n}` : undefined}
      share={`Score ${total} · found ${s.found.length} of ${n} · ${g.rec.hints} hint${g.rec.hints === 1 ? '' : 's'} · ${formatTime(g.rec.elapsed)}`}>
      <section className="g-programme">
        <p className="g-comp">{[p.competition, p.stage, p.season].filter(Boolean).join(' · ')}</p>
        <div className="g-fixture">
          <span className={p.side === 'home' ? 'ours' : ''}>{p.home}</span>
          <b>{p.score}</b>
          <span className={p.side === 'away' ? 'ours' : ''}>{p.away}</span>
        </div>
        <p className="g-venue">{longDate(p.date)} {p.date.slice(0, 4)}{p.venue ? ` · ${p.venue}` : ''}</p>
        <p className="g-ask">Name the <strong>{team}</strong> side{p.formation ? ` (${p.formation})` : ''}</p>
      </section>
      <div className={`g-match ${docked ? 'docked' : ''} ${vv.h < 500 ? 'short' : ''}`} style={docked ? { height: vv.h, top: vv.top } : undefined}>
        {docked && (
          <header className="g-strip">
            <span>{team} · <b>{p.score}</b> v {p.side === 'home' ? p.away : p.home}</span>
            <button type="button" onClick={() => { input.current?.blur(); setFocus(false); }}>Done</button>
          </header>
        )}
        <div className="g-pitch" role="group" aria-label={`${team} starting eleven`}>
          <svg viewBox="0 0 100 130" preserveAspectRatio="none" aria-hidden="true">
            <path d="M3 3h94v124H3zM3 65h94M28 3v17h44V3M39 3v6h22V3M28 127v-17h44v17M39 127v-6h22v6M40 20q10 7 20 0M40 110q10-7 20 0" />
            <path d="M38 65a12 11 0 1 0 24 0a12 11 0 1 0 -24 0" />
          </svg>
          {starters.map(([, i]) => shirt(i))}
        </div>
        {subs.length > 0 && (
          <div className="g-subs" role="group" aria-label="Substitutes used">
            <span className="g-label">Came on</span>
            <div>{subs.map(([pl, i]) => <div key={i} className="g-sub">{shirt(i)}<em>{pl.minuteOn !== undefined ? `${pl.minuteOn}'` : ''}</em></div>)}</div>
          </div>
        )}
        <div className="g-dock">
          {panel}
          {!done && (
            <form onSubmit={submit}>
              <p className={`g-note ${note?.tone ?? ''}`} aria-live="polite">
                <span>{note?.text ?? 'Surnames are enough. Tap a shirt for hints.'}</span>
                <span>{knownCount}/{n}{s.wrong ? ` · ${s.wrong} wrong` : ''}</span>
              </p>
              <div className="g-entry">
                <input ref={input} type="text" value={text} placeholder="Name a player" aria-label="Name a player"
                  autoComplete="off" autoCorrect="off" spellCheck={false} autoCapitalize="words" enterKeyHint="go"
                  onChange={(e) => setText(e.target.value)} onFocus={() => setFocus(true)} onBlur={() => setFocus(false)} />
                <button type="submit" className="g-btn primary" onPointerDown={keep}>Guess</button>
              </div>
            </form>
          )}
        </div>
      </div>
      {!done && (
        <div className="g-actions">
          <button className="g-btn" onClick={() => (sure ? put(g.current().data, { revealed: true }) : setSure(true))} onBlur={() => setSure(false)}>
            {sure ? 'Tap again to reveal everyone' : 'Give up'}
          </button>
        </div>
      )}
      {done && (
        <ol className="g-teamsheet" aria-label="Full team sheet">
          {p.players.map((pl, i) => (
            <li key={i} className={pl.started ? '' : 'sub'}>
              <span>{pl.shirt ?? ''}</span>
              <span>{pl.name}{!pl.started && pl.minuteOn !== undefined ? ` (${pl.minuteOn}')` : ''}</span>
              <span className={s.found.includes(i) ? 'won' : ''}>{s.found.includes(i) ? L.points(s, i) : '–'}</span>
            </li>
          ))}
        </ol>
      )}
    </Shell>
  );
}
