// What was actually read, from the reader's scroll depth and active time.
import { dateKey } from './gate';
import type { Result } from './open';
import type { Topic } from './types';

export const FULL_DEPTH = 0.9;
export const PARTLY_DEPTH = 0.25;
export const FAST_WPM = 450; // faster than this is skimming
export const MIN_WORDS = 120; // less is a paywall, consent page or stub
export const PDF_SECONDS_PER_PAGE = 60;
export const BOUNCE_SECONDS = 10;
export const MIN_N_FOR_RATE = 5;

export type ReadClass = 'full' | 'skimmed' | 'partly' | 'bounced' | 'unmeasured';
export type Format = 'article' | 'paper' | 'abstract';

export interface ReadRecord {
  format: Format;
  topic: Topic;
  date: string; // local date first opened
  maxDepth: number;
  activeSeconds: number;
  words: number;
  pages: number;
  measured: boolean;
}
export interface Opened { key: string; id: string; topic: Topic; format: Format }
export interface Reading {
  records: Record<string, ReadRecord>;
  opens: Record<string, Opened>; // url -> what was opened, to attribute late results
  done: string[]; // results already counted
}
export const emptyReading = (): Reading => ({ records: {}, opens: {}, done: [] });

export function formatOf(url: string, isPaper: boolean): Format {
  if (/arxiv\.org\/abs\//i.test(url)) return 'abstract';
  return isPaper || /arxiv\.org\/(html|pdf)\//i.test(url) ? 'paper' : 'article';
}

export function classify(r: Pick<ReadRecord, 'measured' | 'maxDepth' | 'activeSeconds' | 'words' | 'pages'>): ReadClass {
  const pdf = r.words === 0 && r.pages > 0;
  if (!r.measured || (!pdf && r.words < MIN_WORDS)) return 'unmeasured';
  if (r.maxDepth >= FULL_DEPTH) {
    const needed = pdf ? r.pages * PDF_SECONDS_PER_PAGE : (r.words / FAST_WPM) * 60;
    return r.activeSeconds >= needed ? 'full' : 'skimmed';
  }
  return r.maxDepth >= PARTLY_DEPTH ? 'partly' : 'bounced';
}

/** Opened and not bounced off; unmeasurable pages count. An abstract page (`id:abs`) does not. */
export function isRead(state: Reading, id: string): boolean {
  const r = state.records[id];
  return !!r && classify(r) !== 'bounced';
}

/** Note that something was opened (counted once however often it is re-opened). */
export function noteOpen(state: Reading, url: string, opened: Opened, now = Date.now()): Reading {
  const old = state.records[opened.key];
  const record: ReadRecord = old ?? {
    format: opened.format, topic: opened.topic, date: dateKey(new Date(now)),
    maxDepth: 0, activeSeconds: 0, words: 0, pages: 0, measured: false,
  };
  return { ...state, records: { ...state.records, [opened.key]: record }, opens: { ...state.opens, [url]: opened } };
}

const clamp = (x: unknown, hi: number) => (typeof x === 'number' && x > 0 ? Math.min(x, hi) : 0);

/** Merge one result: deepest scroll, summed time. Null if unknown or already counted. */
export function applyResult(state: Reading, result: Result) {
  const opened = state.opens[result.url];
  const stamp = `${result.url}|${result.openedAt}`;
  const old = opened && state.records[opened.key];
  if (!old || state.done.includes(stamp)) return null;
  const ok = result.status === 'ok';
  const seconds = clamp(result.activeSeconds, 4 * 3600);
  const record: ReadRecord = ok
    ? {
        ...old,
        measured: true,
        maxDepth: Math.max(old.maxDepth, clamp(result.maxDepth, 1)),
        activeSeconds: old.activeSeconds + seconds,
        words: Math.max(old.words, clamp(result.words, 1e6)),
        pages: Math.max(old.pages, clamp(result.pages, 1e4)),
      }
    : old;
  return {
    state: { ...state, records: { ...state.records, [opened.key]: record }, done: [...state.done.slice(-199), stamp] },
    opened,
    seconds,
    cls: classify(record),
    bounced: ok && classify(record) === 'bounced' && seconds <= BOUNCE_SECONDS,
  };
}

export const wordsRead = (r: ReadRecord) =>
  r.measured && r.words >= MIN_WORDS ? Math.round(Math.min(r.words * r.maxDepth, (r.activeSeconds / 60) * FAST_WPM)) : 0;

/** Figures for records first opened on one of `dates`. */
export function summariseReading(state: Reading, dates: Set<string>) {
  const zero = () => ({ full: 0, skimmed: 0, partly: 0, bounced: 0, unmeasured: 0 });
  const classes = zero(); // articles and papers
  const full = { article: 0, paper: 0, abstract: 0 };
  const topics: Partial<Record<Topic, { full: number; n: number }>> = {};
  let abstractsOpened = 0;
  let words = 0;
  for (const r of Object.values(state.records)) {
    if (!dates.has(r.date)) continue;
    const c = classify(r);
    words += wordsRead(r);
    if (c === 'full') full[r.format]++;
    if (r.format === 'abstract') {
      abstractsOpened++;
      continue;
    }
    classes[c]++;
    if (c === 'unmeasured') continue;
    const t = (topics[r.topic] ??= { full: 0, n: 0 });
    t.n++;
    if (c === 'full') t.full++;
  }
  const opened = Object.values(classes).reduce((a, b) => a + b, 0);
  return { classes, full, topics, opened, measured: opened - classes.unmeasured, abstractsOpened, words };
}
