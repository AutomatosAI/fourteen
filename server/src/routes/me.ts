// GET /v1/me (signed in, not behind the consent gate): the person for the session's Clerk user,
// made on their first call, with their display name, where their consent stands, their groups
// (`groups`, joined first first, each with its mark; `group`, the first, for an older app) and
// their targets (the latest they set in their first group; null until set or with no group),
// what this server offers (capabilities: chefPhotos, the COACH_PHOTOS setting, and the coaches it
// has, chat/coaches.ts), the other app the offer card names (offer.ts), or null, and whether they are
// counted in the weekly totals (`counting`, usage/).
// Never the Clerk user id.
// PUT /v1/me/name (behind the gate): the name the group sees. Never logged. 409 name_taken when
// another current member of any of the person's groups holds it, compared as Automatos compares
// names, or when it is a coach's name (a name held before that rule stays).

import type { Request, Response } from 'express';
import { z } from 'zod';

import {
  ACTIVITY_CONSENT_VERSION,
  agreedSince,
  CURRENT_CONSENT_VERSION,
  GATE_CONSENT_VERSIONS,
  HEALTH_CONSENT_VERSION,
  MORE_CONSENT_VERSION,
  PHOTOS_CONSENT_VERSION,
  SHARED_CONSENT_VERSION,
  type ConsentRecord,
} from '../consent/store.js';
import type { AppDeps } from '../deps.js';
import { clerkUserOf } from '../http/auth.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { nameTaken } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import { latestTargets } from '../scoring/index.js';
import { nameKeyOf, nameSchema } from '../text/names.js';
import { coachesOf, isCoachName } from '../chat/coaches.js';

const DisplayNameBody = z.strictObject({ displayName: nameSchema });

export type ConsentView = Readonly<{
  agreed: boolean;
  version: string | null;
  current: string;
  photos: boolean;
  health: boolean;
  activity: boolean;
  more: boolean;
  shared: boolean;
}>;

/** `agreed`: a wording the gate takes is on record in both places; `photos`: the one that named photos
 * or a later one; `health`: the one that named the health figures or a later one; `activity`: the one
 * that named steps and distance shared with a group or a later one; `more`: the one that names the week
 * ahead (PRD-004) or a later one; `shared`: the one that names training together and a group's dinners (PRD-009)
 * or a later one. */
export function consentViewOf(latest: ConsentRecord | null, recorded: readonly string[]): ConsentView {
  return {
    agreed: recorded.some((version) => GATE_CONSENT_VERSIONS.includes(version)),
    version: latest?.version ?? null,
    current: CURRENT_CONSENT_VERSION,
    photos: agreedSince(recorded, PHOTOS_CONSENT_VERSION),
    health: agreedSince(recorded, HEALTH_CONSENT_VERSION),
    activity: agreedSince(recorded, ACTIVITY_CONSENT_VERSION),
    more: agreedSince(recorded, MORE_CONSENT_VERSION),
    shared: agreedSince(recorded, SHARED_CONSENT_VERSION),
  };
}

export function getMe(deps: Pick<AppDeps, 'store' | 'consents' | 'groups' | 'days' | 'log' | 'now' | 'photos' | 'coaches' | 'offer' | 'usage'>) {
  return async (_req: Request, res: Response): Promise<void> => {
    const { person, created } = await deps.store.findOrCreatePerson(clerkUserOf(res));
    if (created) deps.log.info('person.created', { person: person.id, requestId: requestIdOf(res) });
    const [latest, recorded, memberships, days, counting] = await Promise.all([
      deps.consents.latestFor(person.id),
      deps.consents.recordedVersions(person.id),
      deps.groups.membershipsOf(person.id),
      deps.days.contextOf(person.id, deps.now()),
      deps.usage.marks.isCounting(person.id),
    ]);
    const [membership = null] = memberships;
    const marks = await deps.groups.marksOf(
      person.id,
      memberships.map((one) => one.groupId),
    );
    res.status(200).json({
      id: person.id,
      displayName: person.displayName,
      consent: consentViewOf(latest, recorded),
      group: membership === null ? null : { id: membership.groupId, name: membership.name, role: membership.role },
      // Every current group, joined first first, each with its mark (groups/several.ts).
      groups: memberships.map((one) => ({ id: one.groupId, name: one.name, role: one.role, mark: marks.get(one.groupId) ?? '' })),
      targets: days === null ? null : latestTargets(days.targets),
      // COACH_PHOTOS: a picture may go to Chef with a turn, and to the coaches with a group post
      capabilities: { chefPhotos: deps.photos.coachPhotos, coaches: coachesOf(deps.coaches) },
      offer: deps.offer,
      // "Count me in Fourteen's totals" (routes/counting.ts): on until the person turns it off
      counting,
    });
  };
}

/** A coach's name the person does not hold already: no new name may be one (docs/api.md, "Display
 * names in a group"). */
function isNewCoachName(held: string | null, name: string): boolean {
  return isCoachName(name) && (held === null || nameKeyOf(held) !== nameKeyOf(name));
}

export function putName(deps: Pick<AppDeps, 'store' | 'log'>) {
  return async (req: Request, res: Response): Promise<void> => {
    const { displayName } = bodyOf(DisplayNameBody, req);
    const person = personOf(res);
    if (isNewCoachName(person.displayName, displayName)) throw nameTaken();
    if ((await deps.store.setDisplayName(person.id, displayName)) === 'name_taken') throw nameTaken();
    deps.log.info('name.set', { person: person.id, requestId: requestIdOf(res) });
    res.status(200).json({ displayName });
  };
}
