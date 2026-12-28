import { getJSON, setJSON } from '../lib/storage';

export interface Rec<T = unknown> {
  data: T;
  history: T[];
  elapsed: number;
  hints: number;
  done: boolean;
  revealed: boolean;
  doneOn?: string; // local date of completion
}
const KEY = 'games.progress.v1';
let cache: Record<string, Rec> = {};
let loading: Promise<void> | null = null;
let version = 0;
const listeners = new Set<() => void>();
const emit = () => { version++; listeners.forEach((f) => f()); };

export function loadProgress(): Promise<void> {
  loading ??= getJSON<Record<string, Rec>>(KEY, {}).then((saved) => { cache = { ...saved, ...cache }; emit(); });
  return loading;
}
export function subscribe(f: () => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}
export const getVersion = () => version;
export const keyOf = (date: string, id: string) => `${date}|${id}`;
export const getRec = <T>(key: string) => cache[key] as Rec<T> | undefined;
export const allRecs = () => Object.entries(cache);
export function setRec<T>(key: string, rec: Rec<T>): void {
  cache = { ...cache, [key]: rec };
  void setJSON(KEY, cache);
  emit();
}
/** Dates on which this game was solved on the day itself. */
export const solvedDates = (id: string) =>
  new Set(allRecs().flatMap(([k, r]) => {
    const [date, game] = k.split('|');
    return game === id && r.done && !r.revealed && r.doneOn === date ? [date] : [];
  }));
