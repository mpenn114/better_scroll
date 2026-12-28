import { loadBook } from './data';
import { refKey, versesOf, type Ref } from './model';

export async function snippets(t: string, refs: Ref[]): Promise<Record<string, string>> {
  const out: Record<string, string> = {};
  await Promise.all(refs.map(async (r) => {
    const chapter = (await loadBook(t, r.b))[r.c - 1];
    if (chapter) out[refKey(r)] = versesOf(chapter).find((v) => v.v === r.v)?.text ?? '';
  }));
  return out;
}
