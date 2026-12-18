// The person's own switches (signed in, behind the consent gate). docs/api.md, "What the group sees"
// and "Push".
//
// GET/PUT /v1/me/sharing         { checkIns, dryDays, tellOnCheckIn, tellOnStart, steppedBack, weight,
//                                steps, distance, league, goal }: kept on
//                                the membership (404 no_group). A PUT takes the first three, and
//                                `tellOnStart` and `steppedBack` when they are sent (left out: as they
//                                were); turning `tellOnStart` on needs the wording that names it (403
//                                more_consent_required, consent/more.ts); `weight` is
//                                what the person shares (routes/weight-share.ts), read only: a PUT
//                                that carries it is 400; `steps` and `distance` whether the person
//                                shares them (routes/activity-share.ts), read only the same way; `league` whether they count for their
//                                group's team (routes/leagues.ts) and `goal` whether they add to its
//                                goal (routes/goal.ts), read only too. These are the person's own switches as they
//                                set them: what others see of them is groups/sharing.ts.
// GET/PUT /v1/me/notifications   { friendsCheckIns, friendsTrainingNow, quietHours, muted }: all but
//                                `muted` kept on the person, `muted` on the membership (false with no group; a PUT of
//                                true with no group is 404 no_group).
//
// Sharing, Step back, the shared percent and `muted` are of the group `?group=` names (docs/api.md,
// "More than one group"): a GET unnamed reads the group joined first; a write unnamed by a person in
// several is 400 group_needed.
//
// A notifications PUT takes every field but `friendsTrainingNow`, which left out stays as it is (an
// older app does not know it). Each PUT answers its GET's shape. Nothing is logged but the
// event: never a switch, never a percent.

import type { Request, Response } from 'express';
import { z } from 'zod';

import { refuseWithoutMoreConsent } from '../consent/more.js';
import type { AppDeps } from '../deps.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { noGroup } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import type { Sharing } from '../groups/store.js';
import type { PersonId } from '../people/ids.js';
import type { PersonSettings, Quiet } from '../push/store.js';
import { percentOf } from '../weight/counts.js';
import { mineOrRefuse, type Mine } from './groups.js';
import { asRead, chosenOf, groupAskOf, type GroupAsk } from './which-group.js';

type Deps = Pick<AppDeps, 'groups' | 'push' | 'weights' | 'activity' | 'leagues' | 'goals' | 'consents' | 'log' | 'now'>;

const SharingBody = z.strictObject({
  checkIns: z.boolean(),
  dryDays: z.boolean(),
  tellOnCheckIn: z.boolean(),
  tellOnStart: z.boolean().optional(),
  steppedBack: z.boolean().optional(),
});

const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;
const MINUTES_AN_HOUR = 60;
const clock = z.string().regex(CLOCK);

const NotificationsBody = z.strictObject({
  friendsCheckIns: z.boolean(),
  friendsTrainingNow: z.boolean().optional(),
  quietHours: z
    .strictObject({ from: clock, to: clock })
    .refine((window) => window.from !== window.to)
    .nullable(),
  muted: z.boolean(),
});

type Notifications = Required<z.infer<typeof NotificationsBody>>;

/** "22:00" as minutes of the day. */
export function minutesOf(time: string): number {
  const [, hours = '0', minutes = '0'] = CLOCK.exec(time) ?? [];
  return Number(hours) * MINUTES_AN_HOUR + Number(minutes);
}

/** Minutes of the day as "07:00". */
export function clockOf(minutes: number): string {
  const pad = (value: number): string => String(value).padStart(2, '0');
  return `${pad(Math.floor(minutes / MINUTES_AN_HOUR))}:${pad(minutes % MINUTES_AN_HOUR)}`;
}

function quietOf(window: Notifications['quietHours']): Quiet {
  return window === null ? null : { from: minutesOf(window.from), to: minutesOf(window.to) };
}

function viewOf(settings: PersonSettings, muted: boolean): Notifications {
  const { quiet } = settings;
  return {
    friendsCheckIns: settings.friendsCheckIns,
    friendsTrainingNow: settings.friendsTrainingNow,
    quietHours: quiet === null ? null : { from: clockOf(quiet.from), to: clockOf(quiet.to) },
    muted,
  };
}

