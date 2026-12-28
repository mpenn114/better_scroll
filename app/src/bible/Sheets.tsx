// Overlays: book/chapter picker, search, bookmarks and reading settings.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Icon } from './icons';
import { loadAll } from './data';
import {
  OT_BOOKS, bookProgress, chapterKey, chapterName, markMatches, parseReference, reference, refKey, search,
  type Book, type Chapter, type Index, type Ref,
} from './model';
import { snippets } from './snippets';

export function Sheet({ title, onClose, onBack, head, children }: {
  title: string; onClose: () => void; onBack?: () => void; head?: ReactNode; children: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    if (!ref.current?.contains(before)) ref.current?.focus();
    return () => before?.focus?.({ preventScroll: true });
  }, []);
  return (
    <div className="bb-sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}>
      <header className="bb-sheet-head">
        {onBack ? <button className="bb-ib" onClick={onBack} aria-label="Back to books"><Icon name="prev" /></button> : <span className="bb-ib" />}
        <h1>{title}</h1>
        <button className="bb-ib" onClick={onClose} aria-label="Close"><Icon name="close" /></button>
      </header>
      {head}
      <div className="bb-sheet-body">{children}</div>
    </div>
  );
}

export function Picker({ books, current, read, book, setBook, onGo, onClose }: {
  books: Book[]; current: Ref; read: Record<string, number>; book: Book | null;
  setBook: (b: Book | null) => void; onGo: (r: Ref) => void; onClose: () => void;
}) {
  const [nt, setNt] = useState(books.findIndex((b) => b.id === current.b) >= OT_BOOKS);
  const list = useRef<HTMLUListElement>(null);
  useEffect(() => {
    if (!book) list.current?.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
  }, [book, nt]);

  if (book) {
    return (
      <Sheet key="chapters" title={book.name} onClose={onClose} onBack={() => setBook(null)}>
        <p className="bb-note">{bookProgress(read, book)} of {book.chapters} chapters read</p>
        <div className="bb-grid">
          {Array.from({ length: book.chapters }, (_, i) => i + 1).map((c) => {
            const done = !!read[chapterKey(book.id, c)];
            return (
              <button key={c} className={done ? 'bb-read' : ''} aria-current={current.b === book.id && current.c === c || undefined}
                aria-label={`Chapter ${c}${done ? ', read' : ''}`} onClick={() => onGo({ b: book.id, c, v: 0 })}>
                {c}
              </button>
            );
          })}
        </div>
      </Sheet>
    );
  }
  return (
    <Sheet key="books" title="Books" onClose={onClose} head={
      <div className="bb-seg" role="group" aria-label="Testament">
        <button aria-pressed={!nt} onClick={() => setNt(false)}>Old Testament</button>
        <button aria-pressed={nt} onClick={() => setNt(true)}>New Testament</button>
      </div>
    }>
      <ul className="bb-list" ref={list}>
        {(nt ? books.slice(OT_BOOKS) : books.slice(0, OT_BOOKS)).map((b) => {
          const n = bookProgress(read, b);
          return (
            <li key={b.id}>
              <button className="bb-book" aria-current={current.b === b.id || undefined}
                onClick={() => (b.chapters === 1 ? onGo({ b: b.id, c: 1, v: 0 }) : setBook(b))}>
                <span>{b.name}</span>
                <small>{n ? `${n} / ${b.chapters}` : b.chapters}</small>
                {n > 0 && <i style={{ width: `${(100 * n) / b.chapters}%` }} />}
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}

const PAGE = 100;

export function Search({ index, t, query, setQuery, onGo, onClose }: {
  index: Index; t: string; query: string; setQuery: (q: string) => void; onGo: (r: Ref) => void; onClose: () => void;
}) {
  const [texts, setTexts] = useState<Record<string, Chapter[]> | null>(null);
  const [done, setDone] = useState(0);
  const [failed, setFailed] = useState(false);
  const [shown, setShown] = useState(PAGE);
  const [settled, setSettled] = useState(query);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    input.current?.focus();
    let live = true;
    loadAll(index, t, (n) => live && setDone(n)).then((x) => live && setTexts(x), () => live && setFailed(true));
    return () => { live = false; };
  }, [index, t]);
  useEffect(() => {
    if (query === settled) return;
    const id = setTimeout(() => { setSettled(query); setShown(PAGE); }, 200);
    return () => clearTimeout(id);
  }, [query, settled]);

  const hits = useMemo(() => (texts ? search(index.books, texts, settled) : []), [index, texts, settled]);
  const jump = parseReference(index.books, settled);
  const short = index.translations.find((x) => x.id === t)?.short;

  return (
    <Sheet title="Search" onClose={onClose} head={
      <form className="bb-search" role="search" onSubmit={(e) => { e.preventDefault(); input.current?.blur(); }}>
        <input ref={input} type="search" enterKeyHint="search" value={query} onChange={(e) => setQuery(e.target.value)}
          placeholder="Words, phrase or reference" aria-label={`Search the ${short}`} />
      </form>
    }>
      {jump && (
        <button className="bb-jump" onClick={() => onGo(jump)}>
          Go to {reference(index.books, jump.b, jump.c, [jump.v])}<Icon name="next" />
        </button>
      )}
      {failed ? <p className="bb-note" role="alert">The text could not be loaded.</p>
        : !texts ? (
          <div className="bb-note" role="status">
            <progress max={index.books.length} value={done} aria-label="Loading the text" />
            <p>Opening all {index.books.length} books…</p>
          </div>
        ) : settled.trim().length < 2 ? <p className="bb-note">Searching the whole {short}.</p>
          : <p className="bb-note" role="status">{hits.length.toLocaleString('en-GB')} {hits.length === 1 ? 'verse' : 'verses'}</p>}
      <ul className="bb-list">
        {hits.slice(0, shown).map((h) => (
          <li key={refKey(h)}>
            <button className="bb-hit" onClick={() => onGo(h)}>
              <b>{reference(index.books, h.b, h.c, [h.v])}</b>
              <span>{markMatches(h.text, settled).map(([s, m], i) => (m ? <mark key={i}>{s}</mark> : s))}</span>
            </button>
          </li>
        ))}
      </ul>
      {hits.length > shown && <button className="bb-wide" onClick={() => setShown(shown + PAGE)}>Show more</button>}
    </Sheet>
  );
}

export interface Mark extends Ref { added: number }

export function Marks({ index, t, ribbon, bookmarks, highlights, onGo, onRemove, onClose }: {
  index: Index; t: string; ribbon: Mark | null; bookmarks: Mark[]; highlights: Mark[];
  onGo: (r: Ref) => void; onRemove: (kind: 'bookmark' | 'highlight', key: string) => void; onClose: () => void;
}) {
  const [texts, setTexts] = useState<Record<string, string>>({});
  useEffect(() => {
    let live = true;
    snippets(t, [...(ribbon ? [ribbon] : []), ...bookmarks, ...highlights]).then((x) => live && setTexts(x), () => {});
    return () => { live = false; };
  }, [t, ribbon, bookmarks, highlights]);

  const row = (m: Mark) => (
    <button className="bb-hit" onClick={() => onGo(m)}>
      <b>{reference(index.books, m.b, m.c, [m.v])}</b>
      <span className="bb-clamp">{texts[refKey(m)]}</span>
    </button>
  );
  const section = (title: string, kind: 'bookmark' | 'highlight', items: Mark[], empty: string) => (
    <section>
      <h2 className="bb-label">{title}</h2>
      {!items.length && <p className="bb-note">{empty}</p>}
      <ul className="bb-list">
        {items.map((m) => (
          <li key={refKey(m)} className="bb-row">
            {row(m)}
            <button className="bb-ib" onClick={() => onRemove(kind, refKey(m))}
              aria-label={`Remove ${kind} ${chapterName(index.books, m.b, m.c)} verse ${m.v}`}><Icon name="close" /></button>
          </li>
        ))}
      </ul>
    </section>
  );
  return (
    <Sheet title="Bookmarks" onClose={onClose}>
      <section className="bb-ribbon-card">
        <h2 className="bb-label"><Icon name="ribbon" filled /> Where I am</h2>
        {ribbon ? row(ribbon) : <p className="bb-note">Tap a verse, then “Ribbon”, to mark your place. It stays put while you browse.</p>}
      </section>
      {section('Saved verses', 'bookmark', bookmarks, 'No bookmarks yet.')}
      {section('Highlights', 'highlight', highlights, 'No highlights yet.')}
    </Sheet>
  );
}
