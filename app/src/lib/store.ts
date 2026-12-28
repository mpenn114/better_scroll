// All user state, held in memory and written through to storage.
import { useSyncExternalStore } from 'react';
import { loadLocal, loadRemote, newer, type DataMap } from './data';
import * as R from './recommender';
import { allKeys, freeze, getJSON, remove, setJSON } from './storage';
import { DEFAULT_DATA_URL } from '../config';
import { dateKey, isLocked, readingDay, type ReadEntry } from './gate';
import { creditNivResult, isNivResult } from './niv';
import { openInApp, takePending, type Result } from './open';
import { applyResult, emptyReading, formatOf, noteOpen, type Reading } from './reading';
import { addReading, count, flushUsage, KEEP_DAYS, pauseUsage, resumeUsage } from './usage';
import type { FeedItem } from './types';

export type Theme = 'system' | 'light' | 'dark';
export interface Settings { onboarded: boolean; levels: R.Levels; theme: Theme; muted: { id: string; name: string }[]; dataUrl: string; gate: boolean }
export interface Saved { item: FeedItem; t: number }
export interface LessonProgress { done?: boolean; scroll?: number; quiz?: Record<number, number> }

export interface State {
  ready: boolean;
  settings: Settings;
  model: R.Model;
  liked: Record<string, number>;
  saved: Record<string, Saved>;
  hidden: Record<string, number>; // "less like this"
  seen: Record<string, number>;
  progress: Record<string, LessonProgress>; // 'courseId/lessonId'
  lastLesson: string;
  feed: DataMap['feed'] | null;
  games: DataMap['games'] | null;
  courses: DataMap['courses'] | null;
  loading: boolean;
  offline: boolean;
  locked: boolean; // the daily reading gate
  reading: Reading;
}

const defaults = (): Settings => ({ onboarded: false, levels: R.DEFAULT_LEVELS, theme: 'system', muted: [], dataUrl: DEFAULT_DATA_URL, gate: true });

let state: State = {
  ready: false, settings: defaults(), model: R.createModel(), liked: {}, saved: {}, hidden: {}, seen: {},
  progress: {}, lastLesson: '', feed: null, games: null, courses: null, loading: true, offline: false, locked: true, reading: emptyReading(),
};
const listeners = new Set<() => void>();
const PERSISTED = ['settings', 'liked', 'saved', 'hidden', 'seen', 'progress', 'lastLesson', 'reading'] as const;
const dirty = new Set<keyof State>();
let timer: ReturnType<typeof setTimeout> | undefined;

export function flush(): void {
  clearTimeout(timer);
  for (const k of dirty) void setJSON(k, k === 'model' ? R.serialise(state.model) : state[k]);
  dirty.clear();
}

export function set(patch: Partial<State>): void {
  state = { ...state, ...patch };
  for (const k of Object.keys(patch) as (keyof State)[])
    if (k === 'model' || (PERSISTED as readonly string[]).includes(k)) dirty.add(k);
  clearTimeout(timer);
  timer = setTimeout(flush, 600);
  listeners.forEach((l) => l());
}

export const get = () => state;
export const useStore = () => useSyncExternalStore((l) => (listeners.add(l), () => listeners.delete(l)), get);

const prune = (r: Record<string, number>) =>
  Object.fromEntries(Object.entries(r).filter(([, t]) => Date.now() - t < 45 * 86_400_000));

export async function init(): Promise<void> {
  const [settings, saved, liked, hidden, seen, progress, lastLesson, rawModel] = await Promise.all([
    getJSON<Partial<Settings>>('settings', {}), getJSON<State['saved']>('saved', {}), getJSON<State['liked']>('liked', {}),
    getJSON<State['hidden']>('hidden', {}), getJSON<State['seen']>('seen', {}), getJSON<State['progress']>('progress', {}),
    getJSON('lastLesson', ''), getJSON<unknown>('model', null),
  ]);
  const reading = { ...emptyReading(), ...(await getJSON<Partial<Reading>>('reading', {})) };
  const s = { ...defaults(), ...settings };
  const stored = R.deserialise(rawModel);
  const model = stored ? R.forget(stored) : R.createModel(s.levels);
  set({ settings: s, saved, liked, hidden: prune(hidden), seen: prune(seen), progress, lastLesson, model, reading: pruneReading(reading) });
  // Before the gate: a chapter read on the NIV page just before the app was killed still counts.
  const pending = await takePending();
  for (const result of pending) if (isNivResult(result)) await creditNivResult(result);
  await evaluateGate();
  const [feed, games, courses] = await Promise.all([loadLocal('feed'), loadLocal('games'), loadLocal('courses')]);
  setFeed(feed);
  set({ games, courses, ready: true });
  for (const result of pending) if (!isNivResult(result)) applyReading(result);
  void refresh();
}

