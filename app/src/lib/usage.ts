// Time and activity, kept on the device as daily aggregates.
import { dateKey, readingDay, type ReadEntry } from './gate';
import { getJSON, setJSON } from './storage';
import type { Topic } from './types';

export const SECTIONS = ['feed', 'learn', 'play', 'bible', 'you'] as const;
export type Section = (typeof SECTIONS)[number];
export type Metric = 'seen' | 'opened' | 'liked' | 'saved' | 'downvoted';
export const IDLE_MS = 120_000;
export const KEEP_DAYS = 400;
const NEW_SESSION_MS = 5 * 60_000;

export interface Day {
  secs: Partial<Record<Section, number>>;
  sessions: number;
  seen: Partial<Record<Topic, number>>;
  opened: Partial<Record<Topic, number>>;
  liked: Partial<Record<Topic, number>>;
  saved: Partial<Record<Topic, number>>;
  downvoted?: Partial<Record<Topic, number>>; // absent from older data
  lessons: string[];
}
export type Usage = Record<string, Day>;

export const emptyDay = (): Day => ({ secs: {}, sessions: 0, seen: {}, opened: {}, liked: {}, saved: {}, downvoted: {}, lessons: [] });
const day = (u: Usage, key: string) => (u[key] ??= emptyDay());

/** Add the interval [from, to) to a section, split at local midnight. Mutates `u`. */
export function addTime(u: Usage, section: Section, from: number, to: number): void {
  while (from < to) {
    const d = new Date(from);
    const midnight = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
    const end = Math.min(to, midnight);
    const secs = day(u, dateKey(d)).secs;
    secs[section] = (secs[section] ?? 0) + (end - from) / 1000;
    from = end;
  }
}

/** Counts active time: visible, and within IDLE_MS of the last input. */
export class Tracker {
  usage: Usage;
  private section: Section;
  private from: number;
  private input: number;
  private hiddenAt: number | null = null;
  constructor(usage: Usage, section: Section, now: number) {
    this.usage = usage;
    this.section = section;
    this.from = this.input = now;
    day(usage, dateKey(new Date(now))).sessions++;
  }
  accrue(now: number) {
    if (this.hiddenAt !== null) return;
    addTime(this.usage, this.section, this.from, Math.min(now, this.input + IDLE_MS));
    this.from = now;
  }
  touch(now: number) {
    this.accrue(now);
    this.input = now;
  }
  switch(section: Section, now: number) {
    this.touch(now);
    this.section = section;
  }
  hide(now: number) {
    this.accrue(now);
    this.hiddenAt ??= now;
  }
  show(now: number) {
    if (this.hiddenAt === null) return;
    if (now - this.hiddenAt > NEW_SESSION_MS) day(this.usage, dateKey(new Date(now))).sessions++;
    this.hiddenAt = null;
    this.from = this.input = now;
  }
}

export function prune(u: Usage, now: number): Usage {
  const d = new Date(now);
  d.setDate(d.getDate() - KEEP_DAYS);
  const min = dateKey(d);
  return Object.fromEntries(Object.entries(u).filter(([k]) => k >= min));
}

// ---- summaries ----------------------------------------------------------------------------

/** The `n` local dates ending `back` days before `now`, oldest first. */
export function dates(now: number, n: number, back = 0): string[] {
  return Array.from({ length: n }, (_, i) => {
    const d = new Date(now);
    d.setHours(12, 0, 0, 0);
    d.setDate(d.getDate() - back - (n - 1 - i));
    return dateKey(d);
  });
}

const total = (d?: Day) => SECTIONS.reduce((s, k) => s + (d?.secs[k] ?? 0), 0);

export function summarise(u: Usage, readLog: ReadEntry[], range: number, now: number) {
  const keys = dates(now, range);
  const rows = keys.map((date) => ({ date, secs: u[date]?.secs ?? {}, total: total(u[date]) }));
  const sum = rows.reduce((s, r) => s + r.total, 0);
  const previous = dates(now, range, range).reduce((s, k) => s + total(u[k]), 0);
  const byTopic: Record<Metric, Partial<Record<Topic, number>>> = { seen: {}, opened: {}, liked: {}, saved: {}, downvoted: {} };
  const lessons = new Set<string>();
  let sessions = 0;
  for (const k of keys) {
    const d = u[k];
    if (!d) continue;
    for (const m of ['seen', 'opened', 'liked', 'saved', 'downvoted'] as const)
      for (const [t, n] of Object.entries(d[m] ?? {}) as [Topic, number][]) byTopic[m][t] = (byTopic[m][t] ?? 0) + n;
    d.lessons.forEach((l) => lessons.add(l));
    sessions += d.sessions;
  }
  const inRange = new Set(keys);
  const chapters = readLog.filter((r) => inRange.has(readingDay(r.at))).length;
  return { rows, sum, previous, average: sum / range, sessions, byTopic, lessons: lessons.size, chapters };
}

/** Consecutive reading days with a chapter, ending today (or yesterday if today is still open). */
export function streak(readLog: ReadEntry[], now: number): number {
  const read = new Set(readLog.map((r) => readingDay(r.at)));
  const d = new Date(`${readingDay(now)}T12:00:00`);
  if (!read.has(dateKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (read.has(dateKey(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

// ---- live recording -----------------------------------------------------------------------

let tracker: Tracker | null = null;
let section: Section = 'feed';

export const flushUsage = () => (tracker ? setJSON('usage', tracker.usage) : Promise.resolve());
export const getUsage = (): Usage => {
  tracker?.accrue(Date.now());
  return tracker?.usage ?? {};
};

export async function startUsage(): Promise<void> {
  if (tracker) return;
  const stored = await getJSON<Usage>('usage', {});
  tracker = new Tracker(prune(stored, Date.now()), section, Date.now());
  const touch = () => tracker?.touch(Date.now());
  for (const ev of ['pointerdown', 'keydown', 'touchmove', 'wheel', 'scroll'])
    window.addEventListener(ev, touch, { passive: true, capture: true });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') {
      tracker?.hide(Date.now());
      void flushUsage();
    } else tracker?.show(Date.now());
  });
  window.addEventListener('pagehide', () => void flushUsage());
  setInterval(() => {
    tracker?.accrue(Date.now());
    void flushUsage();
  }, 15_000);
}

export function setSection(s: Section): void {
  section = s;
  tracker?.switch(s, Date.now());
}

/** `by` of -1 takes a count back, from the day of `at`. */
export function count(metric: Metric, topic: Topic, by = 1, at = Date.now()): void {
  if (!tracker) return;
  const d = day(tracker.usage, dateKey(new Date(at)));
  const c = (d[metric] ??= {});
  c[topic] = Math.max(0, (c[topic] ?? 0) + by);
}

export function countLesson(id: string): void {
  if (!tracker) return;
  const d = day(tracker.usage, dateKey(new Date()));
  if (!d.lessons.includes(id)) d.lessons.push(id);
}

/** Stop the clock around the native reader, whose time is reported by the reader itself. */
export const pauseUsage = () => tracker?.hide(Date.now());
export const resumeUsage = () => tracker?.show(Date.now());
export function addReading(seconds: number, at: number): void {
  if (tracker) addTime(tracker.usage, 'feed', at, at + seconds * 1000);
}

export async function clearUsage(): Promise<void> {
  if (tracker) tracker.usage = {};
  await setJSON('usage', {});
}
