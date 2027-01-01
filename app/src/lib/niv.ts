// An NIV page read in the in-app reader, reported after Android had killed the app: credit the
// chapter to bible.readLog, as the Bible tab would have done. These are never articles.
import { loadBook, loadIndex } from '../bible/data';
import { DEFAULT_PLACE, chapterKey, loggedToday, parseReference, requiredSeconds, type Book, type ReadEntry } from '../bible/model';
import type { Result } from './open';
import { getJSON, setJSON } from './storage';

export const isNivResult = (r: Result) => /^https:\/\/([a-z]+\.)?biblegateway\.com\//i.test(r.url);

export function parseNivUrl(url: string, books: Book[]): { book: string; chapter: number } | null {
  try {
    const ref = parseReference(books, new URL(url).searchParams.get('search') ?? '');
    return ref && { book: ref.b, chapter: ref.c };
  } catch {
    return null;
  }
}

export async function creditNivResult(result: Result, load = { loadIndex, loadBook }): Promise<boolean> {
  if (!isNivResult(result) || result.status !== 'ok') return false;
  try {
    const found = parseNivUrl(result.url, (await load.loadIndex()).books);
    const at = new Date(result.openedAt);
    if (!found || Number.isNaN(at.getTime())) return false;
    // The NIV is not stored, so the minimum time comes from the bundled translation's length.
    const chapter = (await load.loadBook(DEFAULT_PLACE.t, found.book))[found.chapter - 1];
    if (!chapter || !(result.activeSeconds >= requiredSeconds(chapter))) return false;
    const log = await getJSON<ReadEntry[]>('bible.readLog', []);
    if (loggedToday(log, found.book, found.chapter, at)) return false;
    const entry = { ...found, at: at.toISOString(), seconds: Math.round(result.activeSeconds) };
    await setJSON('bible.readLog', [...log, entry]);
    await setJSON('bible.finished', chapterKey(found.book, found.chapter)); // the Bible tab moves on from it
    window.dispatchEvent(new CustomEvent('bible:chapter-read', { detail: entry }));
    return true;
  } catch {
    return false;
  }
}
