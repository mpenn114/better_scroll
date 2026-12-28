import { useCallback, useEffect, useRef, useState } from 'react';
import { getRec, setRec, type Rec } from './progress';
import { localDate } from './logic/days';

/** Saved state plus a timer that runs only while the page is visible and the game is open. */
export function useGame<T>(key: string, initial: () => T) {
  const [rec, setState] = useState<Rec<T>>(() => getRec<T>(key) ?? { data: initial(), history: [], elapsed: 0, hints: 0, done: false, revealed: false });
  const ref = useRef(rec);
  const since = useRef<number | null>(null);
  const [, tick] = useState(0);

  const commit = useCallback((patch: Partial<Rec<T>>) => {
    const now = Date.now();
    const cur = ref.current;
    const time = cur.elapsed + (since.current === null ? 0 : now - since.current);
    const next = { ...cur, ...patch, elapsed: time };
    if (since.current !== null) since.current = next.done ? null : now;
    else if (!next.done && !document.hidden) since.current = now;
    if (next.done && !cur.done) next.doneOn = localDate();
    ref.current = next;
    setState(next);
    setRec(key, next);
  }, [key]);

  useEffect(() => {
    if (!ref.current.done && !document.hidden) since.current = Date.now();
    const vis = () => {
      if (document.hidden) { if (since.current !== null) { commit({}); since.current = null; } }
      else if (!ref.current.done) since.current = Date.now();
    };
    let n = 0;
    const id = setInterval(() => {
      if (since.current === null) return;
      tick((v) => v + 1);
      if (++n % 10 === 0) commit({});
    }, 500);
    document.addEventListener('visibilitychange', vis);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', vis);
      if (since.current !== null) { commit({}); since.current = null; }
    };
  }, [commit]);

  return {
    rec,
    time: rec.elapsed + (since.current === null ? 0 : Date.now() - since.current),
    commit,
    /** A player move: remembered for undo. `push` false merges it into the previous step (drags). */
    move(data: T, push = true, extra?: Partial<Rec<T>>) {
      const cur = ref.current;
      if (cur.done) return;
      commit({ data, history: push ? [...cur.history.slice(-99), cur.data] : cur.history, ...extra });
    },
    undo() {
      const cur = ref.current;
      if (cur.done || !cur.history.length) return;
      commit({ data: cur.history[cur.history.length - 1], history: cur.history.slice(0, -1) });
    },
    current: () => ref.current,
  };
}
