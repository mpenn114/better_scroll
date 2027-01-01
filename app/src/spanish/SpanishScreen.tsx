import { useState, type FormEvent } from 'react';
import { CloseIcon } from '../components/icons';
import { Page } from '../components/ui';
import { ItemCard } from '../feed/cards';
import { useBack } from '../lib/back';
import { openInApp } from '../lib/open';
import { isRead } from '../lib/reading';
import { rateWord, removeSavedWord, useStore } from '../lib/store';
import { normalise } from './dict';
import type { Grade } from './srs';
import { cloze, dueWords, SESSION_WORDS, type Word } from './words';
import { WordPanel } from './WordPanel';
import './spanish.css';

const GRADES: [Grade, string][] = [[1, 'Again'], [2, 'Hard'], [3, 'Good'], [4, 'Easy']];

export function SpanishScreen({ active, onBack }: { active: boolean; onBack: () => void }) {
  const { spanish, feed, liked, saved, hidden, model, reading } = useStore();
  const [queue, setQueue] = useState<string[] | null>(null);
  const [query, setQuery] = useState('');
  const [looking, setLooking] = useState('');
  useBack(active && queue !== null, () => setQueue(null));

  const due = dueWords(spanish);
  const words = Object.values(spanish.words).sort((a, b) => b.added - a.added);
  const articles = (feed?.items ?? [])
    .filter((i) => i.topic === 'spanish' && !hidden[i.id] && !(i.about && model.levels[i.about] === 'none'))
    .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
    .slice(0, 6);

  const search = (e: FormEvent) => {
    e.preventDefault();
    const w = normalise(query.trim());
    if (w) setLooking(w);
  };

  return (
    <Page label="Learn" onBack={queue ? () => setQueue(null) : onBack}>
      <div className="es">
        <h1>Español</h1>
        {queue ? (
          <Review queue={queue} setQueue={setQueue} />
        ) : (
          <>
            <section className="es-due">
              <p><b>{due.length}</b> word{due.length === 1 ? '' : 's'} due today</p>
              {due.length > 0 && (
                <button className="btn primary" onClick={() => setQueue(due.slice(0, SESSION_WORDS).map((w) => w.id))}>
                  Review {Math.min(due.length, SESSION_WORDS)}
                </button>
              )}
            </section>

            <form className="es-look" onSubmit={search}>
              <label className="field">Look up a word
                <input value={query} onChange={(e) => setQuery(e.target.value)} lang="es" autoCapitalize="none" spellCheck={false} />
              </label>
              <button className="btn">Look up</button>
            </form>

            <h3 className="sect">Latest articles</h3>
            {articles.length ? (
              <>
                <p className="note">Tap any word in an article to translate it.</p>
                {articles.map((item) => (
                  <ItemCard key={item.id} item={item} variant="compact" liked={!!liked[item.id]} saved={!!saved[item.id]} read={isRead(reading, item.id)} />
                ))}
              </>
            ) : <p className="note">None in this edition yet.</p>}

            <h3 className="sect">Your words</h3>
            {words.length ? (
              <ul className="es-words">
                {words.map((w) => (
                  <li key={w.id}>
                    <span>
                      <strong lang="es">{w.lemma}</strong> <small>{w.pos}</small>
                      <span>{w.gloss}</span>
                      {w.url && <button className="link-btn" onClick={() => void openInApp(w.url, w.title)}>{w.title || 'Source'}</button>}
                    </span>
                    <button className="icon-btn" aria-label={`Delete ${w.lemma}`} onClick={() => removeSavedWord(w.id)}><CloseIcon /></button>
                  </li>
                ))}
              </ul>
            ) : <p className="note">Words you save from an article appear here for review.</p>}
          </>
        )}
      </div>
      {looking && <WordPanel word={looking} onClose={() => setLooking('')} />}
    </Page>
  );
}

function Review({ queue, setQueue }: { queue: string[]; setQueue: (q: string[] | null) => void }) {
  const { spanish } = useStore();
  const [shown, setShown] = useState(false);
  const [turn, setTurn] = useState(0);
  const word: Word | undefined = spanish.words[queue[0]];

  if (!word)
    return (
      <div className="empty">
        <h2>Done</h2>
        <p>That is this session’s words.</p>
        <button className="btn" onClick={() => setQueue(null)}>Back to Español</button>
      </div>
    );

  const parts = cloze(word);
  const answer = (grade: Grade) => {
    rateWord(word.id, grade);
    // A forgotten word comes round once more before the session ends.
    const rest = queue.slice(1);
    setQueue(grade === 1 && turn < SESSION_WORDS ? [...rest, word.id] : rest);
    setTurn(turn + 1);
    setShown(false);
  };

  return (
    <section className="es-review">
      <p className="eyebrow">{queue.length} to go</p>
      {parts ? (
        <p className="es-sentence" lang="es">
          {parts[0]}{shown ? <mark>{parts[1]}</mark> : <span className="es-blank" role="img" aria-label="missing word" />}{parts[2]}
        </p>
      ) : <p className="es-sentence">{shown ? <mark lang="es">{word.word}</mark> : <>Which Spanish word means this?</>}</p>}
      <p className="es-hint">{word.gloss} <small>({word.pos})</small></p>
      {shown ? (
        <>
          <p className="note">{[word.lemma, word.pos, word.form].filter(Boolean).join(' · ')}{word.title && ` · from “${word.title}”`}</p>
          <div className="es-grades">
            {GRADES.map(([g, label]) => <button key={g} className="btn" onClick={() => answer(g)}>{label}</button>)}
          </div>
        </>
      ) : <button className="btn primary es-reveal" onClick={() => setShown(true)}>Show answer</button>}
    </section>
  );
}
