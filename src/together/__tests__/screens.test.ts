// The room's wiring, read from its source (nothing here draws): the wording is asked for before
// opening or joining, a room's start tells nobody "training now", and the player knows no rooms.

import { readFileSync } from 'node:fs';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

const src = (file: string) => readFileSync(path.join(__dirname, '..', '..', file), 'utf8');

describe('training together on the screens', () => {
  it('asks for the wording first, at the button and at Join', () => {
    expect(src('together/TrainTogether.tsx')).toContain('more.first(begin)');
    expect(src('together/TrainTogether.tsx')).toContain('isSharedRefusal(error)');
    expect(src('together/RoomFoot.tsx')).toContain('more.first(join)');
    expect(src('together/use-room-actions.ts')).toContain('isSharedRefusal(error)');
  });

  it('sits under Start, shows its line in the player and who did it at the end', () => {
    expect(src('workouts/StartWorkout.tsx')).toContain('<TrainTogether input={input} />');
    expect(src('workouts/PlayerScreen.tsx')).toContain('<RoomLine');
    expect(src('workouts/FinishView.tsx')).toContain('<RoomFinish');
  });

  it('starts a room’s player without telling "training now"', () => {
    expect(src('together/use-begin.ts')).not.toContain('useTellTrainingNow');
    expect(src('together/use-begin.ts')).toContain('startWorkout(');
  });

  it('leaves the player’s reducer knowing nothing of rooms', () => {
    expect(src('workouts/player.ts')).not.toMatch(/together|room/i);
  });

  it('reports the room', () => {
    expect(src('together/RoomScreen.tsx')).toContain("kind: 'together', roomId: room.id");
  });
});