function setFeed(feed: State['feed']) {
  if (!feed) return set({ feed });
  set({ feed, model: R.setEmbVersion(state.model, `${feed.embVersion}:${feed.embDim}`) });
}

export async function refresh(): Promise<void> {
  set({ loading: true });
  const base = state.settings.dataUrl || DEFAULT_DATA_URL;
  const [feed, games, courses] = await Promise.all([loadRemote('feed', base), loadRemote('games', base), loadRemote('courses', base)]);
  const best = newer(state.feed, feed);
  if (best !== state.feed) setFeed(best);
  set({ games: newer(state.games, games), courses: courses ?? state.courses, loading: false, offline: !feed });
}

export function record(item: FeedItem, event: R.EventType): void {
  const model = R.observe(state.model, item, event);
  if (model !== state.model) set({ model });
}

// ---- reading gate -------------------------------------------------------------------------

async function gateLocked(): Promise<boolean> {
  const [readLog, releasedDay] = await Promise.all([getJSON<ReadEntry[]>('bible.readLog', []), getJSON('gate.released', '')]);
  return isLocked({ enabled: state.settings.gate, readLog: Array.isArray(readLog) ? readLog : [], releasedDay, now: Date.now() });
}
/** Launch and resume only: this is the one place that may lock. */
export async function evaluateGate(): Promise<void> {
  set({ locked: await gateLocked() });
}
export function unlock(): void {
  set({ locked: false });
}
export async function releaseGate(): Promise<void> {
  await setJSON('gate.released', readingDay(Date.now()));
  unlock();
}
/** Turning the gate off unlocks at once; turning it on applies from the next launch or resume. */
export function setGate(gate: boolean): void {
  setSettings({ gate });
  if (!gate) unlock();
}

const toggled = <T>(r: Record<string, T>, k: string, v: T) => {
  const next = { ...r };
  if (k in next) delete next[k];
  else next[k] = v;
  return next;
};

export function toggleLike(item: FeedItem) {
  if (!state.liked[item.id]) {
    record(item, 'like');
    count('liked', item.topic);
  }
  set({ liked: toggled(state.liked, item.id, Date.now()) });
}
export function toggleSave(item: FeedItem) {
  if (!state.saved[item.id]) {
    record(item, 'save');
    count('saved', item.topic);
  }
  set({ saved: toggled(state.saved, item.id, { item, t: Date.now() }) });
}
export function lessLike(item: FeedItem) {
  record(item, 'less');
  set({ hidden: { ...state.hidden, [item.id]: Date.now() } });
}
export function undoHide(id: string) {
  set({ hidden: toggled(state.hidden, id, 0) });
}
export function markSeen(item: FeedItem) {
  if (state.seen[item.id]) return;
  count('seen', item.topic);
  set({ seen: { ...state.seen, [item.id]: Date.now() } });
}
export function setSettings(patch: Partial<Settings>) {
  set({ settings: { ...state.settings, ...patch } });
}
export function setLevels(levels: R.Levels) {
  set({ model: R.setLevels(state.model, levels) });
  setSettings({ levels });
}
export function mute(id: string, name: string) {
  if (!state.settings.muted.some((m) => m.id === id)) setSettings({ muted: [...state.settings.muted, { id, name }] });
}
export function unmute(id: string) {
  setSettings({ muted: state.settings.muted.filter((m) => m.id !== id) });
}
export function resetModel() {
  set({ model: R.setEmbVersion(R.createModel(state.settings.levels), state.model.embVersion) });
}
export function setProgress(key: string, patch: LessonProgress) {
  set({ progress: { ...state.progress, [key]: { ...state.progress[key], ...patch } } });
}

// ---- opening and reading ------------------------------------------------------------------

function pruneReading(r: Reading): Reading {
  const min = dateKey(new Date(Date.now() - KEEP_DAYS * 86_400_000));
  const records = Object.fromEntries(Object.entries(r.records).filter(([, v]) => v.date >= min));
  return { ...r, records, opens: Object.fromEntries(Object.entries(r.opens).filter(([, o]) => o.key in records)) };
}

