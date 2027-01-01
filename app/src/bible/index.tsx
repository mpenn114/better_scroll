// The Bible tab. Needs a parent with a definite height; it scrolls internally.
import './bible.css';
import { Capacitor } from '@capacitor/core';
import { Share } from '@capacitor/share';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import { openInApp, readerOpen } from '../lib/open';
import { getJSON, setJSON } from '../lib/storage';
import { loadBook, loadIndex, reportFailure } from './data';
import { Icon } from './icons';
import {
  DEFAULT_PLACE, DEFAULT_PREFS, advance, chapterKey, chapterName, migratePrefs, nivUrl, quote, reference, refKey, step, swipeDirection, topVerse, validPlace,
  type Chapter, type Index, type ReadingPrefs, type Place, type ReadEntry, type Ref,
} from './model';
import { Marks, Picker, Search, Sheet, type Mark } from './Sheets';
import { Text } from './Text';
import { useReading, type ReadTime } from './useReading';

interface Saved {
  place: Place;
  ribbon: Mark | null;
  bookmarks: Mark[];
  highlights: Mark[];
  read: Record<string, number>;
  prefs: ReadingPrefs;
  log: ReadEntry[];
  time: ReadTime;
  finished: string; // chapter key of the last one fully read at the current place, else ''
}

let back: (() => boolean) | null = null;
/** Close the topmost Bible overlay (or verse selection); true if something was closed. */
export function handleBack(): boolean {
  return back?.() ?? false;
}

const SIZES = [15, 17, 19, 21, 23, 26, 29];
const TOP_GAP = 12;

const movedOn = (books: Index['books'], from: Ref, to: Ref) =>
  `${chapterName(books, from.b, from.c)} read. On to ${chapterName(books, to.b, to.c)}`;

/** Load stored state before showing the reader. */
export default function BibleScreen({ active }: { active: boolean }) {
  const [init, setInit] = useState<{ index: Index; saved: Saved } | null>(null);
  const [failed, setFailed] = useState(false);
  const start = useCallback(() => {
    setFailed(false);
    Promise.all([
      loadIndex(),
      getJSON<Place>('bible.place', DEFAULT_PLACE),
      getJSON<Mark | null>('bible.ribbon', null),
      getJSON<Mark[]>('bible.bookmarks', []),
      getJSON<Mark[]>('bible.highlights', []),
      getJSON<Record<string, number>>('bible.read', {}),
      getJSON<ReadingPrefs>('bible.prefs', DEFAULT_PREFS),
      getJSON<ReadEntry[]>('bible.readLog', []),
      getJSON<ReadTime>('bible.readTime', { day: '', chapters: {} }),
      getJSON<string | null>('bible.finished', null),
    ]).then(
      ([index, place, ribbon, bookmarks, highlights, read, prefs, log, time, stored]) => {
        // Never stored (an upgrade): go by the last chapter logged.
        const last = log[log.length - 1];
        const finished = stored ?? (last ? chapterKey(last.book, last.chapter) : '');
        setInit({ index, saved: { place: validPlace(index, place), ribbon, bookmarks, highlights, read, prefs: migratePrefs(prefs), log, time, finished } });
      },
      () => { setFailed(true); reportFailure(); },
    );
  }, []);
  useEffect(start, [start]);

  if (init) return <Reader index={init.index} saved={init.saved} active={active} />;
  return (
    <div className="bb bb-wait" role="status">
      {failed ? <><p>The Bible could not be opened.</p><button className="bb-wide" onClick={start}>Try again</button></> : <p className="bb-sr">Loading</p>}
    </div>
  );
}

