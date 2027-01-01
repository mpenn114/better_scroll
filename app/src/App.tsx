import { App as CapApp } from '@capacitor/app';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { BibleIcon, FeedIcon, LearnIcon, LockIcon, PlayIcon, YouIcon } from './components/icons';
import { clearToast, toast } from './components/toast';
import { Sheet, Switch } from './components/ui';
import type { LearnRoute } from './courses/LearnScreen';
import { FeedScreen } from './feed/FeedScreen';
import { getVersion, loadProgress, subscribe } from './games/progress';
import { goBack, useBack } from './lib/back';
import { loadRenderer } from './lib/Markdown';
import { readerOpen } from './lib/open';
import { evaluateGate, flush, get, releaseGate, setGate, setSettings, unlock, useStore } from './lib/store';
import type { GameId } from './lib/types';
import { setSection, type Section } from './lib/usage';
import { GATE_HINT, Onboarding } from './settings/Onboarding';
import { YouScreen } from './settings/YouScreen';

// Kept out of the first load. The renderer is awaited so that a lesson's saved scroll position still applies.
const LearnScreen = lazy(() => Promise.all([import('./courses/LearnScreen'), loadRenderer()]).then(([m]) => ({ default: m.LearnScreen })));
type GamesModule = typeof import('./games');
const loadGames = () => Promise.all([import('./games'), loadRenderer()]).then(([m]) => m);
const loading = <div className="skeleton" role="status" aria-label="Loading"><div><i /><i /><i /></div></div>;

let bibleBack: (() => boolean) | null = null;
const BibleScreen = lazy(() => import('./bible').then((m) => ((bibleBack = m.handleBack), m)));

const TABS: [Section, string, typeof FeedIcon][] = [
  ['feed', 'Feed', FeedIcon], ['learn', 'Learn', LearnIcon], ['play', 'Play', PlayIcon], ['bible', 'Bible', BibleIcon], ['you', 'You', YouIcon],
];

// Native: paints behind the system bars and sets their icon colour.
const WindowColor = registerPlugin<{ set(o: { color: string; dark: boolean }): Promise<void> }>('WindowColor');

function useTheme(theme: 'system' | 'light' | 'dark') {
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#151412' : '#f6f3ec');
      if (Capacitor.isNativePlatform()) {
        void WindowColor.set({ color: dark ? '#151412' : '#f6f3ec', dark }).catch(() => {});
      }
    };
    apply();
    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);
}

