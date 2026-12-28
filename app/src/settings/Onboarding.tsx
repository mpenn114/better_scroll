import { Segmented, Switch } from '../components/ui';
import { TOPIC_LONG, topicColour } from '../lib/format';
import * as R from '../lib/recommender';
import { setGate, setLevels, useStore } from '../lib/store';

export function TopicLevels() {
  const { settings } = useStore();
  return (
    <ul className="levels">
      {R.TOPICS.map((t) => (
        <li key={t}>
          <span><i className="marker" style={{ background: topicColour(t) }} />{TOPIC_LONG[t]}</span>
          <Segmented label={`Interest in ${TOPIC_LONG[t]}`} value={settings.levels[t]}
            options={[['none', 'None'], ['some', 'Some'], ['lots', 'Lots']]} onChange={(v) => setLevels({ ...settings.levels, [t]: v })} />
        </li>
      ))}
    </ul>
  );
}

export const GATE_HINT = 'Each day from 6am, the rest of the app opens once you have read a Bible chapter.';

export function Onboarding({ onDone }: { onDone: () => void }) {
  const { settings } = useStore();
  return (
    <div className="onboarding">
      <header>
        <h1>Better Scroll</h1>
        <p>How much of each would you like? The feed learns the rest as you read. Current affairs stays under a fifth of it.</p>
      </header>
      <TopicLevels />
      <Switch label="Read a chapter first" hint={GATE_HINT} checked={settings.gate} onChange={setGate} />
      <button className="btn primary" onClick={onDone}>Start reading</button>
    </div>
  );
}
