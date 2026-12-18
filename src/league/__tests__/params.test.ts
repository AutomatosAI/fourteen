// Boards opened at its League view by a tap: each tap is an occasion of its own, and anything else
// in the router's params is Boards as it was.

import { describe, expect, it } from 'vitest';

import { leagueOpenedAt, leagueParams } from '../params';

describe('Boards’ parameters', () => {
  it('open the League view for a tap, and again for the next', () => {
    expect(leagueOpenedAt(leagueParams('push-1'))).toBe('push-1');
    expect(leagueOpenedAt(leagueParams('push-2'))).toBe('push-2');
  });

  it('read anything else as Boards opened by hand', () => {
    expect(leagueOpenedAt({})).toBeNull();
    expect(leagueOpenedAt({ at: '1' })).toBeNull();
    expect(leagueOpenedAt({ view: 'week', at: '1' })).toBeNull();
    expect(leagueOpenedAt({ view: ['league', 'league'], at: '1' })).toBeNull();
    expect(leagueOpenedAt({ view: 'league' })).toBeNull();
  });
});
