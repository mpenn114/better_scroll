// "Read a chapter first": pure logic. A reading day runs from DAY_START_HOUR to the same hour
// next morning, in local calendar terms (so daylight saving changes need no special case).

export const DAY_START_HOUR = 6;

export interface ReadEntry { book: unknown; chapter: unknown; at: string | number; seconds: number }

export function dateKey(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

/** The local date on which the reading day containing `at` started. */
export function readingDay(at: Date | string | number): string {
  const d = new Date(at);
  if (Number.isNaN(d.getTime())) return '';
  if (d.getHours() < DAY_START_HOUR) d.setDate(d.getDate() - 1);
  return dateKey(d);
}

export interface GateInput {
  enabled: boolean;
  readLog: ReadEntry[];
  releasedDay: string; // set when the Bible text could not be loaded
  now: Date | number;
}

export function isLocked({ enabled, readLog, releasedDay, now }: GateInput): boolean {
  if (!enabled) return false;
  const today = readingDay(now);
  return releasedDay !== today && !readLog.some((r) => readingDay(r?.at) === today);
}
