// GET /v1/me (signed in, not behind the consent gate): the person for the session's Clerk user,
// made on their first call, with their display name, where their consent stands, their groups
// (`groups`, joined first first, each with its mark; `group`, the first, for an older app) and
// their targets (the latest they set in their first group; null until set or with no group),
// and what this server offers (capabilities: chefPhotos, the COACH_PHOTOS setting).
// Never the Clerk user id.
// PUT /v1/me/name (behind the gate): the name the group sees. Never logged. 409 name_taken when
// another current member of any of the person's groups holds it, compared as Automatos compares names.

import type { Request, Response } from 'express';
import { z } from 'zod';

import { CURRENT_CONSENT_VERSION, GATE_CONSENT_VERSIONS, PHOTOS_CONSENT_VERSION, type ConsentRecord } from '../consent/store.js';
import type { AppDeps } from '../deps.js';
import { clerkUserOf } from '../http/auth.js';
import { bodyOf } from '../http/body.js';
import { personOf } from '../http/consent-gate.js';
import { nameTaken } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import { latestTargets } from '../scoring/index.js';
import { nameSchema } from '../text/names.js';

const DisplayNameBody = z.strictObject({ displayName: nameSchema });

export type ConsentView = Readonly<{ agreed: boolean; version: string | null; current: string; photos: boolean }>;

/** `agreed`: a wording the gate takes is on record in both places; `photos`: the one that named photos. */
export function consentViewOf(latest: ConsentRecord | null, recorded: readonly string[]): ConsentView {
  return {
    agreed: recorded.some((version) => GATE_CONSENT_VERSIONS.includes(version)),
    version: latest?.version ?? null,
    current: CURRENT_CONSENT_VERSION,
    photos: recorded.includes(PHOTOS_CONSENT_VERSION),
  };
}

export function getMe(deps: Pick<AppDeps, 'store' | 'consents' | 'groups' | 'days' | 'log' | 'now' | 'photos'>) {
  return async (_req: Request, res: Response): Promise<void> => {
    const { person, created } = await deps.store.findOrCreatePerson(clerkUserOf(res));
    if (created) deps.log.info('person.created', { person: person.id, requestId: requestIdOf(res) });
    const [latest, recorded, memberships, days] = await Promise.all([
      deps.consents.latestFor(person.id),
      deps.consents.recordedVersions(person.id),
      deps.groups.membershipsOf(person.id),
      deps.days.contextOf(person.id, deps.now()),
    ]);
    const [membership = null] = memberships;
    const marks = await deps.groups.marksOf(memberships.map((one) => one.groupId));
    res.status(200).json({
      id: person.id,
      displayName: person.displayName,
      consent: consentViewOf(latest, recorded),
      group: membership === null ? null : { id: membership.groupId, name: membership.name, role: membership.role },
      // Every current group, joined first first, each with its mark (groups/several.ts).
      groups: memberships.map((one) => ({ id: one.groupId, name: one.name, role: one.role, mark: marks.get(one.groupId) ?? '' })),
      targets: days === null ? null : latestTargets(days.targets),
      // COACH_PHOTOS: a picture may go to Chef with a turn, and to the coaches with a group post
      capabilities: { chefPhotos: deps.photos.coachPhotos },
    });
  };
}

export function putName(deps: Pick<AppDeps, 'store' | 'log'>) {
  return async (req: Request, res: Response): Promise<void> => {
    const { displayName } = bodyOf(DisplayNameBody, req);
    const person = personOf(res);
    if ((await deps.store.setDisplayName(person.id, displayName)) === 'name_taken') throw nameTaken();
    deps.log.info('name.set', { person: person.id, requestId: requestIdOf(res) });
    res.status(200).json({ displayName });
  };
}
