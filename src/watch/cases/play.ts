// How the player's cases are played (player-cases.ts): a made-up workout begun at one moment and the
// real reducer's answer to each action. Nothing here works out a result.

import {
  playerReducer,
  startPlayer,
  type Player,
  type PlayerAction,
  type ProgrammeSession,
} from '../../workouts/player';
import { CASE_WORKOUTS, type CaseWorkout } from './workouts';

export const S = 1000;
export const MIN = 60 * S;
export const HOUR = 60 * MIN;
export const T0 = Date.UTC(2027, 1, 1, 18, 5);

export type CaseState = Readonly<Omit<Player, 'workout'> & { workout: CaseWorkout }>;
/** A player and the name its workout has in the file. */
export type Played = Readonly<{ workout: CaseWorkout; player: Player }>;
export const stateOf = ({ workout, player }: Played): CaseState => ({ ...player, workout });

export const begin = (workout: CaseWorkout, now = T0, programme?: ProgrammeSession): Played => ({
  workout,
  player: startPlayer({
    itemId: 'app-x',
    type: 'strength',
    workout: CASE_WORKOUTS[workout],
    now,
    ...(programme === undefined ? {} : { programme }),
  }),
});

const does = ({ workout, player }: Played, action: PlayerAction): Played => ({
  workout,
  player: playerReducer(player, action),
});
export const after = (from: Played, ...actions: PlayerAction[]): Played =>
  actions.reduce(does, from);

/** A moment so many seconds into the workout. */
export const at = (seconds: number) => T0 + seconds * S;
