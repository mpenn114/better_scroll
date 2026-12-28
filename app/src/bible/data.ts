// Lazy, cached loading of the bundled text (public/bible/).
import type { Chapter, Index } from './model';

const cache = new Map<string, Promise<unknown>>();

/** Tells the shell the text is unavailable, so a reading lock cannot trap the user. */
export const reportFailure = () => window.dispatchEvent(new CustomEvent('bible:load-failed'));

function load<T>(path: string): Promise<T> {
  let p = cache.get(path);
  if (!p) {
    p = fetch(`./bible/${path}`).then((r) => {
      if (!r.ok) throw new Error(`${r.status} for ${path}`);
      return r.json();
    });
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return p as Promise<T>;
}

export const loadIndex = () => load<Index>('index.json');
export const loadBook = (t: string, b: string) => load<Chapter[]>(`${t}/${b}.json`);

export async function loadAll(index: Index, t: string, onProgress: (done: number) => void) {
  const out: Record<string, Chapter[]> = {};
  let done = 0;
  const queue = [...index.books];
  const worker = async () => {
    for (let book = queue.shift(); book; book = queue.shift()) {
      out[book.id] = await loadBook(t, book.id);
      onProgress(++done);
    }
  };
  await Promise.all(Array.from({ length: 6 }, worker));
  return out;
}
