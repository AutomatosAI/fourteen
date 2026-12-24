// The voice between the player and the speaker (PRD-009 US-905): what stops it mid-word, and the
// once-only line about a workout an AI wrote.

import { describe, expect, it } from 'vitest';

import type { Line, SpeakAs } from '../../../voice/speaker-core';
import type { Seen } from '../cues';
import { createVoiceDriver } from '../driver';
import { act, PLANK_AT, planking, REST_AT, resting, START, started } from './fixtures';
import type { Player } from '../../player';

const AS: SpeakAs = { language: 'en-GB', rate: 1 };
const NOTICE = 'Trainer, an AI, wrote this workout. This is your phone’s voice.';

function setUp(told: Set<number> = new Set()) {
  const said: Line[] = [];
  const log: string[] = [];
  const driver = createVoiceDriver(
    {
      say: (lines) => {
        said.push(...lines);
        log.push(...lines.map((line) => `say ${line.text}`));
      },
      stop: () => log.push('stop'),
    },
    told,
  );
  return { driver, said, log, told };
}

const seen = (player: Player, at: number): Seen => ({ player, at, finished: null });
const byNobody = { as: AS, writer: null } as const;
const byTrainer = { as: AS, writer: 'trainer' } as const;

describe('stopping in the middle of a word', () => {
  it('stops on a pause, a skip and a finish before anything else is said', () => {
    const { driver, log } = setUp();
    driver.observe(seen(planking(), PLANK_AT), byNobody);
    log.length = 0;
    const paused = act(planking(), { type: 'pause', now: PLANK_AT + 1_000 });
    driver.observe(seen(paused, PLANK_AT + 1_000), byNobody);
    expect(log).toEqual(['stop']);
    log.length = 0;
    const skipped = act(planking(), { type: 'skip', now: PLANK_AT + 2_000, step: 2 });
    driver.observe(seen(skipped, PLANK_AT + 2_000), byNobody);
    expect(log).toEqual(['stop', 'say March on the spot. 20 seconds.']);
    log.length = 0;
    const finished = act(skipped, { type: 'finish', now: PLANK_AT + 3_000 });
    driver.observe(seen(finished, PLANK_AT + 3_000), byNobody);
    expect(log).toEqual(['stop']);
  });

  it('stops when the person goes away, and says the step now when they are back', () => {
    const { driver, log } = setUp();
    driver.observe(seen(started(), START), byNobody);
    log.length = 0;
    driver.away();
    expect(log).toEqual(['stop']);
    // a tick already on its way as the app goes: nothing is said from off the screen
    driver.observe(seen(started(), START + 200), byNobody);
    expect(log).toEqual(['stop']);
    driver.back();
    driver.observe(seen(started(), START + 300_000), byNobody);
    expect(log).toEqual(['stop', 'stop', 'say Squats. 12.']);
  });

  it('stops when the voice is turned off, and begins afresh when it is on again', () => {
    const { driver, log } = setUp();
    driver.observe(seen(resting(), REST_AT), byNobody);
    driver.off();
    log.length = 0;
    driver.observe(seen(resting(), REST_AT + 10_000), byNobody);
    expect(log).toEqual(['stop', 'say Rest. 20 seconds left. Next, Plank.']);
  });
});

describe('the others in a room', () => {
  const finished = [{ key: 'b', name: 'Bob' }];
  const inRoom = (at: number, over: Partial<Seen>): Seen => ({
    ...seen(started(), at),
    finished: [],
    roomReadAt: at,
    ...over,
  });
  const observed = (as: SpeakAs) => {
    const { driver, said } = setUp();
    driver.observe(inRoom(START, {}), { as, writer: null });
    driver.observe(inRoom(START + 1_000, { finished }), { as, writer: null });
    return said.map((line) => line.text);
  };

  it('are named by one of the phone’s own voices', () => {
    expect(observed({ ...AS, voice: 'en-gb-x-rjs-local' })).toEqual([
      'Squats. 12.',
      'Bob has finished.',
    ]);
  });

  it('are not named for what they did while the person was away, however late it is read', () => {
    const ours = { as: { ...AS, voice: 'en-gb-x-rjs-local' }, writer: null };
    const { driver, said } = setUp();
    driver.observe(inRoom(START, {}), ours);
    driver.away();
    driver.back();
    const back = START + 300_000;
    // the first looks still have the room as it was read before
    driver.observe(inRoom(back, { roomReadAt: START }), ours);
    driver.observe(inRoom(back + 200, { roomReadAt: START }), ours);
    driver.observe(inRoom(back + 400, { finished }), ours);
    expect(said.map((line) => line.text)).toEqual(['Squats. 12.', 'Squats. 12.']);
    const both = [...finished, { key: 'a', name: 'Ann' }];
    driver.observe(inRoom(back + 9_000, { finished: both }), ours);
    expect(said.at(-1)?.text).toBe('Ann has finished.');
  });

  it('are never named to an engine left to choose its voice: it may send the words away', () => {
    expect(observed(AS)).toEqual(['Squats. 12.']);
  });
});

describe('the watch’s workout', () => {
  it('is said to be finished when the watch says so, once', () => {
    const { driver, log } = setUp();
    const last = act(planking(), { type: 'skip', now: PLANK_AT + 1_000, step: 2 });
    driver.observe(seen(last, PLANK_AT + 1_100), byNobody);
    log.length = 0;
    // over by its own clock here first, and then the watch's word of it
    driver.observe(seen(last, PLANK_AT + 21_100), byNobody);
    const over = act(last, { type: 'tick', now: PLANK_AT + 21_001 });
    driver.observe(seen(over, PLANK_AT + 21_400), byNobody);
    expect(log).toEqual(['stop', 'say Workout finished.']);
  });
});

describe('a workout an AI wrote', () => {
  it('says so with the first words, and only until it has been heard once', () => {
    const { driver, said } = setUp();
    driver.observe(seen(started(), START), byTrainer);
    expect(said.map((line) => line.text)).toEqual([`${NOTICE} Squats. 12.`]);
    said[0]?.said?.();
    driver.observe(seen(resting(), REST_AT), byTrainer);
    expect(said.at(-1)?.text).toBe('Rest. 30 seconds. Next, Plank.');
  });

  it('says it again with the next step when it was cut off', () => {
    const { driver, said } = setUp();
    driver.observe(seen(started(), START), byTrainer);
    driver.observe(seen(resting(), REST_AT), byTrainer);
    expect(said.at(-1)?.text).toBe(`${NOTICE} Rest. 30 seconds. Next, Plank.`);
  });

  it('is not said again when the player is left and come back to', () => {
    const told = new Set<number>();
    const first = setUp(told);
    first.driver.observe(seen(started(), START), byTrainer);
    first.said[0]?.said?.();
    const second = setUp(told);
    second.driver.observe(seen(started(), START + 5_000), byTrainer);
    expect(second.said.map((line) => line.text)).toEqual(['Squats. 12.']);
  });

  it('is said once more for another workout', () => {
    const { driver, said } = setUp(new Set([START]));
    const other = { ...started(), startedAt: START + 1 };
    driver.observe(seen(other, START + 1), byTrainer);
    expect(said[0]?.text).toBe(`${NOTICE} Squats. 12.`);
  });

  it('says nothing of an AI for one that came with the app', () => {
    const { driver, said } = setUp();
    driver.observe(seen(started(), START), byNobody);
    expect(said.map((line) => line.text)).toEqual(['Squats. 12.']);
  });
});
