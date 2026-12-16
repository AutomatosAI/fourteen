// A group as one member sees it (docs/api.md, GET /v1/groups/current). Other members are named by
// their memberId: a person's product id is never in it, theirs or anyone's. Every member sees the
// open invite (null when none is open), so any of them can share it; only the owner makes or
// cancels one (routes/invites.ts).
//
// `season` is THE current season (groups/current-season.ts) with its id and its state on the
// group's clock; `nextSeason` is the one to come while the current one is running, with its own
// targets and forfeit (the owner sets them with PATCH and `seasonId`), else null.

import type { Banter } from '../chat/banter.js';
import { inviteLinkOf } from '../invites/codes.js';
import type { OpenInvite } from '../invites/store.js';
import type { PersonId } from '../people/ids.js';
import { seasonStateOf, type SeasonState } from '../scoring/weeks.js';
import { nextOf } from './current-season.js';
import { seasonDays, targetsOf, type Targets } from './season.js';
import type { GroupState, Role, Season } from './store.js';

export type InviteView = Readonly<{ code: string; link: string; expiresAt: string }>;

export type MemberView = Readonly<{
  memberId: string;
  displayName: string;
  role: Role;
  joinedAt: string;
  you: boolean;
}>;

export type GroupView = Readonly<{
  id: string;
  name: string;
  timeZone: string;
  role: Role;
  banter: Banter;
  season: Readonly<{
    id: string;
    state: SeasonState;
    startsOn: string;
    endsOn: string;
    targets: Targets;
    forfeit: string | null;
    /** True for the warm-up the server runs until a season to come (groups/warm-up.ts). */
    warmUp: boolean;
  }>;
  /** The season to come while the current one is running, with its own targets and forfeit; null otherwise. */
  nextSeason: Readonly<{ id: string; startsOn: string; endsOn: string; targets: Targets; forfeit: string | null }> | null;
  members: readonly MemberView[];
  invite: InviteView | null;
  /** For the owner: the member who would become owner if they left now; null otherwise. */
  nextOwner: string | null;
}>;

export function inviteViewOf(invite: OpenInvite, linkBase: string): InviteView {
  return { code: invite.code, link: inviteLinkOf(linkBase, invite.code), expiresAt: invite.expiresAt.toISOString() };
}

/** The current member who would become owner if the owner left: the earliest joined, by memberId on a tie. */
export function nextOwnerOf(state: GroupState, owner: PersonId): string | null {
  const [next] = state.members
    .filter((member) => member.personId !== owner)
    .sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime() || (a.memberId < b.memberId ? -1 : 1));
  return next?.memberId ?? null;
}

/** A season's targets as the group sees them: the owner's numbers, or the proposed ones for its days. */
function seasonTargetsOf(state: GroupState, season: Season): Targets {
  const days = seasonDays(season.startsOn, season.endsOn) ?? 0;
  return targetsOf({ sessions: season.sessionsTarget, dryDays: season.dryDaysTarget }, state.members.length, days);
}

function nextSeasonOf(state: GroupState): GroupView['nextSeason'] {
  const next = nextOf({ today: state.today, current: state.season, all: state.seasons });
  if (next === null) return null;
  const { id, startsOn, endsOn, forfeit } = next;
  return { id, startsOn, endsOn, targets: seasonTargetsOf(state, next), forfeit };
}

export function groupViewOf(state: GroupState, viewer: PersonId, linkBase: string): GroupView {
  const role: Role = state.members.find((member) => member.personId === viewer)?.role ?? 'member';
  const targets = seasonTargetsOf(state, state.season);
  return {
    id: state.id,
    name: state.name,
    timeZone: state.timeZone,
    role,
    banter: state.banter,
    season: {
      id: state.season.id,
      state: seasonStateOf(state.season, state.today),
      startsOn: state.season.startsOn,
      endsOn: state.season.endsOn,
      targets,
      forfeit: state.season.forfeit,
      warmUp: state.season.warmUp,
    },
    nextSeason: nextSeasonOf(state),
    members: state.members.map((member) => ({
      memberId: member.memberId,
      displayName: member.displayName,
      role: member.role,
      joinedAt: member.joinedAt.toISOString(),
      you: member.personId === viewer,
    })),
    invite: state.invite === null ? null : inviteViewOf(state.invite, linkBase),
    nextOwner: role === 'owner' ? nextOwnerOf(state, viewer) : null,
  };
}
