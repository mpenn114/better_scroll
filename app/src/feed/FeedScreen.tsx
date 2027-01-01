import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { RefreshIcon } from '../components/icons';
import { Sheet } from '../components/ui';
import { toast } from '../components/toast';
import { SESSION_SIZE } from '../config';
import { ago, TOPIC_NAMES, topicColour } from '../lib/format';
import { isRead } from '../lib/reading';
import * as R from '../lib/recommender';
import { useBack } from '../lib/back';
import { get, markSeen, mute, openItem, record, refresh, toggleSave, useStore } from '../lib/store';
import type { Feed, FeedItem, GameId, Topic } from '../lib/types';
import type { Sport } from '../scores/model';
import { ScoresPage } from '../scores/ScoresPage';
import { ScoresStrip } from '../scores/ScoresStrip';
import { dueWords } from '../spanish/words';
import { CourseCard, DownvotedRow, GameCard, ReviewCard, ItemCard, type Variant } from './cards';
import { compose, eligible, teasers, type Entry, type GameStatus, type Teaser } from './compose';
import { shareItem } from './share';

interface Session { feed: Feed; seed: number; hidden: Set<string>; seen: Set<string>; teasers: Teaser[]; games: GameStatus[]; due: number }

interface Props {
  active: boolean;
  gameStatus: GameStatus[];
  onLesson: (courseId: string, lessonId: string) => void;
  onGame: (id: GameId) => void;
  onSpanish: () => void;
}

