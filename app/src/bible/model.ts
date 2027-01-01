// Pure logic for the Bible tab: references, navigation, verse text, search, marks and reading time.

export interface Book { id: string; name: string; chapters: number }
export interface Translation { id: string; name: string; short: string }
export interface Index { books: Book[]; translations: Translation[] }

/** A verse starting here, or a bare string continuing the previous one. */
export type Segment = [number, string] | string;
export type Block = [string, ...Segment[]];
export type Chapter = Block[];

export interface Ref { b: string; c: number; v: number } // v = 0 means the top of the chapter
export interface Place extends Ref { t: string } // translation id
export interface Verse { v: number; text: string }
/** One entry of the append-only `bible.readLog`. */
export interface ReadEntry { book: string; chapter: number; at: string; seconds: number }

export const HEADINGS = new Set(['s', 's2', 'ms', 'sp', 'qa']);
export const OT_BOOKS = 39;
export const DEFAULT_PLACE: Place = { t: 'bsb', b: 'JHN', c: 1, v: 0 };

export const WORDS_PER_MINUTE = 500;
export const MIN_READ_SECONDS = 15;
export const MAX_READ_SECONDS = 120;
/** Reading stops counting this long after the last touch or scroll. */
export const IDLE_MS = 90_000;
/** A reading day runs from 6am to 6am, local time. */
export const DAY_STARTS_AT = 6;

export const refKey = (r: Ref) => `${r.b}.${r.c}.${r.v}`;
export const chapterKey = (b: string, c: number) => `${b}.${c}`;

export function readingDay(at: Date): string {
  const d = new Date(at.getFullYear(), at.getMonth(), at.getDate() - (at.getHours() < DAY_STARTS_AT ? 1 : 0));
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
}

/** Least active time before a chapter can count as read. */
export function requiredSeconds(chapter: Chapter): number {
  const words = versesOf(chapter).reduce((n, v) => n + v.text.split(/\s+/).filter(Boolean).length, 0);
  return Math.min(MAX_READ_SECONDS, Math.max(MIN_READ_SECONDS, Math.ceil((words * 60) / WORDS_PER_MINUTE)));
}

export function loggedToday(log: ReadEntry[], b: string, c: number, now: Date): boolean {
  const day = readingDay(now);
  return log.some((e) => e.book === b && e.chapter === c && readingDay(new Date(e.at)) === day);
}

/** Previous (-1) or next (+1) chapter, crossing book boundaries; null at either end. */
export function step(books: Book[], b: string, c: number, dir: 1 | -1): { b: string; c: number } | null {
  const i = books.findIndex((x) => x.id === b);
  if (i < 0) return null;
  const n = c + dir;
  if (n >= 1 && n <= books[i].chapters) return { b, c: n };
  const other = books[i + dir];
  return other ? { b: other.id, c: dir === 1 ? 1 : other.chapters } : null;
}

/** The top of the following chapter, if the one at `place` is `finished`; else null. */
export function advance(books: Book[], place: Place, finished: string): Place | null {
  const next = finished === chapterKey(place.b, place.c) ? step(books, place.b, place.c, 1) : null;
  return next && { t: place.t, ...next, v: 0 };
}

/** Force a stored place back into range. */
export function validPlace(index: Index, p: Place): Place {
  const t = index.translations.some((x) => x.id === p.t) ? p.t : index.translations[0].id;
  const book = index.books.find((x) => x.id === p.b);
  if (!book) return { ...DEFAULT_PLACE, t };
  const c = Math.min(Math.max(1, Math.floor(p.c) || 1), book.chapters);
  return { t, b: book.id, c, v: Math.max(0, p.v || 0) };
}

export function versesOf(ch: Chapter): Verse[] {
  const out: Verse[] = [];
  for (const [type, ...segs] of ch) {
    if (HEADINGS.has(type)) continue;
    for (const s of segs) {
      if (typeof s !== 'string') out.push({ v: s[0], text: s[1] });
      else if (out.length) out[out.length - 1].text += ` ${s}`;
    }
  }
  for (const v of out) v.text = v.text.trim();
  return out;
}

export const bookName = (books: Book[], b: string) => books.find((x) => x.id === b)?.name ?? b;

/** "Psalm 23" rather than "Psalms 23". */
export function chapterName(books: Book[], b: string, c: number): string {
  return `${b === 'PSA' ? 'Psalm' : bookName(books, b)} ${c}`;
}

/** "John 3:16–18, 21" */
export function reference(books: Book[], b: string, c: number, verses: number[]): string {
  const vs = [...new Set(verses)].filter((v) => v > 0).sort((a, z) => a - z);
  if (!vs.length) return chapterName(books, b, c);
  const runs: [number, number][] = [];
  for (const v of vs) {
    const last = runs[runs.length - 1];
    if (last && v === last[1] + 1) last[1] = v;
    else runs.push([v, v]);
  }
  return `${chapterName(books, b, c)}:${runs.map(([a, z]) => (a === z ? a : `${a}–${z}`)).join(', ')}`;
}

