import { useEffect, useRef, useState } from 'react';
import { ChevronIcon } from '../components/icons';
import { toast } from '../components/toast';
import { Page, Segmented, Sheet, Switch } from '../components/ui';
import { DEFAULT_DATA_URL, RELEASES_URL } from '../config';
import { ItemCard } from '../feed/cards';
import { useBack } from '../lib/back';
import type { ReadEntry } from '../lib/gate';
import { openInBrowser } from '../lib/open';
import { isRead } from '../lib/reading';
import { getJSON } from '../lib/storage';
import { checkBackup, refresh, restoreBackup, setGate, setSettings, unmute, useStore, type Backup } from '../lib/store';
import { exportBackup } from './backup';
import { Credits } from './Credits';
import { ModelView } from './ModelView';
import { GATE_HINT, TopicLevels } from './Onboarding';
import { StatsView } from './StatsView';

type Sub = 'saved' | 'model' | 'stats' | 'credits' | null;

export function YouScreen({ active }: { active: boolean }) {
  const { settings, saved, liked, hidden, model, reading } = useStore();
  const [sub, setSub] = useState<Sub>(null);
  const [url, setUrl] = useState(settings.dataUrl);
  const [incoming, setIncoming] = useState<Backup | null>(null);
  const [readLog, setReadLog] = useState<ReadEntry[]>([]);
  const file = useRef<HTMLInputElement>(null);
  useBack(active && sub !== null, () => setSub(null));
  useEffect(() => {
    if (sub === 'stats') void getJSON<ReadEntry[]>('bible.readLog', []).then(setReadLog);
  }, [sub]);

  const list = Object.values(saved).sort((a, b) => b.t - a.t);

  const pick = async (f: File | undefined) => {
    if (!f) return;
    try {
      const data: unknown = JSON.parse(await f.text());
      const problem = checkBackup(data);
      if (problem) toast(problem);
      else setIncoming(data as Backup);
    } catch {
      toast('That file is not a Better Scroll backup.');
    }
  };

  const saveUrl = () => {
    const next = url.trim() || DEFAULT_DATA_URL;
    if (!/^https?:\/\//i.test(next)) return toast('The address must start with https://');
    setUrl(next);
    setSettings({ dataUrl: next });
    void refresh();
    toast('Data address saved');
  };

  const nav = (to: Sub, label: string, detail: string) => (
    <button className="row" onClick={() => setSub(to)}>
      <span><strong>{label}</strong><small>{detail}</small></span>
      <ChevronIcon />
    </button>
  );

  return (
    <>
      <div className="screen-scroll">
        <header className="masthead"><div><h1>You</h1><p>Everything here stays on this phone</p></div></header>
        <div className="settings">
          <section>
            {nav('saved', 'Saved', `${list.length} item${list.length === 1 ? '' : 's'}`)}
            {nav('model', 'Your model', `${model.nObs} observation${model.nObs === 1 ? '' : 's'}`)}
            {nav('stats', 'Your time here', 'Reading, time and streaks')}
          </section>
          <section>
            <h2>Daily reading</h2>
            <Switch label="Read a chapter first" hint={`${GATE_HINT} Turning this on applies from the next time you open the app.`} checked={settings.gate} onChange={setGate} />
          </section>
          <section>
            <h2>Topics</h2>
            <TopicLevels />
          </section>
          <section>
            <h2>Muted sources</h2>
            {settings.muted.length ? (
              <ul className="muted">
                {settings.muted.map((m) => <li key={m.id}><span>{m.name}</span><button className="text-btn" onClick={() => unmute(m.id)}>Unmute</button></li>)}
              </ul>
            ) : <p className="note">None. Mute a source from a story’s menu.</p>}
          </section>
          <section>
            <h2>Appearance</h2>
            <Segmented label="Theme" value={settings.theme} options={[['system', 'System'], ['light', 'Light'], ['dark', 'Dark']]} onChange={(theme) => setSettings({ theme })} />
          </section>
          <section>
            <h2>Backup</h2>
            <p className="note">Your model, saved items, progress, stats and bookmarks as one file.</p>
            <div className="buttons">
              <button className="btn" onClick={() => void exportBackup().catch(() => toast('Export did not finish'))}>Export</button>
              <button className="btn" onClick={() => file.current?.click()}>Import</button>
            </div>
            <input ref={file} type="file" accept=".json,application/json" hidden
              onChange={(e) => { void pick(e.target.files?.[0]); e.target.value = ''; }} />
          </section>
          <section>
            <h2>Data</h2>
            <label className="field">Data address
              <input type="url" value={url} onChange={(e) => setUrl(e.target.value)} spellCheck={false} autoCapitalize="none" />
            </label>
            <div className="buttons">
              <button className="btn" onClick={saveUrl}>Save address</button>
              {url !== DEFAULT_DATA_URL && <button className="btn" onClick={() => setUrl(DEFAULT_DATA_URL)}>Use default</button>}
            </div>
          </section>
          <section>
            {nav('credits', 'Credits and sources', 'Data, texts, fonts and licences')}
          </section>
          <section>
            <h2>App updates</h2>
            <p className="note">New versions are APK files on GitHub. This link opens your browser, which can download them.</p>
            <button className="btn" onClick={() => openInBrowser(RELEASES_URL)}>Get updates in browser</button>
          </section>
        </div>
      </div>

      {sub && (
        <Page label="You" onBack={() => setSub(null)}>
          {sub === 'model' && <ModelView />}
          {sub === 'credits' && <Credits />}
          {sub === 'stats' && <StatsView readLog={readLog} />}
          {sub === 'saved' && (
            <div className="saved">
              <h1>Saved</h1>
              {list.length === 0 && <div className="empty"><h2>Nothing saved yet</h2><p>Use the bookmark on any story or paper to keep it here.</p></div>}
              {list.map(({ item }) => (
                <ItemCard key={item.id} item={item} variant={item.kind === 'paper' ? 'paper' : 'compact'} liked={!!liked[item.id]} down={!!hidden[item.id]} read={isRead(reading, item.id)} saved />
              ))}
            </div>
          )}
        </Page>
      )}

      {incoming && (
        <Sheet title="Replace your data?" onClose={() => setIncoming(null)}>
          <p className="note">This backup was made on {new Date(incoming.exportedAt).toLocaleString('en-GB')}. Importing replaces what is on this phone.</p>
          <div className="buttons">
            <button className="btn danger" onClick={() => void restoreBackup(incoming).then(() => location.reload())}>Replace</button>
            <button className="btn" onClick={() => setIncoming(null)}>Cancel</button>
          </div>
        </Sheet>
      )}
    </>
  );
}