export function FeedScreen({ active, gameStatus, onLesson, onGame, onSpanish }: Props) {
  const s = useStore();
  const [topic, setTopic] = useState<Topic | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [batches, setBatches] = useState(1);
  const [shown, setShown] = useState(12);
  const [sheet, setSheet] = useState<{ item: FeedItem; why: boolean } | null>(null);
  const [pull, setPull] = useState(0);
  const [scores, setScores] = useState<Sport | null>(null);
  useBack(active && scores !== null, () => setScores(null));
  const scroller = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const status = useRef(gameStatus);
  status.current = gameStatus;

  const start = useCallback(() => {
    const st = get();
    if (!st.feed) return;
    setSession({
      feed: st.feed,
      seed: (Math.random() * 2 ** 32) >>> 0,
      hidden: new Set(Object.keys(st.hidden)),
      seen: new Set(Object.keys(st.seen)),
      teasers: teasers(st.courses, (k) => !!st.progress[k]?.done),
      games: status.current.filter((g) => !g.done),
      due: dueWords(st.spanish).length,
    });
    setBatches(1);
    setShown(12);
    scroller.current?.scrollTo(0, 0);
  }, []);

  // Start once data is in; adopt newer data silently only while the reader is still at the top.
  const stale = !!session && !!s.feed && session.feed !== s.feed;
  useEffect(() => {
    if (s.ready && s.feed && (!session || (stale && (scroller.current?.scrollTop ?? 0) < 40))) start();
  }, [s.ready, s.feed, session, stale, start]);

  // The games code loads after first paint, so today's puzzles can arrive after the session starts.
  useEffect(() => {
    if (session && !session.games.length && gameStatus.some((g) => !g.done))
      setSession({ ...session, games: gameStatus.filter((g) => !g.done) });
  }, [session, gameStatus]);

  const ranked = useMemo(() => {
    if (!session) return [];
    const { model, settings } = get();
    const theta = R.sampleTheta(model, session.feed.items, R.rng(session.seed));
    const pool = eligible(session.feed.items, session.hidden, settings.levels, topic);
    const opts = { quotas: !topic, levels: settings.levels };
    const list = [
      ...R.rank(pool.filter((i) => !session.seen.has(i.id)), theta, opts),
      ...R.rank(pool.filter((i) => session.seen.has(i.id)), theta, opts),
    ];
    // Front page: lead with the best-ranked story that has a picture, if one is near the top.
    const lead = list.slice(0, 8).findIndex((i) => i.image && i.kind !== 'paper');
    if (lead > 0) list.unshift(...list.splice(lead, 1));
    return list;
  }, [session, topic]);

  const muted = useMemo(() => new Set(s.settings.muted.map((m) => m.id)), [s.settings.muted]);
  // A row downvoted in this session outlives muting its source, so that Undo stays in reach.
  const visible = useMemo(
    () => ranked.filter((i) => !muted.has(i.source) || (!!s.hidden[i.id] && !session?.hidden.has(i.id))),
    [ranked, muted, s.hidden, session],
  );
  const entries: Entry[] = useMemo(
    () => (session ? compose(visible, topic ? [] : session.teasers, topic ? [] : session.games, batches * SESSION_SIZE, topic ? 0 : session.due) : []),
    [session, visible, topic, batches],
  );
  const total = entries.length;
  const more = total === batches * SESSION_SIZE && visible.length > entries.filter((e) => e.kind === 'item').length;

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => e.isIntersecting && setShown((n) => n + 10), { root: scroller.current, rootMargin: '600px' });
    io.observe(el);
    return () => io.disconnect();
  }, [shown, total]);

  // Impressions: at least 60% visible for 1 s marks an item seen. It only counts against the
  // model once the reader has moved well past it without touching it.
  const pending = useRef(new Map<string, { el: Element; item: FeedItem }>());
  const rendered = Math.min(shown, total);
  useEffect(() => {
    const root = scroller.current;
    if (!root || !session) return;
    const byId = new Map(session.feed.items.map((i) => [i.id, i]));
    const timers = new Map<Element, ReturnType<typeof setTimeout>>();
    const io = new IntersectionObserver((list) => {
      for (const e of list) {
        const enough = e.intersectionRect.height >= 0.6 * Math.min(e.boundingClientRect.height, root.clientHeight);
        if (enough && !timers.has(e.target)) {
          timers.set(e.target, setTimeout(() => {
            const item = byId.get((e.target as HTMLElement).dataset.id!);
            if (!item || document.hidden || getComputedStyle(root).visibility === 'hidden') return;
            markSeen(item);
            pending.current.set(item.id, { el: e.target, item });
          }, 1000));
        } else if (!enough) {
          clearTimeout(timers.get(e.target));
          timers.delete(e.target);
        }
      }
    }, { root, threshold: [0, 0.2, 0.4, 0.6, 0.8, 1] });
    root.querySelectorAll('article[data-id]').forEach((el) => io.observe(el));
    return () => {
      io.disconnect();
      timers.forEach(clearTimeout);
    };
  }, [session, topic, rendered]);

  const onScroll = () => {
    const root = scroller.current!;
    const limit = root.getBoundingClientRect().top - root.clientHeight * 0.5;
    for (const [id, p] of pending.current) {
      if (!p.el.isConnected) pending.current.delete(id);
      else if (p.el.getBoundingClientRect().bottom < limit) {
        record(p.item, 'impression');
        pending.current.delete(id);
      }
    }
  };

  const reload = async () => {
    await refresh();
    start();
    if (get().offline) toast('Couldn’t reach the server. Showing the saved copy.');
  };

  const touch = useRef<number | null>(null);
  const pullHandlers = {
    onTouchStart: (e: React.TouchEvent) => { touch.current = scroller.current!.scrollTop <= 0 ? e.touches[0].clientY : null; },
    onTouchMove: (e: React.TouchEvent) => {
      if (touch.current !== null) setPull(Math.max(0, Math.min(90, (e.touches[0].clientY - touch.current) * 0.5)));
    },
    onTouchEnd: () => {
      if (pull > 60) void reload();
      touch.current = null;
      setPull(0);
    },
  };

  const topics = R.TOPICS.filter((t) => s.settings.levels[t] !== 'none');
  let lastLead = -10;

  return (
    <>
    <div className="screen-scroll" inert={scores !== null} ref={scroller} onScroll={onScroll} {...pullHandlers}>
      <div className="pull" style={{ height: pull }} aria-hidden="true">{pull > 60 ? 'Release to refresh' : pull > 10 ? 'Pull to refresh' : ''}</div>
      <header className="masthead front">
        <div>
          <h1>Better Scroll</h1>
          <p>
            {new Date().toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'long' })}
            {s.feed && <> · {s.loading ? 'updating' : `updated ${ago(s.feed.generatedAt)}`}</>}
          </p>
        </div>
        <button className={s.loading ? 'icon-btn spin' : 'icon-btn'} onClick={() => void reload()} aria-label="Refresh" disabled={s.loading}>
          <RefreshIcon />
        </button>
      </header>
      <nav className="chips" aria-label="Filter by topic">
        {[null, ...topics].map((t) => (
          <button key={t ?? 'all'} aria-pressed={topic === t} onClick={() => { setTopic(t); setShown(12); setBatches(1); }}>
            <span>{t && <i className="marker" style={{ background: topicColour(t) }} />}{t ? TOPIC_NAMES[t] : 'All'}</span>
          </button>
        ))}
      </nav>
      {(topic === null || topic === 'football' || topic === 'cricket') && (
        <ScoresStrip topic={topic} active={active && !scores} onAll={setScores} />
      )}
      {s.offline && !s.loading && s.feed && <p className="notice">Couldn’t reach the server. This copy is from {ago(s.feed.generatedAt)}.</p>}
      {stale && <button className="new-pill" onClick={start}>New stories. Tap to refresh</button>}

      {!session ? (
        s.ready && !s.feed && !s.loading ? (
          <div className="empty"><h2>No stories yet</h2><p>Connect to the internet and refresh to fetch the first edition.</p></div>
        ) : (
          <div className="skeleton" role="status" aria-label="Loading stories">
            <i className="sk-img" />{[0, 1, 2].map((i) => <div key={i}><i /><i /><i /></div>)}
          </div>
        )
      ) : (
        <main>
          {entries.slice(0, shown).map((e, i) => {
            if (e.kind === 'course')
              return <CourseCard key={e.teaser.key} teaser={e.teaser} read={!!s.progress[`${e.teaser.courseId}/${e.teaser.lessonId}`]?.done}
                onOpen={() => onLesson(e.teaser.courseId, e.teaser.lessonId)} />;
            if (e.kind === 'game') {
              const live = gameStatus.find((g) => g.id === e.game.id) ?? e.game;
              return <GameCard key={`g-${e.game.id}`} game={live} onOpen={onGame} />;
            }
            if (e.kind === 'review') {
              const due = dueWords(s.spanish).length;
              return due ? <ReviewCard key="review" due={due} onOpen={onSpanish} /> : null;
            }
            const { item } = e;
            if (s.hidden[item.id]) return <DownvotedRow key={item.id} item={item} muted={muted.has(item.source)} />;
            let variant: Variant = item.kind === 'paper' ? 'paper' : item.image ? 'story' : 'compact';
            if (variant === 'story' && i - lastLead >= 9) {
              variant = 'lead';
              lastLead = i;
            }
            return (
              <ItemCard key={item.id} item={item} variant={variant} liked={!!s.liked[item.id]} saved={!!s.saved[item.id]} read={isRead(s.reading, item.id)}
                onMore={(it) => setSheet({ item: it, why: false })} />
            );
          })}
          {shown < total ? <div ref={sentinel} className="sentinel" /> : total === 0 ? (
            <div className="empty"><h2>Nothing here</h2><p>No stories for this filter in the current edition.</p></div>
          ) : (
            <div className="end">
              <span className="end-rule" />
              <h2>That’s the good stuff</h2>
              <p>{more ? `You’ve reached the end of this session’s ${total} cards.` : 'You have seen everything in this edition.'}</p>
              {more && <button className="btn" onClick={() => setBatches((b) => b + 1)}>Show {SESSION_SIZE} more</button>}
            </div>
          )}
        </main>
      )}

      {sheet && (
        <Sheet title={sheet.why ? 'Why this?' : sheet.item.sourceName} onClose={() => setSheet(null)}>
          {sheet.why ? <Why item={sheet.item} /> : (
            <div className="menu">
              <button onClick={() => setSheet({ ...sheet, why: true })}>Why this?</button>
              <button onClick={() => { void openItem(sheet.item); setSheet(null); }}>Open</button>
              {sheet.item.kind !== 'paper' && !sheet.item.image && (
                <>
                  <button onClick={() => { toggleSave(sheet.item); setSheet(null); toast(s.saved[sheet.item.id] ? 'Removed from saved.' : 'Saved. Find it in You.'); }}>
                    {s.saved[sheet.item.id] ? 'Remove from saved' : 'Save'}
                  </button>
                  <button onClick={() => { record(sheet.item, 'share'); void shareItem(sheet.item); setSheet(null); }}>Share</button>
                </>
              )}
              <button onClick={() => { mute(sheet.item.source, sheet.item.sourceName); setSheet(null); toast(`Muted ${sheet.item.sourceName}. Undo in You.`); }}>
                Mute {sheet.item.sourceName}
              </button>
            </div>
          )}
        </Sheet>
      )}
    </div>
    {scores && <ScoresPage sport={scores} active={active} onBack={() => setScores(null)} />}
    </>
  );
}

const signed = (x: number) => `${x > -0.005 ? '+' : '−'}${Math.abs(x).toFixed(2)}`;

function Why({ item }: { item: FeedItem }) {
  const { model } = useStore();
  return (
    <div className="why">
      <ul>
        {R.explain(model, item).map((r) => (
          <li key={r.label}>
            <span>{r.label}</span>
            <b>{signed(r.mean)}{r.sd !== undefined && <small> ± {r.sd.toFixed(2)}</small>}</b>
          </li>
        ))}
      </ul>
      <p>
        Contributions to the score in log-odds, at the posterior mean; ± is one posterior standard deviation. The order also
        includes one Thompson draw per refresh, so uncertain things get a chance.
      </p>
    </div>
  );
}
