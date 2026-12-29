import { describe, expect, it } from 'vitest';
import fixtures from './fixtures.json'; // trimmed from real responses of 29 December 2026
import { addDays, apiUrl, byCompetition, localDate, parse, spoken, stripMatches, weight, type Match, type Sport } from './model';
import { interval, IDLE_MS, LIVE_MS } from './useScores';

const F = fixtures.football;
const C = fixtures.cricket;
const wrap = (events: unknown[]) => ({ eventGroups: [{ secondaryGroups: [{ events }] }] });
const one = (sport: Sport, event: unknown, date = '2026-12-29'): Match => parse(sport, wrap([event]), date)![0];

describe('football', () => {
  it('reads a finished match with scorers and its BBC page', () => {
    const m = one('football', F.ft);
    expect([m.home.short, m.home.score, m.away.short, m.away.score]).toEqual(['Hull City', '0', 'Leeds', '5']);
    expect([m.phase, m.label]).toEqual(['done', 'FT']);
    expect(m.away.scorers[0]).toBe("D. Calvert-Lewin 5' pen");
    expect(m.url).toBe('https://www.bbc.co.uk/sport/football/live/ckreez4znq0jt');
    expect(spoken(m)).toContain('Hull City 0, Leeds United 5. Full time');
  });
  it('reads live and half-time', () => {
    const live = one('football', F.live);
    expect(live.phase).toBe('live');
    expect(live.label).toMatch(/'$/);
    expect(interval([live])).toBe(LIVE_MS);
    const ht = one('football', { ...F.live, periodLabel: { value: 'HT', accessible: 'Half time' } });
    expect([ht.phase, ht.label, ht.state]).toEqual(['live', 'HT', 'Half time']);
  });
  it('reads penalties and aggregate', () => {
    const m = one('football', F.pens);
    expect([m.label, m.home.pens, m.away.pens]).toEqual(['Pens', '2', '4']);
    expect(m.note).toBe('Peterborough win 4-2 on penalties');
    const agg = (x: object, aggregate: string) => ({ ...x, runningScores: { aggregate } });
    expect(one('football', { ...F.ft, home: agg(F.ft.home, '1'), away: agg(F.ft.away, '6') }).note).toBe('Aggregate 1-6');
  });
  it('shows no score for postponed or upcoming matches', () => {
    for (const e of [F.postponed, F.pre]) expect(one('football', e).home.score).toBe('');
    expect(one('football', F.postponed).label).toBe('Postponed');
    expect([one('football', F.pre).phase, one('football', F.pre).label]).toEqual(['pre', '']);
  });
  it('falls back to the day’s BBC page, and never follows an odd link', () => {
    const e = { ...F.pre, onwardJourneyLink: '//evil.example/x', tipoTopicId: undefined };
    expect(one('football', e, '2026-12-30').url).toBe('https://www.bbc.co.uk/sport/football/scores-fixtures/2026-12-30');
  });
});

describe('cricket', () => {
  it('reads a Test at stumps', () => {
    const m = one('cricket', C.stumps);
    expect([m.phase, m.label, m.day, m.title]).toEqual(['break', 'Stumps', 'Day 5 of 5', '3rd Test']);
    expect(m.home.score).toBe('228 & 233-4');
    expect(m.away.score).toBe('374');
    expect(m.note).toBe('Australia lead New Zealand by 87 runs with 6 wickets remaining');
    expect(m.url).toBe('https://www.bbc.co.uk/sport/cricket/scorecard/e-237191');
    expect(spoken(m)).toContain('233 for 4');
    expect(interval([m])).toBe(IDLE_MS);
  });
  it('names the winner, marks declarations, and handles a game not yet begun', () => {
    expect(one('cricket', C.test).note).toBe('South Africa win by 191 runs');
    expect(one('cricket', C.declared).away.score).toBe('426 & 205-2d');
    const pre = one('cricket', C.pre);
    expect([pre.phase, pre.note, pre.home.score]).toEqual(['pre', '', '']);
  });
  it('knows play, intervals and abandoned games', () => {
    expect(one('cricket', { ...C.stumps, status: 'InPlay' }).label).toBe('Live');
    expect(one('cricket', { ...C.stumps, status: 'Tea' })).toMatchObject({ phase: 'live', label: 'Tea' });
    expect(one('cricket', { ...C.t20, status: 'Abandoned' }, '2026-12-27')).toMatchObject({ phase: 'off', label: 'Abandoned' });
  });
  it('keeps a multi-day match on each of its days only', () => {
    const on = (d: string) => parse('cricket', wrap([C.stumps]), d)!.length;
    expect(['2026-12-25', '2026-12-27', '2026-12-29', '2026-12-30'].map(on)).toEqual([1, 1, 1, 0]);
    // won on day 4 of 5: not listed on the fifth
    expect(parse('cricket', wrap([C.test]), '2026-12-30')).toEqual([]);
  });
});

describe('bad input', () => {
  it('is rejected or skipped without throwing', () => {
    for (const junk of [null, 1, 'x', [], {}, { eventGroups: 'no' }, { error: { statusCode: 400 } }])
      expect(parse('football', junk, '2026-12-29')).toBeNull();
    expect(parse('football', { eventGroups: [] }, '2026-12-29')).toEqual([]);
    expect(parse('football', { eventGroups: [null, { secondaryGroups: [7, { events: [null] }] }] }, '2026-12-29')).toBeNull();
    // every event unreadable means the shape has changed; one among good ones is just dropped
    expect(parse('cricket', wrap([{ id: 'x', status: 'New' }]), '2026-12-29')).toBeNull();
    expect(parse('football', wrap([{ home: 3 }, F.ft]), '2026-12-29')).toHaveLength(1);
    const thin = one('football', { status: 'PostEvent', startDateTime: F.ft.startDateTime, home: { fullName: 'A', actions: 'x' }, away: { shortName: 'B' } });
    expect([thin.home.score, thin.label, thin.url.endsWith('/2026-12-29')]).toEqual(['', 'FT', true]);
  });
});

describe('ranking', () => {
  const ft = one('football', F.ft);
  const championship: Match = { ...ft, id: 'c', slug: 'championship', comp: { id: 'champ', name: 'Championship' }, home: { ...ft.home, id: 'w' }, away: { ...ft.away, id: 'b' } };
  const none = new Set<string>();
  it('shows the Championship only while live, unless starred', () => {
    expect(stripMatches([championship], none)).toEqual([]);
    expect(stripMatches([{ ...championship, phase: 'live' }], none)).toHaveLength(1);
    expect(stripMatches([championship], new Set(['w']))).toHaveLength(1);
  });
  it('puts starred first, then live, and England high', () => {
    const live: Match = { ...ft, id: 'l', phase: 'live' };
    expect(stripMatches([ft, live, championship], new Set(['champ'])).map((m) => m.id)).toEqual(['c', 'l', ft.id]);
    expect(weight(one('cricket', C.test))).toBe(100);
    expect(byCompetition([ft, championship], new Set(['champ']))[0].comp.name).toBe('Championship');
  });
});

it('asks for a window of days for cricket only', () => {
  expect(apiUrl('cricket', '2026-12-29', '2026-12-29')).toContain('selectedStartDate=2026-12-25&selectedEndDate=2027-01-02');
  expect(apiUrl('football', '2026-12-29', '2026-12-29')).toContain('selectedStartDate=2026-12-29&selectedEndDate=2026-12-29');
  expect(addDays('2026-03-28', 1)).toBe('2026-03-29');
  expect(localDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
});
