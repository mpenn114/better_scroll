import { describe, expect, it } from 'vitest';
import { validate } from './data';
import { gamesFor } from '../games/meta';

describe('games.json validation', () => {
  it('offers only the games a day has and the app knows', () => {
    // published before the new games: removed ones are ignored, new ones simply absent
    expect(gamesFor({ date: 'x', crowns: {}, duo: {}, trail: {}, lineup: {}, chess: {}, posterior: {} }).map((g) => g.id))
      .toEqual(['lineup', 'chess', 'posterior']);
    expect(gamesFor({ date: 'x', posterior: {}, chess: {}, lineup: {}, target: {}, code: {}, challenge: {} }).map((g) => g.id))
      .toEqual(['challenge', 'code', 'target', 'lineup', 'chess', 'posterior']);
  });
  it('tolerates unknown and missing games', () => {
    const games = validate('games', { version: 1, generatedAt: 'x', days: [{ date: '2026-03-10', chess: {}, newgame: {}, code: null }, null] });
    expect(games?.days).toEqual([{ date: '2026-03-10', chess: {}, newgame: {} }]);
    expect(validate('games', { version: 1, generatedAt: 'x', days: [] })).toBeNull();
  });
});
