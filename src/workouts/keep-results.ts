// What a finished workout leaves on the phone (PRD-004 US-412; results.ts), in the encrypted store
// alone: whether every rep of each move was done, beside its kilos (src/lifted), and for a
// programme's session that it was done and whether it was a hit (src/programmes/steps). Called once,
// as the workout ends (use-player.ts). Nothing is sent.

import { localDateOf } from '../lib/local-day';
import { keepEveryRep } from '../lifted/use-lifted';
import { noteFinished } from '../programmes/steps/use-steps';
import type { Player } from './player';
import { isHit, moveResults } from './results';

export function keepResults(player: Player): void {
  keepEveryRep(moveResults(player), player.startedAt);
  if (player.programme === null) return;
  noteFinished({
    ...player.programme,
    hit: isHit(player),
    day: localDateOf(new Date(player.startedAt)),
    now: player.finishedAt ?? player.touchedAt,
  });
}
