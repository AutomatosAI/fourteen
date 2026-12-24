// Where the watch is joined to the iPhone's screens, read from the source (nothing here draws): what
// tells it, what shows its workout and acts on it, and the words before everything on it is cleared.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import examples from '../../../server/contract/together.json';
import { isStreamed, noteStream } from '../../together/streams';
import { RoomSchema } from '../../together/schemas';
import { roomBody, roomInputOf } from '../room';

const src = (file: string) => readFileSync(path.join(__dirname, '..', '..', file), 'utf8');

describe('what tells the watch', () => {
  it('is in the signed-in gate, and in the gate when nobody is signed in', () => {
    const gate = src('app-state/AppGate.tsx');
    expect(gate).toContain('<WatchLink sessionId={sessionId} />');
    expect(gate).toContain("useWatchSignedOut(access.kind === 'signed_out');");
  });

  it('is a dry answer given here, once it is kept or the server has it', () => {
    const answer = src('today/use-dry-answer.ts');
    expect(answer.indexOf('setWaiting(answered.waiting)')).toBeGreaterThan(0);
    expect(answer.indexOf('appWatchLink().refresh()')).toBeGreaterThan(
      answer.indexOf('setWaiting(answered.waiting)'),
    );
  });

  it('is the room, only while a watch is there', () => {
    expect(src('watch/WatchLink.tsx')).toMatch(
      /function ForTheWatch\(\) \{[^}]*useWatchRoom\(useRoomForWatch\(\)\);/,
    );
    expect(src('watch/WatchLink.tsx')).toContain('useWatch().ready ? <ForTheWatch /> : null');
  });
});

describe('the watch’s workout on the iPhone', () => {
  it('is in the player and in "Carry on", acted on by asking', () => {
    const player = src('workouts/PlayerScreen.tsx');
    expect(player).toContain('const player = useShownPlayer();');
    expect(player).toContain('actOnShown as actOnWorkout');
    expect(player).toContain('<OnWatchLine />');
    const card = src('workouts/CarryOnCard.tsx');
    expect(card).toContain('const player = useShownPlayer();');
    // only the watch puts its own away
    expect(card).toMatch(/\{isWatchs \? null : \(\s*<Button\s+label=\{CARRY_ON_COPY\.putAway\}/);
  });

  it('never offers a check-in: only this phone’s own workout reaches the finish', () => {
    expect(src('watch/shown-player.ts')).toContain('onWatch?.finishedAt === null ? onWatch : null');
    expect(src('workouts/FinishView.tsx')).toContain("offer.kind === 'offer' && !isSaved");
  });

  it('is asked about before anything on the iPhone takes its place', () => {
    // Start, Train together, Join and a room that begins: none looks at this phone's player alone
    const starts = ['workouts/StartWorkout', 'together/TrainTogether', 'together/RoomFoot'];
    starts.forEach((file) => {
      expect(src(`${file}.tsx`)).toContain('= useShownPlayer();');
      expect(src(`${file}.tsx`)).not.toContain('usePlayer()');
    });
    expect(src('together/use-begin.ts')).toContain(
      'roomsPlayer(link, useShownPlayer(), useOnWatch())',
    );
    expect(src('together/RoomScreen.tsx')).toContain(
      'roomsPlayer(useRoomLink(), useShownPlayer(), useOnWatch())',
    );
  });

  it('is told to the room from wherever the person’s progress is', () => {
    expect(src('together/use-room-progress.ts')).toContain(
      'roomsPlayer(link, usePlayer(), useOnWatch())',
    );
  });
});

describe('the words', () => {
  it('before leaving say that the watch is cleared, and only when there is one', () => {
    expect(src('settings/SettingsScreen.tsx')).toMatch(
      /<SignOutButton \/>\s*<WatchClearedLine \/>/,
    );
    expect(src('erase/DeleteAllScreen.tsx')).toContain('<WatchClearedLine />');
    // leaving one group of several clears nothing, whoever else is in it
    expect(src('leaving/LeaveSheet.tsx')).toContain('{props.only ? <WatchClearedLine /> : null}');
    expect(src('group/settings/ForYouCard.tsx')).toContain('only={!several}');
    expect(
      src('watch/WatchWords.tsx').match(/if \(!useWatch\(\)\.ready\) return null;/g),
    ).toHaveLength(2);
  });

  it('beside Start say that the watch runs one workout, once on a page', () => {
    expect(src('workouts/StartWorkout.tsx')).toContain(
      '{togetherLine === false ? null : <OneWorkoutLine />}',
    );
  });
});

describe('the room read for the wrist', () => {
  const room = RoomSchema.parse(examples.rooms.going);

  it('hands over the others by initial, a state and a count, and nothing else of them', () => {
    const body = roomBody('run-1', roomInputOf(room, true));
    expect(body.live).toBe(true);
    expect(body.people).toHaveLength(room.people.filter(({ member }) => !member.you).length);
    body.people.forEach((person) =>
      expect(Object.keys(person).sort()).toEqual(['initial', 'state', 'step', 'steps']),
    );
    expect(JSON.stringify(body)).not.toMatch(/Tom|Bob|memberId/);
  });

  const gone: (() => void)[] = [];
  afterEach(() => gone.splice(0).forEach((end) => end()));

  it('goes by a screen’s stream of that room alone, until the last of them has gone', () => {
    const first = noteStream('r1');
    const second = noteStream('r1');
    gone.push(first, second);
    expect([isStreamed('r1'), isStreamed('r2')]).toEqual([true, false]);
    first();
    expect(isStreamed('r1')).toBe(true);
    second();
    expect(isStreamed('r1')).toBe(false);
  });

  it('opens no stream of its own', () => {
    expect(src('together/use-room-for-watch.ts')).not.toMatch(/useRoomLive|useRoom\(/);
  });
});
