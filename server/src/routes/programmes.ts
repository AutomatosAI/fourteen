// The programmes a person keeps (signed in, behind the consent gate). docs/api.md, "Programmes".
// Trainer's draft of one is routes/drafts.ts.
//
// GET    /v1/programmes        { programmes: [item] }, newest first.
// POST   /v1/programmes        { content, by } → 201 { programme }; the same one again → 200 with it;
//                              409 programmes_full at PROGRAMMES_MAX.
// DELETE /v1/programmes/{id}   the person's own → 204, there or not.
//
// They are the person's own: no group is needed, and none sees them. A POST needs the wording 2027-05
// (403 more_consent_required); reading and deleting never do. `by` is checked against the draft's
// receipt as the book's is (drafts/receipts.ts). No title or word is logged.

import type { Request, Response } from 'express';
import { z } from 'zod';

import { isTooLong } from '../book/content.js';
import { WRITERS } from '../book/store.js';
import { refuseWithoutMoreConsent } from '../consent/more.js';
import type { AppDeps } from '../deps.js';
import { provenCoachOf } from '../drafts/receipts.js';
import { personOf } from '../http/consent-gate.js';
import { contentTooLong, invalidRequest, programmesFull } from '../http/failure.js';
import { requestIdOf } from '../http/request-id.js';
import { programmeContent } from '../programmes/content.js';
import type { ProgrammeItem } from '../programmes/store.js';

type Deps = Pick<AppDeps, 'chat' | 'consents' | 'log' | 'now'>;

const keepBody = z.strictObject({
  content: programmeContent,
  by: z.enum(WRITERS).nullable().optional().default(null),
});

/** The body, or 400: in the size's own words when that is what is wrong. */
function keepBodyOf(req: Request): z.output<typeof keepBody> {
  const parsed = keepBody.safeParse(req.body as unknown);
  if (parsed.success) return parsed.data;
  throw isTooLong(parsed.error) ? contentTooLong() : invalidRequest();
}

const viewOf = (item: ProgrammeItem) => ({ id: item.id, content: item.content, by: item.by, createdAt: item.createdAt.toISOString() });

export function getProgrammes(deps: Deps) {
  return async (_req: Request, res: Response): Promise<void> => {
    const mine = await deps.chat.programmes.mine(personOf(res).id);
    res.status(200).json({ programmes: mine.map(viewOf) });
  };
}

export function postProgramme(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const { content, by: claimed } = keepBodyOf(req);
    const person = personOf(res);
    const at = deps.now();
    await refuseWithoutMoreConsent(deps, person.id);
    const by = await provenCoachOf(deps.chat.receipts, { personId: person.id, coach: 'trainer', content, claimed, at });
    const kept = await deps.chat.programmes.keep({ personId: person.id, content, by, at });
    if (kept.kind === 'full') throw programmesFull();
    if (kept.kind === 'kept') deps.log.info('programme.kept', { person: person.id, requestId: requestIdOf(res) });
    res.status(kept.kind === 'kept' ? 201 : 200).json({ programme: viewOf(kept.item) });
  };
}

export function deleteProgramme(deps: Deps) {
  return async (req: Request, res: Response): Promise<void> => {
    const id = z.uuid().safeParse(req.params.id);
    if (!id.success) throw invalidRequest();
    const person = personOf(res);
    await deps.chat.programmes.remove(person.id, id.data);
    deps.log.info('programme.deleted', { person: person.id, requestId: requestIdOf(res) });
    res.status(204).end();
  };
}
