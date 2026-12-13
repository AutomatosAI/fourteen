import { describe, expect, it } from 'vitest';

import { keyIds, UNKNOWN_KEY_IDS_IN_ALL, UNKNOWN_KEY_IDS_PER_ADDRESS } from '../key-ids.js';

const A = '203.0.113.7';
const B = '198.51.100.1';

describe('keyIds', () => {
  it('lets each address spend only its own few units a minute', () => {
    const kids = keyIds({ perAddress: 2, inAll: 100 });
    expect([kids.mayAsk('a1', A, 0), kids.mayAsk('a2', A, 1), kids.mayAsk('a3', A, 2)]).toEqual([true, true, false]);
    expect(kids.mayAsk('b1', B, 3)).toBe(true); // A's spending is not B's
    expect(kids.mayAsk('a4', A, 60_000)).toBe(true); // A's minute has turned
  });

  it('holds the ceiling across every address', () => {
    const kids = keyIds({ perAddress: 2, inAll: 3 });
    const answers = ['10.0.0.1', '10.0.0.2', '10.0.0.3', '10.0.0.4'].map((caller, i) => kids.mayAsk(`k${i}`, caller, i));
    expect(answers).toEqual([true, true, true, false]);
  });

  it('lets a verified key id through freely, from any address, past both limits', () => {
    const kids = keyIds({ perAddress: 1, inAll: 1 });
    expect(kids.mayAsk('app', A, 0)).toBe(true);
    expect(kids.known('app')).toBe(false);
    kids.verified('app');
    kids.verified('app');
    expect(kids.known('app')).toBe(true);
    expect(kids.mayAsk('other', B, 1)).toBe(false);
    for (const caller of [A, B, '10.0.0.9']) expect(kids.mayAsk('app', caller, 2)).toBe(true);
  });

  it('drops the oldest known id when full, first in first out, and never resets to one', () => {
    const kids = keyIds({ perAddress: 0, inAll: 0 });
    for (let i = 0; i < 8; i += 1) kids.verified(`kid_${i}`);
    kids.verified('kid_new');
    expect(kids.mayAsk('kid_0', A, 0)).toBe(false); // the oldest went
    for (const kid of ['kid_1', 'kid_7', 'kid_new']) expect(kids.mayAsk(kid, A, 0)).toBe(true); // the rest stayed
  });

  it('defaults to 3 per address and 30 in all', () => {
    const kids = keyIds();
    const fromA = Array.from({ length: 5 }, (_, i) => kids.mayAsk(`a${i}`, A, 0)).filter(Boolean);
    expect(fromA).toHaveLength(UNKNOWN_KEY_IDS_PER_ADDRESS);
    const many = Array.from({ length: 40 }, (_, i) => kids.mayAsk(`k${i}`, `10.0.1.${i}`, 0)).filter(Boolean);
    expect(fromA.length + many.length).toBe(UNKNOWN_KEY_IDS_IN_ALL);
  });
});
