// The bundled Spanish to English dictionary (public/dict/es). Keep the normalising, shard names and
// clitic fallback in step with the reader's SpanishWords.java.

export interface Entry { lemma: string; pos: string; gloss: string; form: string }
type Shard = Record<string, [string, string, string, string][]>;

export const normalise = (word: string) =>
  word.normalize('NFC').toLocaleLowerCase('es').replace(/’/g, "'").replace(/[‐‑]/g, '-').replace(/^[^\p{L}]+|[^\p{L}\p{M}]+$/gu, '');

export function shardName(key: string): string {
  const s = key.normalize('NFD').replace(/\p{M}/gu, '');
  if (!/^[a-z]/.test(s)) return '__';
  return s[0] + (/^[a-z]$/.test(s[1] ?? '') ? s[1] : '_');
}

/** Removes acute accents only: ñ and ü are letters in their own right. */
export const unaccent = (s: string) => s.normalize('NFD').replace(/\u0301/g, '').normalize('NFC');

const CLITICS = ['nos', 'los', 'las', 'les', 'me', 'te', 'se', 'lo', 'la', 'le', 'os'];

/** Verb forms that may be left after taking one or two attached pronouns off, likeliest first. */
export function withoutClitics(key: string): string[] {
  const out = new Set<string>();
  const strip = (s: string, depth: number) => {
    for (const c of CLITICS) {
      if (!s.endsWith(c) || s.length - c.length < 2) continue;
      const stem = s.slice(0, -c.length);
      out.add(stem);
      out.add(unaccent(stem));
      if (c === 'nos' && stem.endsWith('mo')) out.add(`${unaccent(stem)}s`); // vámonos
      if (depth > 1) strip(stem, depth - 1);
    }
  };
  strip(key, 2);
  return [...out];
}

export type Loader = (shard: string) => Promise<Shard>;

const cache = new Map<string, Promise<Shard>>();
const fetchShard: Loader = (name) => {
  let p = cache.get(name);
  if (!p) {
    p = fetch(`./dict/es/${name}.json`).then((r) => (r.ok ? (r.json() as Promise<Shard>) : {})).catch(() => ({}));
    cache.set(name, p);
  }
  return p;
};

/** Empty when the word, and every fallback for it, is missing. */
export async function lookup(word: string, load: Loader = fetchShard): Promise<Entry[]> {
  const get = async (key: string): Promise<Entry[]> => {
    if (!key) return [];
    const shard = await load(shardName(key));
    const list = Object.hasOwn(shard, key) ? shard[key] : [];
    return list.slice(0, 4).map(([lemma, pos, gloss, form]) => ({ lemma, pos, gloss, form: form ?? '' }));
  };
  const key = normalise(word);
  let found = await get(key);
  if (found.length) return found;
  for (const stem of withoutClitics(key)) {
    const verbs = (await get(stem)).filter((e) => e.pos.startsWith('v'));
    if (verbs.length) return verbs;
  }
  if (key.includes('-'))
    for (const part of key.split('-')) {
      found = await get(part);
      if (found.length) return found;
    }
  return [];
}

export const wordId = (e: Pick<Entry, 'lemma' | 'pos'>) => `${normalise(e.lemma)}|${e.pos}`;
