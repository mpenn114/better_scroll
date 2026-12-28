import { describe, expect, it } from 'vitest';
import { validate } from './data';

describe('games.json validation', () => {
  it('tolerates unknown and missing games', () => {
    const games = validate('games', { version: 1, generatedAt: 'x', days: [{ date: '2026-03-10', crowns: {}, newgame: {}, duo: null }, null] });
    expect(games?.days).toEqual([{ date: '2026-03-10', crowns: {}, newgame: {} }]);
    expect(validate('games', { version: 1, generatedAt: 'x', days: [] })).toBeNull();
  });
});
