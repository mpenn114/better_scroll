// Feed, games and courses: network, then cached copy, then the seed bundled with the app.
import { FETCH_TIMEOUT_MS } from '../config';
import { getJSON, setJSON } from './storage';
import { TOPICS } from './recommender';
import type { Courses, Feed, FeedItem, Games } from './types';

export interface DataMap { feed: Feed; games: Games; courses: Courses }
export type Name = keyof DataMap;

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const str = (x: unknown): x is string => typeof x === 'string';

function cleanItem(x: unknown): FeedItem | null {
  if (!isObj(x) || !str(x.id) || !str(x.url) || !str(x.title) || !str(x.source) || !str(x.publishedAt)) return null;
  if (!TOPICS.includes(x.topic as never) || !/^https?:\/\//i.test(x.url)) return null;
  const item = x as unknown as FeedItem;
  return {
    ...item,
    summary: str(x.summary) ? x.summary : '',
    sourceName: str(x.sourceName) ? x.sourceName : x.source,
    kind: ['news', 'paper', 'blog', 'discussion'].includes(x.kind as string) ? item.kind : 'news',
    buzz: typeof x.buzz === 'number' && Number.isFinite(x.buzz) ? Math.min(1, Math.max(0, x.buzz)) : 0,
    authors: Array.isArray(x.authors) ? x.authors.filter(str) : undefined,
    image: str(x.image) && /^https?:\/\//i.test(x.image) ? x.image : undefined,
    alsoIn: Array.isArray(x.alsoIn) ? item.alsoIn!.filter((a) => isObj(a) && str(a.url) && str(a.sourceName)) : undefined,
    emb: str(x.emb) ? x.emb : undefined,
  };
}

/** Validate shape; returns a cleaned value or null. */
export function validate<N extends Name>(name: N, x: unknown): DataMap[N] | null {
  if (!isObj(x) || x.version !== 1) return null;
  if (name === 'feed') {
    if (!str(x.generatedAt) || !Array.isArray(x.items)) return null;
    const items = x.items.map(cleanItem).filter((i): i is FeedItem => i !== null);
    if (!items.length) return null;
    return { ...x, embVersion: String(x.embVersion ?? ''), items } as unknown as DataMap[N];
  }
  if (name === 'games') {
    if (!str(x.generatedAt) || !Array.isArray(x.days)) return null;
    // Tolerate unknown or missing games, so older apps and newer data files (and vice versa) work.
    const days = x.days.filter((d): d is Record<string, unknown> => isObj(d) && str(d.date))
      .map((d) => Object.fromEntries(Object.entries(d).filter(([k, v]) => k === 'date' || isObj(v))));
    return days.length ? ({ ...x, days } as unknown as DataMap[N]) : null;
  }
  const ok = Array.isArray(x.courses) && x.courses.every((c) => isObj(c) && str(c.id) && str(c.title) &&
    Array.isArray(c.prerequisites) && Array.isArray(c.references) && Array.isArray(c.lessons) &&
    c.lessons.every((l) => isObj(l) && str(l.id) && str(l.title) && Array.isArray(l.blocks) && Array.isArray(l.cards)));
  return ok ? (x as unknown as DataMap[N]) : null;
}

/** Newer generatedAt wins; courses carry none, so the earlier argument wins. */
export function newer<T extends object>(a: T | null, b: T | null): T | null {
  if (!a || !b) return a ?? b;
  const t = (x: T) => Date.parse((x as { generatedAt?: string }).generatedAt ?? '') || 0;
  return t(b) > t(a) ? b : a;
}

async function fetchJson(url: string): Promise<unknown> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctl.signal, cache: 'no-cache' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

export async function loadLocal<N extends Name>(name: N): Promise<DataMap[N] | null> {
  const cached = validate(name, await getJSON<unknown>(`cache:${name}`, null));
  const seed = validate(name, await fetchJson(`./seed/${name}.json`).catch(() => null));
  return newer(cached, seed);
}

/** Null means the network or the data was bad; keep what you have. */
export async function loadRemote<N extends Name>(name: N, base: string): Promise<DataMap[N] | null> {
  try {
    const data = validate(name, await fetchJson(`${base.replace(/\/?$/, '/')}${name}.json`));
    if (data) await setJSON(`cache:${name}`, data).catch(() => {});
    return data;
  } catch {
    return null;
  }
}
