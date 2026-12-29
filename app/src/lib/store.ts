// All user state, held in memory and written through to storage.
import { useSyncExternalStore } from 'react';
import { loadLocal, loadRemote, newer, type DataMap } from './data';
import * as R from './recommender';
import { toast } from '../components/toast';
import { allKeys, freeze, getJSON, remove, setJSON } from './storage';
import { DEFAULT_DATA_URL } from '../config';
import { dateKey, isLocked, readingDay, type ReadEntry } from './gate';
import { creditNivResult, isNivResult } from './niv';
import { openInApp, takePending, type Result } from './open';
import type { Entry } from '../spanish/dict';
import type { Star } from '../scores/model';
import type { Grade } from '../spanish/srs';
import * as W from '../spanish/words';
import { applyResult, emptyReading, formatOf, noteOpen, type Reading } from './reading';
import { addReading, count, flushUsage, KEEP_DAYS, pauseUsage, resumeUsage } from './usage';
import type { FeedItem } from './types';

export type Theme = 'system' | 'light' | 'dark';
export interface Settings { onboarded: boolean; levels: R.Levels; theme: Theme; muted: { id: string; name: string }[]; dataUrl: string; gate: boolean; stars: Star[] }
export interface Saved { item: FeedItem; t: number }
export interface LessonProgress { done?: boolean; scroll?: number; quiz?: Record<number, number> }

export interface State {
  ready: boolean;
  settings: Settings;
  model: R.Model;
  liked: Record<string, number>;
  saved: Record<string, Saved>;
  hidden: Record<string, number>; // downvoted items: never shown again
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
  spanish: W.Spanish; // saved words and their reviews
}

const defaults = (): Settings => ({ onboarded: false, levels: R.DEFAULT_LEVELS, theme: 'system', muted: [], dataUrl: DEFAULT_DATA_URL, gate: true, stars: [] });

let state: State = {
  ready: false, settings: defaults(), model: R.createModel(), liked: {}, saved: {}, hidden: {}, seen: {},
  progress: {}, lastLesson: '', feed: null, games: null, courses: null, loading: true, offline: false, locked: true, reading: emptyReading(),
  spanish: W.emptySpanish(),
};
const listeners = new Set<() => void>();
const PERSISTED = ['settings', 'liked', 'saved', 'hidden', 'seen', 'progress', 'lastLesson', 'reading', 'spanish'] as const;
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

const SEEN_DAYS = 45;
const prune = (r: Record<string, number>, days = SEEN_DAYS) =>
  Object.fromEntries(Object.entries(r).filter(([, t]) => Date.now() - t < days * 86_400_000));