const findItem = (id: string) => state.saved[id]?.item ?? state.feed?.items.find((i) => i.id === id);

function applyReading(result: Result): void {
  const applied = applyResult(state.reading, result);
  if (!applied) return;
  set({ reading: applied.state });
  if (result.openedAt > 0) addReading(applied.seconds, result.openedAt);
  const item = findItem(applied.opened.id);
  if (!item) return;
  if (applied.cls === 'full') record(item, 'read');
  else if (applied.bounced) record(item, 'bounce');
}

async function openMeasured(item: FeedItem, url: string, fallbackUrl?: string): Promise<void> {
  const format = formatOf(url, item.kind === 'paper');
  const key = format === 'abstract' ? `${item.id}:abs` : item.id;
  set({ reading: noteOpen(state.reading, url, { key, id: item.id, topic: item.topic, format }) });
  flush(); // the app may be killed while the reader is up
  pauseUsage();
  const result = await openInApp(url, item.title, { measure: true, fallbackUrl });
  resumeUsage();
  if (result) applyReading(state.reading.opens[result.url] ? result : { ...result, url });
}

export const arxivId = (item: FeedItem) => /arxiv\.org\/(?:abs|html|pdf)\/([^?#]+?)(?:\.pdf)?$/i.exec(item.url)?.[1];

/** Open an item. arXiv papers open as full HTML, falling back to the PDF when there is none. */
export async function openItem(item: FeedItem, as: 'full' | 'pdf' | 'abstract' = 'full'): Promise<void> {
  record(item, 'open');
  count('opened', item.topic);
  const id = arxivId(item);
  if (!id) return openMeasured(item, item.url);
  if (as !== 'full') return openMeasured(item, `https://arxiv.org/${as === 'pdf' ? 'pdf' : 'abs'}/${id}`);
  return openMeasured(item, `https://arxiv.org/html/${id}`, `https://arxiv.org/pdf/${id}`);
}

export function clearReading(): void {
  set({ reading: emptyReading() });
  flush();
}

// ---- backup -------------------------------------------------------------------------------
// Every stored key except the data caches, so games and bible.* keys are included.

export interface Backup { app: 'better-scroll'; version: 1; exportedAt: string; data: Record<string, unknown> }

export async function makeBackup(): Promise<Backup> {
  await flushUsage();
  dirty.add('model');
  for (const k of PERSISTED) dirty.add(k);
  flush();
  const data: Record<string, unknown> = {};
  for (const k of await allKeys()) if (!k.startsWith('cache:')) data[k] = await getJSON(k, null);
  return { app: 'better-scroll', version: 1, exportedAt: new Date().toISOString(), data };
}

const isRecord = (x: unknown) => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Returns an error message, or null when the backup is acceptable. */
export function checkBackup(x: unknown): string | null {
  const b = x as Backup;
  if (!isRecord(x) || b.app !== 'better-scroll' || b.version !== 1 || !isRecord(b.data)) return 'That file is not a Better Scroll backup.';
  const d = b.data;
  for (const k of ['settings', 'liked', 'saved', 'hidden', 'seen', 'progress', 'usage', 'reading'])
    if (k in d && !isRecord(d[k])) return `The backup has a damaged "${k}" section.`;
  if ('model' in d && !R.deserialise(d.model)) return 'The backup has a damaged model.';
  const s = d.settings as Partial<Settings> | undefined;
  if (s?.levels && !R.TOPICS.every((t) => ['none', 'some', 'lots'].includes(s.levels![t]))) return 'The backup has damaged topic levels.';
  if (s?.muted && !Array.isArray(s.muted)) return 'The backup has damaged settings.';
  if (d.saved && !Object.values(d.saved as State['saved']).every((v) => v?.item?.id && v.item.title && v.item.url && R.TOPICS.includes(v.item.topic)))
    return 'The backup has damaged saved items.';
  return null;
}

export async function restoreBackup(b: Backup): Promise<void> {
  clearTimeout(timer);
  dirty.clear();
  for (const k of await allKeys()) if (!k.startsWith('cache:')) await remove(k);
  for (const [k, v] of Object.entries(b.data)) if (!k.startsWith('cache:')) await setJSON(k, v);
  freeze();
}
