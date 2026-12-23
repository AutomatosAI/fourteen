// The watch's workout as the iPhone shows it and acts on it (docs/watch-link.md, "One workout, two
// devices"). The iPhone works its clocks out with the player's own reducer, so a rest ends on both at
// once; only the watch ends the workout, so the last step stays on screen here until the watch says it
// is over. An action goes to whichever device has the workout: this one's own player, or the watch,
// asked now or refused now. Pure over its ports; shown-player.ts wires the app's.

import type { Body } from './messages';
import type { Asked } from './port';
import { askedWords } from './strings';
import { playerReducer, type Player, type PlayerAction } from '../workouts/player';

/** The watch's workout at `now`, never over before the watch has said so. */
export function seenAt(player: Player, now: number): Player {
  const seen = playerReducer(player, { type: 'tick', now });
  if (player.finishedAt !== null || seen.finishedAt === null) return seen;
  return playerReducer(player, { type: 'tick', now: seen.finishedAt - 1 });
}

export type ActPorts = Readonly<{
  own: () => Player | null;
  act: (make: (now: number) => PlayerAction) => void;
  /** Whether the watch has a workout under way. */
  onWatch: () => boolean;
  ask: (act: Pick<Body<'act'>, 'action' | 'step'>) => Promise<Asked>;
  now: () => number;
  /** What to say when the watch did not do it. */
  say: (words: string) => void;
}>;

/** One action on the workout on screen. The iPhone's own comes first, as it does on screen. */
export async function actOn(ports: ActPorts, make: (now: number) => PlayerAction): Promise<void> {
  if (ports.own() !== null || !ports.onWatch()) return ports.act(make);
  const action = make(ports.now());
  // its clock is the watch's: there is nothing to ask
  if (action.type === 'tick') return;
  const step = action.type === 'done' || action.type === 'skip' ? action.step : null;
  const words = askedWords(await ports.ask({ action: action.type, step }));
  if (words !== null) ports.say(words);
}
