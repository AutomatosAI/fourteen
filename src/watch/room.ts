// What the others in a room show on the wrist (docs/watch-link.md, `room`): an input of the link's own.
// Whoever holds the room (src/together/use-room-for-watch.ts) hands it in; without one it is null, and
// nothing of a room crosses. Of each of the others there is an initial, a state, a step and how many: no name, no id and
// no minutes. The person themself is left out. Pure.

import { GROUP_MOST } from '../group/schemas';
import type { PersonState, Room } from '../together/schemas';
import type { Body } from './messages';
import { initialToSend } from './messages-bodies';

export type RoomInput = Readonly<{
  /** False while the iPhone has no signal: the others' marks go grey. */
  live: boolean;
  people: readonly Readonly<{
    displayName: string;
    you: boolean;
    state: PersonState;
    step: number;
    steps: number;
  }>[];
}>;

/** Of a room as the server answers it, what the link needs. */
export function roomInputOf({ people }: Pick<Room, 'people'>, live: boolean): RoomInput {
  return {
    live,
    people: people.map(({ member, state, step, steps }) => {
      const { displayName, you } = member;
      return { displayName, you, state, step, steps };
    }),
  };
}

export function roomBody(run: string, room: RoomInput): Body<'room'> {
  const others = room.people.filter((person) => !person.you).slice(0, GROUP_MOST - 1);
  return {
    run,
    live: room.live,
    people: others.map(({ displayName, state, step, steps }) => ({
      initial: initialToSend(displayName),
      state,
      step: Math.min(step, steps),
      steps,
    })),
  };
}
