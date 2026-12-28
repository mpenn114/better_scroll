// Decides when a chapter has been read: its end has been seen and enough active time has passed.
import { useEffect, useRef, useState, type RefObject } from 'react';
import { getJSON, setJSON } from '../lib/storage';
import {
  IDLE_MS, chapterKey, loggedToday, readingDay, requiredSeconds, type Chapter, type ReadEntry,
} from './model';

/** Today's partial progress per chapter, so interruptions don't lose it. */
export interface ReadTime { day: string; chapters: Record<string, { seconds: number; end?: boolean }> }

let writing: Promise<unknown> = Promise.resolve();
/** Append to the log, then announce it. Serialised so entries are never overwritten. */
function append(entry: ReadEntry) {
  writing = writing.then(async () => {
    const log = await getJSON<ReadEntry[]>('bible.readLog', []);
    await setJSON('bible.readLog', [...log, entry]);
    window.dispatchEvent(new CustomEvent('bible:chapter-read', { detail: entry }));
  }).catch(() => {});
}

export function useReading({ chapter, book, number, scroller, end, paused, initialLog, initialTime, onRead }: {
  chapter: Chapter | null; book: string; number: number;
  scroller: RefObject<HTMLElement | null>; end: RefObject<HTMLElement | null>; paused: boolean;
  initialLog: ReadEntry[]; initialTime: ReadTime; onRead: (key: string) => void;
}): { done: boolean; remaining: number; external: (seconds: number) => void } {
  const log = useRef(initialLog);
  const time = useRef(initialTime);
  const active = useRef(Date.now());
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
  const read = useRef(onRead);
  read.current = onRead;
  const [status, setStatus] = useState({ key: '', done: false, remaining: 0 });
  const key = chapterKey(book, number);

  useEffect(() => {
    const touch = () => { active.current = Date.now(); };
    const events = ['pointerdown', 'keydown', 'touchmove', 'wheel', 'scroll'];
    events.forEach((e) => window.addEventListener(e, touch, { capture: true, passive: true }));
    return () => events.forEach((e) => window.removeEventListener(e, touch, { capture: true }));
  }, []);

  useEffect(() => {
    const el = scroller.current;
    if (!chapter || !el || !end.current) return;
    const need = requiredSeconds(chapter);
    active.current = Date.now();
    let sinceSave = 0;
    const current = () => {
      const day = readingDay(new Date());
      if (time.current.day !== day) time.current = { day, chapters: {} };
      return (time.current.chapters[key] ??= { seconds: 0 });
    };
    const save = () => void setJSON('bible.readTime', time.current);
    const check = () => {
      const now = new Date();
      const p = current();
      let done = loggedToday(log.current, book, number, now);
      if (!done && p.end && p.seconds >= need) {
        const entry = { book, chapter: number, at: now.toISOString(), seconds: p.seconds };
        log.current = [...log.current, entry];
        append(entry);
        save();
        read.current(key);
        done = true;
      }
      const remaining = p.end ? Math.max(0, need - p.seconds) : -1;
      setStatus((s) => (s.key === key && s.done === done && s.remaining === remaining ? s : { key, done, remaining }));
    };
    const io = new IntersectionObserver(([e]) => {
      if (!e.isIntersecting || !el.clientHeight) return;
      current().end = true;
      save();
      check();
    }, { root: el });
    io.observe(end.current);
    const tick = setInterval(() => {
      if (document.visibilityState !== 'visible' || pausedRef.current || !el.clientHeight) return;
      if (Date.now() - active.current > IDLE_MS) return;
      const p = current();
      if (p.seconds < need) p.seconds++;
      if (++sinceSave >= 5) { sinceSave = 0; save(); }
      check();
    }, 1000);
    check();
    const hide = () => document.visibilityState === 'hidden' && save();
    document.addEventListener('visibilitychange', hide);
    return () => {
      io.disconnect();
      clearInterval(tick);
      document.removeEventListener('visibilitychange', hide);
      save();
    };
  }, [chapter, key, book, number, scroller, end]);

  /** Credit this chapter as read elsewhere (the NIV page) if enough time was spent there. */
  const external = (seconds: number) => {
    const now = new Date();
    if (!chapter || seconds < requiredSeconds(chapter) || loggedToday(log.current, book, number, now)) return;
    const entry = { book, chapter: number, at: now.toISOString(), seconds: Math.round(seconds) };
    log.current = [...log.current, entry];
    append(entry);
    read.current(key);
    setStatus({ key, done: true, remaining: 0 });
  };

  return { ...(status.key === key ? status : { done: false, remaining: -1 }), external };
}