type SharingView = Sharing &
  Readonly<{
    steppedBack: boolean;
    weight: Readonly<{ counts: number }> | null;
    steps: boolean;
    distance: boolean;
    /** They said "Count me in" for their group's team in its league. */
    league: boolean;
    /** They add their figure to the group's goal. */
    goal: boolean;
  }>;

/** The person's own switches as they set them, Step back, the percent they share in the current
 * season (the figure that counts) or null, whether they share their steps and their distance, and
 * whether they count in the league and add to the goal. */
async function sharingViewOf(deps: Deps, mine: Mine): Promise<SharingView> {
  const { state, me } = mine;
  const share = await deps.weights.shareOf(me.memberId, state.season.id);
  const kinds = await deps.activity.kindsOf(me.memberId);
  return {
    checkIns: me.switches.checkIns,
    dryDays: me.switches.dryDays,
    tellOnCheckIn: me.switches.tellOnCheckIn,
    tellOnStart: me.switches.tellOnStart,
    steppedBack: me.steppedBack,
    weight: share === null ? null : { counts: percentOf(share.counts) },
    steps: kinds.includes('steps'),
    distance: kinds.includes('distance'),
    league: await deps.leagues.countsNow(me.memberId),
    goal: await deps.goals.sharesIn(me.memberId, state.season.id),
  };
}

export function getSharing(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    res.status(200).json(await sharingViewOf(deps, await mineOrRefuse(deps, personOf(res), groupAskOf(req))));
  };
}

export function putSharing(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const change = bodyOf(SharingBody, req);
    const ask = groupAskOf(req);
    const person = personOf(res);
    const { state, me } = await mineOrRefuse(deps, person, ask);
    if (change.tellOnStart === true && !me.switches.tellOnStart) await refuseWithoutMoreConsent(deps, person.id);
    await deps.groups.setSharing(me.memberId, change, deps.now());
    deps.log.info('sharing.set', { person: person.id, group: state.id, requestId: requestIdOf(res) });
    res.status(200).json(await sharingViewOf(deps, await mineOrRefuse(deps, person, asRead(ask))));
  };
}

/** The person's mute of the group the ask means: false in none; 404 no_group for a group named that
 * is not theirs, 400 group_needed for a write unnamed by a person in several. */
async function mutedOf(deps: Deps, personId: PersonId, ask: GroupAsk): Promise<Readonly<{ memberId: string | null; muted: boolean }>> {
  const memberships = await deps.groups.membershipsOf(personId);
  if (memberships.length === 0 && ask.groupId === null) return { memberId: null, muted: false };
  const membership = chosenOf(memberships, ask);
  const state = await deps.groups.stateOf(membership.groupId, deps.now());
  const me = state.members.find((member) => member.personId === personId);
  return me === undefined ? { memberId: null, muted: false } : { memberId: me.memberId, muted: me.muted };
}

export function getNotifications(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const ask = groupAskOf(req);
    const person = personOf(res);
    const [settings, mute] = await Promise.all([deps.push.store.settingsOf(person.id), mutedOf(deps, person.id, ask)]);
    res.status(200).json(viewOf(settings, mute.muted));
  };
}

export function putNotifications(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const body = bodyOf(NotificationsBody, req);
    const ask = groupAskOf(req);
    const person = personOf(res);
    const mute = await mutedOf(deps, person.id, ask);
    if (mute.memberId === null && body.muted) throw noGroup();
    const { friendsCheckIns, friendsTrainingNow } = body;
    const settings = await deps.push.store.setSettings(person.id, { friendsCheckIns, friendsTrainingNow, quiet: quietOf(body.quietHours) });
    if (mute.memberId !== null) await deps.groups.setMuted(mute.memberId, body.muted);
    deps.log.info('notifications.set', { person: person.id, requestId: requestIdOf(res) });
    res.status(200).json(viewOf(settings, body.muted));
  };
}