export function App() {
  const s = useStore();
  const locked = s.locked;
  const [wanted, setTab] = useState<Section>('feed');
  const tab: Section = locked ? 'bible' : wanted; // nothing can route around the gate
  const [visited, setVisited] = useState<Set<Section>>(new Set());
  const [learn, setLearn] = useState<LearnRoute>({});
  const [game, setGame] = useState<GameId | null>(null);
  const [gateSheet, setGateSheet] = useState(false);
  const playScroll = useRef<HTMLDivElement>(null);
  useTheme(s.settings.theme);

  const gamesVersion = useSyncExternalStore(subscribe, getVersion);
  useEffect(() => void loadProgress(), []);
  const [play, setPlay] = useState<GamesModule | null>(null);
  const started = s.ready && s.settings.onboarded;
  useEffect(() => {
    if (!started) return;
    const t = setTimeout(() => void loadGames().then(setPlay).catch(() => {}), 200);
    return () => clearTimeout(t);
  }, [started]);
  const gameStatus = useMemo(() => play?.getTodayStatus(s.games) ?? [], [play, s.games, gamesVersion, tab]);

  if (!visited.has(tab) && s.ready && s.settings.onboarded) setVisited(new Set(visited).add(tab));
  useEffect(() => setSection(tab), [tab]);
  // Whoever is locked lands in the reader and stays there once it opens.
  useEffect(() => {
    if (!locked) return setGateSheet(false);
    setTab('bible');
    setVisited(new Set(['bible']));
    setGame(null);
    setLearn({});
  }, [locked]);
  useEffect(() => void playScroll.current?.scrollTo(0, 0), [game]);

  useEffect(() => {
    const resume = () => {
      if (document.visibilityState === 'hidden') flush();
      else if (!readerOpen) void evaluateGate();
    };
    const onChapter = () => {
      if (!get().locked) return;
      unlock();
      toast('Chapter read. The rest is open.');
    };
    const onFailed = () => {
      if (!get().locked) return;
      void releaseGate();
      toast('The Bible could not load, so the app is open for today.');
    };
    document.addEventListener('visibilitychange', resume);
    window.addEventListener('bible:chapter-read', onChapter);
    window.addEventListener('bible:load-failed', onFailed);
    return () => {
      document.removeEventListener('visibilitychange', resume);
      window.removeEventListener('bible:chapter-read', onChapter);
      window.removeEventListener('bible:load-failed', onFailed);
    };
  }, []);

  useBack(tab === 'play' && game !== null, () => setGame(null));

  const state = useRef({ tab, locked });
  state.current = { tab, locked };
  const back = useCallback(() => {
    if (goBack()) return;
    if (state.current.tab === 'bible' && bibleBack?.()) return;
    if (!state.current.locked && state.current.tab !== 'feed') setTab('feed');
    else if (Capacitor.isNativePlatform()) void CapApp.exitApp();
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => e.key === 'Escape' && back();
    window.addEventListener('keydown', key);
    const native = Capacitor.isNativePlatform() ? CapApp.addListener('backButton', back) : null;
    return () => {
      window.removeEventListener('keydown', key);
      void native?.then((h) => h.remove());
    };
  }, [back]);

  if (!s.ready) return <div className="boot" role="status" aria-label="Opening"><span>Better Scroll</span></div>;
  if (!s.settings.onboarded)
    return <Onboarding onDone={() => { setSettings({ onboarded: true }); void evaluateGate(); }} />;

  const screen = (id: Section, className: string, children: ReactNode) =>
    visited.has(id) && (!locked || id === 'bible') && (
      <section className={`screen ${className} ${tab === id ? '' : 'off'}`} aria-hidden={tab !== id} inert={tab !== id}>{children}</section>
    );

  return (
    <div className={locked ? 'app gated' : 'app'}>
      <div className="screens">
        {screen('feed', '', <FeedScreen active={tab === 'feed'} gameStatus={gameStatus} onGame={(id) => { setGame(id); setTab('play'); }}
          onLesson={(courseId, lessonId) => { setLearn({ courseId, lessonId }); setTab('learn'); }}
          onSpanish={() => { setLearn({ spanish: true }); setTab('learn'); }} />)}
        {screen('learn', '', <Suspense fallback={loading}><LearnScreen active={tab === 'learn'} route={learn} onRoute={setLearn} /></Suspense>)}
        {screen('play', '', <div className="screen-scroll play" ref={playScroll}>{play ? <play.default games={s.games} openGame={game} onOpenGame={setGame} /> : loading}</div>)}
        {screen('bible', 'bible', (
          <>
            {locked && (
              <div className="gate-strip">
                <p>Read one chapter to open the rest</p>
                <button className="text-btn" onClick={() => { clearToast(); setGateSheet(true); }}>Gate settings</button>
              </div>
            )}
            <div className="bible-fill">
              <Suspense fallback={loading}>
                <BibleScreen active={tab === 'bible'} />
              </Suspense>
            </div>
          </>
        ))}
        {screen('you', '', <YouScreen active={tab === 'you'} />)}
      </div>
      <nav className="tabbar" aria-label="Sections">
        {TABS.map(([id, label, Icon]) => {
          const shut = locked && id !== 'bible';
          return (
            <button key={id} aria-current={tab === id ? 'page' : undefined} aria-disabled={shut || undefined}
              aria-label={shut ? `${label}, locked` : label}
              onClick={() => (shut ? toast(`${label} opens once you have read a chapter today.`) : setTab(id))}>
              <span className="tab-icon"><Icon size={22} />{shut && <i className="lock"><LockIcon size={12} /></i>}</span>
              {label}
            </button>
          );
        })}
      </nav>
      {gateSheet && locked && (
        <Sheet title="Gate settings" onClose={() => setGateSheet(false)}>
          <Switch label="Read a chapter first" hint={GATE_HINT} checked={s.settings.gate} onChange={setGate} />
        </Sheet>
      )}
    </div>
  );
}
