import type { Topic } from './types';

export const TOPIC_NAMES: Record<Topic, string> = {
  football: 'Football', cricket: 'Cricket', chess: 'Chess', ai: 'AI', tech: 'Tech', stats: 'Statistics', ml: 'ML', politics: 'Current affairs', spanish: 'Español',
};
/** Where there is room to spell it out. */
export const TOPIC_LONG: Record<Topic, string> = { ...TOPIC_NAMES, politics: 'Politics & current affairs', spanish: 'Spanish' };
export const topicColour = (t: Topic) => `var(--t-${t})`;

export function ago(iso: string, now = Date.now()): string {
  const min = Math.floor((now - Date.parse(iso)) / 60000);
  if (!Number.isFinite(min)) return '';
  if (min < 1) return 'just now';
  if (min < 60) return `${min}m ago`;
  if (min < 48 * 60) return `${Math.floor(min / 60)}h ago`;
  const days = Math.floor(min / 1440);
  return days < 31 ? `${days}d ago` : new Date(iso).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' });
}
