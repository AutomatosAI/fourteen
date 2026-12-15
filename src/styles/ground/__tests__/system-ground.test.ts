// The root ground (system-ground.ts) and the navigators' grounds (ground.ts): the root view set
// to the look's page each time, the launch screen hidden only after the first time, a port that
// fails logged and never in the way, and every stack and the tabs on the page.

import { afterEach, describe, expect, it, vi } from 'vitest';

import { logger } from '../../../lib/logger';
import { LOOK_IDS, tokensFor } from '../../tokens';
import { stackOptions, tabOptions } from '../ground';
import { paintSystemGround, type GroundPorts } from '../system-ground';

function ports(fail: { set?: boolean; hide?: boolean } = {}) {
  const calls: string[] = [];
  const value: GroundPorts = {
    setBackground: async (colour) => {
      calls.push(`set ${colour}`);
      if (fail.set) throw new Error('no root view');
    },
    hideSplash: async () => {
      calls.push('hide');
      if (fail.hide) throw new Error('no splash');
    },
  };
  return { calls, value };
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the root ground', () => {
  const page = tokensFor('night-match', 'dark').colours.background;

  it('sets the page, then hides the launch screen, on the first paint only', async () => {
    const first = ports();
    await paintSystemGround(first.value, page, true);
    expect(first.calls).toEqual([`set ${page}`, 'hide']);
    const next = ports();
    await paintSystemGround(next.value, page, false);
    expect(next.calls).toEqual([`set ${page}`]);
  });

  it('hides the launch screen even when the colour could not be set, and logs both failures', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const failing = ports({ set: true, hide: true });
    await expect(paintSystemGround(failing.value, page, true)).resolves.toBeUndefined();
    expect(failing.calls).toEqual([`set ${page}`, 'hide']);
    expect(warn).toHaveBeenCalledTimes(2);
  });
});

describe("the navigators' grounds", () => {
  const BASE = Object.freeze({ headerShown: false });

  it.each(LOOK_IDS)('%s: a stack and the tabs sit on the look’s page, with no header', (look) => {
    for (const scheme of ['light', 'dark'] as const) {
      const page = tokensFor(look, scheme).colours.background;
      expect(stackOptions(BASE, page)).toEqual({
        headerShown: false,
        contentStyle: { backgroundColor: page },
      });
      expect(tabOptions(BASE, page)).toEqual({
        headerShown: false,
        sceneStyle: { backgroundColor: page },
      });
    }
  });

  it('never changes the options it is handed', () => {
    stackOptions(BASE, tokensFor('classic', 'dark').colours.background);
    expect(BASE).toEqual({ headerShown: false });
  });
});
