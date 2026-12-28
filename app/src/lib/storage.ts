// Persistence: Capacitor Preferences on native, localStorage on the web. Values are JSON.
import { Capacitor } from '@capacitor/core';
import { Preferences } from '@capacitor/preferences';

const PREFIX = 'bs:';
const native = () => Capacitor.isNativePlatform();
const memory = new Map<string, string>(); // last resort if localStorage is unavailable or full

async function getRaw(key: string): Promise<string | null> {
  if (native()) return (await Preferences.get({ key: PREFIX + key })).value;
  try {
    return memory.get(key) ?? localStorage.getItem(PREFIX + key);
  } catch {
    return memory.get(key) ?? null;
  }
}

export async function getJSON<T>(key: string, fallback: T): Promise<T> {
  try {
    const raw = await getRaw(key);
    return raw === null ? fallback : (JSON.parse(raw) as T);
  } catch {
    return fallback;
  }
}

let frozen = false;
/** Ignore further writes: used after a restore, so old state cannot overwrite it before reload. */
export const freeze = () => void (frozen = true);

export async function setJSON(key: string, value: unknown): Promise<void> {
  if (frozen) return;
  const raw = JSON.stringify(value) ?? 'null';
  if (native()) return void (await Preferences.set({ key: PREFIX + key, value: raw }));
  try {
    localStorage.setItem(PREFIX + key, raw);
    memory.delete(key);
  } catch {
    memory.set(key, raw);
  }
}

export async function allKeys(): Promise<string[]> {
  let keys: string[] = [];
  if (native()) keys = (await Preferences.keys()).keys;
  else {
    try {
      keys = Object.keys(localStorage);
    } catch {
      /* ignore */
    }
  }
  const own = keys.filter((k) => k.startsWith(PREFIX)).map((k) => k.slice(PREFIX.length));
  return [...new Set([...own, ...memory.keys()])];
}

export async function remove(key: string): Promise<void> {
  memory.delete(key);
  if (native()) return void (await Preferences.remove({ key: PREFIX + key }));
  try {
    localStorage.removeItem(PREFIX + key);
  } catch {
    /* ignore */
  }
}
