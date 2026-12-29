import { describe, expect, it } from 'vitest';
import seed from '../../../public/seed/games.json';
import type { Games } from '../../lib/types';
import { guess, surname } from './lineup';
import source from '../Lineup.tsx?raw';

const games = seed as unknown as Games;

describe('Team Sheet typing on a phone keyboard', () => {
  it('accepts every bundled player by surname or full name, with the spaces and capitals a keyboard adds', () => {
    for (const { lineup } of games.days)
      for (const p of lineup.players)
        for (const typed of [p.name, `${surname(p)} `, ` ${surname(p).toUpperCase()}`])
          expect(['found', 'ambiguous'], `${lineup.matchId}: ${typed}`).toContain(guess(typed, lineup.players, new Set()).kind);
  });
  it('never blurs the box or drives the layout from the viewport size', () => {
    expect(source).not.toMatch(/\.blur\(\)|visualViewport[^\n]*\.height/);
  });
});
