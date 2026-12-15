// What the owner can do with the group's seasons (PRD-002 US-201), from GET /v1/groups/current and
// the group's date. Pure. Members get none of these: only the owner adds, changes or starts one.
//
// - Start a warm-up now: while the current season is still to come with none running before it
//   (season `before`, no next one): before the group's first season, and again in the gap once an
//   earlier warm-up has ended. From today to the day before it (season-choices.ts warmUpFor); not
//   offered when fewer than two days are left.
//
// Also here, for Group settings: the next season's own targets and forfeit (every member reads
// them), and which dates sheet is open, worked out again from the actions as they stand.
// - Next season: while a season runs with none to come (from the day after it ends), or once it has
//   ended (from today).
// - Change the dates: of the season that has not started (the current one while it is `before`, or
//   the next one), from the first day free.

import { addDays } from '../lib/calendar';
import type { Group, SeasonTerms } from './schemas';
import type { SeasonDates } from './season';
import { warmUpFor } from './season-choices';

export type DatesChange = Readonly<{ seasonId: string; dates: SeasonDates; firstFree: string }>;

export type SeasonActions = Readonly<{
  /** The warm-up's dates, or null when it is not offered. */
  warmUp: SeasonDates | null;
  /** The first day the next season can start, or null when none can be added now. */
  addNextFrom: string | null;
  /** The season whose dates can change, or null. */
  change: DatesChange | null;
}>;

export const NO_ACTIONS: SeasonActions = Object.freeze({
  warmUp: null,
  addNextFrom: null,
  change: null,
});

const later = (a: string, b: string) => (a > b ? a : b);

function changeOf(group: Group, today: string): DatesChange | null {
  const { season, nextSeason } = group;
  if (season.state === 'before' && season.id) {
    return {
      seasonId: season.id,
      dates: { startsOn: season.startsOn, endsOn: season.endsOn },
      firstFree: today,
    };
  }
  if (nextSeason) {
    return {
      seasonId: nextSeason.id,
      dates: { startsOn: nextSeason.startsOn, endsOn: nextSeason.endsOn },
      firstFree: later(today, addDays(season.endsOn, 1)),
    };
  }
  return null;
}

function addNextFromOf(group: Group, today: string): string | null {
  if (group.nextSeason) return null;
  if (group.season.state === 'running') return later(today, addDays(group.season.endsOn, 1));
  return group.season.state === 'ended' ? today : null;
}

/** The owner's season actions on the group's `today`; none for a member. */
export function seasonActionsOf(group: Group, today: string): SeasonActions {
  if (group.role !== 'owner' || !group.season.id || !group.season.state) return NO_ACTIONS;
  const onlyToCome = group.season.state === 'before' && !group.nextSeason;
  return {
    warmUp: onlyToCome ? warmUpFor(today, group.season) : null,
    addNextFrom: addNextFromOf(group, today),
    change: changeOf(group, today),
  };
}

/** The next season's targets and forfeit, or null when there is none or the server is older. */
export function nextTermsOf(group: Group): SeasonTerms | null {
  const next = group.nextSeason;
  if (!next?.targets) return null;
  return { targets: next.targets, forfeit: next.forfeit ?? null };
}

/** The owner's sheet that is open in Group settings' seasons card. */
export type OpenSheet = 'warmUp' | 'next' | 'change';

/** What the dates sheet is for. */
export type DatesEditing =
  | Readonly<{ kind: 'next'; firstFree: string }>
  | Readonly<{ kind: 'change'; seasonId: string; firstFree: string }>;

/** The dates sheet's work for what is open, from the actions as they stand now; null when none. */
export function datesEditingOf(
  open: OpenSheet | null,
  actions: SeasonActions,
): DatesEditing | null {
  if (open === 'next' && actions.addNextFrom !== null) {
    return { kind: 'next', firstFree: actions.addNextFrom };
  }
  if (open === 'change' && actions.change !== null) {
    const { seasonId, firstFree } = actions.change;
    return { kind: 'change', seasonId, firstFree };
  }
  return null;
}

/** Whether the open sheet is still offered: once it is not, the card closes it. */
export function stillOffered(open: OpenSheet | null, actions: SeasonActions): boolean {
  if (open === null) return true;
  return open === 'warmUp' ? actions.warmUp !== null : datesEditingOf(open, actions) !== null;
}
