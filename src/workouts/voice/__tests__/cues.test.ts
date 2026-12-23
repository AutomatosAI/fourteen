// What the voice says (PRD-009 US-905), from the player before to the player now.

import { describe, expect, it } from 'vitest';

import { cuesFor, type Seen } from '../cues';
import { act, PLANK_AT, planking, REST_AT, resting, START, started } from './fixtures';
import type { Player } from '../../player';

const seen = (player: Player, at: number, over: Partial<Seen> = {}): Seen => ({
  player,
  at,
  finished: null,
  ...over,
});
const words = (before: Seen | null, now: Seen) => cuesFor(before, now).lines.map((l) => l.text);

/** Watches a player every 200 ms between two moments, as the screen does, and hears it all. */
function watched(player: Player, from: number, to: number): readonly string[] {
  let before = seen(player, from);
  const heard: string[] = [];
  for (let at = from + 200; at <= to; at += 200) {
    const now = seen(player, at);
    heard.push(...words(before, now));
    before = now;
  }
  return heard;
}

describe('the step', () => {
  it('says the move and how much of it when the voice begins', () => {
    const said = cuesFor(null, seen(started(), START));
    expect(said.cut).toBe(true);
    expect(said.lines).toEqual([{ kind: 'step', text: 'Squats. 12.', due: START }]);
  });

  it('never says the note, which is about the person’s own body', () => {
    expect(words(null, seen(started(), START)).join(' ')).not.toContain('heels');
  });

  it('says a rest with its length and what is next, cutting what was being said', () => {
    const said = cuesFor(seen(started(), START + 900), seen(resting(), REST_AT));
    expect(said.cut).toBe(true);
    expect(said.lines.map((l) => l.text)).toEqual(['Rest. 30 seconds. Next, Plank.']);
  });

  it('says a timed move with its length', () => {
    expect(words(seen(resting(), START + 1_900), seen(planking(), PLANK_AT))).toEqual([
      'Plank. 40 seconds.',
    ]);
  });

  it('says the next step when a clock runs out, though the screen has not ticked yet', () => {
    const rest = resting();
    const end = REST_AT + 30_000;
    expect(words(seen(rest, end - 100), seen(rest, end + 100))).toEqual(['Plank. 40 seconds.']);
  });

  it('cuts on a skip and says where the person now is', () => {
    const skipped = act(planking(), { type: 'skip', now: PLANK_AT + 3_000, step: 2 });
    const said = cuesFor(seen(planking(), PLANK_AT + 2_900), seen(skipped, PLANK_AT + 3_000));
    expect(said.cut).toBe(true);
    expect(said.lines.map((l) => l.text)).toEqual(['March on the spot. 20 seconds.']);
  });

  it('says what is left when joined in the middle of a step', () => {
    expect(words(null, seen(planking(), PLANK_AT + 25_000))).toEqual(['Plank. 15 seconds left.']);
    expect(words(null, seen(resting(), REST_AT + 10_000))).toEqual([
      'Rest. 20 seconds left. Next, Plank.',
    ]);
  });

  it('says nothing twice for a step that has not changed', () => {
    expect(cuesFor(seen(started(), START), seen(started(), START + 200))).toEqual({
      cut: false,
      lines: [],
    });
  });

  it('says the step now after five minutes away, not the five missed', () => {
    const before = seen(resting(), REST_AT, { away: true });
    const said = cuesFor(before, seen(resting(), REST_AT + 300_000));
    // the rest and Plank and the march have all run out: the workout is over, long ago
    expect(said.lines).toEqual([]);
    const rep = seen(started(), START, { away: true });
    expect(words(rep, seen(started(), START + 300_000))).toEqual(['Squats. 12.']);
  });

  it('says the one step a long absence has come to', () => {
    const before = seen(resting(), REST_AT + 100, { away: true });
    expect(words(before, seen(resting(), REST_AT + 75_000))).toEqual([
      'March on the spot. 15 seconds left.',
    ]);
  });

  it('takes another workout as new', () => {
    const other = { ...started(), startedAt: START + 60_000 };
    const said = cuesFor(seen(planking(), PLANK_AT), seen(other, START + 60_000));
    expect(said.cut).toBe(true);
    expect(said.lines.map((l) => l.text)).toEqual(['Squats. 12.']);
  });
});