export function quote(books: Book[], b: string, c: number, chapter: Chapter, selected: number[], short: string): string {
  const text = versesOf(chapter).filter((v) => selected.includes(v.v)).map((v) => v.text).join(' ');
  return `${text}\n— ${reference(books, b, c, selected)} (${short})`;
}

export function nivUrl(books: Book[], b: string, c: number): string {
  const q = encodeURIComponent(`${bookName(books, b)} ${c}`).replace(/%20/g, '+');
  return `https://www.biblegateway.com/passage/?search=${q}&version=NIVUK`;
}

const fold = (s: string) => s.toLowerCase().replace(/[’‘]/g, "'").replace(/[“”]/g, '"').replace(/\s+/g, ' ').trim();

/** Recognise a typed reference such as "jn 3 16", "1 cor 13" or "Psalm 119:105". */
export function parseReference(books: Book[], input: string): Ref | null {
  const m = fold(input).match(/^([1-3]?\s*[a-z][a-z ]*?)\.?\s*(?:(\d+)(?:\s*[:. ]\s*(\d+))?)?$/);
  if (!m || m[1].length < 2) return null;
  const squash = (s: string) => s.toLowerCase().replace(/ /g, '');
  const name = squash(m[1]);
  const alias: Record<string, string> = { jn: 'JHN', mt: 'MAT', mk: 'MRK', lk: 'LUK', ps: 'PSA', psalm: 'PSA', songofsolomon: 'SNG' };
  const book =
    books.find((x) => x.id === alias[name]) ??
    books.find((x) => squash(x.name) === name) ??
    (name.length >= 3 ? books.find((x) => squash(x.name).startsWith(name)) : undefined);
  if (!book) return null;
  let c = m[2] ? Number(m[2]) : 1;
  let v = m[3] ? Number(m[3]) : 0;
  if (book.chapters === 1 && m[2] && !m[3] && c > 1) [c, v] = [1, c];
  return c >= 1 && c <= book.chapters ? { b: book.id, c, v } : null;
}

export interface Hit extends Ref { text: string }

/** Verses containing every word of the query; exact-phrase matches come first, else canonical order. */
export function search(books: Book[], texts: Record<string, Chapter[]>, query: string): Hit[] {
  const q = fold(query);
  if (q.length < 2) return [];
  const words = q.split(' ');
  const phrase: Hit[] = [];
  const rest: Hit[] = [];
  for (const { id } of books) {
    texts[id]?.forEach((ch, i) => {
      for (const { v, text } of versesOf(ch)) {
        const f = fold(text);
        if (!words.every((w) => f.includes(w))) continue;
        (f.includes(q) ? phrase : rest).push({ b: id, c: i + 1, v, text });
      }
    });
  }
  return phrase.concat(rest);
}

/** Split text for display, flagging the parts that match a query word. */
export function markMatches(text: string, query: string): [string, boolean][] {
  const words = fold(query).split(' ').filter(Boolean)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/'/g, "['’‘]").replace(/"/g, '["“”]'));
  if (!words.length) return [[text, false]];
  return text.split(new RegExp(`(${words.join('|')})`, 'gi')).map((s, i): [string, boolean] => [s, i % 2 === 1]).filter(([s]) => s);
}

export function bookProgress(read: Record<string, number>, book: Book): number {
  let n = 0;
  for (let c = 1; c <= book.chapters; c++) if (read[chapterKey(book.id, c)]) n++;
  return n;
}

/** +1 for next chapter, -1 for previous, 0 if the gesture was not a clear horizontal swipe. */
export function swipeDirection(dx: number, dy: number, ms: number): 1 | -1 | 0 {
  if (ms > 700 || Math.abs(dx) < 70 || Math.abs(dx) < Math.abs(dy) * 1.8) return 0;
  return dx < 0 ? 1 : -1;
}

/** Fonts settling can shift a restored line by a few pixels. */
const TOLERANCE = 10;

/** Verse at the top of the viewport, from each verse start's offset (px) below the top edge. */
export function topVerse(starts: { v: number; y: number }[], near: number): number {
  let above = 0;
  for (const { v, y } of starts) {
    if (y >= -TOLERANCE) return y <= near || !above ? v : above;
    above = v;
  }
  return above;
}

export interface ReadingPrefs { size: number; numbers: boolean; v?: number }
export const DEFAULT_PREFS: ReadingPrefs = { size: 17, numbers: true, v: 2 };

/** 19px was the old default, mostly saved without being chosen: move it once. */
export function migratePrefs(p: ReadingPrefs): ReadingPrefs {
  return p.v ? p : { ...p, size: p.size === 19 ? DEFAULT_PREFS.size : p.size, v: DEFAULT_PREFS.v };
}
