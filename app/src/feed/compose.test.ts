import { describe, expect, it } from 'vitest';
import { compose } from './compose';
import { SESSION_SIZE } from '../config';
import type { FeedItem } from '../lib/types';

const items = Array.from({ length: 100 }, (_, i) => ({ id: `${i}` }) as FeedItem);

describe('compose', () => {
  it('counts interstitials towards the session and places one every 8 cards', () => {
    const out = compose(items, [], [{ id: 'duo', name: 'Duo', done: false }, { id: 'trail', name: 'Trail', done: true }], SESSION_SIZE);
    expect(out).toHaveLength(60);
    expect(out[7].kind).toBe('game');
    expect(out.filter((e) => e.kind !== 'item')).toHaveLength(1);
  });
});
