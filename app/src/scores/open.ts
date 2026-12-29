import { openInApp } from '../lib/open';
import { addReading, pauseUsage, resumeUsage } from '../lib/usage';

/** A BBC page in the reader. Its time counts under Feed, like other reading; nothing else is recorded. */
export async function openScores(url: string, title: string): Promise<void> {
  pauseUsage();
  const result = await openInApp(url, title);
  resumeUsage();
  if (result && result.openedAt > 0) addReading(result.activeSeconds, result.openedAt);
}
