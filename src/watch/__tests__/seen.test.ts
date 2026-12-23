// The watch's workout on the iPhone's screens (seen.ts): its clocks are worked out here, only the watch
// ends it, and an action goes to whichever device has it, asked now or refused now.

import { describe, expect, it, vi } from 'vitest';

import type { Player, PlayerAction } from '../../workouts/player';
import { clockEnds, currentStep, playerReducer, secondsLeft } from '../../workouts/player';
import { stepsOf } from '../../workouts/steps';
import type { Asked } from '../port';
import { actOn, seenAt, type ActPorts } from '../seen';
import { WATCH_COPY } from '../strings';
import { started } from './kit';

const T = 1_000_000;
const HOUR = 3_600_000;
const steps = stepsOf(started(T).workout);
/** At the start of a step, as the watch said it last. */
function at(index: number): Player {
  let player = started(T);
  while (player.index < index) {
    player = playerReducer(player, { type: 'skip', now: T, step: player.index });
  }
  return player;
}
const rest = steps.findIndex((step) => step.kind === 'rest');

describe('what is shown of it', () => {
  it('moves on by itself when a rest is over', () => {
    const resting = at(rest);
    const ends = clockEnds(resting) ?? 0;
    expect(seenAt(resting, ends - 1).index).toBe(rest);
    expect(seenAt(resting, ends).index).toBe(rest + 1);
  });

  it('is not over before the watch has said so: the last step stays, with nothing left', () => {
    // 45 seconds of a stretch, on the clock
    const last = at(steps.length - 1);
    expect(clockEnds(last)).not.toBeNull();
    expect(playerReducer(last, { type: 'tick', now: T + HOUR }).finishedAt).not.toBeNull();
    const seen = seenAt(last, T + HOUR);
    expect(seen.finishedAt).toBeNull();
    expect(currentStep(seen)).not.toBeNull();
    expect(secondsLeft(seen, T + HOUR)).toBe(0);
  });

  it('is as it was once finished', () => {
    const over = playerReducer(started(T), { type: 'finish', now: T + 5 });
    expect(seenAt(over, T + HOUR)).toBe(over);
  });
});

function ports(own: Player | null = null, asked: Asked = { kind: 'away' }) {
  const said: string[] = [];
  const all = {
    own: () => own,
    act: vi.fn<ActPorts['act']>(),
    onWatch: () => true,
    ask: vi.fn<ActPorts['ask']>(async () => asked),
    now: () => T,
    say: (words: string) => void said.push(words),
  };
  return { all, said };
}
const make = (action: PlayerAction) => () => action;

describe('an action on the workout on screen', () => {
  it('is done here when the workout is the iPhone’s, whatever the watch has', async () => {
    const { all } = ports(started(T));
    const pause = make({ type: 'pause', now: T });
    await actOn(all, pause);
    expect(all.act).toHaveBeenCalledWith(pause);
    expect(all.ask).not.toHaveBeenCalled();
  });

  it('is asked of the watch when it is the watch’s, and nothing is changed here', async () => {
    const { all, said } = ports(null, { kind: 'answer', result: 'done', state: null });
    await actOn(all, make({ type: 'done', now: T, step: 3 }));
    await actOn(all, make({ type: 'finish', now: T }));
    expect(all.ask.mock.calls).toEqual([
      [{ action: 'done', step: 3 }],
      [{ action: 'finish', step: null }],
    ]);
    expect(all.act).not.toHaveBeenCalled();
    expect(said).toEqual([]);
  });

  it('says so when the watch did not do it', async () => {
    const { all, said } = ports();
    await actOn(all, make({ type: 'skip', now: T, step: 0 }));
    expect(said).toEqual([WATCH_COPY.away]);
  });

  it('is not one when a clock ran out: the watch’s own runs out there', async () => {
    const { all } = ports();
    await actOn(all, make({ type: 'tick', now: T }));
    expect([all.ask.mock.calls, all.act.mock.calls]).toEqual([[], []]);
  });
});
