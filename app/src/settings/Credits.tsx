import { useEffect, useState, type ReactNode } from 'react';
import { openInApp } from '../lib/open';

function Out({ url, children }: { url: string; children: ReactNode }) {
  return <button className="link-btn" onClick={() => void openInApp(url, String(children))}>{children}</button>;
}

export function Credits() {
  const [licences, setLicences] = useState<string | null>(null);
  const [dict, setDict] = useState<{ attribution?: string; licence?: string } | null>(null);
  useEffect(() => void fetch('./dict/es/index.json').then((r) => r.json()).then(setDict).catch(() => {}), []);
  const show = () => {
    if (licences !== null) return setLicences(null);
    void fetch('./licences.txt').then((r) => r.text()).then(setLicences).catch(() => setLicences('The licence file could not be read.'));
  };
  return (
    <div className="page-pad credits">
      <h1>Credits and sources</h1>

      <h3 className="sect">Team Sheet</h3>
      <p>
        International line-ups, early finals and player careers are adapted from <Out url="https://en.wikipedia.org/">Wikipedia</Out>,
        under <Out url="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</Out>. The adapted material is shared under the
        same licence.
      </p>
      <p>
        Club line-ups come from <Out url="https://github.com/dcaribou/transfermarkt-datasets">transfermarkt-datasets</Out>, which its
        maintainer publishes as CC0. Name aliases come from <Out url="https://www.wikidata.org/">Wikidata</Out> (CC0).
      </p>

      <h3 className="sect">Chess</h3>
      <p>Puzzles are from the <Out url="https://database.lichess.org/#puzzles">lichess puzzle database</Out> (CC0).</p>

      <h3 className="sect">Bible</h3>
      <p>
        <Out url="https://berean.bible/licensing.htm">Berean Standard Bible</Out> and{' '}
        <Out url="https://ebible.org/find/details.php?id=engwebpb">World English Bible British Edition</Out>, both in the public domain.
        “World English Bible” is a trademark.
      </p>

      <h3 className="sect">Español</h3>
      {dict?.attribution && <p>Dictionary: {dict.attribution}{dict.licence && ` (${dict.licence})`}.</p>}
      <p>
        Sentences are translated on this phone by Google Translate (Google ML Kit). What you read is not sent anywhere; ML Kit
        does send Google diagnostic figures such as the device model and how long a translation took.
      </p>

      <h3 className="sect">News and papers</h3>
      <p>Thank you to arXiv for use of its open access interoperability.</p>
      <p>Headlines, summaries and pictures belong to their publishers.</p>

      <h3 className="sect">Type and software</h3>
      <p>
        Literata and Inter (SIL Open Font License 1.1). KaTeX, marked, React and Capacitor (MIT). chess.js (BSD 2-Clause).
      </p>
      <button className="btn" aria-expanded={licences !== null} onClick={show}>{licences !== null ? 'Hide licence texts' : 'Show licence texts'}</button>
      {licences !== null && <pre>{licences}</pre>}
    </div>
  );
}
