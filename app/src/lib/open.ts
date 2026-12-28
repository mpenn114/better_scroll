// The only way any screen opens a link. Native uses the in-app ArticleReader plugin.
import { Browser } from '@capacitor/browser';
import { Capacitor, registerPlugin } from '@capacitor/core';

export interface Result {
  url: string;
  maxDepth: number; // 0..1 of the article body
  activeSeconds: number;
  words: number;
  openedAt: number; // epoch ms
  status: 'ok' | 'failed' | 'external';
  pages?: number; // PDFs only
}
interface ArticleReaderPlugin {
  open(o: { url: string; title: string; theme: 'light' | 'dark'; measure: boolean; fallbackUrl?: string }): Promise<Result>;
  takePending(): Promise<{ results: Result[] }>;
}
const ArticleReader = registerPlugin<ArticleReaderPlugin>('ArticleReader');

export function safeUrl(url: string | undefined): string | null {
  return url && /^(https?:\/\/|mailto:)/i.test(url.trim()) ? url.trim() : null;
}

/** True while the in-app reader is on screen (returning from it is not an app "resume"). */
export let readerOpen = false;

/**
 * Resolves with the reader's Result (null outside it). activeSeconds is reported whether or not
 * `measure` is set; callers decide what to record. `fallbackUrl` is loaded by the reader if the
 * first address fails.
 */
export async function openInApp(
  url: string, title: string, { measure = false, fallbackUrl }: { measure?: boolean; fallbackUrl?: string } = {},
): Promise<Result | null> {
  const safe = safeUrl(url);
  if (!safe) return null;
  if (!Capacitor.isNativePlatform() || safe.startsWith('mailto:')) {
    window.open(safe, '_blank', 'noopener,noreferrer');
    return null;
  }
  const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  readerOpen = true;
  try {
    return await ArticleReader.open({ url: safe, title, theme, measure, fallbackUrl: safeUrl(fallbackUrl) ?? undefined });
  } catch {
    await Browser.open({ url: safe }).catch(() => {});
    return null;
  } finally {
    // the webview's "visible" event can arrive just after the promise resolves
    setTimeout(() => (readerOpen = false), 1000);
  }
}

/** Results for reads that finished while the app's JavaScript was not there to hear them. */
export async function takePending(): Promise<Result[]> {
  if (!Capacitor.isNativePlatform()) return [];
  try {
    return (await ArticleReader.takePending()).results ?? [];
  } catch {
    return [];
  }
}

/** Only for the app-update download, which needs a real browser to fetch the APK. */
export function openInBrowser(url: string): void {
  const safe = safeUrl(url);
  if (safe) window.open(safe, Capacitor.isNativePlatform() ? '_system' : '_blank', 'noopener,noreferrer');
}

