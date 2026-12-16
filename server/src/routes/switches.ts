// The person's own switches (signed in, behind the consent gate). docs/api.md, "What the group sees"
// and "Push".
//
// GET/PUT /v1/me/sharing         { checkIns, dryDays, tellOnCheckIn }: kept on the membership
//                                (404 no_group).
// GET/PUT /v1/me/notifications   { friendsCheckIns, quietHours, muted }: the first two kept on the
//                                person, `muted` on the membership (false with no group; a PUT of
//                                true with no group is 404 no_group).
//
// Sharing and `muted` are of the group `?group=` names (docs/api.md, "More than one group"): a GET
// unnamed reads the group joined first; a PUT unnamed by a person in several is 400 group_needed.
//
// A PUT takes every field and answers the same shape. Nothing is logged but the event.

import type { Request, Response } from 'express';
import { z } from 'zod';

import type { AppDeps } from '../deps.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { noGroup } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import type { Sharing } from '../groups/store.js';
import type { PersonId } from '../people/ids.js';
import type { PersonSettings, Quiet } from '../push/store.js';
import { mineOrRefuse } from './groups.js';
import { chosenOf, groupAskOf, type GroupAsk } from './which-group.js';

type Deps = Pick<AppDeps, 'groups' | 'push' | 'log' | 'now'>;

const SharingBody = z.strictObject({ checkIns: z.boolean(), dryDays: z.boolean(), tellOnCheckIn: z.boolean() });

const CLOCK = /^([01]\d|2[0-3]):([0-5]\d)$/;
const MINUTES_AN_HOUR = 60;
const clock = z.string().regex(CLOCK);

const NotificationsBody = z.strictObject({
  friendsCheckIns: z.boolean(),
  quietHours: z
    .strictObject({ from: clock, to: clock })
    .refine((window) => window.from !== window.to)
    .nullable(),
  muted: z.boolean(),
});

type Notifications = z.infer<typeof NotificationsBody>;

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
    quietHours: quiet === null ? null : { from: clockOf(quiet.from), to: clockOf(quiet.to) },
    muted,
  };
}

const sharingViewOf = (sharing: Sharing): Sharing => ({
  checkIns: sharing.checkIns,
  dryDays: sharing.dryDays,
  tellOnCheckIn: sharing.tellOnCheckIn,
});

export function getSharing(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const { me } = await mineOrRefuse(deps, personOf(res), groupAskOf(req));
    res.status(200).json(sharingViewOf(me.sharing));
  };
}

export function putSharing(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const sharing = bodyOf(SharingBody, req);
    const ask = groupAskOf(req);
    const person = personOf(res);
    const { state, me } = await mineOrRefuse(deps, person, ask);
    await deps.groups.setSharing(me.memberId, sharing);
    deps.log.info('sharing.set', { person: person.id, group: state.id, requestId: requestIdOf(res) });
    res.status(200).json(sharingViewOf(sharing));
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
    const settings: PersonSettings = { friendsCheckIns: body.friendsCheckIns, quiet: quietOf(body.quietHours) };
    await deps.push.store.setSettings(person.id, settings);
    if (mute.memberId !== null) await deps.groups.setMuted(mute.memberId, body.muted);
    deps.log.info('notifications.set', { person: person.id, requestId: requestIdOf(res) });
    res.status(200).json(viewOf(settings, body.muted));
  };
}
