// Posterior mean and central 80% interval of each topic and source weight.
import { useState } from 'react';
import { TOPIC_NAMES, topicColour } from '../lib/format';
import * as R from '../lib/recommender';
import { resetModel, useStore } from '../lib/store';

const Z80 = 1.2816;

export function ModelView() {
  const { model, feed } = useStore();
  const [confirm, setConfirm] = useState(false);
  const sourceNames = new Map(feed?.items.map((i) => [i.source, i.sourceName]));
  const row = (key: string, label: string, colour: string) => ({ key, label, colour, ...R.functional(model, [[key, 1]]) });
  const topics = R.TOPICS.map((t) => row(`t:${t}`, TOPIC_NAMES[t], topicColour(t)));
  const sources = model.keys.filter((k) => k.startsWith('s:'))
    .map((k) => row(k, sourceNames.get(k.slice(2)) ?? k.slice(2), 'var(--ink-2)'))
    .sort((a, b) => b.mean - a.mean);
  const bound = Math.ceil(Math.max(2, ...[...topics, ...sources].map((r) => Math.abs(r.mean) + Z80 * r.sd)));
  const x = (v: number) => `${50 + (48 * v) / bound}%`;

  const plot = (rows: typeof topics) => (
    <ul className="intervals">
      {rows.map((r) => (
        <li key={r.key}>
          <span>{r.label}</span>
          <svg height="24" role="img" aria-label={`${r.label}: mean ${r.mean.toFixed(2)}, 80% interval ${(r.mean - Z80 * r.sd).toFixed(2)} to ${(r.mean + Z80 * r.sd).toFixed(2)}`}>
            <line x1="50%" x2="50%" y1="0" y2="24" stroke="var(--line)" />
            <line x1={x(r.mean - Z80 * r.sd)} x2={x(r.mean + Z80 * r.sd)} y1="12" y2="12" stroke={r.colour} strokeWidth="2" strokeLinecap="round" />
            <circle cx={x(r.mean)} cy="12" r="4" fill={r.colour} stroke="var(--bg)" strokeWidth="2" />
          </svg>
          <b>{r.mean >= 0 ? '+' : '−'}{Math.abs(r.mean).toFixed(2)}</b>
        </li>
      ))}
      <li className="axis" aria-hidden="true">
        <span /><span><i>−{bound}</i><i>0</i><i>+{bound}</i></span><b />
      </li>
    </ul>
  );

  return (
    <div className="page-pad">
      <h1>Your model</h1>
      <p className="standfirst">
        Bayesian logistic regression, updated on this phone from <strong>{model.nObs}</strong> observation{model.nObs === 1 ? '' : 's'}.
      </p>
      <p className="note">Weights in log-odds of engaging: dot at the posterior mean, bar for the central 80% interval. Topic priors come from your interest levels.</p>
      <h3 className="sect">Topics</h3>
      {plot(topics)}
      <h3 className="sect">Sources</h3>
      {sources.length ? plot(sources) : <p className="note">Nothing yet. Sources appear once you have read or skipped some of their stories.</p>}
      <p className="note">Older evidence is discounted with a half-life of {R.HALF_LIFE_DAYS} days.</p>
      {confirm ? (
        <div className="confirm">
          <p>Forget everything learned and return to the prior?</p>
          <button className="btn danger" onClick={() => { resetModel(); setConfirm(false); }}>Reset the model</button>
          <button className="btn" onClick={() => setConfirm(false)}>Keep it</button>
        </div>
      ) : (
        <button className="btn" onClick={() => setConfirm(true)}>Reset model</button>
      )}
    </div>
  );
}