export async function init(): Promise<void> {
  const [settings, saved, liked, hidden, seen, progress, lastLesson, rawModel] = await Promise.all([
    getJSON<Partial<Settings>>('settings', {}), getJSON<State['saved']>('saved', {}), getJSON<State['liked']>('liked', {}),
    getJSON<State['hidden']>('hidden', {}), getJSON<State['seen']>('seen', {}), getJSON<State['progress']>('progress', {}),
    getJSON('lastLesson', ''), getJSON<unknown>('model', null),
  ]);
  const reading = { ...emptyReading(), ...(await getJSON<Partial<Reading>>('reading', {})) };
  const s = { ...defaults(), ...settings, levels: R.fillLevels(settings.levels) };
  if (!Array.isArray(s.stars)) s.stars = [];
  const spanish = { ...W.emptySpanish(), ...(await getJSON<Partial<W.Spanish>>('spanish', {})) };
  const stored = R.deserialise(rawModel);
  const model = stored ? R.forget(stored) : R.createModel(s.levels);
  set({ settings: s, saved, liked, hidden: prune(hidden, KEEP_DAYS), seen: prune(seen), progress, lastLesson, model, reading: pruneReading(reading), spanish });
  // Before the gate: a chapter read on the NIV page just before the app was killed still counts.
  const pending = await takePending();
  for (const result of pending) if (isNivResult(result)) await creditNivResult(result);
  for (const result of pending) if (!isNivResult(result)) applyWords(result);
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
  if (state.hidden[item.id]) undoDownvote(item); // liking a downvoted item takes the downvote back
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
// What Undo needs beyond the model's own record, kept for this run of the app only.
const undoable = new Map<string, { before: R.Model; after: R.Model; liked?: number }>();

export function downvote(item: FeedItem) {
  if (state.hidden[item.id]) return;
  const before = state.model;
  const model = R.downvote(before, item);
  undoable.set(item.id, { before, after: model, liked: state.liked[item.id] });
  // A like is withdrawn on screen; the downvote far outweighs what it taught.
  const liked = { ...state.liked };
  delete liked[item.id];
  count('downvoted', item.topic);
  set({ model, liked, hidden: { ...state.hidden, [item.id]: Date.now() } });
}
export function undoDownvote(item: FeedItem) {
  const at = state.hidden[item.id];
  if (!at) return;
  const u = undoable.get(item.id);
  undoable.delete(item.id);
  const hidden = { ...state.hidden };
  delete hidden[item.id];
  count('downvoted', item.topic, -1, at);
  set({
    // Untouched since the downvote: put the old model back exactly. Otherwise subtract the downvote.
    model: u && u.after === state.model ? u.before : R.undoDownvote(state.model, item),
    liked: u?.liked ? { ...state.liked, [item.id]: u.liked } : state.liked,
    hidden,
  });
}
export function markSeen(item: FeedItem) {
  if (state.seen[item.id]) return;
  count('seen', item.topic);
  // Football papers stay in the feed for 180 days, far longer than `seen` is kept: date the mark ahead.
  const ahead = R.isFootballPaper(item) ? (200 - SEEN_DAYS) * 86_400_000 : 0;
  set({ seen: { ...state.seen, [item.id]: Date.now() + ahead } });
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
  undoable.clear();
  set({ model: R.setEmbVersion(R.createModel(state.settings.levels), state.model.embVersion) });
}
export function setProgress(key: string, patch: LessonProgress) {
  set({ progress: { ...state.progress, [key]: { ...state.progress[key], ...patch } } });
}

// ---- Spanish words ------------------------------------------------------------------------

export function toggleWord(word: string, entry: Entry): void {
  const w = W.makeWord(word, entry);
  set({ spanish: state.spanish.words[w.id] ? W.removeWord(state.spanish, w.id) : W.addWord(state.spanish, w) });
}
export function removeSavedWord(id: string): void {
  set({ spanish: W.removeWord(state.spanish, id) });
}
export function rateWord(id: string, grade: Grade): void {
  set({ spanish: W.rate(state.spanish, id, grade) });
}
/** Words saved or removed in the reader. Safe to apply twice. */
function applyWords(result: Result): void {
  const spanish = W.applySaved(state.spanish, result.savedWords);
  if (spanish === state.spanish) return;
  set({ spanish });
  flush();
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
  // Downvoted from the reader's menu: however far it was read, that is not a point in its favour.
  if (result.downvote) {
    downvote(item);
    return toast('Downvoted. You’ll see fewer like this.');
  }
  if (applied.cls === 'full') record(item, 'read');
  else if (applied.bounced) record(item, 'bounce');
}

async function openMeasured(item: FeedItem, url: string, fallbackUrl?: string): Promise<void> {
  const format = formatOf(url, item.kind === 'paper');
  const key = format === 'abstract' ? `${item.id}:abs` : item.id;
  set({ reading: noteOpen(state.reading, url, { key, id: item.id, topic: item.topic, format }) });
  flush(); // the app may be killed while the reader is up
  pauseUsage();
  const result = await openInApp(url, item.title, {
    measure: true, fallbackUrl, downvote: !state.hidden[item.id],
    ...(item.lang === 'es' && { spanish: true, savedWordIds: Object.keys(state.spanish.words) }),
  });
  resumeUsage();
  if (result) applyWords(result);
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
  for (const k of ['settings', 'liked', 'saved', 'hidden', 'seen', 'progress', 'usage', 'reading', 'spanish'])
    if (k in d && !isRecord(d[k])) return `The backup has a damaged "${k}" section.`;
  if ('model' in d && !R.deserialise(d.model)) return 'The backup has a damaged model.';
  const s = d.settings as Partial<Settings> | undefined;
  // Spanish arrived later, so a backup may not mention it.
  if (s?.levels && !R.TOPICS.every((t) => ['none', 'some', 'lots'].includes(s.levels![t]) || (t === 'spanish' && s.levels![t] === undefined))) return 'The backup has damaged topic levels.';
  const words = (d.spanish as Partial<W.Spanish> | undefined)?.words;
  if (words && !Object.values(words).every((w) => w?.id && w.lemma !== undefined && w.gloss)) return 'The backup has damaged saved words.';
  if ((s?.muted && !Array.isArray(s.muted)) || (s?.stars && !(Array.isArray(s.stars) && s.stars.every((x) => typeof x?.id === 'string')))) return 'The backup has damaged settings.';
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