function Reader({ index, saved, active }: { index: Index; saved: Saved; active: boolean }) {
  const { books } = index;
  // Opening after a finished chapter starts on the next one.
  const [opening] = useState(() => advance(books, saved.place, saved.finished));
  const start = opening ?? saved.place;
  // `target` is where to be; `v` is scrolled to once the chapter is on screen.
  const [target, setTarget] = useState<Place & { flash?: boolean }>(start);
  const [loaded, setLoaded] = useState<{ chapter: Chapter; at: typeof target } | null>(null);
  const [error, setError] = useState(false);
  const [ribbon, setRibbon] = useState(saved.ribbon);
  const [bookmarks, setBookmarks] = useState(saved.bookmarks);
  const [highlights, setHighlights] = useState(saved.highlights);
  const [read, setRead] = useState(saved.read);
  const [prefs, setPrefs] = useState(saved.prefs);
  const [overlay, setOverlay] = useState<'picker' | 'search' | 'marks' | 'settings' | null>(null);
  const [pickBook, setPickBook] = useState<Index['books'][number] | null>(null);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<number[]>([]);
  const [toast, setToast] = useState(() => (opening ? movedOn(books, saved.place, opening) : ''));

  const scroller = useRef<HTMLElement>(null);
  const end = useRef<HTMLDivElement>(null);
  const place = useRef<Place>(start);
  const ready = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const touch = useRef<{ x: number; y: number; t: number } | null>(null);

  const here = loaded?.at ?? target;
  const translation = index.translations.find((x) => x.id === here.t)!;
  const title = chapterName(books, here.b, here.c);
  const prev = step(books, here.b, here.c, -1);
  const next = step(books, here.b, here.c, 1);

  const reading = useReading({
    chapter: loaded?.chapter ?? null, book: here.b, number: here.c, scroller, end, paused: overlay !== null || !active,
    initialLog: saved.log, initialTime: saved.time,
    onRead: (key) => setRead((old) => (old[key] ? old : { ...old, [key]: Date.now() })),
  });

  const finished = useRef(saved.finished);
  useEffect(() => {
    if (!loaded) return;
    const key = chapterKey(loaded.at.b, loaded.at.c);
    // `done` turning false on a new day keeps the key; only another chapter clears it.
    const value = reading.done ? key : finished.current === key ? key : '';
    if (value === finished.current) return;
    finished.current = value;
    void setJSON('bible.finished', value);
  }, [loaded, reading.done]);

  const persist = useCallback(() => {
    clearTimeout(timer.current);
    void setJSON('bible.place', place.current);
  }, []);

  /** Read the verse at the top of the viewport into `place`. */
  const measure = useCallback(() => {
    const el = scroller.current;
    if (!el || !ready.current || !el.clientHeight) return;
    const top = el.getBoundingClientRect().top + TOP_GAP;
    const starts = [...el.querySelectorAll<HTMLElement>('[data-start]')].map((s) => ({
      v: Number(s.dataset.v), y: (s.getClientRects()[0]?.top ?? 0) - top,
    }));
    place.current = { ...place.current, v: el.scrollTop < 24 ? 0 : topVerse(starts, prefs.size * 3.4) };
  }, [prefs.size]);

  const scrollToVerse = useCallback((v: number) => {
    const el = scroller.current;
    if (!el) return;
    const node = v > 0 ? el.querySelector<HTMLElement>(`[data-start][data-v="${v}"]`) : null;
    el.scrollTop = node ? el.scrollTop + node.getClientRects()[0].top - el.getBoundingClientRect().top - TOP_GAP : 0;
  }, []);

  const go = useCallback((r: Ref, opts: { t?: string; flash?: boolean } = {}) => {
    ready.current = false;
    setSelected([]);
    setOverlay(null);
    setTarget((old) => ({ t: opts.t ?? old.t, b: r.b, c: r.c, v: r.v, flash: opts.flash }));
  }, []);

  const turn = useCallback((dir: 1 | -1) => {
    const to = step(books, here.b, here.c, dir);
    if (to) go({ ...to, v: 0 });
  }, [books, here.b, here.c, go]);

  // Coming back to a finished chapter moves on; finishing it while on the page does not.
  const comeBack = useRef(() => {});
  comeBack.current = () => {
    if (!ready.current || overlay || selected.length) return;
    void getJSON('bible.finished', '').then((key) => {
      const from = place.current;
      const to = advance(books, from, key);
      if (!to) return;
      go(to);
      setToast(movedOn(books, from, to));
    });
  };
  const wasActive = useRef(active);
  useEffect(() => {
    if (active && !wasActive.current) comeBack.current();
    wasActive.current = active;
    if (!active) return;
    const vis = () => { if (document.visibilityState === 'visible' && !readerOpen) comeBack.current(); };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, [active]);

  useEffect(() => {
    let live = true;
    setError(false);
    loadBook(target.t, target.b).then(
      (book) => live && setLoaded({ chapter: book[target.c - 1], at: target }),
      () => { if (live) { setError(true); reportFailure(); } },
    );
    return () => { live = false; };
  }, [target]);

  useLayoutEffect(() => {
    if (!loaded) return;
    const { t, b, c, v } = loaded.at;
    place.current = { t, b, c, v };
    scrollToVerse(v);
    ready.current = true;
    persist();
    // Web fonts change line breaks; re-apply unless the reader has already moved.
    const at = scroller.current?.scrollTop;
    let live = true;
    void document.fonts?.ready.then(() => {
      if (live && scroller.current?.scrollTop === at) scrollToVerse(v);
    });
    return () => { live = false; };
  }, [loaded, scrollToVerse, persist]);

  // Save when hidden or leaving; restore if the shell hid the tab with display:none.
  useEffect(() => {
    const save = () => { measure(); persist(); };
    const vis = () => document.visibilityState === 'hidden' && save();
    document.addEventListener('visibilitychange', vis);
    window.addEventListener('pagehide', save);
    let hidden = false;
    const ro = new ResizeObserver(() => {
      const h = scroller.current?.clientHeight;
      if (!h) hidden = true;
      else if (hidden) { hidden = false; scrollToVerse(place.current.v); }
    });
    if (scroller.current) ro.observe(scroller.current);
    return () => {
      document.removeEventListener('visibilitychange', vis);
      window.removeEventListener('pagehide', save);
      ro.disconnect();
      persist();
    };
  }, [measure, persist, scrollToVerse]);

  const onScroll = () => {
    if (!ready.current) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => { measure(); persist(); }, 250);
  };

  useEffect(() => void setJSON('bible.ribbon', ribbon), [ribbon]);
  useEffect(() => void setJSON('bible.bookmarks', bookmarks), [bookmarks]);
  useEffect(() => void setJSON('bible.highlights', highlights), [highlights]);
  useEffect(() => void setJSON('bible.read', read), [read]);
  useEffect(() => void setJSON('bible.prefs', prefs), [prefs]);

  useEffect(() => {
    if (!toast) return;
    const id = setTimeout(() => setToast(''), 2200);
    return () => clearTimeout(id);
  }, [toast]);

  const close = useRef<() => boolean>(() => false);
  close.current = () => {
    if (overlay === 'picker' && pickBook) setPickBook(null);
    else if (overlay) setOverlay(null);
    else if (selected.length) setSelected([]);
    else return false;
    return true;
  };
  useEffect(() => {
    back = () => close.current();
    return () => { back = null; };
  }, []);

  const onVerse = useCallback((v: number) => {
    if (window.getSelection()?.toString()) return;
    setSelected((s) => (s.includes(v) ? s.filter((x) => x !== v) : [...s, v]));
  }, []);

  const resize = (d: 1 | -1) => {
    const i = SIZES.indexOf(prefs.size);
    measure();
    setPrefs({ ...prefs, size: SIZES[Math.min(SIZES.length - 1, Math.max(0, (i < 0 ? 1 : i) + d))] });
  };
  useLayoutEffect(() => {
    if (ready.current) scrollToVerse(place.current.v);
  }, [prefs.size, prefs.numbers, scrollToVerse]);

  const inChapter = (m: Mark) => m.b === here.b && m.c === here.c;
  const verses = [...selected].sort((a, z) => a - z);
  const refs: Mark[] = verses.map((v) => ({ b: here.b, c: here.c, v, added: Date.now() }));
  const has = (list: Mark[]) => refs.length > 0 && refs.every((r) => list.some((m) => refKey(m) === refKey(r)));
  const toggle = (list: Mark[]) => {
    const keys = new Set(refs.map(refKey));
    const rest = list.filter((m) => !keys.has(refKey(m)));
    return has(list) ? rest : [...refs, ...rest];
  };
  const text = () => quote(books, here.b, here.c, loaded!.chapter, verses, translation.short);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text());
      setToast('Copied');
      setSelected([]);
    } catch {
      setToast('Could not copy');
    }
  };
  const share = async () => {
    try {
      if (Capacitor.isNativePlatform()) await Share.share({ text: text() });
      else if (navigator.share) await navigator.share({ text: text() });
      else return await copy();
      setSelected([]);
    } catch {
      /* share dismissed */
    }
  };

  // Time spent on the NIV page counts too; there is no scroll position to go on, only active time.
  const niv = async () => {
    const credit = reading.external;
    // measure: true is what makes openInApp return the result; only activeSeconds is used here.
    const result = await openInApp(nivUrl(books, here.b, here.c), `${title} (NIV)`, { measure: true });
    if (result?.status === 'ok') credit(result.activeSeconds);
  };
  const goMark = (r: Ref) => go({ b: r.b, c: r.c, v: r.v }, { flash: true });

  return (
    <div className="bb" style={{ '--bb-size': `${prefs.size}px` } as CSSProperties}>
      <header className="bb-top">
        <button className="bb-title" onClick={() => { setPickBook(null); setOverlay('picker'); }} aria-label={`${title}. Choose book and chapter`}>
          <span>{title}</span><Icon name="down" />
        </button>
        <button className="bb-ib bb-aa" onClick={() => setOverlay('settings')} aria-label="Reading settings and translation">Aa</button>
        <button className="bb-ib" onClick={() => setOverlay('search')} aria-label="Search"><Icon name="search" /></button>
        <button className="bb-ib" onClick={() => setOverlay('marks')} aria-label="Bookmarks and highlights"><Icon name="marks" /></button>
      </header>

      <main className="bb-scroll" ref={scroller} onScroll={onScroll} aria-label={title}
        onTouchStart={(e) => {
          const p = e.touches[0];
          // Leave the screen edges to the system back gesture.
          touch.current = e.touches.length === 1 && p.clientX > 24 && p.clientX < window.innerWidth - 24
            ? { x: p.clientX, y: p.clientY, t: e.timeStamp } : null;
        }}
        onTouchEnd={(e) => {
          const s = touch.current;
          touch.current = null;
          if (!s || window.getSelection()?.toString()) return;
          const p = e.changedTouches[0];
          const dir = swipeDirection(p.clientX - s.x, p.clientY - s.y, e.timeStamp - s.t);
          if (dir) turn(dir);
        }}>
        {error ? (
          <div className="bb-note" role="alert"><p>This chapter could not be loaded.</p>
            <button className="bb-wide" onClick={() => setTarget({ ...target })}>Try again</button></div>
        ) : loaded && (
          <article key={`${loaded.at.t}.${loaded.at.b}.${loaded.at.c}`}>
            <p className="bb-running">{books.find((b) => b.id === here.b)!.name}<span>{translation.short}</span></p>
            <Text chapter={loaded.chapter} number={here.c} numbers={prefs.numbers} selected={selected} onVerse={onVerse}
              highlighted={new Set(highlights.filter(inChapter).map((m) => m.v))}
              marked={new Set(bookmarks.filter(inChapter).map((m) => m.v))}
              ribbon={ribbon && inChapter(ribbon) ? ribbon.v : null}
              flash={loaded.at.flash ? loaded.at.v : null} />
            <div ref={end} className="bb-end">
              {reading.done ? <><Icon name="check" />Read</>
                : reading.remaining > 0 ? `Marked as read in ${reading.remaining} s` : ''}
            </div>
            <nav className="bb-after" aria-label="Chapter">
              {next && <button className="bb-wide" onClick={() => turn(1)}>Next: {chapterName(books, next.b, next.c)}<Icon name="next" /></button>}
              <button className="bb-link" onClick={niv}>Read in NIV<Icon name="out" /></button>
            </nav>
          </article>
        )}
      </main>

      <div className="bb-toast" role="status">{toast && <span>{toast}</span>}</div>

      {selected.length ? (
        <div className="bb-actions" role="toolbar" aria-label="Selected verses">
          <p>
            <b>{reference(books, here.b, here.c, verses)}</b>
            <button className="bb-ib" onClick={() => setSelected([])} aria-label="Clear selection"><Icon name="close" /></button>
          </p>
          <div>
            <button aria-pressed={!!ribbon && inChapter(ribbon) && ribbon.v === verses[0]} onClick={() => {
              setRibbon(refs[0]); setSelected([]); setToast(`Ribbon moved to ${reference(books, here.b, here.c, [verses[0]])}`);
            }}>Ribbon</button>
            <button aria-pressed={has(bookmarks)} onClick={() => { setBookmarks(toggle(bookmarks)); setToast(has(bookmarks) ? 'Bookmark removed' : 'Bookmarked'); setSelected([]); }}>Save</button>
            <button aria-pressed={has(highlights)} onClick={() => { setHighlights(toggle(highlights)); setSelected([]); }}>Highlight</button>
            <button onClick={copy}>Copy</button>
            <button onClick={share}>Share</button>
          </div>
        </div>
      ) : (
        <nav className="bb-bottom" aria-label="Reading">
          <button className="bb-ib" disabled={!prev} onClick={() => turn(-1)} aria-label="Previous chapter"><Icon name="prev" /></button>
          <button className="bb-ribbon" disabled={!ribbon} onClick={() => ribbon && goMark(ribbon)}
            aria-label={ribbon ? `Go to ribbon, ${reference(books, ribbon.b, ribbon.c, [ribbon.v])}` : 'No ribbon yet. Tap a verse to place it.'}>
            <Icon name="ribbon" filled={!!ribbon} />
            <span>{ribbon ? reference(books, ribbon.b, ribbon.c, [ribbon.v]) : 'Tap a verse to place your ribbon'}</span>
          </button>
          <button className="bb-ib" disabled={!next} onClick={() => turn(1)} aria-label="Next chapter"><Icon name="next" /></button>
        </nav>
      )}

      {overlay === 'picker' && <Picker books={books} current={here} read={read} book={pickBook} setBook={setPickBook} onGo={go} onClose={() => setOverlay(null)} />}
      {overlay === 'search' && <Search index={index} t={here.t} query={query} setQuery={setQuery} onGo={goMark} onClose={() => setOverlay(null)} />}
      {overlay === 'marks' && <Marks index={index} t={here.t} ribbon={ribbon} bookmarks={bookmarks} highlights={highlights} onGo={goMark}
        onRemove={(kind, key) => (kind === 'bookmark' ? setBookmarks : setHighlights)((l) => l.filter((m) => refKey(m) !== key))}
        onClose={() => setOverlay(null)} />}
      {overlay === 'settings' && (
        <Sheet title="Reading" onClose={() => setOverlay(null)}>
          <h2 className="bb-label">Translation</h2>
          <ul className="bb-list">
            {index.translations.map((t) => (
              <li key={t.id}>
                <button className="bb-book" aria-pressed={t.id === here.t} onClick={() => {
                  measure();
                  go({ b: here.b, c: here.c, v: place.current.v }, { t: t.id });
                }}><span>{t.name}</span><small>{t.short}</small></button>
              </li>
            ))}
          </ul>
          <h2 className="bb-label">Text size</h2>
          <div className="bb-size">
            <button onClick={() => resize(-1)} disabled={prefs.size <= SIZES[0]} aria-label="Smaller text">A−</button>
            <p>The Lord is my shepherd.</p>
            <button onClick={() => resize(1)} disabled={prefs.size >= SIZES[SIZES.length - 1]} aria-label="Larger text">A+</button>
          </div>
          <label className="bb-check">Verse numbers
            <input type="checkbox" role="switch" checked={prefs.numbers} onChange={(e) => { measure(); setPrefs({ ...prefs, numbers: e.target.checked }); }} />
          </label>
          <button className="bb-wide" onClick={niv}>Read {title} in NIV<Icon name="out" /></button>
          <p className="bb-note">Opens biblegateway.com. The NIV is under copyright, so it is not stored in the app.</p>
        </Sheet>
      )}
    </div>
  );
}
