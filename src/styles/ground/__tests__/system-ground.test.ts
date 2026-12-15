// The root ground (system-ground.ts) and the navigators' grounds (ground.ts): the root view set
// to the look's page each time, the launch screen hidden after the first time, a setter that fails
// or never settles never in the way, a paint that is no longer the latest skipped, and every stack
// and the tabs on the page.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { logger } from '../../../lib/logger';
import { LOOK_IDS, tokensFor } from '../../tokens';
import { stackOptions, tabOptions } from '../ground';
import { GROUND_WAIT_MS, createGroundPainter, type GroundPorts } from '../system-ground';

type Gate = { readonly promise: Promise<void>; readonly open: () => void };

function gate(): Gate {
  let open = () => undefined as void;
  const promise = new Promise<void>((resolve) => {
    open = resolve;
  });
  return { promise, open };
}

const NEVER = new Promise<void>(() => undefined);

/** Lets the paint already queued start (its setter called) before the next paint is asked for. */
async function started(): Promise<void> {
  await Promise.resolve();
}

/** Ports that record each call; `answers` gives each setBackground call its promise in turn. */
function ports(answers: readonly (Promise<void> | 'fail')[] = []) {
  const calls: string[] = [];
  let index = 0;
  const value: GroundPorts = {
    setBackground: (colour) => {
      calls.push(`set ${colour}`);
      const answer = answers[index] ?? Promise.resolve();
      index += 1;
      return answer === 'fail' ? Promise.reject(new Error('no root view')) : answer;
    },
    hideSplash: () => {
      calls.push('hide');
    },
  };
  return { calls, value };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the root ground', () => {
  const night = tokensFor('night-match', 'dark').colours.background;
  const green = tokensFor('racing-green', 'dark').colours.background;
  const late = tokensFor('late-licence', 'dark').colours.background;

  it('sets the page, then hides the launch screen, on the first paint only', async () => {
    const root = ports();
    const paint = createGroundPainter(root.value);
    await paint(night);
    await paint(green);
    expect(root.calls).toEqual([`set ${night}`, 'hide', `set ${green}`]);
  });

  it('hides the launch screen when the setter never settles, after the wait and no later', async () => {
    const root = ports([NEVER]);
    const done = createGroundPainter(root.value)(night);
    await vi.advanceTimersByTimeAsync(GROUND_WAIT_MS - 1);
    expect(root.calls).toEqual([`set ${night}`]);
    await vi.advanceTimersByTimeAsync(1);
    await done;
    expect(root.calls).toEqual([`set ${night}`, 'hide']);
  });

  it('hides the launch screen even when the colour could not be set, and logs the failure', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => undefined);
    const root = ports(['fail']);
    await expect(createGroundPainter(root.value)(night)).resolves.toBeUndefined();
    expect(root.calls).toEqual([`set ${night}`, 'hide']);
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it('skips a paint that is no longer the latest, so an older colour never lands last', async () => {
    const slow = gate();
    const root = ports([slow.promise]);
    const paint = createGroundPainter(root.value);
    void paint(night);
    await started();
    void paint(green);
    const last = paint(late);
    slow.open();
    await last;
    expect(root.calls).toEqual([`set ${night}`, 'hide', `set ${late}`]);
  });

  it('a newer paint still lands after an older one whose setter never settles', async () => {
    const root = ports([NEVER]);
    const paint = createGroundPainter(root.value);
    void paint(night);
    await started();
    const last = paint(green);
    await vi.advanceTimersByTimeAsync(GROUND_WAIT_MS);
    await last;
    expect(root.calls).toEqual([`set ${night}`, 'hide', `set ${green}`]);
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
