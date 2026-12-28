// Saved words and their review history: pure functions over one stored object.
import { dateKey } from '../lib/gate';
import { normalise, wordId, type Entry } from './dict';
import { review, type Card, type Grade } from './srs';

export interface Word {
  id: string; // lemma|pos
  word: string; // as it appeared
  lemma: string;
  pos: string;
  gloss: string;
  form: string;
  sentence: string;
  title: string;
  url: string;
  added: number;
  card?: Card;
}
export interface Spanish { words: Record<string, Word>; reviews: Record<string, number> /* local date -> ratings given */ }
export const emptySpanish = (): Spanish => ({ words: {}, reviews: {} });
export const SESSION_WORDS = 15;

export const makeWord = (word: string, e: Entry, from: { sentence?: string; title?: string; url?: string } = {}, now = Date.now()): Word => ({
  id: wordId(e), word, lemma: e.lemma, pos: e.pos, gloss: e.gloss, form: e.form,
  sentence: from.sentence ?? '', title: from.title ?? '', url: from.url ?? '', added: now,
});

/** Saving again refreshes the example but keeps the review history. */
export function addWord(s: Spanish, w: Word): Spanish {
  const old = s.words[w.id];
  return { ...s, words: { ...s.words, [w.id]: old ? { ...w, added: old.added, card: old.card } : w } };
}
export function removeWord(s: Spanish, id: string): Spanish {
  const words = { ...s.words };
  delete words[id];
  return { ...s, words };
}

/** What the reader reports: untrusted in that it came from a web page, so checked field by field. */
export function applySaved(s: Spanish, changes: unknown, now = Date.now()): Spanish {
  if (!Array.isArray(changes)) return s;
  const str = (x: unknown, max: number) => (typeof x === 'string' ? x.slice(0, max) : '');
  for (const c of changes as Record<string, unknown>[]) {
    const id = str(c?.id, 120);
    if (!id || id === '__proto__') continue;
    if (c.removed === true) {
      s = removeWord(s, id);
      continue;
    }
    const word = str(c.word, 60);
    const gloss = str(c.gloss, 500);
    if (!word || !gloss) continue;
    s = addWord(s, {
      id, word, gloss, lemma: str(c.lemma, 60), pos: str(c.pos, 30), form: str(c.form, 80), sentence: str(c.sentence, 500),
      title: str(c.title, 300), url: str(c.url, 2000), added: typeof c.at === 'number' ? c.at : now,
    });
  }
  return s;
}

/** Due by the end of today (local), longest overdue first; new words are due at once. */
export function dueWords(s: Spanish, now = Date.now()): Word[] {
  const d = new Date(now);
  const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime();
  const due = (w: Word) => w.card?.due ?? w.added;
  return Object.values(s.words).filter((w) => due(w) < end).sort((a, b) => due(a) - due(b));
}

export function rate(s: Spanish, id: string, grade: Grade, now = Date.now()): Spanish {
  const w = s.words[id];
  if (!w) return s;
  const day = dateKey(new Date(now));
  return {
    words: { ...s.words, [id]: { ...w, card: review(w.card, grade, now) } },
    reviews: { ...s.reviews, [day]: (s.reviews[day] ?? 0) + 1 },
  };
}

/** The sentence with the word blanked out, or null when it is not in there. */
export function cloze(w: Pick<Word, 'sentence' | 'word'>): [string, string, string] | null {
  const re = new RegExp(`(?<![\\p{L}\\p{M}])${normalise(w.word).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\p{M}])`, 'iu');
  const m = re.exec(w.sentence.normalize('NFC'));
  if (!m) return null;
  const text = w.sentence.normalize('NFC');
  return [text.slice(0, m.index), m[0], text.slice(m.index + m[0].length)];
}
