// The word panel for the web app and for "Look up a word". The native reader draws its own.
import { useEffect, useState } from 'react';
import { BookmarkIcon } from '../components/icons';
import { Sheet } from '../components/ui';
import { toggleWord, useStore } from '../lib/store';
import { lookup, wordId, type Entry } from './dict';

export function WordPanel({ word, onClose }: { word: string; onClose: () => void }) {
  const { spanish } = useStore();
  const [entries, setEntries] = useState<Entry[] | null>(null);
  useEffect(() => void lookup(word).then(setEntries), [word]);
  const first = entries?.[0];
  const saved = !!first && !!spanish.words[wordId(first)];

  return (
    <Sheet title={word} onClose={onClose}>
      <div className="es-panel">
        {!entries ? <p className="note">Looking up…</p> : !first ? <p className="note">Not in the dictionary.</p> : (
          <>
            {entries.map((e, i) => (
              <div key={i}>
                <p className="note">{[e.lemma, e.pos, e.form].filter(Boolean).join(' · ')}</p>
                <p lang="en">{e.gloss}</p>
              </div>
            ))}
            <button className="btn es-star" aria-pressed={saved} onClick={() => toggleWord(word, first)}>
              <BookmarkIcon filled={saved} /> {saved ? 'Saved' : 'Save word'}
            </button>
          </>
        )}
      </div>
    </Sheet>
  );
}