describe('halfway and the last three seconds', () => {
  it('says Halfway once on a timed move of 40 seconds or more, then counts 3, 2, 1', () => {
    expect(watched(planking(), PLANK_AT, PLANK_AT + 39_800)).toEqual(['Halfway.', '3', '2', '1']);
  });

  it('has no Halfway under 40 seconds, or on a rest, and still counts', () => {
    const march = act(planking(), { type: 'skip', now: PLANK_AT + 1_000, step: 2 });
    expect(watched(march, PLANK_AT + 1_000, PLANK_AT + 20_800)).toEqual(['3', '2', '1']);
    expect(watched(resting(), REST_AT, REST_AT + 29_800)).toEqual(['3', '2', '1']);
  });

  it('has no count on a move in reps', () => {
    expect(watched(started(), START, START + 60_000)).toEqual([]);
  });

  it('dates each cue at the moment it fell due', () => {
    const before = seen(planking(), PLANK_AT + 36_900);
    expect(cuesFor(before, seen(planking(), PLANK_AT + 37_100)).lines).toEqual([
      { kind: 'count', text: '3', due: PLANK_AT + 37_000 },
    ]);
  });

  it('drops a cue more than a second and a half late', () => {
    const before = seen(planking(), PLANK_AT + 19_000);
    expect(words(before, seen(planking(), PLANK_AT + 21_500))).toEqual(['Halfway.']);
    expect(words(before, seen(planking(), PLANK_AT + 21_600))).toEqual([]);
  });

  it('says only the latest of the counts missed together', () => {
    const before = seen(planking(), PLANK_AT + 36_000);
    expect(words(before, seen(planking(), PLANK_AT + 39_200))).toEqual(['1']);
  });
});

describe('a pause', () => {
  const paused = () => act(planking(), { type: 'pause', now: PLANK_AT + 10_000 });

  it('cuts, and says nothing while paused', () => {
    const said = cuesFor(seen(planking(), PLANK_AT + 9_900), seen(paused(), PLANK_AT + 10_000));
    expect(said).toEqual({ cut: true, lines: [] });
    expect(cuesFor(seen(paused(), PLANK_AT + 10_000), seen(paused(), PLANK_AT + 90_000))).toEqual({
      cut: false,
      lines: [],
    });
    expect(words(null, seen(paused(), PLANK_AT + 90_000))).toEqual([]);
  });

  it('says where the person is on carrying on, and keeps the count true', () => {
    const resumed = act(paused(), { type: 'resume', now: PLANK_AT + 70_000 });
    const before = seen(paused(), PLANK_AT + 69_000);
    expect(words(before, seen(resumed, PLANK_AT + 70_000))).toEqual(['Plank. 30 seconds left.']);
    expect(watched(resumed, PLANK_AT + 70_000, PLANK_AT + 99_800)).toEqual([
      'Halfway.',
      '3',
      '2',
      '1',
    ]);
  });
});

describe('the finish', () => {
  const march = () => act(planking(), { type: 'skip', now: PLANK_AT + 1_000, step: 2 });
  const END = PLANK_AT + 21_000;

  it('says the workout is finished when its last step ends', () => {
    const said = cuesFor(seen(march(), END - 100), seen(march(), END + 100));
    expect(said.cut).toBe(true);
    expect(said.lines).toEqual([{ kind: 'finish', text: 'Workout finished.', due: END }]);
  });

  it('cuts without a word when the person finishes early', () => {
    const early = act(planking(), { type: 'finish', now: PLANK_AT + 5_000 });
    const said = cuesFor(seen(planking(), PLANK_AT + 4_900), seen(early, PLANK_AT + 5_000));
    expect(said).toEqual({ cut: true, lines: [] });
  });

  it('is not said late, or for a workout opened already finished', () => {
    expect(words(seen(march(), END - 100), seen(march(), END + 5_000))).toEqual([]);
    const done = act(march(), { type: 'tick', now: END + 1 });
    expect(words(null, seen(done, END + 10))).toEqual([]);
    expect(cuesFor(seen(done, END + 10), seen(done, END + 200))).toEqual({
      cut: false,
      lines: [],
    });
  });
});

describe('a room', () => {
  const bob = { key: 'bob', name: 'Bob' };
  const ann = { key: 'ann', name: 'Ann' };
  const at = (finished: Seen['finished'], when = START) => seen(started(), when, { finished });

  it('has one line when someone finishes', () => {
    expect(words(at([]), at([bob]))).toEqual(['Bob has finished.']);
    expect(words(at([bob]), at([bob, ann]))).toEqual(['Ann has finished.']);
    expect(words(at([]), at([bob, ann]))).toEqual(['Bob and Ann have finished.']);
    expect(words(at([bob]), at([bob]))).toEqual([]);
  });

  it('says nothing of who had finished before the room was first read', () => {
    expect(words(at(null), at([bob]))).toEqual([]);
    expect(words(null, at([bob]))).toEqual(['Squats. 12.']);
  });

  it('keeps quiet about who finished while the person was away or paused', () => {
    expect(words(seen(started(), START, { finished: [], away: true }), at([bob]))).toEqual([
      'Squats. 12.',
    ]);
    const paused = act(started(), { type: 'pause', now: START });
    const before = seen(paused, START, { finished: [] });
    expect(words(before, seen(paused, START + 100, { finished: [bob] }))).toEqual([]);
  });

  it('never says a time', () => {
    expect(words(at([]), at([bob])).join(' ')).not.toMatch(/\d|minute|second/);
  });
});
