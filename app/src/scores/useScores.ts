// Polling. Runs only while `active` (the screen showing) and the app is in the foreground.
import { useEffect, useState } from 'react';
import { apiUrl, localDate, parse, type Match, type Sport } from './model';

export const LIVE_MS = 30_000;
export const IDLE_MS = 5 * 60_000;
const TIMEOUT_MS = 12_000;

export interface Scores { matches: Match[] | null; at: number; failed: boolean }

const cache = new Map<string, Scores>(); // this run of the app only
const EMPTY: Scores = { matches: null, at: 0, failed: false };

async function get(url: string, signal: AbortSignal): Promise<unknown> {
  // No cookies and no referrer: nothing here says who is asking.
  const res = await fetch(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

export async function fetchScores(sport: Sport, date: string, signal: AbortSignal): Promise<Match[]> {
  const today = localDate(Date.now());
  let json: unknown;
  try {
    json = await get(apiUrl(sport, date, today), signal);
  } catch (e) {
    if (sport !== 'cricket' || signal.aborted) throw e;
    json = await get(apiUrl(sport, date, today, false), signal); // should the range ever be refused
  }
  const matches = parse(sport, json, date);
  if (!matches) throw new Error('unrecognised response');
  return matches;
}

export const interval = (matches: Match[] | null) => (matches?.some((m) => m.phase === 'live') ? LIVE_MS : IDLE_MS);

export function useScores(sport: Sport, date: string, active: boolean): Scores & { retry: () => void } {
  const key = `${sport}:${date}`;
  const [, setVersion] = useState(0);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!active) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let controller: AbortController | undefined;
    const stop = () => {
      clearTimeout(timer);
      controller?.abort();
      controller = undefined;
    };
    const run = async () => {
      stop();
      const mine = (controller = new AbortController());
      const timeout = setTimeout(() => mine.abort(), TIMEOUT_MS);
      let next: Scores;
      try {
        next = { matches: await fetchScores(sport, date, mine.signal), at: Date.now(), failed: false };
      } catch {
        next = { ...(cache.get(key) ?? EMPTY), failed: true };
      } finally {
        clearTimeout(timeout);
      }
      if (controller !== mine) return; // superseded or stopped
      cache.set(key, next);
      setVersion((v) => v + 1);
      timer = setTimeout(run, next.failed ? (interval(next.matches) === LIVE_MS ? LIVE_MS : 60_000) : interval(next.matches));
    };
    // On return, fetch at once unless what we hold is only seconds old. The short wait also lets
    // the reading gate lock first, which unmounts the feed before anything is asked for.
    const start = () => {
      stop();
      if (document.visibilityState === 'hidden') return;
      const held = cache.get(key);
      const fresh = held && !held.failed && Date.now() - held.at < 10_000;
      timer = setTimeout(run, fresh ? interval(held.matches) : 250);
    };
    start();
    document.addEventListener('visibilitychange', start);
    return () => {
      document.removeEventListener('visibilitychange', start);
      stop();
    };
  }, [sport, date, key, active, attempt]);

  return { ...(cache.get(key) ?? EMPTY), retry: () => { cache.delete(key); setAttempt((n) => n + 1); } };
}
