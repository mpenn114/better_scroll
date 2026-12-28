import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { isLocked, readingDay } from './gate';

declare const process: { env: Record<string, string | undefined> };

const read = (at: string) => [{ book: 'John', chapter: 1, at, seconds: 120 }];
const locked = (at: string | null, now: string, extra: { enabled?: boolean; releasedDay?: string } = {}) =>
  isLocked({ enabled: true, releasedDay: '', readLog: at ? read(at) : [], now: new Date(now), ...extra });

const tz = process.env.TZ;
beforeAll(() => { process.env.TZ = 'Europe/London'; });
afterAll(() => { process.env.TZ = tz; });

describe('reading gate', () => {
  it('rolls over at 06:00 local', () => {
    expect(readingDay(new Date('2026-03-10T05:59:59'))).toBe('2026-03-09');
    expect(readingDay(new Date('2026-03-10T06:00:00'))).toBe('2026-03-10');
    expect(locked('2026-03-09T22:00:00', '2026-03-10T05:59:00')).toBe(false);
    expect(locked('2026-03-09T22:00:00', '2026-03-10T06:00:00')).toBe(true);
    expect(locked('2026-03-10T06:00:00', '2026-03-11T01:00:00')).toBe(false);
    expect(locked(null, '2026-03-10T12:00:00')).toBe(true);
  });
  it('handles both DST changes', () => {
    // clocks go forward 29 March 2026 and back 25 October 2026
    for (const [before, day] of [['2026-03-28', '2026-03-29'], ['2026-10-24', '2026-10-25']]) {
      expect(readingDay(new Date(`${day}T05:59:00`))).toBe(before);
      expect(readingDay(new Date(`${day}T06:00:00`))).toBe(day);
      expect(locked(`${before}T07:00:00`, `${day}T05:30:00`)).toBe(false);
      expect(locked(`${before}T07:00:00`, `${day}T06:30:00`)).toBe(true);
    }
  });
  it('respects the toggle and a load failure', () => {
    expect(locked(null, '2026-03-10T12:00:00', { enabled: false })).toBe(false);
    expect(locked(null, '2026-03-10T12:00:00', { releasedDay: '2026-03-10' })).toBe(false);
    expect(locked(null, '2026-03-11T12:00:00', { releasedDay: '2026-03-10' })).toBe(true);
  });
  it('judges stored instants in the current timezone, and survives clock moves', () => {
    const at = '2026-03-10T07:00:00Z';
    process.env.TZ = 'America/New_York'; // 03:00 there: both read and "now" belong to the 9th
    expect(isLocked({ enabled: true, releasedDay: '', readLog: read(at), now: new Date('2026-03-10T09:00:00Z') })).toBe(false);
    process.env.TZ = 'Europe/London';
    expect(locked('2026-03-12T07:00:00', '2026-03-10T12:00:00')).toBe(true); // clock was set back
    expect(locked('junk', '2026-03-10T12:00:00')).toBe(true);
  });
});
