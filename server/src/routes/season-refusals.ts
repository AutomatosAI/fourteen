// A season change's refusal (groups/season-changes.ts) as the failure the app is answered with,
// for the season routes (routes/seasons.ts) and PATCH /v1/groups/current (routes/groups.ts).

import {
  ownerOnly,
  seasonDatePassed,
  seasonEnded,
  seasonNotFound,
  seasonOverlaps,
  seasonStarted,
  seasonWaiting,
  type Failure,
} from '../http/failure.js';
import { SeasonRefusal, type SeasonRefusalReason } from '../groups/season-changes.js';

const REFUSALS: Readonly<Record<SeasonRefusalReason, () => Failure>> = {
  owner_only: ownerOnly,
  before_today: seasonDatePassed,
  season_ended: seasonEnded,
  season_overlaps: seasonOverlaps,
  season_waiting: seasonWaiting,
  season_started: seasonStarted,
  season_not_found: seasonNotFound,
};

/** The work's answer; a SeasonRefusal as its failure; anything else thrown on. */
export async function refusedOr<T>(work: Promise<T>): Promise<T> {
  try {
    return await work;
  } catch (error) {
    throw error instanceof SeasonRefusal ? REFUSALS[error.reason]() : error;
  }
}
